import { describe, expect, it } from "vitest";
import {
  bloqueoCuota,
  cambiosCronograma,
  cronogramaConPorcentajesEnteros,
  mismoCronograma,
  planConCuotasVigentes,
  porcentajesDeMontos,
  resumenCronograma,
  validarCronogramaNuevo,
  type CuotaCronograma,
} from "../edicion-cuotas";
import { BLOQUEOS_CUOTA_EDICION, ESTADOS_CUOTA, type BloqueoCuotaEdicion } from "@/lib/shared/constants";

const VIGENTES: Array<CuotaCronograma & { bloqueo: BloqueoCuotaEdicion | null }> = [
  { numero: 1, monto: 40000, fechaVencimiento: "2027-01-15", bloqueo: BLOQUEOS_CUOTA_EDICION.PAGADA },
  { numero: 2, monto: 30000, fechaVencimiento: "2027-03-15", bloqueo: null },
  { numero: 3, monto: 30000, fechaVencimiento: "2027-05-15", bloqueo: null },
];
const TOTAL = 100000;

function sinBloqueo(): CuotaCronograma[] {
  return VIGENTES.map(({ numero, monto, fechaVencimiento }) => ({ numero, monto, fechaVencimiento }));
}

describe("bloqueoCuota", () => {
  it("pagada, facturada, solicitada o editable", () => {
    expect(bloqueoCuota({ estado: ESTADOS_CUOTA.PAGADO })).toBe(BLOQUEOS_CUOTA_EDICION.PAGADA);
    expect(bloqueoCuota({ estado: ESTADOS_CUOTA.PENDIENTE, documentoSie: "F001-1" })).toBe(BLOQUEOS_CUOTA_EDICION.FACTURADA);
    expect(bloqueoCuota({ estado: ESTADOS_CUOTA.PENDIENTE, documentoSie: "F001-1", documentoSieAnulado: true })).toBeNull();
    expect(bloqueoCuota({ estado: ESTADOS_CUOTA.PENDIENTE, montoSolicitado: 100 })).toBe(BLOQUEOS_CUOTA_EDICION.SOLICITADA);
    expect(bloqueoCuota({ estado: ESTADOS_CUOTA.PENDIENTE })).toBeNull();
  });
});

describe("validarCronogramaNuevo", () => {
  it("acepta mover fechas y redistribuir montos de cuotas editables", () => {
    const nuevas = sinBloqueo();
    nuevas[1] = { numero: 2, monto: 20000, fechaVencimiento: "2027-04-15" };
    nuevas[2] = { numero: 3, monto: 40000, fechaVencimiento: "2027-06-15" };
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas, total: TOTAL })).toBeNull();
  });

  it("acepta agregar una cuota al final", () => {
    const nuevas = [
      ...sinBloqueo().slice(0, 2),
      { numero: 3, monto: 15000, fechaVencimiento: "2027-05-15" },
      { numero: 4, monto: 15000, fechaVencimiento: "2027-06-15" },
    ];
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas, total: TOTAL })).toBeNull();
  });

  it("rechaza una cuota nueva o con fecha cambiada despues de la fecha maxima del cronograma", () => {
    const despues = sinBloqueo();
    despues[2] = { numero: 3, monto: 30000, fechaVencimiento: "2027-07-16" };
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas: despues, total: TOTAL })).toBe(
      "La cuota 3 no puede vencer después del 15/07/2027 (fecha máxima del cronograma).",
    );

    const agregada = [...sinBloqueo().slice(0, 2), { numero: 3, monto: 15000, fechaVencimiento: "2027-05-15" }, { numero: 4, monto: 15000, fechaVencimiento: "2028-01-15" }];
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas: agregada, total: TOTAL })).toMatch(/La cuota 4 no puede vencer después del 15\/07\/2027/);

    const enElTope = sinBloqueo();
    enElTope[2] = { numero: 3, monto: 30000, fechaVencimiento: "2027-07-15" };
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas: enElTope, total: TOTAL })).toBeNull();
  });

  it("una cuota antigua que ya pasaba la fecha maxima y no se toca no bloquea la edicion", () => {
    const vigentes = VIGENTES.map((c) => (c.numero === 3 ? { ...c, fechaVencimiento: "2027-08-15" } : c));
    const nuevas = vigentes.map(({ numero, monto, fechaVencimiento }) => ({ numero, monto, fechaVencimiento }));
    nuevas[1] = { numero: 2, monto: 30000, fechaVencimiento: "2027-04-15" };
    expect(validarCronogramaNuevo({ vigentes, nuevas, total: TOTAL })).toBeNull();
  });

  it("rechaza si la suma no da el total", () => {
    const nuevas = sinBloqueo();
    nuevas[2] = { numero: 3, monto: 29000, fechaVencimiento: "2027-05-15" };
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas, total: TOTAL })).toMatch(/deben sumar el total/);
  });

  it("rechaza cambiar una cuota fija", () => {
    const nuevas = sinBloqueo();
    nuevas[0] = { numero: 1, monto: 40000, fechaVencimiento: "2027-01-20" };
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas, total: TOTAL })).toMatch(/cuota 1/i);
  });

  it("rechaza fechas que no van en orden creciente", () => {
    const nuevas = sinBloqueo();
    nuevas[2] = { numero: 3, monto: 30000, fechaVencimiento: "2027-02-01" };
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas, total: TOTAL })).toMatch(/orden creciente/);
  });

  it("rechaza numeracion con saltos y montos con mas de 2 decimales", () => {
    const saltos = sinBloqueo().map((c, i) => ({ ...c, numero: i === 2 ? 4 : c.numero }));
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas: saltos, total: TOTAL })).toMatch(/numeradas/);
    const decimales = sinBloqueo();
    decimales[1] = { numero: 2, monto: 30000.001, fechaVencimiento: "2027-03-15" };
    expect(validarCronogramaNuevo({ vigentes: VIGENTES, nuevas: decimales, total: TOTAL })).toMatch(/2 decimales/);
  });
});

describe("cronogramaConPorcentajesEnteros", () => {
  const cuotas = (...montos: number[]) => montos.map((monto, i) => ({ numero: i + 1, monto, fechaVencimiento: null }));

  it("60/40 lo acepta el SIE; el monto exacto de una orden de compra, no", () => {
    expect(cronogramaConPorcentajesEnteros(cuotas(22910.32, 15273.54), 38183.86)).toBe(true);
    expect(cronogramaConPorcentajesEnteros(cuotas(22745.69, 15438.17), 38183.86)).toBe(false);
    expect(cronogramaConPorcentajesEnteros(cuotas(38183.86), 38183.86)).toBe(true);
  });
});

describe("cambiosCronograma y resumen", () => {
  it("describe montos, fechas, cuotas nuevas y eliminadas", () => {
    const anteriores = sinBloqueo();
    const nuevas: CuotaCronograma[] = [
      anteriores[0]!,
      { numero: 2, monto: 60000, fechaVencimiento: "2027-04-15" },
    ];
    expect(cambiosCronograma(anteriores, nuevas)).toEqual([
      "Cuota 2: monto 30000.00 → 60000.00",
      "Cuota 2: vencimiento 2027-03-15 → 2027-04-15",
      "Cuota 3: eliminada (30000.00)",
    ]);
    expect(cambiosCronograma(nuevas, anteriores)).toContain("Cuota 3: nueva por 30000.00 al 2027-05-15");
  });

  it("mismoCronograma compara al centimo y por dia", () => {
    expect(mismoCronograma(sinBloqueo(), sinBloqueo().map((c) => ({ ...c, fechaVencimiento: `${c.fechaVencimiento}T00:00:00.000Z` })))).toBe(true);
    expect(mismoCronograma(sinBloqueo(), sinBloqueo().slice(0, 2))).toBe(false);
  });

  it("resumen en una linea ordenado por numero", () => {
    expect(resumenCronograma([...sinBloqueo()].reverse())).toBe("1) 2027-01-15 · 40000.00 | 2) 2027-03-15 · 30000.00 | 3) 2027-05-15 · 30000.00");
  });
});

describe("plan vigente para el SIE", () => {
  it("porcentajes suman 100 exacto (la ultima cuota absorbe el redondeo)", () => {
    const p = porcentajesDeMontos([33333.33, 33333.33, 33333.34], 100000);
    expect(p.reduce((s, x) => s + x, 0)).toBeCloseTo(100, 10);
    expect(p[2]).toBe(33.34);
  });

  it("reemplaza las cuotas del plan original por las vigentes y conserva el resto", () => {
    const plan = {
      total: 100000,
      descuento: 0,
      cuotas: [
        { numero: 1, porcentaje: 50, monto: 50000, montoNeto: 42372.88, fechaVencimiento: "2027-01-15" },
        { numero: 2, porcentaje: 50, monto: 50000, montoNeto: 42372.88, fechaVencimiento: "2027-03-15" },
      ],
    };
    const vigente = planConCuotasVigentes(plan, sinBloqueo());
    expect(vigente.descuento).toBe(0);
    expect(vigente.cuotas).toEqual([
      { numero: 1, porcentaje: 40, monto: 40000, fechaVencimiento: "2027-01-15" },
      { numero: 2, porcentaje: 30, monto: 30000, fechaVencimiento: "2027-03-15" },
      { numero: 3, porcentaje: 30, monto: 30000, fechaVencimiento: "2027-05-15" },
    ]);
    expect(plan.cuotas).toHaveLength(2);
  });
});

describe("validarCronogramaNuevo con porcentajeEntero (stands regulares)", () => {
  it("acepta porcentajes enteros (la ultima recibe el saldo) y rechaza decimales en las editables", () => {
    const vigentes = [
      { numero: 1, monto: 407.4, fechaVencimiento: "2027-01-15", bloqueo: null },
      { numero: 2, monto: 827.16, fechaVencimiento: "2027-02-15", bloqueo: null },
    ];
    const enteros = [vigentes[0]!, { numero: 2, monto: 407.4, fechaVencimiento: "2027-02-15" }, { numero: 3, monto: 419.76, fechaVencimiento: "2027-03-15" }];
    expect(validarCronogramaNuevo({ vigentes, nuevas: enteros, total: 1234.56, porcentajeEntero: true })).toBeNull();
    const decimales = [vigentes[0]!, { numero: 2, monto: 500, fechaVencimiento: "2027-02-15" }, { numero: 3, monto: 327.16, fechaVencimiento: "2027-03-15" }];
    expect(validarCronogramaNuevo({ vigentes, nuevas: decimales, total: 1234.56, porcentajeEntero: true })).toMatch(/cuota 2 debe ser un porcentaje entero/);
    expect(validarCronogramaNuevo({ vigentes, nuevas: decimales, total: 1234.56 })).toBeNull();
  });

  it("plan antiguo 33/33/34 con montos iguales: mover solo fechas no exige porcentajes enteros", () => {
    const vigentes = [1, 2, 3].map((numero) => ({ numero, monto: 17434.5, fechaVencimiento: `2027-0${numero}-15`, bloqueo: null }));
    const soloFechas = vigentes.map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: `2027-0${c.numero + 1}-20` }));
    expect(validarCronogramaNuevo({ vigentes, nuevas: soloFechas, total: 52303.5, porcentajeEntero: true })).toBeNull();
  });
});

describe("validarCronogramaNuevo con hoy", () => {
  it("rechaza mover una cuota antes de hoy pero acepta una vencida que no se toca", () => {
    const vigentes = [
      { numero: 1, monto: 50000, fechaVencimiento: "2026-11-15", bloqueo: null },
      { numero: 2, monto: 50000, fechaVencimiento: "2027-03-15", bloqueo: null },
    ];
    const hoy = "2026-12-08";
    const sinTocarVencida = [vigentes[0]!, { numero: 2, monto: 50000, fechaVencimiento: "2027-04-15" }];
    expect(validarCronogramaNuevo({ vigentes, nuevas: sinTocarVencida, total: 100000, hoy })).toBeNull();
    const alPasado = [vigentes[0]!, { numero: 2, monto: 50000, fechaVencimiento: "2026-12-01" }];
    expect(validarCronogramaNuevo({ vigentes, nuevas: alPasado, total: 100000, hoy })).toMatch(/antes de hoy/);
  });
});
