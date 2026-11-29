import { describe, expect, it } from "vitest";
import { TIPOS_SOLICITUD, VISTAS_FACTURACION, VISTA_FACTURACION_TIPO, VISTAS_FACTURACION_LABELS } from "@/lib/shared/constants";

describe("vistas de Facturacion (aislamiento por tipo de solicitud)", () => {
  const vistas = Object.values(VISTAS_FACTURACION);

  it("cada vista declara su tipo y tiene etiqueta", () => {
    for (const vista of vistas) {
      expect(vista in VISTA_FACTURACION_TIPO).toBe(true);
      expect(VISTAS_FACTURACION_LABELS[vista]).toBeTruthy();
    }
  });

  it("dos vistas nunca listan el mismo tipo de solicitud", () => {
    const tipos = vistas.map((v) => VISTA_FACTURACION_TIPO[v]);
    expect(new Set(tipos).size).toBe(tipos.length);
  });

  it("todo tipo de solicitud pertenece exactamente a una vista (ninguno queda huerfano)", () => {
    for (const tipo of Object.values(TIPOS_SOLICITUD)) {
      const dueñas = vistas.filter((v) => VISTA_FACTURACION_TIPO[v] === tipo);
      expect(dueñas, `tipo ${tipo}`).toHaveLength(1);
    }
  });

  it("el flujo regular (sin tipo) tiene su propia vista", () => {
    expect(VISTA_FACTURACION_TIPO[VISTAS_FACTURACION.REGULAR]).toBeNull();
    expect(VISTA_FACTURACION_TIPO[VISTAS_FACTURACION.PABELLONES_INTERNACIONALES]).toBe(TIPOS_SOLICITUD.RESERVA_EMPRESA);
    expect(VISTA_FACTURACION_TIPO[VISTAS_FACTURACION.AUSPICIOS]).toBe(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO);
  });
});
