import { describe, expect, it } from "vitest";
import { MODOS_CUOTAS } from "@/lib/shared/constants";
import { calcularImportes } from "../importes";
import {
  calcularCuotasPorMonto,
  planCuotasConFechas,
  planCuotasPorMonto,
  planCuotasPorMontoConIgv,
  porcentajesEnterosParaSie,
  porcentajeVisible,
  porcentajesValidos,
  tieneDecimalesMaximos,
  validarPlanFacturacion,
} from "../cuotas";

/* Caso real: neto 146,120.00 + IGV 18 % = 172,421.60, en tres cuotas pactadas por monto sin IGV. */
const BASE = 146120;
const TOTAL = 172421.6;
const NETOS = [48500, 48810, 48810];
const aC = (v: number) => Math.round(v * 100);

describe("calcularCuotasPorMonto (el monto manda, porcentaje con 2 decimales informativo)", () => {
  it("reproduce al centavo los montos con IGV de los netos pactados", () => {
    const r = calcularCuotasPorMonto(NETOS, BASE);
    expect(r.cuadra).toBe(true);
    expect(r.montos).toEqual([57230, 57595.8, 57595.8]);
    expect(r.sumaNetos).toBe(146120);
  });

  it("porcentajes informativos con 2 decimales que suman 100 (la ultima recibe lo que falta)", () => {
    const r = calcularCuotasPorMonto(NETOS, BASE);
    expect(r.porcentajes).toEqual([33.19, 33.4, 33.41]);
    expect(r.porcentajes.every((p) => tieneDecimalesMaximos(p, 2))).toBe(true);
    expect(porcentajesValidos(r.porcentajes, 9)).toBe(true);
  });

  it("el plan por monto pasa la validacion de facturacion con modoCuotas = monto; por porcentaje no (por eso el modo)", () => {
    const plan = planCuotasPorMonto(NETOS, BASE, [null, null, null]);
    expect(plan).not.toBeNull();
    const cuotas = (plan ?? []).map((c) => ({ numero: c.numero, porcentaje: c.porcentaje, monto: c.monto }));
    expect(validarPlanFacturacion({ cuotas, modoCuotas: MODOS_CUOTAS.MONTO })).toBeCloseTo(TOTAL, 2);
    expect(() => validarPlanFacturacion({ cuotas })).toThrow(/no coincide con su porcentaje/);
  });

  it("con 2 decimales de porcentaje NO se lograria el monto pactado (motivo del modo por monto)", () => {
    const montos = planCuotasConFechas(TOTAL, [33.19, 33.4, 33.41], [null, null, null]).map((c) => c.monto);
    expect(montos[0]).not.toBe(57230);
  });

  it("planCuotasPorMonto guarda el monto sin IGV de cada cuota y sus fechas", () => {
    const plan = planCuotasPorMonto(NETOS, BASE, ["2027-01-03", "2027-01-12", "2027-01-22"]);
    expect(plan?.map((c) => [c.numero, c.montoNeto, c.monto, c.fechaVencimiento])).toEqual([
      [1, 48500, 57230, "2027-01-03"],
      [2, 48810, 57595.8, "2027-01-12"],
      [3, 48810, 57595.8, "2027-01-22"],
    ]);
    expect(planCuotasPorMonto([48500, 48810], BASE, [null, null])).toBeNull();
  });

  it("no cuadra si falta o sobra monto, o si una cuota esta vacia", () => {
    expect(calcularCuotasPorMonto([48500, 48810], BASE).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([48500, 48810, 48811], BASE).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([48500, NaN, 97620], BASE).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([], BASE).cuadra).toBe(false);
    expect(calcularCuotasPorMonto(NETOS, 0).cuadra).toBe(false);
  });

  it("un monto con mas de 2 decimales no cuadra: nunca se redondea en silencio", () => {
    expect(calcularCuotasPorMonto([48500.004, 97619.996], BASE).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([48500.005, 97619.995], BASE).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([48500.01, 97619.99], BASE).cuadra).toBe(true);
    expect(tieneDecimalesMaximos(48810, 2)).toBe(true);
    expect(tieneDecimalesMaximos(0.1 + 0.2, 2)).toBe(true);
    expect(tieneDecimalesMaximos(Number.NaN, 2)).toBe(false);
  });

  it("una sola cuota lleva el 100 % y todo el total", () => {
    const r = calcularCuotasPorMonto([BASE], BASE);
    expect(r.cuadra).toBe(true);
    expect(r.porcentajes).toEqual([100]);
    expect(r.montos).toEqual([TOTAL]);
  });

  it("montos tecleados sin cuadrar muestran su monto con IGV sin forzar la suma", () => {
    const r = calcularCuotasPorMonto([48500, 1000], BASE);
    expect(r.cuadra).toBe(false);
    expect(r.montos[0]).toBe(57230);
    expect(r.sumaNetos).toBe(49500);
  });

  it("una cuota de centavos (< 0.01 %) lleva 0.01 % y la mayor absorbe; la suma sigue siendo 100", () => {
    const r = calcularCuotasPorMonto([146119.99, 0.01], BASE);
    expect(r.cuadra).toBe(true);
    expect(r.porcentajes[1]).toBe(0.01);
    expect(r.porcentajes.reduce((s, p) => s + p, 0)).toBeCloseTo(100, 8);
  });

  it("200 casos aleatorios: base de cada cuota = lo tecleado, montos suman el total y el IGV solo se ajusta en la ultima", () => {
    for (let intento = 0; intento < 200; intento += 1) {
      const baseC = 100000 + Math.floor(Math.random() * 90000000);
      const n = 2 + Math.floor(Math.random() * 7);
      const cortes = Array.from({ length: n - 1 }, () => 1 + Math.floor(Math.random() * (baseC - 1))).sort((a, b) => a - b);
      const partesC = [...cortes, baseC].map((c, i) => c - (cortes[i - 1] ?? 0)).filter((p) => p > 0);
      if (partesC.length < 2) continue;
      const netos = partesC.map((p) => p / 100);
      const base = baseC / 100;
      const r = calcularCuotasPorMonto(netos, base);
      expect(r.cuadra).toBe(true);
      expect(r.montos.reduce((s, m) => s + aC(m), 0)).toBe(aC(calcularImportes(base).total));
      r.montos.slice(0, -1).forEach((m, i) => expect(m).toBe(calcularImportes(netos[i]!).total));
      /* La ultima cuota solo absorbe el redondeo del IGV (centavos). */
      const ultima = netos.length - 1;
      expect(Math.abs(aC(r.montos[ultima]!) - aC(calcularImportes(netos[ultima]!).total))).toBeLessThanOrEqual(n);
      expect(porcentajesValidos(r.porcentajes, 9)).toBe(true);
      expect(r.porcentajes.every((p) => tieneDecimalesMaximos(p, 2) && p >= 0.01)).toBe(true);
    }
  });
});

describe("porcentajeVisible / porcentajesEnterosParaSie", () => {
  it("muestra hasta 2 decimales y deja enteros intactos", () => {
    expect(porcentajeVisible(40)).toBe("40");
    expect(porcentajeVisible(33.19123457)).toBe("33.19");
    expect(porcentajeVisible(33.4)).toBe("33.4");
  });

  it("al SIE viajan enteros > 0 que suman 100 (rechaza decimales); los enteros quedan igual", () => {
    expect(porcentajesEnterosParaSie([40, 30, 30])).toEqual([40, 30, 30]);
    expect(porcentajesEnterosParaSie([33.19, 33.4, 33.41])).toEqual([33, 33, 34]);
    expect(porcentajesEnterosParaSie([33.19189707, 33.40405146, 33.40405147])).toEqual([33, 33, 34]);
    expect(porcentajesEnterosParaSie([100])).toEqual([100]);
  });

  it("cuotas chicas: minimo 1 y, si a la ultima no le alcanza, se descuenta de la mayor", () => {
    expect(porcentajesEnterosParaSie([0.07, 49.97, 49.96])).toEqual([1, 50, 49]);
    expect(porcentajesEnterosParaSie([49.8, 49.8, 0.4])).toEqual([49, 50, 1]);
    expect(porcentajesEnterosParaSie([0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01, 99.92])).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 92]);
  });

  it("cualquier plan de 1 a 9 cuotas: siempre enteros >= 1 que suman 100", () => {
    for (let intento = 0; intento < 500; intento += 1) {
      const n = 1 + Math.floor(Math.random() * 9);
      const pesos = Array.from({ length: n }, () => Math.random() + 0.0001);
      const suma = pesos.reduce((s, p) => s + p, 0);
      const r = porcentajesEnterosParaSie(pesos.map((p) => (p * 100) / suma));
      expect(r.every((p) => Number.isInteger(p) && p >= 1)).toBe(true);
      expect(r.reduce((s, p) => s + p, 0)).toBe(100);
    }
  });
});

describe("planCuotasPorMontoConIgv (pabellones: manda el monto con IGV)", () => {
  /* Neto 32,359.20 + IGV = 38,183.86; la primera cuota es el importe de la orden de compra. */
  const NETO = 32359.2;
  const FECHAS = ["2026-12-24", "2027-07-15"];

  it("la primera queda en 22,745.69 y la segunda con el resto del total", () => {
    const plan = planCuotasPorMontoConIgv([22745.69, 15438.17], NETO, FECHAS);
    expect(plan).toEqual([
      { numero: 1, porcentaje: 59.57, monto: 22745.69, montoNeto: 19276.01, fechaVencimiento: "2026-12-24" },
      { numero: 2, porcentaje: 40.43, monto: 15438.17, montoNeto: 13083.19, fechaVencimiento: "2027-07-15" },
    ]);
    expect(validarPlanFacturacion({ cuotas: plan ?? [], modoCuotas: MODOS_CUOTAS.MONTO })).toBe(38183.86);
  });

  it("respeta al centavo cualquier monto (tambien los que ningun neto reproduce) y los netos suman la base", () => {
    const total = aC(calcularImportes(NETO).total);
    for (let c = 2_274_500; c < 2_274_700; c++) {
      const plan = planCuotasPorMontoConIgv([c / 100, (total - c) / 100], NETO, FECHAS);
      expect(plan?.map((q) => aC(q.monto))).toEqual([c, total - c]);
      expect(plan?.reduce((s, q) => s + aC(q.montoNeto ?? 0), 0)).toBe(aC(NETO));
    }
  });

  it("rechaza montos que no suman el total, con mas de 2 decimales, en cero o sin cuotas", () => {
    expect(planCuotasPorMontoConIgv([22745.69, 15438.16], NETO, FECHAS)).toBeNull();
    expect(planCuotasPorMontoConIgv([22745.685, 15438.175], NETO, FECHAS)).toBeNull();
    expect(planCuotasPorMontoConIgv([38183.86, 0], NETO, FECHAS)).toBeNull();
    expect(planCuotasPorMontoConIgv([], NETO, [])).toBeNull();
  });
});
