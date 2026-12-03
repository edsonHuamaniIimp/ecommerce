import { describe, expect, it } from "vitest";
import { MAX_CUOTAS_PERSONALIZADAS } from "@/lib/shared/constants";
import { calcularCuotasPorMonto, planCuotasConFechas, porcentajeParaSie, porcentajesValidos, validarPlanFacturacion } from "@/lib/shared/utils/cuotas";
import { calcularImportes } from "@/lib/shared/utils/importes";
import { importesPorCuota } from "../extension-reserva-iimp";

/**
 * Auditoria de montos de las cuotas fijadas por monto exacto (stands y auspicios).
 * Los casos salen de un PRNG determinista: son siempre los mismos y el resultado no depende del azar.
 */
function prng(semilla: number): () => number {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Caso {
  /** Montos sin IGV de cada cuota, en centavos. */
  netosC: number[];
  /** Neto del contrato (sin IGV), en centavos. */
  baseC: number;
}

interface Rango {
  minC: number;
  maxC: number;
  /** Granularidad de los montos en centavos: 1 = centavos arbitrarios, 100 = unidades enteras. */
  pasoC: number;
}

/** Reparte un neto aleatorio dentro del rango en 1..MAX_CUOTAS_PERSONALIZADAS partes positivas, multiplos de `pasoC`. */
function casoAleatorio(azar: () => number, { minC, maxC, pasoC }: Rango): Caso {
  const unidades = Math.max(MAX_CUOTAS_PERSONALIZADAS, Math.floor((minC + azar() * (maxC - minC)) / pasoC));
  const n = 1 + Math.floor(azar() * MAX_CUOTAS_PERSONALIZADAS);
  const cortes = new Set<number>();
  while (cortes.size < n - 1) cortes.add(1 + Math.floor(azar() * (unidades - 1)));
  const orden = [...cortes].sort((x, y) => x - y);
  const netosC = [...orden, unidades].map((c, i) => (c - (orden[i - 1] ?? 0)) * pasoC);
  return { netosC, baseC: unidades * pasoC };
}

const generar = (semilla: number, rango: Rango, cantidad: number): Caso[] => {
  const azar = prng(semilla);
  return Array.from({ length: cantidad }, () => casoAleatorio(azar, rango));
};

const aCuotas = ({ netosC, baseC }: Caso) => {
  const base = baseC / 100;
  const total = calcularImportes(base).total;
  return { base, total, resultado: calcularCuotasPorMonto(netosC.map((c) => c / 100), base, total) };
};

/** Netos del contrato en centavos: tope de la gama probada (5,000,000) y el limite verificado con 6 decimales al SIE (1,000,000). */
const SIN_LIMITE_C = 500_000_000;
const HASTA_1M_C = 100_000_000;

describe("auditoria de montos: cuotas por monto exacto", () => {
  const casosCentavos = generar(20261203, { minC: 100_000, maxC: SIN_LIMITE_C, pasoC: 1 }, 20_000);
  const casosEnteros = generar(20261204, { minC: 100_000, maxC: SIN_LIMITE_C, pasoC: 100 }, 20_000);

  it("el cliente y el servidor calculan los mismos montos, suman el total al centavo y pasan todas las validaciones", () => {
    for (const caso of [...casosCentavos, ...casosEnteros]) {
      const { total, resultado: r } = aCuotas(caso);
      expect(r.cuadra).toBe(true);

      const plan = planCuotasConFechas(total, r.porcentajes, caso.netosC.map(() => null));
      expect(plan.map((c) => c.monto)).toEqual(r.montos);
      expect(plan.reduce((s, c) => s + Math.round(c.monto * 100), 0)).toBe(Math.round(total * 100));
      expect(porcentajesValidos(r.porcentajes, MAX_CUOTAS_PERSONALIZADAS)).toBe(true);
      expect(Math.abs(r.porcentajes.reduce((s, p) => s + p, 0) - 100)).toBeLessThan(1e-7);
      expect(() => validarPlanFacturacion({ cuotas: plan.map((c) => ({ numero: c.numero, porcentaje: c.porcentaje, monto: c.monto })) })).not.toThrow();
    }
  });

  it("montos en unidades enteras: la base facturada de cada cuota es exactamente el neto pactado", () => {
    for (const caso of casosEnteros) {
      const { base, resultado: r } = aCuotas(caso);
      importesPorCuota(r.montos, base).forEach((importe, i) => {
        expect(Math.round(Number(importe.baseImponible) * 100)).toBe(caso.netosC[i]);
      });
    }
  });

  it("montos con centavos: la base facturada de cada cuota se desvia como maximo 2 centavos del neto pactado", () => {
    let maxima = 0;
    for (const caso of casosCentavos) {
      const { base, resultado: r } = aCuotas(caso);
      importesPorCuota(r.montos, base).forEach((importe, i) => {
        maxima = Math.max(maxima, Math.abs(Math.round(Number(importe.baseImponible) * 100) - (caso.netosC[i] as number)));
      });
    }
    expect(maxima).toBeLessThanOrEqual(2);
  });

  /** Mayor desviacion (centavos) entre la base de cada cuota y base × porcentaje, la comparacion que hace el SIE (tolera 5). */
  const maxDesvioSie = (casos: Caso[], porcentajesDe: (p: number[]) => number[]): number => {
    let maxima = 0;
    for (const caso of casos) {
      const { base, resultado: r } = aCuotas(caso);
      const porcentajes = porcentajesDe(r.porcentajes);
      importesPorCuota(r.montos, base).forEach((importe, i) => {
        const baseCuotaC = Math.round(Number(importe.baseImponible) * 100);
        maxima = Math.max(maxima, Math.abs(baseCuotaC - (caso.baseC * (porcentajes[i] as number)) / 100));
      });
    }
    return maxima;
  };

  /** Porcentajes tal como viajan al SIE: 6 decimales y la ultima cuadra el 100 %. */
  const porcentajesSie = (porcentajes: number[]): number[] => {
    const sie = porcentajes.map(porcentajeParaSie);
    sie[sie.length - 1] = porcentajeParaSie(100 - sie.slice(0, -1).reduce((s, p) => s + p, 0));
    return sie;
  };

  it("SIE con 6 decimales: hasta 1,000,000 de neto la base de cada cuota queda dentro de la tolerancia del SIE (0.05)", () => {
    const hasta1M = [...casosCentavos, ...casosEnteros].filter((c) => c.baseC <= HASTA_1M_C);
    expect(hasta1M.length).toBeGreaterThan(5_000);
    expect(maxDesvioSie(hasta1M, porcentajesSie)).toBeLessThanOrEqual(5);
  });

  it("SIE con los 8 decimales guardados: toda la gama (hasta 5,000,000 de neto) queda dentro de la tolerancia", () => {
    expect(maxDesvioSie([...casosCentavos, ...casosEnteros], (p) => p)).toBeLessThanOrEqual(5);
  });
});
