import { TIPOS_SOLICITUD } from "@/lib/shared/constants";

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
