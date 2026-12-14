import {
  ESTADOS_PAGO_SOLICITUD,
  ESTADOS_REVISION,
  ESTADOS_SOLICITUD,
  ETAPAS_APROBACION_SOLICITUD,
  ETAPAS_SEGUIMIENTO_SOLICITUD,
  ORDEN_EMBUDO_ETAPAS_SOLICITUD,
  REVISION_AREAS,
  SGC_LIFECYCLE_STATUSES,
  type EtapaAprobacionSolicitud,
  type EtapaSeguimientoSolicitud,
} from "@/lib/shared/constants";
import { areasRevisionLocal } from "./revision-areas";
import { contratoClientePendienteFirma, type SolicitudDocumentosGate } from "./solicitud-documentos";
import { sgcAprobado } from "./sgc-estado";
import { pendienteAprobacionLegal } from "./facturacion-anticipada";

/** Datos minimos de una solicitud para calcular su etapa (sirve para la fila de dominio y el DTO). */
export interface SolicitudEtapaLike extends SolicitudDocumentosGate {
  tieneFacturacion: boolean;
  estadoPago?: string | null;
  sgcDevolucionRequiereCambio?: boolean | null;
  revisiones: Array<{ area: string; estado: string }>;
  /** Facturacion anticipada (alquiler regular): entro a Facturacion antes de la aprobacion del SGC. */
  facturacionAnticipadaAt?: Date | string | null;
}

/** true si la solicitud ya entro a Facturacion (orden de pago generada o pago cerrado). */
export function solicitudEnFacturacion(row: SolicitudEtapaLike): boolean {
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
 * Facturacion anticipada: mientras el SGC no apruebe, manda la etapa de revision (la de pago va aparte).
 */
export function etapaAprobacionSolicitud(row: SolicitudEtapaLike): EtapaAprobacionSolicitud | null {
  if (solicitudEnFacturacion(row) && !pendienteAprobacionLegal(row)) return null;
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

/** Conteo por etapa de seguimiento en el orden del embudo; incluye las etapas en cero. */
export function contarPorEtapa(rows: SolicitudEtapaLike[]): Array<{ etapa: EtapaSeguimientoSolicitud; total: number }> {
  const conteo = new Map<EtapaSeguimientoSolicitud, number>();
  for (const row of rows) {
    const etapa = etapaSeguimientoSolicitud(row);
    conteo.set(etapa, (conteo.get(etapa) ?? 0) + 1);
  }
  return ORDEN_EMBUDO_ETAPAS_SOLICITUD.map((etapa) => ({ etapa, total: conteo.get(etapa) ?? 0 }));
}

/** Etapa de seguimiento de cualquier solicitud: aprobacion, en Facturacion o pagada. */
export function etapaSeguimientoSolicitud(row: SolicitudEtapaLike): EtapaSeguimientoSolicitud {
  if (row.estadoPago === ESTADOS_PAGO_SOLICITUD.PAGADO || row.estadoSolicitud === ESTADOS_SOLICITUD.PAGADO) {
    return ETAPAS_SEGUIMIENTO_SOLICITUD.PAGADA;
  }
  return etapaAprobacionSolicitud(row) ?? ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION;
}
