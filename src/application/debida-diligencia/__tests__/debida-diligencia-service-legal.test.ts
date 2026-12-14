import { describe, expect, it, vi } from "vitest";
import { DebidaDiligenciaApplicationService } from "../debida-diligencia-service";
import type { DdExpedienteEntity } from "@/domain/models/debida-diligencia";
import type { IDebidaDiligenciaRepository } from "@/domain/ports/debida-diligencia-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IDebidaDiligenciaNotificacionPort } from "@/domain/ports/debida-diligencia-notificacion";
import type { IDebidaDiligenciaDocumentoValidator } from "@/domain/ports/debida-diligencia-documento-validator";
import {
  DD_ACCION_LEGAL_LABELS,
  DD_ACCIONES_LEGAL,
  DD_ACCIONES_REVISION,
  DD_LEGAL_NO_APTO_LABEL,
  DD_ESTADOS,
  DD_DOCUMENTOS,
  DD_HISTORIAL_TIPOS,
  DD_MENSAJES,
  DD_REPUTACION_ESTADOS,
  DD_REPUTACION_RESULTADOS,
  DD_MATRIZ_CONCLUSIONES_COMPLIANCE,
  DD_MATRIZ_RESULTADOS_FINALES,
  PERMISSIONS,
} from "@/lib/shared/constants";

const EXPEDIENTE = {
  id: "exp-1",
  codigo: "DD-2026-0001",
  estado: DD_ESTADOS.EN_LEGAL,
  emailRepresentante: "contacto@yura.pe",
  motivoRechazo: "Documentación inconsistente",
  empresa: {
    razonSocial: "YURA S.A.",
    representanteCorreo: null,
    emailContacto: null,
  },
  fechaVencimiento: null,
} as unknown as DdExpedienteEntity;

function crearServicio() {
  const repo = {
    findExpedientePorId: vi.fn().mockResolvedValue(EXPEDIENTE),
    resolverDocumentos: vi.fn(),
    resolverObservaciones: vi.fn(),
    crearObservaciones: vi.fn(),
    listarObservaciones: vi.fn().mockResolvedValue([]),
    actualizarEstado: vi.fn(),
    actualizarLegalMatriz: vi.fn(),
    registrarAuditoria: vi.fn(),
    registrarHistorial: vi.fn().mockResolvedValue(undefined),
    listarHistorial: vi.fn().mockResolvedValue([]),
    idFilaEmpresaMatriz: vi.fn().mockResolvedValue("fila-1"),
  } as unknown as IDebidaDiligenciaRepository;
  const notificaciones = {
    expedienteAprobado: vi.fn(),
    expedienteRechazado: vi.fn(),
    expedienteObservado: vi.fn(),
    notificarLegalResuelto: vi.fn().mockResolvedValue(undefined),
  } as unknown as IDebidaDiligenciaNotificacionPort;
  const documentoValidator = {
    validarInformeLegal: vi.fn(),
  } as unknown as IDebidaDiligenciaDocumentoValidator;
  const servicio = new DebidaDiligenciaApplicationService(
    repo,
    {} as IAuthRepository,
    notificaciones,
    documentoValidator,
  );
  return { servicio, repo, notificaciones, documentoValidator };
}

const session = {
  email: "legal@iimp.org.pe",
  roles: [],
  permissions: [PERMISSIONS.DD_LEGAL],
};

const resolucionBase = {
  expedienteId: "exp-1",
  motivo: "Informe legal",
  informeLegalNombre: "informe.pdf",
  informeLegalUrl: "/uploads/informe.pdf",
};

describe("revisar - aprobación de Logística", () => {
  it("envía el correo de aprobación al cliente", async () => {
    const { servicio, repo, notificaciones } = crearServicio();
    (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.EN_REVISION,
      reputacion: [
        {
          nombreARevisar: "YURA S.A.",
          estado: DD_REPUTACION_ESTADOS.SIN_HALLAZGOS,
          resultado: DD_REPUTACION_RESULTADOS.SIN_HALLAZGOS,
        },
      ],
    });
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.APROBADA,
      fechaVencimiento: new Date("2027-04-18"),
    });

    await servicio.revisar(
      {
        expedienteId: "exp-1",
        accion: DD_ACCIONES_REVISION.APROBAR,
        motivo: null,
        documentosObservados: [],
        observaciones: [],
        derivarComunicaciones: false,
      },
      {
        email: "logistica@iimp.org.pe",
        roles: [],
        permissions: [PERMISSIONS.DD_REVISION],
      },
    );

    expect(notificaciones.expedienteAprobado).toHaveBeenCalledWith(
      expect.objectContaining({ codigo: "DD-2026-0001" }),
    );
    expect(repo.registrarHistorial).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ tipo: DD_HISTORIAL_TIPOS.APROBACION }),
    );
  });

  it("bloquea la aprobación si Comunicaciones sigue pendiente", async () => {
    const { servicio, repo } = crearServicio();
    (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.EN_REVISION,
      reputacion: [
        {
          nombreARevisar: "YURA S.A.",
          estado: DD_REPUTACION_ESTADOS.POR_REVISAR,
          resultado: null,
        },
      ],
    });

    await expect(
      servicio.revisar(
        {
          expedienteId: "exp-1",
          accion: DD_ACCIONES_REVISION.APROBAR,
          motivo: null,
          documentosObservados: [],
          observaciones: [],
          derivarComunicaciones: false,
        },
        {
          email: "logistica@iimp.org.pe",
          roles: [],
          permissions: [PERMISSIONS.DD_REVISION],
        },
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe("aprobarDesdeMatriz", () => {
  it("transiciona el expediente a aprobada sin exigir casos legacy de Comunicaciones", async () => {
    const { servicio, repo } = crearServicio();
    (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.EN_REVISION,
      reputacion: [],
    });
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.APROBADA,
      fechaVencimiento: new Date("2027-04-18"),
    });

    await servicio.aprobarDesdeMatriz("exp-1", {
      email: "logistica@iimp.org.pe",
      roles: [],
      permissions: [PERMISSIONS.DD_REVISION],
    });

    expect(repo.actualizarEstado).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ estado: DD_ESTADOS.APROBADA }),
    );
    expect(repo.registrarHistorial).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ tipo: DD_HISTORIAL_TIPOS.APROBACION }),
    );
  });

  it.each([
    ["espera la respuesta del cliente a Requiere DD reforzada", DD_ESTADOS.OBSERVADA, DD_ACCIONES_LEGAL.OBSERVAR],
    ["tiene el Observado pendiente de Gerencia", DD_ESTADOS.EN_LEGAL, DD_ACCIONES_LEGAL.RECHAZAR],
    ["revisa el expediente", DD_ESTADOS.EN_LEGAL, null],
  ])("no aprueba la DD mientras Legal %s", async (_caso, estado, decisionLegal) => {
    const { servicio, repo } = crearServicio();
    (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado,
      decisionLegal,
      reputacion: [],
    });

    await expect(
      servicio.aprobarDesdeMatriz("exp-1", {
        email: "logistica@iimp.org.pe",
        roles: [],
        permissions: [PERMISSIONS.DD_REVISION],
      }),
    ).rejects.toMatchObject({ status: 409, message: DD_MENSAJES.APTO_LEGAL_PENDIENTE });
    expect(repo.actualizarEstado).not.toHaveBeenCalled();
    expect(repo.resolverDocumentos).not.toHaveBeenCalled();
  });

  it("con un SIG observado (sin Legal) sigue aprobando desde la matriz", async () => {
    const { servicio, repo } = crearServicio();
    (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.OBSERVADA,
      decisionLegal: DD_ACCIONES_LEGAL.CONFORME,
      reputacion: [],
    });
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.APROBADA,
      fechaVencimiento: new Date("2027-04-18"),
    });

    await servicio.aprobarDesdeMatriz("exp-1", {
      email: "logistica@iimp.org.pe",
      roles: [],
      permissions: [PERMISSIONS.DD_REVISION],
    });

    expect(repo.actualizarEstado).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ estado: DD_ESTADOS.APROBADA }),
    );
  });
});

describe("resolverLegal - aviso a SIG al terminar la etapa de Legal", () => {
  const OBSERVADO_POR_LEGAL = {
    ...EXPEDIENTE,
    decisionLegal: DD_ACCIONES_LEGAL.RECHAZAR,
    motivoLegal: "Vínculo con PEP sin sustento",
  } as unknown as DdExpedienteEntity;

  it("No requiere DD reforzada: avisa a SIG que la DD volvió, con enlace a su fila de la matriz", async () => {
    const { servicio, repo, notificaciones } = crearServicio();
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({ ...EXPEDIENTE, estado: DD_ESTADOS.EN_REVISION });

    await servicio.resolverLegal({ ...resolucionBase, decision: DD_ACCIONES_LEGAL.APROBAR }, session);

    expect(repo.idFilaEmpresaMatriz).toHaveBeenCalledWith("exp-1");
    expect(notificaciones.notificarLegalResuelto).toHaveBeenCalledTimes(1);
    expect(notificaciones.notificarLegalResuelto).toHaveBeenCalledWith({
      codigo: "DD-2026-0001",
      razonSocial: "YURA S.A.",
      decision: DD_ACCION_LEGAL_LABELS[DD_ACCIONES_LEGAL.APROBAR],
      motivo: "Informe legal",
      gerencia: false,
      noApto: false,
      revisor: "legal@iimp.org.pe",
      ruta: "/dashboard/debida-diligencia/matriz/fila-1",
    });
  });

  it("Conforme de Gerencia: avisa a SIG que la DD volvió", async () => {
    const { servicio, repo, notificaciones } = crearServicio();
    (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue(OBSERVADO_POR_LEGAL);
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({ ...OBSERVADO_POR_LEGAL, estado: DD_ESTADOS.EN_REVISION });

    await servicio.resolverLegal({ ...resolucionBase, decision: DD_ACCIONES_LEGAL.CONFORME, gerencia: true }, session);

    expect(notificaciones.notificarLegalResuelto).toHaveBeenCalledWith(
      expect.objectContaining({ decision: DD_ACCION_LEGAL_LABELS[DD_ACCIONES_LEGAL.CONFORME], gerencia: true, noApto: false }),
    );
  });

  it("NO APTO de Gerencia: avisa a SIG que la DD quedó cerrada", async () => {
    const { servicio, repo, notificaciones } = crearServicio();
    (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue(OBSERVADO_POR_LEGAL);
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({ ...OBSERVADO_POR_LEGAL, estado: DD_ESTADOS.RECHAZADA });

    await servicio.resolverLegal({ ...resolucionBase, decision: DD_ACCIONES_LEGAL.RECHAZAR, gerencia: true }, session);

    expect(notificaciones.notificarLegalResuelto).toHaveBeenCalledWith(
      expect.objectContaining({ decision: DD_LEGAL_NO_APTO_LABEL, gerencia: true, noApto: true }),
    );
  });

  it("Observado (pendiente de Gerencia) y Requiere DD reforzada siguen en Legal: no avisan a SIG", async () => {
    const observado = crearServicio();
    (observado.repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({ ...EXPEDIENTE, estado: DD_ESTADOS.EN_LEGAL });
    await observado.servicio.resolverLegal({ ...resolucionBase, decision: DD_ACCIONES_LEGAL.RECHAZAR }, session);
    expect(observado.notificaciones.notificarLegalResuelto).not.toHaveBeenCalled();

    const reforzada = crearServicio();
    (reforzada.repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({ ...EXPEDIENTE, estado: DD_ESTADOS.OBSERVADA });
    await reforzada.servicio.resolverLegal({ ...resolucionBase, decision: DD_ACCIONES_LEGAL.OBSERVAR }, session);
    expect(reforzada.notificaciones.notificarLegalResuelto).not.toHaveBeenCalled();
  });

  it("si el aviso a SIG falla, la decisión de Legal se mantiene", async () => {
    const { servicio, repo, notificaciones } = crearServicio();
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({ ...EXPEDIENTE, estado: DD_ESTADOS.EN_REVISION });
    (notificaciones.notificarLegalResuelto as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("smtp caido"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(
      servicio.resolverLegal({ ...resolucionBase, decision: DD_ACCIONES_LEGAL.APROBAR }, session),
    ).resolves.toMatchObject({ estado: DD_ESTADOS.EN_REVISION });
  });
});

describe("resolverLegal", () => {
  it("Observado deja la DD en Legal pendiente de Gerencia, sin cerrarla ni notificar al cliente", async () => {
    const { servicio, repo, notificaciones } = crearServicio();
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.EN_LEGAL,
      decisionLegal: DD_ACCIONES_LEGAL.RECHAZAR,
      motivoLegal: "Informe legal",
    });

    await servicio.resolverLegal(
      { ...resolucionBase, decision: DD_ACCIONES_LEGAL.RECHAZAR, comentarioInterno: "Escalar a Gerencia" },
      session,
    );

    expect(repo.actualizarEstado).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({
        estado: DD_ESTADOS.EN_LEGAL,
        decisionLegal: DD_ACCIONES_LEGAL.RECHAZAR,
        informeLegalUrl: "/uploads/informe.pdf",
        comentarioInternoLegal: "Escalar a Gerencia",
        fechaRechazo: null,
      }),
    );
    expect(notificaciones.expedienteRechazado).not.toHaveBeenCalled();
    expect(notificaciones.expedienteObservado).not.toHaveBeenCalled();
    expect(repo.actualizarLegalMatriz).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({
        resultado: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.RECHAZADO,
        conclusion: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.RECHAZADO,
      }),
    );
    expect(repo.actualizarLegalMatriz).not.toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ cierreFinal: expect.anything() }),
    );
    expect(repo.registrarHistorial).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({
        tipo: DD_HISTORIAL_TIPOS.LEGAL_OBSERVADO,
        metadata: expect.objectContaining({ comentarioInterno: "Escalar a Gerencia", gerencia: false }),
      }),
    );
  });

  describe("decisión de Gerencia sobre el Observado de Legal", () => {
    const OBSERVADO_POR_LEGAL = {
      ...EXPEDIENTE,
      decisionLegal: DD_ACCIONES_LEGAL.RECHAZAR,
      motivoLegal: "Vínculo con PEP sin sustento",
      informeLegalNombre: "informe-legal.pdf",
      informeLegalUrl: "/uploads/informe-legal.pdf",
      comentarioInternoLegal: "Escalar a Gerencia",
    } as unknown as DdExpedienteEntity;

    it("NO APTO cierra la DD igual que el antiguo rechazo y conserva el informe de Legal", async () => {
      const { servicio, repo, notificaciones } = crearServicio();
      (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue(OBSERVADO_POR_LEGAL);
      (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...OBSERVADO_POR_LEGAL,
        estado: DD_ESTADOS.RECHAZADA,
        motivoLegal: "Informe legal",
      });

      await servicio.resolverLegal(
        {
          ...resolucionBase,
          decision: DD_ACCIONES_LEGAL.RECHAZAR,
          gerencia: true,
          informeLegalNombre: null,
          informeLegalUrl: null,
        },
        session,
      );

      expect(repo.actualizarEstado).toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({
          estado: DD_ESTADOS.RECHAZADA,
          decisionLegal: DD_ACCIONES_LEGAL.RECHAZAR,
          informeLegalUrl: "/uploads/informe-legal.pdf",
          comentarioInternoLegal: "Escalar a Gerencia",
          fechaRechazo: expect.anything(),
        }),
      );
      expect(notificaciones.expedienteRechazado).toHaveBeenCalledWith(
        expect.objectContaining({ motivo: "Informe legal" }),
      );
      expect(repo.actualizarLegalMatriz).toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({
          resultado: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.RECHAZADO,
          cierreFinal: expect.objectContaining({
            resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
          }),
        }),
      );
      expect(repo.registrarHistorial).toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({ tipo: DD_HISTORIAL_TIPOS.LEGAL_RECHAZO }),
      );
    });

    it("Conforme devuelve el expediente a Logística con Compliance ACEPTADO", async () => {
      const { servicio, repo, notificaciones } = crearServicio();
      (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue(OBSERVADO_POR_LEGAL);
      (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...OBSERVADO_POR_LEGAL,
        estado: DD_ESTADOS.EN_REVISION,
        decisionLegal: DD_ACCIONES_LEGAL.CONFORME,
      });

      await servicio.resolverLegal(
        { ...resolucionBase, decision: DD_ACCIONES_LEGAL.CONFORME, gerencia: true },
        session,
      );

      expect(repo.actualizarEstado).toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({
          estado: DD_ESTADOS.EN_REVISION,
          decisionLegal: DD_ACCIONES_LEGAL.CONFORME,
          fechaRechazo: null,
        }),
      );
      expect(repo.actualizarLegalMatriz).toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({
          resultado: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO,
          conclusion: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO,
        }),
      );
      expect(repo.actualizarLegalMatriz).not.toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({ cierreFinal: expect.anything() }),
      );
      expect(repo.registrarHistorial).toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({ tipo: DD_HISTORIAL_TIPOS.LEGAL_CONFORME }),
      );
      expect(notificaciones.expedienteRechazado).not.toHaveBeenCalled();
      expect(notificaciones.expedienteAprobado).not.toHaveBeenCalled();
    });

    it("con el Observado pendiente, Legal no puede decidir sin Gerencia", async () => {
      const { servicio, repo } = crearServicio();
      (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue(OBSERVADO_POR_LEGAL);

      await expect(
        servicio.resolverLegal({ ...resolucionBase, decision: DD_ACCIONES_LEGAL.APROBAR }, session),
      ).rejects.toMatchObject({ status: 409, message: DD_MENSAJES.LEGAL_PENDIENTE_GERENCIA });
      expect(repo.actualizarEstado).not.toHaveBeenCalled();
    });

    it("Gerencia solo decide entre Conforme y NO APTO", async () => {
      const { servicio, repo } = crearServicio();
      (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue(OBSERVADO_POR_LEGAL);

      await expect(
        servicio.resolverLegal(
          { ...resolucionBase, decision: DD_ACCIONES_LEGAL.OBSERVAR, gerencia: true },
          session,
        ),
      ).rejects.toMatchObject({ status: 400, message: DD_MENSAJES.LEGAL_DECISION_NO_DISPONIBLE });
      expect(repo.actualizarEstado).not.toHaveBeenCalled();
    });

    it("no corresponde a un expediente sin Observado de Legal", async () => {
      const { servicio, repo } = crearServicio();

      await expect(
        servicio.resolverLegal(
          { ...resolucionBase, decision: DD_ACCIONES_LEGAL.CONFORME, gerencia: true },
          session,
        ),
      ).rejects.toMatchObject({ status: 409, message: DD_MENSAJES.LEGAL_GERENCIA_NO_CORRESPONDE });
      expect(repo.actualizarEstado).not.toHaveBeenCalled();
    });
  });

  describe("Conforme a la respuesta del cliente", () => {
    it("solo está disponible después de Requiere DD reforzada", async () => {
      const { servicio, repo } = crearServicio();

      await expect(
        servicio.resolverLegal({ ...resolucionBase, decision: DD_ACCIONES_LEGAL.CONFORME }, session),
      ).rejects.toMatchObject({ status: 400, message: DD_MENSAJES.LEGAL_DECISION_NO_DISPONIBLE });
      expect(repo.actualizarEstado).not.toHaveBeenCalled();
    });

    it("devuelve el expediente a Logística con Compliance ACEPTADO", async () => {
      const { servicio, repo, notificaciones } = crearServicio();
      (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...EXPEDIENTE,
        decisionLegal: DD_ACCIONES_LEGAL.OBSERVAR,
        respuestaLegalCliente: "Adjunto la vigencia de poderes actualizada.",
      });
      (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...EXPEDIENTE,
        estado: DD_ESTADOS.EN_REVISION,
        decisionLegal: DD_ACCIONES_LEGAL.CONFORME,
      });

      await servicio.resolverLegal(
        { ...resolucionBase, decision: DD_ACCIONES_LEGAL.CONFORME, informeLegalNombre: null, informeLegalUrl: null },
        session,
      );

      expect(repo.actualizarEstado).toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({
          estado: DD_ESTADOS.EN_REVISION,
          decisionLegal: DD_ACCIONES_LEGAL.CONFORME,
        }),
      );
      expect(repo.actualizarLegalMatriz).toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({ resultado: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO }),
      );
      expect(repo.registrarHistorial).toHaveBeenCalledWith(
        "exp-1",
        expect.objectContaining({ tipo: DD_HISTORIAL_TIPOS.LEGAL_CONFORME }),
      );
      expect(notificaciones.expedienteObservado).not.toHaveBeenCalled();
    });
  });

  it("aprueba la revisión y devuelve el expediente a Logística", async () => {
    const { servicio, repo, notificaciones } = crearServicio();
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.EN_REVISION,
    });

    await servicio.resolverLegal(
      { ...resolucionBase, decision: DD_ACCIONES_LEGAL.APROBAR },
      session,
    );

    expect(repo.resolverDocumentos).not.toHaveBeenCalled();
    expect(repo.actualizarEstado).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({
        estado: DD_ESTADOS.EN_REVISION,
        decisionLegal: DD_ACCIONES_LEGAL.APROBAR,
      }),
    );
    expect(notificaciones.expedienteAprobado).not.toHaveBeenCalled();
    expect(repo.actualizarLegalMatriz).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({
        resultado: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO,
        conclusion: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO,
      }),
    );
    expect(repo.actualizarLegalMatriz).not.toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ cierreFinal: expect.anything() }),
    );
    expect(repo.registrarHistorial).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ tipo: DD_HISTORIAL_TIPOS.LEGAL_APROBACION }),
    );
  });

  it("rechaza expedientes que no están en revisión legal", async () => {
    const { servicio, repo } = crearServicio();
    (repo.findExpedientePorId as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.APROBADA,
    });

    await expect(
      servicio.resolverLegal(
        { ...resolucionBase, decision: DD_ACCIONES_LEGAL.RECHAZAR },
        session,
      ),
    ).rejects.toThrow("no está pendiente de revisión legal");
  });

  it("permite Observado sin informe legal", async () => {
    const { servicio, repo, documentoValidator } = crearServicio();
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.EN_LEGAL,
      decisionLegal: DD_ACCIONES_LEGAL.RECHAZAR,
    });

    await servicio.resolverLegal(
      {
        ...resolucionBase,
        decision: DD_ACCIONES_LEGAL.RECHAZAR,
        informeLegalUrl: null,
        informeLegalNombre: null,
      },
      session,
    );

    expect(documentoValidator.validarInformeLegal).not.toHaveBeenCalled();
    expect(repo.actualizarEstado).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({ estado: DD_ESTADOS.EN_LEGAL, informeLegalUrl: null }),
    );
  });

  it("exige el motivo de Observado", async () => {
    const { servicio, repo } = crearServicio();
    await expect(
      servicio.resolverLegal({ ...resolucionBase, decision: DD_ACCIONES_LEGAL.RECHAZAR, motivo: null }, session),
    ).rejects.toThrow("El motivo de Observado es obligatorio");
    expect(repo.actualizarEstado).not.toHaveBeenCalled();
  });

  it("permite aprobar sin informe legal", async () => {
    const { servicio, repo, notificaciones, documentoValidator } = crearServicio();
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.APROBADA,
      fechaVencimiento: new Date("2027-04-17"),
    });

    await servicio.resolverLegal(
      {
        ...resolucionBase,
        decision: DD_ACCIONES_LEGAL.APROBAR,
        informeLegalNombre: null,
        informeLegalUrl: null,
      },
      session,
    );

    expect(documentoValidator.validarInformeLegal).not.toHaveBeenCalled();
    expect(notificaciones.expedienteAprobado).not.toHaveBeenCalled();
  });
});
  it("observa con una observacion de Legal y habilita la subsanacion del cliente", async () => {
    const { servicio, repo, notificaciones } = crearServicio();
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.OBSERVADA,
      decisionLegal: DD_ACCIONES_LEGAL.OBSERVAR,
    });
    (repo.listarObservaciones as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        id: "obs-1",
        area: "legal",
        documentoTipo: null,
        texto: "Falta actualizar la vigencia de poderes.",
        estado: "abierta",
      },
    ]);

    await servicio.resolverLegal(
      {
        expedienteId: "exp-1",
        decision: DD_ACCIONES_LEGAL.OBSERVAR,
        motivo: "Falta actualizar la vigencia de poderes.",
        informeLegalNombre: null,
        informeLegalUrl: null,
      },
      session,
    );

    expect(repo.crearObservaciones).toHaveBeenCalledWith(
      "exp-1",
      [expect.objectContaining({ area: "legal", texto: "Falta actualizar la vigencia de poderes." })],
      "legal@iimp.org.pe",
    );
    expect(repo.actualizarEstado).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({
        estado: DD_ESTADOS.OBSERVADA,
        decisionLegal: DD_ACCIONES_LEGAL.OBSERVAR,
      }),
    );
    expect(notificaciones.expedienteObservado).toHaveBeenCalledWith(
      expect.objectContaining({ codigo: "DD-2026-0001" }),
    );
    expect(repo.actualizarLegalMatriz).toHaveBeenCalledWith(
      "exp-1",
      expect.objectContaining({
        resultado: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO_CON_OBSERVACIONES,
        conclusion: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO_CON_OBSERVACIONES,
      }),
    );
  });

  it("registra la solicitud de un documento adicional de Legal", async () => {
    const { servicio, repo } = crearServicio();
    (repo.actualizarEstado as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...EXPEDIENTE,
      estado: DD_ESTADOS.OBSERVADA,
      decisionLegal: DD_ACCIONES_LEGAL.OBSERVAR,
    });
    (repo.listarObservaciones as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    await servicio.resolverLegal(
      {
        expedienteId: "exp-1",
        decision: DD_ACCIONES_LEGAL.OBSERVAR,
        motivo: "Adjuntar carta de autorización vigente.",
        documentosObservados: [DD_DOCUMENTOS.ADICIONAL],
        informeLegalNombre: null,
        informeLegalUrl: null,
      },
      session,
    );

    expect(repo.crearObservaciones).toHaveBeenCalledWith(
      "exp-1",
      [
        expect.objectContaining({
          area: "legal",
          documentoTipo: DD_DOCUMENTOS.ADICIONAL,
          texto: "Adjuntar carta de autorización vigente.",
        }),
      ],
      "legal@iimp.org.pe",
    );
    expect(repo.resolverDocumentos).toHaveBeenCalledWith(
      "exp-1",
      [DD_DOCUMENTOS.ADICIONAL],
      "Adjuntar carta de autorización vigente.",
    );
  });
