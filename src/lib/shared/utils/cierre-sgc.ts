import {
  MOTIVOS_NO_CIERRE_SGC,
  PERMISSIONS,
  RESULTADOS_APROBACION,
  REVISION_AREAS,
  SGC_DOCUMENT_CATEGORIES,
  SGC_ESTADO_ENVIO,
  type MotivoNoCierreSgc,
} from "@/lib/shared/constants";
import { sgcAprobado } from "@/lib/shared/utils/sgc-estado";
import { esSolicitudAdministrativa } from "@/lib/shared/utils/tipo-solicitud";

/** Datos minimos de la solicitud para decidir si su expediente se puede cerrar con el contrato firmado. */
export interface SolicitudCierreSgcLike {
  tipo?: string | null;
  flgActivo?: boolean | null;
  revisiones: Array<{ area: string; estado: string }>;
  sgcEstadoEnvio: string | null;
  sgcLifecycleStatus: string | null;
}

/**
 * Regla unica (cliente y servidor): por que la solicitud NO se puede cerrar en el SGC con el contrato firmado;
 * `null` = se puede, si el SGC tambien lo permite (`cierreSgcDisponible`). Solo regulares: el contrato de pabellones
 * nunca va al SGC y el de auspicios lo crea otro sistema.
 */
export function motivoNoCierreSgc(s: SolicitudCierreSgcLike): MotivoNoCierreSgc | null {
  if (esSolicitudAdministrativa(s.tipo)) return MOTIVOS_NO_CIERRE_SGC.NO_REGULAR;
  if (s.flgActivo === false) return MOTIVOS_NO_CIERRE_SGC.DADA_DE_BAJA;
  if (sgcAprobado(s.sgcLifecycleStatus)) return MOTIVOS_NO_CIERRE_SGC.YA_APROBADA;
  if (s.sgcEstadoEnvio !== SGC_ESTADO_ENVIO.CREADO) return MOTIVOS_NO_CIERRE_SGC.SIN_EXPEDIENTE;
  const asociado = s.revisiones.find((r) => r.area === REVISION_AREAS.ASOCIADO);
  if (asociado?.estado === RESULTADOS_APROBACION.RECHAZADO) return MOTIVOS_NO_CIERRE_SGC.RECHAZADA_ASOCIADO;
  return null;
}

/** Quien cierra: el administrador y el revisor Asociado (igual que la carga del contrato firmado). */
export function puedeCerrarExpedienteSgc(permisos: readonly string[]): boolean {
  return (
    permisos.includes(PERMISSIONS.ADMIN_FULL) ||
    permisos.includes(PERMISSIONS.SOLICITUDES_UPLOAD) ||
    permisos.includes(PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO)
  );
}

/** Lo que informa el SGC sobre el expediente (`GET /contracts/{id}`). */
export interface ExpedienteCierreLike {
  documents?: Array<{ category: string; currentVersionId: string | null }> | null;
  forcedFinalization?: { available: boolean; reason: string | null; completed: unknown } | null;
}

/** El SGC exige que el expediente ya tenga un contrato cargado para admitir el PDF firmado. */
export function tieneContratoEnSgc(expediente: ExpedienteCierreLike): boolean {
  return (expediente.documents ?? []).some((d) => d.category === SGC_DOCUMENT_CATEGORIES.CONTRACT && d.currentVersionId !== null);
}

export interface CierreSgcDisponible {
  disponible: boolean;
  /** Motivo del SGC cuando no lo admite. */
  motivo: string | null;
}

/**
 * Si el SGC admite cerrar el expediente. Sin contrato cargado el SGC responde que no, pero el cierre lo carga antes:
 * no es un bloqueo. Un SGC que aun no informa el campo no lo ofrece.
 */
export function cierreSgcDisponible(expediente: ExpedienteCierreLike): CierreSgcDisponible {
  const estado = expediente.forcedFinalization;
  if (!estado || estado.completed) return { disponible: false, motivo: null };
  if (estado.available || !tieneContratoEnSgc(expediente)) return { disponible: true, motivo: null };
  return { disponible: false, motivo: estado.reason };
}
