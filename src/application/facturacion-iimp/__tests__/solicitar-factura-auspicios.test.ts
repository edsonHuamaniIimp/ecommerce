import { afterEach, describe, expect, it, vi } from "vitest";
import { CONCEPTOS_FACTURA_CUOTA, ESTADOS_DOCUMENTO_CUOTA } from "@/lib/shared/constants";
import { SolicitarFacturaApplicationService } from "../solicitar-factura-service";
import type { DivisionFacturaCuotaRow, FacturacionRow, IFacturacionRepository } from "@/domain/ports/facturacion-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { IPersonaClient } from "@/domain/ports/persona-client";
import type { IConsultaDocumentoClient } from "@/domain/ports/consulta-documento-client";
import type { IReservaIimpClient } from "@/domain/ports/reserva-iimp-client";

vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400, public readonly detalle?: unknown) {
      super(message);
      this.name = "DomainError";
    }
  },
}));
vi.mock("@/lib/server/email", () => ({ enviarEmailPlantilla: vi.fn(async () => true), sendEmail: vi.fn(async () => true) }));

const AUS = CONCEPTOS_FACTURA_CUOTA.AUSPICIO;
const EXH = CONCEPTOS_FACTURA_CUOTA.EXHIBICION;

/** Cuota 1 de 1000 con vencimiento ya habilitado (la solicitud se habilita 30 dias antes). */
const fact = {
  id: "f1",
  solicitudId: "s1",
  tipoSolicitud: "reserva_empresa_auspicio",
  cuotas: [{ id: "c1", numero: 1, monto: 1000, estado: "pendiente", comprobanteFiscal: null, fechaVencimiento: "2020-01-01T00:00:00.000Z" }],
} as unknown as FacturacionRow;

const datos = {
  iimpContrato: null,
  iimpCuentaCorriente: null,
  email: "cliente@empresa.com",
  tipoEvento: 2,
  codigoEvento: 19,
  stands: [],
  auspicios: [{ codAuspicio: 1, nombre: "Oro", tipo: "Oro", importe: 1000, moneda: "PEN", importeContrato: 1000 }],
  planCuotas: null,
  datosFacturacion: null,
  requisitosFacturacion: null,
} as unknown as NonNullable<Awaited<ReturnType<ISolicitudesRepository["datosReservaIImp"]>>>;

function armar(previos: DivisionFacturaCuotaRow[] = []) {
  const facturacion = {
    esPropietarioDeCuota: vi.fn(async () => true),
    facturacionDeCuota: vi.fn(async () => fact),
    divisionesDeCuota: vi.fn(async () => previos),
    agregarDocumentosCuota: vi.fn(async () => previos.length > 0 ? 2 : 1),
  } as unknown as IFacturacionRepository;
  const solicitudes = {
    datosReservaIImp: vi.fn(async () => datos),
    actualizarRequisitosFacturacion: vi.fn(async () => {}),
  } as unknown as ISolicitudesRepository;
  const reserva = { reservar: vi.fn() } as unknown as IReservaIimpClient;
  const servicio = new SolicitarFacturaApplicationService(
    facturacion, solicitudes, {} as IAuthRepository, {} as IEmpresaRepository, reserva, {} as IPersonaClient, {} as IConsultaDocumentoClient,
  );
  return { facturacion, solicitudes, reserva, servicio };
}

const previo = (monto: number, lote = 1): DivisionFacturaCuotaRow => ({
  id: `d${lote}`, numero: lote, concepto: AUS, monto, descripcion: null, estado: ESTADOS_DOCUMENTO_CUOTA.PENDIENTE_SIE, lote,
});

describe("solicitud de factura de stands y auspicios: una factura por cuota, con un concepto por linea", () => {
  afterEach(() => { delete process.env.SIE_AUSPICIOS_HABILITADO; });

  it("registra la factura completa de la cuota (sin llamar al SIE)", async () => {
    const { servicio, facturacion, reserva } = armar();
    const lineas = [{ concepto: EXH, monto: 500 }, { concepto: AUS, monto: 500 }];
    const r = await servicio.solicitar("c1", { email: "x" }, [], null, { registradoPor: "ventas@iimp.org.pe" }, lineas);
    expect(r).toMatchObject({ soloRegistrada: true, lote: 1, saldoCuota: 0, payloadEnviado: null });
    expect(facturacion.agregarDocumentosCuota).toHaveBeenCalledWith("c1", lineas, ESTADOS_DOCUMENTO_CUOTA.PENDIENTE_SIE, "ventas@iimp.org.pe");
    expect(reserva.reservar).not.toHaveBeenCalled();
  });

  it("no acepta una factura que no cubre la cuota completa", async () => {
    await expect(armar().servicio.solicitar("c1", { email: "x" }, [], null, null, [{ concepto: AUS, monto: 500 }]))
      .rejects.toThrow(/Faltan 500.00 para completar la cuota/);
    await expect(armar().servicio.solicitar("c1", { email: "x" }, [], null, null, [{ concepto: EXH, monto: 600 }, { concepto: AUS, monto: 500 }]))
      .rejects.toThrow(/suman 100.00 mas que la cuota/);
  });

  it("una cuota con su factura ya solicitada no se vuelve a solicitar", async () => {
    await expect(armar([previo(1000)]).servicio.solicitar("c1", { email: "x" }, [], null, null, [{ concepto: EXH, monto: 1000 }]))
      .rejects.toThrow(/ya fue solicitada/);
  });

  it("exige indicar los conceptos de la factura", async () => {
    await expect(armar().servicio.solicitar("c1", { email: "x" }, [], null, null, null)).rejects.toThrow(/al menos un concepto/);
  });

  it("guarda lo declarado (requisitos y archivos) para enviarlo luego al SIE", async () => {
    const { servicio, solicitudes } = armar();
    await servicio.solicitar("c1", { email: "x" }, [{ tipo: "OC", link: "https://x/oc.pdf" }], { oc: true }, null, [{ concepto: AUS, monto: 1000 }]);
    expect(solicitudes.actualizarRequisitosFacturacion).toHaveBeenCalledWith("s1", expect.objectContaining({
      oc: true,
      lote: 1,
      historial: [expect.objectContaining({ lote: 1, cuota: 1, archivos: [{ tipo: "OC", link: "https://x/oc.pdf" }] })],
    }));
  });
});
