/** Cuerpo de POST `/api/solicitudes/cerrar-sgc`: PDF firmado (ya subido con `/api/upload`) y quien lo firmo. */
export interface CerrarSgcRequestDTO {
  solicitudId: string;
  url: string;
  nombre: string;
  firmadoCliente: boolean;
  firmadoGerencia: boolean;
}
