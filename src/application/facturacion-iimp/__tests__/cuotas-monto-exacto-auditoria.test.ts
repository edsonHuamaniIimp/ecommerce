import { describe, expect, it } from "vitest";
import { MAX_CUOTAS_PERSONALIZADAS, MODOS_CUOTAS } from "@/lib/shared/constants";
import { calcularCuotasPorMonto, planCuotasPorMonto, porcentajesEnterosParaSie, porcentajesValidos, tieneDecimalesMaximos, validarPlanFacturacion } from "@/lib/shared/utils/cuotas";
import { calcularImportes } from "@/lib/shared/utils/importes";
import { importesPorCuota } from "../extension-reserva-iimp";

/**
 * Auditoria de montos de las cuotas fijadas por monto (stands y auspicios, `MODOS_CUOTAS.MONTO`): el monto sin IGV manda,
 * el porcentaje (2 decimales) es informativo y al SIE viaja entero. Los casos salen de un PRNG determinista.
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
  const netos = netosC.map((c) => c / 100);
  return { base, netos, total: calcularImportes(base).total, resultado: calcularCuotasPorMonto(netos, base) };
};

/** Neto del contrato de hasta 5,000,000 (centavos). */
const TOPE_C = 500_000_000;

describe("auditoria de montos: cuotas por monto (2 decimales)", () => {
  const casosCentavos = generar(20261203, { minC: 100_000, maxC: TOPE_C, pasoC: 1 }, 20_000);
  const casosEnteros = generar(20261204, { minC: 100_000, maxC: TOPE_C, pasoC: 100 }, 20_000);
  const todos = [...casosCentavos, ...casosEnteros];

  it("el cliente y el servidor calculan los mismos montos, suman el total al centavo y pasan la validacion de facturacion", () => {
    for (const caso of todos) {
      const { base, netos, total, resultado: r } = aCuotas(caso);
      expect(r.cuadra).toBe(true);
      const plan = planCuotasPorMonto(netos, base, netos.map(() => null));
      expect(plan?.map((c) => c.monto)).toEqual(r.montos);
      expect(plan?.map((c) => c.montoNeto)).toEqual(netos);
      expect(r.montos.reduce((s, m) => s + Math.round(m * 100), 0)).toBe(Math.round(total * 100));
      expect(porcentajesValidos(r.porcentajes, MAX_CUOTAS_PERSONALIZADAS)).toBe(true);
      expect(r.porcentajes.every((p) => tieneDecimalesMaximos(p, 2) && p >= 0.01)).toBe(true);
      const cuotas = (plan ?? []).map((c) => ({ numero: c.numero, porcentaje: c.porcentaje, monto: c.monto }));
      expect(() => validarPlanFacturacion({ cuotas, modoCuotas: MODOS_CUOTAS.MONTO })).not.toThrow();
    }
  });

  it("la base facturada de cada cuota es EXACTAMENTE el monto sin IGV pactado (con centavos o en unidades)", () => {
    for (const caso of todos) {
      const { base, resultado: r } = aCuotas(caso);
      importesPorCuota(r.montos, base).forEach((importe, i) => {
        expect(Math.round(Number(importe.baseImponible) * 100)).toBe(caso.netosC[i]);
        expect(Math.round(Number(importe.monto) * 100)).toBe(Math.round((r.montos[i] as number) * 100));
      });
    }
  });

  it("al SIE viajan porcentajes enteros >= 1 que suman 100 (el SIE rechaza decimales)", () => {
    for (const caso of todos) {
      const sie = porcentajesEnterosParaSie(aCuotas(caso).resultado.porcentajes);
      expect(sie.every((p) => Number.isInteger(p) && p >= 1)).toBe(true);
      expect(sie.reduce((s, p) => s + p, 0)).toBe(100);
    }
  });
});
