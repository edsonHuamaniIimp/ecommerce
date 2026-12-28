import { CUOTAS_PORCENTAJE_TOTAL, MODOS_CUOTAS, type ModoCuotas } from "@/lib/shared/constants";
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
    return fechasValidas && calcularCuotasPorMonto(filas.map((fila) => Number(fila.neto)), montoNeto).cuadra;
  }
  const porcentajes = filas.map((fila) => Number(fila.porcentaje));
  return configCuotasValida(
    { maxCuotas: filas.length, fechas, porcentajes },
    dateUtils.todayLimaInputValue(),
    true,
  );
}

/** Cuota que se envia al servidor: porcentaje (2 decimales) y fecha; por monto exacto, tambien su monto sin IGV (manda). */
export interface CuotaEnvio {
  porcentaje: number;
  fechaVencimiento: string;
  montoNeto?: number;
}

/** Cuotas del editor listas para enviar: por monto exacto llevan `montoNeto` en todas; por porcentaje, en ninguna. */
export function cuotasParaEnvio(filas: CuotaFila[], modo: ModoCuotas): CuotaEnvio[] {
  return filas.map((fila) => ({
    porcentaje: Number(fila.porcentaje),
    fechaVencimiento: fila.fecha,
    ...(modo === MODOS_CUOTAS.MONTO ? { montoNeto: Number(fila.neto) } : {}),
  }));
}

/**
 * Filas al cambiar el modo del editor. A porcentaje se descartan los montos sin IGV (el porcentaje, con 2 decimales,
 * vuelve a mandar y el monto se recalcula del total); a monto exacto se conservan: el editor deriva los netos.
 */
export function filasAlCambiarModo(filas: CuotaFila[], modo: ModoCuotas): CuotaFila[] {
  if (modo === MODOS_CUOTAS.MONTO) return filas;
  return filas.map(({ fecha, porcentaje, monto }) => ({ fecha, porcentaje, monto }));
}
