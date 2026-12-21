import { describe, expect, it, vi } from "vitest";
import { CAMINOS_FACTURACION, ESTADOS_CUOTA, ETAPAS_COBRANZA_CUOTA, ETAPAS_SEGUIMIENTO_FACTURACION, RESPONSABLE_FACTURACION_IIMP, TIPOS_SOLICITUD, VISTAS_FACTURACION } from "@/lib/shared/constants";
import type { FacturacionRow, SolicitudSinOrdenPagoRow } from "@/domain/ports/facturacion-repository";
import { calcularEstadisticasFacturacion, etapaCobranzaCuota, tramoProximaDe } from "../facturacion-estadisticas";
import { construirReportePendientes, FacturacionPendientesApplicationService } from "../facturacion-pendientes";

type Cuota = FacturacionRow["cuotas"][number];

function cuota(over: Partial<Cuota> = {}): Cuota {
  return {
    id: "c",
    numero: 1,
    monto: 100,
    fechaVencimiento: "2026-12-31T00:00:00.000Z",
    estado: ESTADOS_CUOTA.PENDIENTE,
    comprobante: null,
    comprobanteFiscal: null,
    documentoSie: null,
    documentoSieAnulado: false,
    documentoSieJustificacion: null,
    documentoSieFechaEmision: null,
    iimpDocumento: null,
    ...over,
  };
}

function fila(over: Partial<FacturacionRow> = {}): FacturacionRow {
  return {
    id: "f",
    solicitudId: "s",
    tipo: "manual",
    estado: "pendiente",
    montoTotal: 200,
    moneda: "US$",
    modoPago: "cuotas",
    planCliente: false,
    standCode: "1",
    correoSolicitante: null,
    empresaFacturacion: "ACME",
    rucFacturacion: "20100000001",
    requisitos: null,
    iimpContrato: null,
    iimpCuentaCorriente: null,
    tipoSolicitud: null,
    createdAt: "2026-11-10T15:00:00.000Z",
    cuotas: [cuota({ numero: 1 }), cuota({ numero: 2, id: "c2" })],
    ...over,
  };
}

/* Hoy (hora de Peru): 2026-11-29. */
const AHORA = new Date("2026-11-29T15:00:00.000Z");
const REGULAR = VISTAS_FACTURACION.REGULAR;
const FACTURADA = { documentoSie: "F001-1", documentoSieFechaEmision: "2026-11-20" } as const;

describe("etapaCobranzaCuota y tramoProximaDe", () => {
  it("clasifica la cuota: pagada, facturada sin pagar o por facturar", () => {
    expect(etapaCobranzaCuota(cuota({ estado: ESTADOS_CUOTA.PAGADO }))).toBe(ETAPAS_COBRANZA_CUOTA.PAGADA);
    expect(etapaCobranzaCuota(cuota(FACTURADA))).toBe(ETAPAS_COBRANZA_CUOTA.FACTURADA_SIN_PAGAR);
    expect(etapaCobranzaCuota(cuota({ ...FACTURADA, documentoSieAnulado: true }))).toBe(ETAPAS_COBRANZA_CUOTA.POR_FACTURAR);
    expect(etapaCobranzaCuota(cuota())).toBe(ETAPAS_COBRANZA_CUOTA.POR_FACTURAR);
  });

  it("tramos de proximas a vencer con bordes inclusivos", () => {
    expect(tramoProximaDe(-1)).toBeNull();
    expect(tramoProximaDe(0)).toBe("0-7");
    expect(tramoProximaDe(7)).toBe("0-7");
    expect(tramoProximaDe(8)).toBe("8-15");
    expect(tramoProximaDe(16)).toBe("16-30");
    expect(tramoProximaDe(30)).toBe("16-30");
    expect(tramoProximaDe(31)).toBeNull();
  });
});

describe("estadisticas de avance por cuotas", () => {
  const rows = [
    fila({
      id: "a",
      cuotas: [
        cuota({ numero: 1, estado: ESTADOS_CUOTA.PAGADO, fechaVencimiento: "2026-12-02T00:00:00.000Z" }),
        cuota({ numero: 2, id: "c2", ...FACTURADA, fechaVencimiento: "2026-12-03T00:00:00.000Z" }),
      ],
    }),
    fila({ id: "b", empresaFacturacion: "BETA", rucFacturacion: null, cuotas: [cuota({ numero: 1, monto: 50, fechaVencimiento: "2026-12-20T00:00:00.000Z" })] }),
    fila({ id: "c", cuotas: [cuota({ numero: 1, fechaVencimiento: "2026-11-01T00:00:00.000Z" })] }),
  ];
  const e = calcularEstadisticasFacturacion(rows, REGULAR, AHORA);

  it("agrupa el avance por cantidad de cuotas del plan", () => {
    expect(e.avancePorPlan).toEqual([
      { cuotasPlan: 1, moneda: "US$", solicitudes: 2, contratado: 150, pagado: 0, facturadoSinPagar: 0, porFacturar: 150 },
      { cuotasPlan: 2, moneda: "US$", solicitudes: 1, contratado: 200, pagado: 100, facturadoSinPagar: 100, porFacturar: 0 },
    ]);
  });

  it("agrupa el avance por numero de cuota", () => {
    expect(e.avancePorNumeroCuota).toEqual([
      { numero: 1, moneda: "US$", cuotas: 3, pagadas: 1, facturadasSinPagar: 0, monto: 250, montoPagado: 100 },
      { numero: 2, moneda: "US$", cuotas: 1, pagadas: 0, facturadasSinPagar: 1, monto: 100, montoPagado: 0 },
    ]);
  });

  it("proximas a vencer: solo sin pagar y dentro de 30 dias, ordenadas por fecha", () => {
    expect(e.proximasVencer.tramos).toEqual([
      { tramo: "0-7", moneda: "US$", cuotas: 1, monto: 100 },
      { tramo: "16-30", moneda: "US$", cuotas: 1, monto: 50 },
    ]);
    expect(e.proximasVencer.detalle.map((p) => [p.empresa, p.ruc, p.numero, p.dias, p.facturada])).toEqual([
      ["ACME", "20100000001", 2, 4, true],
      ["BETA", null, 1, 21, false],
    ]);
  });
});

describe("construirReportePendientes", () => {
  const sinOrden: SolicitudSinOrdenPagoRow[] = [
    { solicitudId: "x", empresa: "GAMMA", ruc: "20300000003", standCode: "9", correo: null, moneda: "USD", createdAt: "2026-11-20T15:00:00.000Z" },
  ];
  const rows = [
    fila({
      id: "a",
      standCode: "622, 623",
      iimpContrato: "C-1",
      cuotas: [
        cuota({ numero: 1, estado: ESTADOS_CUOTA.PAGADO, ...FACTURADA, fechaVencimiento: "2026-11-01T00:00:00.000Z" }),
        cuota({ numero: 2, id: "c2", fechaVencimiento: "2026-11-15T00:00:00.000Z" }),
      ],
    }),
    fila({ id: "b", standCode: "624", cuotas: [cuota({ numero: 1, fechaVencimiento: "2026-12-05T00:00:00.000Z" })] }),
  ];
  const r = construirReportePendientes(rows, sinOrden, REGULAR, AHORA);

  it("resume por empresa (RUC + moneda) con porcentajes, vencidas y proximo vencimiento", () => {
    expect(r.empresas).toEqual([
      {
        empresa: "ACME",
        ruc: "20100000001",
        moneda: "US$",
        solicitudes: 2,
        stands: 3,
        cuotas: 3,
        contratado: 300,
        facturado: 100,
        porFacturar: 200,
        cobrado: 100,
        pendienteCobro: 200,
        porcentajeFacturado: 33.3,
        porcentajeCobrado: 33.3,
        cuotasVencidasSinPagar: 1,
        proximoVencimiento: "2026-12-05",
      },
    ]);
  });

  it("detalle por cuota: pendientes primero, con etapa, comprobante y dias", () => {
    expect(r.cuotas.map((c) => [c.standCode, c.numero, c.etapa, c.dias, c.comprobante, c.fechaEmision, c.solicitudAlSie])).toEqual([
      ["622, 623", 2, ETAPAS_COBRANZA_CUOTA.POR_FACTURAR, -14, null, null, true],
      ["624", 1, ETAPAS_COBRANZA_CUOTA.POR_FACTURAR, 6, null, null, false],
      ["622, 623", 1, ETAPAS_COBRANZA_CUOTA.PAGADA, -28, "F001-1", "2026-11-20", true],
    ]);
  });

  it("proximas a vencer y solicitudes sin orden de pago", () => {
    expect(r.proximas.map((c) => [c.standCode, c.tramoProxima])).toEqual([["624", "0-7"]]);
    expect(r.sinOrdenPago).toBe(sinOrden);
  });
});

describe("FacturacionPendientesApplicationService", () => {
  it("aplica el rango de fechas tambien a las solicitudes sin orden de pago", async () => {
    const repo = {
      listar: vi.fn().mockResolvedValue({ data: [fila()], total: 1 }),
      listarSinOrdenPago: vi.fn().mockResolvedValue([
        { solicitudId: "x", empresa: "G", ruc: null, standCode: "9", correo: null, moneda: "USD", createdAt: "2026-10-01T15:00:00.000Z" },
        { solicitudId: "y", empresa: "H", ruc: null, standCode: "8", correo: null, moneda: "USD", createdAt: "2026-11-15T15:00:00.000Z" },
      ]),
    };
    const r = await new FacturacionPendientesApplicationService(repo).obtener({ vista: REGULAR, eventoId: "ev", desde: "2026-11-01" }, AHORA);
    expect(repo.listarSinOrdenPago).toHaveBeenCalledWith({ eventoId: "ev", vista: REGULAR });
    expect(r.sinOrdenPago.map((s) => s.solicitudId)).toEqual(["y"]);
    expect(r.empresas).toHaveLength(1);
  });
});

describe("construirReportePendientes: hoja Seguimiento", () => {
  const E = ETAPAS_SEGUIMIENTO_FACTURACION;
  const etapa = (row: FacturacionRow) => {
    const fila0 = construirReportePendientes([row], [], REGULAR, AHORA).seguimiento[0];
    if (!fila0) throw new Error("sin fila de seguimiento");
    return fila0;
  };

  it("sin contrato IIMP: falta la solicitud de factura y actua el cliente", () => {
    const s = etapa(fila());
    expect(s.etapa).toBe(E.SIN_SOLICITUD);
    expect(s.responsable).toContain("Cliente");
    expect(s.cuotaNumero).toBe(1);
    expect(s.cuotaDias).toBe(32);
  });

  it("solicitud interna sin solicitud: la registra Facturacion IIMP", () => {
    const s = etapa(fila({ tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA }));
    expect(s.etapa).toBe(E.SIN_SOLICITUD);
    expect(s.responsable).toBe(RESPONSABLE_FACTURACION_IIMP);
  });

  it("con contrato y cuota 1 sin factura: falta emitirla en el SIE", () => {
    expect(etapa(fila({ iimpContrato: "0001" })).etapa).toBe(E.FACTURA_POR_EMITIR);
  });

  it("factura emitida: espera el pago o, si vencio, pasa a cobranza", () => {
    expect(etapa(fila({ iimpContrato: "0001", cuotas: [cuota({ ...FACTURADA })] })).etapa).toBe(E.ESPERANDO_PAGO);
    const vencida = etapa(fila({ iimpContrato: "0001", cuotas: [cuota({ ...FACTURADA, fechaVencimiento: "2026-11-15" })] }));
    expect(vencida.etapa).toBe(E.PAGO_VENCIDO);
    expect(vencida.accion).toContain("hace 14 días");
  });

  it("factura anulada por el SIE: volver a emitir", () => {
    const s = etapa(fila({ iimpContrato: "0001", cuotas: [cuota({ ...FACTURADA, documentoSieAnulado: true, documentoSieJustificacion: "RUC errado" })] }));
    expect(s.etapa).toBe(E.FACTURA_ANULADA);
    expect(s.accion).toContain("RUC errado");
  });

  it("cuota 2 lejana con la 1 pagada: al dia; cercana: falta emitir", () => {
    const pagada = cuota({ estado: ESTADOS_CUOTA.PAGADO, ...FACTURADA });
    expect(etapa(fila({ iimpContrato: "0001", cuotas: [pagada, cuota({ id: "c2", numero: 2, fechaVencimiento: "2027-02-15" })] })).etapa).toBe(E.AL_DIA);
    expect(etapa(fila({ iimpContrato: "0001", cuotas: [pagada, cuota({ id: "c2", numero: 2, fechaVencimiento: "2026-12-05" })] })).etapa).toBe(E.FACTURA_POR_EMITIR);
  });

  it("todo pagado: pagada, sin responsable", () => {
    const s = etapa(fila({ iimpContrato: "0001", cuotas: [cuota({ estado: ESTADOS_CUOTA.PAGADO, ...FACTURADA })] }));
    expect(s.etapa).toBe(E.PAGADA);
    expect(s.responsable).toBe("");
    expect(s.porCobrar).toBe(0);
  });

  it("marca la aprobacion legal pendiente y ordena lo urgente primero", () => {
    const r = construirReportePendientes([
      fila({ id: "a", empresaFacturacion: "AL DIA", iimpContrato: "1", cuotas: [cuota({ estado: ESTADOS_CUOTA.PAGADO, ...FACTURADA })] }),
      fila({ id: "b", empresaFacturacion: "VENCIDA", iimpContrato: "2", cuotas: [cuota({ ...FACTURADA, fechaVencimiento: "2026-11-15" })] }),
      fila({ id: "c", empresaFacturacion: "ANTICIPADA", pendienteAprobacionLegal: true }),
    ], [], REGULAR, AHORA);
    expect(r.seguimiento.map((s) => s.empresa)).toEqual(["VENCIDA", "ANTICIPADA", "AL DIA"]);
    expect(r.seguimiento[1]?.pendienteAprobacionLegal).toBe(true);
    expect(r.resumenEtapas.map((g) => [g.etapa, g.solicitudes])).toEqual([[E.PAGO_VENCIDO, 1], [E.SIN_SOLICITUD, 1], [E.PAGADA, 1]]);
  });
});

describe("construirReportePendientes: camino a Facturacion", () => {
  const camino = (row: FacturacionRow) => construirReportePendientes([row], [], REGULAR, AHORA).seguimiento[0]?.camino;

  it("distingue flujo regular, anticipada (aunque el SGC ya apruebe) e interna", () => {
    expect(camino(fila())).toBe(CAMINOS_FACTURACION.REGULAR);
    expect(camino(fila({ facturacionAnticipada: true, pendienteAprobacionLegal: true }))).toBe(CAMINOS_FACTURACION.ANTICIPADA);
    expect(camino(fila({ facturacionAnticipada: true, pendienteAprobacionLegal: false }))).toBe(CAMINOS_FACTURACION.ANTICIPADA);
    expect(camino(fila({ tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO }))).toBe(CAMINOS_FACTURACION.INTERNA);
  });
});
