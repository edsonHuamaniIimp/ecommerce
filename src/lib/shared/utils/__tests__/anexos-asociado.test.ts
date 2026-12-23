import { describe, expect, it } from "vitest";
import {
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_SOLICITUD,
  MOTIVOS_CARGA_ANEXO_ASOCIADO,
  ORIGENES_DOCUMENTO,
  PERMISSIONS,
  REVISION_AREAS,
  RESULTADOS_APROBACION,
  SGC_ESTADO_ENVIO,
  SGC_LIFECYCLE_STATUSES,
  SGC_STAGES,
  TIPOS_DOCUMENTO_SOLICITUD,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";
import {
  anexoQuedaEnSolicitud,
  esAnexoDelAsociado,
  motivoNoCargaAnexoAsociado,
  puedeGestionarAnexosAsociado,
  puedeQuitarAnexoAsociado,
  type SolicitudAnexoAsociadoLike,
} from "@/lib/shared/utils/anexos-asociado";

const regular = (overrides: Partial<SolicitudAnexoAsociadoLike> = {}): SolicitudAnexoAsociadoLike => ({
  tipo: null,
  flgActivo: true,
  estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
  sgcLifecycleStatus: null,
  sgcStage: null,
  ...overrides,
});

describe("motivoNoCargaAnexoAsociado (solicitud regular)", () => {
  it.each([
    ["pendiente del Asociado", {}],
    ["observada por el Asociado", { estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO }],
    ["aprobada sin expediente todavia", { estadoSolicitud: ESTADOS_SOLICITUD.APROBADO }],
    ["expediente en borrador", { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.DRAFT, sgcStage: SGC_STAGES.DRAFTING }],
    ["devuelta por Legal", { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED, sgcStage: SGC_STAGES.INTERNAL_REVIEW }],
    ["rechazada por Legal con correccion", { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.REJECTED, sgcDevolucionRequiereCambio: true }],
  ])("%s: se puede adjuntar", (_caso, datos) => {
    expect(motivoNoCargaAnexoAsociado(regular(datos))).toBeNull();
  });

  it.each([
    ["dada de baja", { flgActivo: false }, MOTIVOS_CARGA_ANEXO_ASOCIADO.DADA_DE_BAJA],
    ["rechazada", { estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO }, MOTIVOS_CARGA_ANEXO_ASOCIADO.RECHAZADA],
    ["rechazo definitivo de Legal", { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.REJECTED, sgcDevolucionRequiereCambio: false }, MOTIVOS_CARGA_ANEXO_ASOCIADO.RECHAZADA],
    ["Legal revisando", { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.DRAFT, sgcStage: SGC_STAGES.INTERNAL_REVIEW }, MOTIVOS_CARGA_ANEXO_ASOCIADO.EN_REVISION_LEGAL],
    ["en firma de aprobacion", { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.DRAFT, sgcStage: SGC_STAGES.APPROVAL }, MOTIVOS_CARGA_ANEXO_ASOCIADO.EN_REVISION_LEGAL],
    ["aprobada por Legal", { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE, sgcStage: SGC_STAGES.VALIDITY }, MOTIVOS_CARGA_ANEXO_ASOCIADO.APROBADA_LEGAL],
    ["cerrada en el SGC", { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED }, MOTIVOS_CARGA_ANEXO_ASOCIADO.APROBADA_LEGAL],
  ])("%s: no se puede", (_caso, datos, motivo) => {
    expect(motivoNoCargaAnexoAsociado(regular(datos))).toBe(motivo);
  });

  it("aprobada con el contrato firmado por cliente y Gerencia (sin SGC): se puede y queda en la solicitud", () => {
    const sinSgc = regular({
      estadoSolicitud: ESTADOS_SOLICITUD.APROBADO,
      sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
      sgcAprobadoSinEnvio: true,
    });
    expect(motivoNoCargaAnexoAsociado(sinSgc)).toBeNull();
    expect(anexoQuedaEnSolicitud(sinSgc)).toBe(true);
  });

  it("aprobada sin SGC pero dada de baja o rechazada: no se puede", () => {
    const sinSgc = { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE, sgcAprobadoSinEnvio: true };
    expect(motivoNoCargaAnexoAsociado(regular({ ...sinSgc, flgActivo: false }))).toBe(MOTIVOS_CARGA_ANEXO_ASOCIADO.DADA_DE_BAJA);
    expect(motivoNoCargaAnexoAsociado(regular({ ...sinSgc, estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO }))).toBe(
      MOTIVOS_CARGA_ANEXO_ASOCIADO.RECHAZADA,
    );
  });

  it("aprobada de verdad por el SGC: sigue sin admitir adicionales", () => {
    const sgc = regular({ sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED, sgcAprobadoSinEnvio: false });
    expect(motivoNoCargaAnexoAsociado(sgc)).toBe(MOTIVOS_CARGA_ANEXO_ASOCIADO.APROBADA_LEGAL);
    expect(anexoQuedaEnSolicitud(sgc)).toBe(false);
  });

  it("la marca sin SGC no abre nada si Legal aun no aprobo", () => {
    const enRevision = regular({ sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.DRAFT, sgcStage: SGC_STAGES.INTERNAL_REVIEW, sgcAprobadoSinEnvio: true });
    expect(motivoNoCargaAnexoAsociado(enRevision)).toBe(MOTIVOS_CARGA_ANEXO_ASOCIADO.EN_REVISION_LEGAL);
    expect(anexoQuedaEnSolicitud(enRevision)).toBe(false);
  });

  it("la reserva administrativa conserva su regla: siempre se puede", () => {
    expect(
      motivoNoCargaAnexoAsociado(
        regular({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA, sgcStage: SGC_STAGES.INTERNAL_REVIEW }),
      ),
    ).toBeNull();
  });
});

describe("puedeGestionarAnexosAsociado", () => {
  it("administrador, quien sube documentos y el revisor Asociado", () => {
    expect(puedeGestionarAnexosAsociado([PERMISSIONS.ADMIN_FULL])).toBe(true);
    expect(puedeGestionarAnexosAsociado([PERMISSIONS.SOLICITUDES_UPLOAD])).toBe(true);
    expect(puedeGestionarAnexosAsociado([PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO])).toBe(true);
    expect(puedeGestionarAnexosAsociado([PERMISSIONS.SOLICITUDES_REVIEW_LEGAL, PERMISSIONS.MIS_RESERVAS_VIEW])).toBe(false);
  });
});

describe("quitar un documento adicional del Asociado", () => {
  const anexo = {
    categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
    origen: ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
    estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
  };
  const ventana = (asociado: string, sgcEstadoEnvio: string | null = null, extra: Record<string, unknown> = {}) => ({
    tipo: null,
    estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
    flgActivo: true,
    revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: asociado }],
    sgcEstadoEnvio,
    sgcVinculo: null,
    sgcLifecycleStatus: null as string | null,
    sgcStage: null,
    sgcDocumentosEnviados: false,
    ...extra,
  });

  it("solo reconoce los anexos que subio el Asociado", () => {
    expect(esAnexoDelAsociado(anexo)).toBe(true);
    expect(esAnexoDelAsociado({ ...anexo, origen: null })).toBe(false);
    expect(esAnexoDelAsociado({ ...anexo, categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO })).toBe(false);
  });

  it("se quita antes de la aprobacion del Asociado y fuera del SGC", () => {
    expect(puedeQuitarAnexoAsociado(ventana(RESULTADOS_APROBACION.PENDIENTE), anexo)).toBe(true);
    expect(puedeQuitarAnexoAsociado(ventana(RESULTADOS_APROBACION.APROBADO), anexo)).toBe(false);
    expect(puedeQuitarAnexoAsociado(ventana(RESULTADOS_APROBACION.PENDIENTE, SGC_ESTADO_ENVIO.CREADO), anexo)).toBe(false);
  });

  it("aprobada con el contrato firmado por cliente y Gerencia (sin SGC): se puede quitar", () => {
    const aprobadaSinSgc = ventana(RESULTADOS_APROBACION.APROBADO, SGC_ESTADO_ENVIO.PENDIENTE, {
      estadoSolicitud: ESTADOS_SOLICITUD.APROBADO,
      sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
      sgcAprobadoSinEnvio: true,
    });
    expect(puedeQuitarAnexoAsociado(aprobadaSinSgc, anexo)).toBe(true);
    expect(puedeQuitarAnexoAsociado({ ...aprobadaSinSgc, sgcAprobadoSinEnvio: false }, anexo)).toBe(false);
    expect(puedeQuitarAnexoAsociado({ ...aprobadaSinSgc, flgActivo: false }, anexo)).toBe(false);
  });

  it("no se quita un documento del cliente ni uno que ya es historial", () => {
    expect(puedeQuitarAnexoAsociado(ventana(RESULTADOS_APROBACION.PENDIENTE), { ...anexo, origen: null })).toBe(false);
    expect(
      puedeQuitarAnexoAsociado(ventana(RESULTADOS_APROBACION.PENDIENTE), { ...anexo, estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO }),
    ).toBe(false);
  });
});
