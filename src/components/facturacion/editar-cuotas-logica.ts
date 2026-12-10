import { CUOTAS_PORCENTAJE_TOTAL, type BloqueoCuotaEdicion } from "@/lib/shared/constants";
import { montoCuotaDesdePorcentaje, porcentajeCuotaDesdeMonto } from "@/lib/shared/utils/cuotas";
import { dateUtils } from "@/lib/shared/utils/date";
import { porcentajesDeMontos } from "@/lib/shared/utils/edicion-cuotas";
import { redondear2 } from "@/lib/shared/utils/importes";

/**
 * Logica pura del editor de cuotas de Facturacion (stands y auspicios), con el mismo comportamiento que el cronograma
 * del registro de la solicitud: porcentaje y monto se calculan uno del otro, la ultima cuota editable recibe lo que
 * falta, al agregar una cuota se precarga el saldo y la fecha sugerida. Las cuotas fijas (pagadas, facturadas o con
 * factura solicitada) nunca cambian. Todo en centimos para no perder ni ganar un centavo.
 *
 * Con `entero` (stands regulares) manda el porcentaje y es ENTERO: el SIE solo recibe porcentajes enteros y cada monto
 * sale de su porcentaje; la ultima cuota editable recibe el saldo en centimos.
 */

export interface FilaCronograma {
  clave: string;
  /** AAAA-MM-DD o "". */
  fecha: string;
  porcentaje: string;
  monto: string;
  /** Estado de la cuota vigente; null = cuota nueva. */
  estado: string | null;
  bloqueo: BloqueoCuotaEdicion | null;
}

const aNumero = (texto: string | undefined): number => {
  const valor = Number(texto);
  return Number.isFinite(valor) && valor > 0 ? valor : 0;
};
const aCentimos = (valor: number): number => Math.round((valor + Number.EPSILON) * 100);
const texto2 = (centimos: number): string => (centimos > 0 ? (centimos / 100).toFixed(2) : "");
const porcentajeTexto = (total: number, monto: number): string => {
  const p = porcentajeCuotaDesdeMonto(total, monto);
  return p > 0 ? String(p) : "";
};

/** Recorta lo tecleado a 2 decimales (una cuota no tiene fracciones de centimo). */
export const limitarDecimales = (texto: string): string => texto.replace(/^(\d*\.\d{2})\d+$/, "$1");

/** Deja solo la parte entera de lo tecleado (porcentajes enteros de stands regulares). */
export const soloEntero = (texto: string): string => texto.replace(/[.,].*$/, "").replace(/\D/g, "");

/** Monto en centimos del porcentaje dado del total. */
const centimosDePorcentaje = (total: number, porcentaje: number): number => aCentimos(montoCuotaDesdePorcentaje(total, porcentaje));

let secuencia = 0;
const nuevaClave = (): string => `n-${Date.now()}-${++secuencia}`;

/** Filas al abrir el editor, desde el cronograma vigente de Facturacion. */
export function filasDesdeCuotas(
  cuotas: Array<{ numero: number; monto: number; fechaVencimiento: string | null; estado: string; bloqueo: BloqueoCuotaEdicion | null }>,
  total: number,
): FilaCronograma[] {
  const ordenadas = [...cuotas].sort((a, b) => a.numero - b.numero);
  const porcentajes = porcentajesDeMontos(ordenadas.map((c) => c.monto), total);
  return ordenadas.map((c, i) => ({
    clave: `v-${c.numero}`,
    fecha: c.fechaVencimiento ?? "",
    porcentaje: porcentajes[i] ? String(porcentajes[i]) : "",
    monto: c.monto.toFixed(2),
    estado: c.estado,
    bloqueo: c.bloqueo,
  }));
}

/** Ultima cuota editable (que recibe el saldo), sin contar `excluir`; -1 si no hay. */
export function indiceReceptora(filas: FilaCronograma[], excluir = -1): number {
  for (let i = filas.length - 1; i >= 0; i--) {
    if (i !== excluir && !filas[i]?.bloqueo) return i;
  }
  return -1;
}

/** Lo que falta para llegar al total sin contar la fila `excluir`, en centimos (puede ser negativo). */
function faltanteSin(filas: FilaCronograma[], total: number, excluir: number): number {
  return aCentimos(total) - filas.reduce((s, f, i) => (i === excluir ? s : s + aCentimos(aNumero(f.monto))), 0);
}

function conMonto(fila: FilaCronograma, centimos: number, total: number): FilaCronograma {
  return { ...fila, monto: texto2(centimos), porcentaje: porcentajeTexto(total, centimos / 100) };
}

/** Si la fila editada no es la ultima editable, la ultima editable posterior recibe lo que falta (como en el registro). */
function ajustarSaldo(filas: FilaCronograma[], editada: number, total: number): FilaCronograma[] {
  const receptora = indiceReceptora(filas, editada);
  if (receptora <= editada) return filas;
  const restante = faltanteSin(filas, total, receptora);
  if (restante <= 0) return filas;
  return filas.map((f, i) => (i === receptora ? conMonto(f, restante, total) : f));
}

/** El usuario teclea el monto de una cuota: el porcentaje se recalcula y la ultima editable recibe el saldo. */
export function cambiarMonto(filas: FilaCronograma[], index: number, valor: string, total: number): FilaCronograma[] {
  if (filas[index]?.bloqueo) return filas;
  const monto = limitarDecimales(valor);
  const next = filas.map((f, i) => (i === index ? { ...f, monto, porcentaje: porcentajeTexto(total, aNumero(monto)) } : f));
  return valor.trim() === "" ? next : ajustarSaldo(next, index, total);
}

/** El usuario teclea el porcentaje de una cuota: el monto se recalcula y la ultima editable recibe el saldo. */
export function cambiarPorcentaje(filas: FilaCronograma[], index: number, valor: string, total: number, entero = false): FilaCronograma[] {
  if (filas[index]?.bloqueo) return filas;
  const porcentaje = entero ? soloEntero(valor) : limitarDecimales(valor);
  const monto = montoCuotaDesdePorcentaje(total, aNumero(porcentaje));
  const next = filas.map((f, i) => (i === index ? { ...f, porcentaje, monto: monto > 0 ? monto.toFixed(2) : "" } : f));
  return valor.trim() === "" ? next : ajustarSaldo(next, index, total);
}

export function cambiarFecha(filas: FilaCronograma[], index: number, fecha: string): FilaCronograma[] {
  if (filas[index]?.bloqueo) return filas;
  return filas.map((f, i) => (i === index ? { ...f, fecha } : f));
}

/** Fecha sugerida para una cuota nueva: un mes despues de la ultima (o dentro de un mes si no hay). */
export function fechaSugerida(filas: FilaCronograma[], hoy: string): string {
  const ultima = [...filas].reverse().find((f) => f.fecha)?.fecha;
  const base = ultima && ultima >= hoy ? ultima : hoy;
  const [anio = 0, mes = 1, dia = 1] = base.split("-").map(Number);
  return dateUtils.inputValue(dateUtils.addMonths(new Date(anio, mes - 1, dia), 1));
}

/**
 * Agrega una cuota al final con lo que falte repartir. Si ya no falta nada, se le pasa la mitad de la ultima cuota
 * editable para que el total siga cuadrando (el usuario luego ajusta).
 */
export function agregarCuota(filas: FilaCronograma[], total: number, hoy: string, entero = false): FilaCronograma[] {
  const nueva: FilaCronograma = { clave: nuevaClave(), fecha: fechaSugerida(filas, hoy), porcentaje: "", monto: "", estado: null, bloqueo: null };
  const faltante = faltanteSin(filas, total, -1);
  if (faltante > 0) return [...filas, conMonto(nueva, faltante, total)];
  const receptora = indiceReceptora(filas);
  const montoReceptora = receptora >= 0 ? aCentimos(aNumero(filas[receptora]?.monto)) : 0;
  if (entero) {
    /* Se le pasa la mitad ENTERA del porcentaje de la ultima editable. */
    const porcentajeReceptora = Math.round(aNumero(filas[receptora]?.porcentaje));
    if (porcentajeReceptora < 2) return [...filas, nueva];
    const mitadEntera = centimosDePorcentaje(total, Math.floor(porcentajeReceptora / 2));
    return [
      ...filas.map((f, i) => (i === receptora ? conMonto(f, montoReceptora - mitadEntera, total) : f)),
      conMonto(nueva, mitadEntera, total),
    ];
  }
  if (montoReceptora < 2) return [...filas, nueva];
  const mitad = Math.floor(montoReceptora / 2);
  return [
    ...filas.map((f, i) => (i === receptora ? conMonto(f, montoReceptora - mitad, total) : f)),
    conMonto(nueva, mitad, total),
  ];
}

/** Quita una cuota editable: la ultima editable que queda recibe su monto. */
export function quitarCuota(filas: FilaCronograma[], index: number, total: number): FilaCronograma[] {
  if (filas[index]?.bloqueo || filas.length <= 1) return filas;
  const next = filas.filter((_, i) => i !== index);
  const receptora = indiceReceptora(next);
  if (receptora < 0) return next;
  const restante = faltanteSin(next, total, receptora);
  return restante > 0 ? next.map((f, i) => (i === receptora ? conMonto(f, restante, total) : f)) : next;
}

/** Reparte en partes iguales lo que no esta fijo entre las cuotas editables (la ultima absorbe el redondeo). */
export function repartirIgual(filas: FilaCronograma[], total: number, entero = false): FilaCronograma[] {
  const editables = filas.map((f, i) => (f.bloqueo ? -1 : i)).filter((i) => i >= 0);
  if (editables.length === 0) return filas;
  const fijo = filas.reduce((s, f) => (f.bloqueo ? s + aCentimos(aNumero(f.monto)) : s), 0);
  const disponible = aCentimos(total) - fijo;
  if (disponible <= 0) return filas;
  if (entero) {
    /* El mismo porcentaje entero para cada una; la ultima recibe el saldo (porcentaje y centimos). */
    const libre = CUOTAS_PORCENTAJE_TOTAL - Math.round(filas.reduce((s, f) => (f.bloqueo ? s + aNumero(f.porcentaje) : s), 0));
    const porCuota = Math.floor(libre / editables.length);
    if (porCuota < 1) return filas;
    const centimosPorCuota = centimosDePorcentaje(total, porCuota);
    const ultimaEntera = editables[editables.length - 1];
    return filas.map((f, i) => {
      if (f.bloqueo) return f;
      return conMonto(f, i === ultimaEntera ? disponible - centimosPorCuota * (editables.length - 1) : centimosPorCuota, total);
    });
  }
  const base = Math.floor(disponible / editables.length);
  const ultima = editables[editables.length - 1];
  return filas.map((f, i) => {
    if (f.bloqueo) return f;
    return conMonto(f, i === ultima ? disponible - base * (editables.length - 1) : base, total);
  });
}

/** Sumas para la barra de estado: porcentaje, monto y diferencia contra el total (positiva = falta). */
export function resumenFilas(filas: FilaCronograma[], total: number): { sumaMontos: number; sumaPorcentajes: number; diferencia: number; completas: boolean } {
  const centimos = filas.reduce((s, f) => s + aCentimos(aNumero(f.monto)), 0);
  return {
    sumaMontos: centimos / 100,
    sumaPorcentajes: redondear2(filas.reduce((s, f) => s + aNumero(f.porcentaje), 0)),
    diferencia: (aCentimos(total) - centimos) / 100,
    completas: filas.every((f) => f.fecha.trim() !== "" && aNumero(f.monto) > 0),
  };
}

/** Fecha minima del input de una cuota editable: hoy y, si la anterior es posterior, el dia siguiente a ella. */
export function fechaMinima(filas: FilaCronograma[], index: number, hoy: string): string {
  const anterior = filas[index - 1]?.fecha;
  if (!anterior || anterior < hoy) return hoy;
  const [anio = 0, mes = 1, dia = 1] = anterior.split("-").map(Number);
  return dateUtils.inputValue(dateUtils.addDays(new Date(anio, mes - 1, dia), 1));
}
