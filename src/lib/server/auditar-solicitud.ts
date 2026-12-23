import { requestMetadata } from "@/lib/server/request-metadata";
import { services } from "@/lib/server/services";

/** Registra la operacion en el log central y actualiza la auditoria de la fila. */
export async function auditarOperacion(
  request: Request,
  session: { sub: string },
  accion: string,
  solicitudId: string,
  mensaje: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  const requestMeta = requestMetadata(request);
  await services.solicitudes.repo
    .touchAuditoria(solicitudId, session.sub, requestMeta.ip)
    .catch(() => {});
  await services.auditoria
    .registrar({
      tipo: "solicitudes",
      entidad: `solicitud:${solicitudId}`,
      actor: session.sub,
      mensaje,
      ip: requestMeta.ip,
      userAgent: requestMeta.userAgent,
      metodo: requestMeta.metodo,
      ruta: requestMeta.ruta,
      metadata: { accion, ...metadata },
    })
    .catch(() => {});
}
