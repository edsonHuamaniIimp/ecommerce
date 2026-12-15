import { describe, expect, it } from "vitest";
import {
  ESTADOS_REVISION,
  ESTADOS_SOLICITUD,
  MOTIVOS_FACTURACION_ANTICIPADA,
  REVISION_AREAS,
  SGC_LIFECYCLE_STATUSES,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";
import {
  motivoNoFacturacionAnticipada,
  pendienteAprobacionLegal,
  type SolicitudFacturacionAnticipadaLike,
} from "../facturacion-anticipada";

function row(overrides: Partial<SolicitudFacturacionAnticipadaLike> = {}): SolicitudFacturacionAnticipadaLike {
  return {
    tipo: null,
    flgActivo: true,
    tieneFacturacion: false,
    estadoSolicitud: ESTADOS_SOLICITUD.APROBADO,
    sgcEnabled: true,
    sgcLifecycleStatus: null,
    revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: ESTADOS_REVISION.APROBADO }],
    ...overrides,
  };
}

describe("motivoNoFacturacionAnticipada", () => {
  it("regular con DD APTA y SGC sin aprobar: puede pasar", () => {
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

  it("no exige Asociado aprobado: pendiente, observado o sin revision pasan con DD APTA", () => {
    for (const estado of [ESTADOS_REVISION.PENDIENTE, ESTADOS_REVISION.OBSERVADO]) {
      expect(motivoNoFacturacionAnticipada(row({ revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado }] }), { ddApto: true }))
        .toBeNull();
    }
    expect(motivoNoFacturacionAnticipada(row({ revisiones: [] }), { ddApto: true })).toBeNull();
  });

  it("Asociado pendiente con DD no APTA: no pasa por la DD", () => {
    expect(motivoNoFacturacionAnticipada(
      row({ revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: ESTADOS_REVISION.PENDIENTE }] }),
      { ddApto: false },
    )).toBe(MOTIVOS_FACTURACION_ANTICIPADA.DD_NO_APTA);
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
