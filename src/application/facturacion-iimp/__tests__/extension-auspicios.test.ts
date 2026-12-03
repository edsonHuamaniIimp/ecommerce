import { describe, expect, it } from "vitest";
import { TIPOS_DESCUENTO } from "@/lib/shared/constants";
import type { PlanCuotasSolicitud } from "@/domain/models/entities";
import { repartirCuotaPorConcepto } from "@/lib/shared/utils/division-factura-cuota";
import { cuotasRechazadasPorSie, extensionAuspicios, pesosConceptosAuspicios, TIPOS_ENVIO_SIE, type ContextoExtensionAuspicios } from "../extension-reserva-iimp";

/** Neto lista 100 000 (stands 60 000 + auspicios 40 000), IGV 18 %, total 118 000, 2 cuotas 50/50. */
const plan: PlanCuotasSolicitud = {
  modalidad: "personalizado",
  moneda: "PEN",
  tipoCambio: 3.5,
  descuentoTipo: TIPOS_DESCUENTO.PORCENTAJE,
  netoLista: 100000,
  netoDescontado: 100000,
  descuentoMonto: 0,
  igv: 18000,
  total: 118000,
  cuotas: [
    { numero: 1, porcentaje: 50, monto: 59000, fechaVencimiento: "2027-01-10" },
    { numero: 2, porcentaje: 50, monto: 59000, fechaVencimiento: "2027-02-10" },
  ],
};

const base = (extra: Partial<ContextoExtensionAuspicios> = {}): ContextoExtensionAuspicios => ({
  moneda: "PEN",
  tipoCambio: 3.5,
  plan,
  cuotas: [{ porcentaje: 50, fecha: "2027-01-10" }, { porcentaje: 50, fecha: "2027-02-10" }],
  cantidadStands: 2,
  auspicios: [
    { codAuspicio: 11, nombre: "Auspicio Oro", tipo: "Oro", importeContrato: 25000 },
    { codAuspicio: 12, nombre: "Cena de gala", tipo: "Evento", importeContrato: 15000 },
  ],
  divisionesPorCuota: new Map(),
  requisitos: null,
  origen: { registradoPor: "ventas@iimp.org.pe", programadaPara: null },
  ahora: new Date("2027-01-01T00:00:00Z"),
  ...extra,
});

describe("extensionAuspicios", () => {
  it("stands y auspicios: tipo de envio, auspicios y comercial; sin factura pedida no hay Conceptos", () => {
    const r = extensionAuspicios(base());
    expect(r.tipoEnvio).toBe(TIPOS_ENVIO_SIE.STANDS_Y_AUSPICIOS);
    expect(r.auspicios?.map((a) => a.monto)).toEqual(["29500.00", "17700.00"]);
    expect(r.comercial).toMatchObject({ baseImponible: "100000.00", igv: "18000.00", total: "118000.00" });
    expect(r.origen?.tipoSolicitud).toBe("RESERVA_EMPRESA_AUSPICIO");
    for (const cuota of r.cuotas ?? []) {
      expect(cuota.monto).toBe("59000.00");
      expect(cuota.conceptos).toBeUndefined();
    }
  });

  it("cada auspicio lleva precio de lista, descuento y neto (como StandsDetalle); sin descuento lista = neto", () => {
    const r = extensionAuspicios(base());
    expect(r.auspicios?.map((a) => [a.precioLista, a.descuentoPorcentaje, a.descuentoMonto, a.precioNeto, a.baseImponible])).toEqual([
      ["25000.00", "0.00", "0.00", "25000.00", "25000.00"],
      ["15000.00", "0.00", "0.00", "15000.00", "15000.00"],
    ]);
    /* Descuento global 10 %: el auspicio entra con el descuento prorrateado; lista - descuento = neto = base. */
    const conDescuento: PlanCuotasSolicitud = { ...plan, tipoCambio: 3.5, netoDescontado: 90000, descuentoMonto: 10000, igv: 16200, total: 106200, cuotas: plan.cuotas.map((c) => ({ ...c, monto: 53100 })) };
    const g = extensionAuspicios(base({ plan: conDescuento })).auspicios ?? [];
    expect(g.map((a) => [a.precioLista, a.descuentoPorcentaje, a.descuentoMonto, a.precioNeto])).toEqual([
      ["25000.00", "10.00", "2500.00", "22500.00"],
      ["15000.00", "10.00", "1500.00", "13500.00"],
    ]);
    /* Descuento por stand: los auspicios entran a su precio pactado (sin descuento). */
    const porStand = extensionAuspicios(base({ plan: { ...conDescuento, descuentoTipo: TIPOS_DESCUENTO.POR_STAND } })).auspicios ?? [];
    expect(porStand.every((a) => a.descuentoMonto === "0.00" && a.precioLista === a.precioNeto)).toBe(true);
  });

  it("solo auspicios: tipo AUSPICIOS", () => {
    expect(extensionAuspicios(base({ cantidadStands: 0 })).tipoEnvio).toBe(TIPOS_ENVIO_SIE.AUSPICIOS);
  });

  it("las tres combinaciones: la factura de la cuota lleva solo los conceptos que el contrato tiene", () => {
    const soloStands = { plan: { ...plan, netoLista: 60000, netoDescontado: 60000, igv: 10800, total: 70800, cuotas: plan.cuotas.map((c) => ({ ...c, monto: 35400 })) }, auspicios: [] };
    const sp = pesosConceptosAuspicios({ plan: soloStands.plan, auspicios: [], cantidadStands: 2 });
    expect(repartirCuotaPorConcepto(35400, sp).map((l) => [l.concepto, l.monto])).toEqual([["exhibicion", 35400]]);
    const r = extensionAuspicios(base({ ...soloStands }));
    expect(r.tipoEnvio).toBe(TIPOS_ENVIO_SIE.STANDS);
    expect(r.auspicios).toBeUndefined();

    const soloAus = pesosConceptosAuspicios({ plan, auspicios: base().auspicios, cantidadStands: 0 });
    expect(repartirCuotaPorConcepto(59000, soloAus).map((l) => [l.concepto, l.monto])).toEqual([["auspicio", 59000]]);

    const ambos = pesosConceptosAuspicios({ plan, auspicios: base().auspicios, cantidadStands: 2 });
    expect(repartirCuotaPorConcepto(59000, ambos).map((l) => l.concepto)).toEqual(["exhibicion", "auspicio"]);
  });

  it("la cuota se factura en un solo documento con una linea por concepto y la base cuadra con la de la cuota", () => {
    const r = extensionAuspicios(base({
      divisionesPorCuota: new Map([[1, [
        { concepto: "exhibicion", monto: 35400, descripcion: "Participacion y auspicios" },
        { concepto: "auspicio", monto: 23600 },
      ]]]),
    }));
    const cuota = r.cuotas?.[0];
    expect(cuota?.conceptos?.map((d) => [d.item, d.concepto, d.monto])).toEqual([[1, "EXHIBICION", "35400.00"], [2, "AUSPICIO", "23600.00"]]);
    expect(cuota?.textoLibre).toBe("Participacion y auspicios");
    const baseConceptos = (cuota?.conceptos ?? []).reduce((t, d) => t + Number(d.baseImponible), 0);
    expect(baseConceptos).toBeCloseTo(50000, 2);
    expect(r.cuotas?.[1]?.conceptos).toBeUndefined();
  });

  it("cada cuota reparte su monto entre los conceptos con el % que tienen en el contrato (60 % stands, 40 % auspicios)", () => {
    const pesos = pesosConceptosAuspicios({ plan, auspicios: base().auspicios, cantidadStands: 2 });
    expect(pesos).toEqual([{ concepto: "exhibicion", peso: 6000000 }, { concepto: "auspicio", peso: 4000000 }]);
    expect(repartirCuotaPorConcepto(59000, pesos)).toEqual([
      { concepto: "exhibicion", monto: 35400, porcentaje: 60 },
      { concepto: "auspicio", monto: 23600, porcentaje: 40 },
    ]);
    /* Solo auspicios: una sola linea con toda la cuota. */
    expect(pesosConceptosAuspicios({ plan, auspicios: base().auspicios, cantidadStands: 0 }).map((p) => p.concepto)).toEqual(["auspicio"]);
    /* Plan incompleto: sin reparto. */
    expect(pesosConceptosAuspicios({ plan: null, auspicios: [], cantidadStands: 1 })).toEqual([]);
  });

  it("rechaza conceptos que no suman el monto de la cuota", () => {
    expect(() =>
      extensionAuspicios(base({ divisionesPorCuota: new Map([[1, [{ concepto: "auspicio", monto: 40000 }, { concepto: "exhibicion", monto: 20000 }]]]) })),
    ).toThrow(/no suman el monto/);
    expect(() =>
      extensionAuspicios(base({ divisionesPorCuota: new Map([[1, [{ concepto: "auspicio", monto: 29500 }]]]) })),
    ).toThrow(/no suman el monto/);
  });

  it("con descuento global, los auspicios entran proporcionales; con descuento por stand, a precio pactado", () => {
    const conDescuento: PlanCuotasSolicitud = { ...plan, netoDescontado: 90000, descuentoMonto: 10000, igv: 16200, total: 106200, cuotas: plan.cuotas.map((c) => ({ ...c, monto: 53100 })) };
    const global = extensionAuspicios(base({ plan: conDescuento }));
    expect(global.auspicios?.reduce((t, a) => t + Number(a.baseImponible), 0)).toBeCloseTo(36000, 2);
    const porStand = extensionAuspicios(base({ plan: { ...conDescuento, descuentoTipo: TIPOS_DESCUENTO.POR_STAND } }));
    expect(porStand.auspicios?.reduce((t, a) => t + Number(a.baseImponible), 0)).toBeCloseTo(40000, 2);
  });

  it("en soles envia el precio pactado de cada stand (solo la parte de stands), como en pabellones internacionales", () => {
    const planPorStand: PlanCuotasSolicitud = {
      ...plan,
      descuentosPorStand: [
        { standId: "a", standCode: "83", precio: 30000, porcentaje: 0, descuentoMonto: 0, neto: 30000 },
        { standId: "b", standCode: "84", precio: 30000, porcentaje: 0, descuentoMonto: 0, neto: 30000 },
      ],
    };
    const r = extensionAuspicios(base({
      plan: planPorStand,
      stands: [{ codigo: "83", standCode: "83", precioUsd: 0 }, { codigo: "84", standCode: "84", precioUsd: 0 }],
    }));
    expect(r.standsDetalle?.map((s) => [s.numero, s.precioLista, s.precioNeto])).toEqual([["83", "30000.00", "30000.00"], ["84", "30000.00", "30000.00"]]);
  });

  it("con descuento global, el descuento de los stands es el que les corresponde (los auspicios entran proporcionales)", () => {
    const conDescuento: PlanCuotasSolicitud = { ...plan, tipoCambio: 4, netoDescontado: 90000, descuentoMonto: 10000, igv: 16200, total: 106200, cuotas: plan.cuotas.map((c) => ({ ...c, monto: 53100 })) };
    const r = extensionAuspicios(base({
      tipoCambio: 4,
      plan: conDescuento,
      stands: [{ codigo: "83", standCode: "83", precioUsd: 7500 }, { codigo: "84", standCode: "84", precioUsd: 7500 }],
    }));
    expect(r.standsDetalle?.map((s) => [s.precioLista, s.descuentoMonto, s.precioNeto])).toEqual([["30000.00", "3000.00", "27000.00"], ["30000.00", "3000.00", "27000.00"]]);
  });

  it("en dolares sin descuento no hay detalle de stands; la lectura del SIE si lo lleva, con el tipo de cambio del evento", () => {
    const usd = base({ moneda: "USD", stands: [{ codigo: "83", standCode: "83", precioUsd: 30000 }, { codigo: "84", standCode: "84", precioUsd: 30000 }] });
    expect(extensionAuspicios(usd).standsDetalle).toBeUndefined();
    const lectura = extensionAuspicios({ ...usd, lecturaSie: true, tipoCambioEvento: 3.4 });
    expect(lectura.standsDetalle).toHaveLength(2);
    expect(lectura.tipoCambio).toBe("3.4000");
    expect(() => extensionAuspicios({ ...usd, lecturaSie: true, tipoCambioEvento: null })).toThrow(/tipo de cambio/);
  });

  it("rechaza una cuota cuya base no corresponde a su porcentaje", () => {
    const desigual: PlanCuotasSolicitud = { ...plan, cuotas: [{ ...plan.cuotas[0]!, monto: 70800 }, { ...plan.cuotas[1]!, monto: 47200 }] };
    expect(() => extensionAuspicios(base({ plan: desigual }))).toThrow(/no es proporcional/);
    /* Tambien en un plan por monto mal guardado no: sus montos mandan (se valida que sumen; aqui 118 000). */
    expect(() => extensionAuspicios(base({ plan: { ...desigual, modoCuotas: "monto" } }))).not.toThrow();
  });

  it("plan por monto exacto (caso QA 172,421.60): con Porcentaje entero al SIE no se bloquea y viajan los importes exactos", () => {
    const comunes = { ...plan, moneda: "USD", tipoCambio: 1, netoLista: 146120, netoDescontado: 146120, igv: 26301.6, total: 172421.6 };
    const montos = [57230, 57595.8, 57595.8];
    const fechas = ["2026-12-15", "2027-02-15", "2027-04-15"];
    const cuotasSie = [33, 33, 34].map((porcentaje, i) => ({ porcentaje, fecha: fechas[i]! }));
    const planes: PlanCuotasSolicitud[] = [
      { ...comunes, cuotas: [33.19189707, 33.40405146, 33.40405147].map((porcentaje, i) => ({ numero: i + 1, porcentaje, monto: montos[i]!, fechaVencimiento: fechas[i]! })) },
      { ...comunes, modoCuotas: "monto", cuotas: [33.19, 33.4, 33.41].map((porcentaje, i) => ({ numero: i + 1, porcentaje, monto: montos[i]!, montoNeto: [48500, 48810, 48810][i]!, fechaVencimiento: fechas[i]! })) },
    ];
    for (const p of planes) {
      const r = extensionAuspicios(base({ moneda: "USD", tipoCambio: 1, plan: p, cuotas: cuotasSie }));
      expect(r.cuotas?.map((c) => [c.porcentaje, c.baseImponible, c.igv, c.monto])).toEqual([
        [33, "48500.00", "8730.00", "57230.00"],
        [33, "48810.00", "8785.80", "57595.80"],
        [34, "48810.00", "8785.80", "57595.80"],
      ]);
    }
    /* El SIE las rechaza: 48,500 no es 33 % de 146,120 (48,219.60). La cuota 3 (34 % = 49,680.80 vs 48,810) tampoco. */
    for (const p of planes) expect(cuotasRechazadasPorSie(p, cuotasSie)).toEqual([1, 2, 3]);
    /* Montos que si son % enteros del neto: el SIE los acepta. */
    const enteros: PlanCuotasSolicitud = { ...comunes, modoCuotas: "monto", cuotas: [56899.13, 56899.13, 58623.34].map((monto, i) => ({ numero: i + 1, porcentaje: [33, 33, 34][i]!, monto, montoNeto: [48219.6, 48219.6, 49680.8][i]!, fechaVencimiento: fechas[i]! })) };
    expect(cuotasRechazadasPorSie(enteros, cuotasSie)).toEqual([]);
    expect(cuotasRechazadasPorSie(plan, [{ porcentaje: 50 }, { porcentaje: 50 }])).toEqual([]);
    expect(cuotasRechazadasPorSie(null, cuotasSie)).toEqual([]);
    /* Un plan por porcentaje con enteros sigue validando contra su porcentaje: 33/33/34 con montos de 33.19 % no pasa. */
    const enteroDesigual: PlanCuotasSolicitud = { ...comunes, cuotas: [33, 33, 34].map((porcentaje, i) => ({ numero: i + 1, porcentaje, monto: montos[i]!, fechaVencimiento: fechas[i]! })) };
    expect(() => extensionAuspicios(base({ moneda: "USD", tipoCambio: 1, plan: enteroDesigual, cuotas: cuotasSie }))).toThrow(/no es proporcional/);
  });

  it("rechaza plan incompleto, sin stands ni auspicios y auspicios mayores a la base", () => {
    expect(() => extensionAuspicios(base({ plan: null }))).toThrow(/incompleto/);
    expect(() => extensionAuspicios(base({ cantidadStands: 0, auspicios: [] }))).toThrow(/ni auspicios/);
    expect(() => extensionAuspicios(base({ auspicios: [{ codAuspicio: 1, nombre: "X", tipo: "Oro", importeContrato: 200000 }] }))).toThrow(/supera la base/);
  });
});
