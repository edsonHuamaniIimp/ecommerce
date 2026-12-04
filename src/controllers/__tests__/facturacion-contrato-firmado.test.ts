import { beforeEach, describe, expect, it, vi } from "vitest";
import { RUTAS_CONTRATO_FIRMADO_SGC } from "@/lib/shared/constants";

const getSession = vi.fn();
const expediente = vi.fn();
const contratoFirmadoDisponible = vi.fn();
const abrirContratoFirmado = vi.fn();

vi.mock("@/lib/server/auth", () => ({
  getSession: (...args: unknown[]) => getSession(...args),
}));

vi.mock("@/infrastructure/persistence/facturacion-repository", () => ({ facturacionRepo: {} }));

vi.mock("@/lib/server/services", () => ({
  services: {
    facturacion: { expediente: (...args: unknown[]) => expediente(...args) },
    facturacionProgramada: {},
    sgc: {
      contratoFirmadoDisponible: (...args: unknown[]) => contratoFirmadoDisponible(...args),
      abrirContratoFirmado: (...args: unknown[]) => abrirContratoFirmado(...args),
    },
  },
}));

import { facturacionController } from "../facturacion.controller";

const SOLICITUD_ID = "64b43919-2074-4657-9806-28b39a9e1a4f";

describe("Facturacion: contrato firmado del SGC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue({ sub: "conta-1", permissions: ["facturacion:view"] });
    expediente.mockResolvedValue({ solicitudId: SOLICITUD_ID, documentos: [] });
  });

  it("el expediente apunta a nuestra ruta sin llamar al SGC cuando esta aprobado", async () => {
    contratoFirmadoDisponible.mockResolvedValue(true);
    const response = await facturacionController.expediente(
      new Request(`http://localhost/api/facturacion/expediente?solicitudId=${SOLICITUD_ID}`),
    );
    const body = await response.json();

    expect(body.data.contratoFirmadoSgc).toEqual({ url: RUTAS_CONTRATO_FIRMADO_SGC.FACTURACION(SOLICITUD_ID) });
    expect(abrirContratoFirmado).not.toHaveBeenCalled();
  });

  it("sin aprobacion (o si la consulta falla) no muestra el boton", async () => {
    contratoFirmadoDisponible.mockResolvedValue(false);
    let body = await (await facturacionController.expediente(
      new Request(`http://localhost/api/facturacion/expediente?solicitudId=${SOLICITUD_ID}`),
    )).json();
    expect(body.data.contratoFirmadoSgc).toBeNull();

    contratoFirmadoDisponible.mockRejectedValue(new Error("db"));
    body = await (await facturacionController.expediente(
      new Request(`http://localhost/api/facturacion/expediente?solicitudId=${SOLICITUD_ID}`),
    )).json();
    expect(body.data.contratoFirmadoSgc).toBeNull();
  });

  it("contrato-firmado entrega el PDF", async () => {
    abrirContratoFirmado.mockResolvedValue({
      body: new Response("%PDF-1.4").body,
      contentType: "application/pdf",
      contentLength: 8,
      fileName: "contrato.pdf",
    });
    const response = await facturacionController.contratoFirmado(
      new Request(`http://localhost/api/facturacion/contrato-firmado?solicitudId=${SOLICITUD_ID}`),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("%PDF-1.4");
    expect(abrirContratoFirmado).toHaveBeenCalledWith(SOLICITUD_ID);
  });

  it("contrato-firmado exige sesion y solicitudId", async () => {
    getSession.mockResolvedValueOnce(null);
    expect((await facturacionController.contratoFirmado(
      new Request(`http://localhost/api/facturacion/contrato-firmado?solicitudId=${SOLICITUD_ID}`),
    )).status).toBe(401);
    expect((await facturacionController.contratoFirmado(
      new Request("http://localhost/api/facturacion/contrato-firmado"),
    )).status).toBe(400);
    expect(abrirContratoFirmado).not.toHaveBeenCalled();
  });
});
