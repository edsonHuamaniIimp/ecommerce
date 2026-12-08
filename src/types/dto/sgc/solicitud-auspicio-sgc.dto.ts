import type { SgcVinculoDTO } from "./sgc-vinculo.dto";

/** Auspicio de la solicitud (referencia al catalogo). */
export interface SolicitudAuspicioSgcItemDTO {
  /** Codigo del auspicio en el catalogo (KBServicios). */
  codigo: number;
  nombre: string;
  tipo: string;
  /** Importe neto pactado, en la moneda de la solicitud. */
  importeNeto: number;
}

/** Solicitud de auspicios que el SGC consulta por RUC (`GET /api/integracion/sgc/solicitudes`). */
export interface SolicitudAuspicioSgcDTO {
  solicitudId: string;
  /** Codigo corto visible en la bandeja (prefijo del id). */
  codigo: string;
  razonSocial: string | null;
  ruc: string | null;
  stands: string[];
  auspicios: SolicitudAuspicioSgcItemDTO[];
  moneda: string;
  /** Total del plan de cuotas (con IGV); null si la solicitud aun no tiene plan. */
  montoTotal: number | null;
  /** Revision del Asociado y del SGC completa (contrato firmado por ambos o vinculo con el SGC). */
  revisionCompleta: boolean;
  estadoSolicitud: string;
  estadoPago: string | null;
  creadaAt: string;
  vinculoSgc: SgcVinculoDTO | null;
}
