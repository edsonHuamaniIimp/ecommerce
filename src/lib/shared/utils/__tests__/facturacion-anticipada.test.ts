import { describe, expect, it } from "vitest";
import {
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_REVISION,
  ESTADOS_SOLICITUD,
  MOTIVOS_FACTURACION_ANTICIPADA,
  REVISION_AREAS,
  SGC_LIFECYCLE_STATUSES,
  TIPOS_DOCUMENTO_SOLICITUD,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";
import {
  motivoNoFacturacionAnticipada,
  pendienteAprobacionLegal,
  type SolicitudFacturacionAnticipadaLike,
} from "../facturacion-anticipada";

const CONTRATO = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, userId: null, createdAt: "2026-12-01T10:00:00Z" };
const FIRMADO = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO, userId: "u1", createdAt: "2026-12-02T10:00:00Z" };

function row(overrides: Partial<SolicitudFacturacionAnticipadaLike> = {}): SolicitudFacturacionAnticipadaLike {
  return {
    tipo: null,
    flgActivo: true,
    tieneFacturacion: false,
    estadoSolicitud: ESTADOS_SOLICITUD.APROBADO,
    sgcEnabled: true,
    sgcLifecycleStatus: null,
    revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: ESTADOS_REVISION.APROBADO }],
    docsAdjuntos: [CONTRATO, FIRMADO],
    ...overrides,
  };
}

describe("motivoNoFacturacionAnticipada", () => {
  it("regular con Asociado aprobado, firma vigente y SGC en revision: puede pasar", () => {
    expect(motivoNoFacturacionAnticipada(row(), { ddApto: true })).toBeNull();
  });

  it("solo alquiler regular: PI y auspicios ya nacen con Facturacion", () => {
    expect(motivoNoFacturacionAnticipada(row({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA })))
      .toBe(MOTIVOS_FACTURACION_ANTICIPADA.NO_REGULAR);
    expect(motivoNoFacturacionAnticipada(row({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO })))
      .toBe(MOTIVOS_FACTURACION_ANTICIPADA.NO_REGULAR);
  });

  it("dada de baja, ya en Facturacion o rechazada: no pasa", () => {
    expect(motivoNoFacturacionAnticipada(row({ flgActivo: false }))).toBe(MOTIVOS_FACTURACION_ANTICIPADA.DADA_DE_BAJA);
    expect(motivoNoFacturacionAnticipada(row({ tieneFacturacion: true }))).toBe(MOTIVOS_FACTURACION_ANTICIPADA.YA_EN_FACTURACION);
    expect(motivoNoFacturacionAnticipada(row({ estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO })))
      .toBe(MOTIVOS_FACTURACION_ANTICIPADA.RECHAZADA);
    expect(motivoNoFacturacionAnticipada(row({ sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.REJECTED, sgcDevolucionRequiereCambio: false })))
      .toBe(MOTIVOS_FACTURACION_ANTICIPADA.RECHAZADA);
  });

  it("observada por el SGC (subsanable): puede pasar", () => {
    expect(motivoNoFacturacionAnticipada(row({ estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO, sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED })))
      .toBeNull();
  });

  it("sin SGC o con Legal local: usa la orden de pago normal", () => {
    expect(motivoNoFacturacionAnticipada(row({ sgcEnabled: false }))).toBe(MOTIVOS_FACTURACION_ANTICIPADA.SIN_SGC);
    expect(motivoNoFacturacionAnticipada(row({
      revisiones: [
        { area: REVISION_AREAS.ASOCIADO, estado: ESTADOS_REVISION.APROBADO },
        { area: REVISION_AREAS.LEGAL, estado: ESTADOS_REVISION.PENDIENTE },
      ],
    }))).toBe(MOTIVOS_FACTURACION_ANTICIPADA.SIN_SGC);
  });

  it("SGC ya aprobado (o bypass): no es anticipada", () => {
    expect(motivoNoFacturacionAnticipada(row({ sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE })))
      .toBe(MOTIVOS_FACTURACION_ANTICIPADA.SGC_APROBADO);
  });

  it("Asociado pendiente u observado: no pasa", () => {
    expect(motivoNoFacturacionAnticipada(row({ revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: ESTADOS_REVISION.PENDIENTE }] })))
      .toBe(MOTIVOS_FACTURACION_ANTICIPADA.ASOCIADO_PENDIENTE);
    expect(motivoNoFacturacionAnticipada(row({ revisiones: [] }))).toBe(MOTIVOS_FACTURACION_ANTICIPADA.ASOCIADO_PENDIENTE);
  });

  it("sin firma, o firma anterior al contrato vigente: no pasa", () => {
    expect(motivoNoFacturacionAnticipada(row({ docsAdjuntos: [CONTRATO] }))).toBe(MOTIVOS_FACTURACION_ANTICIPADA.CONTRATO_SIN_FIRMA);
    expect(motivoNoFacturacionAnticipada(row({ docsAdjuntos: [] }))).toBe(MOTIVOS_FACTURACION_ANTICIPADA.CONTRATO_SIN_FIRMA);
    const contratoNuevo = { ...CONTRATO, createdAt: "2026-12-03T10:00:00Z" };
    expect(motivoNoFacturacionAnticipada(row({ docsAdjuntos: [contratoNuevo, FIRMADO] })))
      .toBe(MOTIVOS_FACTURACION_ANTICIPADA.CONTRATO_SIN_FIRMA);
    const firmadoObservado = { ...FIRMADO, estado: ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO };
    expect(motivoNoFacturacionAnticipada(row({ docsAdjuntos: [CONTRATO, firmadoObservado] })))
      .toBe(MOTIVOS_FACTURACION_ANTICIPADA.CONTRATO_SIN_FIRMA);
  });

  it("DD no APTA: no pasa (solo si se informa)", () => {
    expect(motivoNoFacturacionAnticipada(row(), { ddApto: false })).toBe(MOTIVOS_FACTURACION_ANTICIPADA.DD_NO_APTA);
    expect(motivoNoFacturacionAnticipada(row())).toBeNull();
  });
});

describe("pendienteAprobacionLegal", () => {
  it("anticipada y SGC sin aprobar: pendiente", () => {
    expect(pendienteAprobacionLegal({ facturacionAnticipadaAt: "2026-12-14T10:00:00Z", sgcLifecycleStatus: null })).toBe(true);
    expect(pendienteAprobacionLegal({ facturacionAnticipadaAt: new Date(), sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED })).toBe(true);
  });

  it("SGC aprobado (Vigente o cerrado): ya no", () => {
    expect(pendienteAprobacionLegal({ facturacionAnticipadaAt: new Date(), sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE })).toBe(false);
    expect(pendienteAprobacionLegal({ facturacionAnticipadaAt: new Date(), sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED })).toBe(false);
  });

  it("flujo normal (sin anticipada): nunca", () => {
    expect(pendienteAprobacionLegal({ facturacionAnticipadaAt: null, sgcLifecycleStatus: null })).toBe(false);
  });
});
