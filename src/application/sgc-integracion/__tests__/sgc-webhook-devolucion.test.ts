import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { SgcWebhookApplicationService, type SgcSincronizadorExpediente } from "../sgc-webhook-service";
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
  SGC_OBSERVACION_IMPLICITA_MENSAJE_RECHAZO,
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

/* Los eventos se generan a las 15:00; se reciben un minuto despues (no estan atrasados). */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-29T15:01:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

function montar(exp: SgcExpedienteEntity = expediente(), sincronizador?: SgcSincronizadorExpediente) {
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
    detalle: vi.fn().mockResolvedValue({ id: "sol-1", standCode: "836", email: "cliente@example.invalid", userId: "user-1", docsAdjuntos: [] }),
    crearAlertaReserva: vi.fn().mockResolvedValue(undefined),
  } as unknown as ISolicitudesRepository;
  const svc = new SgcWebhookApplicationService(repo, sgcRepo, CONFIG, solicitudes, undefined, undefined, undefined, sincronizador);
  const cambios = () => vi.mocked(sgcRepo.actualizarExpediente).mock.calls[0]?.[1];
  const alerta = () => vi.mocked(solicitudes.crearAlertaReserva).mock.calls[0]?.[0];
  return { svc, repo, sgcRepo, solicitudes, cambios, alerta };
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
        /* Un rechazo no se describe como devolucion ante el cliente. */
        message: SGC_OBSERVACION_IMPLICITA_MENSAJE_RECHAZO,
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

describe("webhook atrasado del SGC (25-nov: 215 avisos con hasta 13 dias de atraso)", () => {
  const atrasado = (eventType: string, data: Record<string, unknown>): SgcWebhookPayload => ({
    ...evento(eventType, data),
    createdAt: "2026-11-12T16:55:48.000Z",
  });
  const sincronizadorCon = (lifecycleStatus: string | null) => ({
    consultarExpediente: vi.fn().mockResolvedValue({ contractId: "contract-1", lifecycleStatus, stage: SGC_STAGES.APPROVAL, documents: [] }),
  }) as unknown as SgcSincronizadorExpediente;

  it("una devolucion vieja de un tramite ya finalizado no observa ni avisa: reconcilia con el GET", async () => {
    const sincronizador = sincronizadorCon(SGC_LIFECYCLE_STATUSES.FINALIZED);
    const { svc, sgcRepo, alerta } = montar(expediente({ lifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED }), sincronizador);
    const r = await svc.procesar(atrasado(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Adjuntar vigencia.", observations: [contratoAbierto] }));
    expect(r).toEqual({ recibido: true, duplicado: false });
    expect(sincronizador.consultarExpediente).toHaveBeenCalledWith("sol-1");
    expect(sgcRepo.actualizarExpediente).not.toHaveBeenCalled();
    expect(alerta()).toBeUndefined();
  });

  it("sin GET disponible no aplica el evento y deja el error en el inbox", async () => {
    const sincronizador = { consultarExpediente: vi.fn().mockResolvedValue(null) } as unknown as SgcSincronizadorExpediente;
    const { svc, repo, sgcRepo, alerta } = montar(expediente(), sincronizador);
    await svc.procesar(atrasado(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Adjuntar vigencia.", observations: [contratoAbierto] }));
    expect(sgcRepo.actualizarExpediente).not.toHaveBeenCalled();
    expect(alerta()).toBeUndefined();
    expect(vi.mocked(repo.marcarProcesado).mock.calls[0]?.[1]).toMatch(/atrasado/i);
  });

  it("un rechazo atrasado que sigue vigente conserva su motivo (el GET no lo trae)", async () => {
    const { svc, cambios } = montar(expediente(), sincronizadorCon(SGC_LIFECYCLE_STATUSES.REJECTED));
    await svc.procesar(atrasado(SGC_EVENT_TYPES.WORKFLOW_REJECTED, { reason: "La empresa no cuenta con RUC activo." }));
    expect(cambios()).toEqual({ devolucionMotivo: "La empresa no cuenta con RUC activo." });
  });

  it("un rechazo atrasado ya superado no pisa el motivo", async () => {
    const { svc, sgcRepo } = montar(expediente(), sincronizadorCon(SGC_LIFECYCLE_STATUSES.ACTIVE));
    await svc.procesar(atrasado(SGC_EVENT_TYPES.WORKFLOW_REJECTED, { reason: "Motivo viejo." }));
    expect(sgcRepo.actualizarExpediente).not.toHaveBeenCalled();
  });

  it("un evento reciente se aplica como siempre aunque haya sincronizador", async () => {
    const sincronizador = sincronizadorCon(SGC_LIFECYCLE_STATUSES.OBSERVED);
    const { svc, cambios } = montar(expediente(), sincronizador);
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Adjuntar vigencia.", observations: [contratoAbierto] }));
    expect(sincronizador.consultarExpediente).not.toHaveBeenCalled();
    expect(cambios()?.lifecycleStatus).toBe(SGC_LIFECYCLE_STATUSES.OBSERVED);
  });
});

describe("webhook: eventos cuyo estado lo decide el GET del expediente", () => {
  const sincronizadorCon = (lifecycleStatus: string | null) => ({
    consultarExpediente: vi.fn().mockResolvedValue({ contractId: "contract-1", lifecycleStatus, stage: SGC_STAGES.INTERNAL_REVIEW, documents: [] }),
  }) as unknown as SgcSincronizadorExpediente;

  it("workflow.started (p. ej. «Aceptar lo recibido») no aplica el aviso: delega el estado al GET", async () => {
    const sincronizador = sincronizadorCon("legal-review");
    const { svc, sgcRepo, alerta } = montar(expediente({ lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED, observaciones: [contratoAbierto as SgcObservacionDocumento] }), sincronizador);
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_STARTED, { round: 2, acceptedWithMissing: true }));
    expect(sincronizador.consultarExpediente).toHaveBeenCalledWith("sol-1");
    expect(sgcRepo.actualizarExpediente).not.toHaveBeenCalled();
    expect(alerta()).toBeUndefined();
  });

  it("una devolucion con el tramite ya aprobado (retroceso administrativo) no observa ni avisa: manda el GET", async () => {
    const sincronizador = sincronizadorCon("management-review");
    const { svc, sgcRepo, alerta } = montar(expediente({ lifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED }), sincronizador);
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Corrección administrativa: la aprobación de Gerencia no era válida.", requiresDocumentChange: false, observations: [] }));
    expect(sincronizador.consultarExpediente).toHaveBeenCalledWith("sol-1");
    expect(sgcRepo.actualizarExpediente).not.toHaveBeenCalled();
    expect(alerta()).toBeUndefined();
  });

  it("una devolucion durante la revision se sigue aplicando desde el aviso", async () => {
    const sincronizador = sincronizadorCon(SGC_LIFECYCLE_STATUSES.OBSERVED);
    const { svc, cambios } = montar(expediente(), sincronizador);
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Adjuntar vigencia.", observations: [contratoAbierto] }));
    expect(sincronizador.consultarExpediente).not.toHaveBeenCalled();
    expect(cambios()?.lifecycleStatus).toBe(SGC_LIFECYCLE_STATUSES.OBSERVED);
  });

  it("workflow.completed con finalization aprueba igual que workflow.approved", async () => {
    const { svc, cambios } = montar(expediente());
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_COMPLETED, { finalization: "finalized", round: 1 }));
    expect(cambios()?.lifecycleStatus).toBe(SGC_LIFECYCLE_STATUSES.FINALIZED);
  });

  it("una aprobacion intermedia (sin finalization) no finaliza: manda el GET", async () => {
    const sincronizador = sincronizadorCon("management-review");
    const { svc, sgcRepo } = montar(expediente(), sincronizador);
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_APPROVED, { round: 1, step: "legal-review" }));
    expect(sincronizador.consultarExpediente).toHaveBeenCalled();
    expect(sgcRepo.actualizarExpediente).not.toHaveBeenCalled();
  });
});

describe("webhook: aviso de rechazo (D8)", () => {
  it("un rechazo avisa con la plantilla de rechazo y el motivo, no como documentos observados", async () => {
    const { svc, alerta } = montar();
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_REJECTED, { reason: "Se rechaza: la empresa no cuenta con RUC activo.", round: 1 }));
    expect(alerta()?.clave).toBe("sgc-rechazado");
    expect(alerta()?.datos).toEqual(expect.objectContaining({ motivo: "Se rechaza: la empresa no cuenta con RUC activo." }));
  });
  it("una devolucion sigue usando la plantilla de documentos observados", async () => {
    const { svc, alerta } = montar();
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Adjuntar vigencia.", observations: [contratoAbierto] }));
    expect(alerta()?.clave).toBe("documentos-observados");
  });
});

describe("webhook con estado desde el GET: casos de la revision independiente", () => {
  const sincronizadorCon = (lifecycleStatus: string | null) => ({
    consultarExpediente: vi.fn().mockResolvedValue({ contractId: "contract-1", lifecycleStatus, stage: SGC_STAGES.APPROVAL, documents: [] }),
  }) as unknown as SgcSincronizadorExpediente;
  const sinGet = () => ({ consultarExpediente: vi.fn().mockResolvedValue(null) }) as unknown as SgcSincronizadorExpediente;
  type ConAprobacion = { notificarAprobacion: (solicitudId: string) => Promise<void> };
  const espiaAprobacion = () =>
    vi.spyOn(SgcWebhookApplicationService.prototype as unknown as ConAprobacion, "notificarAprobacion").mockResolvedValue(undefined);
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["workflow.started", SGC_EVENT_TYPES.WORKFLOW_STARTED, {}, null],
    ["returned sobre aprobado", SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Corrección administrativa", requiresDocumentChange: false, observations: [] }, SGC_LIFECYCLE_STATUSES.FINALIZED],
    ["approved sin finalization", SGC_EVENT_TYPES.WORKFLOW_APPROVED, { round: 1 }, null],
  ])("si el GET no responde (%s) no cambia nada y deja el error en el inbox", async (_n, tipo, data, lifecycle) => {
    const { svc, repo, sgcRepo, alerta } = montar(expediente({ lifecycleStatus: lifecycle }), sinGet());
    await svc.procesar(evento(tipo, data));
    expect(sgcRepo.actualizarExpediente).not.toHaveBeenCalled();
    expect(alerta()).toBeUndefined();
    expect(vi.mocked(repo.marcarProcesado).mock.calls[0]?.[1]).toMatch(/GET del expediente no respondio/);
  });

  it("con bypass admin (Vigente local), una devolucion no lo revierte desde el aviso", async () => {
    const sincronizador = sincronizadorCon("legal-review");
    const { svc, sgcRepo, alerta } = montar(expediente({ lifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE, bypassAprobado: true }), sincronizador);
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Adjuntar vigencia.", observations: [contratoAbierto] }));
    expect(sincronizador.consultarExpediente).toHaveBeenCalled();
    expect(sgcRepo.actualizarExpediente).not.toHaveBeenCalled();
    expect(alerta()).toBeUndefined();
  });

  it("un retroceso sobre un tramite aprobado no toca la orden de pago", async () => {
    const { svc, solicitudes } = montar(expediente({ lifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE }), sincronizadorCon("management-review"));
    const marcarOrdenPago = vi.fn();
    (solicitudes as unknown as { marcarOrdenPago: typeof marcarOrdenPago }).marcarOrdenPago = marcarOrdenPago;
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_RETURNED, { reason: "Corrección administrativa", requiresDocumentChange: false, observations: [] }));
    expect(marcarOrdenPago).not.toHaveBeenCalled();
  });

  it("una aprobacion que el GET confirma envia el correo de aprobacion una sola vez", async () => {
    const espia = espiaAprobacion();
    const { svc } = montar(expediente(), sincronizadorCon(SGC_LIFECYCLE_STATUSES.FINALIZED));
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_COMPLETED, { round: 1 }));
    expect(espia).toHaveBeenCalledTimes(1);
    expect(espia).toHaveBeenCalledWith("sol-1");
  });

  it("si el GET no confirma la aprobacion (intermedia) no se envia correo", async () => {
    const espia = espiaAprobacion();
    const { svc } = montar(expediente(), sincronizadorCon("management-review"));
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_APPROVED, { round: 1 }));
    expect(espia).not.toHaveBeenCalled();
  });

  it("con bypass admin no se reenvia el correo aunque el GET ya este aprobado", async () => {
    const espia = espiaAprobacion();
    const { svc } = montar(expediente({ lifecycleStatus: null, bypassAprobado: true }), sincronizadorCon(SGC_LIFECYCLE_STATUSES.ACTIVE));
    await svc.procesar(evento(SGC_EVENT_TYPES.WORKFLOW_STARTED, {}));
    expect(espia).not.toHaveBeenCalled();
  });
});
