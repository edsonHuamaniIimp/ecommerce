import type { SgcCierreEntity, SgcCierreForzadoHecho, SgcExpedienteEntity } from "@/domain/models/sgc";
import type { ISgcCierreRepository } from "@/domain/ports/sgc-cierre-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import { CIERRE_SGC_TEXTOS, ESTADOS_CIERRE_SGC, RESULTADOS_APROBACION, REVISION_AREAS } from "@/lib/shared/constants";

/**
 * Deja en la solicitud lo que ya paso en el SGC: el PDF con el que se cerro queda como contrato firmado vigente y el
 * Asociado, aprobado. Lo usan el propio cierre y la sincronizacion (panel y cron), que termina el que quedo a medias.
 * Idempotente. `null` = el expediente no se cerro desde aqui (no hay un intento con esa version).
 */
export async function completarCierreSgc(params: {
  solicitudes: Pick<ISolicitudesRepository, "detalle" | "crearOActualizarRevision">;
  cierres: ISgcCierreRepository;
  expediente: Pick<SgcExpedienteEntity, "id" | "solicitudId">;
  hecho: Pick<SgcCierreForzadoHecho, "documentVersionId" | "completedAt">;
}): Promise<SgcCierreEntity | null> {
  const { solicitudes, cierres, expediente, hecho } = params;
  const cierre = await cierres.buscarPorVersion(hecho.documentVersionId);
  if (!cierre || cierre.sgcExpedienteId !== expediente.id) return null;
  if (cierre.estado === ESTADOS_CIERRE_SGC.CERRADO) return cierre;

  const detalle = await solicitudes.detalle(expediente.solicitudId);
  if (!detalle) return null;
  /* Si el Asociado ya habia aprobado, se conserva quien y cuando. */
  const asociado = detalle.revisiones.find((r) => r.area === REVISION_AREAS.ASOCIADO);
  if (asociado?.estado !== RESULTADOS_APROBACION.APROBADO) {
    await solicitudes.crearOActualizarRevision({
      solicitudId: expediente.solicitudId,
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.APROBADO,
      comentario: CIERRE_SGC_TEXTOS.COMENTARIO_ASOCIADO,
      reviewerEmail: cierre.solicitadoPor,
    });
  }
  const cerradoAt = new Date(hecho.completedAt);
  await cierres.completar(cierre, { solicitudId: expediente.solicitudId, userId: detalle.userId ?? null, cerradoAt });
  return { ...cierre, estado: ESTADOS_CIERRE_SGC.CERRADO, cerradoAt };
}
