import { beforeEach, describe, expect, it, vi } from "vitest";
import { API_ERROR_CODES, MENSAJE_CONTRATO_FIRMADO_ERROR_SGC, MENSAJE_CONTRATO_FIRMADO_NO_DISPONIBLE } from "@/lib/shared/constants";

const getSession = vi.fn();
const detalle = vi.fn();
const abrirContratoFirmado = vi.fn();

vi.mock("@/lib/server/auth", () => ({
  getSession: (...args: unknown[]) => getSession(...args),
}));

vi.mock("@/lib/server/services", () => ({
  services: {
    solicitudes: { detalle: (...args: unknown[]) => detalle(...args) },
    sgc: {
      abrirContratoFirmado: (...args: unknown[]) => abrirContratoFirmado(...args),
    },
  },
}));

import { solicitudesController } from "../solicitudes.controller";

const SOLICITUD_ID = "64b43919-2074-4657-9806-28b39a9e1a4f";

function request(): Request {
  return new Request(`http://localhost/api/solicitudes/contrato-sgc?id=${SOLICITUD_ID}`);
}

function archivoPdf(fileName = "Contrato firmado «E-51» (versión 3).pdf") {
  return {
    body: new Response("%PDF-1.4").body as ReadableStream<Uint8Array>,
    contentType: "binary/octet-stream",
    contentLength: 8,
    fileName,
  };
}

describe("GET /api/solicitudes/contrato-sgc", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue({
      sub: "user-1",
      permissions: ["mis-reservas:view"],
    });
    detalle.mockResolvedValue({
      id: SOLICITUD_ID,
      userId: "user-1",
      sgcLifecycleStatus: "finalized",
    });
    abrirContratoFirmado.mockResolvedValue(archivoPdf());
  });

  it("entrega el PDF al titular, sin exponer el enlace del SGC", async () => {
    const response = await solicitudesController.contratoSgc(request());

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("%PDF-1.4");
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-length")).toBe("8");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const disposicion = response.headers.get("content-disposition") ?? "";
    expect(disposicion).toMatch(/^inline; filename="[\w.-]+"; filename\*=UTF-8''/);
    expect(disposicion).toContain(encodeURIComponent("versión"));
    expect(abrirContratoFirmado).toHaveBeenCalledWith(SOLICITUD_ID);
  });

  it("rechaza a otro cliente sin permisos de staff", async () => {
    detalle.mockResolvedValue({
      id: SOLICITUD_ID,
      userId: "user-2",
      sgcLifecycleStatus: "finalized",
    });

    const response = await solicitudesController.contratoSgc(request());
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.error.code).toBe(API_ERROR_CODES.FORBIDDEN);
    expect(abrirContratoFirmado).not.toHaveBeenCalled();
  });

  it("rechaza sin sesion", async () => {
    getSession.mockResolvedValue(null);
    const response = await solicitudesController.contratoSgc(request());
    expect(response.status).toBe(401);
    expect(abrirContratoFirmado).not.toHaveBeenCalled();
  });

  it("no expone el contrato si el SGC aun no lo aprobo", async () => {
    detalle.mockResolvedValue({
      id: SOLICITUD_ID,
      userId: "user-1",
      sgcLifecycleStatus: "observed",
    });

    const response = await solicitudesController.contratoSgc(request());
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error.code).toBe(API_ERROR_CODES.NOT_FOUND);
    expect(abrirContratoFirmado).not.toHaveBeenCalled();
  });

  it("devuelve 404 si el SGC no tiene contrato descargable", async () => {
    abrirContratoFirmado.mockResolvedValue(null);

    const response = await solicitudesController.contratoSgc(request());
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error.message).toBe(MENSAJE_CONTRATO_FIRMADO_NO_DISPONIBLE);
  });

  it("devuelve 502 con un mensaje claro si el SGC o el almacenamiento fallan", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => {});
    abrirContratoFirmado.mockRejectedValue(new Error("Descarga del SGC rechazada: 403"));

    const response = await solicitudesController.contratoSgc(request());
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error.code).toBe(API_ERROR_CODES.BAD_GATEWAY);
    expect(body.error.message).toBe(MENSAJE_CONTRATO_FIRMADO_ERROR_SGC);
    expect(consola).toHaveBeenCalledWith(expect.stringContaining("403"));
    consola.mockRestore();
  });
});
