import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MODOS_CUOTAS } from "@/lib/shared/constants";
import { cuotasParaEnvio, filasAlCambiarModo, validarFilasCuotas, type CuotaFila } from "@/components/shared/cuotas-editor-filas";
import { cambiarNetoEnFilas, filasAlAbrir } from "@/components/shared/cuotas-editor-montos-logica";
import { planPorMontoValidado } from "@/application/contratos/cuotas-por-monto";
import { importesPorCuota } from "@/application/facturacion-iimp/extension-reserva-iimp";

const filasPorPorcentaje = (): CuotaFila[] => [
  { fecha: "2027-01-27", porcentaje: "50", monto: "113634.00" },
  { fecha: "2027-03-31", porcentaje: "50", monto: "113634.00" },
];

describe("cuotasParaEnvio", () => {
  it("por porcentaje no envia montoNeto (aunque la fila lo tenga)", () => {
    const filas = [{ ...filasPorPorcentaje()[0]!, neto: "96300.00" }];
    expect(cuotasParaEnvio(filas, MODOS_CUOTAS.PORCENTAJE)).toEqual([
      { porcentaje: 50, fechaVencimiento: "2027-01-27" },
    ]);
  });

  it("por monto exacto envia el monto sin IGV de cada cuota", () => {
    const filas: CuotaFila[] = [
      { fecha: "2027-01-27", porcentaje: "51.95", monto: "118059.00", neto: "100050.00" },
      { fecha: "2027-03-31", porcentaje: "48.05", monto: "109209.00", neto: "92550.00" },
    ];
    expect(cuotasParaEnvio(filas, MODOS_CUOTAS.MONTO)).toEqual([
      { porcentaje: 51.95, fechaVencimiento: "2027-01-27", montoNeto: 100050 },
      { porcentaje: 48.05, fechaVencimiento: "2027-03-31", montoNeto: 92550 },
    ]);
  });
});

describe("filasAlCambiarModo", () => {
  it("a porcentaje descarta los montos sin IGV y conserva fecha, porcentaje y monto", () => {
    const filas: CuotaFila[] = [{ fecha: "2027-01-27", porcentaje: "51.95", monto: "118059.00", neto: "100050.00" }];
    expect(filasAlCambiarModo(filas, MODOS_CUOTAS.PORCENTAJE)).toEqual([
      { fecha: "2027-01-27", porcentaje: "51.95", monto: "118059.00" },
    ]);
  });

  it("a monto exacto deja las filas tal cual (el editor deriva los netos)", () => {
    const filas = filasPorPorcentaje();
    expect(filasAlCambiarModo(filas, MODOS_CUOTAS.MONTO)).toBe(filas);
  });
});

describe("caso REPSOL: 192,600 sin IGV en 100,050 + 92,550", () => {
  const NETO = 192600;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-28T15:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("por porcentaje (2 decimales) no se llega al monto pedido", () => {
    const base51_95 = Number(importesPorCuota([227268 * 0.5195], NETO)[0]?.baseImponible);
    expect(base51_95).not.toBe(100050);
  });

  it("por monto exacto: el editor, el plan del servidor y los importes al SIE quedan al centavo", () => {
    const abiertas = filasAlAbrir(filasPorPorcentaje(), NETO);
    const filas = cambiarNetoEnFilas(abiertas, 0, "100050", NETO);
    expect(filas.map((f) => f.neto)).toEqual(["100050", "92550.00"]);
    expect(filas.map((f) => f.monto)).toEqual(["118059.00", "109209.00"]);
    expect(validarFilasCuotas(filas, NETO)).toBe(true);

    const plan = planPorMontoValidado(cuotasParaEnvio(filas, MODOS_CUOTAS.MONTO), NETO, "USD");
    expect(plan.map((c) => [c.montoNeto, c.monto])).toEqual([[100050, 118059], [92550, 109209]]);

    expect(importesPorCuota(plan.map((c) => c.monto), NETO)).toEqual([
      { baseImponible: "100050.00", igv: "18009.00", monto: "118059.00" },
      { baseImponible: "92550.00", igv: "16659.00", monto: "109209.00" },
    ]);
  });

  it("por monto exacto no valida si los montos no suman el neto", () => {
    const filas = filasAlAbrir(filasPorPorcentaje(), NETO).map((f, i) => (i === 1 ? { ...f, neto: "92549.99" } : f));
    expect(validarFilasCuotas(filas, NETO)).toBe(false);
  });
});
