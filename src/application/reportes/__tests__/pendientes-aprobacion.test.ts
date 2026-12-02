import { describe, expect, it, vi } from "vitest";
import {
  ESTADOS_PAGO_SOLICITUD,
  ESTADOS_REVISION,
  ESTADOS_SOLICITUD,
  ETAPAS_APROBACION_SOLICITUD,
  PERMISSIONS,
  RESPONSABLES_ETAPA,
  REVISION_AREAS,
  SGC_LIFECYCLE_STATUSES,
} from "@/lib/shared/constants";
import type { RevisionEntity, SolicitudRow } from "@/domain/models/entities";
import {
  construirPendientesAprobacion,
  etapaAprobacionSolicitud,
  PendientesAprobacionApplicationService,
  tramoDiasSinMovimiento,
} from "../pendientes-aprobacion";

const AHORA = new Date("2026-12-01T15:00:00.000Z");

function revision(area: string, estado: string, comentario: string | null = null): RevisionEntity {
  return {
    id: `r-${area}`,
    solicitudId: "s",
    area,
    estado,
    comentario,
    createdBy: null,
    updatedBy: null,
    createdAt: new Date("2026-11-20T15:00:00.000Z"),
    updatedAt: new Date("2026-11-20T15:00:00.000Z"),
  } as RevisionEntity;
}

function row(overrides: Partial<SolicitudRow> = {}): SolicitudRow {
  return {
    id: "s",
    gessStandId: "g1",
    standCode: "622",
    standCodes: ["622"],
    tipoStand: null,
    medidas: null,
    empresa: "ACME S.A.C.",
    ruc: "20100000001",
    email: "acme@x.pe",
    userId: "u1",
    bloqueId: null,
    estado: null,
    estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
    flgActivo: true,
    documentos: [],
    imagenes: [],
    docsAdjuntosCount: 0,
    clienteDocsAdjuntosCount: 0,
    docsAdminCount: 0,
    docsAdjuntos: [],
    updatedAt: new Date("2026-11-21T15:00:00.000Z"),
    createdAt: new Date("2026-11-11T15:00:00.000Z"),
    revisiones: [],
    reevaluaciones: [],
    revisionAsociado: null,
    revisionLegal: null,
    tieneFacturacion: false,
    tipoFacturacion: null,
    facturacionId: null,
    sgcEstadoEnvio: null,
    sgcLifecycleStatus: null,
    sgcStage: null,
    sgcSubsanacionMotivo: null,
    sgcDocumentosEnviados: false,
    sgcEnabled: true,
    precio: 1000,
    moneda: "USD",
    ...overrides,
  } as SolicitudRow;
}

const ASOCIADO_OK = revision(REVISION_AREAS.ASOCIADO, ESTADOS_REVISION.APROBADO);

describe("etapaAprobacionSolicitud", () => {
  it("excluye las que ya tienen orden de pago o estan pagadas", () => {
    expect(etapaAprobacionSolicitud(row({ tieneFacturacion: true }))).toBeNull();
    expect(etapaAprobacionSolicitud(row({ estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO }))).toBeNull();
    expect(etapaAprobacionSolicitud(row({ estadoSolicitud: ESTADOS_SOLICITUD.PAGADO }))).toBeNull();
  });

  it("revision Asociado pendiente cuando no hay revision o sigue pendiente", () => {
    expect(etapaAprobacionSolicitud(row())).toBe(ETAPAS_APROBACION_SOLICITUD.REVISION_ASOCIADO);
    expect(etapaAprobacionSolicitud(row({ revisiones: [revision(REVISION_AREAS.ASOCIADO, ESTADOS_REVISION.PENDIENTE)] }))).toBe(
      ETAPAS_APROBACION_SOLICITUD.REVISION_ASOCIADO,
    );
  });

  it("observada en revision o por SGC segun el origen", () => {
    expect(etapaAprobacionSolicitud(row({ estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO }))).toBe(ETAPAS_APROBACION_SOLICITUD.OBSERVADA_REVISION);
    expect(
      etapaAprobacionSolicitud(row({ estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO, sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED })),
    ).toBe(ETAPAS_APROBACION_SOLICITUD.OBSERVADA_SGC);
  });

  it("rechazada local o rechazo SGC sin subsanacion", () => {
    expect(etapaAprobacionSolicitud(row({ estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO }))).toBe(ETAPAS_APROBACION_SOLICITUD.RECHAZADA);
    expect(
      etapaAprobacionSolicitud(row({ sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.REJECTED, sgcDevolucionRequiereCambio: false })),
    ).toBe(ETAPAS_APROBACION_SOLICITUD.RECHAZADA);
  });

  it("revision Legal pendiente en el flujo legacy (Legal local)", () => {
    const revisiones = [ASOCIADO_OK, revision(REVISION_AREAS.LEGAL, ESTADOS_REVISION.PENDIENTE)];
    expect(etapaAprobacionSolicitud(row({ revisiones, estadoSolicitud: ESTADOS_SOLICITUD.EN_PROCESO }))).toBe(
      ETAPAS_APROBACION_SOLICITUD.REVISION_LEGAL,
    );
  });

  it("aprobada localmente: por enviar a SGC, en SGC o aprobada sin orden", () => {
    const base = { revisiones: [ASOCIADO_OK], estadoSolicitud: ESTADOS_SOLICITUD.APROBADO };
    expect(etapaAprobacionSolicitud(row(base))).toBe(ETAPAS_APROBACION_SOLICITUD.POR_ENVIAR_SGC);
    expect(etapaAprobacionSolicitud(row({ ...base, sgcEstadoEnvio: "enviado", sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.DRAFT }))).toBe(
      ETAPAS_APROBACION_SOLICITUD.EN_SGC,
    );
    expect(etapaAprobacionSolicitud(row({ ...base, sgcEstadoEnvio: "enviado", sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE }))).toBe(
      ETAPAS_APROBACION_SOLICITUD.APROBADA_SIN_ORDEN,
    );
    expect(etapaAprobacionSolicitud(row({ ...base, sgcEnabled: false }))).toBe(ETAPAS_APROBACION_SOLICITUD.REVISION_LEGAL);
    const legalOk = [ASOCIADO_OK, revision(REVISION_AREAS.LEGAL, ESTADOS_REVISION.APROBADO)];
    expect(etapaAprobacionSolicitud(row({ ...base, revisiones: legalOk, sgcEnabled: false }))).toBe(ETAPAS_APROBACION_SOLICITUD.APROBADA_SIN_ORDEN);
  });
});

describe("construirPendientesAprobacion", () => {
  const rows = [
    row({ id: "a" }),
    row({
      id: "b",
      estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO,
      revisiones: [revision(REVISION_AREAS.ASOCIADO, ESTADOS_REVISION.OBSERVADO, "Falta la vigencia de poder")],
      updatedAt: new Date("2026-10-01T15:00:00.000Z"),
      planCuotas: { modalidad: "cuotas", moneda: "USD", cuotas: [{ numero: 1, porcentaje: 50, monto: 590, fechaVencimiento: null }, { numero: 2, porcentaje: 50, monto: 590, fechaVencimiento: null }] },
    }),
    row({ id: "c", estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO, revisiones: [revision(REVISION_AREAS.ASOCIADO, ESTADOS_REVISION.RECHAZADO, "No cumple")] }),
    row({ id: "d", tieneFacturacion: true }),
  ];
  const r = construirPendientesAprobacion(rows, AHORA);

  it("cuenta pendientes y rechazadas aparte; excluye las que ya estan en Facturacion", () => {
    expect(r.totalPendientes).toBe(2);
    expect(r.totalRechazadas).toBe(1);
    expect(r.filas.map((f) => f.solicitudId)).toEqual(["a", "b", "c"]);
  });

  it("monto: plan de cuotas si existe; si no, precio neto", () => {
    const b = r.filas.find((f) => f.solicitudId === "b");
    expect(b).toMatchObject({ monto: 1180, montoOrigen: "plan", responsable: RESPONSABLES_ETAPA.CLIENTE, observacion: "Falta la vigencia de poder", diasSinMovimiento: 61 });
    expect(r.filas.find((f) => f.solicitudId === "a")).toMatchObject({ monto: 1000, montoOrigen: "precio", responsable: RESPONSABLES_ETAPA.IIMP });
    expect(r.montos).toEqual([{ moneda: "USD", monto: 2180 }]);
  });

  it("agrupa por etapa (en orden del flujo), responsable y dias sin movimiento", () => {
    expect(r.etapas.map((e) => [e.etapa, e.solicitudes])).toEqual([
      [ETAPAS_APROBACION_SOLICITUD.REVISION_ASOCIADO, 1],
      [ETAPAS_APROBACION_SOLICITUD.OBSERVADA_REVISION, 1],
      [ETAPAS_APROBACION_SOLICITUD.RECHAZADA, 1],
    ]);
    expect(r.responsables.map((x) => [x.responsable, x.solicitudes]).sort()).toEqual([
      [RESPONSABLES_ETAPA.CLIENTE, 1],
      [RESPONSABLES_ETAPA.IIMP, 1],
    ]);
    expect(r.antiguedad).toEqual([
      { tramo: "0-7", solicitudes: 0 },
      { tramo: "8-15", solicitudes: 1 },
      { tramo: "16-30", solicitudes: 0 },
      { tramo: "31+", solicitudes: 1 },
    ]);
  });

  it("tramos de dias sin movimiento con bordes inclusivos", () => {
    expect([0, 7, 8, 15, 16, 30, 31].map(tramoDiasSinMovimiento)).toEqual(["0-7", "0-7", "8-15", "8-15", "16-30", "16-30", "31+"]);
  });
});

describe("PendientesAprobacionApplicationService", () => {
  it("exige permiso de reportes", async () => {
    const service = new PendientesAprobacionApplicationService({ listar: vi.fn() });
    await expect(service.obtener({ eventoId: "ev" }, [])).rejects.toMatchObject({ status: 403 });
  });

  it("recorre todas las paginas de la bandeja", async () => {
    const listar = vi
      .fn()
      .mockResolvedValueOnce({ data: Array.from({ length: 200 }, (_, i) => row({ id: `p1-${i}` })), total: 201, page: 1, perPage: 200, totalPages: 2 })
      .mockResolvedValueOnce({ data: [row({ id: "p2" })], total: 201, page: 2, perPage: 200, totalPages: 2 });
    const r = await new PendientesAprobacionApplicationService({ listar }).obtener({ eventoId: "ev" }, [PERMISSIONS.REPORTES_VIEW], AHORA);
    expect(listar).toHaveBeenCalledTimes(2);
    expect(listar).toHaveBeenLastCalledWith({ eventoId: "ev", tipo: undefined, page: 2, perPage: 200 });
    expect(r.totalPendientes).toBe(201);
  });
});
