import { describe, expect, it, vi } from "vitest";
import { DebidaDiligenciaApplicationService } from "../debida-diligencia-service";
import type { DdExpedienteEntity, DdHistorialEventoEntity } from "@/domain/models/debida-diligencia";
import type { IDebidaDiligenciaRepository } from "@/domain/ports/debida-diligencia-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IDebidaDiligenciaNotificacionPort } from "@/domain/ports/debida-diligencia-notificacion";
import type { IDebidaDiligenciaDocumentoValidator } from "@/domain/ports/debida-diligencia-documento-validator";
import {
  DD_ESTADOS,
  DD_HISTORIAL_TIPOS,
  PERMISSIONS,
} from "@/lib/shared/constants";

const EXPEDIENTE = {
  id: "exp-1",
  empresaId: "emp-1",
  codigo: "DD-2026-0001",
  estado: DD_ESTADOS.APROBADA,
  decisionLegal: null,
  creadoPor: "cliente@empresa.pe",
  revisadoPor: "logistica@iimp.org.pe",
  derivadoLegalPor: null,
  legalRevisor: null,
  fechaEnvio: new Date("2026-01-10T10:00:00Z"),
  fechaDerivacionLegal: null,
  fechaLegal: null,
  fechaAprobacion: new Date("2026-01-20T10:00:00Z"),
  fechaRechazo: null,
  motivoLegal: null,
  motivoRechazo: null,
} as unknown as DdExpedienteEntity;

function crearServicio(
  eventos: DdHistorialEventoEntity[] = [],
  expediente: DdExpedienteEntity = EXPEDIENTE,
) {
  const repo = {
    findExpedientePorId: vi.fn().mockResolvedValue(expediente),
    listarHistorial: vi.fn().mockResolvedValue(eventos),
    listarObservaciones: vi.fn().mockResolvedValue([]),
  } as unknown as IDebidaDiligenciaRepository;
  return {
    repo,
    servicio: new DebidaDiligenciaApplicationService(
      repo,
      {} as IAuthRepository,
      {} as IDebidaDiligenciaNotificacionPort,
      {} as IDebidaDiligenciaDocumentoValidator,
    ),
  };
}

const session = {
  email: "logistica@iimp.org.pe",
  roles: [],
  permissions: [PERMISSIONS.DD_VER],
};

describe("historial", () => {
  it("devuelve los eventos persistidos y las observaciones", async () => {
    const evento: DdHistorialEventoEntity = {
      id: "evento-1",
      tipo: DD_HISTORIAL_TIPOS.APROBACION,
      area: null,
      estado: DD_ESTADOS.APROBADA,
      titulo: "Debida diligencia aprobada",
      detalle: null,
      actor: "logistica@iimp.org.pe",
      metadata: null,
      createdAt: new Date("2026-02-01T10:00:00Z"),
    };
    const { servicio } = crearServicio([evento]);

    const resultado = await servicio.historial("exp-1", session);

    expect(resultado.eventos).toEqual([evento]);
    expect(resultado.observaciones).toEqual([]);
  });

  it("reconstruye hitos cuando el expediente es anterior al historial", async () => {
    const { servicio } = crearServicio([]);

    const resultado = await servicio.historial("exp-1", session);

    expect(resultado.eventos.map((evento) => evento.tipo)).toEqual([
      DD_HISTORIAL_TIPOS.ENVIO,
      DD_HISTORIAL_TIPOS.APROBACION,
    ]);
    expect(resultado.eventos.every((evento) => evento.metadata?.historico === true)).toBe(true);
  });

  it("muestra la revisión SIG y la fecha de cese de una DD importada", async () => {
    const importado = {
      ...EXPEDIENTE,
      origen: "importado",
      estadoOrigen: "APTO",
      fechaEnvio: new Date("2026-01-10T10:00:00Z"),
      fechaRevision: new Date("2026-01-20T10:00:00Z"),
      fechaAprobacion: new Date("2026-01-20T10:00:00Z"),
      fechaVencimiento: new Date("2026-07-20T10:00:00Z"),
    } as unknown as DdExpedienteEntity;
    const { servicio } = crearServicio([], importado);

    const resultado = await servicio.historial("exp-1", session);

    expect(resultado.eventos.map((evento) => evento.tipo)).toEqual([
      DD_HISTORIAL_TIPOS.ENVIO,
      DD_HISTORIAL_TIPOS.FIN_DD,
    ]);
    expect(resultado.eventos[1]?.detalle).toContain("Fecha de cese");
  });

  describe("comentario interno de Legal", () => {
    const eventos: DdHistorialEventoEntity[] = [
      {
        id: "evento-observado",
        tipo: DD_HISTORIAL_TIPOS.LEGAL_OBSERVADO,
        area: "legal",
        estado: DD_ESTADOS.EN_LEGAL,
        titulo: "Observado por Legal",
        detalle: "Pendiente de la decisión de Gerencia.",
        actor: "legal@iimp.org.pe",
        metadata: { decisionLegal: "rechazar", comentarioInterno: "Escalar a Gerencia" },
        createdAt: new Date("2026-02-01T10:00:00Z"),
      },
      {
        id: "evento-conforme",
        tipo: DD_HISTORIAL_TIPOS.LEGAL_CONFORME,
        area: "legal",
        estado: DD_ESTADOS.EN_REVISION,
        titulo: "Conforme por decisión de Gerencia",
        detalle: null,
        actor: "legal@iimp.org.pe",
        metadata: { decisionLegal: "conforme", gerencia: true, comentarioInterno: "Aprobado en comité" },
        createdAt: new Date("2026-02-02T10:00:00Z"),
      },
    ];

    it("Legal y Logística ven el Observado y el comentario interno", async () => {
      for (const permiso of [PERMISSIONS.DD_LEGAL, PERMISSIONS.DD_REVISION]) {
        const { servicio } = crearServicio(eventos);
        const resultado = await servicio.historial("exp-1", { ...session, permissions: [permiso] });
        expect(resultado.eventos).toEqual(eventos);
      }
    });

    it("otros perfiles no ven el Observado ni el comentario interno", async () => {
      const { servicio } = crearServicio(eventos);

      const resultado = await servicio.historial("exp-1", session);

      expect(resultado.eventos.map((evento) => evento.id)).toEqual(["evento-conforme"]);
      expect(resultado.eventos[0]?.metadata).toEqual({ decisionLegal: "conforme", gerencia: true });
    });
  });
});
