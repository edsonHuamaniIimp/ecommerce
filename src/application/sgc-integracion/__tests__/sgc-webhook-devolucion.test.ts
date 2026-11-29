import { describe, it, expect, vi } from "vitest";
import { SgcWebhookApplicationService } from "../sgc-webhook-service";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { ISgcWebhookRepository } from "@/domain/ports/sgc-webhook-repository";
import type { ISgcRepository } from "@/domain/ports/sgc-repository";
import type { SgcExpedienteEntity, SgcObservacionDocumento, SgcWebhookPayload } from "@/domain/models/sgc";
import {
  SGC_DOCUMENT_CATEGORIES,
  SGC_ESTADO_ENVIO,
  SGC_EVENT_TYPES,
  SGC_LIFECYCLE_STATUSES,
  SGC_MOTIVO_DEVOLUCION_MAX,
  SGC_OBSERVACION_ESTADOS,
  SGC_OBSERVACION_IMPLICITA_PREFIX,
  SGC_STAGES,
} from "@/lib/shared/constants";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/email", () => ({ enviarEmailPlantilla: vi.fn().mockResolvedValue(true) }));

const CONFIG = { enabled: true, areaCode: "EVENTOS", contractTypeCode: "AUSPICIO" };

function expediente(extra: Partial<SgcExpedienteEntity> = {}): SgcExpedienteEntity {
  return {
    id: "exp-1",
    solicitudId: "sol-1",
    code: "STAND-1",
    contractId: "contract-1",
    estadoEnvio: SGC_ESTADO_ENVIO.CREADO,
    stage: SGC_STAGES.INTERNAL_REVIEW,
    lifecycleStatus: null,
    version: 3,
    areaCode: "EVENTOS",
    contractTypeCode: "AUSPICIO",
    subsanacionMotivo: null,
    lastSyncedAt: null,
    lastError: null,
    ...extra,
  };
}

function montar(exp: SgcExpedienteEntity = expediente()) {
  const repo = {
    findEvento: vi.fn().mockResolvedValue(null),
    findEventoPorDelivery: vi.fn().mockResolvedValue(null),
    registrarEvento: vi.fn().mockResolvedValue({}),
    marcarProcesado: vi.fn().mockResolvedValue(undefined),
  } as unknown as ISgcWebhookRepository;
  const sgcRepo = {
    findExpedientePorContractId: vi.fn().mockResolvedValue(exp),
    actualizarExpediente: vi.fn().mockResolvedValue(exp),
  } as unknown as ISgcRepository;
  const solicitudes = {
    detalle: vi.fn().mockResolvedValue({ id: "sol-1", standCode: "836", email: "cliente@example.invalid", userId: "user-1" }),
    crearAlertaReserva: vi.fn().mockResolvedValue(undefined),
  } as unknown as ISolicitudesRepository;
  const svc = new SgcWebhookApplicationService(repo, sgcRepo, CONFIG, solicitudes);
  const cambios = () => vi.mocked(sgcRepo.actualizarExpediente).mock.calls[0]?.[1];
  const alerta = () => vi.mocked(solicitudes.crearAlertaReserva).mock.calls[0]?.[0];
  return { svc, sgcRepo, solicitudes, cambios, alerta };
}

function evento(eventType: string, data: Record<string, unknown>): SgcWebhookPayload {
  return {
    apiVersion: "v1",
    eventId: `evt-${Math.random()}`,
    eventType,
    createdAt: "2026-11-29T15:00:00.000Z",
    resource: { id: "contract-1", type: "contract", code: "STAND-1" },
    data,
  };
}

const contratoAbierto = {
  observationId: "obs-c",
  documentId: "doc-c",
  category: "contract",
  title: "Contrato de separación de stand v1",
  message: "Corrige el contrato «Contrato de separación de stand v1» y vuelve a enviarlo.",
  status: "open",
};

describe("webhook de devolucion SGC: motivo completo (B1)", () => {
  it("guarda un reason de mas de 1.000 caracteres sin cortarlo", async () => {
    const { svc, cambios } = montar();
    const reason = `Corregir el contrato. Comentario: ${"Revisar la vigencia de poder del apoderado. ".repeat(30)}Fin.`;
    expect(reason.length).toBeGreaterThan(1000);
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason, observations: [contratoAbierto] }));
    expect(cambios()?.devolucionMotivo).toBe(reason.trim());
  });

  it("recorta por palabra con «…» solo si supera el maximo", async () => {
    const { svc, cambios } = montar();
    const reason = "palabra ".repeat(SGC_MOTIVO_DEVOLUCION_MAX);
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason, observations: [contratoAbierto] }));
    const guardado = cambios()?.devolucionMotivo ?? "";
    expect(guardado.length).toBeLessThanOrEqual(SGC_MOTIVO_DEVOLUCION_MAX);
    expect(guardado.endsWith("palabra…")).toBe(true);
  });
});

describe("webhook de devolucion SGC: sin observaciones abiertas (B3)", () => {
  it("un rechazo sin observaciones agrega la observacion implicita del contrato", async () => {
    const { svc, cambios } = montar();
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_REJECTED, { reason: "La empresa no cuenta con RUC activo.", observations: [] }));
    const obs = cambios()?.observaciones ?? [];
    expect(obs).toHaveLength(1);
    expect(obs[0]).toEqual(
      expect.objectContaining({
        observationId: `${SGC_OBSERVACION_IMPLICITA_PREFIX}-v3`,
        category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
        status: SGC_OBSERVACION_ESTADOS.OPEN,
        createdAt: "2026-11-29T15:00:00.000Z",
      }),
    );
  });

  it("una devolucion sin observations[] y solo observaciones resueltas tambien la agrega", async () => {
    const previa: SgcObservacionDocumento = { ...contratoAbierto, status: SGC_OBSERVACION_ESTADOS.RESOLVED };
    const { svc, cambios } = montar(expediente({ observaciones: [previa] }));
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Sin marcar documentos." }));
    const obs = cambios()?.observaciones ?? [];
    expect(obs.map((o) => o.status)).toEqual([SGC_OBSERVACION_ESTADOS.RESOLVED, SGC_OBSERVACION_ESTADOS.OPEN]);
    expect(obs[1]?.documentId).toBe("doc-c");
  });

  it("no la agrega si hay observaciones abiertas", async () => {
    const { svc, cambios } = montar();
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "x", observations: [contratoAbierto] }));
    const obs = cambios()?.observaciones ?? [];
    expect(obs).toHaveLength(1);
    expect(obs[0]?.observationId).toBe("obs-c");
  });

  it("no la agrega en una devolucion interna (requiresDocumentChange=false)", async () => {
    const { svc, cambios } = montar();
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Validacion interna.", requiresDocumentChange: false, observations: [] }));
    expect(cambios()?.observaciones).toEqual([]);
    expect(cambios()?.lifecycleStatus).toBeUndefined();
  });

  it("dentro de la misma devolucion reutiliza la implicita previa (id y fecha) y no reavisa", async () => {
    const implicita: SgcObservacionDocumento = {
      observationId: `${SGC_OBSERVACION_IMPLICITA_PREFIX}-v2`,
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      message: "implicita",
      status: SGC_OBSERVACION_ESTADOS.OPEN,
      createdAt: "2026-11-20T10:00:00.000Z",
    };
    const { svc, cambios, solicitudes } = montar(
      expediente({ lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED, observaciones: [implicita], devolucionMotivo: "Mismo motivo" }),
    );
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Mismo motivo" }));
    /* La implicita abierta se conserva tal cual (no se reescribe la lista ni cambia la fecha). */
    expect(cambios()?.observaciones).toBeUndefined();
    expect(vi.mocked(solicitudes.crearAlertaReserva)).not.toHaveBeenCalled();
  });

  it("en una ronda nueva no hereda la fecha de una implicita vieja", async () => {
    const vieja: SgcObservacionDocumento = {
      observationId: `${SGC_OBSERVACION_IMPLICITA_PREFIX}-v2`,
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      message: "implicita",
      status: SGC_OBSERVACION_ESTADOS.OPEN,
      createdAt: "2026-11-20T10:00:00.000Z",
    };
    const { svc, cambios } = montar(expediente({ lifecycleStatus: null, observaciones: [vieja] }));
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_REJECTED, { reason: "Nuevo rechazo." }));
    const abiertas = (cambios()?.observaciones ?? []).filter((o) => o.status === SGC_OBSERVACION_ESTADOS.OPEN);
    expect(abiertas).toEqual([
      expect.objectContaining({ observationId: `${SGC_OBSERVACION_IMPLICITA_PREFIX}-v3`, createdAt: "2026-11-29T15:00:00.000Z" }),
    ]);
  });
});

describe("webhook de devolucion SGC: aviso al cliente (B4)", () => {
  it("nombra cada archivo del grupo y omite las observaciones resueltas", async () => {
    const { svc, alerta } = montar();
    await svc.procesar(
      evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, {
        reason: "Falta enviar: Vigencia de poder del apoderado; DNI del apoderado.",
        observations: [
          { ...contratoAbierto, observationId: "obs-vieja", status: "resolved" },
          {
            observationId: "obs-g",
            title: "Se solicita documentos",
            message: "Falta adjuntar: Se solicita documentos.",
            category: "annex",
            status: "open",
            requiresNewDocument: true,
            pieces: [
              { id: "p1", title: "Vigencia de poder del apoderado", acceptedDocumentId: null },
              { id: "p2", title: "DNI del apoderado", acceptedDocumentId: null },
            ],
          },
        ],
      }),
    );
    expect(alerta()?.datos).toEqual(
      expect.objectContaining({ total: 2, documentos: ["Vigencia de poder del apoderado", "DNI del apoderado"] }),
    );
  });
});
