import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/services", () => ({ services: { solicitudes: { detalle: vi.fn() } } }));

import { PERMISSIONS, SOLICITUDES_FILTRO_TIPO, TIPOS_SOLICITUD } from "@/lib/shared/constants";
import { resolverBandejaDeListado, sinAccesoABandeja } from "../acceso-bandeja-solicitud";

const staff = (...permissions: string[]) => ({ sub: "staff-1", permissions });

describe("resolverBandejaDeListado", () => {
  it("con tipo pedido exige el permiso de esa bandeja", () => {
    const solo = [PERMISSIONS.SOLICITUDES_GESTION];
    expect(resolverBandejaDeListado(solo, SOLICITUDES_FILTRO_TIPO.REGULAR)).toEqual({ tipo: "regular", denegado: false });
    expect(resolverBandejaDeListado(solo, SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA).denegado).toBe(true);
    expect(resolverBandejaDeListado(solo, SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO).denegado).toBe(true);
    expect(resolverBandejaDeListado([PERMISSIONS.SOLICITUDES_PI], SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA).denegado).toBe(false);
  });

  it("sin tipo: admin ve todo; el resto queda limitado a la regular (no filtra PI ni auspicios)", () => {
    expect(resolverBandejaDeListado([PERMISSIONS.ADMIN_FULL], undefined)).toEqual({ tipo: undefined, denegado: false });
    expect(resolverBandejaDeListado([PERMISSIONS.SOLICITUDES_GESTION], undefined)).toEqual({ tipo: "regular", denegado: false });
    expect(
      resolverBandejaDeListado([PERMISSIONS.SOLICITUDES_PI, PERMISSIONS.SOLICITUDES_AUSPICIOS], undefined),
    ).toEqual({ tipo: undefined, denegado: false });
  });
});

describe("sinAccesoABandeja", () => {
  it("el personal necesita el permiso del tipo de la solicitud", () => {
    const gestion = staff(PERMISSIONS.SOLICITUDES_GESTION);
    expect(sinAccesoABandeja(gestion, { userId: "otro", tipo: null })).toBe(false);
    expect(sinAccesoABandeja(gestion, { userId: "otro", tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO })).toBe(true);
    expect(sinAccesoABandeja(staff(PERMISSIONS.SOLICITUDES_AUSPICIOS), { userId: "otro", tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO })).toBe(false);
    expect(sinAccesoABandeja(staff(PERMISSIONS.ADMIN_FULL), { userId: "otro", tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA })).toBe(false);
  });

  it("el titular siempre accede a su propia solicitud", () => {
    expect(sinAccesoABandeja({ sub: "cliente-1", permissions: [] }, { userId: "cliente-1", tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA })).toBe(false);
  });
});
