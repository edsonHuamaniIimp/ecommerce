import { describe, expect, it } from "vitest";
import {
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_SOLICITUD,
  MOTIVOS_CARGA_FIRMA_ASOCIADO,
  REVISION_AREAS,
  RESULTADOS_APROBACION,
  TIPOS_DOCUMENTO_SOLICITUD,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";
import {
  motivoNoCargaFirmaAsociadoRegular,
  puedeAsociadoCargarContratoFirmado,
  type SolicitudCargaFirmaAsociadoLike,
} from "@/lib/shared/utils/carga-firma-asociado";

const contratoAdmin = {
  userId: null,
  categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
  estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
  createdAt: "2026-12-01T10:00:00.000Z",
};

function solicitud(overrides: Partial<SolicitudCargaFirmaAsociadoLike> = {}): SolicitudCargaFirmaAsociadoLike {
  return {
    tipo: null,
    flgActivo: true,
    estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
    standCodes: ["A-1"],
    docsAdminCount: 1,
    clienteDocsAdjuntosCount: 0,
    reevaluaciones: [],
    sgcEnabled: true,
    sgcEstadoEnvio: null,
    sgcLifecycleStatus: null,
    sgcDocumentosEnviados: false,
    docsAdjuntos: [contratoAdmin],
    revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.PENDIENTE }],
    sgcVinculo: null,
    ...overrides,
  };
}

describe("motivoNoCargaFirmaAsociadoRegular", () => {
  it("permite la carga antes de la aprobacion del Asociado y fuera del SGC", () => {
    expect(motivoNoCargaFirmaAsociadoRegular(solicitud())).toBeNull();
  });

  it("permite la carga con el Asociado observado o en proceso (aun no aprobada)", () => {
    expect(
      motivoNoCargaFirmaAsociadoRegular(
        solicitud({
          estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO,
          revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.OBSERVADO }],
        }),
      ),
    ).toBeNull();
  });

  it("bloquea si el Asociado ya aprobo (paso al SGC)", () => {
    expect(
      motivoNoCargaFirmaAsociadoRegular(
        solicitud({ revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO }] }),
      ),
    ).toBe(MOTIVOS_CARGA_FIRMA_ASOCIADO.APROBADA_ASOCIADO);
  });

  it.each([
    ["expediente creado", { sgcEstadoEnvio: "creado" }],
    ["ciclo de vida en el SGC", { sgcLifecycleStatus: "active" }],
    ["documentos enviados", { sgcDocumentosEnviados: true }],
    ["vinculo con un expediente", { sgcVinculo: { contractId: "c-1" } }],
  ])("bloquea si ya esta en el SGC (%s)", (_caso, overrides) => {
    expect(motivoNoCargaFirmaAsociadoRegular(solicitud(overrides))).toBe(MOTIVOS_CARGA_FIRMA_ASOCIADO.EN_SGC);
  });

  it("bloquea sin contrato del administrador vigente", () => {
    expect(motivoNoCargaFirmaAsociadoRegular(solicitud({ docsAdjuntos: [] }))).toBe(MOTIVOS_CARGA_FIRMA_ASOCIADO.SIN_CONTRATO);
  });

  it("respeta el orden: baja > rechazada > aprobada > SGC > sin contrato", () => {
    const todo = {
      flgActivo: false,
      estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO,
      revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO }],
      sgcEstadoEnvio: "creado",
      docsAdjuntos: [],
    };
    expect(motivoNoCargaFirmaAsociadoRegular(solicitud(todo))).toBe(MOTIVOS_CARGA_FIRMA_ASOCIADO.DADA_DE_BAJA);
    expect(motivoNoCargaFirmaAsociadoRegular(solicitud({ ...todo, flgActivo: true }))).toBe(MOTIVOS_CARGA_FIRMA_ASOCIADO.RECHAZADA);
    expect(
      motivoNoCargaFirmaAsociadoRegular(solicitud({ ...todo, flgActivo: true, estadoSolicitud: ESTADOS_SOLICITUD.EN_PROCESO })),
    ).toBe(MOTIVOS_CARGA_FIRMA_ASOCIADO.APROBADA_ASOCIADO);
    expect(
      motivoNoCargaFirmaAsociadoRegular(
        solicitud({ ...todo, flgActivo: true, estadoSolicitud: ESTADOS_SOLICITUD.EN_PROCESO, revisiones: [] }),
      ),
    ).toBe(MOTIVOS_CARGA_FIRMA_ASOCIADO.EN_SGC);
  });
});

describe("puedeAsociadoCargarContratoFirmado", () => {
  it("regular: sigue la regla de la ventana regular", () => {
    expect(puedeAsociadoCargarContratoFirmado(solicitud())).toBe(true);
    expect(puedeAsociadoCargarContratoFirmado(solicitud({ sgcEstadoEnvio: "creado" }))).toBe(false);
  });

  it("administrativa: solo en su ventana de firma (no usa la regla regular)", () => {
    /* Sin firma habilitada ni firmado observado: fuera de la ventana aunque cumpla la regla regular. */
    expect(puedeAsociadoCargarContratoFirmado(solicitud({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA }))).toBe(false);
    expect(
      puedeAsociadoCargarContratoFirmado(solicitud({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA, contratoHabilitado: true })),
    ).toBe(true);
  });
});
