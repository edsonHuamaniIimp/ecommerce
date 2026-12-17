import { describe, it, expect, vi } from "vitest";
import { SgcVinculoApplicationService, type RevisionCompletaPort, type AuditoriaPort } from "../sgc-vinculo-service";
import type { ISgcVinculoRepository } from "@/domain/ports/sgc-vinculo-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { ISgcClient } from "@/domain/ports/sgc-client";
import type { SolicitudRow } from "@/domain/models/entities";
import type { GuardarSgcVinculoData } from "@/domain/models/sgc-vinculo";
import { SgcApiError, type SgcExpedienteDetalle } from "@/domain/models/sgc";
import { DomainError } from "@/domain/errors/domain-error";
import {
  AUDITORIA_TIPO_INTEGRACION_SGC,
  ESTADOS_PAGO_SOLICITUD,
  ESTADOS_REVISION,
  SGC_LIFECYCLE_STATUSES,
  SGC_STAGES,
  SGC_VINCULO_ACCIONES,
  SGC_VINCULO_ACTOR_DEFECTO,
  SGC_VINCULO_MENSAJES,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";

const SOL_ID = "11111111-1111-4111-8111-111111111111";
const RUC = "20100100100";

function solicitud(overrides: Partial<SolicitudRow> = {}): SolicitudRow {
  return {
    id: SOL_ID,
    gessStandId: null,
    standCode: "A-1",
    standCodes: ["A-1"],
    tipoStand: null,
    medidas: null,
    empresa: "Auspiciador S.A.C.",
    ruc: RUC,
    email: null,
    userId: null,
    bloqueId: null,
    tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO,
    estado: null,
    estadoSolicitud: "en_revision",
    flgActivo: true,
    documentos: [],
    imagenes: [],
    docsAdjuntosCount: 0,
    clienteDocsAdjuntosCount: 0,
    docsAdminCount: 0,
    docsAdjuntos: [],
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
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
    sgcVinculo: null,
    ...overrides,
  };
}

function revisionAsociado(estado: string): SolicitudRow["revisionAsociado"] {
  return {
    id: "rev-1",
    solicitudId: SOL_ID,
    area: "asociado",
    estado,
    comentario: null,
    createdBy: null,
    updatedBy: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    updatedAt: new Date("2026-12-01T00:00:00.000Z"),
  } as SolicitudRow["revisionAsociado"];
}

/** Solicitud con la revision completa (Asociado aprobado + SGC activo). */
function aprobada(overrides: Partial<SolicitudRow> = {}): SolicitudRow {
  return solicitud({
    revisionAsociado: revisionAsociado(ESTADOS_REVISION.APROBADO),
    sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
    ...overrides,
  });
}

function expedienteSgc(overrides: Partial<SgcExpedienteDetalle> = {}): SgcExpedienteDetalle {
  return {
    contractId: "c-1",
    code: "QA-AUSPICIOS-001",
    name: "Reclutamiento de auspiciadores",
    stage: SGC_STAGES.VALIDITY,
    lifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
    areaName: "Auspicios",
    contractTypeName: "Reclutamiento de auspiciadores",
    counterpartyName: "Auspiciador S.A.C.",
    counterpartyEmail: null,
    counterpartyTaxIdentifier: RUC,
    currency: "USD",
    totalMinorUnits: 1_000_000,
    startDate: null,
    endDate: null,
    version: 1,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
    documents: [
      { documentId: "d-1", category: "contrato", title: "Contrato firmado", currentVersionId: "v-1" },
    ] as SgcExpedienteDetalle["documents"],
    steps: [],
    history: [],
    ...overrides,
  };
}

/**
 * Escenario con estado: la fila de la solicitud cambia con `guardar` (vinculo) y con
 * aprobar/revertir (revision Asociado + lifecycle SGC), como en la BD real.
 */
function escenario(inicial: SolicitudRow, opciones: {
  expediente?: SgcExpedienteDetalle | Error;
  ocupadaPor?: string | null;
  movimientos?: boolean;
  aprobarFalla?: Error;
} = {}) {
  let fila: SolicitudRow = inicial;
  const guardados: GuardarSgcVinculoData[] = [];

  const vinculos: ISgcVinculoRepository = {
    idsAuspiciosPorDocumento: vi.fn().mockResolvedValue([SOL_ID]),
    solicitudPorContractId: vi.fn().mockResolvedValue(opciones.ocupadaPor ?? null),
    tieneMovimientosFacturacion: vi.fn().mockResolvedValue(opciones.movimientos ?? false),
    guardar: vi.fn().mockImplementation(async (_id: string, data: GuardarSgcVinculoData) => {
      guardados.push(data);
      fila = {
        ...fila,
        sgcVinculo: data.contractId
          ? {
              contractId: data.contractId,
              codigo: data.codigo,
              vinculadoAt: new Date("2026-12-07T10:00:00.000Z"),
              vinculadoPor: data.por,
              aproboRevision: data.aproboRevision,
            }
          : null,
      };
    }),
  };
  const solicitudes = {
    detalle: vi.fn().mockImplementation(async () => fila),
    listarPorIds: vi.fn().mockImplementation(async () => [fila]),
  } as unknown as ISolicitudesRepository;
  const sgc = {
    consultarExpediente: vi.fn().mockImplementation(async () => {
      const exp = opciones.expediente ?? expedienteSgc();
      if (exp instanceof Error) throw exp;
      return exp;
    }),
    obtenerUrlDescarga: vi.fn().mockResolvedValue({ url: "https://sgc/descarga/v-1", expiresAt: null }),
  } as unknown as ISgcClient;
  const revision: RevisionCompletaPort = {
    aprobarRevisionCompleta: vi.fn().mockImplementation(async () => {
      if (opciones.aprobarFalla) throw opciones.aprobarFalla;
      fila = {
        ...fila,
        revisionAsociado: revisionAsociado(ESTADOS_REVISION.APROBADO),
        sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
      };
    }),
    revertirRevisionCompleta: vi.fn().mockImplementation(async () => {
      fila = { ...fila, revisionAsociado: revisionAsociado(ESTADOS_REVISION.PENDIENTE), sgcLifecycleStatus: null };
    }),
  };
  const auditoria: AuditoriaPort = { registrar: vi.fn().mockResolvedValue(undefined) };
  const service = new SgcVinculoApplicationService(vinculos, solicitudes, sgc, revision, auditoria);
  return { service, vinculos, solicitudes, sgc, revision, auditoria, guardados, fila: () => fila };
}

async function errorDe(promesa: Promise<unknown>): Promise<DomainError> {
  try {
    await promesa;
  } catch (err) {
    if (err instanceof DomainError) return err;
    throw err;
  }
  throw new Error("Se esperaba un DomainError");
}

describe("SgcVinculoApplicationService.solicitudesPorDocumento (API 1)", () => {
  it("normaliza el RUC y devuelve las solicitudes de auspicios con su vinculo", async () => {
    const { service, vinculos } = escenario(solicitud());
    const res = await service.solicitudesPorDocumento(" 20100-100100 ");
    expect(vinculos.idsAuspiciosPorDocumento).toHaveBeenCalledWith(RUC);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({ solicitudId: SOL_ID, ruc: RUC, revisionCompleta: false, vinculoSgc: null });
  });

  it("documento invalido -> 400", async () => {
    const { service } = escenario(solicitud());
    const err = await errorDe(service.solicitudesPorDocumento("1"));
    expect(err.status).toBe(400);
    expect(err.message).toBe(SGC_VINCULO_MENSAJES.DOCUMENTO_INVALIDO);
  });

  it("sin coincidencias -> lista vacia", async () => {
    const { service, vinculos } = escenario(solicitud());
    vi.mocked(vinculos.idsAuspiciosPorDocumento).mockResolvedValueOnce([]);
    expect(await service.solicitudesPorDocumento(RUC)).toEqual([]);
  });
});

describe("SgcVinculoApplicationService.vincular (API 2)", () => {
  it("primer vinculo: guarda el expediente y deja la revision completa", async () => {
    const ctx = escenario(solicitud());
    const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1", usuario: "ana.sgc" });

    expect(res.accion).toBe(SGC_VINCULO_ACCIONES.VINCULAR);
    expect(res.aproboRevision).toBe(true);
    expect(res.revisionCompleta).toBe(true);
    expect(res.vinculoSgc).toMatchObject({ contractId: "c-1", codigo: "QA-AUSPICIOS-001", vinculadoPor: "ana.sgc", aproboRevision: true });
    expect(ctx.revision.aprobarRevisionCompleta).toHaveBeenCalledTimes(1);
    expect(ctx.auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: AUDITORIA_TIPO_INTEGRACION_SGC, actor: "ana.sgc", entidad: `solicitud:${SOL_ID}` }),
    );
  });

  it("sin usuario usa el actor por defecto", async () => {
    const ctx = escenario(solicitud());
    await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" });
    expect(ctx.guardados[0]?.por).toBe(SGC_VINCULO_ACTOR_DEFECTO);
  });

  it("solicitud ya aprobada en la plataforma: vincula sin volver a aprobar ni marcar aproboRevision", async () => {
    const ctx = escenario(aprobada());
    const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" });
    expect(ctx.revision.aprobarRevisionCompleta).not.toHaveBeenCalled();
    expect(res.aproboRevision).toBe(false);
    expect(res.vinculoSgc?.aproboRevision).toBe(false);
  });

  it("cambiar a otro expediente mantiene la aprobacion (no revierte ni re-aprueba)", async () => {
    const ctx = escenario(solicitud());
    await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" });
    vi.mocked(ctx.sgc.consultarExpediente).mockResolvedValueOnce(expedienteSgc({ contractId: "c-2", code: "QA-AUSPICIOS-002" }));

    const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-2" });
    expect(res.accion).toBe(SGC_VINCULO_ACCIONES.CAMBIAR);
    expect(res.revisionCompleta).toBe(true);
    expect(res.vinculoSgc).toMatchObject({ contractId: "c-2", codigo: "QA-AUSPICIOS-002", aproboRevision: true });
    expect(ctx.revision.aprobarRevisionCompleta).toHaveBeenCalledTimes(1);
    expect(ctx.revision.revertirRevisionCompleta).not.toHaveBeenCalled();
  });

  it("mismo expediente -> sin cambios, no consulta al SGC", async () => {
    const ctx = escenario(aprobada({ sgcVinculo: { contractId: "c-1", codigo: "X", vinculadoAt: null, vinculadoPor: "sgc", aproboRevision: true } }));
    const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: " c-1 " });
    expect(res.accion).toBe(SGC_VINCULO_ACCIONES.SIN_CAMBIOS);
    expect(ctx.sgc.consultarExpediente).not.toHaveBeenCalled();
    expect(ctx.vinculos.guardar).not.toHaveBeenCalled();
  });

  it("desvincular sin vinculo previo -> sin cambios", async () => {
    const ctx = escenario(solicitud());
    const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: null });
    expect(res.accion).toBe(SGC_VINCULO_ACCIONES.SIN_CAMBIOS);
    expect(ctx.vinculos.guardar).not.toHaveBeenCalled();
  });

  it("si la aprobacion falla se restaura el vinculo anterior y se propaga el error", async () => {
    const ctx = escenario(solicitud(), { aprobarFalla: new Error("fallo al aprobar") });
    await expect(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" })).rejects.toThrow("fallo al aprobar");
    expect(ctx.guardados).toHaveLength(2);
    expect(ctx.guardados[1]?.contractId).toBeNull();
    expect(ctx.fila().sgcVinculo).toBeNull();
  });

  describe("validaciones", () => {
    it("solicitud inexistente -> 404", async () => {
      const ctx = escenario(solicitud());
      vi.mocked(ctx.solicitudes.detalle).mockResolvedValueOnce(null);
      const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" }));
      expect(err.status).toBe(404);
    });

    it("solicitud que no es de auspicios -> 422", async () => {
      const ctx = escenario(solicitud({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA }));
      const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" }));
      expect(err.status).toBe(422);
      expect(err.message).toBe(SGC_VINCULO_MENSAJES.SOLO_AUSPICIOS);
    });

    it("solicitud regular (sin tipo) -> 422", async () => {
      const ctx = escenario(solicitud({ tipo: null }));
      expect((await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" }))).status).toBe(422);
    });

    it("solicitud dada de baja -> 409", async () => {
      const ctx = escenario(solicitud({ flgActivo: false }));
      const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" }));
      expect(err.status).toBe(409);
      expect(err.message).toBe(SGC_VINCULO_MENSAJES.SOLICITUD_DADA_DE_BAJA);
    });

    it("expediente inexistente en el SGC (404) -> 422", async () => {
      const ctx = escenario(solicitud(), { expediente: new SgcApiError("not found", 404) });
      const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-x" }));
      expect(err.status).toBe(422);
      expect(err.message).toBe(SGC_VINCULO_MENSAJES.EXPEDIENTE_NO_ENCONTRADO);
      expect(ctx.vinculos.guardar).not.toHaveBeenCalled();
    });

    it("SGC caido (500) -> 502", async () => {
      const ctx = escenario(solicitud(), { expediente: new SgcApiError("boom", 500) });
      const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" }));
      expect(err.status).toBe(502);
      expect(err.message).toBe(SGC_VINCULO_MENSAJES.SGC_NO_DISPONIBLE);
    });

    it("expediente del SGC sin RUC -> 422", async () => {
      const ctx = escenario(solicitud(), { expediente: expedienteSgc({ counterpartyTaxIdentifier: null }) });
      const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" }));
      expect(err.status).toBe(422);
      expect(err.message).toBe(SGC_VINCULO_MENSAJES.EXPEDIENTE_SIN_RUC);
    });

    it("solicitud sin RUC -> 409", async () => {
      const ctx = escenario(solicitud({ ruc: null }));
      const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" }));
      expect(err.status).toBe(409);
      expect(err.message).toBe(SGC_VINCULO_MENSAJES.SOLICITUD_SIN_RUC);
    });

    it("RUC distinto -> 409 y no vincula", async () => {
      const ctx = escenario(solicitud(), { expediente: expedienteSgc({ counterpartyTaxIdentifier: "20999999999" }) });
      const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" }));
      expect(err.status).toBe(409);
      expect(err.message).toBe(SGC_VINCULO_MENSAJES.RUC_NO_COINCIDE);
      expect(ctx.vinculos.guardar).not.toHaveBeenCalled();
    });

    it("titular del contrato = empresa solicitante: valida contra el RUC de la cuenta", async () => {
      const ctx = escenario(
        solicitud({ contratoTitular: "solicitante", ruc: "20547481675", rucCuenta: RUC }),
      );
      const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" });
      expect(res.accion).toBe(SGC_VINCULO_ACCIONES.VINCULAR);
    });

    it("RUC con formato distinto pero mismo numero -> vincula", async () => {
      const ctx = escenario(solicitud(), { expediente: expedienteSgc({ counterpartyTaxIdentifier: "20100-100100" }) });
      const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" });
      expect(res.accion).toBe(SGC_VINCULO_ACCIONES.VINCULAR);
    });

    it("expediente ya vinculado a otra solicitud -> 409", async () => {
      const ctx = escenario(solicitud(), { ocupadaPor: "otra-solicitud" });
      const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" }));
      expect(err.status).toBe(409);
      expect(err.message).toBe(SGC_VINCULO_MENSAJES.EXPEDIENTE_YA_VINCULADO);
    });
  });
});

describe("SgcVinculoApplicationService desvincular (contractId null)", () => {
  it("quedarse sin vinculo revierte la revision que hizo el vinculo", async () => {
    const ctx = escenario(solicitud());
    await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" });

    const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: null, usuario: "ana.sgc" });
    expect(res.accion).toBe(SGC_VINCULO_ACCIONES.DESVINCULAR);
    expect(res.revirtioRevision).toBe(true);
    expect(res.revisionCompleta).toBe(false);
    expect(res.vinculoSgc).toBeNull();
    expect(ctx.revision.revertirRevisionCompleta).toHaveBeenCalledWith(SOL_ID, "ana.sgc", expect.any(String));
  });

  it("revision hecha en la plataforma (aproboRevision=false): desvincula sin revertir", async () => {
    const ctx = escenario(aprobada({ sgcVinculo: { contractId: "c-1", codigo: "X", vinculadoAt: null, vinculadoPor: "sgc", aproboRevision: false } }));
    const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: null });
    expect(res.revirtioRevision).toBe(false);
    expect(res.revisionCompleta).toBe(true);
    expect(ctx.revision.revertirRevisionCompleta).not.toHaveBeenCalled();
  });

  it("con pagos/facturas -> 409 y no toca el vinculo", async () => {
    const ctx = escenario(aprobada({ sgcVinculo: { contractId: "c-1", codigo: "X", vinculadoAt: null, vinculadoPor: "sgc", aproboRevision: true } }), { movimientos: true });
    const err = await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: null }));
    expect(err.status).toBe(409);
    expect(err.message).toBe(SGC_VINCULO_MENSAJES.DESVINCULAR_CON_MOVIMIENTOS);
    expect(ctx.vinculos.guardar).not.toHaveBeenCalled();
  });

  it("solicitud pagada -> 409", async () => {
    const ctx = escenario(aprobada({
      estadoPago: ESTADOS_PAGO_SOLICITUD.PAGADO,
      sgcVinculo: { contractId: "c-1", codigo: "X", vinculadoAt: null, vinculadoPor: "sgc", aproboRevision: true },
    }));
    expect((await errorDe(ctx.service.vincular({ solicitudId: SOL_ID, contractId: null }))).status).toBe(409);
  });

  it("volver a vincular tras desvincular re-aprueba", async () => {
    const ctx = escenario(solicitud());
    await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" });
    await ctx.service.vincular({ solicitudId: SOL_ID, contractId: null });
    const res = await ctx.service.vincular({ solicitudId: SOL_ID, contractId: "c-1" });
    expect(res.accion).toBe(SGC_VINCULO_ACCIONES.VINCULAR);
    expect(res.aproboRevision).toBe(true);
    expect(res.revisionCompleta).toBe(true);
    expect(ctx.revision.aprobarRevisionCompleta).toHaveBeenCalledTimes(2);
  });
});

describe("SgcVinculoApplicationService consulta del expediente vinculado (API 3)", () => {
  const vinculada = () =>
    aprobada({ sgcVinculo: { contractId: "c-1", codigo: "QA-AUSPICIOS-001", vinculadoAt: new Date("2026-12-07T10:00:00.000Z"), vinculadoPor: "sgc", aproboRevision: true } });

  it("devuelve los datos basicos del expediente (monto en unidades)", async () => {
    const ctx = escenario(vinculada());
    const dto = await ctx.service.expedienteVinculado(SOL_ID);
    expect(ctx.sgc.consultarExpediente).toHaveBeenCalledWith("c-1");
    expect(dto).toMatchObject({ contractId: "c-1", codigo: "QA-AUSPICIOS-001", ruc: RUC, monto: 10_000, vinculadoPor: "sgc" });
    expect(dto.documentos[0]).toMatchObject({ titulo: "Contrato firmado", versionId: "v-1" });
  });

  it("sin vinculo -> 404", async () => {
    const ctx = escenario(solicitud());
    const err = await errorDe(ctx.service.expedienteVinculado(SOL_ID));
    expect(err.status).toBe(404);
    expect(err.message).toBe(SGC_VINCULO_MENSAJES.SIN_VINCULO);
  });

  it("descarga solo versiones del expediente vinculado", async () => {
    const ctx = escenario(vinculada());
    expect(await ctx.service.urlDocumentoVinculado(SOL_ID, "v-1")).toMatchObject({ url: "https://sgc/descarga/v-1" });
    const err = await errorDe(ctx.service.urlDocumentoVinculado(SOL_ID, "v-ajena"));
    expect(err.status).toBe(404);
    expect(ctx.sgc.obtenerUrlDescarga).toHaveBeenCalledTimes(1);
  });
});
