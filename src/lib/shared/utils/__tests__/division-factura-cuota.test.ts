import { describe, expect, it } from "vitest";
import { CONCEPTOS_FACTURA_CUOTA } from "@/lib/shared/constants";
import { repartirCuotaPorConcepto, validarFacturaCuota } from "../division-factura-cuota";

const AUS = CONCEPTOS_FACTURA_CUOTA.AUSPICIO;
const EXH = CONCEPTOS_FACTURA_CUOTA.EXHIBICION;

describe("repartirCuotaPorConcepto", () => {
  it("cada cuota lleva a cada concepto el % que tiene en el contrato (80 + 80, 50 % y 50 %)", () => {
    const pesos = [{ concepto: EXH, peso: 8000 }, { concepto: AUS, peso: 8000 }];
    expect(repartirCuotaPorConcepto(80, pesos)).toEqual([
      { concepto: EXH, monto: 40, porcentaje: 50 },
      { concepto: AUS, monto: 40, porcentaje: 50 },
    ]);
  });

  it("conceptos desiguales: reparte en proporcion y la ultima linea absorbe los centavos", () => {
    const r = repartirCuotaPorConcepto(100, [{ concepto: EXH, peso: 1 }, { concepto: AUS, peso: 2 }]);
    expect(r.map((l) => l.monto)).toEqual([33.33, 66.67]);
    expect(r.reduce((t, l) => t + l.monto, 0)).toBeCloseTo(100, 2);
    expect(r.map((l) => l.porcentaje)).toEqual([33.33, 66.67]);
  });

  it("un solo concepto lleva toda la cuota; los conceptos sin peso no generan linea; sin pesos no hay reparto", () => {
    expect(repartirCuotaPorConcepto(59000, [{ concepto: AUS, peso: 100 }, { concepto: EXH, peso: 0 }])).toEqual([{ concepto: AUS, monto: 59000, porcentaje: 100 }]);
    expect(repartirCuotaPorConcepto(100, [])).toEqual([]);
    expect(repartirCuotaPorConcepto(100, [{ concepto: AUS, peso: 0 }])).toEqual([]);
  });
});

describe("validarFacturaCuota", () => {
  it("acepta una linea por concepto que cubre la cuota completa", () => {
    expect(validarFacturaCuota(1000, [{ concepto: EXH, monto: 600 }, { concepto: AUS, monto: 400 }])).toBeNull();
    expect(validarFacturaCuota(0.3, [{ concepto: EXH, monto: 0.1 }, { concepto: AUS, monto: 0.2 }])).toBeNull();
  });

  it("rechaza lo que no cubre la cuota o se pasa, e informa la diferencia", () => {
    expect(validarFacturaCuota(1000, [{ concepto: AUS, monto: 500 }])).toBe("Faltan 500.00 para completar la cuota.");
    expect(validarFacturaCuota(1000, [{ concepto: EXH, monto: 600 }, { concepto: AUS, monto: 500 }])).toBe("Los conceptos suman 100.00 mas que la cuota.");
  });

  it("rechaza vacio, concepto invalido o repetido, monto no positivo y texto largo", () => {
    expect(validarFacturaCuota(100, [])).toMatch(/al menos un concepto/);
    expect(validarFacturaCuota(100, [{ concepto: "otro", monto: 100 }])).toMatch(/concepto valido/);
    expect(validarFacturaCuota(100, [{ concepto: AUS, monto: 50 }, { concepto: AUS, monto: 50 }])).toMatch(/repetido/);
    expect(validarFacturaCuota(100, [{ concepto: AUS, monto: 0 }])).toMatch(/mayor a cero/);
    expect(validarFacturaCuota(100, [{ concepto: AUS, monto: 100, descripcion: "x".repeat(101) }])).toMatch(/texto de la factura/);
  });
});
