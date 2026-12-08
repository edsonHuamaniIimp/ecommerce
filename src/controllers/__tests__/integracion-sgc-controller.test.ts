import { beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_SGC_INTEGRACION_API_KEY } from "@/lib/shared/constants";

/* La clave M2M solo se exige fuera de desarrollo: se evalua al cargar el modulo. */
vi.stubEnv("NODE_ENV", "production");
vi.stubEnv(ENV_SGC_INTEGRACION_API_KEY, "clave-sgc-prueba");
vi.stubEnv("INTEGRACION_API_KEY", "clave-sie");

const solicitudesPorDocumento = vi.fn();
const vincular = vi.fn();
vi.mock("@/lib/server/services", () => ({
  services: {
    sgcVinculo: {
      solicitudesPorDocumento: (doc: string) => solicitudesPorDocumento(doc),
      vincular: (dto: unknown, origen: unknown) => vincular(dto, origen),
    },
  },
}));

const { integracionSgcController } = await import("../integracion-sgc.controller");

const SOL_ID = "11111111-1111-4111-8111-111111111111";

function get(clave?: string): Request {
  return new Request("https://app.test/api/integracion/sgc/solicitudes?ruc=20100100100", {
    headers: clave ? { "x-api-key": clave } : {},
  });
}

function put(body: unknown, clave?: string): Request {
  return new Request("https://app.test/api/integracion/sgc/vinculo", {
    method: "PUT",
    headers: { "content-type": "application/json", ...(clave ? { "x-api-key": clave } : {}) },
    body: JSON.stringify(body),
  });
}

describe("integracionSgcController (APIs que consume el SGC)", () => {
  beforeEach(() => {
    solicitudesPorDocumento.mockReset().mockResolvedValue([]);
    vincular.mockReset().mockResolvedValue({ solicitudId: SOL_ID, accion: "vincular" });
  });

  it("sin x-api-key responde 401", async () => {
    expect((await integracionSgcController.solicitudes(get())).status).toBe(401);
    expect((await integracionSgcController.vinculo(put({ solicitudId: SOL_ID, contractId: "c-1" }))).status).toBe(401);
    expect(solicitudesPorDocumento).not.toHaveBeenCalled();
    expect(vincular).not.toHaveBeenCalled();
  });

  it("la clave del SIE no sirve para el SGC", async () => {
    expect((await integracionSgcController.solicitudes(get("clave-sie"))).status).toBe(401);
  });

  it("clave incorrecta de la misma longitud -> 401", async () => {
    expect((await integracionSgcController.solicitudes(get("clave-sgc-prueb4"))).status).toBe(401);
  });

  it("API 1 con la clave del SGC consulta por RUC", async () => {
    const r = await integracionSgcController.solicitudes(get("clave-sgc-prueba"));
    expect(r.status).toBe(200);
    expect(solicitudesPorDocumento).toHaveBeenCalledWith("20100100100");
  });

  it("API 2 con la clave del SGC vincula y acepta contractId null", async () => {
    const r = await integracionSgcController.vinculo(put({ solicitudId: SOL_ID, contractId: null, usuario: "ana" }, "clave-sgc-prueba"));
    expect(r.status).toBe(200);
    expect(vincular).toHaveBeenCalledWith(
      expect.objectContaining({ solicitudId: SOL_ID, contractId: null, usuario: "ana" }),
      expect.any(Object),
    );
  });

  it("API 2 con body invalido lanza error de validacion (lo traduce el router a 400)", async () => {
    await expect(
      integracionSgcController.vinculo(put({ solicitudId: "no-uuid", contractId: "c-1" }, "clave-sgc-prueba")),
    ).rejects.toThrow();
    expect(vincular).not.toHaveBeenCalled();
  });
});
