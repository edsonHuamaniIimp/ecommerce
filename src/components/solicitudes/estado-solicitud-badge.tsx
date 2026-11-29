"use client";

import { Badge } from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, CheckCircle2, Clock, Scale, XCircle } from "lucide-react";
import { BADGE_STYLES, ESTADOS_SOLICITUD } from "@/lib/shared/constants";
import { revisionLegalSgcPendiente } from "@/lib/shared/utils/solicitud-documentos";

type SolicitudConRevisionLegal = Parameters<typeof revisionLegalSgcPendiente>[0];

/**
 * Badge del estado de la solicitud (mismo criterio en todas las bandejas de solicitudes).
 * Con `solicitud` (vista del cliente), una solicitud aprobada por el Asociado que el area legal
 * (SGC) aun revisa se muestra "En revision legal" en lugar de "Aprobado".
 */
export function EstadoSolicitudBadge({ estado, solicitud }: { estado: string | null; solicitud?: SolicitudConRevisionLegal }) {
  if (solicitud && revisionLegalSgcPendiente(solicitud)) {
    return <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.INFO}`}><Scale className="mr-0.5 h-2.5 w-2.5" /><span>En revisión legal</span></Badge>;
  }
  if (estado === ESTADOS_SOLICITUD.APROBADO) {
    return <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.SUCCESS}`}><CheckCircle2 className="mr-0.5 h-2.5 w-2.5" /><span>Aprobado</span></Badge>;
  }
  if (estado === ESTADOS_SOLICITUD.OBSERVADO) {
    return <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.WARNING}`}><AlertCircle className="mr-0.5 h-2.5 w-2.5" /><span>Observado</span></Badge>;
  }
  if (estado === ESTADOS_SOLICITUD.RECHAZADO) {
    return <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.DESTRUCTIVE}`}><XCircle className="mr-0.5 h-2.5 w-2.5" /><span>Rechazado</span></Badge>;
  }
  if (estado === ESTADOS_SOLICITUD.EN_PROCESO) {
    return <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.INFO}`}><Clock className="mr-0.5 h-2.5 w-2.5" /><span>En proceso</span></Badge>;
  }
  if (estado === ESTADOS_SOLICITUD.PENDIENTE_PAGO) {
    return <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.INDIGO}`}><Clock className="mr-0.5 h-2.5 w-2.5" /><span>Pendiente Pago</span></Badge>;
  }
  if (estado === ESTADOS_SOLICITUD.PAGADO) {
    return <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.SUCCESS}`}><CheckCircle2 className="mr-0.5 h-2.5 w-2.5" /><span>Pagado</span></Badge>;
  }
  return <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.WARNING}`}><Clock className="mr-0.5 h-2.5 w-2.5" /><span>Pendiente</span></Badge>;
}
