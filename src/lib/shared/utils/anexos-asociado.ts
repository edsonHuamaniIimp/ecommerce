import {
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_SOLICITUD,
  MOTIVOS_CARGA_ANEXO_ASOCIADO,
  ORIGENES_DOCUMENTO,
  PERMISSIONS,
  SGC_LIFECYCLE_STATUSES,
  SGC_STAGES,
  TIPOS_DOCUMENTO_SOLICITUD,
  type MotivoCargaAnexoAsociado,
} from "@/lib/shared/constants";
import { motivoFueraDeVentanaAsociado, type SolicitudVentanaAsociadoLike } from "@/lib/shared/utils/carga-firma-asociado";
import { sgcAprobado } from "@/lib/shared/utils/sgc-estado";
import { esSolicitudAdministrativa } from "@/lib/shared/utils/tipo-solicitud";

/** Datos minimos de la solicitud para saber si admite documentos adicionales del Asociado. */
export interface SolicitudAnexoAsociadoLike {
  tipo?: string | null;
  flgActivo?: boolean | null;
  estadoSolicitud: string;
  sgcLifecycleStatus: string | null;
  sgcStage: string | null;
  /** false = el SGC rechazo sin admitir correccion. */
  sgcDevolucionRequiereCambio?: boolean | null;
  /** Aprobada por Legal sin envio al SGC (contrato firmado por cliente y Gerencia). */
  sgcAprobadoSinEnvio?: boolean | null;
}

interface DocumentoAnexoLike {
  categoria?: string | null;
  origen?: string | null;
  estado?: string | null;
}

/** Quien adjunta y quita documentos adicionales: el administrador y el revisor Asociado. */
export function puedeGestionarAnexosAsociado(permisos: readonly string[]): boolean {
  return (
    permisos.includes(PERMISSIONS.ADMIN_FULL) ||
    permisos.includes(PERMISSIONS.SOLICITUDES_UPLOAD) ||
    permisos.includes(PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO)
  );
}

/**
 * Solicitud regular aprobada por Legal sin pasar por el SGC (el Asociado cargo el contrato firmado por cliente y
 * Gerencia): sus documentos adicionales no viajan a ningun lado y quedan en la solicitud.
 */
export function anexoQuedaEnSolicitud(s: SolicitudAnexoAsociadoLike): boolean {
  return !esSolicitudAdministrativa(s.tipo) && sgcAprobado(s.sgcLifecycleStatus) && s.sgcAprobadoSinEnvio === true;
}

/**
 * Regla unica (cliente y servidor): por que NO se puede adjuntar un documento adicional. `null` = se puede.
 *  - Reserva administrativa (pabellon / stands y auspicios): sin restriccion, como siempre.
 *  - Solicitud regular: mientras el SGC reciba archivos (sin expediente, en borrador, devuelto o rechazado) y
 *    tambien cuando Legal la aprobo sin pasar por el SGC (contrato firmado por cliente y Gerencia).
 */
export function motivoNoCargaAnexoAsociado(s: SolicitudAnexoAsociadoLike): MotivoCargaAnexoAsociado | null {
  if (esSolicitudAdministrativa(s.tipo)) return null;
  if (s.flgActivo === false) return MOTIVOS_CARGA_ANEXO_ASOCIADO.DADA_DE_BAJA;
  const rechazoDefinitivo =
    s.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED && s.sgcDevolucionRequiereCambio === false;
  if (s.estadoSolicitud === ESTADOS_SOLICITUD.RECHAZADO || rechazoDefinitivo) {
    return MOTIVOS_CARGA_ANEXO_ASOCIADO.RECHAZADA;
  }
  if (sgcAprobado(s.sgcLifecycleStatus)) {
    return anexoQuedaEnSolicitud(s) ? null : MOTIVOS_CARGA_ANEXO_ASOCIADO.APROBADA_LEGAL;
  }
  const devuelto =
    s.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
    s.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED;
  if (devuelto) return null;
  if (s.sgcStage !== null && s.sgcStage !== SGC_STAGES.DRAFTING) return MOTIVOS_CARGA_ANEXO_ASOCIADO.EN_REVISION_LEGAL;
  return null;
}

/** Documento adicional que subio el Asociado: el cliente lo ve, pero no lo puede eliminar. */
export function esAnexoDelAsociado(doc: DocumentoAnexoLike): boolean {
  return doc.categoria === TIPOS_DOCUMENTO_SOLICITUD.ANEXO && doc.origen === ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO;
}

/**
 * Un adicional subido por error se quita solo si sigue vigente y la solicitud aun esta en manos del Asociado, o si
 * Legal la aprobo sin pasar por el SGC y aun admite adicionales (nada de eso viajo al SGC).
 */
export function puedeQuitarAnexoAsociado(
  s: SolicitudVentanaAsociadoLike & SolicitudAnexoAsociadoLike,
  doc: DocumentoAnexoLike,
): boolean {
  return (
    esAnexoDelAsociado(doc) &&
    (!doc.estado || doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) &&
    (motivoFueraDeVentanaAsociado(s) === null || (anexoQuedaEnSolicitud(s) && motivoNoCargaAnexoAsociado(s) === null))
  );
}
