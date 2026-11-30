import { ALERTA_CLAVES } from "@/lib/shared/alert-templates";
import { ALERTA_TIPOS, SGC_MOTIVO_ALERTA_MAX } from "@/lib/shared/constants";
import { enviarEmailPlantilla } from "@/lib/server/email";
import { getAppUrl } from "@/lib/server/app-url";
import { permiteCorreosSolicitud } from "@/lib/shared/utils/correos-solicitud";
import { recortarTextoSgc, repararTextoSgc } from "@/lib/shared/utils/sgc";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";

/**
 * Notifica al **cliente** una devolucion/rechazo del SGC (campana + correo), con paridad a la
 * observacion del area Asociado. Best-effort: un fallo de alerta/correo no revierte nada.
 */
export async function notificarDevolucionSgc(
  solicitudes: ISolicitudesRepository,
  solicitudId: string,
  motivo: string | null,
  documentos: string[],
  /* `rechazo`: el SGC rechazo (no devolvio). Antes el aviso decia "observo 1 documento(s)...
   * Documentos: Documentos de la solicitud", como si fuera una observacion de documentos. */
  opciones: { rechazo?: boolean } = {},
): Promise<void> {
  try {
    const detalle = await solicitudes.detalle(solicitudId);
    if (!detalle) return;
    const justificacion = repararTextoSgc(motivo?.trim()) || "El área legal devolvió el trámite; revisa los documentos observados.";
    const lista = documentos.length > 0 ? documentos : ["Documentos de la solicitud"];

    if (detalle.userId) {
      const url = `/dashboard/mis-solicitudes?solicitud=${solicitudId}`;
      await solicitudes
        .crearAlertaReserva(
          opciones.rechazo
            ? {
                userId: detalle.userId,
                solicitudId,
                tipo: ALERTA_TIPOS.DOCUMENTOS_OBSERVADOS,
                clave: ALERTA_CLAVES.SGC_RECHAZADO,
                datos: { stands: detalle.standCode, motivo: motivo?.trim() ? recortarTextoSgc(repararTextoSgc(motivo.trim()), SGC_MOTIVO_ALERTA_MAX) : null },
                url,
              }
            : {
                userId: detalle.userId,
                solicitudId,
                tipo: ALERTA_TIPOS.DOCUMENTOS_OBSERVADOS,
                clave: ALERTA_CLAVES.DOCUMENTOS_OBSERVADOS,
                datos: { stands: detalle.standCode, total: lista.length, documentos: lista },
                url,
              },
        )
        .catch(() => {});
    }
    if (detalle.email && permiteCorreosSolicitud(detalle.tipo)) {
      await enviarEmailPlantilla({
        to: detalle.email,
        plantilla: "documentos-observados",
        idioma: null,
        datos: {
          standCodes: detalle.standCode,
          documentos: lista,
          justificacion,
          url: `${getAppUrl()}/dashboard/mis-solicitudes?solicitud=${solicitudId}`,
        },
      }).catch(() => false);
    }
  } catch {
    /* best-effort: nunca rompe el procesamiento del webhook ni la sincronizacion */
  }
}
