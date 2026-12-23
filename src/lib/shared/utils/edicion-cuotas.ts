import {
  BLOQUEOS_CUOTA_EDICION,
  CUOTAS_FECHA_MAXIMA,
  CUOTAS_PORCENTAJE_TOTAL,
  ESTADOS_CUOTA,
  MAX_CUOTAS_PERSONALIZADAS,
  TOLERANCIA_PORCENTAJE_ENTERO_CUOTA,
  TOLERANCIA_TOTAL_CUOTAS,
  type BloqueoCuotaEdicion,
  type TipoDocumentoEdicionCuotas,
} from "@/lib/shared/constants";
import { fechasCuotasEstructuralmenteValidas } from "@/lib/shared/utils/cuotas";
import { redondear2 } from "@/lib/shared/utils/importes";

/** Una cuota de un cronograma de Facturacion (vigente o de una version guardada). */
export interface CuotaCronograma {
  numero: number;
  monto: number;
  /** AAAA-MM-DD o null. */
  fechaVencimiento: string | null;
  estado?: string;
}

/** Documento que sustenta un cambio de cuotas (la adenda firmada). */
export interface DocumentoEdicionCuotas {
  tipo: TipoDocumentoEdicionCuotas;
  nombre: string;
  url: string;
}

/** Datos de una cuota vigente necesarios para saber si se puede editar. */
export interface CuotaParaBloqueo {
  estado: string;
  comprobanteFiscal?: unknown;
  documentoSie?: string | null;
  documentoSieAnulado?: boolean;
  iimpDocumento?: unknown;
  montoSolicitado?: number;
}

/**
 * Motivo por el que una cuota queda fija al editar el cronograma, o null si se puede editar: pagada, con factura
 * (comprobante, documento del SIE no anulado o documento del IIMP) o con su factura ya pedida.
 */
export function bloqueoCuota(cuota: CuotaParaBloqueo): BloqueoCuotaEdicion | null {
  if (cuota.estado === ESTADOS_CUOTA.PAGADO) return BLOQUEOS_CUOTA_EDICION.PAGADA;
  const facturada = Boolean(cuota.comprobanteFiscal) || (Boolean(cuota.documentoSie) && !cuota.documentoSieAnulado) || Boolean(cuota.iimpDocumento);
  if (facturada) return BLOQUEOS_CUOTA_EDICION.FACTURADA;
  if ((cuota.montoSolicitado ?? 0) > 0) return BLOQUEOS_CUOTA_EDICION.SOLICITADA;
  return null;
}

/** Fecha AAAA-MM-DD de un valor ISO (o null). */
export function fechaCuota(valor: string | null | undefined): string | null {
  return valor ? valor.slice(0, 10) : null;
}

/** Igualdad de una cuota entre dos cronogramas (mismo numero, monto al centimo y fecha). */
export function mismaCuota(a: CuotaCronograma, b: CuotaCronograma): boolean {
  return a.numero === b.numero && Math.abs(a.monto - b.monto) < 0.005 && fechaCuota(a.fechaVencimiento) === fechaCuota(b.fechaVencimiento);
}

/** true si los dos cronogramas son iguales (mismas cuotas, montos y fechas). */
export function mismoCronograma(a: CuotaCronograma[], b: CuotaCronograma[]): boolean {
  return a.length === b.length && a.every((cuota, i) => {
    const otra = b[i];
    return otra !== undefined && mismaCuota(cuota, otra);
  });
}

/**
 * Valida el cronograma nuevo contra el vigente. Devuelve el primer error en lenguaje de usuario, o null si es valido.
 * - 1 a 9 cuotas numeradas 1..n, montos positivos con 2 decimales y fechas AAAA-MM-DD en orden creciente.
 * - Suman el mismo total (tolerancia de un centimo).
 * - Las cuotas fijas (pagadas, facturadas o solicitadas) siguen iguales en la version nueva.
 * - Con `hoy`: una cuota nueva o con fecha cambiada no puede vencer antes de hoy (una vencida que no se toca, si).
 * - Una cuota nueva o con fecha cambiada no puede vencer despues del tope del cronograma (`CUOTAS_FECHA_MAXIMA`); una
 *   antigua que ya lo pasaba y no se toca, si (no se bloquea el resto de la edicion).
 * - Con `porcentajeEntero` (stands regulares): cada cuota nueva o con monto cambiado, salvo la ultima que recibe el
 *   saldo, es un porcentaje entero del total (el SIE solo acepta porcentajes enteros). Las que no cambian de monto no se
 *   revisan: los planes antiguos (33/33/34 con montos iguales) deben poder mover solo sus fechas.
 */
export function validarCronogramaNuevo(params: {
  vigentes: Array<CuotaCronograma & { bloqueo: BloqueoCuotaEdicion | null }>;
  nuevas: CuotaCronograma[];
  total: number;
  /** AAAA-MM-DD (Lima); sin el no se revisa contra la fecha actual. */
  hoy?: string;
  porcentajeEntero?: boolean;
}): string | null {
  const { vigentes, nuevas, total, hoy, porcentajeEntero } = params;
  if (nuevas.length < 1 || nuevas.length > MAX_CUOTAS_PERSONALIZADAS) {
    return `El cronograma debe tener entre 1 y ${MAX_CUOTAS_PERSONALIZADAS} cuotas.`;
  }
  if (nuevas.some((c, i) => c.numero !== i + 1)) return "Las cuotas deben ir numeradas 1, 2, 3… sin saltos.";
  if (nuevas.some((c) => !Number.isFinite(c.monto) || c.monto <= 0 || Math.abs(c.monto - redondear2(c.monto)) > 1e-9)) {
    return "Cada cuota debe tener un monto mayor a cero con hasta 2 decimales.";
  }
  if (!fechasCuotasEstructuralmenteValidas(nuevas.map((c) => fechaCuota(c.fechaVencimiento)))) {
    return "Cada cuota debe tener fecha de vencimiento y las fechas deben ir en orden creciente.";
  }
  const suma = redondear2(nuevas.reduce((s, c) => s + c.monto, 0));
  if (Math.abs(suma - total) > TOLERANCIA_TOTAL_CUOTAS) {
    return `Las cuotas suman ${suma.toFixed(2)} y deben sumar el total ${total.toFixed(2)}.`;
  }
  for (const nueva of nuevas) {
    const vigente = vigentes.find((c) => c.numero === nueva.numero);
    const fechaNueva = fechaCuota(nueva.fechaVencimiento);
    const cambio = !vigente || fechaCuota(vigente.fechaVencimiento) !== fechaNueva;
    if (!cambio || !fechaNueva) continue;
    if (hoy && fechaNueva < hoy) return `La cuota ${nueva.numero} no puede vencer antes de hoy.`;
    if (fechaNueva > CUOTAS_FECHA_MAXIMA) {
      return `La cuota ${nueva.numero} no puede vencer después del ${fechaLegible(CUOTAS_FECHA_MAXIMA)} (fecha máxima del cronograma).`;
    }
  }
  if (porcentajeEntero) {
    const error = errorPorcentajeEntero(vigentes, nuevas, total);
    if (error) return error;
  }
  for (const fija of vigentes.filter((c) => c.bloqueo)) {
    const nueva = nuevas.find((c) => c.numero === fija.numero);
    if (!nueva || !mismaCuota(fija, nueva)) return mensajeCuotaFija(fija.numero, fija.bloqueo as BloqueoCuotaEdicion);
  }
  return null;
}

/** Error de usuario al intentar cambiar o quitar una cuota fija (pagada, facturada o con su factura pedida). */
export function mensajeCuotaFija(numero: number, bloqueo: BloqueoCuotaEdicion): string {
  return `La cuota ${numero} ya está ${bloqueo === BLOQUEOS_CUOTA_EDICION.SOLICITADA ? "con su factura solicitada" : bloqueo}: no se puede cambiar ni quitar.`;
}

/** AAAA-MM-DD -> DD/MM/AAAA (sin pasar por Date: sin desfase de zona horaria). */
function fechaLegible(fecha: string): string {
  return fecha.split("-").reverse().join("/");
}

/** El monto corresponde a un porcentaje entero del total (con la tolerancia del SIE). */
function esPorcentajeEnteroDelTotal(monto: number, total: number): boolean {
  const porcentaje = Math.round((monto / total) * CUOTAS_PORCENTAJE_TOTAL);
  const esperado = redondear2((total * porcentaje) / CUOTAS_PORCENTAJE_TOTAL);
  return porcentaje >= 1 && Math.abs(monto - esperado) <= TOLERANCIA_PORCENTAJE_ENTERO_CUOTA;
}

/** Todas las cuotas (salvo la ultima, que recibe el saldo) son un porcentaje entero del total, como exige el SIE. */
export function cronogramaConPorcentajesEnteros(cuotas: CuotaCronograma[], total: number): boolean {
  return total > 0 && cuotas.slice(0, -1).every((c) => esPorcentajeEnteroDelTotal(c.monto, total));
}

/** Primera cuota nueva o con monto cambiado (sin contar la ultima, que recibe el saldo) que no es un porcentaje entero del total. */
function errorPorcentajeEntero(
  vigentes: Array<CuotaCronograma & { bloqueo: BloqueoCuotaEdicion | null }>,
  nuevas: CuotaCronograma[],
  total: number,
): string | null {
  if (total <= 0) return null;
  for (const nueva of nuevas.slice(0, -1)) {
    const vigente = vigentes.find((v) => v.numero === nueva.numero);
    if (vigente && (vigente.bloqueo || Math.abs(vigente.monto - nueva.monto) < 0.005)) continue;
    if (!esPorcentajeEnteroDelTotal(nueva.monto, total)) {
      return `La cuota ${nueva.numero} debe ser un porcentaje entero del total (el SIE solo acepta porcentajes enteros en stands).`;
    }
  }
  return null;
}

/** Cronograma en una linea para el historial: "1) 2027-01-15 · 50000.00 | 2) 2027-03-15 · 50000.00". */
export function resumenCronograma(cuotas: CuotaCronograma[]): string {
  return [...cuotas]
    .sort((a, b) => a.numero - b.numero)
    .map((c) => `${c.numero}) ${fechaCuota(c.fechaVencimiento) ?? "—"} · ${c.monto.toFixed(2)}`)
    .join(" | ");
}

/** Lo que cambio entre dos cronogramas, en frases cortas para el historial ("Cuota 2: fecha 15/01/2027 → 15/02/2027"). */
export function cambiosCronograma(anteriores: CuotaCronograma[], nuevas: CuotaCronograma[]): string[] {
  const cambios: string[] = [];
  const maximo = Math.max(anteriores.length, nuevas.length);
  for (let numero = 1; numero <= maximo; numero++) {
    const antes = anteriores.find((c) => c.numero === numero);
    const despues = nuevas.find((c) => c.numero === numero);
    if (antes && !despues) {
      cambios.push(`Cuota ${numero}: eliminada (${antes.monto.toFixed(2)})`);
      continue;
    }
    if (!antes && despues) {
      cambios.push(`Cuota ${numero}: nueva por ${despues.monto.toFixed(2)} al ${fechaCuota(despues.fechaVencimiento) ?? "—"}`);
      continue;
    }
    if (!antes || !despues) continue;
    if (Math.abs(antes.monto - despues.monto) >= 0.005) {
      cambios.push(`Cuota ${numero}: monto ${antes.monto.toFixed(2)} → ${despues.monto.toFixed(2)}`);
    }
    if (fechaCuota(antes.fechaVencimiento) !== fechaCuota(despues.fechaVencimiento)) {
      cambios.push(`Cuota ${numero}: vencimiento ${fechaCuota(antes.fechaVencimiento) ?? "—"} → ${fechaCuota(despues.fechaVencimiento) ?? "—"}`);
    }
  }
  return cambios;
}

/**
 * Plan de la solicitud con las cuotas VIGENTES de Facturacion (cuando Facturacion edito el cronograma): mismo total,
 * descuento y moneda; numero, monto, fecha y porcentaje salen de `facturacion_cuota`. Es lo que se envia al SIE.
 * Sin `montoNeto`: el SIE recibe los importes con IGV de cada cuota.
 */
export function planConCuotasVigentes<
  T extends { total?: number; cuotas: Array<{ numero: number; porcentaje: number; monto: number; fechaVencimiento: string | null; montoNeto?: number }> },
>(plan: T, cuotas: CuotaCronograma[]): T {
  const ordenadas = [...cuotas].sort((a, b) => a.numero - b.numero);
  const total = typeof plan.total === "number" && plan.total > 0 ? plan.total : redondear2(ordenadas.reduce((s, c) => s + c.monto, 0));
  const porcentajes = porcentajesDeMontos(ordenadas.map((c) => c.monto), total);
  return {
    ...plan,
    cuotas: ordenadas.map((c, i) => ({
      numero: c.numero,
      porcentaje: porcentajes[i] ?? 0,
      monto: c.monto,
      fechaVencimiento: fechaCuota(c.fechaVencimiento),
    })),
  };
}

/**
 * Porcentajes (2 decimales) de cada cuota sobre el total, sumando exactamente 100: la ultima absorbe el redondeo.
 * Lo usa el plan vigente que se envia al SIE cuando Facturacion edito las cuotas.
 */
export function porcentajesDeMontos(montos: number[], total: number): number[] {
  if (montos.length === 0 || total <= 0) return montos.map(() => 0);
  const porcentajes = montos.map((m) => redondear2((m / total) * 100));
  const ultimo = porcentajes.length - 1;
  porcentajes[ultimo] = redondear2(CUOTAS_PORCENTAJE_TOTAL - porcentajes.slice(0, ultimo).reduce((s, p) => s + p, 0));
  return porcentajes;
}
