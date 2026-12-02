import { describe, expect, it } from "vitest";
import {
  ESTADOS_PAGO_SOLICITUD,
  ESTADOS_REVISION,
  ESTADOS_SOLICITUD,
  ETAPAS_SEGUIMIENTO_SOLICITUD,
  ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS,
  RESPONSABLE_SEGUIMIENTO_LABELS,
  REVISION_AREAS,
  SGC_LIFECYCLE_STATUSES,
} from "@/lib/shared/constants";
import { etapaSeguimientoSolicitud, type SolicitudEtapaLike } from "../etapa-solicitud";

/** Valores crudos que devuelve el SGC y que antes salian tal cual en el Excel. */
const SGC_ENVIO_CREADO = "creado";
const SGC_LEGAL_REVIEW = "legal-review";

const ASOCIADO_OK = { area: REVISION_AREAS.ASOCIADO, estado: ESTADOS_REVISION.APROBADO };

function row(overrides: Partial<SolicitudEtapaLike> = {}): SolicitudEtapaLike {
  return {
    estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
    standCodes: ["622"],
    userId: "u1",
    docsAdminCount: 0,
    clienteDocsAdjuntosCount: 0,
    reevaluaciones: [],
    sgcEnabled: true,
    sgcEstadoEnvio: null,
    sgcLifecycleStatus: null,
    sgcDocumentosEnviados: false,
    tieneFacturacion: false,
    estadoPago: null,
    revisiones: [],
    ...overrides,
  };
}

describe("etapaSeguimientoSolicitud (columnas Etapa / Quien debe actuar del Exportar)", () => {
  it("sin revisiones: en revision del asociado, actua el IIMP", () => {
    const etapa = etapaSeguimientoSolicitud(row());
    expect(etapa).toBe(ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_ASOCIADO);
    expect(RESPONSABLE_SEGUIMIENTO_LABELS[etapa]).toBe("IIMP");
  });

  it("asociado aprobado y expediente SGC en legal-review: en revision legal (SGC)", () => {
    const etapa = etapaSeguimientoSolicitud(
      row({ estadoSolicitud: ESTADOS_SOLICITUD.APROBADO, revisiones: [ASOCIADO_OK], sgcEstadoEnvio: SGC_ENVIO_CREADO, sgcLifecycleStatus: SGC_LEGAL_REVIEW }),
    );
    expect(etapa).toBe(ETAPAS_SEGUIMIENTO_SOLICITUD.EN_SGC);
    expect(RESPONSABLE_SEGUIMIENTO_LABELS[etapa]).toBe("SGC");
  });

  it("observada por el SGC: por subsanar entre IIMP y cliente", () => {
    const etapa = etapaSeguimientoSolicitud(
      row({ estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO, revisiones: [ASOCIADO_OK], sgcEstadoEnvio: SGC_ENVIO_CREADO, sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED }),
    );
    expect(etapa).toBe(ETAPAS_SEGUIMIENTO_SOLICITUD.OBSERVADA_SGC);
    expect(RESPONSABLE_SEGUIMIENTO_LABELS[etapa]).toBe("IIMP / Cliente");
  });

  it("SGC finalized sin orden de pago: aprobada, falta la orden", () => {
    const etapa = etapaSeguimientoSolicitud(
      row({ estadoSolicitud: ESTADOS_SOLICITUD.APROBADO, revisiones: [ASOCIADO_OK], sgcEstadoEnvio: SGC_ENVIO_CREADO, sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED }),
    );
    expect(etapa).toBe(ETAPAS_SEGUIMIENTO_SOLICITUD.APROBADA_SIN_ORDEN);
  });

  it("con orden de pago: en Facturacion", () => {
    const etapa = etapaSeguimientoSolicitud(
      row({ revisiones: [ASOCIADO_OK], sgcEstadoEnvio: SGC_ENVIO_CREADO, sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED, tieneFacturacion: true }),
    );
    expect(etapa).toBe(ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION);
  });

  it("pagada: nadie debe actuar", () => {
    const etapa = etapaSeguimientoSolicitud(row({ tieneFacturacion: true, estadoPago: ESTADOS_PAGO_SOLICITUD.PAGADO }));
    expect(etapa).toBe(ETAPAS_SEGUIMIENTO_SOLICITUD.PAGADA);
    expect(RESPONSABLE_SEGUIMIENTO_LABELS[etapa]).toBe("");
  });

  it("toda etapa tiene etiqueta en lenguaje simple (sin codigos del SGC)", () => {
    for (const etapa of Object.values(ETAPAS_SEGUIMIENTO_SOLICITUD)) {
      const etiqueta = ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS[etapa];
      expect(etiqueta).toBeTruthy();
      expect(etiqueta).not.toMatch(/observed|finalized|legal-review|_/);
    }
  });
});
