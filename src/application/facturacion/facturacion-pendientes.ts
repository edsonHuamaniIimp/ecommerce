import {
  CAMINOS_FACTURACION,
  DIAS_ANTICIPACION_CUOTA,
  ESTADOS_CUOTA,
  ETAPAS_COBRANZA_CUOTA,
  ETAPAS_SEGUIMIENTO_FACTURACION,
  ORDEN_ETAPAS_SEGUIMIENTO_FACTURACION,
  RESPONSABLE_FACTURACION_IIMP,
  RESPONSABLE_SEGUIMIENTO_FACTURACION_LABELS,
  type CaminoFacturacion,
  type EtapaSeguimientoFacturacion,
  type VistaFacturacion,
} from "@/lib/shared/constants";
import { numberUtils } from "@/lib/shared/utils/number";
import { esSolicitudAdministrativa, esSolicitudConAuspicios } from "@/lib/shared/utils/tipo-solicitud";
import type { FacturacionRow, IFacturacionRepository, SolicitudSinOrdenPagoRow } from "@/domain/ports/facturacion-repository";
import type {
  PendientesCuotaFila,
  PendientesEmpresaFila,
  PendientesEtapaResumenFila,
  PendientesSolicitudFila,
  ReportePendientesFacturacion,
} from "@/domain/models/facturacion-pendientes";
import {
  cargarFilasFacturacion,
  cuotaFacturada,
  diaLima,
  diasHastaVencimiento,
  etapaCobranzaCuota,
  tramoProximaDe,
  type FiltrosEstadisticasFacturacion,
} from "@/application/facturacion/facturacion-estadisticas";

type Cuota = FacturacionRow["cuotas"][number];

const SIN_EMPRESA = "Sin empresa";
const SIN_STAND = "—";

const redondear = (valor: number): number => Math.round((valor + Number.EPSILON) * 100) / 100;

/** Comprobante vigente de la cuota en texto (tipo y numero); null si no hay. */
function textoComprobante(c: Cuota): string | null {
  if (!cuotaFacturada(c)) return null;
  if (c.comprobanteFiscal) return `${c.comprobanteFiscal.tipo} ${c.comprobanteFiscal.numero}`;
  if (c.iimpDocumento) return `${c.iimpDocumento.serie}-${c.iimpDocumento.numero}`;
  return c.documentoSie;
}

/** Fecha de emision (AAAA-MM-DD) del comprobante vigente; null si no hay. */
function fechaEmision(c: Cuota): string | null {
  if (!cuotaFacturada(c)) return null;
  const fecha = c.documentoSieFechaEmision ?? c.iimpDocumento?.fechaEmision ?? c.comprobanteFiscal?.at ?? null;
  return fecha ? fecha.slice(0, 10) : null;
}

function contarStands(standCode: string): number {
  return standCode.split(",").map((s) => s.trim()).filter((s) => s && s !== SIN_STAND).length;
}

const textoDias = (n: number): string => `${n} día${n === 1 ? "" : "s"}`;

/** Etapa, responsable y "que falta hacer" de una solicitud segun su cuota en curso (la primera sin pagar). */
function etapaDeSolicitud(
  row: FacturacionRow,
  enCurso: Cuota | null,
  diasCuota: number | null,
): { etapa: EtapaSeguimientoFacturacion; responsable: string; accion: string } {
  const con = (etapa: EtapaSeguimientoFacturacion, accion: string, responsable = RESPONSABLE_SEGUIMIENTO_FACTURACION_LABELS[etapa]) =>
    ({ etapa, responsable, accion });
  if (!enCurso) return con(ETAPAS_SEGUIMIENTO_FACTURACION.PAGADA, "Nada: todas las cuotas están pagadas.");
  const n = enCurso.numero;

  if (cuotaFacturada(enCurso)) {
    if (diasCuota !== null && diasCuota < 0) {
      return con(ETAPAS_SEGUIMIENTO_FACTURACION.PAGO_VENCIDO, `Cobrar la cuota ${n}: venció hace ${textoDias(-diasCuota)} y no tiene pago registrado. Si el cliente ya pagó, registrar el pago.`);
    }
    return con(
      ETAPAS_SEGUIMIENTO_FACTURACION.ESPERANDO_PAGO,
      `El cliente debe pagar la cuota ${n}${diasCuota === 0 ? " (vence hoy)" : diasCuota !== null ? ` (vence en ${textoDias(diasCuota)})` : ""}. Si ya pagó, registrar el pago.`,
    );
  }
  if (enCurso.documentoSieAnulado) {
    const motivo = enCurso.documentoSieJustificacion?.trim();
    return con(ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_ANULADA, `El SIE anuló o rechazó la factura de la cuota ${n}${motivo ? ` (${motivo})` : ""}. Volver a emitirla.`);
  }

  /* Regular y PI: una sola solicitud registra la reserva en el SIE. Stands y auspicios: se solicita cada cuota. */
  const tieneSolicitud = esSolicitudConAuspicios(row.tipoSolicitud)
    ? (enCurso.montoSolicitado ?? 0) > 0
    : row.iimpContrato !== null;
  if (!tieneSolicitud) {
    return esSolicitudAdministrativa(row.tipoSolicitud)
      ? con(ETAPAS_SEGUIMIENTO_FACTURACION.SIN_SOLICITUD, `Facturación debe registrar la solicitud de factura de la cuota ${n} desde la bandeja.`, RESPONSABLE_FACTURACION_IIMP)
      : con(ETAPAS_SEGUIMIENTO_FACTURACION.SIN_SOLICITUD, `El cliente debe enviar su solicitud de factura (cuota ${n}) desde "Mis documentos". Facturación también puede registrarla desde la bandeja.`);
  }
  if (n > 1 && diasCuota !== null && diasCuota > DIAS_ANTICIPACION_CUOTA) {
    return con(ETAPAS_SEGUIMIENTO_FACTURACION.AL_DIA, `Nada por ahora: la factura de la cuota ${n} se emite cerca de su vencimiento (faltan ${textoDias(diasCuota)}).`);
  }
  return con(
    ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_POR_EMITIR,
    `Emitir la factura de la cuota ${n} en el SIE${diasCuota !== null && diasCuota < 0 ? ` (la cuota venció hace ${textoDias(-diasCuota)})` : ""}.`,
  );
}

/** Como llego la solicitud a Facturacion. */
function caminoDe(row: FacturacionRow): CaminoFacturacion {
  if (esSolicitudAdministrativa(row.tipoSolicitud)) return CAMINOS_FACTURACION.INTERNA;
  return row.facturacionAnticipada ? CAMINOS_FACTURACION.ANTICIPADA : CAMINOS_FACTURACION.REGULAR;
}

/** Hoja "Seguimiento": una fila por solicitud con su etapa y quien debe actuar. */
function filaSeguimiento(row: FacturacionRow, hoy: string): PendientesSolicitudFila {
  const cuotas = [...row.cuotas].sort((a, b) => a.numero - b.numero);
  const enCurso = cuotas.find((c) => c.estado !== ESTADOS_CUOTA.PAGADO) ?? null;
  const diasCuota = enCurso ? diasHastaVencimiento(enCurso.fechaVencimiento, hoy) : null;
  const contratado = redondear(cuotas.reduce((t, c) => t + c.monto, 0));
  const cobrado = redondear(cuotas.filter((c) => c.estado === ESTADOS_CUOTA.PAGADO).reduce((t, c) => t + c.monto, 0));
  const { etapa, responsable, accion } = etapaDeSolicitud(row, enCurso, diasCuota);
  return {
    empresa: row.empresaFacturacion?.trim() || SIN_EMPRESA,
    ruc: row.rucFacturacion ?? null,
    standCode: row.standCode,
    iimpContrato: row.iimpContrato,
    correo: row.correoSolicitante,
    moneda: row.moneda,
    contratado,
    facturado: redondear(cuotas.filter(cuotaFacturada).reduce((t, c) => t + c.monto, 0)),
    cobrado,
    porCobrar: redondear(contratado - cobrado),
    totalCuotas: cuotas.length,
    cuotasPagadas: cuotas.filter((c) => c.estado === ESTADOS_CUOTA.PAGADO).length,
    etapa,
    responsable,
    accion,
    cuotaNumero: enCurso?.numero ?? null,
    cuotaMonto: enCurso ? redondear(enCurso.monto) : null,
    cuotaVencimiento: enCurso?.fechaVencimiento ? enCurso.fechaVencimiento.slice(0, 10) : null,
    cuotaDias: diasCuota,
    camino: caminoDe(row),
    pendienteAprobacionLegal: row.pendienteAprobacionLegal === true,
    fechaIngreso: diaLima(row.createdAt),
  };
}

/** Solicitudes ordenadas: primero lo urgente (vencidas), luego por dias al vencimiento y empresa. */
function ordenarSeguimiento(filas: PendientesSolicitudFila[]): PendientesSolicitudFila[] {
  const orden = (e: EtapaSeguimientoFacturacion) => ORDEN_ETAPAS_SEGUIMIENTO_FACTURACION.indexOf(e);
  return [...filas].sort((a, b) =>
    orden(a.etapa) - orden(b.etapa)
    || (a.cuotaDias ?? Number.MAX_SAFE_INTEGER) - (b.cuotaDias ?? Number.MAX_SAFE_INTEGER)
    || a.empresa.localeCompare(b.empresa));
}

/** Cuantas solicitudes hay por etapa y moneda, y cuanto falta cobrar. */
function resumirEtapas(filas: PendientesSolicitudFila[]): PendientesEtapaResumenFila[] {
  const grupos = new Map<string, PendientesEtapaResumenFila>();
  for (const f of filas) {
    const clave = `${f.etapa}|${f.moneda}`;
    const g = grupos.get(clave) ?? { etapa: f.etapa, moneda: f.moneda, solicitudes: 0, porCobrar: 0 };
    g.solicitudes += 1;
    g.porCobrar = redondear(g.porCobrar + f.porCobrar);
    grupos.set(clave, g);
  }
  const orden = (e: EtapaSeguimientoFacturacion) => ORDEN_ETAPAS_SEGUIMIENTO_FACTURACION.indexOf(e);
  return [...grupos.values()].sort((a, b) => orden(a.etapa) - orden(b.etapa) || a.moneda.localeCompare(b.moneda));
}

/**
 * Datos del Excel de pendientes de facturar. Funcion pura: filas ya filtradas por vista/evento/fechas.
 * Los montos se agrupan por moneda (nunca se suman monedas distintas).
 */
export function construirReportePendientes(
  rows: FacturacionRow[],
  sinOrdenPago: SolicitudSinOrdenPagoRow[],
  vista: VistaFacturacion,
  ahora: Date,
): ReportePendientesFacturacion {
  const hoy = diaLima(ahora);
  const empresas = new Map<string, Omit<PendientesEmpresaFila, "porcentajeFacturado" | "porcentajeCobrado">>();
  const cuotas: PendientesCuotaFila[] = [];

  for (const row of rows) {
    const nombre = row.empresaFacturacion?.trim() || SIN_EMPRESA;
    const ruc = row.rucFacturacion ?? null;
    const clave = `${ruc ?? nombre.toUpperCase()}|${row.moneda}`;
    let empresa = empresas.get(clave);
    if (!empresa) {
      empresa = {
        empresa: nombre, ruc, moneda: row.moneda, solicitudes: 0, stands: 0, cuotas: 0, contratado: 0,
        facturado: 0, porFacturar: 0, cobrado: 0, pendienteCobro: 0, cuotasVencidasSinPagar: 0, proximoVencimiento: null,
      };
      empresas.set(clave, empresa);
    }
    empresa.solicitudes += 1;
    empresa.stands += contarStands(row.standCode);

    for (const cuota of row.cuotas) {
      const etapa = etapaCobranzaCuota(cuota);
      const facturada = cuotaFacturada(cuota);
      const pagada = etapa === ETAPAS_COBRANZA_CUOTA.PAGADA;
      const dias = diasHastaVencimiento(cuota.fechaVencimiento, hoy);
      const fechaVencimiento = cuota.fechaVencimiento ? cuota.fechaVencimiento.slice(0, 10) : null;

      empresa.cuotas += 1;
      empresa.contratado += cuota.monto;
      if (facturada) empresa.facturado += cuota.monto;
      if (pagada) empresa.cobrado += cuota.monto;
      if (!pagada && dias !== null && dias < 0) empresa.cuotasVencidasSinPagar += 1;
      if (!pagada && fechaVencimiento && dias !== null && dias >= 0 && (!empresa.proximoVencimiento || fechaVencimiento < empresa.proximoVencimiento)) {
        empresa.proximoVencimiento = fechaVencimiento;
      }

      cuotas.push({
        empresa: nombre,
        ruc,
        standCode: row.standCode,
        iimpContrato: row.iimpContrato,
        moneda: row.moneda,
        numero: cuota.numero,
        totalCuotas: row.cuotas.length,
        monto: redondear(cuota.monto),
        fechaVencimiento,
        dias,
        etapa,
        comprobante: textoComprobante(cuota),
        fechaEmision: fechaEmision(cuota),
        solicitudAlSie: row.iimpContrato !== null,
        tramoProxima: !pagada && dias !== null ? tramoProximaDe(dias) : null,
      });
    }
  }

  const ordenEtapa = { [ETAPAS_COBRANZA_CUOTA.POR_FACTURAR]: 0, [ETAPAS_COBRANZA_CUOTA.FACTURADA_SIN_PAGAR]: 1, [ETAPAS_COBRANZA_CUOTA.PAGADA]: 2 };
  const porVencimiento = (a: PendientesCuotaFila, b: PendientesCuotaFila) =>
    (a.fechaVencimiento ?? "9999").localeCompare(b.fechaVencimiento ?? "9999") || a.empresa.localeCompare(b.empresa) || a.numero - b.numero;

  const seguimiento = ordenarSeguimiento(rows.map((row) => filaSeguimiento(row, hoy)));

  return {
    vista,
    generadoEn: ahora,
    seguimiento,
    resumenEtapas: resumirEtapas(seguimiento),
    empresas: [...empresas.values()]
      .map((e) => {
        const contratado = redondear(e.contratado);
        const facturado = redondear(e.facturado);
        const cobrado = redondear(e.cobrado);
        return {
          ...e,
          contratado,
          facturado,
          porFacturar: redondear(contratado - facturado),
          cobrado,
          pendienteCobro: redondear(contratado - cobrado),
          porcentajeFacturado: numberUtils.porcentaje(facturado, contratado),
          porcentajeCobrado: numberUtils.porcentaje(cobrado, contratado),
        };
      })
      .sort((a, b) => b.porFacturar - a.porFacturar || b.pendienteCobro - a.pendienteCobro || a.empresa.localeCompare(b.empresa)),
    cuotas: [...cuotas].sort((a, b) => ordenEtapa[a.etapa] - ordenEtapa[b.etapa] || porVencimiento(a, b)),
    proximas: cuotas.filter((c) => c.tramoProxima !== null).sort(porVencimiento),
    sinOrdenPago,
  };
}

/** Reporte de pendientes de facturar de una vista: misma base que las estadisticas + solicitudes sin orden de pago. */
export class FacturacionPendientesApplicationService {
  constructor(private readonly repo: Pick<IFacturacionRepository, "listar" | "listarSinOrdenPago">) {}

  async obtener(filtros: FiltrosEstadisticasFacturacion, ahora: Date = new Date()): Promise<ReportePendientesFacturacion> {
    const [rows, sinOrden] = await Promise.all([
      cargarFilasFacturacion(this.repo, filtros),
      this.repo.listarSinOrdenPago({ eventoId: filtros.eventoId, vista: filtros.vista }),
    ]);
    const sinOrdenEnRango = sinOrden.filter((s) => {
      const dia = diaLima(s.createdAt);
      return (!filtros.desde || dia >= filtros.desde) && (!filtros.hasta || dia <= filtros.hasta);
    });
    return construirReportePendientes(rows, sinOrdenEnRango, filtros.vista, ahora);
  }
}
