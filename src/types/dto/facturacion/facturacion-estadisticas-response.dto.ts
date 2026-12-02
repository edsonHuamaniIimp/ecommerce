import type { TramoCuotaProxima, VistaFacturacion } from "@/lib/shared/constants";

/** Avance de cobranza de las solicitudes segun cuantas cuotas tiene su plan (1, 2, 3...). */
export interface FacturacionEstadisticasPlanDTO {
  /** Numero de cuotas del plan. */
  cuotasPlan: number;
  moneda: string;
  solicitudes: number;
  contratado: number;
  pagado: number;
  /** Con factura/boleta vigente, sin pagar. */
  facturadoSinPagar: number;
  /** Sin factura/boleta y sin pagar. */
  porFacturar: number;
}

/** Avance de una misma cuota (1ra, 2da, 3ra...) en todas las solicitudes. */
export interface FacturacionEstadisticasNumeroCuotaDTO {
  numero: number;
  moneda: string;
  cuotas: number;
  pagadas: number;
  /** Con factura/boleta vigente, sin pagar. */
  facturadasSinPagar: number;
  monto: number;
  montoPagado: number;
}

/** Cuotas sin pagar que vencen pronto, por tramo de dias. */
export interface FacturacionEstadisticasProximaTramoDTO {
  tramo: TramoCuotaProxima;
  moneda: string;
  cuotas: number;
  monto: number;
}

/** Una cuota sin pagar que vence pronto (detalle de la tabla). */
export interface FacturacionEstadisticasProximaDTO {
  facturacionId: string;
  solicitudId: string;
  empresa: string;
  ruc: string | null;
  standCode: string;
  numero: number;
  totalCuotas: number;
  monto: number;
  moneda: string;
  /** AAAA-MM-DD. */
  fechaVencimiento: string;
  /** Dias desde hoy (0 = vence hoy). */
  dias: number;
  facturada: boolean;
}

/** Montos de una vista de Facturacion en UNA moneda (nunca se suman monedas distintas). */
export interface FacturacionEstadisticasMontosDTO {
  /** Moneda tal como la guarda la facturacion (p. ej. "US$", "S/"). */
  moneda: string;
  solicitudes: number;
  /** Suma de las cuotas. */
  contratado: number;
  /** Cuotas con factura vigente. */
  facturado: number;
  porFacturar: number;
  /** Cuotas pagadas. */
  cobrado: number;
  pendienteCobro: number;
}

export interface FacturacionEstadisticasCalendarioDTO {
  /** AAAA-MM del vencimiento de la cuota. */
  mes: string;
  moneda: string;
  facturado: number;
  porFacturar: number;
}

/** Tramos de antiguedad de las cuotas vencidas sin factura. */
export type TramoVencidaFacturacion = "1-30" | "31-60" | "61+";

export interface FacturacionEstadisticasVencidasDTO {
  tramo: TramoVencidaFacturacion;
  moneda: string;
  cuotas: number;
  monto: number;
}

export interface FacturacionEstadisticasEmpresaDTO {
  empresa: string;
  moneda: string;
  monto: number;
  solicitudes: number;
}

export interface FacturacionEstadisticasSemanaDTO {
  /** AAAA-MM-DD del lunes de la semana (hora de Peru). */
  semana: string;
  solicitudes: number;
}

/** Panel propio de Facturacion PI (pabellones internacionales). */
export interface FacturacionEstadisticasPabellonesDTO {
  comprobantes: { factura: number; boleta: number; sinDato: number };
  /** Solicitudes facturadas a una empresa extranjera (tipo de documento 0). */
  empresasExtranjeras: number;
  /** Solicitudes de factura programadas vigentes (el cron las envia al SIE). */
  programadas: { pendientes: number; conError: number };
}

/** Response de `GET /api/facturacion/estadisticas`: agregados de una vista de Facturacion. */
export interface FacturacionEstadisticasDTO {
  vista: VistaFacturacion;
  generadoEn: string;
  /** Embudo de requerimientos: mismas definiciones que los indicadores de la bandeja. */
  solicitudes: {
    total: number;
    sinSolicitud: number;
    conSolicitudSinFactura: number;
    conFactura: number;
    anuladas: number;
  };
  montos: FacturacionEstadisticasMontosDTO[];
  calendario: FacturacionEstadisticasCalendarioDTO[];
  vencidasSinFactura: FacturacionEstadisticasVencidasDTO[];
  /** Top 10 por moneda. */
  topEmpresas: FacturacionEstadisticasEmpresaDTO[];
  solicitudesPorSemana: FacturacionEstadisticasSemanaDTO[];
  tiposPago: Array<{ tipo: string; solicitudes: number }>;
  avancePorPlan: FacturacionEstadisticasPlanDTO[];
  avancePorNumeroCuota: FacturacionEstadisticasNumeroCuotaDTO[];
  proximasVencer: {
    tramos: FacturacionEstadisticasProximaTramoDTO[];
    /** Ordenadas por vencimiento; tope de filas. */
    detalle: FacturacionEstadisticasProximaDTO[];
  };
  /** Solo en la vista de pabellones internacionales. */
  pabellones?: FacturacionEstadisticasPabellonesDTO;
}
