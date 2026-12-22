/** Cuerpo de POST `/api/solicitudes/editar-cuotas`: cronograma nuevo completo y motivo (sin adenda). */
export interface EditarCuotasSolicitudRequestDTO {
  solicitudId: string;
  cuotas: Array<{
    numero: number;
    monto: number;
    /** AAAA-MM-DD. */
    fechaVencimiento: string;
  }>;
  motivo: string;
}
