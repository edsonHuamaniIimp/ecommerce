import { describe, expect, it } from "vitest";
import { calcularCuotasPorMonto, planCuotasConFechas, porcentajeParaSie, porcentajeVisible, porcentajesValidos, tieneDecimalesMaximos, validarPlanFacturacion } from "../cuotas";

/* Caso real: neto 146,120.00 + IGV 18 % = 172,421.60, en tres cuotas pactadas por monto sin IGV. */
const BASE = 146120;
const TOTAL = 172421.6;
const NETOS = [48500, 48810, 48810];

describe("calcularCuotasPorMonto", () => {
  it("reproduce al centavo los montos con IGV de los netos pactados", () => {
    const r = calcularCuotasPorMonto(NETOS, BASE, TOTAL);
    expect(r.cuadra).toBe(true);
    expect(r.montos).toEqual([57230, 57595.8, 57595.8]);
    expect(r.sumaNetos).toBe(146120);
  });

  it("los porcentajes derivados suman 100 y el servidor (planCuotasConFechas) obtiene los mismos montos", () => {
    const r = calcularCuotasPorMonto(NETOS, BASE, TOTAL);
    expect(porcentajesValidos(r.porcentajes, 9)).toBe(true);
    expect(r.porcentajes.reduce((s, p) => s + p, 0)).toBeCloseTo(100, 7);
    const plan = planCuotasConFechas(TOTAL, r.porcentajes, ["2027-01-03", "2027-01-12", "2027-01-22"]);
    expect(plan.map((c) => c.monto)).toEqual(r.montos);
  });

  it("el plan resultante pasa la validacion de facturacion (monto coincide con su porcentaje)", () => {
    const r = calcularCuotasPorMonto(NETOS, BASE, TOTAL);
    const cuotas = planCuotasConFechas(TOTAL, r.porcentajes, [null, null, null]).map((c) => ({ numero: c.numero, porcentaje: c.porcentaje, monto: c.monto }));
    expect(validarPlanFacturacion({ cuotas })).toBeCloseTo(TOTAL, 2);
  });

  it("con 2 decimales de porcentaje NO se lograria el monto pactado (motivo del modo exacto)", () => {
    const dosDecimales = [33.19, 33.4, 33.41];
    const montos = planCuotasConFechas(TOTAL, dosDecimales, [null, null, null]).map((c) => c.monto);
    expect(montos[0]).not.toBe(57230);
  });

  it("no cuadra si falta o sobra monto, o si una cuota esta vacia", () => {
    expect(calcularCuotasPorMonto([48500, 48810], BASE, TOTAL).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([48500, 48810, 48811], BASE, TOTAL).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([48500, NaN, 97620], BASE, TOTAL).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([], BASE, TOTAL).cuadra).toBe(false);
  });

  it("un monto con mas de 2 decimales no cuadra: nunca se redondea en silencio", () => {
    expect(calcularCuotasPorMonto([48500.004, 97619.996], BASE, TOTAL).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([48500.005, 97619.995], BASE, TOTAL).cuadra).toBe(false);
    expect(calcularCuotasPorMonto([48500.01, 97619.99], BASE, TOTAL).cuadra).toBe(true);
    expect(tieneDecimalesMaximos(48810, 2)).toBe(true);
    expect(tieneDecimalesMaximos(0.1 + 0.2, 2)).toBe(true);
    expect(tieneDecimalesMaximos(33.19106516, 8)).toBe(true);
    expect(tieneDecimalesMaximos(33.191065161, 8)).toBe(false);
    expect(tieneDecimalesMaximos(Number.NaN, 2)).toBe(false);
  });

  it("una sola cuota lleva el 100 % y todo el total", () => {
    const r = calcularCuotasPorMonto([BASE], BASE, TOTAL);
    expect(r.cuadra).toBe(true);
    expect(r.porcentajes).toEqual([100]);
    expect(r.montos).toEqual([TOTAL]);
  });

  it("montos tecleados sin cuadrar muestran su porcentaje y su monto con IGV sin forzar la suma", () => {
    const r = calcularCuotasPorMonto([48500, 1000], BASE, TOTAL);
    expect(r.cuadra).toBe(false);
    expect(r.montos[0]).toBe(57230);
    expect(r.sumaNetos).toBe(49500);
  });

  it("varios casos aleatorios: la suma de montos con IGV siempre es el total y cada cuota coincide con el servidor", () => {
    for (let intento = 0; intento < 200; intento += 1) {
      const baseC = 100000 + Math.floor(Math.random() * 90000000);
      const n = 2 + Math.floor(Math.random() * 7);
      const cortes = Array.from({ length: n - 1 }, () => 1 + Math.floor(Math.random() * (baseC - 1))).sort((a, b) => a - b);
      const partesC = [...cortes, baseC].map((c, i) => c - (cortes[i - 1] ?? 0)).filter((p) => p > 0);
      if (partesC.length < 2) continue;
      const netos = partesC.map((p) => p / 100);
      const base = baseC / 100;
      const total = Math.round(base * 1.18 * 100) / 100;
      const r = calcularCuotasPorMonto(netos, base, total);
      expect(r.cuadra).toBe(true);
      const plan = planCuotasConFechas(total, r.porcentajes, netos.map(() => null));
      expect(plan.map((c) => c.monto)).toEqual(r.montos);
      expect(Math.round(plan.reduce((s, c) => s + c.monto, 0) * 100)).toBe(Math.round(total * 100));
      expect(porcentajesValidos(r.porcentajes, 9)).toBe(true);
    }
  });
});

describe("porcentajeVisible / porcentajeParaSie", () => {
  it("muestra hasta 2 decimales y deja enteros intactos", () => {
    expect(porcentajeVisible(40)).toBe("40");
    expect(porcentajeVisible(33.19123457)).toBe("33.19");
    expect(porcentajeVisible(33.4)).toBe("33.4");
  });

  it("al SIE viaja el entero tal cual y los no enteros con 6 decimales", () => {
    expect(porcentajeParaSie(50)).toBe(50);
    expect(porcentajeParaSie(33.19123457)).toBe(33.191235);
  });
});
