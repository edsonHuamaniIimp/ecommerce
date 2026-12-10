import { describe, expect, it } from "vitest";
import {
  agregarCuota,
  cambiarMonto,
  cambiarPorcentaje,
  fechaMinima,
  fechaSugerida,
  filasDesdeCuotas,
  quitarCuota,
  repartirIgual,
  resumenFilas,
} from "../editar-cuotas-logica";
import { BLOQUEOS_CUOTA_EDICION, ESTADOS_CUOTA } from "@/lib/shared/constants";

const TOTAL = 100000;
const HOY = "2026-12-08";

function filas() {
  return filasDesdeCuotas(
    [
      { numero: 1, monto: 40000, fechaVencimiento: "2026-11-15", estado: ESTADOS_CUOTA.PAGADO, bloqueo: BLOQUEOS_CUOTA_EDICION.PAGADA },
      { numero: 2, monto: 30000, fechaVencimiento: "2027-01-15", estado: ESTADOS_CUOTA.PENDIENTE, bloqueo: null },
      { numero: 3, monto: 30000, fechaVencimiento: "2027-03-15", estado: ESTADOS_CUOTA.PENDIENTE, bloqueo: null },
    ],
    TOTAL,
  );
}

const montos = (f: ReturnType<typeof filas>) => f.map((x) => x.monto);

describe("editor de cuotas de Facturacion", () => {
  it("al abrir calcula el porcentaje de cada cuota", () => {
    expect(filas().map((f) => f.porcentaje)).toEqual(["40", "30", "30"]);
    expect(resumenFilas(filas(), TOTAL)).toMatchObject({ sumaMontos: 100000, sumaPorcentajes: 100, diferencia: 0, completas: true });
  });

  it("al cambiar el monto de una cuota, la ultima recibe el saldo y se recalcula el porcentaje", () => {
    const r = cambiarMonto(filas(), 1, "20000", TOTAL);
    expect(montos(r)).toEqual(["40000.00", "20000", "40000.00"]);
    expect(r.map((f) => f.porcentaje)).toEqual(["40", "20", "40"]);
  });

  it("al cambiar el porcentaje se calcula el monto y la ultima recibe el saldo", () => {
    const r = cambiarPorcentaje(filas(), 1, "25", TOTAL);
    expect(montos(r)).toEqual(["40000.00", "25000.00", "35000.00"]);
  });

  it("no toca las cuotas fijas", () => {
    expect(cambiarMonto(filas(), 0, "1", TOTAL)).toEqual(filas());
    expect(quitarCuota(filas(), 0, TOTAL)).toEqual(filas());
  });

  it("recorta a 2 decimales lo que se teclea", () => {
    expect(cambiarMonto(filas(), 1, "100.129", TOTAL)[1]?.monto).toBe("100.12");
  });

  it("agregar cuota: precarga lo que falta y sugiere la fecha un mes despues", () => {
    const conFaltante = cambiarMonto(filas(), 2, "10000", TOTAL);
    const r = agregarCuota(conFaltante, TOTAL, HOY);
    expect(r).toHaveLength(4);
    expect(r[3]).toMatchObject({ monto: "20000.00", porcentaje: "20", fecha: "2027-04-15", bloqueo: null, estado: null });
    expect(resumenFilas(r, TOTAL).diferencia).toBe(0);
  });

  it("agregar cuota sin saldo: parte en dos la ultima editable para que siga cuadrando", () => {
    const r = agregarCuota(filas(), TOTAL, HOY);
    expect(montos(r)).toEqual(["40000.00", "30000.00", "15000.00", "15000.00"]);
    expect(resumenFilas(r, TOTAL).diferencia).toBe(0);
  });

  it("quitar cuota: la ultima editable que queda recibe su monto", () => {
    const r = quitarCuota(filas(), 2, TOTAL);
    expect(montos(r)).toEqual(["40000.00", "60000.00"]);
  });

  it("repartir igual reparte lo no fijo entre las editables al centimo", () => {
    const r = repartirIgual(agregarCuota(filas(), TOTAL, HOY), TOTAL);
    expect(montos(r)).toEqual(["40000.00", "20000.00", "20000.00", "20000.00"]);
    const impar = repartirIgual(filasDesdeCuotas(
      [1, 2, 3].map((numero) => ({ numero, monto: 33333.33, fechaVencimiento: null, estado: ESTADOS_CUOTA.PENDIENTE, bloqueo: null })),
      100000,
    ), 100000);
    expect(montos(impar)).toEqual(["33333.33", "33333.33", "33333.34"]);
  });

  it("stands regulares: el porcentaje es entero y el monto sale de el", () => {
    const r = cambiarPorcentaje(filas(), 1, "25.7", TOTAL, true);
    expect(r[1]).toMatchObject({ porcentaje: "25", monto: "25000.00" });
    expect(montos(r)).toEqual(["40000.00", "25000.00", "35000.00"]);
  });

  it("stands regulares: agregar sin saldo parte el porcentaje en enteros", () => {
    const conTotalChico = filasDesdeCuotas(
      [
        { numero: 1, monto: 617.28, fechaVencimiento: "2027-01-15", estado: ESTADOS_CUOTA.PENDIENTE, bloqueo: null },
        { numero: 2, monto: 617.28, fechaVencimiento: "2027-02-15", estado: ESTADOS_CUOTA.PENDIENTE, bloqueo: null },
      ],
      1234.56,
    );
    const partida = agregarCuota(conTotalChico, 1234.56, HOY, true);
    expect(partida.map((f) => f.porcentaje)).toEqual(["50", "25", "25"]);
    expect(resumenFilas(partida, 1234.56).diferencia).toBe(0);
  });

  it("stands regulares: repartir igual en porcentajes enteros, la ultima recibe el saldo", () => {
    const tres = filasDesdeCuotas(
      [1, 2, 3].map((numero) => ({ numero, monto: 411.52, fechaVencimiento: null, estado: ESTADOS_CUOTA.PENDIENTE, bloqueo: null })),
      1234.56,
    );
    const r = repartirIgual(tres, 1234.56, true);
    expect(r.map((f) => f.porcentaje)).toEqual(["33", "33", "34"]);
    expect(montos(r)).toEqual(["407.40", "407.40", "419.76"]);
  });

  it("fechas: minima hoy o el dia siguiente a la anterior; sugerida desde hoy si la ultima ya vencio", () => {
    expect(fechaMinima(filas(), 1, HOY)).toBe(HOY);
    expect(fechaMinima(filas(), 2, HOY)).toBe("2027-01-16");
    expect(fechaSugerida([{ ...filas()[0]! }], HOY)).toBe("2027-01-08");
  });
});
