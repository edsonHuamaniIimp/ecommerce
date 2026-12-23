import {
  BANDEJAS_SOLICITUD,
  PERMISSIONS,
  SOLICITUDES_FILTRO_TIPO,
  TIPOS_SOLICITUD,
  type SolicitudesFiltroTipo,
} from "@/lib/shared/constants";

/** Solicitudes creadas por el personal interno a nombre de una empresa (flujo administrativo). */
const TIPOS_ADMINISTRATIVOS: readonly string[] = [
  TIPOS_SOLICITUD.RESERVA_EMPRESA,
  TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO,
];

/** Indica si la solicitud pertenece al flujo administrativo (pabellon internacional o stands/auspicios). */
export function esSolicitudAdministrativa(tipo: string | null | undefined): boolean {
  return typeof tipo === "string" && TIPOS_ADMINISTRATIVOS.includes(tipo);
}

/** Indica si la solicitud puede contener auspicios (tipo `reserva_empresa_auspicio`). */
export function esSolicitudConAuspicios(tipo: string | null | undefined): boolean {
  return tipo === TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO;
}

/** Pabellon internacional (tipo `reserva_empresa`). */
export function esPabellonInternacional(tipo: string | null | undefined): boolean {
  return tipo === TIPOS_SOLICITUD.RESERVA_EMPRESA;
}

/** Facturacion edita el cronograma de cuotas (con adenda) de stands regulares y de stands y auspicios; no de pabellones. */
export function editaCuotasDesdeFacturacion(tipo: string | null | undefined): boolean {
  return esSolicitudConAuspicios(tipo) || !esSolicitudAdministrativa(tipo);
}

/**
 * Las cuotas de stands regulares viajan al SIE como porcentajes ENTEROS (cada importe proporcional a su porcentaje);
 * las de stands y auspicios viajan por monto, sin esa restriccion. Las de pabellones se pactan con el operador y pueden
 * ser montos exactos (p. ej. los de su orden de compra), aunque el SIE aun no los acepte (`sieExigePorcentajeEntero`).
 */
export function cuotasConPorcentajeEntero(tipo: string | null | undefined): boolean {
  return !esSolicitudAdministrativa(tipo);
}

/** El SIE solo valida por monto las cuotas de stands y auspicios; en las demas exige que cada una sea un porcentaje entero. */
export function sieExigePorcentajeEntero(tipo: string | null | undefined): boolean {
  return !esSolicitudConAuspicios(tipo);
}

/**
 * Acuerdo PERUMIN 38 (17-12-2026): las solicitudes regulares NUEVAS ocultan al cliente las fechas de vencimiento de
 * sus cuotas (contrato y web). Las administrativas (pabellones, stands y auspicios) siguen mostrandolas.
 */
export function ocultaFechasCuotasAlCrear(tipo: string | null | undefined): boolean {
  return !esSolicitudAdministrativa(tipo);
}

/** Bandeja (filtro) a la que pertenece una solicitud: sin tipo = regular. */
export function bandejaDeSolicitud(tipo: string | null | undefined): SolicitudesFiltroTipo {
  if (tipo === TIPOS_SOLICITUD.RESERVA_EMPRESA) return SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA;
  if (tipo === TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO) return SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO;
  return SOLICITUDES_FILTRO_TIPO.REGULAR;
}

/** Ruta de la bandeja que muestra el tipo de solicitud; con `solicitudId` abre esa solicitud. */
export function rutaBandejaSolicitud(tipo: string | null | undefined, solicitudId?: string): string {
  const { ruta } = BANDEJAS_SOLICITUD[bandejaDeSolicitud(tipo)];
  return solicitudId ? `${ruta}?id=${encodeURIComponent(solicitudId)}` : ruta;
}

/**
 * Indica si el personal puede acceder a las solicitudes de la bandeja indicada: admin siempre; la regular conserva la
 * regla de siempre (la valida el resto del controlador); PI y auspicios exigen su permiso propio.
 */
export function puedeAccederABandeja(permisos: readonly string[], bandeja: SolicitudesFiltroTipo): boolean {
  if (permisos.includes(PERMISSIONS.ADMIN_FULL)) return true;
  if (bandeja === SOLICITUDES_FILTRO_TIPO.REGULAR) return true;
  return permisos.includes(BANDEJAS_SOLICITUD[bandeja].permiso);
}
