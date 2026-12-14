/** Resultado por solicitud del paso anticipado a Facturacion. */
export interface FacturacionAnticipadaResultadoDTO {
  solicitudId: string;
  ok: boolean;
  /** Motivo del rechazo; null si paso a Facturacion. */
  mensaje: string | null;
}

/** Respuesta de POST /api/solicitudes/facturacion-anticipada. */
export interface FacturacionAnticipadaResultDTO {
  exitosas: number;
  fallidas: number;
  resultados: FacturacionAnticipadaResultadoDTO[];
}
