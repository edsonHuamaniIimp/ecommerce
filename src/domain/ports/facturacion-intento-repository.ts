import type { OrigenIntentoFactura, ResultadoIntentoFactura } from "@/lib/shared/constants";
import type { FiltrosIntentosFallidos, IntentoFallidoFactura } from "@/domain/models/errores-sie";

export type { OrigenIntentoFactura };

export interface RegistrarIntentoFacturaData {
  solicitudId: string;
  cuotaId: string;
  origen: OrigenIntentoFactura;
  actor: string | null;
  /** `error_sie` (el SIE rechazo o no respondio) | `error_posterior` (el SIE registro pero fallo el guardado local). */
  resultado: ResultadoIntentoFactura;
  httpStatus: number | null;
  /** Mensaje del error con la causa tecnica (p. ej. ECONNREFUSED) y el tiempo de espera si el SIE no respondio. */
  mensaje: string | null;
  identificadorSie: string | null;
  requisitos: unknown;
  archivos: unknown;
  /** Payload enviado al SIE; `operacion` marca las operaciones distintas de solicitar factura. */
  payload: unknown;
  respuestaSie: unknown;
}

/** Bitacora de solicitudes de factura fallidas: conserva lo declarado para reenviarlo sin pedirlo de nuevo. */
export interface IFacturacionIntentoRepository {
  registrarFallo(data: RegistrarIntentoFacturaData): Promise<void>;
}

/** Lectura de la bitacora para la pestaña "Errores SIE" de Facturacion. */
export interface IFacturacionIntentoConsulta {
  /** Intentos fallidos del rango (mas recientes primero), con los datos de su solicitud y cuota. */
  listarFallos(filtros: FiltrosIntentosFallidos): Promise<IntentoFallidoFactura[]>;
}
