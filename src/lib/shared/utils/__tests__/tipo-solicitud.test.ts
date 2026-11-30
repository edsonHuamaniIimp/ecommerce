import { describe, expect, it } from "vitest";
import { TIPOS_SOLICITUD } from "@/lib/shared/constants";
import { esSolicitudAdministrativa, esSolicitudConAuspicios } from "../tipo-solicitud";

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
});
