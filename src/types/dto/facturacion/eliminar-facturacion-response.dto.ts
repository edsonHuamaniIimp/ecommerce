/** Respuesta de DELETE /api/facturacion/eliminar. */
export interface EliminarFacturacionResponseDTO {
  ok: true;
  /** La solicitud (stand regular sin pagos ni facturas) dejo de figurar en Facturacion y vuelve a Solicitudes. */
  solicitudLiberada: boolean;
}
