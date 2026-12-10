/** Adenda subida con /api/upload que sustenta el cambio. */
export interface AdendaCuotasDTO {
  nombre: string;
  url: string;
}

/** Cuerpo de POST `/api/facturacion/editar-cuotas`: cronograma nuevo completo, motivo y adendas (al menos una). */
export interface EditarCuotasRequestDTO {
  facturacionId: string;
  cuotas: Array<{
    numero: number;
    monto: number;
    /** AAAA-MM-DD. */
    fechaVencimiento: string;
  }>;
  motivo: string;
  adendas: AdendaCuotasDTO[];
}
