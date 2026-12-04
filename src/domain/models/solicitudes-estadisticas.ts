import type { EtapaSeguimientoSolicitud } from "@/lib/shared/constants";

/** Cantidad de solicitudes en una etapa de seguimiento. */
export interface EtapaConteoSolicitudes {
  etapa: EtapaSeguimientoSolicitud;
  total: number;
}

/** Embudo de la bandeja: solicitudes activas por etapa, en el orden del flujo. */
export interface EstadisticasEtapasSolicitudes {
  total: number;
  etapas: EtapaConteoSolicitudes[];
}
