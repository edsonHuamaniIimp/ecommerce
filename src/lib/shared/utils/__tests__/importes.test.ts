import { describe, expect, it } from "vitest";
import { aplicarDescuentoMonto, aplicarDescuentoNeto, calcularImportes, desglosarTotalConIgv, descuentoMontoValido, descuentoPorcentajeValido, redondear2, sumarMontos } from "../importes";

describe("calcularImportes", () => {
  it("agrega IGV 18% al total (precios netos)", () => {
    const r = calcularImportes(2000);
    expect(r).toEqual({ valorVenta: 2000, igv: 360, total: 2360 });
  });

  it("aplica el IGV sin importar el comprobante (misma funcion)", () => {
    expect(calcularImportes(1000).total).toBe(1180);
  });

  it("redondea a centavos", () => {
    const r = calcularImportes(1694.915);
    expect(r.valorVenta).toBe(1694.92);
    expect(r.igv).toBe(redondear2(1694.92 * 0.18));
    expect(r.total).toBe(redondear2(r.valorVenta + r.igv));
  });

  it("mantiene consistencia en montos minimos (IGV redondea a 0.00)", () => {
    const r = calcularImportes(0.01);
    expect(r).toEqual({ valorVenta: 0.01, igv: 0, total: 0.01 });
  });
});

describe("sumarMontos", () => {
  it("suma el plan 40/30/30 con IGV (contrato MAESTRANZA / 2 stands)", () => {
    expect(sumarMontos([{ monto: 13735.2 }, { monto: 10301.4 }, { monto: 10301.4 }])).toBe(34338);
  });

  it("redondea a centavos", () => {
    expect(sumarMontos([{ monto: 0.1 }, { monto: 0.2 }])).toBe(0.3);
  });

  it("devuelve 0 con lista vacia", () => {
    expect(sumarMontos([])).toBe(0);
  });

  it("rechaza montos no finitos o negativos", () => {
    expect(() => sumarMontos([{ monto: Number.NaN }])).toThrow();
    expect(() => sumarMontos([{ monto: -0.01 }])).toThrow();
  });
});

describe("redondear2 (precision monetaria)", () => {
  it.each([
    [1.005, 1.01],
    [2.675, 2.68],
    [1694.915, 1694.92],
    [0.1 + 0.2, 0.3],
    [0.004, 0],
    [0.005, 0.01],
    [999999.994, 999999.99],
    [999999.995, 1000000],
  ])("redondea %s a %s", (entrada, esperado) => {
    expect(redondear2(entrada)).toBe(esperado);
  });

  it("rechaza montos no finitos", () => {
    expect(() => redondear2(Number.NaN)).toThrow(TypeError);
    expect(() => redondear2(Number.POSITIVE_INFINITY)).toThrow(TypeError);
  });
});

describe("calcularImportes (centavos exactos)", () => {
  it.each([
    [0, { valorVenta: 0, igv: 0, total: 0 }],
    [0.01, { valorVenta: 0.01, igv: 0, total: 0.01 }],
    [1.005, { valorVenta: 1.01, igv: 0.18, total: 1.19 }],
    [1694.915, { valorVenta: 1694.92, igv: 305.09, total: 2000.01 }],
  ])("calcula %s sin perder centavos", (neto, esperado) => {
    expect(calcularImportes(neto)).toEqual(esperado);
  });

  it("rechaza netos negativos o no finitos", () => {
    expect(() => calcularImportes(-1)).toThrow(TypeError);
    expect(() => calcularImportes(Number.NaN)).toThrow(TypeError);
    expect(() => calcularImportes(Number.POSITIVE_INFINITY)).toThrow(TypeError);
  });
});

describe("sumarMontos (suma exacta en centavos)", () => {
  it.each([
    [[0.1, 0.2], 0.3],
    [[1.005, 2.675], 3.69],
    [[13735.2, 10301.4, 10301.4], 34338],
    [[0.01, 0.01, 0.01], 0.03],
  ])("suma %j", (montos, esperado) => {
    expect(sumarMontos(montos.map((monto) => ({ monto })))).toBe(esperado);
  });
});

describe("descuento porcentual", () => {
  it("aplica el descuento sobre el neto y redondea a centavos", () => {
    expect(aplicarDescuentoNeto(16680, 3)).toBe(16179.6);
    expect(calcularImportes(aplicarDescuentoNeto(42600, 3)).total).toBe(48759.96);
  });

  it("valida rango y maximo dos decimales", () => {
    expect(descuentoPorcentajeValido(3)).toBe(true);
    expect(descuentoPorcentajeValido(3.01)).toBe(true);
    expect(descuentoPorcentajeValido(3.001)).toBe(false);
    expect(descuentoPorcentajeValido(-1)).toBe(false);
    expect(descuentoPorcentajeValido(101)).toBe(false);
  });
});

describe("descuento fijo", () => {
  it("descuenta el monto exacto sobre el neto", () => {
    expect(aplicarDescuentoMonto(16680, 500.4)).toBe(16179.6);
    expect(calcularImportes(aplicarDescuentoMonto(16680, 500.4)).total).toBe(19091.93);
  });

  it("valida monto no negativo, no mayor al neto y maximo dos decimales", () => {
    expect(descuentoMontoValido(1000, 500.4)).toBe(true);
    expect(descuentoMontoValido(1000, 0)).toBe(true);
    expect(descuentoMontoValido(1000, 1000.01)).toBe(false);
    expect(descuentoMontoValido(1000, -1)).toBe(false);
    expect(descuentoMontoValido(1000, 10.001)).toBe(false);
  });
});

describe("desglosarTotalConIgv (monto con IGV incluido)", () => {
  it("separa valor de venta e IGV de una cuota (caso OC LAYHER)", () => {
    expect(desglosarTotalConIgv(13735.2)).toEqual({ valorVenta: 11640, igv: 2095.2, total: 13735.2 });
  });

  it("valor de venta + IGV suman exactamente el total aunque haya redondeo", () => {
    const r = desglosarTotalConIgv(100);
    expect(r.valorVenta).toBe(84.75);
    expect(r.igv).toBe(15.25);
    expect(redondear2(r.valorVenta + r.igv)).toBe(100);
  });

  it("es el inverso de calcularImportes", () => {
    const { total } = calcularImportes(14550);
    expect(desglosarTotalConIgv(total).valorVenta).toBe(14550);
  });

  it("rechaza montos negativos o no finitos", () => {
    expect(() => desglosarTotalConIgv(-1)).toThrow(TypeError);
    expect(() => desglosarTotalConIgv(Number.NaN)).toThrow(TypeError);
  });
});
