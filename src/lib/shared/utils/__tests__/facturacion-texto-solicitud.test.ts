import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { textoSolicitudFactura } from "../facturacion";

describe("textoSolicitudFactura", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-10T15:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("cuenta los dias que faltan para habilitar la solicitud de una cuota posterior", () => {
    expect(textoSolicitudFactura("2027-03-15", 2)).toMatch(/^Solicitud disponible en \d+ días/);
  });

  it("sin fechas visibles (acuerdo PERUMIN 38) no dice cuantos dias faltan", () => {
    expect(textoSolicitudFactura("2027-03-15", 2, { ocultarFechas: true })).toBe("Solicitud aún no disponible para esta cuota");
  });

  it("la primera cuota y las ya habilitadas se pueden solicitar", () => {
    expect(textoSolicitudFactura("2027-06-15", 1, { ocultarFechas: true })).toBe("Solicitar factura");
    expect(textoSolicitudFactura("2027-01-20", 2, { ocultarFechas: true })).toBe("Solicitar factura");
  });
});
