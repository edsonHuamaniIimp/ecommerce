import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ERRORES_SIE_MAX_INTENTOS,
  ESTADOS_FALLO_SIE,
  OPERACIONES_INTENTO_FACTURA,
  ORIGENES_INTENTO_FACTURA,
  RESULTADOS_INTENTO_FACTURA,
  TIPOS_FALLO_SIE,
  TIPOS_SOLICITUD,
  VISTAS_FACTURACION,
} from "@/lib/shared/constants";
import { ErroresSieApplicationService } from "../errores-sie-service";
import type { IFacturacionIntentoConsulta } from "@/domain/ports/facturacion-intento-repository";
import type { FiltrosIntentosFallidos, IntentoFallidoFactura } from "@/domain/models/errores-sie";

const TC = "No hay tipo de cambio del dia (ni en el IIMP ni en SAP) para la cuenta corriente. No se reservo ninguno.";

function intento(parcial: Partial<IntentoFallidoFactura> & Pick<IntentoFallidoFactura, "id" | "creadoEn" | "cuotaId">): IntentoFallidoFactura {
  return {
    solicitudId: `sol-${parcial.cuotaId}`,
    cuotaNumero: 1,
    origen: ORIGENES_INTENTO_FACTURA.CLIENTE,
    actor: "cliente@empresa.pe",
    resultado: RESULTADOS_INTENTO_FACTURA.ERROR_SIE,
    httpStatus: null,
    mensaje: "fetch failed",
    identificadorSie: null,
    operacion: OPERACIONES_INTENTO_FACTURA.SOLICITAR_FACTURA,
    respuestaSie: null,
    empresa: "EMPRESA SAC",
    documento: "20100000001",
    stands: "101",
    moneda: "USD",
    tipoSolicitud: null,
    iimpContrato: null,
    cuotaConDocumentos: false,
    requisitosDeclarados: false,
    ...parcial,
  };
}

/** Bitacora de ejemplo (mas recientes primero, como la devuelve el repositorio). */
const BITACORA: IntentoFallidoFactura[] = [
  // SEEQUENT: dos intentos hoy por tipo de cambio, sigue pendiente.
  intento({ id: "i1", creadoEn: new Date("2026-12-21T15:46:00Z"), cuotaId: "c-seq", empresa: "SEEQUENT PERU S.A.C.", httpStatus: 409, mensaje: TC }),
  intento({ id: "i2", creadoEn: new Date("2026-12-21T15:40:00Z"), cuotaId: "c-seq", empresa: "SEEQUENT PERU S.A.C.", httpStatus: 409, mensaje: TC }),
  // SNF: fallo por tipo de cambio, luego se registro (contrato) -> resuelto.
  intento({ id: "i3", creadoEn: new Date("2026-12-21T14:47:00Z"), cuotaId: "c-snf", empresa: "SNF PERU S.A.C.", httpStatus: 409, mensaje: TC, iimpContrato: "0000000136" }),
  // BOYLES: el ultimo intento fue un 500 con identificador; antes, sin conexion. Resuelto.
  intento({ id: "i4", creadoEn: new Date("2026-12-16T20:50:00Z"), cuotaId: "c-boy", empresa: "BOYLES BROS", httpStatus: 500, mensaje: "Error del API de reserva del IIMP (29cc80b2)", identificadorSie: "29cc80b2", iimpContrato: "0000000114" }),
  intento({ id: "i5", creadoEn: new Date("2026-12-16T14:37:00Z"), cuotaId: "c-boy", empresa: "BOYLES BROS", iimpContrato: "0000000114" }),
  // Auspicios: resuelto solo si la cuota ya tiene documentos.
  intento({ id: "i6", creadoEn: new Date("2026-12-15T10:00:00Z"), cuotaId: "c-aus", tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, iimpContrato: "0000000099", cuotaConDocumentos: false, origen: ORIGENES_INTENTO_FACTURA.STAFF, actor: "admin@iimp.org.pe" }),
  // Completar requisitos: resuelto cuando los requisitos ya estan declarados.
  intento({ id: "i7", creadoEn: new Date("2026-12-14T10:00:00Z"), cuotaId: "c-req", operacion: OPERACIONES_INTENTO_FACTURA.COMPLETAR_REQUISITOS, iimpContrato: "0000000050", requisitosDeclarados: true, httpStatus: 500, mensaje: "Error del API de archivos del IIMP" }),
];

function servicio(intentos: IntentoFallidoFactura[] = BITACORA) {
  const consulta: IFacturacionIntentoConsulta = { listarFallos: vi.fn(async (_f: FiltrosIntentosFallidos) => intentos) };
  return { s: new ErroresSieApplicationService(consulta), consulta };
}

describe("ErroresSieApplicationService", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T17:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("agrupa por cuota, clasifica el ultimo fallo y decide si se resolvio", async () => {
    const { s } = servicio();
    const r = await s.listar({ vista: VISTAS_FACTURACION.REGULAR, page: 1, perPage: 10 });
    expect(r.total).toBe(5);
    const porCuota = new Map(r.data.map((f) => [f.cuotaId, f]));
    expect(porCuota.get("c-seq")).toMatchObject({ intentos: 2, tipo: TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO, estado: ESTADOS_FALLO_SIE.PENDIENTE });
    expect(porCuota.get("c-seq")?.primerFallo.toISOString()).toBe("2026-12-21T15:40:00.000Z");
    expect(porCuota.get("c-snf")).toMatchObject({ tipo: TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO, estado: ESTADOS_FALLO_SIE.RESUELTO });
    expect(porCuota.get("c-boy")).toMatchObject({ intentos: 2, tipo: TIPOS_FALLO_SIE.ERROR_INTERNO, identificadorSie: "29cc80b2", estado: ESTADOS_FALLO_SIE.RESUELTO });
    expect(porCuota.get("c-aus")).toMatchObject({ estado: ESTADOS_FALLO_SIE.PENDIENTE, origen: ORIGENES_INTENTO_FACTURA.STAFF });
    expect(porCuota.get("c-req")).toMatchObject({ operacion: OPERACIONES_INTENTO_FACTURA.COMPLETAR_REQUISITOS, estado: ESTADOS_FALLO_SIE.RESUELTO });
  });

  it("resumen del rango: cuotas, pendientes, resueltos, intentos y conteo por tipo", async () => {
    const { s } = servicio();
    const r = await s.listar({ vista: VISTAS_FACTURACION.REGULAR, page: 1, perPage: 10 });
    expect(r.resumen).toMatchObject({ cuotas: 5, pendientes: 2, resueltos: 3, intentos: 7 });
    expect(r.resumen.porTipo[0]).toEqual({ tipo: TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO, cuotas: 2 });
  });

  it("filtra por tipo y estado sin cambiar el resumen", async () => {
    const { s } = servicio();
    const r = await s.listar({ vista: VISTAS_FACTURACION.REGULAR, tipo: TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO, estado: ESTADOS_FALLO_SIE.PENDIENTE, page: 1, perPage: 10 });
    expect(r.data.map((f) => f.cuotaId)).toEqual(["c-seq"]);
    expect(r.resumen.cuotas).toBe(5);
  });

  it("busca por empresa o identificador del SIE", async () => {
    const { s } = servicio();
    expect((await s.listar({ vista: VISTAS_FACTURACION.REGULAR, search: "seequent", page: 1, perPage: 10 })).data.map((f) => f.cuotaId)).toEqual(["c-seq"]);
    expect((await s.listar({ vista: VISTAS_FACTURACION.REGULAR, search: "29CC80B2", page: 1, perPage: 10 })).data.map((f) => f.cuotaId)).toEqual(["c-boy"]);
  });

  it("pagina las cuotas", async () => {
    const { s } = servicio();
    const r = await s.listar({ vista: VISTAS_FACTURACION.REGULAR, page: 2, perPage: 2 });
    expect(r.total).toBe(5);
    expect(r.data).toHaveLength(2);
  });

  it("por defecto lee los ultimos 30 dias de Peru hasta hoy, con el tipo de la vista y el evento", async () => {
    const { s, consulta } = servicio([]);
    const r = await s.listar({ vista: VISTAS_FACTURACION.AUSPICIOS, eventoId: "ev-1", page: 1, perPage: 10 });
    expect(r).toMatchObject({ desde: "2026-11-22", hasta: "2026-12-21", total: 0 });
    expect(consulta.listarFallos).toHaveBeenCalledWith({
      desde: new Date("2026-11-22T05:00:00.000Z"),
      hasta: new Date("2026-12-22T05:00:00.000Z"),
      tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO,
      eventoId: "ev-1",
      limite: ERRORES_SIE_MAX_INTENTOS,
    });
  });

  it("rechaza un rango invertido o demasiado largo", async () => {
    const { s } = servicio([]);
    await expect(s.listar({ vista: VISTAS_FACTURACION.REGULAR, desde: "2026-12-21", hasta: "2026-12-01", page: 1, perPage: 10 })).rejects.toMatchObject({ status: 400 });
    await expect(s.listar({ vista: VISTAS_FACTURACION.REGULAR, desde: "2024-01-01", hasta: "2026-12-21", page: 1, perPage: 10 })).rejects.toMatchObject({ status: 400 });
    await expect(s.listar({ vista: VISTAS_FACTURACION.REGULAR, desde: "21/12/2026", page: 1, perPage: 10 })).rejects.toMatchObject({ status: 400 });
  });

  it("el reporte trae las cuotas filtradas y todos sus intentos clasificados", async () => {
    const { s } = servicio();
    const r = await s.reporte({ vista: VISTAS_FACTURACION.REGULAR, estado: ESTADOS_FALLO_SIE.PENDIENTE });
    expect(r.cuotas.map((c) => c.cuotaId).sort()).toEqual(["c-aus", "c-seq"]);
    expect(r.intentos.map((i) => i.id).sort()).toEqual(["i1", "i2", "i6"]);
    expect(r.intentos.find((i) => i.id === "i1")?.tipo).toBe(TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO);
  });
});
