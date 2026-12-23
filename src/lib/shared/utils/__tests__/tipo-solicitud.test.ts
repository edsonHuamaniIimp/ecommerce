import { describe, expect, it } from "vitest";
import { BANDEJAS_SOLICITUD, PERMISSIONS, SOLICITUDES_FILTRO_TIPO, TIPOS_SOLICITUD } from "@/lib/shared/constants";
import {
  bandejaDeSolicitud,
  cuotasConPorcentajeEntero,
  esSolicitudAdministrativa,
  esSolicitudConAuspicios,
  ocultaFechasCuotasAlCrear,
  puedeAccederABandeja,
  rutaBandejaSolicitud,
  sieExigePorcentajeEntero,
} from "../tipo-solicitud";

describe("tipo de solicitud", () => {
  it("reconoce ambos tipos administrativos y descarta el regular", () => {
    expect(esSolicitudAdministrativa(TIPOS_SOLICITUD.RESERVA_EMPRESA)).toBe(true);
    expect(esSolicitudAdministrativa(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO)).toBe(true);
    expect(esSolicitudAdministrativa(null)).toBe(false);
    expect(esSolicitudAdministrativa(undefined)).toBe(false);
    expect(esSolicitudAdministrativa("otro")).toBe(false);
  });

  it("solo reserva_empresa_auspicio admite auspicios", () => {
    expect(esSolicitudConAuspicios(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO)).toBe(true);
    expect(esSolicitudConAuspicios(TIPOS_SOLICITUD.RESERVA_EMPRESA)).toBe(false);
    expect(esSolicitudConAuspicios(null)).toBe(false);
  });

  it("pabellones admiten montos exactos, aunque el SIE aun les exige porcentajes enteros", () => {
    const { RESERVA_EMPRESA: pabellon, RESERVA_EMPRESA_AUSPICIO: auspicios } = TIPOS_SOLICITUD;
    expect([null, pabellon, auspicios].map(cuotasConPorcentajeEntero)).toEqual([true, false, false]);
    expect([null, pabellon, auspicios].map(sieExigePorcentajeEntero)).toEqual([true, true, false]);
  });

  it("solo las solicitudes regulares nuevas ocultan al cliente las fechas de sus cuotas", () => {
    expect(ocultaFechasCuotasAlCrear(null)).toBe(true);
    expect(ocultaFechasCuotasAlCrear(undefined)).toBe(true);
    expect(ocultaFechasCuotasAlCrear(TIPOS_SOLICITUD.RESERVA_EMPRESA)).toBe(false);
    expect(ocultaFechasCuotasAlCrear(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO)).toBe(false);
  });
});

describe("bandejas de solicitudes por tipo", () => {
  it("la solicitud sin tipo es regular y cada tipo administrativo tiene su bandeja", () => {
    expect(bandejaDeSolicitud(null)).toBe(SOLICITUDES_FILTRO_TIPO.REGULAR);
    expect(bandejaDeSolicitud(undefined)).toBe(SOLICITUDES_FILTRO_TIPO.REGULAR);
    expect(bandejaDeSolicitud(TIPOS_SOLICITUD.RESERVA_EMPRESA)).toBe(SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA);
    expect(bandejaDeSolicitud(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO)).toBe(SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO);
  });

  it("cada bandeja tiene ruta y permiso propios (sin repetir)", () => {
    const bandejas = Object.values(BANDEJAS_SOLICITUD);
    expect(new Set(bandejas.map((b) => b.ruta)).size).toBe(bandejas.length);
    expect(new Set(bandejas.map((b) => b.permiso)).size).toBe(bandejas.length);
  });

  it("la ruta lleva a la bandeja del tipo y, con id, abre esa solicitud", () => {
    expect(rutaBandejaSolicitud(null)).toBe("/dashboard/solicitudes");
    expect(rutaBandejaSolicitud(TIPOS_SOLICITUD.RESERVA_EMPRESA)).toBe("/dashboard/solicitudes-pi");
    expect(rutaBandejaSolicitud(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, "abc 1")).toBe("/dashboard/solicitudes-auspicios?id=abc%201");
  });

  it("PI y auspicios exigen su permiso; la regular conserva su regla; admin accede a todas", () => {
    expect(puedeAccederABandeja([], SOLICITUDES_FILTRO_TIPO.REGULAR)).toBe(true);
    expect(puedeAccederABandeja([PERMISSIONS.SOLICITUDES_GESTION], SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA)).toBe(false);
    expect(puedeAccederABandeja([PERMISSIONS.SOLICITUDES_PI], SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA)).toBe(true);
    expect(puedeAccederABandeja([PERMISSIONS.SOLICITUDES_PI], SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO)).toBe(false);
    expect(puedeAccederABandeja([PERMISSIONS.SOLICITUDES_AUSPICIOS], SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO)).toBe(true);
    expect(puedeAccederABandeja([PERMISSIONS.ADMIN_FULL], SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO)).toBe(true);
  });
});
