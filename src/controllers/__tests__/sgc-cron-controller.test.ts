import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pendientes: Array<() => Promise<void>> = [];
vi.mock("next/server", async (importOriginal) => {
  const real = await importOriginal<typeof import("next/server")>();
  return { ...real, after: (fn: () => Promise<void>) => { pendientes.push(fn); } };
});

const sincronizarCron = vi.fn();
const despachar = vi.fn();
vi.mock("@/lib/server/services", () => ({
  services: { sgc: { sincronizarCron: () => sincronizarCron() }, sgcOutbox: { despachar: () => despachar() } },
}));
vi.mock("@/lib/server/sgc-config", () => ({ getCronSecret: () => "secreto-cron" }));

const { sgcCronController } = await import("../sgc-cron.controller");

function peticion(secreto?: string): Request {
  return new Request("https://app.test/api/cron/sgc-reconciliar/programado", {
    method: "POST",
    headers: secreto ? { "x-cron-secret": secreto } : {},
  });
}

describe("sgcCronController.reconciliarProgramado (EventBridge Scheduler)", () => {
  /* Corre lo diferido que quedo pendiente: libera el candado de la instancia para el siguiente test. */
  afterEach(async () => {
    while (pendientes.length) await pendientes.shift()!();
  });

  beforeEach(() => {
    pendientes.length = 0;
    sincronizarCron.mockReset().mockResolvedValue({ sincronizados: 3, reintentados: 0 });
    despachar.mockReset().mockResolvedValue({ enviados: 0 });
  });

  it("sin el secreto correcto responde 401 y no reconcilia", async () => {
    const r = await sgcCronController.reconciliarProgramado(peticion("otro"));
    expect(r.status).toBe(401);
    expect(pendientes).toHaveLength(0);
  });

  it("responde 202 enseguida y reconcilia despues de responder", async () => {
    const r = await sgcCronController.reconciliarProgramado(peticion("secreto-cron"));
    expect(r.status).toBe(202);
    expect(sincronizarCron).not.toHaveBeenCalled();
    expect(pendientes).toHaveLength(1);
    await pendientes[0]!();
    expect(sincronizarCron).toHaveBeenCalledTimes(1);
    expect(despachar).toHaveBeenCalledTimes(1);
  });

  it("no solapa corridas: un segundo tick mientras corre se omite", async () => {
    await sgcCronController.reconciliarProgramado(peticion("secreto-cron"));
    const segundo = await sgcCronController.reconciliarProgramado(peticion("secreto-cron"));
    expect(segundo.status).toBe(202);
    expect(pendientes).toHaveLength(1);
    await pendientes[0]!();
    /* Terminada la corrida, el siguiente tick vuelve a programarse. */
    await sgcCronController.reconciliarProgramado(peticion("secreto-cron"));
    expect(pendientes).toHaveLength(2);
  });

  it("si la reconciliacion falla libera el candado para el siguiente tick", async () => {
    sincronizarCron.mockRejectedValueOnce(new Error("SGC caido"));
    await sgcCronController.reconciliarProgramado(peticion("secreto-cron"));
    await pendientes[0]!();
    await sgcCronController.reconciliarProgramado(peticion("secreto-cron"));
    expect(pendientes).toHaveLength(2);
  });

  it("la llamada manual sigue siendo sincrona y devuelve el resultado", async () => {
    const r = await sgcCronController.reconciliar(peticion("secreto-cron"));
    expect(r.status).toBe(200);
    const json = await r.json();
    expect(JSON.stringify(json)).toContain("\"sincronizados\":3");
  });
});
