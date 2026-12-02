import type { EtapaCobranzaCuota, TramoCuotaProxima, VistaFacturacion } from "@/lib/shared/constants";
import type { SolicitudSinOrdenPagoRow } from "@/domain/ports/facturacion-repository";

/** Avance de cobranza de una empresa en UNA moneda (hoja "Resumen por empresa"). */
export interface PendientesEmpresaFila {
  empresa: string;
  ruc: string | null;
  moneda: string;
  solicitudes: number;
  stands: number;
  cuotas: number;
  contratado: number;
  facturado: number;
  porFacturar: number;
  cobrado: number;
  pendienteCobro: number;
  porcentajeFacturado: number;
  porcentajeCobrado: number;
  cuotasVencidasSinPagar: number;
  /** AAAA-MM-DD de la proxima cuota sin pagar; null si no hay. */
  proximoVencimiento: string | null;
}

/** Una cuota con su etapa de cobranza (hojas "Detalle por cuota" y "Proximas a vencer"). */
export interface PendientesCuotaFila {
  empresa: string;
  ruc: string | null;
  standCode: string;
  iimpContrato: string | null;
  moneda: string;
  numero: number;
  totalCuotas: number;
  monto: number;
  /** AAAA-MM-DD; null si la cuota no tiene fecha. */
  fechaVencimiento: string | null;
  /** Dias desde hoy hasta el vencimiento (negativo = vencida); null sin fecha. */
  dias: number | null;
  etapa: EtapaCobranzaCuota;
  comprobante: string | null;
  /** AAAA-MM-DD de emision del comprobante; null si no hay. */
  fechaEmision: string | null;
  /** La reserva ya se registro en el SIE (tiene contrato IIMP). */
  solicitudAlSie: boolean;
  /** Solo en cuotas proximas a vencer. */
  tramoProxima: TramoCuotaProxima | null;
}

/** Datos del Excel "Pendientes de facturar" de una vista de Facturacion. */
export interface ReportePendientesFacturacion {
  vista: VistaFacturacion;
  generadoEn: Date;
  empresas: PendientesEmpresaFila[];
  cuotas: PendientesCuotaFila[];
  proximas: PendientesCuotaFila[];
  sinOrdenPago: SolicitudSinOrdenPagoRow[];
}
