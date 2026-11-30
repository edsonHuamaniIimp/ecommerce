import type { ConceptoFacturaCuota } from "@/lib/shared/constants";

/** Linea de la factura de una cuota de stands y auspicios: concepto y monto con IGV, en la moneda del contrato. */
export interface DivisionCuotaDTO {
  concepto: ConceptoFacturaCuota;
  monto: number;
  /** Texto libre de la factura (uno solo por documento; viaja en la primera linea). */
  descripcion?: string | null;
}

/** Linea ya registrada de la factura de una cuota. */
export interface DivisionCuotaGuardadaDTO extends DivisionCuotaDTO {
  id: string;
  numero: number;
  /** pendiente_sie | enviado. */
  estado: string;
  /** Siempre 1: una cuota se factura una sola vez. */
  lote: number;
}

/** Reparto por defecto de la cuota: cada concepto con el monto y el % del contrato que le corresponde. */
export interface ConceptoSugeridoDTO {
  concepto: ConceptoFacturaCuota;
  monto: number;
  /** % del contrato que representa el concepto (0-100). */
  porcentaje: number;
}

/** Factura de una cuota de stands y auspicios: lo ya solicitado y el reparto sugerido por concepto. */
export interface FacturaCuotaResponseDTO {
  /** Monto de la cuota con IGV. */
  cuotaMonto: number;
  /** Lineas ya solicitadas (vacio = aun no se solicito la factura de la cuota). */
  solicitada: DivisionCuotaGuardadaDTO[];
  /** Reparto por defecto segun el % de cada concepto en el contrato (no se ajusta: el SIE lo exige proporcional). */
  sugerida: ConceptoSugeridoDTO[];
  /** Correos en copia (CC) que se proponen por defecto en la solicitud (configurados por el IIMP). */
  copiaPorDefecto: string[];
}
