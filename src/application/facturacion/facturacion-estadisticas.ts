import {
  DIAS_CUOTAS_PROXIMAS_VENCER,
  ESTADOS_CUOTA,
  ETAPAS_COBRANZA_CUOTA,
  TIPOS_COMPROBANTE,
  TIPOS_DOCUMENTO_EMPRESA,
  TRAMOS_CUOTAS_PROXIMAS,
  VISTAS_FACTURACION,
  type EtapaCobranzaCuota,
  type TramoCuotaProxima,
  type VistaFacturacion,
} from "@/lib/shared/constants";
import type { FacturacionListResult, FacturacionRow, IFacturacionRepository } from "@/domain/ports/facturacion-repository";
import type {
  FacturacionEstadisticasDTO,
  FacturacionEstadisticasPabellonesDTO,
  FacturacionEstadisticasProximaDTO,
  TramoVencidaFacturacion,
} from "@/types/dto/facturacion";

/** Empresas del ranking por moneda. */
const TOP_EMPRESAS = 10;
/** Semanas que muestra la serie de solicitudes nuevas. */
const MAX_SEMANAS = 26;
/** Filas por pagina al recorrer la vista completa (el listado ya filtra por vista y evento). */
const FILAS_POR_PAGINA = 200;
/** Tope de seguridad de filas procesadas por consulta. */
const MAX_FILAS_ESTADISTICAS = 5000;
const SIN_EMPRESA = "Sin empresa";
/** Filas del detalle de cuotas proximas a vencer. */
const MAX_PROXIMAS_DETALLE = 50;
const MS_DIA = 86_400_000;

type Cuota = FacturacionRow["cuotas"][number];

/** Cuota con documento vigente (factura o boleta): misma regla que la bandeja. */
export function cuotaFacturada(c: Cuota): boolean {
  return !c.documentoSieAnulado && Boolean(c.comprobanteFiscal || c.documentoSie || c.iimpDocumento);
}

/** Documento registrado en la cuota (mismo criterio que los filtros del servidor para el embudo). */
function cuotaConDocumento(c: Cuota): boolean {
  return c.comprobanteFiscal !== null || c.documentoSie !== null;
}

/** Fecha AAAA-MM-DD en hora de Peru. */
export function diaLima(valor: Date | string): string {
  return new Date(valor).toLocaleDateString("en-CA", { timeZone: "America/Lima" });
}

/** Lunes (AAAA-MM-DD) de la semana de una fecha AAAA-MM-DD. */
function lunesDe(dia: string): string {
  const fecha = new Date(`${dia}T00:00:00Z`);
  const desdeLunes = (fecha.getUTCDay() + 6) % 7;
  return new Date(fecha.getTime() - desdeLunes * MS_DIA).toISOString().slice(0, 10);
}

function acumular<T>(mapa: Map<string, T>, clave: string, crear: () => T): T {
  let valor = mapa.get(clave);
  if (!valor) {
    valor = crear();
    mapa.set(clave, valor);
  }
  return valor;
}

const redondear = (valor: number): number => Math.round((valor + Number.EPSILON) * 100) / 100;

/** Etapa de cobranza de una cuota: pagada, facturada sin pagar o por facturar. */
export function etapaCobranzaCuota(c: Cuota): EtapaCobranzaCuota {
  if (c.estado === ESTADOS_CUOTA.PAGADO) return ETAPAS_COBRANZA_CUOTA.PAGADA;
  return cuotaFacturada(c) ? ETAPAS_COBRANZA_CUOTA.FACTURADA_SIN_PAGAR : ETAPAS_COBRANZA_CUOTA.POR_FACTURAR;
}

/** Dias desde hoy (AAAA-MM-DD Peru) hasta el vencimiento; negativo si ya vencio. null sin fecha. */
export function diasHastaVencimiento(fechaVencimiento: string | null, hoy: string): number | null {
  if (!fechaVencimiento) return null;
  const dia = fechaVencimiento.slice(0, 10);
  return Math.round((new Date(`${dia}T00:00:00Z`).getTime() - new Date(`${hoy}T00:00:00Z`).getTime()) / MS_DIA);
}

/** Tramo de una cuota proxima a vencer (0..DIAS_CUOTAS_PROXIMAS_VENCER dias); null si queda fuera. */
export function tramoProximaDe(dias: number): TramoCuotaProxima | null {
  if (dias < 0 || dias > DIAS_CUOTAS_PROXIMAS_VENCER) return null;
  return TRAMOS_CUOTAS_PROXIMAS.find((t) => dias <= t.hasta)?.tramo ?? null;
}

function tramoDe(diasVencida: number): TramoVencidaFacturacion {
  if (diasVencida <= 30) return "1-30";
  if (diasVencida <= 60) return "31-60";
  return "61+";
}

/**
 * Agregados de una vista de Facturacion. Funcion pura: recibe las filas ya filtradas por vista/evento/fechas.
 * Los montos se agrupan por moneda (nunca se suman monedas distintas).
 */
export function calcularEstadisticasFacturacion(
  rows: FacturacionRow[],
  vista: VistaFacturacion,
  ahora: Date,
): Omit<FacturacionEstadisticasDTO, "pabellones"> {
  const hoy = diaLima(ahora);
  const hoyMs = new Date(`${hoy}T00:00:00Z`).getTime();

  const solicitudes = { total: rows.length, sinSolicitud: 0, conSolicitudSinFactura: 0, conFactura: 0, anuladas: 0 };
  const montos = new Map<string, { moneda: string; solicitudes: number; contratado: number; facturado: number; cobrado: number }>();
  const calendario = new Map<string, { mes: string; moneda: string; facturado: number; porFacturar: number }>();
  const vencidas = new Map<string, { tramo: TramoVencidaFacturacion; moneda: string; cuotas: number; monto: number }>();
  const empresas = new Map<string, { empresa: string; moneda: string; monto: number; solicitudes: number }>();
  const semanas = new Map<string, number>();
  const tiposPago = new Map<string, number>();
  const planes = new Map<string, { cuotasPlan: number; moneda: string; solicitudes: number; contratado: number; pagado: number; facturadoSinPagar: number; porFacturar: number }>();
  const porNumero = new Map<string, { numero: number; moneda: string; cuotas: number; pagadas: number; facturadasSinPagar: number; monto: number; montoPagado: number }>();
  const proximasTramos = new Map<string, { tramo: TramoCuotaProxima; moneda: string; cuotas: number; monto: number }>();
  const proximas: FacturacionEstadisticasProximaDTO[] = [];

  for (const row of rows) {
    /* Embudo: mismas definiciones que los filtros `requerimiento` de la bandeja. */
    const conDocumento = row.cuotas.some(cuotaConDocumento);
    if (row.iimpContrato === null) solicitudes.sinSolicitud += 1;
    if (row.iimpContrato !== null && !conDocumento) solicitudes.conSolicitudSinFactura += 1;
    if (conDocumento) solicitudes.conFactura += 1;
    if (row.cuotas.some((c) => c.documentoSieAnulado)) solicitudes.anuladas += 1;

    const acumuladoMoneda = acumular(montos, row.moneda, () => ({ moneda: row.moneda, solicitudes: 0, contratado: 0, facturado: 0, cobrado: 0 }));
    acumuladoMoneda.solicitudes += 1;
    const empresa = acumular(empresas, `${row.empresaFacturacion?.trim() || SIN_EMPRESA}|${row.moneda}`, () => ({
      empresa: row.empresaFacturacion?.trim() || SIN_EMPRESA,
      moneda: row.moneda,
      monto: 0,
      solicitudes: 0,
    }));
    empresa.solicitudes += 1;
    const plan = acumular(planes, `${row.cuotas.length}|${row.moneda}`, () => ({
      cuotasPlan: row.cuotas.length, moneda: row.moneda, solicitudes: 0, contratado: 0, pagado: 0, facturadoSinPagar: 0, porFacturar: 0,
    }));
    plan.solicitudes += 1;

    for (const cuota of row.cuotas) {
      const etapa = etapaCobranzaCuota(cuota);
      plan.contratado += cuota.monto;
      if (etapa === ETAPAS_COBRANZA_CUOTA.PAGADA) plan.pagado += cuota.monto;
      else if (etapa === ETAPAS_COBRANZA_CUOTA.FACTURADA_SIN_PAGAR) plan.facturadoSinPagar += cuota.monto;
      else plan.porFacturar += cuota.monto;

      const numero = acumular(porNumero, `${cuota.numero}|${row.moneda}`, () => ({
        numero: cuota.numero, moneda: row.moneda, cuotas: 0, pagadas: 0, facturadasSinPagar: 0, monto: 0, montoPagado: 0,
      }));
      numero.cuotas += 1;
      numero.monto += cuota.monto;
      if (etapa === ETAPAS_COBRANZA_CUOTA.PAGADA) {
        numero.pagadas += 1;
        numero.montoPagado += cuota.monto;
      }
      if (etapa === ETAPAS_COBRANZA_CUOTA.FACTURADA_SIN_PAGAR) numero.facturadasSinPagar += 1;

      const dias = diasHastaVencimiento(cuota.fechaVencimiento, hoy);
      const tramoProxima = etapa !== ETAPAS_COBRANZA_CUOTA.PAGADA && dias !== null ? tramoProximaDe(dias) : null;
      if (tramoProxima && dias !== null && cuota.fechaVencimiento) {
        const acumuladoProxima = acumular(proximasTramos, `${tramoProxima}|${row.moneda}`, () => ({ tramo: tramoProxima, moneda: row.moneda, cuotas: 0, monto: 0 }));
        acumuladoProxima.cuotas += 1;
        acumuladoProxima.monto += cuota.monto;
        proximas.push({
          facturacionId: row.id,
          solicitudId: row.solicitudId,
          empresa: row.empresaFacturacion?.trim() || SIN_EMPRESA,
          ruc: row.rucFacturacion ?? null,
          standCode: row.standCode,
          numero: cuota.numero,
          totalCuotas: row.cuotas.length,
          monto: redondear(cuota.monto),
          moneda: row.moneda,
          fechaVencimiento: cuota.fechaVencimiento.slice(0, 10),
          dias,
          facturada: etapa === ETAPAS_COBRANZA_CUOTA.FACTURADA_SIN_PAGAR,
        });
      }
      const facturada = cuotaFacturada(cuota);
      acumuladoMoneda.contratado += cuota.monto;
      empresa.monto += cuota.monto;
      if (facturada) acumuladoMoneda.facturado += cuota.monto;
      if (cuota.estado === ESTADOS_CUOTA.PAGADO) acumuladoMoneda.cobrado += cuota.monto;

      if (cuota.fechaVencimiento) {
        const dia = cuota.fechaVencimiento.slice(0, 10);
        const mes = acumular(calendario, `${dia.slice(0, 7)}|${row.moneda}`, () => ({ mes: dia.slice(0, 7), moneda: row.moneda, facturado: 0, porFacturar: 0 }));
        if (facturada) mes.facturado += cuota.monto;
        else mes.porFacturar += cuota.monto;

        const diasVencida = Math.floor((hoyMs - new Date(`${dia}T00:00:00Z`).getTime()) / MS_DIA);
        if (!facturada && diasVencida > 0) {
          const tramo = tramoDe(diasVencida);
          const acumuladoTramo = acumular(vencidas, `${tramo}|${row.moneda}`, () => ({ tramo, moneda: row.moneda, cuotas: 0, monto: 0 }));
          acumuladoTramo.cuotas += 1;
          acumuladoTramo.monto += cuota.monto;
        }
      }
    }

    const semana = lunesDe(diaLima(row.createdAt));
    semanas.set(semana, (semanas.get(semana) ?? 0) + 1);
    tiposPago.set(row.tipo, (tiposPago.get(row.tipo) ?? 0) + 1);
  }

  /* Semanas consecutivas (con ceros) para que la serie no salte huecos; solo las ultimas. */
  const serieSemanas: Array<{ semana: string; solicitudes: number }> = [];
  const ordenadas = [...semanas.keys()].sort();
  if (ordenadas.length > 0) {
    const ultima = ordenadas[ordenadas.length - 1] as string;
    let cursor = ordenadas[0] as string;
    while (cursor <= ultima) {
      serieSemanas.push({ semana: cursor, solicitudes: semanas.get(cursor) ?? 0 });
      cursor = new Date(new Date(`${cursor}T00:00:00Z`).getTime() + 7 * MS_DIA).toISOString().slice(0, 10);
    }
  }

  const topPorMoneda = new Map<string, Array<{ empresa: string; moneda: string; monto: number; solicitudes: number }>>();
  for (const e of empresas.values()) {
    const lista = acumular(topPorMoneda, e.moneda, () => []);
    lista.push({ ...e, monto: redondear(e.monto) });
  }

  return {
    vista,
    generadoEn: ahora.toISOString(),
    solicitudes,
    montos: [...montos.values()]
      .map((m) => ({
        moneda: m.moneda,
        solicitudes: m.solicitudes,
        contratado: redondear(m.contratado),
        facturado: redondear(m.facturado),
        porFacturar: redondear(m.contratado - m.facturado),
        cobrado: redondear(m.cobrado),
        pendienteCobro: redondear(m.contratado - m.cobrado),
      }))
      .sort((a, b) => b.contratado - a.contratado),
    calendario: [...calendario.values()]
      .map((c) => ({ ...c, facturado: redondear(c.facturado), porFacturar: redondear(c.porFacturar) }))
      .sort((a, b) => a.mes.localeCompare(b.mes) || a.moneda.localeCompare(b.moneda)),
    vencidasSinFactura: [...vencidas.values()]
      .map((v) => ({ ...v, monto: redondear(v.monto) }))
      .sort((a, b) => a.tramo.localeCompare(b.tramo) || a.moneda.localeCompare(b.moneda)),
    topEmpresas: [...topPorMoneda.values()].flatMap((lista) =>
      lista.sort((a, b) => b.monto - a.monto || a.empresa.localeCompare(b.empresa)).slice(0, TOP_EMPRESAS),
    ),
    solicitudesPorSemana: serieSemanas.slice(-MAX_SEMANAS),
    tiposPago: [...tiposPago.entries()].map(([tipo, cantidad]) => ({ tipo, solicitudes: cantidad })).sort((a, b) => b.solicitudes - a.solicitudes),
    avancePorPlan: [...planes.values()]
      .map((p) => ({
        ...p,
        contratado: redondear(p.contratado),
        pagado: redondear(p.pagado),
        facturadoSinPagar: redondear(p.facturadoSinPagar),
        porFacturar: redondear(p.porFacturar),
      }))
      .sort((a, b) => a.cuotasPlan - b.cuotasPlan || a.moneda.localeCompare(b.moneda)),
    avancePorNumeroCuota: [...porNumero.values()]
      .map((n) => ({ ...n, monto: redondear(n.monto), montoPagado: redondear(n.montoPagado) }))
      .sort((a, b) => a.numero - b.numero || a.moneda.localeCompare(b.moneda)),
    proximasVencer: {
      tramos: [...proximasTramos.values()]
        .map((t) => ({ ...t, monto: redondear(t.monto) }))
        .sort((a, b) => a.tramo.localeCompare(b.tramo, undefined, { numeric: true }) || a.moneda.localeCompare(b.moneda)),
      detalle: proximas
        .sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento) || a.empresa.localeCompare(b.empresa))
        .slice(0, MAX_PROXIMAS_DETALLE),
    },
  };
}

/** Panel de pabellones internacionales: comprobantes pedidos, empresas extranjeras y programadas vigentes. */
export function calcularPanelPabellones(
  rows: FacturacionRow[],
  programadas: ReadonlyArray<{ estado: string; ultimoError?: string | null }>,
): FacturacionEstadisticasPabellonesDTO {
  const comprobantes = { factura: 0, boleta: 0, sinDato: 0 };
  let empresasExtranjeras = 0;
  for (const row of rows) {
    if (row.comprobanteSolicitado === TIPOS_COMPROBANTE.FACTURA) comprobantes.factura += 1;
    else if (row.comprobanteSolicitado === TIPOS_COMPROBANTE.BOLETA) comprobantes.boleta += 1;
    else comprobantes.sinDato += 1;
    if (row.tipoDocumentoFacturacion === TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO) empresasExtranjeras += 1;
  }
  return {
    comprobantes,
    empresasExtranjeras,
    programadas: {
      pendientes: programadas.filter((p) => !p.ultimoError && p.estado !== "error").length,
      conError: programadas.filter((p) => Boolean(p.ultimoError) || p.estado === "error").length,
    },
  };
}

export interface FiltrosEstadisticasFacturacion {
  vista: VistaFacturacion;
  eventoId?: string;
  /** AAAA-MM-DD inclusive (hora de Peru) sobre la fecha de creacion de la solicitud. */
  desde?: string;
  hasta?: string;
}

/** Recorre la vista completa de Facturacion (con tope de filas) y aplica el rango de fechas de creacion. */
export async function cargarFilasFacturacion(
  repo: Pick<IFacturacionRepository, "listar">,
  filtros: FiltrosEstadisticasFacturacion,
): Promise<FacturacionRow[]> {
  const filas: FacturacionRow[] = [];
  for (let page = 1; filas.length < MAX_FILAS_ESTADISTICAS; page += 1) {
    const resultado: FacturacionListResult = await repo.listar({ page, perPage: FILAS_POR_PAGINA, eventoId: filtros.eventoId, vista: filtros.vista });
    filas.push(...resultado.data);
    if (resultado.data.length < FILAS_POR_PAGINA || filas.length >= resultado.total) break;
  }
  return filas.filter((r) => {
    const dia = diaLima(r.createdAt);
    return (!filtros.desde || dia >= filtros.desde) && (!filtros.hasta || dia <= filtros.hasta);
  });
}

/** Servicio de estadisticas de Facturacion: recorre la vista completa y delega el calculo a funciones puras. */
export class FacturacionEstadisticasApplicationService {
  constructor(
    private readonly repo: Pick<IFacturacionRepository, "listar">,
    private readonly programadas: { vigentes(solicitudIds: string[]): Promise<Array<{ estado: string; ultimoError?: string | null }>> },
  ) {}

  async obtener(filtros: FiltrosEstadisticasFacturacion, ahora: Date = new Date()): Promise<FacturacionEstadisticasDTO> {
    const rows = await cargarFilasFacturacion(this.repo, filtros);
    const base = calcularEstadisticasFacturacion(rows, filtros.vista, ahora);
    if (filtros.vista !== VISTAS_FACTURACION.PABELLONES_INTERNACIONALES) return base;
    const programadas = await this.programadas.vigentes(rows.map((r) => r.solicitudId));
    return { ...base, pabellones: calcularPanelPabellones(rows, programadas) };
  }
}
