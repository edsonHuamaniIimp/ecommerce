/** Conteo de vinculos de una derivacion a Comunicaciones. */
export interface DdDerivarComunicacionesConteoDTO {
  /** Casos nuevos creados. */
  derivados: number;
  /** Vinculos elegidos que ya estaban en Comunicaciones. */
  existentes: number;
  total: number;
}

/** Resultado de un expediente dentro de la derivacion en lote. */
export interface DdDerivarComunicacionesExpedienteDTO extends DdDerivarComunicacionesConteoDTO {
  expedienteId: string;
  codigo: string;
}

/** Respuesta de la derivacion en lote: totales y detalle por expediente. */
export interface DdDerivarComunicacionesLoteResponseDTO extends DdDerivarComunicacionesConteoDTO {
  expedientes: DdDerivarComunicacionesExpedienteDTO[];
}
