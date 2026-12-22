import { describe, expect, it } from "vitest";
import {
  MOTIVOS_NO_CIERRE_SGC,
  PERMISSIONS,
  RESULTADOS_APROBACION,
  REVISION_AREAS,
  SGC_DOCUMENT_CATEGORIES,
  SGC_ESTADO_ENVIO,
  SGC_LIFECYCLE_STATUSES,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";
import {
  cierreSgcDisponible,
  motivoNoCierreSgc,
  puedeCerrarExpedienteSgc,
  type SolicitudCierreSgcLike,
} from "@/lib/shared/utils/cierre-sgc";
import { mensajeErrorSgc } from "@/lib/shared/utils/sgc";

function solicitud(cambios: Partial<SolicitudCierreSgcLike> = {}): SolicitudCierreSgcLike {
  return {
    tipo: null,
    flgActivo: true,
    revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO }],
    sgcEstadoEnvio: SGC_ESTADO_ENVIO.CREADO,
    sgcLifecycleStatus: null,
    ...cambios,
  };
}

const contrato = { category: SGC_DOCUMENT_CATEGORIES.CONTRACT, currentVersionId: "v1" };

describe("motivoNoCierreSgc", () => {
  it.each([null, SGC_LIFECYCLE_STATUSES.DRAFT, SGC_LIFECYCLE_STATUSES.OBSERVED, SGC_LIFECYCLE_STATUSES.REJECTED])(
    "una regular con expediente abierto (%s) se puede cerrar",
    (sgcLifecycleStatus) => {
      expect(motivoNoCierreSgc(solicitud({ sgcLifecycleStatus }))).toBeNull();
    },
  );

  it.each([TIPOS_SOLICITUD.RESERVA_EMPRESA, TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO])(
    "%s no: solo regulares",
    (tipo) => {
      expect(motivoNoCierreSgc(solicitud({ tipo }))).toBe(MOTIVOS_NO_CIERRE_SGC.NO_REGULAR);
    },
  );

  it("dada de baja, rechazada por el Asociado, sin expediente o ya aprobada: no", () => {
    expect(motivoNoCierreSgc(solicitud({ flgActivo: false }))).toBe(MOTIVOS_NO_CIERRE_SGC.DADA_DE_BAJA);
    expect(
      motivoNoCierreSgc(solicitud({ revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.RECHAZADO }] })),
    ).toBe(MOTIVOS_NO_CIERRE_SGC.RECHAZADA_ASOCIADO);
    expect(motivoNoCierreSgc(solicitud({ sgcEstadoEnvio: null }))).toBe(MOTIVOS_NO_CIERRE_SGC.SIN_EXPEDIENTE);
    expect(motivoNoCierreSgc(solicitud({ sgcEstadoEnvio: SGC_ESTADO_ENVIO.ERROR }))).toBe(MOTIVOS_NO_CIERRE_SGC.SIN_EXPEDIENTE);
    expect(motivoNoCierreSgc(solicitud({ sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED }))).toBe(MOTIVOS_NO_CIERRE_SGC.YA_APROBADA);
    expect(motivoNoCierreSgc(solicitud({ sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE }))).toBe(MOTIVOS_NO_CIERRE_SGC.YA_APROBADA);
  });
});

describe("puedeCerrarExpedienteSgc", () => {
  it("administrador y Asociado si; el cliente y Facturacion no", () => {
    expect(puedeCerrarExpedienteSgc([PERMISSIONS.ADMIN_FULL])).toBe(true);
    expect(puedeCerrarExpedienteSgc([PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO])).toBe(true);
    expect(puedeCerrarExpedienteSgc([])).toBe(false);
    expect(puedeCerrarExpedienteSgc([PERMISSIONS.FACTURACION_VIEW])).toBe(false);
  });
});

describe("cierreSgcDisponible", () => {
  it("el SGC lo admite", () => {
    expect(cierreSgcDisponible({ documents: [contrato], forcedFinalization: { available: true, reason: null, completed: null } }))
      .toEqual({ disponible: true, motivo: null });
  });

  it("sin contrato en el SGC se ofrece igual: el cierre lo carga antes", () => {
    const forcedFinalization = { available: false, reason: "El expediente todavía no tiene el contrato cargado.", completed: null };
    expect(cierreSgcDisponible({ documents: [], forcedFinalization }).disponible).toBe(true);
    expect(cierreSgcDisponible({ documents: [{ ...contrato, currentVersionId: null }], forcedFinalization }).disponible).toBe(true);
  });

  it("con contrato y el SGC diciendo que no, se muestra su motivo", () => {
    expect(cierreSgcDisponible({ documents: [contrato], forcedFinalization: { available: false, reason: "Firmas en curso.", completed: null } }))
      .toEqual({ disponible: false, motivo: "Firmas en curso." });
  });

  it("ya cerrado o SGC que no informa el campo: no se ofrece", () => {
    const completed = { completedAt: "x" };
    expect(cierreSgcDisponible({ documents: [contrato], forcedFinalization: { available: false, reason: "Ya", completed } }))
      .toEqual({ disponible: false, motivo: null });
    expect(cierreSgcDisponible({ documents: [contrato] })).toEqual({ disponible: false, motivo: null });
  });
});

describe("mensajeErrorSgc", () => {
  it("extrae el motivo del cuerpo, tambien si llego cortado", () => {
    expect(mensajeErrorSgc(new Error('SGC 409: {"error":"El expediente ya est\\u00e1 \\"cerrado\\"."}'))).toBe('El expediente ya está "cerrado".');
    expect(mensajeErrorSgc(new Error('SGC 409: {"error":"Motivo largo que se cor'))).toBe("Motivo largo que se cor");
    expect(mensajeErrorSgc(new Error("SGC 500: Internal Server Error"))).toBeNull();
    expect(mensajeErrorSgc(null)).toBeNull();
  });
});
