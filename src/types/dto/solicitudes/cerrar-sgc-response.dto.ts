/** Respuesta de POST `/api/solicitudes/cerrar-sgc`: el expediente quedo cerrado en el SGC. */
export interface CerrarSgcResponseDTO {
  /** ISO: cuando lo cerro el SGC. */
  cerradoAt: string;
  /** Archivo con el que se cerro; `null` si no se cerro desde este sistema. */
  archivo: string | null;
  /** Ya estaba cerrado de un intento anterior: no se uso el archivo enviado ahora. */
  yaEstabaCerrado: boolean;
  /** `false`: la solicitud no se termino de actualizar; se completa al volver a abrirla. */
  solicitudActualizada: boolean;
}
