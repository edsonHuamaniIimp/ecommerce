import type { NextResponse } from "next/server";
import { error } from "@/lib/server/api-response";
import { services } from "@/lib/server/services";
import { API_ERROR_CODES, SOLICITUDES_FILTRO_TIPO, type SolicitudesFiltroTipo } from "@/lib/shared/constants";
import { bandejaDeSolicitud, puedeAccederABandeja } from "@/lib/shared/utils/tipo-solicitud";

const MENSAJE_SIN_ACCESO = "Sin permiso para las solicitudes de esta bandeja";

interface SesionConPermisos {
  sub: string;
  permissions: string[];
}

/**
 * Indica si el usuario NO puede acceder a la solicitud por su bandeja (tipo). El titular siempre accede a la suya;
 * el personal necesita el permiso de la bandeja (PI y auspicios) y la regular conserva la regla de siempre.
 */
export function sinAccesoABandeja(
  session: SesionConPermisos,
  solicitud: { userId?: string | null; tipo?: string | null },
): boolean {
  if (solicitud.userId && solicitud.userId === session.sub) return false;
  return !puedeAccederABandeja(session.permissions, bandejaDeSolicitud(solicitud.tipo));
}

/** Respuesta 403 estandar cuando falta el permiso de la bandeja. */
export function respuestaSinAccesoABandeja(): NextResponse {
  return error(API_ERROR_CODES.FORBIDDEN, MENSAJE_SIN_ACCESO, 403);
}

/**
 * Para acciones que reciben solo el id: carga la solicitud y responde 403 si el usuario no tiene acceso a su bandeja.
 * Devuelve null cuando puede continuar (o cuando la solicitud no existe: eso lo resuelve cada accion).
 */
export async function exigirAccesoABandejaPorId(
  session: SesionConPermisos,
  solicitudId: string,
): Promise<NextResponse | null> {
  const solicitud = await services.solicitudes.detalle(solicitudId);
  if (solicitud && sinAccesoABandeja(session, solicitud)) return respuestaSinAccesoABandeja();
  return null;
}

/**
 * Bandeja efectiva de un listado del personal. Con tipo pedido: se exige su permiso (`denegado`). Sin tipo: quien
 * accede a todas las bandejas (admin) ve todo; el resto queda limitado a la regular, para no filtrar PI ni auspicios.
 */
export function resolverBandejaDeListado(
  permisos: readonly string[],
  tipoPedido: SolicitudesFiltroTipo | undefined,
): { tipo: SolicitudesFiltroTipo | undefined; denegado: boolean } {
  if (tipoPedido) return { tipo: tipoPedido, denegado: !puedeAccederABandeja(permisos, tipoPedido) };
  const accedeATodas = Object.values(SOLICITUDES_FILTRO_TIPO).every((bandeja) => puedeAccederABandeja(permisos, bandeja));
  return { tipo: accedeATodas ? undefined : SOLICITUDES_FILTRO_TIPO.REGULAR, denegado: false };
}
