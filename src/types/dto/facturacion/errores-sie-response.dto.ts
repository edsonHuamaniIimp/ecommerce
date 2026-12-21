import type { EstadoFalloSie, OperacionIntentoFactura, OrigenIntentoFactura, TipoFalloSie } from "@/lib/shared/constants";

/** Una cuota con fallos en el SIE (fila de la pestaña "Errores SIE" de Facturacion). */
export interface FalloSieCuotaDTO {
  cuotaId: string;
  solicitudId: string;
  cuotaNumero: number | null;
  empresa: string | null;
  documento: string | null;
  stands: string;
  moneda: string;
  operacion: OperacionIntentoFactura;
  /** ISO-8601 UTC. */
  primerFallo: string;
  /** ISO-8601 UTC. */
  ultimoFallo: string;
  intentos: number;
  origen: OrigenIntentoFactura;
  actor: string | null;
  tipo: TipoFalloSie;
  httpStatus: number | null;
  /** Mensaje tecnico del ultimo intento (incluye la causa de red y el tiempo de espera si no hubo respuesta). */
  mensaje: string | null;
  identificadorSie: string | null;
  estado: EstadoFalloSie;
}

/** Conteos del rango (no dependen de los filtros de tipo y estado). */
export interface ResumenErroresSieDTO {
  cuotas: number;
  pendientes: number;
  resueltos: number;
  intentos: number;
  porTipo: Array<{ tipo: TipoFalloSie; cuotas: number }>;
}

/** `GET /api/facturacion/errores-sie`. */
export interface ErroresSieResponseDTO {
  data: FalloSieCuotaDTO[];
  total: number;
  resumen: ResumenErroresSieDTO;
  /** Rango aplicado (AAAA-MM-DD, dias de Peru). */
  desde: string;
  hasta: string;
}
