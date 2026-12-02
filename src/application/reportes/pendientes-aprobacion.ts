import {
  API_ERROR_CODES,
  ESTADOS_PAGO_SOLICITUD,
  ESTADOS_REVISION,
  ESTADOS_SOLICITUD,
  ETAPAS_APROBACION_ORDEN,
  ETAPAS_APROBACION_SOLICITUD,
  PERMISSIONS,
  RESPONSABLE_POR_ETAPA,
  REVISION_AREAS,
  SGC_LIFECYCLE_STATUSES,
  SOLICITUDES_FILTRO_TIPO,
  SOLICITUDES_FILTRO_TIPO_LABELS,
  TRAMOS_DIAS_SIN_MOVIMIENTO,
  type EtapaAprobacionSolicitud,
  type ResponsableEtapa,
  type SolicitudesFiltroTipo,
  type TramoDiasSinMovimiento,
} from "@/lib/shared/constants";
import { DomainError } from "@/lib/server/router";
import { dateUtils } from "@/lib/shared/utils/date";
import { convertirNeto } from "@/lib/shared/utils/moneda";
import { areasRevisionLocal } from "@/lib/shared/utils/revision-areas";
import { contratoClientePendienteFirma } from "@/lib/shared/utils/solicitud-documentos";
import { sgcAprobado } from "@/lib/shared/utils/sgc-estado";
import type { SolicitudRow } from "@/domain/models/entities";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { MontoMoneda, PendienteAprobacionFila, ReportePendientesAprobacion } from "@/domain/models/reportes";

/** Filas por pagina al recorrer la bandeja completa. */
const FILAS_POR_PAGINA = 200;
/** Tope de seguridad de solicitudes procesadas. */
const MAX_FILAS = 5000;
const MS_DIA = 86_400_000;
const MONEDA_DEFECTO = "USD";

const redondear = (valor: number): number => Math.round((valor + Number.EPSILON) * 100) / 100;

/** true si la solicitud ya entro a Facturacion (orden de pago generada o pago cerrado). */
function yaEnFacturacion(row: SolicitudRow): boolean {
  return (
    row.tieneFacturacion ||
    row.estadoPago === ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO ||
    row.estadoPago === ESTADOS_PAGO_SOLICITUD.PAGADO ||
    row.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE_PAGO ||
    row.estadoSolicitud === ESTADOS_SOLICITUD.PAGADO
  );
}

/**
 * Etapa de aprobacion de una solicitud que aun no llega a Facturacion; null si ya tiene orden de pago.
 * Usa las mismas reglas que la bandeja: estado calculado, revisiones locales, firma del contrato y SGC.
 */
export function etapaAprobacionSolicitud(row: SolicitudRow): EtapaAprobacionSolicitud | null {
  if (yaEnFacturacion(row)) return null;
  const sgcDevuelto =
    row.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED || row.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED;

  if (row.estadoSolicitud === ESTADOS_SOLICITUD.RECHAZADO) return ETAPAS_APROBACION_SOLICITUD.RECHAZADA;
  /* Rechazo del SGC que no admite subsanacion: cierre definitivo. */
  if (row.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED && row.sgcDevolucionRequiereCambio === false) {
    return ETAPAS_APROBACION_SOLICITUD.RECHAZADA;
  }
  if (row.estadoSolicitud === ESTADOS_SOLICITUD.OBSERVADO) {
    return sgcDevuelto ? ETAPAS_APROBACION_SOLICITUD.OBSERVADA_SGC : ETAPAS_APROBACION_SOLICITUD.OBSERVADA_REVISION;
  }
  if (contratoClientePendienteFirma(row)) return ETAPAS_APROBACION_SOLICITUD.CONTRATO_POR_FIRMAR;

  for (const area of areasRevisionLocal(row.revisiones, { sgcEnabled: row.sgcEnabled })) {
    const revision = row.revisiones.find((r) => r.area === area);
    if (!revision || revision.estado === ESTADOS_REVISION.PENDIENTE) {
      return area === REVISION_AREAS.LEGAL ? ETAPAS_APROBACION_SOLICITUD.REVISION_LEGAL : ETAPAS_APROBACION_SOLICITUD.REVISION_ASOCIADO;
    }
  }

  if (row.sgcEstadoEnvio) {
    return sgcAprobado(row.sgcLifecycleStatus) ? ETAPAS_APROBACION_SOLICITUD.APROBADA_SIN_ORDEN : ETAPAS_APROBACION_SOLICITUD.EN_SGC;
  }
  return row.sgcEnabled ? ETAPAS_APROBACION_SOLICITUD.POR_ENVIAR_SGC : ETAPAS_APROBACION_SOLICITUD.APROBADA_SIN_ORDEN;
}

/** Monto de la solicitud: plan de cuotas (lo que pasa a Facturacion) o, sin plan, el precio neto convertido. */
function montoSolicitud(row: SolicitudRow): Pick<PendienteAprobacionFila, "moneda" | "monto" | "montoOrigen"> {
  const cuotas = row.planCuotas?.cuotas ?? [];
  if (cuotas.length > 0) {
    return {
      moneda: row.planCuotas?.moneda ?? row.moneda ?? MONEDA_DEFECTO,
      monto: redondear(cuotas.reduce((total, c) => total + (Number(c.monto) || 0), 0)),
      montoOrigen: "plan",
    };
  }
  const moneda = row.moneda ?? MONEDA_DEFECTO;
  let monto = row.precio ?? 0;
  try {
    monto = convertirNeto(row.precio ?? 0, moneda, row.tipoCambio);
  } catch {
    /* Sin tipo de cambio valido se deja el precio en dolares. */
  }
  return { moneda, monto: redondear(monto), montoOrigen: "precio" };
}

/** Ultima observacion visible para la etapa (comentario del revisor o motivo del SGC). */
function observacionDe(row: SolicitudRow, etapa: EtapaAprobacionSolicitud): string | null {
  const comentarioRevision = (estado: string) =>
    row.revisiones.find((r) => r.estado === estado && r.comentario?.trim())?.comentario?.trim() ?? null;
  const motivoSgc = row.sgcDevolucionMotivo?.trim() || row.sgcSubsanacionMotivo?.trim() || null;
  if (etapa === ETAPAS_APROBACION_SOLICITUD.OBSERVADA_REVISION) return comentarioRevision(ESTADOS_REVISION.OBSERVADO);
  if (etapa === ETAPAS_APROBACION_SOLICITUD.OBSERVADA_SGC) return motivoSgc;
  if (etapa === ETAPAS_APROBACION_SOLICITUD.RECHAZADA) return comentarioRevision(ESTADOS_REVISION.RECHAZADO) ?? motivoSgc;
  return null;
}

function etiquetaTipo(tipo: string | null | undefined): string {
  const clave = (tipo ?? SOLICITUDES_FILTRO_TIPO.REGULAR) as SolicitudesFiltroTipo;
  return SOLICITUDES_FILTRO_TIPO_LABELS[clave] ?? tipo ?? "";
}

function diasEntre(desde: Date | string, hasta: Date): number {
  const ms = dateUtils.toMs(desde);
  return ms === null ? 0 : Math.max(0, Math.floor((hasta.getTime() - ms) / MS_DIA));
}

export function tramoDiasSinMovimiento(dias: number): TramoDiasSinMovimiento {
  return TRAMOS_DIAS_SIN_MOVIMIENTO.find((t) => t.hasta === null || dias <= t.hasta)?.tramo ?? "31+";
}

function sumarMonto(montos: Map<string, number>, moneda: string, monto: number): void {
  montos.set(moneda, (montos.get(moneda) ?? 0) + monto);
}

function listaMontos(montos: Map<string, number>): MontoMoneda[] {
  return [...montos.entries()].map(([moneda, monto]) => ({ moneda, monto: redondear(monto) })).sort((a, b) => b.monto - a.monto);
}

/** Reporte de pendientes de aprobacion. Funcion pura: recibe las solicitudes activas del evento. */
export function construirPendientesAprobacion(rows: SolicitudRow[], ahora: Date): ReportePendientesAprobacion {
  const filas: PendienteAprobacionFila[] = [];
  for (const row of rows) {
    const etapa = etapaAprobacionSolicitud(row);
    if (!etapa) continue;
    filas.push({
      solicitudId: row.id,
      tipo: etiquetaTipo(row.tipo),
      empresa: row.empresa,
      ruc: row.ruc ?? null,
      pais: row.pais ?? null,
      standCodes: row.standCodes?.length ? row.standCodes.join(", ") : row.standCode,
      ...montoSolicitud(row),
      etapa,
      responsable: RESPONSABLE_POR_ETAPA[etapa],
      diasSinMovimiento: diasEntre(row.updatedAt, ahora),
      diasDesdeCreacion: diasEntre(row.createdAt, ahora),
      creada: dateUtils.toIso(new Date(row.createdAt)),
      actualizada: dateUtils.toIso(new Date(row.updatedAt)),
      observacion: observacionDe(row, etapa),
      correo: row.email,
      usuario: row.nombreUsuario ?? null,
    });
  }

  const pendientes = filas.filter((f) => f.etapa !== ETAPAS_APROBACION_SOLICITUD.RECHAZADA);
  const montos = new Map<string, number>();
  const etapas = new Map<EtapaAprobacionSolicitud, { solicitudes: number; montos: Map<string, number> }>();
  const responsables = new Map<ResponsableEtapa, { solicitudes: number; montos: Map<string, number> }>();
  const antiguedad = new Map<TramoDiasSinMovimiento, number>();

  for (const fila of filas) {
    const porEtapa = etapas.get(fila.etapa) ?? { solicitudes: 0, montos: new Map<string, number>() };
    porEtapa.solicitudes += 1;
    sumarMonto(porEtapa.montos, fila.moneda, fila.monto);
    etapas.set(fila.etapa, porEtapa);
  }
  for (const fila of pendientes) {
    sumarMonto(montos, fila.moneda, fila.monto);
    if (fila.responsable) {
      const porResponsable = responsables.get(fila.responsable) ?? { solicitudes: 0, montos: new Map<string, number>() };
      porResponsable.solicitudes += 1;
      sumarMonto(porResponsable.montos, fila.moneda, fila.monto);
      responsables.set(fila.responsable, porResponsable);
    }
    const tramo = tramoDiasSinMovimiento(fila.diasSinMovimiento);
    antiguedad.set(tramo, (antiguedad.get(tramo) ?? 0) + 1);
  }

  const ordenEtapa = (etapa: EtapaAprobacionSolicitud) => ETAPAS_APROBACION_ORDEN.indexOf(etapa);
  return {
    generadoEn: ahora.toISOString(),
    totalPendientes: pendientes.length,
    totalRechazadas: filas.length - pendientes.length,
    montos: listaMontos(montos),
    etapas: ETAPAS_APROBACION_ORDEN.filter((e) => etapas.has(e)).map((etapa) => {
      const valor = etapas.get(etapa) ?? { solicitudes: 0, montos: new Map<string, number>() };
      return { etapa, solicitudes: valor.solicitudes, montos: listaMontos(valor.montos) };
    }),
    responsables: [...responsables.entries()]
      .map(([responsable, valor]) => ({ responsable, solicitudes: valor.solicitudes, montos: listaMontos(valor.montos) }))
      .sort((a, b) => b.solicitudes - a.solicitudes),
    antiguedad: TRAMOS_DIAS_SIN_MOVIMIENTO.map(({ tramo }) => ({ tramo, solicitudes: antiguedad.get(tramo) ?? 0 })),
    filas: filas.sort(
      (a, b) =>
        Number(a.etapa === ETAPAS_APROBACION_SOLICITUD.RECHAZADA) - Number(b.etapa === ETAPAS_APROBACION_SOLICITUD.RECHAZADA) ||
        ordenEtapa(a.etapa) - ordenEtapa(b.etapa) ||
        b.diasSinMovimiento - a.diasSinMovimiento,
    ),
  };
}

/** Recorre la bandeja completa del evento (todas las paginas) y arma el reporte. Requiere permiso de reportes. */
export class PendientesAprobacionApplicationService {
  constructor(private readonly repo: Pick<ISolicitudesRepository, "listar">) {}

  async obtener(
    params: { eventoId: string; tipo?: SolicitudesFiltroTipo },
    permissions: string[],
    ahora: Date = dateUtils.now(),
  ): Promise<ReportePendientesAprobacion> {
    if (!permissions.includes(PERMISSIONS.REPORTES_VIEW) && !permissions.includes(PERMISSIONS.ADMIN_FULL)) {
      throw new DomainError("Sin permiso para ver reportes", API_ERROR_CODES.FORBIDDEN, 403);
    }
    const rows: SolicitudRow[] = [];
    for (let page = 1; rows.length < MAX_FILAS; page += 1) {
      const resultado = await this.repo.listar({ eventoId: params.eventoId, tipo: params.tipo, page, perPage: FILAS_POR_PAGINA });
      rows.push(...resultado.data);
      if (resultado.data.length < FILAS_POR_PAGINA || page >= resultado.totalPages) break;
    }
    return construirPendientesAprobacion(rows, ahora);
  }
}
