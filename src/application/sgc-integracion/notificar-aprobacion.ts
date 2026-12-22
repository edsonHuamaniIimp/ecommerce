import { resolverIdiomaDestinatario } from "@/application/idioma/resolver-idioma";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import { enviarEmailPlantilla } from "@/lib/server/email";
import { permiteCorreosSolicitud } from "@/lib/shared/utils/correos-solicitud";

/** Correo "resultado de revision" al cliente cuando el SGC aprueba o se cierra el expediente. Best-effort. */
export async function notificarAprobacionSgc(
  solicitudes: Pick<ISolicitudesRepository, "detalle" | "findNombreUsuario">,
  auth: IAuthRepository,
  solicitudId: string,
): Promise<void> {
  try {
    const detalle = await solicitudes.detalle(solicitudId);
    if (!detalle?.email || !permiteCorreosSolicitud(detalle.tipo)) return;
    const idioma = await resolverIdiomaDestinatario(auth, detalle.email);
    const nombre = detalle.userId ? (await solicitudes.findNombreUsuario(detalle.userId)) ?? "Estimad@" : "Estimad@";
    await enviarEmailPlantilla({
      to: detalle.email,
      plantilla: "revision-resultado",
      idioma,
      datos: {
        standCode: detalle.standCode,
        empresa: detalle.empresa ?? "-",
        nombre,
        email: detalle.email,
        gessStandId: detalle.id,
        modo: "automatico",
        revisiones: detalle.revisiones.map((r) => ({ area: r.area, estado: r.estado, comentario: r.comentario })),
      },
    });
  } catch {
    /* best-effort: un fallo de correo no revierte la aprobacion del SGC */
  }
}
