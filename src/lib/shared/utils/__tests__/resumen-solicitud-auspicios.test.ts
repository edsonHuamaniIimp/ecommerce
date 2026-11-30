import { describe, expect, it } from "vitest";
import { TIPOS_DESCUENTO } from "@/lib/shared/constants";
import { calcularResumenSolicitudAuspicios } from "../resumen-solicitud-auspicios";

const BASE = { netoStandsUsd: 7440, auspicios: [{ importe: 1000, moneda: "USD" as const }], moneda: "USD" as const, tipoCambio: 3.75 };

describe("calcularResumenSolicitudAuspicios", () => {
  it("suma stands y auspicios y calcula IGV sobre el neto", () => {
    const r = calcularResumenSolicitudAuspicios(BASE);
    expect(r.netoStands).toBe(7440);
    expect(r.netoAuspicios).toBe(1000);
    expect(r.netoLista).toBe(8440);
    expect(r.importes.igv).toBe(1519.2);
    expect(r.importes.total).toBe(9959.2);
  });

  it("convierte auspicios en soles a la moneda de la solicitud", () => {
    const r = calcularResumenSolicitudAuspicios({ ...BASE, netoStandsUsd: 0, auspicios: [{ importe: 3750, moneda: "PEN" }] });
    expect(r.netoAuspicios).toBe(1000);
  });

  it("el descuento global alcanza a stands y auspicios", () => {
    const r = calcularResumenSolicitudAuspicios({ ...BASE, descuento: { tipo: TIPOS_DESCUENTO.PORCENTAJE, valor: 10 } });
    expect(r.neto).toBe(7596);
    expect(r.descuentoMonto).toBe(844);
  });

  it("descuento invalido se ignora y se marca", () => {
    const r = calcularResumenSolicitudAuspicios({ ...BASE, descuento: { tipo: TIPOS_DESCUENTO.PORCENTAJE, valor: 150 } });
    expect(r.descuentoValido).toBe(false);
    expect(r.neto).toBe(8440);
  });
});
