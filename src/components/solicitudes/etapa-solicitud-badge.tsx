import { Badge } from "@nrivera-iimp/ui-kit-iimp";
import {
  BADGE_STYLES,
  ETAPAS_SEGUIMIENTO_SOLICITUD,
  ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS,
  type EtapaSeguimientoSolicitud,
} from "@/lib/shared/constants";

/** Color del badge por etapa: en revision (info), espera al cliente u observada (warning), cobranza (indigo), cierre. */
const ESTILO_POR_ETAPA: Record<EtapaSeguimientoSolicitud, string> = {
  [ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_ASOCIADO]: BADGE_STYLES.INFO,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.OBSERVADA_REVISION]: BADGE_STYLES.WARNING,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.CONTRATO_POR_FIRMAR]: BADGE_STYLES.WARNING,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_LEGAL]: BADGE_STYLES.INFO,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.POR_ENVIAR_SGC]: BADGE_STYLES.INFO,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.EN_SGC]: BADGE_STYLES.INFO,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.OBSERVADA_SGC]: BADGE_STYLES.WARNING,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.APROBADA_SIN_ORDEN]: BADGE_STYLES.INDIGO,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.RECHAZADA]: BADGE_STYLES.DESTRUCTIVE,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION]: BADGE_STYLES.INDIGO,
  [ETAPAS_SEGUIMIENTO_SOLICITUD.PAGADA]: BADGE_STYLES.SUCCESS,
};

/** Badge con la etapa de seguimiento de una solicitud (mismos textos que el Exportar). */
export function EtapaSolicitudBadge({ etapa, className = "" }: { etapa: EtapaSeguimientoSolicitud; className?: string }) {
  return (
    <Badge className={`pointer-events-none max-w-full whitespace-normal text-left text-[10px] leading-tight ${ESTILO_POR_ETAPA[etapa]} ${className}`}>
      <span>{ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS[etapa]}</span>
    </Badge>
  );
}
