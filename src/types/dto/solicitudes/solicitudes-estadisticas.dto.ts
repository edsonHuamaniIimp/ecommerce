/** Respuesta de `GET /api/solicitudes/estadisticas`: solicitudes activas por etapa de seguimiento. */
export interface SolicitudesEstadisticasDTO {
  total: number;
  /** En el orden del flujo (ORDEN_EMBUDO_ETAPAS_SOLICITUD), incluidas las etapas en cero. */
  etapas: Array<{ etapa: string; total: number }>;
}
