import { TIPOS_CONTRATO, TIPOS_CONTRATO_VALORES, TIPOS_SOLICITUD, type TipoContrato } from "@/lib/shared/constants";

/** Indica si un valor persistido es una plantilla de contrato conocida. */
export function esTipoContrato(valor: unknown): valor is TipoContrato {
  return typeof valor === "string" && (TIPOS_CONTRATO_VALORES as string[]).includes(valor);
}

/** Contratos del flujo administrativo: usan el Anexo economico por modulo y el formato ancho del Operador. */
export function esContratoOperador(tipoContrato: string | null | undefined): boolean {
  return tipoContrato === TIPOS_CONTRATO.OPERADOR_INTERNACIONAL || tipoContrato === TIPOS_CONTRATO.OPERADOR_AUSPICIOS;
}

/**
 * Plantilla de contrato efectiva de una solicitud. Prioriza lo persistido; si la
 * solicitud es anterior a la columna `tipo_contrato`, se deduce del tipo de solicitud
 * (la reserva administrativa siempre uso el contrato del Operador Internacional).
 */
export function resolverTipoContrato(
  tipoContrato: string | null | undefined,
  tipoSolicitud: string | null | undefined,
): TipoContrato {
  if (esTipoContrato(tipoContrato)) return tipoContrato;
  if (tipoSolicitud === TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO) return TIPOS_CONTRATO.OPERADOR_AUSPICIOS;
  return tipoSolicitud === TIPOS_SOLICITUD.RESERVA_EMPRESA
    ? TIPOS_CONTRATO.OPERADOR_INTERNACIONAL
    : TIPOS_CONTRATO.ESTANDAR;
}
