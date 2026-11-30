/**
 * Auspicio de una solicitud administrativa. El catalogo es de KBServicios: se guarda la
 * referencia (evento + codigo) y el snapshot comercial pactado.
 */
export interface SolicitudAuspicioInput {
  tipoEvento: number;
  codigoEvento: number;
  codAuspicio: number;
  nombre: string;
  tipo: string;
  /** Importe neto digitado, en `moneda`. */
  importe: number;
  /** Moneda del importe digitado (USD | PEN). */
  moneda: string;
  /** Importe neto convertido a la moneda de la solicitud. */
  importeContrato: number;
}

export interface SolicitudAuspicioEntity extends SolicitudAuspicioInput {
  id: string;
  solicitudId: string;
  kbsEstado: string;
  kbsReferencia: string | null;
  kbsEnviadoAt: Date | null;
  kbsError: string | null;
}
