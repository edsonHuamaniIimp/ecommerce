import type { TipoComprobante, TipoDescuentoGlobal } from "@/lib/shared/constants";

/** Auspicio del catalogo de KBServicios que se agrega a la solicitud. */
export interface AuspicioSolicitudDTO {
  tipoEvento: number;
  codigoEvento: number;
  codAuspicio: number;
  nombre: string;
  tipo: string;
  /** Importe neto pactado, en `moneda`. */
  importe: number;
  moneda: "USD" | "PEN";
}

/** Solicitud administrativa de stands y/o auspicios (tipo `reserva_empresa_auspicio`). */
export interface ReservaAdminAuspicioRequestDTO {
  eventoId: string;
  empresaRuc: string;
  standIds: string[];
  auspicios: AuspicioSolicitudDTO[];
  moneda?: "USD" | "PEN";
  tipoComprobante?: TipoComprobante;
  descuentoPorcentaje?: number;
  descuentoMonto?: number;
  descuentosPorStand?: Array<{ standId: string; tipo: TipoDescuentoGlobal; valor: number }>;
  /** Cuotas por porcentaje (2 decimales). `montoNeto` (sin IGV) es opcional: si viene en todas, manda. */
  cuotas: Array<{ porcentaje: number; fechaVencimiento: string; montoNeto?: number }>;
}
