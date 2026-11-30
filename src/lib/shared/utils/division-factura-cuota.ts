import {
  CONCEPTOS_FACTURA_CUOTA,
  MAX_DESCRIPCION_FACTURA,
  type ConceptoFacturaCuota,
} from "@/lib/shared/constants";

/**
 * Una linea de la factura de una cuota de stands y auspicios: un concepto de servicio y lo que le corresponde de la
 * cuota (monto con IGV, en la moneda del contrato). La cuota se factura en UN solo documento con una linea por concepto.
 */
export interface DivisionFacturaCuota {
  concepto: ConceptoFacturaCuota | string;
  monto: number;
  /** Texto libre de la factura (uno solo por documento; se guarda en la primera linea). */
  descripcion?: string | null;
}

/** Reparto por defecto de una cuota: cada concepto con el monto y el % del contrato que le corresponde. */
export interface ConceptoSugerido {
  concepto: ConceptoFacturaCuota;
  monto: number;
  /** % del contrato que representa el concepto (0-100, 2 decimales). */
  porcentaje: number;
}

const aCentavos = (valor: number): number => Math.round((valor + Number.EPSILON) * 100);

const CONCEPTOS_VALIDOS: string[] = Object.values(CONCEPTOS_FACTURA_CUOTA);

const texto = (centavos: number): string => (Math.abs(centavos) / 100).toFixed(2);

/** Suma de las lineas en centavos. */
export function sumaDivisionesCentavos(divisiones: DivisionFacturaCuota[]): number {
  return divisiones.reduce((total, division) => total + aCentavos(Number(division.monto) || 0), 0);
}

/**
 * Reparte el monto de una cuota entre los conceptos del contrato en proporcion a su peso (base neta de cada concepto en
 * el contrato). Asi cada cuota lleva a cada concepto el mismo % que tiene en el contrato; la ultima linea absorbe los
 * centavos para que la suma sea exactamente la cuota. Los conceptos sin peso no generan linea.
 */
export function repartirCuotaPorConcepto(
  montoCuota: number,
  pesos: Array<{ concepto: ConceptoFacturaCuota; peso: number }>,
): ConceptoSugerido[] {
  const conPeso = pesos.filter((p) => p.peso > 0);
  const sumaPesos = conPeso.reduce((total, p) => total + p.peso, 0);
  if (conPeso.length === 0 || sumaPesos <= 0) return [];
  const totalC = aCentavos(montoCuota);
  let acumuladoC = 0;
  return conPeso.map((p, indice) => {
    const montoC = indice === conPeso.length - 1 ? totalC - acumuladoC : Math.round((totalC * p.peso) / sumaPesos);
    acumuladoC += montoC;
    return { concepto: p.concepto, monto: montoC / 100, porcentaje: Math.round((p.peso * 10000) / sumaPesos) / 100 };
  });
}

/**
 * Valida la factura de UNA cuota: un solo documento con una linea por concepto (sin repetir), cada una con monto > 0,
 * y la suma de las lineas igual al monto de la cuota (la factura cubre siempre la cuota completa). Devuelve el mensaje o null.
 */
export function validarFacturaCuota(montoCuota: number, lineas: DivisionFacturaCuota[]): string | null {
  if (lineas.length === 0) return "Agrega al menos un concepto.";
  const vistos = new Set<string>();
  for (const [indice, linea] of lineas.entries()) {
    const numero = indice + 1;
    const concepto = String(linea.concepto);
    if (!CONCEPTOS_VALIDOS.includes(concepto)) return `La linea ${numero} no tiene un concepto valido.`;
    if (vistos.has(concepto)) return `El concepto de la linea ${numero} esta repetido: cada concepto va en una sola linea.`;
    vistos.add(concepto);
    const valor = Number(linea.monto);
    if (!Number.isFinite(valor) || aCentavos(valor) <= 0) return `La linea ${numero} debe tener un monto mayor a cero.`;
    if ((linea.descripcion ?? "").trim().length > MAX_DESCRIPCION_FACTURA) {
      return `El texto de la factura no puede superar ${MAX_DESCRIPCION_FACTURA} caracteres.`;
    }
  }
  const diferenciaC = aCentavos(montoCuota) - sumaDivisionesCentavos(lineas);
  if (diferenciaC > 0) return `Faltan ${texto(diferenciaC)} para completar la cuota.`;
  if (diferenciaC < 0) return `Los conceptos suman ${texto(diferenciaC)} mas que la cuota.`;
  return null;
}
