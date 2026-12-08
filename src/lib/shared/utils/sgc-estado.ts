import { ESTADOS_REVISION, SGC_LIFECYCLE_STATUSES, SGC_STAGES } from "@/lib/shared/constants";

/** True si la solicitud ya tiene expediente en el SGC (la integración aplica a esa solicitud). */
export function sgcAplica(estadoEnvio: string | null): boolean {
  return estadoEnvio !== null;
}

/** True si el SGC ya aprobó el trámite: Vigente (`active`) o cerrado sin activar
 * (`finalized`) — para stands, la aprobación de Legal/Gerencia es cobrable en ambos. */
export function sgcAprobado(lifecycleStatus: string | null): boolean {
  return (
    lifecycleStatus === SGC_LIFECYCLE_STATUSES.ACTIVE ||
    lifecycleStatus === SGC_LIFECYCLE_STATUSES.FINALIZED
  );
}

/**
 * Revisión completa de una reserva administrativa (PI o auspicios): el Asociado aprobó y, con el SGC
 * habilitado, el SGC también (Vigente o cerrado). Es el estado que deja el contrato firmado por cliente
 * y Gerencia o el vínculo con un expediente trabajado en el SGC.
 */
export function revisionCompletaReserva(
  revisionAsociadoEstado: string | null | undefined,
  lifecycleStatus: string | null,
  sgcEnabled: boolean,
): boolean {
  return revisionAsociadoEstado === ESTADOS_REVISION.APROBADO && (!sgcEnabled || sgcAprobado(lifecycleStatus));
}

/** True mientras el expediente está en la revisión Legal interna del SGC. */
export function sgcEnRevisionLegal(stage: string | null, lifecycleStatus: string | null = null): boolean {
  return (
    stage === SGC_STAGES.INTERNAL_REVIEW &&
    lifecycleStatus !== SGC_LIFECYCLE_STATUSES.OBSERVED &&
    lifecycleStatus !== SGC_LIFECYCLE_STATUSES.REJECTED
  );
}

/**
 * Criterio para habilitar la orden de pago. Si la revisión **Legal está delegada al SGC**
 * (`legalDelegada = true`), la orden espera a que el SGC apruebe (contrato Vigente),
 * exista o no expediente. En flujo legacy (Legal local), basta con las áreas locales.
 */
export function puedeGenerarOrdenPago(legalDelegada: boolean, lifecycleStatus: string | null): boolean {
  return !legalDelegada || sgcAprobado(lifecycleStatus);
}
