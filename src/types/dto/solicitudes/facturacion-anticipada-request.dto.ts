/** POST /api/solicitudes/facturacion-anticipada: solicitudes regulares a pasar a Facturacion (1..lote). */
export interface FacturacionAnticipadaRequestDTO {
  solicitudIds: string[];
}
