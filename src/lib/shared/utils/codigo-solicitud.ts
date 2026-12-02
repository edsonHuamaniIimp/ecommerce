import { SOLICITUD_CODIGO_LONGITUD } from "@/lib/shared/constants";

const PATRON_CODIGO = new RegExp(`^[0-9a-f]{${SOLICITUD_CODIGO_LONGITUD}}$`, "i");

/** Codigo corto visible de una solicitud (ej. `E731B1A3`): prefijo del id en mayusculas. */
export function codigoSolicitud(solicitudId: string): string {
  return solicitudId.slice(0, SOLICITUD_CODIGO_LONGITUD).toUpperCase();
}

/** true si el texto tiene forma de codigo corto de solicitud (para buscarlo en la bandeja). */
export function esCodigoSolicitud(texto: string): boolean {
  return PATRON_CODIGO.test(texto.trim());
}

/** Prefijo del id (minusculas, como se guarda) que corresponde a un codigo corto. */
export function prefijoIdDesdeCodigo(codigo: string): string {
  return codigo.trim().toLowerCase();
}
