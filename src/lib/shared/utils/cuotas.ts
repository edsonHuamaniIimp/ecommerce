import { CUOTAS_DIAS_MIN_ENTRE, CUOTAS_DIAS_PLAZO_RELATIVO, CUOTAS_FECHA_LIMITE_DOS_CUOTAS, CUOTAS_FECHA_MAXIMA, CUOTAS_MESES_MAX_POR_CUOTA, CUOTAS_PORCENTAJE_PASO, CUOTAS_PORCENTAJE_TOTAL, CUOTAS_PORCENTAJE_TOLERANCIA, HITOS_CUOTAS, MAX_CUOTAS_PERSONALIZADAS, MODALIDADES_CUOTAS, MODOS_CUOTAS, MODOS_PAGO, PORCENTAJES_POR_MODALIDAD, type ModalidadCuotas } from "@/lib/shared/constants";
import { dateUtils } from "./date";
import { calcularImportes, desglosarTotalConIgv, redondear2, sumarMontos } from "./importes";

/** Cuota del cronograma del contrato (Anexo 2). */
export interface CuotaPlan {
  numero: number;
  porcentaje: number;
  monto: number;
  /** Fecha de vencimiento ISO (yyyy-mm-dd) o null si no aplica. */
  fechaVencimiento: string | null;
  /** Solo en los planes por monto (`MODOS_CUOTAS.MONTO`): monto sin IGV pactado de la cuota. */
  montoNeto?: number;
}

/**
 * Valida un plan antes de usarlo como fuente de Facturacion. Devuelve el total
 * exacto (suma de cuotas) o lanza un error si los montos no son coherentes.
 */
export interface PlanFacturacionValidable {
  cuotas?: Array<{ numero?: number; porcentaje?: number; monto: number }>;
  moneda?: string;
  tipoCambio?: number | null;
  /** `MODOS_CUOTAS.MONTO`: el monto manda y el porcentaje es informativo (no se exige monto = total x porcentaje). */
  modoCuotas?: string;
}

export function validarPlanFacturacion(plan: PlanFacturacionValidable | null | undefined): number {
  const cuotas = plan?.cuotas;
  if (!Array.isArray(cuotas) || cuotas.length === 0) {
    throw new Error("El plan de facturacion no tiene cuotas");
  }

  const tienePorcentajes = cuotas.every(
    (cuota) => typeof cuota.porcentaje === "number" && Number.isFinite(cuota.porcentaje),
  );
  cuotas.forEach((cuota, index) => {
    if (!Number.isFinite(cuota.monto) || cuota.monto < 0) {
      throw new Error(`La cuota ${index + 1} tiene un monto invalido`);
    }
    if (Math.abs(cuota.monto - redondear2(cuota.monto)) > 1e-9) {
      throw new Error(`La cuota ${index + 1} no esta redondeada a centavos`);
    }
    if (cuota.numero !== undefined && cuota.numero !== index + 1) {
      throw new Error("Las cuotas no estan numeradas de forma consecutiva");
    }
  });

  if (tienePorcentajes) {
    const porcentajes = cuotas.map((cuota) => Number(cuota.porcentaje));
    if (porcentajes.some((porcentaje) => porcentaje <= 0)) {
      throw new Error("Cada cuota debe tener un porcentaje mayor a cero");
    }
    if (Math.abs(porcentajes.reduce((total, porcentaje) => total + porcentaje, 0) - 100) >= CUOTAS_PORCENTAJE_TOLERANCIA) {
      throw new Error("Los porcentajes del plan no suman 100%");
    }
  }

  const total = sumarMontos(cuotas);
  if (total <= 0) {
    throw new Error("El total del plan de facturacion debe ser mayor a cero");
  }

  /* En el plan por monto el porcentaje (2 decimales) es informativo: los montos ya se validaron contra el neto al crearlo. */
  if (tienePorcentajes && plan?.modoCuotas !== MODOS_CUOTAS.MONTO) {
    let acumulado = 0;
    cuotas.forEach((cuota, index) => {
      const esUltima = index === cuotas.length - 1;
      const esperado = esUltima
        ? redondear2(total - acumulado)
        : redondear2(total * (Number(cuota.porcentaje) / 100));
      if (Math.abs(cuota.monto - esperado) > 0.005) {
        throw new Error(`El monto de la cuota ${index + 1} no coincide con su porcentaje`);
      }
      acumulado = redondear2(acumulado + cuota.monto);
    });
  }

  return total;
}

/** Cuota minima que necesitan los validadores (sin monto). */
export interface CuotaProgramada {
  porcentaje: number;
  fechaVencimiento: string | null;
}

/**
 * Configuracion personalizada de cuotas de una empresa: cantidad exacta de cuotas
 * y fechas de vencimiento definidas por el administrador.
 */
export interface ConfigCuotasEmpresa {
  /** Cantidad de cuotas (1..9; limite operativo del IIMP). */
  maxCuotas: number;
  /** Fechas ISO yyyy-mm-dd, una por cuota, en orden ascendente. */
  fechas: string[];
  /**
   * Porcentajes fijos definidos por el IIMP. Si se omite, se mantiene el
   * comportamiento legacy: el cliente distribuye los porcentajes.
   */
  porcentajes?: number[];
}

/** True si los porcentajes tienen hasta 2 decimales (paso permitido). */
function porcentajeConPrecisionValida(porcentaje: number): boolean {
  const pasos = porcentaje / CUOTAS_PORCENTAJE_PASO;
  return Number.isFinite(pasos) && Math.abs(pasos - Math.round(pasos)) < 1e-9;
}

/** True si la configuracion fija los porcentajes que debe respetar el cliente. */
export function configCuotasFijaPorcentajes(config: ConfigCuotasEmpresa | null | undefined): boolean {
  return Boolean(config && Array.isArray(config.porcentajes) && config.porcentajes.length > 0);
}

/** True si la configuracion tiene cantidad y fechas validas y futuras. */
export function configCuotasValida(
  config: ConfigCuotasEmpresa | null | undefined,
  hoyISO: string = dateUtils.todayLimaInputValue(),
  /** Permite que la primera cuota venza hoy (reserva administrativa). */
  permitirHoy = false,
): boolean {
  if (!config) return false;
  if (!Number.isInteger(config.maxCuotas) || config.maxCuotas < 1 || config.maxCuotas > MAX_CUOTAS_PERSONALIZADAS) return false;
  if (!Array.isArray(config.fechas) || config.fechas.length !== config.maxCuotas) return false;
  const fechas = config.fechas;
  const fechasValidas = fechas.every((fecha, i) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
    if (permitirHoy && i === 0) {
      if (fecha < hoyISO) return false;
    } else if (fecha <= hoyISO) {
      return false;
    }
    return i === 0 || fecha > (fechas[i - 1] ?? "");
  });
  if (!fechasValidas) return false;
  if (config.porcentajes === undefined) return true;
  if (!Array.isArray(config.porcentajes) || config.porcentajes.length !== config.maxCuotas) return false;
  if (!config.porcentajes.every(porcentajeConPrecisionValida)) return false;
  return porcentajesValidos(config.porcentajes, config.maxCuotas);
}

/** Normaliza la configuracion recibida (trim) para persistirla. */
export function normalizarConfigCuotas(config: ConfigCuotasEmpresa): ConfigCuotasEmpresa {
  return {
    maxCuotas: config.maxCuotas,
    fechas: config.fechas.map((fecha) => fecha.trim()),
    ...(config.porcentajes
      ? { porcentajes: config.porcentajes.map((porcentaje) => redondear2(porcentaje)) }
      : {}),
  };
}

/** Porcentajes equitativos para una cantidad de cuotas (la ultima absorbe el redondeo). */
export function porcentajesEquitativos(cantidad: number): number[] {
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_CUOTAS_PERSONALIZADAS) return [];
  const base = Math.floor((100 / cantidad) * 100) / 100;
  const porcentajes = Array.from({ length: cantidad }, () => base);
  porcentajes[cantidad - 1] = redondear2(100 - base * (cantidad - 1));
  return porcentajes;
}

/** Cuotas iniciales para una configuracion personalizada valida. */
export function cuotasPersonalizadasIniciales(
  config: ConfigCuotasEmpresa | null | undefined,
  hoyISO: string = dateUtils.todayLimaInputValue(),
): Array<{ porcentaje: number; fecha: string }> | null {
  if (!config || !configCuotasValida(config, hoyISO)) return null;
  const porcentajes = config.porcentajes ?? porcentajesEquitativos(config.maxCuotas);
  return config.fechas.map((fecha, i) => ({ porcentaje: porcentajes[i] ?? 0, fecha }));
}

/**
 * True si las cuotas usan exactamente las fechas configuradas por el administrador
 * y sus porcentajes son validos. Si la configuracion define porcentajes, tambien
 * deben coincidir exactamente.
 */
export function cuotasCoincidenConfig(
  cuotas: CuotaProgramada[],
  config: ConfigCuotasEmpresa | null | undefined,
  hoyISO: string = dateUtils.todayLimaInputValue(),
): boolean {
  if (!config || !configCuotasValida(config, hoyISO)) return false;
  if (cuotas.length !== config.maxCuotas) return false;
  if (!porcentajesValidos(cuotas.map((c) => c.porcentaje), config.maxCuotas)) return false;
  if (config.porcentajes) {
    const porcentajesFijos = config.porcentajes;
    if (!cuotas.every((cuota, i) => Math.abs(cuota.porcentaje - (porcentajesFijos[i] ?? NaN)) < CUOTAS_PORCENTAJE_TOLERANCIA)) {
      return false;
    }
  }
  return cuotas.every((cuota, i) => cuota.fechaVencimiento === config.fechas[i]);
}

/**
 * Cronogramas oficiales por cantidad de cuotas. Se elige el primero cuyas fechas
 * sean estrictamente posteriores a la reserva.
 */
const CRONOGRAMAS: Record<ModalidadCuotas, readonly (readonly string[])[]> = {
  [MODALIDADES_CUOTAS.UNA]: [[HITOS_CUOTAS.PRIMERA_2026], [HITOS_CUOTAS.ULTIMA]],
  [MODALIDADES_CUOTAS.DOS]: [
    [HITOS_CUOTAS.PRIMERA_2026, HITOS_CUOTAS.ULTIMA],
    [HITOS_CUOTAS.PRIMERA_2027, HITOS_CUOTAS.ULTIMA],
    [HITOS_CUOTAS.SEGUNDA_2027, HITOS_CUOTAS.ULTIMA],
  ],
  [MODALIDADES_CUOTAS.TRES]: [
    [HITOS_CUOTAS.PRIMERA_2026, HITOS_CUOTAS.SEGUNDA_2026, HITOS_CUOTAS.ULTIMA],
    [HITOS_CUOTAS.PRIMERA_2027, HITOS_CUOTAS.SEGUNDA_2027, HITOS_CUOTAS.ULTIMA],
  ],
};

/** True si `cantidad` es una modalidad del wizard (1, 2 o 3 cuotas). */
export function esModalidadCuotas(cantidad: number): cantidad is ModalidadCuotas {
  return cantidad === MODALIDADES_CUOTAS.UNA || cantidad === MODALIDADES_CUOTAS.DOS || cantidad === MODALIDADES_CUOTAS.TRES;
}

/**
 * Fechas del primer cronograma fijo de la modalidad cuyas fechas son estrictamente
 * posteriores a `hoyISO`; si ya no queda ninguno, el cronograma relativo a la solicitud.
 * 2 cuotas solo hasta `CUOTAS_FECHA_LIMITE_DOS_CUOTAS`. Devuelve null si la modalidad no esta disponible.
 */
export function cronogramaPredeterminado(
  cantidad: number,
  hoyISO: string = dateUtils.todayLimaInputValue(),
): string[] | null {
  if (!esModalidadCuotas(cantidad)) return null;
  if (cantidad === MODALIDADES_CUOTAS.DOS && hoyISO > CUOTAS_FECHA_LIMITE_DOS_CUOTAS) return null;
  const opciones = CRONOGRAMAS[cantidad];
  const encontrado = opciones.find((fechas) => fechas.every((fecha) => fecha > hoyISO));
  if (encontrado) return [...encontrado];
  return cronogramaRelativo(cantidad, hoyISO);
}

/** Suma dias calendario a una fecha ISO (yyyy-mm-dd) sin depender de la zona horaria. */
export function sumarDiasISO(fechaISO: string, dias: number): string {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio ?? 1970, (mes ?? 1) - 1, (dia ?? 1) + dias));
  return fecha.toISOString().slice(0, 10);
}

/**
 * Cronograma cuando ya no queda un hito fijo (acuerdo PERUMIN 38 del 17-12-2026): la primera cuota vence a
 * `CUOTAS_DIAS_PLAZO_RELATIVO` dias de la solicitud, sin pasar `CUOTAS_FECHA_MAXIMA`; en 2 cuotas la segunda vence
 * en `CUOTAS_FECHA_MAXIMA`. 3 cuotas no tiene cronograma relativo (se cierra con su ultimo hito).
 */
function cronogramaRelativo(cantidad: ModalidadCuotas, hoyISO: string): string[] | null {
  if (cantidad === MODALIDADES_CUOTAS.TRES) return null;
  const aPlazo = sumarDiasISO(hoyISO, CUOTAS_DIAS_PLAZO_RELATIVO);
  const primera = aPlazo < CUOTAS_FECHA_MAXIMA ? aPlazo : CUOTAS_FECHA_MAXIMA;
  if (primera <= hoyISO) return null;
  if (cantidad === MODALIDADES_CUOTAS.UNA) return [primera];
  return primera < CUOTAS_FECHA_MAXIMA ? [primera, CUOTAS_FECHA_MAXIMA] : null;
}

/** Configuracion porcentaje/fecha por defecto para el wizard (sin montos). */
export function cuotasPredeterminadas(
  cantidad: ModalidadCuotas,
  hoyISO: string = dateUtils.todayLimaInputValue(),
): Array<{ porcentaje: number; fecha: string }> | null {
  const fechas = cronogramaPredeterminado(cantidad, hoyISO);
  if (!fechas) return null;
  return PORCENTAJES_POR_MODALIDAD[cantidad].map((porcentaje, i) => ({
    porcentaje,
    fecha: fechas[i] ?? "",
  }));
}

/** Plan con montos y fechas fijas; null si la modalidad ya no esta disponible. */
export function planPagoPredeterminado(
  montoTotal: number,
  cantidad: ModalidadCuotas,
  hoyISO: string = dateUtils.todayLimaInputValue(),
): CuotaPlan[] | null {
  const fechas = cronogramaPredeterminado(cantidad, hoyISO);
  if (!fechas) return null;
  return planCuotasConFechas(montoTotal, [...PORCENTAJES_POR_MODALIDAD[cantidad]], fechas);
}

/**
 * Valida que las cuotas sean exactamente una modalidad fija vigente para la fecha:
 * misma cantidad, mismos porcentajes y mismas fechas. No acepta fechas libres.
 */
export function cronogramaValido(
  cuotas: CuotaProgramada[],
  hoyISO: string = dateUtils.todayLimaInputValue(),
): boolean {
  if (cuotas.length < 1 || cuotas.length > 3) return false;
  if (!porcentajesValidos(cuotas.map((c) => c.porcentaje))) return false;
  const cantidad = cuotas.length as ModalidadCuotas;
  const porcentajesEsperados = PORCENTAJES_POR_MODALIDAD[cantidad];
  if (cuotas.some((c, i) => c.porcentaje !== porcentajesEsperados[i])) return false;
  const fechas = cronogramaPredeterminado(cantidad, hoyISO);
  if (!fechas) return false;
  return cuotas.every((c, i) => c.fechaVencimiento === fechas[i]);
}

/** True si todas las fechas tienen formato ISO y van en orden ascendente (legacy). */
export function fechasCuotasEstructuralmenteValidas(fechas: Array<string | null>): boolean {
  if (fechas.length < 1) return false;
  let previa: string | null = null;
  for (const fecha of fechas) {
    if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
    if (previa && fecha <= previa) return false;
    previa = fecha;
  }
  return true;
}

/** Modalidad contractual a partir de los porcentajes (la 4 es personalizada/legacy). */
export function modalidadDeCuotas(porcentajes: number[]): string {
  if (porcentajes.length === 1 && porcentajes[0] === 100) return MODOS_PAGO.COMPLETO;
  if (porcentajes.length === 2 && porcentajes[0] === 50 && porcentajes[1] === 50) return MODOS_PAGO.CUOTAS;
  if (porcentajes.length === 3 && porcentajes[0] === 40 && porcentajes[1] === 30 && porcentajes[2] === 30) return MODOS_PAGO.TRES_CUOTAS;
  return MODOS_PAGO.PERSONALIZADO;
}

/** Etiqueta visible de la modalidad contractual. */
export function etiquetaModalidad(modalidad: string): string {
  if (modalidad === MODOS_PAGO.COMPLETO) return "1 cuota (100%)";
  if (modalidad === MODOS_PAGO.CUOTAS) return "2 cuotas (50% / 50%)";
  if (modalidad === MODOS_PAGO.TRES_CUOTAS) return "3 cuotas (40% / 30% / 30%)";
  return "Cronograma personalizado";
}

/** Suma dias calendario a una fecha y devuelve ISO (yyyy-mm-dd) en hora local. */
export function sumarDias(fecha: Date, dias: number): string {
  const d = new Date(fecha);
  d.setDate(d.getDate() + dias);
  return dateUtils.inputValue(d);
}

/** Suma meses a una fecha ISO recortando al ultimo dia del mes destino (31/01 + 1 mes = 28/02). */
export function sumarMesesISO(fechaISO: string, meses: number): string {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const destino = new Date(anio ?? 1970, (mes ?? 1) - 1 + meses, 1);
  const ultimoDia = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
  destino.setDate(Math.min(dia ?? 1, ultimoDia));
  return dateUtils.inputValue(destino);
}

/**
 * Fecha maxima de la cuota `indice` (0-based): cuota N hasta N meses desde la solicitud,
 * con el tope absoluto del cronograma (CUOTAS_FECHA_MAXIMA).
 */
export function fechaMaximaCuota(indice: number, hoy: Date = new Date()): string {
  const limite = sumarMesesISO(dateUtils.inputValue(hoy), (indice + 1) * CUOTAS_MESES_MAX_POR_CUOTA);
  return limite < CUOTAS_FECHA_MAXIMA ? limite : CUOTAS_FECHA_MAXIMA;
}

/** True si cada fecha respeta el maximo de su cuota (cuota N: N meses, tope del cronograma). */
export function fechasCuotasEnRango(fechas: Array<string | null>, hoy: Date = new Date()): boolean {
  if (fechas.length < 1) return false;
  return fechas.every((fecha, i) => Boolean(fecha) && (fecha as string) <= fechaMaximaCuota(i, hoy));
}

/**
 * Siguiente fecha por defecto: primera cuota a 30 dias de hoy y cada siguiente a los
 * 45 dias de la anterior (referencia del Anexo 2); el cliente puede editarla.
 */
export function siguienteFechaCuota(fechaPrevia: string | null, hoy: Date = new Date()): string {
  if (!fechaPrevia) return sumarDias(hoy, 30);
  return sumarDias(new Date(`${fechaPrevia}T00:00:00`), 45);
}

/**
 * Monto de una cuota a partir de su porcentaje, redondeado a centavos.
 * Devuelve 0 para valores invalidos o no positivos; el formulario valida antes
 * de persistir. La fuente de verdad del plan sigue siendo el porcentaje.
 */
export function montoCuotaDesdePorcentaje(montoTotal: number, porcentaje: number): number {
  if (!Number.isFinite(montoTotal) || montoTotal <= 0) return 0;
  if (!Number.isFinite(porcentaje) || porcentaje <= 0) return 0;
  return redondear2(montoTotal * (porcentaje / 100));
}

/**
 * Porcentaje de una cuota a partir de su monto, redondeado a dos decimales.
 * Se usa solo para edicion/previsualizacion; el backend recalcula el monto
 * definitivo desde el porcentaje y absorbe el redondeo en la ultima cuota.
 */
export function porcentajeCuotaDesdeMonto(montoTotal: number, monto: number): number {
  if (!Number.isFinite(montoTotal) || montoTotal <= 0) return 0;
  if (!Number.isFinite(monto) || monto <= 0) return 0;
  return redondear2((monto / montoTotal) * 100);
}

/** Suma de porcentajes redondeada a dos decimales (paso permitido). */
export function sumarPorcentajes(porcentajes: number[]): number {
  return redondear2(
    porcentajes.reduce(
      (total, porcentaje) => total + (Number.isFinite(porcentaje) ? porcentaje : 0),
      0,
    ),
  );
}

/** Porcentaje pendiente de distribuir, sin permitir resultados negativos. */
export function porcentajeRestante(porcentajes: number[]): number {
  return Math.max(0, redondear2(100 - sumarPorcentajes(porcentajes)));
}

/** Montos por cuota: la ultima absorbe el resto para que la suma sea exactamente el total. */
function montosDeCuotas(montoTotal: number, porcentajes: number[]): number[] {
  const montos: number[] = [];
  let acumulado = 0;
  porcentajes.forEach((porcentaje, i) => {
    const esUltima = i === porcentajes.length - 1;
    const monto = esUltima
      ? Math.max(0, redondear2(montoTotal - acumulado))
      : redondear2(montoTotal * (porcentaje / 100));
    acumulado = redondear2(acumulado + monto);
    montos.push(monto);
  });
  return montos;
}

/** Plan de cuotas con fechas configuradas por el cliente (montos calculados en el servidor). */
export function planCuotasConFechas(
  montoTotal: number,
  porcentajes: number[],
  fechas: Array<string | null>,
): CuotaPlan[] {
  const montos = montosDeCuotas(montoTotal, porcentajes);
  return porcentajes.map((porcentaje, i) => ({
    numero: i + 1,
    porcentaje,
    monto: montos[i] ?? 0,
    fechaVencimiento: fechas[i] ?? null,
  }));
}

/** Cronograma con fechas referenciales (primera a 30 dias y cada siguiente a 45). */
export function planCuotas(montoTotal: number, porcentajes: number[], fechaBase: Date = new Date()): CuotaPlan[] {
  const validos = porcentajes.length > 0 ? porcentajes : [100];
  const fechas: string[] = [];
  let previa: string | null = null;
  for (let i = 0; i < validos.length; i++) {
    previa = siguienteFechaCuota(previa, fechaBase);
    fechas.push(previa);
  }
  return planCuotasConFechas(montoTotal, validos, fechas);
}

/**
 * Cronograma segun la modalidad clasica del contrato (compatibilidad):
 *  - `completo`: 100% a 30 dias de la firma.
 *  - `cuotas`: 50% a 30 dias + 50% a los 45 dias del primer pago.
 */
export function planCuotasPorModalidad(
  montoTotal: number,
  modalidad: string,
  fechaBase: Date = new Date(),
): CuotaPlan[] {
  return planCuotas(montoTotal, modalidad === MODOS_PAGO.CUOTAS ? [50, 50] : [100], fechaBase);
}

/** True si los porcentajes configurados son validos (1..maxCuotas cuotas que suman 100%). */
export function porcentajesValidos(porcentajes: number[], maxCuotas = 3): boolean {
  if (porcentajes.length < 1 || porcentajes.length > maxCuotas) return false;
  if (porcentajes.some((p) => !Number.isFinite(p) || p <= 0)) return false;
  const suma = porcentajes.reduce((s, p) => s + p, 0);
  return Math.abs(suma - 100) < 0.01;
}

/**
 * True si las fechas de pago son validas: formato ISO (yyyy-mm-dd), no anteriores a hoy
 * y cada cuota posterior a la anterior con el minimo de separacion (CUOTAS_DIAS_MIN_ENTRE).
 * Se comparan como texto ISO (orden lexicografico).
 */
export function fechasCuotasValidas(fechas: Array<string | null>, hoyISO: string = dateUtils.todayInputValue()): boolean {
  if (fechas.length < 1) return false;
  let previa: string | null = null;
  for (const fecha of fechas) {
    if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
    const ms = new Date(`${fecha}T00:00:00`).getTime();
    if (Number.isNaN(ms)) return false;
    if (fecha < hoyISO) return false;
    if (previa && fecha < sumarDias(new Date(`${previa}T00:00:00`), CUOTAS_DIAS_MIN_ENTRE)) return false;
    previa = fecha;
  }
  return true;
}

const aCentavos = (valor: number): number => Math.round((valor + Number.EPSILON) * 100);

/** Cuotas fijadas por monto (`MODOS_CUOTAS.MONTO`): porcentajes informativos y montos con IGV del plan. */
export interface CuotasPorMonto {
  /** Porcentaje informativo de cada cuota, con 2 decimales; suman 100 (la ultima recibe lo que falta). */
  porcentajes: number[];
  /** Monto con IGV de cada cuota: su neto + su IGV; la ultima recibe lo que falta para el total (redondeo del IGV). */
  montos: number[];
  /** Suma de los montos sin IGV ingresados. */
  sumaNetos: number;
  /** Todas las cuotas tienen monto en centavos, suman exactamente la base neta y la ultima no queda con IGV negativo. */
  cuadra: boolean;
}

/** Porcentajes informativos con 2 decimales que suman 100: la ultima recibe lo que falta (o la mayor, si a la ultima no le alcanza). */
function porcentajesInformativos(netosC: number[], baseC: number, cuadra: boolean): number[] {
  const porcentajes = netosC.map((c) => (baseC > 0 && c > 0 ? Math.max(CUOTAS_PORCENTAJE_PASO, redondear2((c * 100) / baseC)) : 0));
  if (!cuadra) return porcentajes;
  const ultima = porcentajes.length - 1;
  const previos = porcentajes.slice(0, ultima).reduce((suma, p) => suma + p, 0);
  const resto = redondear2(100 - previos);
  if (resto >= CUOTAS_PORCENTAJE_PASO) {
    porcentajes[ultima] = resto;
    return porcentajes;
  }
  porcentajes[ultima] = CUOTAS_PORCENTAJE_PASO;
  const mayor = porcentajes.indexOf(Math.max(...porcentajes));
  porcentajes[mayor] = redondear2((porcentajes[mayor] ?? 0) + 100 - porcentajes.reduce((suma, p) => suma + p, 0));
  return porcentajes;
}

/**
 * Cuotas por monto exacto: el usuario fija el monto SIN IGV de cada cuota. El monto con IGV de cada cuota es su neto
 * mas su IGV y la ultima recibe lo que falta para el total (el redondeo del IGV, centavos); asi la base de cada cuota
 * es exactamente lo tecleado. El porcentaje (2 decimales) es solo informativo. `baseNeta` es el neto del contrato
 * (sin IGV); el total con IGV es `calcularImportes(baseNeta).total`, el mismo que guarda el servidor.
 */
export function calcularCuotasPorMonto(netos: number[], baseNeta: number): CuotasPorMonto {
  const valida = Number.isFinite(baseNeta) && baseNeta > 0;
  const total = valida ? calcularImportes(baseNeta).total : 0;
  const netosC = netos.map((neto) => (Number.isFinite(neto) && neto > 0 ? aCentavos(neto) : 0));
  const baseC = valida ? aCentavos(baseNeta) : 0;
  const sumaC = netosC.reduce((suma, c) => suma + c, 0);
  /* Un monto con mas de 2 decimales (p. ej. 48500.004) no cuadra: nunca se redondea en silencio. */
  const enCentavos = netos.every((neto) => tieneDecimalesMaximos(neto, 2));
  const ultima = netosC.length - 1;
  const sumaCuadra = netosC.length > 0 && baseC > 0 && enCentavos && netosC.every((c) => c > 0) && sumaC === baseC;

  const montos = netosC.map((c) => (c > 0 ? calcularImportes(c / 100).total : 0));
  if (sumaCuadra) {
    const previos = montos.slice(0, ultima).reduce((suma, monto) => suma + aCentavos(monto), 0);
    montos[ultima] = Math.max(0, (aCentavos(total) - previos) / 100);
  }
  /* La ultima cuota absorbe el redondeo del IGV; nunca puede quedar con un IGV negativo (cuota final de centavos). */
  const cuadra = sumaCuadra && aCentavos(montos[ultima] ?? 0) >= (netosC[ultima] ?? 0);

  return { porcentajes: porcentajesInformativos(netosC, baseC, cuadra), montos, sumaNetos: sumaC / 100, cuadra };
}

/**
 * Plan por monto que guarda el servidor (`MODOS_CUOTAS.MONTO`): cada cuota con su monto sin IGV, su monto con IGV y su
 * porcentaje informativo. Devuelve null si los montos no cuadran exactamente con el neto del contrato.
 */
export function planCuotasPorMonto(netos: number[], baseNeta: number, fechas: Array<string | null>): CuotaPlan[] | null {
  const calculo = calcularCuotasPorMonto(netos, baseNeta);
  if (!calculo.cuadra) return null;
  return netos.map((neto, i) => ({
    numero: i + 1,
    porcentaje: calculo.porcentajes[i] ?? 0,
    monto: calculo.montos[i] ?? 0,
    montoNeto: redondear2(neto),
    fechaVencimiento: fechas[i] ?? null,
  }));
}

/**
 * Plan por monto fijado CON IGV (pabellones, "Editar cuotas"): cada cuota queda exactamente con el monto indicado. Su
 * neto es ese monto sin IGV y la ultima recibe el neto que falta (el mismo reparto que viaja al SIE). Devuelve null si
 * los montos no suman exactamente el total del contrato.
 */
export function planCuotasPorMontoConIgv(montos: number[], baseNeta: number, fechas: Array<string | null>): CuotaPlan[] | null {
  if (montos.length === 0 || !Number.isFinite(baseNeta) || baseNeta <= 0) return null;
  if (!montos.every((monto) => monto > 0 && tieneDecimalesMaximos(monto, 2))) return null;
  const importes = calcularImportes(baseNeta);
  const montosC = montos.map(aCentavos);
  if (montosC.reduce((suma, c) => suma + c, 0) !== aCentavos(importes.total)) return null;
  const baseC = aCentavos(importes.valorVenta);
  const ultima = montosC.length - 1;
  const netosC = montos.map((monto) => aCentavos(desglosarTotalConIgv(monto).valorVenta));
  netosC[ultima] = baseC - netosC.slice(0, ultima).reduce((suma, c) => suma + c, 0);
  if (netosC.some((neto, i) => neto <= 0 || neto > (montosC[i] ?? 0))) return null;
  const porcentajes = porcentajesInformativos(netosC, baseC, true);
  return montosC.map((c, i) => ({
    numero: i + 1,
    porcentaje: porcentajes[i] ?? 0,
    monto: c / 100,
    montoNeto: (netosC[i] ?? 0) / 100,
    fechaVencimiento: fechas[i] ?? null,
  }));
}

/** True si el valor (porcentaje o monto) tiene como maximo `decimales` decimales, sin falsos negativos por coma flotante. */
export function tieneDecimalesMaximos(valor: number, decimales: number): boolean {
  if (!Number.isFinite(valor)) return false;
  const escalado = valor * 10 ** decimales;
  /* Holgura por ruido de coma flotante, proporcional a la magnitud (hasta 1e10 con 8 decimales); un decimal extra desvia >= 0.1. */
  return Math.abs(escalado - Math.round(escalado)) < 1e-9 + Math.abs(escalado) * 1e-12;
}

/** Porcentaje para mostrar: hasta 2 decimales sin ceros sobrantes (40, 33.19). El valor guardado conserva su precision. */
export function porcentajeVisible(porcentaje: number): string {
  if (!Number.isFinite(porcentaje)) return "0";
  return String(Number(porcentaje.toFixed(2)));
}

/**
 * Porcentajes con que viajan al SIE, que solo acepta enteros mayores que 0 que sumen 100 (rechaza decimales con
 * "Cuotas[n].Porcentaje debe ser un entero mayor que 0"). Cada uno se redondea al entero (minimo 1) y la ultima recibe
 * lo que falta; si a la ultima no le alcanza, se descuenta de la mayor. Con porcentajes enteros devuelve los mismos.
 * Para planes por monto el entero es referencial: los importes exactos de la cuota viajan en BaseImponible/Igv/Monto.
 */
export function porcentajesEnterosParaSie(porcentajes: number[]): number[] {
  const enteros = porcentajes.map((p) => Math.max(1, Math.round(p)));
  const ultima = enteros.length - 1;
  if (ultima < 0) return enteros;
  enteros[ultima] = CUOTAS_PORCENTAJE_TOTAL - enteros.slice(0, ultima).reduce((suma, p) => suma + p, 0);
  while ((enteros[ultima] ?? 0) < 1) {
    const previos = enteros.slice(0, ultima);
    const mayor = previos.indexOf(Math.max(...previos));
    if (mayor < 0 || (enteros[mayor] ?? 0) <= 1) break;
    enteros[mayor] = (enteros[mayor] ?? 0) - 1;
    enteros[ultima] = (enteros[ultima] ?? 0) + 1;
  }
  return enteros;
}
