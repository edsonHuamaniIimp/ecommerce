import {
  OPERACIONES_INTENTO_FACTURA,
  RESULTADOS_INTENTO_FACTURA,
  TIPOS_FALLO_SIE,
  type OperacionIntentoFactura,
  type TipoFalloSie,
} from "@/lib/shared/constants";

/** Errores de red de Node/undici: el portal no llego al SIE (caido, red, DNS, TLS o tiempo agotado). */
const PATRON_SIN_CONEXION =
  /fetch failed|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|EPIPE|UND_ERR|socket|timeout|timed out|aborted|abort|network|certificate|CERT_|SSL|TLS/i;

const PATRON_TIPO_CAMBIO = /tipo de cambio/i;

/** Lo guardado de un intento fallido que basta para clasificarlo (tambien los registros antiguos). */
export interface FalloSieGuardado {
  resultado: string;
  httpStatus: number | null;
  mensaje: string | null;
}

/**
 * Tipo de fallo del SIE a partir del resultado, el codigo HTTP y el mensaje guardados.
 * Es una funcion pura para clasificar igual los intentos nuevos y los ya guardados.
 */
export function clasificarFalloSie(fallo: FalloSieGuardado): TipoFalloSie {
  const mensaje = fallo.mensaje ?? "";
  const status = fallo.httpStatus;
  if (fallo.resultado === RESULTADOS_INTENTO_FACTURA.ERROR_POSTERIOR) return TIPOS_FALLO_SIE.GUARDADO_LOCAL;
  if (PATRON_TIPO_CAMBIO.test(mensaje)) return TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO;
  if (status === null && PATRON_SIN_CONEXION.test(mensaje)) return TIPOS_FALLO_SIE.SIN_CONEXION;
  if (status === 429) return TIPOS_FALLO_SIE.SATURADO;
  if (status === 401 || status === 403) return TIPOS_FALLO_SIE.AUTENTICACION;
  if (status !== null && status >= 500) return TIPOS_FALLO_SIE.ERROR_INTERNO;
  if (status === 409) return TIPOS_FALLO_SIE.CONFLICTO;
  if (status !== null && status >= 400) return TIPOS_FALLO_SIE.DATOS_RECHAZADOS;
  if (PATRON_SIN_CONEXION.test(mensaje)) return TIPOS_FALLO_SIE.SIN_CONEXION;
  return TIPOS_FALLO_SIE.OTRO;
}

interface ErrorConCausa {
  name?: unknown;
  message?: unknown;
  code?: unknown;
  cause?: unknown;
}

function comoErrorConCausa(valor: unknown): ErrorConCausa | null {
  return typeof valor === "object" && valor !== null ? (valor as ErrorConCausa) : null;
}

/**
 * Causa tecnica de un error de red (`fetch failed` de undici trae el detalle en `cause`):
 * p. ej. "ECONNREFUSED: connect ECONNREFUSED 10.0.0.1:8443". Null si no hay causa.
 */
export function causaTecnicaDeError(error: unknown): string | null {
  const partes: string[] = [];
  let actual = comoErrorConCausa(comoErrorConCausa(error)?.cause);
  for (let nivel = 0; actual && nivel < 4; nivel += 1) {
    const codigo = typeof actual.code === "string" ? actual.code : null;
    const mensaje = typeof actual.message === "string" ? actual.message.trim() : "";
    const texto = [codigo, mensaje].filter(Boolean).join(": ");
    if (texto && !partes.includes(texto)) partes.push(texto);
    actual = comoErrorConCausa(actual.cause);
  }
  return partes.length > 0 ? partes.join(" | ") : null;
}

/** true si el error es de red: el portal no obtuvo respuesta HTTP del SIE. */
export function esErrorSinConexion(error: unknown): boolean {
  const e = comoErrorConCausa(error);
  if (!e) return false;
  const nombre = typeof e.name === "string" ? e.name : "";
  if (nombre === "AbortError" || nombre === "TimeoutError") return true;
  const mensaje = typeof e.message === "string" ? e.message : "";
  if (nombre === "TypeError" && /fetch failed/i.test(mensaje)) return true;
  return causaTecnicaDeError(error) !== null && PATRON_SIN_CONEXION.test(mensaje);
}

/** Operacion que fallo segun el payload guardado (sin marca = solicitar factura). */
export function operacionDeIntento(payload: unknown): OperacionIntentoFactura {
  const operacion = typeof payload === "object" && payload !== null ? (payload as { operacion?: unknown }).operacion : undefined;
  return operacion === OPERACIONES_INTENTO_FACTURA.COMPLETAR_REQUISITOS
    ? OPERACIONES_INTENTO_FACTURA.COMPLETAR_REQUISITOS
    : OPERACIONES_INTENTO_FACTURA.SOLICITAR_FACTURA;
}
