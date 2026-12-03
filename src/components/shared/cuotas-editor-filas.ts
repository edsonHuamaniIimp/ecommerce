import { CUOTAS_PORCENTAJE_TOTAL } from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { calcularCuotasPorMonto, configCuotasValida } from "@/lib/shared/utils/cuotas";

/**
 * Filas del editor de cuotas y su validacion, sin dependencias de UI: las pantallas y las pruebas usan exactamente
 * la misma regla.
 */
export interface CuotaFila {
  fecha: string;
  porcentaje: string;
  monto: string;
  /** Solo en el modo por monto exacto: monto SIN IGV tecleado (el porcentaje y el monto con IGV se derivan). */
  neto?: string;
}

export function crearCuotaFilaInicial(total = 0): CuotaFila[] {
  return [
    {
      fecha: dateUtils.inputValue(dateUtils.addMonths(new Date(), 1)),
      porcentaje: String(CUOTAS_PORCENTAJE_TOTAL),
      monto: total > 0 ? total.toFixed(2) : "",
    },
  ];
}

/**
 * Valida las cuotas. Con `montoNeto` (modo por monto exacto) exige fechas validas y que los montos sin IGV sumen
 * exactamente el neto; sin el, la regla de siempre por porcentajes.
 */
export function validarFilasCuotas(filas: CuotaFila[], montoNeto?: number): boolean {
  const fechas = filas.map((fila) => fila.fecha);
  if (montoNeto !== undefined) {
    const fechasValidas = configCuotasValida({ maxCuotas: filas.length, fechas }, dateUtils.todayLimaInputValue(), true);
    return fechasValidas && calcularCuotasPorMonto(filas.map((fila) => Number(fila.neto)), montoNeto, 0).cuadra;
  }
  const porcentajes = filas.map((fila) => Number(fila.porcentaje));
  return configCuotasValida(
    { maxCuotas: filas.length, fechas, porcentajes },
    dateUtils.todayLimaInputValue(),
    true,
  );
}
