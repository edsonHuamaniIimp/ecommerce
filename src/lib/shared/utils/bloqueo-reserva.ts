import { dateUtils } from "./date";

/** Campos del bloqueo temporal de la reserva de stands (/mapa). */
export interface BloqueoReservaFuente {
  bloqueoReservaActivo?: boolean | null;
  bloqueoReservaInicio?: string | Date | null;
  bloqueoReservaFin?: string | Date | null;
}

/**
 * true si el bloqueo esta activo y `ahora` cae dentro de la ventana configurada.
 * Sin inicio o fin el bloqueo no rige (la ventana es obligatoria al activarlo).
 */
export function reservaBloqueadaAhora(
  config: BloqueoReservaFuente | null | undefined,
  ahora: number = Date.now(),
): boolean {
  if (!config?.bloqueoReservaActivo) return false;
  const inicio = dateUtils.toMs(config.bloqueoReservaInicio);
  const fin = dateUtils.toMs(config.bloqueoReservaFin);
  if (inicio === null || fin === null) return false;
  return ahora >= inicio && ahora <= fin;
}
