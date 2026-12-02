import { describe, expect, it } from "vitest";
import { areaComercialStand, resumenTiposStand, claveTipoStand, labelTipoStand, normalizarTipoStand } from "../tipo-stand";

describe("normalizarTipoStand", () => {
  it("repara los caracteres CP437 que llegan del API externo", () => {
    expect(normalizarTipoStand("EST\u2534NDAR 6MT2")).toBe("ESTÁNDAR 6MT2");
    expect(normalizarTipoStand("EXHIBICIËN DE MAQUINARIA 100 MT2")).toBe("EXHIBICIÓN DE MAQUINARIA 100 MT2");
  });

  it("devuelve null para valores vacios", () => {
    expect(normalizarTipoStand(null)).toBeNull();
    expect(normalizarTipoStand("   ")).toBeNull();
  });
});

describe("claveTipoStand", () => {
  it("normaliza mayusculas y espacios", () => {
    expect(claveTipoStand("estandar_01")).toBe("ESTANDAR_01");
    expect(claveTipoStand("E STANDAR_02")).toBe("ESTANDAR_02");
  });

  it("resuelve alias del catalogo", () => {
    expect(claveTipoStand("ISLA")).toBe("ISLAS");
    expect(claveTipoStand("estandar")).toBe("ESTANDAR_01");
    expect(claveTipoStand("Prereferencial")).toBe("PREFERENCIAL");
  });

  it("mantiene tipos desconocidos normalizados", () => {
    expect(claveTipoStand("Premium")).toBe("PREMIUM");
  });

  it("devuelve null si viene vacio", () => {
    expect(claveTipoStand(null)).toBeNull();
    expect(claveTipoStand("   ")).toBeNull();
  });
});

describe("labelTipoStand", () => {
  it("devuelve la etiqueta del catalogo", () => {
    expect(labelTipoStand("ISLA")).toBe("Isla");
    expect(labelTipoStand("PREFERENCIAL")).toBe("Preferencial");
  });

  it("devuelve la clave si no esta en el catalogo", () => {
    expect(labelTipoStand("PREMIUM")).toBe("PREMIUM");
  });
});

describe("areaComercialStand", () => {
  it("usa el area del API comercial (rawData.area)", () => {
    expect(areaComercialStand({ rawData: { area: "16.00" }, tipoStand: "ESQUINERO 16MT2" })).toBe(16);
    expect(areaComercialStand({ rawData: { area: "6.00" }, tipoStand: "ESQUINERO 16MT2" })).toBe(6);
  });

  it("sin area en el API, la toma del nombre del tipo comercial", () => {
    expect(areaComercialStand({ rawData: {}, tipoStand: "ESQUINERO 16MT2" })).toBe(16);
    expect(areaComercialStand({ rawData: null, tipoStand: "ESTÁNDAR 6MT2" })).toBe(6);
  });

  it("devuelve null si ninguna fuente trae el area", () => {
    expect(areaComercialStand({ rawData: { area: "" }, tipoStand: "Preferencial" })).toBeNull();
    expect(areaComercialStand({})).toBeNull();
  });
});

describe("resumenTiposStand", () => {
  it("con tipos mezclados cuenta cada tipo en el orden de los stands", () => {
    expect(resumenTiposStand({
      tipoStand: "ESQUINERO 16MT2",
      standsDetalle: [{ tipoStand: "ESQUINERO 16MT2" }, { tipoStand: "ESTÁNDAR 6MT2" }, { tipoStand: "ESTÁNDAR 6MT2" }],
    })).toBe("1 ESQUINERO 16MT2 · 2 ESTÁNDAR 6MT2");
  });

  it("con un solo tipo devuelve ese tipo sin conteo", () => {
    expect(resumenTiposStand({
      tipoStand: "ESTÁNDAR 50MT2",
      standsDetalle: [{ tipoStand: "ESTÁNDAR 50MT2" }, { tipoStand: "ESTÁNDAR 50MT2" }],
    })).toBe("ESTÁNDAR 50MT2");
  });

  it("sin detalle de stands usa el tipo de la solicitud", () => {
    expect(resumenTiposStand({ tipoStand: "Preferencial" })).toBe("Preferencial");
    expect(resumenTiposStand({ tipoStand: null, standsDetalle: [] })).toBeNull();
  });
});
