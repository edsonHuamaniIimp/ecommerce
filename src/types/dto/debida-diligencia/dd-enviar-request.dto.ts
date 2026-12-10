/** Envio del expediente; al responder a "Requiere DD reforzada" incluye el comentario del cliente. */
export interface DdEnviarRequestDTO {
  respuestaLegal?: string | null;
}
