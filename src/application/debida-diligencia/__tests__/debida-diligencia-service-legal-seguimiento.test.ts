import { describe, expect, it, vi } from "vitest";
import { DebidaDiligenciaApplicationService } from "../debida-diligencia-service";
import type { DdExpedienteEntity } from "@/domain/models/debida-diligencia";
import type { IDebidaDiligenciaRepository } from "@/domain/ports/debida-diligencia-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IDebidaDiligenciaNotificacionPort } from "@/domain/ports/debida-diligencia-notificacion";
import type { IDebidaDiligenciaDocumentoValidator } from "@/domain/ports/debida-diligencia-documento-validator";
import {
  DD_ACCIONES_LEGAL,
  DD_ACCIONES_REVISION,
  DD_DOCUMENTOS,
  DD_ESTADOS,
  DD_ETAPAS_ENVIO,
  DD_HISTORIAL_TIPOS,
  DD_MENSAJES,
  DD_FILTRO_LEGAL_SEGUIMIENTO,
  PERMISSIONS,
} from "@/lib/shared/constants";

vi.mock("@/lib/shared/utils/debida-diligencia", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/shared/utils/debida-diligencia")>();
  return {
    ...original,
    ddUtils: {
      ...original.ddUtils,
      puedeEditar: () => true,
      erroresDeEnvio: () => [],
      documentosFaltantes: () => [],
    },
  };
});

const BANDEJA_VACIA = {
  data: [],
  total: 0,
  page: 1,
  perPage: 20,
  totalPages: 0,
  resumen: {
    total: 0,
    pendientes: 0,
    enRevision: 0,
    observadas: 0,
    aprobadas: 0,
    vencidas: 0,
    rechazadas: 0,
  },
};

function expedienteObservadoPorLegal(decisionLegal: string | null): DdExpedienteEntity {
  return {
    id: "exp-1",
    empresaId: "emp-1",
    codigo: "DD-2026-0493",
    estado: DD_ESTADOS.OBSERVADA,
    decisionLegal,
    emailRepresentante: null,
    documentos: [],
    empresa: { razonSocial: "MS4M S.A.C.", representanteCorreo: null, emailContacto: null, cuentaActiva: true },
  } as unknown as DdExpedienteEntity;
}

function crearServicio(expediente?: DdExpedienteEntity) {
  const repo = {
    listarBandeja: vi.fn().mockResolvedValue(BANDEJA_VACIA),
    findExpedientePorEmpresaEvento: vi.fn().mockResolvedValue(expediente),
    tieneExpedienteImportadoAprobadoVigente: vi.fn().mockResolvedValue(false),
    listarObservaciones: vi.fn().mockResolvedValue([]),
    resolverObservaciones: vi.fn(),
    actualizarEstado: vi.fn().mockImplementation(async (_id: string, data: { estado: string }) => ({
      ...expediente,
      estado: data.estado,
    })),
    registrarAuditoria: vi.fn(),
    registrarHistorial: vi.fn().mockResolvedValue(undefined),
    listarHistorial: vi.fn().mockResolvedValue([]),
    findExpedientePorId: vi.fn().mockResolvedValue(expediente),
    iniciarRevisionSiRecibida: vi.fn().mockResolvedValue(true),
    crearObservaciones: vi.fn().mockResolvedValue(undefined),
    resolverDocumentos: vi.fn().mockResolvedValue(undefined),
  } as unknown as IDebidaDiligenciaRepository;
  const authRepo = {
    findEmpresaIdDeUsuario: vi.fn().mockResolvedValue("emp-1"),
  } as unknown as IAuthRepository;
  const notificaciones = {
    notificarLegal: vi.fn().mockResolvedValue(undefined),
    notificarReenvioLogistica: vi.fn().mockResolvedValue(undefined),
    expedienteRecibido: vi.fn().mockResolvedValue(undefined),
  } as unknown as IDebidaDiligenciaNotificacionPort;
  const validator = {
    validarDocumento: vi.fn().mockResolvedValue(undefined),
  } as unknown as IDebidaDiligenciaDocumentoValidator;
  const servicio = new DebidaDiligenciaApplicationService(repo, authRepo, notificaciones, validator);
  return { servicio, repo, notificaciones };
}

describe("bandejaLegal - seguimiento", () => {
  it("consulta revision legal y observados por Legal en una sola bandeja", async () => {
    const { servicio, repo } = crearServicio();
    await servicio.bandejaLegal(
      { page: 1, perPage: 20 },
      { email: "legal@iimp.org.pe", roles: [], permissions: [PERMISSIONS.DD_LEGAL], eventoId: "evento-1" },
    );
    expect(repo.listarBandeja).toHaveBeenCalledWith(
      expect.objectContaining({ estado: DD_FILTRO_LEGAL_SEGUIMIENTO, eventoId: "evento-1" }),
    );
  });

  it("exige el permiso de Legal", async () => {
    const { servicio } = crearServicio();
    await expect(
      servicio.bandejaLegal(
        { page: 1, perPage: 20 },
        { email: "otro@iimp.org.pe", roles: [], permissions: [], eventoId: "evento-1" },
      ),
    ).rejects.toThrow();
  });
});

describe("enviar - subsanacion de observacion legal", () => {
  const sesionCliente = {
    email: "cliente@empresa.pe",
    roles: [],
    permissions: [PERMISSIONS.DD_FORMULARIO],
    eventoId: "evento-1",
  };

  it("vuelve a revision legal con la respuesta del cliente y alerta a Legal como reenvio", async () => {
    const { servicio, repo, notificaciones } = crearServicio(
      expedienteObservadoPorLegal(DD_ACCIONES_LEGAL.OBSERVAR),
    );
    await servicio.enviar(sesionCliente, { respuestaLegal: "  Adjunto la vigencia de poderes.  " });
    expect(repo.actualizarEstado).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({
        estado: DD_ESTADOS.EN_LEGAL,
        respuestaLegalCliente: "Adjunto la vigencia de poderes.",
        fechaRespuestaLegal: expect.anything(),
      }),
    );
    expect(repo.registrarHistorial).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({
        tipo: DD_HISTORIAL_TIPOS.RESPUESTA_LEGAL,
        detalle: "Adjunto la vigencia de poderes.",
      }),
    );
    expect(notificaciones.notificarLegal).toHaveBeenCalledWith(
      expect.objectContaining({
        codigo: "DD-2026-0493",
        reenvio: true,
        motivo: "Adjunto la vigencia de poderes.",
      }),
    );
    expect(notificaciones.notificarReenvioLogistica).not.toHaveBeenCalled();
  });

  it("exige la respuesta del cliente cuando Legal pidio DD reforzada", async () => {
    const { servicio, repo, notificaciones } = crearServicio(
      expedienteObservadoPorLegal(DD_ACCIONES_LEGAL.OBSERVAR),
    );
    await expect(servicio.enviar(sesionCliente, { respuestaLegal: "   " })).rejects.toMatchObject({
      status: 400,
      message: DD_MENSAJES.LEGAL_RESPUESTA_OBLIGATORIA,
    });
    expect(repo.actualizarEstado).not.toHaveBeenCalled();
    expect(notificaciones.notificarLegal).not.toHaveBeenCalled();
  });

  it("el primer envio queda en Documentacion recibida (no en revision)", async () => {
    const { servicio, repo, notificaciones } = crearServicio({ ...expedienteObservadoPorLegal(null), estado: DD_ESTADOS.BORRADOR, emailRepresentante: "rep@example.com" } as DdExpedienteEntity);
    await servicio.enviar(sesionCliente);
    expect(repo.actualizarEstado).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ estado: DD_ESTADOS.DOCUMENTACION_RECIBIDA }),
    );
    expect(repo.registrarHistorial).toHaveBeenCalledWith("exp-1", expect.objectContaining({ titulo: "Documentación recibida" }));
    expect(notificaciones.expedienteRecibido).toHaveBeenCalledWith(expect.objectContaining({ etapa: DD_ETAPAS_ENVIO.RECIBIDA }));
  });

  it("no alerta a Legal cuando la observacion no fue de Legal", async () => {
    const { servicio, repo, notificaciones } = crearServicio(expedienteObservadoPorLegal(null));
    await servicio.enviar(sesionCliente);
    expect(repo.actualizarEstado).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ estado: DD_ESTADOS.EN_REVISION }),
    );
    expect(notificaciones.notificarLegal).not.toHaveBeenCalled();
  });
});

describe("Documentacion recibida - SIG puede observar en la primera revision", () => {
  const recibida = () =>
    ({ ...expedienteObservadoPorLegal(null), estado: DD_ESTADOS.DOCUMENTACION_RECIBIDA }) as DdExpedienteEntity;
  const sig = { email: "sig@iimp.org.pe", roles: [], permissions: [PERMISSIONS.DD_REVISION], eventoId: "evento-1" };

  it("revisar: rechaza aprobar o derivar a Legal sin iniciar la revision", async () => {
    const { servicio, repo } = crearServicio(recibida());
    for (const accion of [DD_ACCIONES_REVISION.APROBAR, DD_ACCIONES_REVISION.RECHAZAR]) {
      await expect(servicio.revisar({ expedienteId: "exp-1", accion } as never, sig)).rejects.toMatchObject({
        status: 409,
        message: DD_MENSAJES.REVISION_NO_INICIADA_DECISION,
      });
    }
    expect(repo.actualizarEstado).not.toHaveBeenCalled();
    expect(repo.iniciarRevisionSiRecibida).not.toHaveBeenCalled();
  });

  it("revisar: observar inicia la revision y deja la DD observada", async () => {
    const { servicio, repo } = crearServicio(recibida());
    await servicio.revisar(
      {
        expedienteId: "exp-1",
        accion: DD_ACCIONES_REVISION.OBSERVAR,
        motivo: "La ficha RUC no es legible.",
        documentosObservados: [DD_DOCUMENTOS.FICHA_RUC],
        observaciones: [],
      } as never,
      sig,
    );
    expect(repo.iniciarRevisionSiRecibida).toHaveBeenCalledWith("exp-1", sig.email, expect.stringContaining("DOCUMENTACIÓN OBSERVADA"));
    expect(repo.actualizarEstado).toHaveBeenCalledWith("exp-1", expect.objectContaining({ estado: DD_ESTADOS.OBSERVADA }));
  });

  it("revisar: sin cuenta activa de la empresa no se puede observar ni se inicia la revision", async () => {
    const sinCuenta = { ...recibida(), empresa: { ...recibida().empresa, cuentaActiva: false } } as DdExpedienteEntity;
    const { servicio, repo } = crearServicio(sinCuenta);
    await expect(
      servicio.revisar(
        {
          expedienteId: "exp-1",
          accion: DD_ACCIONES_REVISION.OBSERVAR,
          motivo: "La ficha RUC no es legible.",
          documentosObservados: [DD_DOCUMENTOS.FICHA_RUC],
          observaciones: [],
        } as never,
        sig,
      ),
    ).rejects.toMatchObject({ status: 409, message: DD_MENSAJES.OBSERVAR_SIN_CUENTA_CLIENTE });
    expect(repo.iniciarRevisionSiRecibida).not.toHaveBeenCalled();
    expect(repo.actualizarEstado).not.toHaveBeenCalled();
  });

  it("conclusion final: DOCUMENTACION OBSERVADA inicia la revision y observa", async () => {
    const { servicio, repo } = crearServicio(recibida());
    await servicio.observarDocumentacionFinal(
      {
        expedienteId: "exp-1",
        motivo: "La ficha RUC no es legible.",
        documentosObservados: [DD_DOCUMENTOS.FICHA_RUC],
      },
      sig,
    );
    expect(repo.iniciarRevisionSiRecibida).toHaveBeenCalledWith("exp-1", sig.email, expect.stringContaining("DOCUMENTACIÓN OBSERVADA"));
    expect(vi.mocked(repo.iniciarRevisionSiRecibida).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(repo.actualizarEstado).mock.invocationCallOrder[0] ?? 0,
    );
    expect(repo.actualizarEstado).toHaveBeenCalledWith("exp-1", expect.objectContaining({ estado: DD_ESTADOS.OBSERVADA }));
  });
});
