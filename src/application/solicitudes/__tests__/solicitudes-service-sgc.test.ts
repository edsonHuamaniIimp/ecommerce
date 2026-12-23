import { describe, it, expect, vi } from "vitest";
import { SolicitudesApplicationService } from "../solicitudes-service";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { ISgcRepository } from "@/domain/ports/sgc-repository";
import type { ISgcClient } from "@/domain/ports/sgc-client";
import { SgcIntegracionApplicationService } from "@/application/sgc-integracion/sgc-integracion-service";
import type { RevisionEntity, SolicitudRow } from "@/domain/models/entities";
import { SgcApiError } from "@/domain/models/sgc";
import { REVISION_AREAS, RESULTADOS_APROBACION, ESTADOS_SOLICITUD, TIPOS_DOCUMENTO_SOLICITUD, ALERTA_TIPOS, ROLES, ANEXOS_KEYS, SGC_LIFECYCLE_STATUSES, SGC_STAGES, TIPOS_SOLICITUD, ORIGENES_DOCUMENTO, PERMISSIONS, ESTADOS_DOCUMENTO_SOLICITUD, MODOS_NOTIFICACION } from "@/lib/shared/constants";
import { sha256Hex } from "@/lib/shared/utils/sgc";
import { enviarEmailPlantilla } from "@/lib/server/email";

vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {},
}));
vi.stubEnv("SGC_ENABLED", "1");

vi.mock("@/lib/server/email", () => ({
  sendEmail: vi.fn().mockResolvedValue(true),
  enviarEmailPlantilla: vi.fn().mockResolvedValue(true),
}));

vi.mock("@/lib/server/auth", () => ({
  hasDBPermission: vi.fn(async () => true),
}));

function revision(
  area: string,
  estado: string,
  estadoAnterior: string | null = RESULTADOS_APROBACION.PENDIENTE,
  fuePrimeraRevision = true,
): RevisionEntity {
  return {
    id: "r1",
    solicitudId: "sol-1",
    area,
    estado,
    comentario: null,
    createdBy: null,
    updatedBy: null,
    createdAt: new Date("2026-09-15T00:00:00.000Z"),
    updatedAt: new Date("2026-09-15T00:00:00.000Z"),
    estadoAnterior,
    fuePrimeraRevision,
  };
}

function repoMock(area: string, estado: string): ISolicitudesRepository {
  return {
    listar: vi.fn(),
    detalle: vi.fn().mockResolvedValue(null), listarPorIds: vi.fn().mockResolvedValue([]),
    crearOActualizarRevision: vi.fn().mockResolvedValue(revision(area, estado)),
    crearRevisionInicial: vi.fn(),
    crearSolicitud: vi.fn(),
    touchAuditoria: vi.fn(),
    crearAlertaReserva: vi.fn(),
    crearReevaluacion: vi.fn(),
    tieneReevaluacionPendiente: vi.fn(),
    atenderReevaluacionAprobacion: vi.fn(),
    atenderReevaluacionRechazo: vi.fn(),
    darDeBajaSolicitud: vi.fn(),
    marcarOrdenPago: vi.fn(),
    obtenerHistorial: vi.fn(),
    crearDocumentoAdjunto: vi.fn(),
    findDocumento: vi.fn(),
    findDocumentoPorHashEnOtraSolicitud: vi.fn().mockResolvedValue(null),
    observarDocumentos: vi.fn(),
    marcarDocumentosReemplazados: vi.fn(),
    marcarDocumentosReemplazadosPorIds: vi.fn(),
    eliminarDocumento: vi.fn(),
    crearAlertaRevision: vi.fn().mockResolvedValue(undefined),
    crearAlertaRol: vi.fn().mockResolvedValue(undefined),
    findNombreUsuario: vi.fn().mockResolvedValue(null),
    guardarRecortePlano: vi.fn(),
    guardarPlanCuotas: vi.fn(),
    cambiarMonedaSolicitud: vi.fn(),
    habilitarContrato: vi.fn(), guardarContratoTitular: vi.fn(), guardarEmpresasContrato: vi.fn(), versionesCuotas: vi.fn(), cronogramaFacturacion: vi.fn(), aplicarEdicionCuotas: vi.fn(),
    upsertContratoSistema: vi.fn(),
    guardarReservaIImp: vi.fn(),
    datosReservaIImp: vi.fn(),
    findSolicitudIdPorNumeroIImp: vi.fn(),
    findSolicitudIdPorContrato: vi.fn(),
    listarIdsPorEmpresa: vi.fn().mockResolvedValue([]),
    actualizarRequisitosFacturacion: vi.fn(),

    actualizarDatosFacturacion: vi.fn(),
    guardarAuspicios: vi.fn(),
    listarAuspicios: vi.fn(),
  };
}

function sgcRepoVacio(): ISgcRepository {
  return {
    findExpedientePorSolicitud: vi.fn(),
    findExpedientePorContractId: vi.fn(),
    listarConContractId: vi.fn(),
    listarConEstadoEnvio: vi.fn().mockResolvedValue([]),
    crearExpediente: vi.fn(),
    actualizarExpediente: vi.fn(),
    crearDocumento: vi.fn(),
    actualizarDocumento: vi.fn(),
    crearSubsanacion: vi.fn(),
    listarSubsanaciones: vi.fn().mockResolvedValue([]),
    marcarSubsanacionReenviada: vi.fn(),
  };
}

function sgcClientVacio(): ISgcClient {
  return {
    crearExpediente: vi.fn(),
    actualizarExpediente: vi.fn(),
    consultarExpediente: vi.fn(),
    listarExpedientes: vi.fn(),
    reservarSubida: vi.fn(),
    transferirArchivo: vi.fn(),
    reservarSubidaCierre: vi.fn(), forzarFinalizado: vi.fn(), confirmarSubida: vi.fn(),
    consultarDocumento: vi.fn(),
    resolverVersion: vi.fn(),
    obtenerUrlDescarga: vi.fn(),
    descargarArchivo: vi.fn(),
    reabrirExpediente: vi.fn(),
    listarTiposContrato: vi.fn(),
    listarTemplates: vi.fn(),
    obtenerTemplate: vi.fn(),
  };
}

function sgcMock(): SgcIntegracionApplicationService {
  const svc = new SgcIntegracionApplicationService(
    repoMock(REVISION_AREAS.LEGAL, RESULTADOS_APROBACION.APROBADO),
    sgcRepoVacio(),
    sgcClientVacio(),
    { leer: vi.fn() },
    { enabled: false, areaCode: "", contractTypeCode: "" },
  );
  vi.spyOn(svc, "crearExpedienteDesdeSolicitud").mockResolvedValue(null);
  vi.spyOn(svc, "enviarExpedienteAlSgc").mockResolvedValue(undefined);
  return svc;
}

function detalleMultistand(overrides: Partial<SolicitudRow> = {}): SolicitudRow {
  return {
    id: "sol-1",
    gessStandId: null,
    standCode: "A-1, A-2",
    standCodes: ["A-1", "A-2"],
    tipoStand: null,
    medidas: null,
    empresa: null,
    email: null,
    userId: "user-1",
    bloqueId: null,
    estado: null,
    estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
    flgActivo: true,
    documentos: [],
    imagenes: [],
    docsAdjuntosCount: 1,
    clienteDocsAdjuntosCount: 0,
    docsAdminCount: 1,
    docsAdjuntos: [],
    updatedAt: new Date("2026-09-15T00:00:00.000Z"),
    createdAt: new Date("2026-09-15T00:00:00.000Z"),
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
    sgcEnabled: false,
    ...overrides,
  };
}

describe("SolicitudesApplicationService + SGC", () => {
  it("deberia delegar al SGC al aprobar Asociado (unico nivel local)", async () => {
    const sgc = sgcMock();
    const svc = new SolicitudesApplicationService(repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO), sgc);

    await svc.revisar({
      solicitudId: "sol-1",
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.APROBADO,
      reviewerEmail: "asociado@iimp.org.pe",
    });

    expect(sgc.crearExpedienteDesdeSolicitud).toHaveBeenCalledWith("sol-1");
  });

  it("deberia disparar SGC al aprobar despues de una observacion", async () => {
    const sgc = sgcMock();
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO);
    repo.crearOActualizarRevision = vi.fn().mockResolvedValue(
      revision(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO, RESULTADOS_APROBACION.OBSERVADO, false),
    );
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.revisar({
      solicitudId: "sol-1",
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.APROBADO,
      reviewerEmail: "asociado@iimp.org.pe",
    });

    expect(sgc.crearExpedienteDesdeSolicitud).toHaveBeenCalledWith("sol-1");
    expect(sgc.enviarExpedienteAlSgc).toHaveBeenCalledWith("sol-1", "asociado@iimp.org.pe");
  });

  it("no reenvia al SGC si la revision ya estaba aprobada", async () => {
    const sgc = sgcMock();
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO);
    repo.crearOActualizarRevision = vi.fn().mockResolvedValue(
      revision(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO, RESULTADOS_APROBACION.APROBADO, false),
    );
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.revisar({
      solicitudId: "sol-1",
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.APROBADO,
      reviewerEmail: "asociado@iimp.org.pe",
    });

    expect(sgc.crearExpedienteDesdeSolicitud).not.toHaveBeenCalled();
  });

  it("bloquea cambios locales mientras el SGC esta en revision Legal", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO);
    repo.detalle = vi.fn().mockResolvedValue(
      detalleMultistand({ sgcEnabled: true, sgcStage: SGC_STAGES.INTERNAL_REVIEW }),
    );
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await expect(
      svc.revisar({
        solicitudId: "sol-1",
        area: REVISION_AREAS.ASOCIADO,
        estado: RESULTADOS_APROBACION.APROBADO,
        reviewerEmail: "asociado@iimp.org.pe",
      }),
    ).rejects.toThrow(/revision Legal/);
    expect(repo.crearOActualizarRevision).not.toHaveBeenCalled();
  });

  it("deberia no disparar si Asociado aun queda pendiente", async () => {
    const sgc = sgcMock();
    const svc = new SolicitudesApplicationService(repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE), sgc);

    await svc.revisar({
      solicitudId: "sol-1",
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.PENDIENTE,
      reviewerEmail: "asociado@iimp.org.pe",
    });

    expect(sgc.crearExpedienteDesdeSolicitud).not.toHaveBeenCalled();
  });

  it("deberia no disparar en la revision Legal (delegada al SGC)", async () => {
    const sgc = sgcMock();
    const svc = new SolicitudesApplicationService(repoMock(REVISION_AREAS.LEGAL, RESULTADOS_APROBACION.APROBADO), sgc);

    await svc.revisar({
      solicitudId: "sol-1",
      area: REVISION_AREAS.LEGAL,
      estado: RESULTADOS_APROBACION.APROBADO,
      reviewerEmail: "legal@iimp.org.pe",
    });

    expect(sgc.crearExpedienteDesdeSolicitud).not.toHaveBeenCalled();
  });

  it("deberia alertar al admin cuando el cliente sube el contrato firmado", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await svc.uploadDocumento({
      solicitudId: "sol-1",
      url: "/uploads/firmado.pdf",
      nombre: "firmado.pdf",
      userSub: "user-1",
      userEmail: "cliente@iimp.org.pe",
      userPermissions: [],
      tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
      firmaDigital: true,
    });

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalledWith(
      "sol-1", "/uploads/firmado.pdf", "firmado.pdf", "user-1", "cliente@iimp.org.pe", "contrato_firmado", null, null,
    );
    expect(repo.crearAlertaRol).toHaveBeenCalledWith(expect.objectContaining({
      rol: ROLES.ADMIN,
      tipo: ALERTA_TIPOS.CONTRATO_FIRMADO,
      url: expect.stringContaining("/dashboard/solicitudes?id=sol-1"),
    }));
  });

  it("no deberia alertar al admin cuando el cliente sube anexos", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await svc.uploadDocumento({
      solicitudId: "sol-1",
      url: "/uploads/anexo.pdf",
      nombre: "anexo.pdf",
      userSub: "user-1",
      userEmail: "cliente@iimp.org.pe",
      userPermissions: [],
      tipo: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
    });

    expect(repo.crearAlertaRol).not.toHaveBeenCalled();
  });

  it("rechaza la Ficha RUC en un formato distinto de PDF (regla backend)", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await expect(
      svc.uploadDocumento({
        solicitudId: "sol-1",
        url: "/uploads/ficha.png",
        nombre: "ficha.png",
        userSub: "user-1",
        userEmail: "cliente@iimp.org.pe",
        userPermissions: [],
        tipo: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
        requisito: ANEXOS_KEYS.FICHA_RUC,
      }),
    ).rejects.toThrow(/PDF/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("rechaza la Vigencia de Poder en imagen (solo PDF)", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await expect(
      svc.uploadDocumento({
        solicitudId: "sol-1",
        url: "/uploads/vigencia.jpg",
        nombre: "vigencia.jpg",
        userSub: "user-1",
        userEmail: "cliente@iimp.org.pe",
        userPermissions: [],
        tipo: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
        requisito: ANEXOS_KEYS.VIGENCIA_PODER,
      }),
    ).rejects.toThrow(/PDF/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("permite el DNI o Pasaporte en PNG (imagen del documento)", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await svc.uploadDocumento({
      solicitudId: "sol-1",
      url: "/uploads/dni.png",
      nombre: "dni.png",
      userSub: "user-1",
      userEmail: "cliente@iimp.org.pe",
      userPermissions: [],
      tipo: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
      requisito: ANEXOS_KEYS.DNI_REPRESENTANTE,
    });

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalled();
  });

  it("permite otros documentos (anexo sin requisito) en otros formatos", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await svc.uploadDocumento({
      solicitudId: "sol-1",
      url: "/uploads/otro.png",
      nombre: "otro.png",
      userSub: "user-1",
      userEmail: "cliente@iimp.org.pe",
      userPermissions: [],
      tipo: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
      requisito: null,
    });

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalled();
  });

  it("rechaza reutilizar en otra solicitud el mismo archivo de contrato firmado (hash)", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand());
    vi.mocked(repo.findDocumentoPorHashEnOtraSolicitud).mockResolvedValue({ solicitudId: "otra-sol" });
    const storage = {
      read: vi.fn(async () => ({ bytes: Buffer.from("pdf-firmado"), contentType: "application/pdf" })),
    } as unknown as import("@/lib/server/storage").StorageAdapter;
    const svc = new SolicitudesApplicationService(repo, sgcMock(), storage);

    await expect(
      svc.uploadDocumento({
        solicitudId: "sol-1",
        url: "/uploads/firmado.pdf",
        nombre: "firmado.pdf",
        userSub: "user-1",
        userEmail: "cliente@iimp.org.pe",
        userPermissions: [],
        tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
        firmaDigital: true,
      }),
    ).rejects.toThrow(/otra solicitud/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("adjunta el contrato firmado propio y persiste su sha256", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand());
    const storage = {
      read: vi.fn(async () => ({ bytes: Buffer.from("pdf-firmado"), contentType: "application/pdf" })),
    } as unknown as import("@/lib/server/storage").StorageAdapter;
    const svc = new SolicitudesApplicationService(repo, sgcMock(), storage);

    await svc.uploadDocumento({
      solicitudId: "sol-1",
      url: "/uploads/firmado.pdf",
      nombre: "firmado.pdf",
      userSub: "user-1",
      userEmail: "cliente@iimp.org.pe",
      userPermissions: [],
      tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
      firmaDigital: true,
    });

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalledWith(
      "sol-1",
      "/uploads/firmado.pdf",
      "firmado.pdf",
      "user-1",
      "cliente@iimp.org.pe",
      TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
      null,
      expect.stringMatching(/^[a-f0-9]{64}$/),
    );
  });

  it("guarda el anexo con el mismo nombre canonico que se enviara al SGC", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand({ standCode: "STAND-1", standCodes: ["STAND-1"] }));
    const svc = new SolicitudesApplicationService(repo, sgcMock());
    const url = "/uploads/20107972090-01-F009-3303.pdf";
    const hash = (await sha256Hex(new TextEncoder().encode(url))).slice(0, 6);

    await svc.uploadDocumento({
      solicitudId: "sol-1",
      url,
      nombre: "20107972090-01-F009-3303.pdf",
      userSub: "user-1",
      userEmail: "cliente@iimp.org.pe",
      userPermissions: [],
      tipo: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
      requisito: ANEXOS_KEYS.FICHA_RUC,
    });

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalledWith(
      "sol-1",
      url,
      `ficha-ruc-stand-1-${hash}.pdf`,
      "user-1",
      "cliente@iimp.org.pe",
      TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
      ANEXOS_KEYS.FICHA_RUC,
      null,
    );
  });

  function prepararReenvioContratoCorregido() {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO);
    const sgc = sgcMock();
    vi.spyOn(sgc, "consultarExpediente").mockResolvedValue(null);
    const reenviar = vi.spyOn(sgc, "reenviarCorreccionAlSgc").mockResolvedValue({ reenviado: true } as never);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand({
      estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO,
      sgcEnabled: true,
      sgcEstadoEnvio: "creado",
      sgcDocumentosEnviados: true,
      sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
      sgcObservaciones: [{
        observationId: "obs-contrato",
        documentId: "doc-sgc-contrato",
        categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
        title: "Contrato de separacion de stand v1",
        message: "Corrige el contrato y vuelve a enviarlo.",
        status: "open",
        requiresDocumentChange: true,
        createdAt: "2026-11-20T22:00:00.000Z",
      }],
      docsAdjuntos: [
        {
          id: "firmado-original",
          url: "/uploads/firmado-original.pdf",
          nombre: "firmado-original.pdf",
          userId: "user-1",
          uploadedBy: "cliente@iimp.org.pe",
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
          requisito: null,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          createdAt: new Date("2026-11-13T19:33:00.000Z"),
        },
        {
          id: "contrato-corregido",
          url: "/uploads/contrato-corregido.pdf",
          nombre: "contrato-corregido.pdf",
          userId: null,
          uploadedBy: "sistema",
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
          requisito: null,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          createdAt: new Date("2026-11-20T22:29:00.000Z"),
        },
        {
          id: "firmado-corregido",
          url: "/uploads/firmado-corregido.pdf",
          nombre: "firmado-corregido.pdf",
          userId: "user-1",
          uploadedBy: "cliente@iimp.org.pe",
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
          requisito: null,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          sgcObservationId: "obs-contrato",
          sgcDocumentId: "doc-sgc-contrato",
          createdAt: new Date("2026-11-20T22:33:00.000Z"),
        },
      ],
    }));
    const svc = new SolicitudesApplicationService(repo, sgc);
    return { svc, reenviar };
  }

  it("permite reenviar al SGC cuando el cliente ya firmo el contrato corregido", async () => {
    const { svc, reenviar } = prepararReenvioContratoCorregido();
    await expect(
      svc.reenviarObservacion("sol-1", "user-1", "cliente@iimp.org.pe"),
    ).resolves.toBeUndefined();
    expect(reenviar).toHaveBeenCalledWith("sol-1", "cliente@iimp.org.pe");
  });

  it("traduce el 422 de «solo adjuntos» del SGC a un mensaje para el cliente", async () => {
    const { svc, reenviar } = prepararReenvioContratoCorregido();
    reenviar.mockRejectedValue(new SgcApiError("SGC 422: Sube al menos un adjunto nuevo o actualizado (en Documentos) antes de reenviar el trámite: la devolución solo pidió corregir adjuntos.", 422));
    await expect(
      svc.reenviarObservacion("sol-1", "user-1", "cliente@iimp.org.pe"),
    ).rejects.toThrow(/Sube al menos un documento corregido/);
  });
});

describe("SolicitudesApplicationService.detalle con SGC", () => {
  it("sincroniza on-read un caso observado con copia local vencida", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO);
    const stale = detalleMultistand({
      sgcEnabled: true,
      sgcEstadoEnvio: "creado",
      sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
      sgcLastSyncedAt: new Date(Date.now() - 5 * 60 * 1000),
    });
    const fresh = {
      ...stale,
      sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
      sgcLastSyncedAt: new Date(),
    };
    repo.detalle = vi.fn().mockResolvedValueOnce(stale).mockResolvedValueOnce(fresh);
    const consultarExpediente = vi.fn().mockResolvedValue({ contractId: "contract-1" });
    const svc = new SolicitudesApplicationService(
      repo,
      { consultarExpediente } as unknown as SgcIntegracionApplicationService,
    );

    const resultado = await svc.detalle("sol-1");

    expect(consultarExpediente).toHaveBeenCalledWith("sol-1");
    expect(resultado?.sgcLifecycleStatus).toBe(SGC_LIFECYCLE_STATUSES.ACTIVE);
  });

  it("no llama al SGC si la ultima sincronizacion esta dentro del TTL", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand({
      sgcEnabled: true,
      sgcEstadoEnvio: "creado",
      sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
      sgcLastSyncedAt: new Date(),
    }));
    const consultarExpediente = vi.fn();
    const svc = new SolicitudesApplicationService(
      repo,
      { consultarExpediente } as unknown as SgcIntegracionApplicationService,
    );

    await svc.detalle("sol-1");

    expect(consultarExpediente).not.toHaveBeenCalled();
  });
});

describe("SolicitudesApplicationService - firma subida por Asociado", () => {
  const baseDetalle = () =>
    detalleMultistand({
      tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA,
      estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
      contratoHabilitado: true,
      sgcEnabled: true,
      docsAdjuntosCount: 0,
      clienteDocsAdjuntosCount: 0,
      docsAdminCount: 0,
      docsAdjuntos: [],
    });

  it("registra el PDF con auditoria del Asociado y userId del cliente", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(baseDetalle());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await svc.uploadDocumento({
      solicitudId: "sol-1",
      url: "/uploads/contrato-firmado.pdf",
      nombre: "contrato-firmado.pdf",
      userSub: "asociado-1",
      userEmail: "asociado@iimp.org.pe",
      userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO],
      tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
      subirFirmaAsociado: true,
      firmadoCliente: true,
    });

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalledWith(
      "sol-1",
      "/uploads/contrato-firmado.pdf",
      "contrato-firmado.pdf",
      "user-1",
      "asociado@iimp.org.pe",
      TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
      null,
      null,
      undefined,
      ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
    );
  });

  it("permite al Asociado adjuntar un anexo con auditoria y userId del cliente", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(baseDetalle());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await svc.uploadDocumento({
      solicitudId: "sol-1",
      url: "/uploads/ficha-ruc.pdf",
      nombre: "ficha-ruc.pdf",
      userSub: "asociado-1",
      userEmail: "asociado@iimp.org.pe",
      userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO],
      tipo: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
      subirAnexoAsociado: true,
    });

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalledWith(
      "sol-1",
      "/uploads/ficha-ruc.pdf",
      "ficha-ruc.pdf",
      "user-1",
      "asociado@iimp.org.pe",
      TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
      null,
      null,
      undefined,
      ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
    );
    expect(repo.marcarDocumentosReemplazados).not.toHaveBeenCalled();
  });

  const cargaFirmada = (extra: Record<string, boolean>) => ({
    solicitudId: "sol-1",
    url: "/uploads/contrato-firmado.pdf",
    nombre: "contrato-firmado.pdf",
    userSub: "asociado-1",
    userEmail: "asociado@iimp.org.pe",
    userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO],
    tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
    subirFirmaAsociado: true,
    ...extra,
  });

  it("firmado por cliente y Gerencia: aprueba Asociado y SGC sin enviar al SGC", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(baseDetalle());
    const sgc = sgcMock();
    const aprobar = vi.spyOn(sgc, "aprobarPorContratoFirmadoCompleto").mockResolvedValue(true);
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.uploadDocumento(cargaFirmada({ firmadoCliente: true, firmadoGerencia: true }));

    expect(repo.crearOActualizarRevision).toHaveBeenCalledWith(
      expect.objectContaining({ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO }),
    );
    expect(aprobar).toHaveBeenCalledWith("sol-1", "asociado@iimp.org.pe");
    expect(sgc.enviarExpedienteAlSgc).not.toHaveBeenCalled();
    expect(sgc.crearExpedienteDesdeSolicitud).not.toHaveBeenCalled();
  });

  it("firmado por ambos sin SGC: genera la orden de pago automatica (respeta una baja de Facturacion)", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(baseDetalle());
    const sgc = sgcMock();
    vi.spyOn(sgc, "aprobarPorContratoFirmadoCompleto").mockResolvedValue(false);
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.uploadDocumento(cargaFirmada({ firmadoCliente: true, firmadoGerencia: true }));

    expect(repo.marcarOrdenPago).toHaveBeenCalledWith("sol-1", { automatica: true });
  });

  it("firmado por ambos sin revision previa: no duplica la revision del Asociado (unique solicitud+area)", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    const base = baseDetalle();
    let creada = false;
    repo.detalle = vi.fn().mockImplementation(async () => ({
      ...base,
      revisiones: creada ? [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.PENDIENTE }] : [],
    }));
    repo.crearRevisionInicial = vi.fn().mockImplementation(async () => {
      if (creada) throw new Error("Unique constraint failed on the fields: (`solicitud_id`, `area`)");
      creada = true;
      return {};
    });
    const sgc = sgcMock();
    vi.spyOn(sgc, "aprobarPorContratoFirmadoCompleto").mockResolvedValue(true);
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.uploadDocumento(cargaFirmada({ firmadoCliente: true, firmadoGerencia: true }));

    expect(repo.crearRevisionInicial).toHaveBeenCalledTimes(1);
    expect(repo.crearOActualizarRevision).toHaveBeenCalledWith(
      expect.objectContaining({ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO }),
    );
  });

  it("firmado solo por el cliente: queda pendiente de revision del Asociado", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(baseDetalle());
    const sgc = sgcMock();
    const aprobar = vi.spyOn(sgc, "aprobarPorContratoFirmadoCompleto");
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.uploadDocumento(cargaFirmada({ firmadoCliente: true }));

    expect(repo.crearOActualizarRevision).not.toHaveBeenCalled();
    expect(aprobar).not.toHaveBeenCalled();
  });

  it("exige indicar quien firmo el contrato", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(baseDetalle());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await expect(svc.uploadDocumento(cargaFirmada({}))).rejects.toThrow(/quien firmo/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("rechaza la carga en nombre del cliente si no es Asociado", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(baseDetalle());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await expect(
      svc.uploadDocumento({
        solicitudId: "sol-1",
        url: "/uploads/contrato-firmado.pdf",
        nombre: "contrato-firmado.pdf",
        userSub: "user-1",
        userEmail: "cliente@iimp.org.pe",
        userPermissions: [],
        tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
        subirFirmaAsociado: true,
        firmadoCliente: true,
      }),
    ).rejects.toThrow(/Solo el Asociado/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("exige PDF para el contrato firmado subido por el Asociado", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(baseDetalle());
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await expect(
      svc.uploadDocumento({
        solicitudId: "sol-1",
        url: "/uploads/contrato-firmado.docx",
        nombre: "contrato-firmado.docx",
        userSub: "asociado-1",
        userEmail: "asociado@iimp.org.pe",
        userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO],
        tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
        subirFirmaAsociado: true,
        firmadoCliente: true,
      }),
    ).rejects.toThrow(/PDF/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("rechaza la carga si no esta en la ventana de firma", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue({
      ...baseDetalle(),
      contratoHabilitado: false,
    });
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await expect(
      svc.uploadDocumento({
        solicitudId: "sol-1",
        url: "/uploads/contrato-firmado.pdf",
        nombre: "contrato-firmado.pdf",
        userSub: "asociado-1",
        userEmail: "asociado@iimp.org.pe",
        userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO],
        tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
        subirFirmaAsociado: true,
        firmadoCliente: true,
      }),
    ).rejects.toThrow(/firma inicial|ventana de firma|observado/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("rechaza la carga si el contrato vigente no esta observado", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue({
      ...baseDetalle(),
      docsAdjuntos: [
        {
          id: "firmado-1",
          url: "/uploads/firmado.pdf",
          nombre: "firmado.pdf",
          userId: "user-1",
          uploadedBy: "cliente@iimp.org.pe",
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
          requisito: null,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          createdAt: new Date("2026-09-21T10:00:00.000Z"),
        },
      ],
    });
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await expect(
      svc.uploadDocumento({
        solicitudId: "sol-1",
        url: "/uploads/contrato-firmado.pdf",
        nombre: "contrato-firmado.pdf",
        userSub: "asociado-1",
        userEmail: "asociado@iimp.org.pe",
        userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO],
        tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
        subirFirmaAsociado: true,
        firmadoCliente: true,
      }),
    ).rejects.toThrow(/firma inicial|observado/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("permite reemplazar el contrato firmado cuando esta observado", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.OBSERVADO);
    repo.detalle = vi.fn().mockResolvedValue({
      ...baseDetalle(),
      estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO,
      docsAdjuntos: [
        {
          id: "firmado-1",
          url: "/uploads/firmado.pdf",
          nombre: "firmado.pdf",
          userId: "user-1",
          uploadedBy: "cliente@iimp.org.pe",
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
          requisito: null,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO,
          createdAt: new Date("2026-09-21T10:00:00.000Z"),
        },
      ],
    });
    const svc = new SolicitudesApplicationService(repo, sgcMock());

    await svc.uploadDocumento({
      solicitudId: "sol-1",
      url: "/uploads/contrato-firmado.pdf",
      nombre: "contrato-firmado.pdf",
      userSub: "asociado-1",
      userEmail: "asociado@iimp.org.pe",
      userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO],
      tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
      subirFirmaAsociado: true,
      firmadoCliente: true,
    });

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalled();
    expect(repo.marcarDocumentosReemplazadosPorIds).not.toHaveBeenCalled();
  });

  function detalleConFirma(origen: string | null): SolicitudRow {
    const contrato = new Date("2026-09-20T10:00:00.000Z");
    const firmado = new Date("2026-09-21T10:00:00.000Z");
    return detalleMultistand({
      tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA,
      estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
      sgcEnabled: true,
      sgcEstadoEnvio: null,
      docsAdjuntos: [
        {
          id: "contrato-1",
          url: "/uploads/contrato.pdf",
          nombre: "contrato.pdf",
          userId: null,
          uploadedBy: "sistema",
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
          requisito: null,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          createdAt: contrato,
        },
        {
          id: "firmado-1",
          url: "/uploads/contrato-firmado.pdf",
          nombre: "contrato-firmado.pdf",
          userId: "user-1",
          uploadedBy: "asociado@iimp.org.pe",
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
          requisito: null,
          origen,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          createdAt: firmado,
        },
      ],
    });
  }

  it("al aprobar Asociado envia al SGC y no genera orden de pago", async () => {
    const sgc = sgcMock();
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO);
    repo.detalle = vi.fn().mockResolvedValue(detalleConFirma(ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO));
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.revisar({
      solicitudId: "sol-1",
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.APROBADO,
      reviewerEmail: "asociado@iimp.org.pe",
    });

    expect(sgc.crearExpedienteDesdeSolicitud).toHaveBeenCalledWith("sol-1");
    expect(sgc.enviarExpedienteAlSgc).toHaveBeenCalledWith("sol-1", "asociado@iimp.org.pe");
    expect(repo.marcarOrdenPago).not.toHaveBeenCalled();
  });

  it("también envía a SGC cuando la firma fue digital del cliente", async () => {
    const sgc = sgcMock();
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO);
    repo.detalle = vi.fn().mockResolvedValue(detalleConFirma(ORIGENES_DOCUMENTO.PERSONALIZADO));
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.revisar({
      solicitudId: "sol-1",
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.APROBADO,
      reviewerEmail: "asociado@iimp.org.pe",
    });

    expect(sgc.crearExpedienteDesdeSolicitud).toHaveBeenCalledWith("sol-1");
    expect(sgc.enviarExpedienteAlSgc).toHaveBeenCalledWith("sol-1", "asociado@iimp.org.pe");
    expect(repo.marcarOrdenPago).not.toHaveBeenCalled();
  });
});

describe("SolicitudesApplicationService - contrato firmado por Asociado en solicitud regular", () => {
  const contratoAdmin = {
    id: "contrato-1",
    url: "/uploads/contrato.pdf",
    nombre: "contrato.pdf",
    userId: null,
    uploadedBy: "sistema",
    categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
    requisito: null,
    estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
    createdAt: new Date("2026-09-20T10:00:00.000Z"),
  };
  const regular = (overrides: Partial<SolicitudRow> = {}) =>
    detalleMultistand({
      tipo: null,
      estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
      sgcEnabled: true,
      docsAdminCount: 1,
      docsAdjuntos: [contratoAdmin],
      revisiones: [revision(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE)],
      ...overrides,
    });
  const carga = (extra: Record<string, unknown>) => ({
    solicitudId: "sol-1",
    url: "/uploads/contrato-firmado.pdf",
    nombre: "contrato-firmado.pdf",
    userSub: "asociado-1",
    userEmail: "asociado@iimp.org.pe",
    userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO],
    tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
    subirFirmaAsociado: true,
    ...extra,
  });
  const preparar = (detalle: SolicitudRow) => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalle);
    const sgc = sgcMock();
    const aprobar = vi.spyOn(sgc, "aprobarPorContratoFirmadoCompleto").mockResolvedValue(true);
    return { repo, sgc, aprobar, svc: new SolicitudesApplicationService(repo, sgc) };
  };

  it("cliente + Gerencia con DD APTA: aprueba Asociado y SGC local sin enviar al SGC", async () => {
    const { repo, sgc, aprobar, svc } = preparar(regular());
    const ddApto = vi.fn().mockResolvedValue(true);

    await svc.uploadDocumento(carga({ firmadoCliente: true, firmadoGerencia: true, ddApto }));

    expect(ddApto).toHaveBeenCalled();
    expect(repo.crearDocumentoAdjunto).toHaveBeenCalledWith(
      "sol-1", "/uploads/contrato-firmado.pdf", "contrato-firmado.pdf", "user-1", "asociado@iimp.org.pe",
      TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO, null, null, undefined, ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
    );
    expect(repo.crearOActualizarRevision).toHaveBeenCalledWith(
      expect.objectContaining({ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO }),
    );
    expect(aprobar).toHaveBeenCalledWith("sol-1", "asociado@iimp.org.pe");
    expect(sgc.crearExpedienteDesdeSolicitud).not.toHaveBeenCalled();
    expect(sgc.enviarExpedienteAlSgc).not.toHaveBeenCalled();
    /* La regular ya tiene su revision del Asociado: no se vuelve a encolar. */
    expect(repo.crearRevisionInicial).not.toHaveBeenCalled();
  });

  it("cliente + Gerencia sin DD APTA: 409 y no registra nada", async () => {
    const { repo, aprobar, svc } = preparar(regular());

    await expect(
      svc.uploadDocumento(carga({ firmadoCliente: true, firmadoGerencia: true, ddApto: vi.fn().mockResolvedValue(false) })),
    ).rejects.toThrow(/Debida Diligencia/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
    expect(aprobar).not.toHaveBeenCalled();
  });

  it("cliente + Gerencia sin evaluador de DD: se trata como no APTA", async () => {
    const { repo, svc } = preparar(regular());

    await expect(svc.uploadDocumento(carga({ firmadoCliente: true, firmadoGerencia: true }))).rejects.toThrow(/Debida Diligencia/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("solo cliente: registra el firmado y sigue pendiente del Asociado (sin consultar la DD)", async () => {
    const { repo, aprobar, svc } = preparar(regular());
    const ddApto = vi.fn().mockResolvedValue(false);

    await svc.uploadDocumento(carga({ firmadoCliente: true, ddApto }));

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalled();
    expect(ddApto).not.toHaveBeenCalled();
    expect(repo.crearOActualizarRevision).not.toHaveBeenCalled();
    expect(aprobar).not.toHaveBeenCalled();
  });

  it.each([
    ["ya aprobada por el Asociado", { revisiones: [revision(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO)] }, /aprobada por el Asociado/],
    ["con expediente en el SGC", { sgcEstadoEnvio: "creado" }, /ya está en el SGC/],
    ["con documentos enviados al SGC", { sgcDocumentosEnviados: true }, /ya está en el SGC/],
    ["vinculada a un expediente del SGC", { sgcVinculo: { contractId: "c-1" } as unknown as SolicitudRow["sgcVinculo"] }, /ya está en el SGC/],
    ["sin contrato del administrador", { docsAdjuntos: [], docsAdminCount: 0 }, /contrato del administrador/],
    ["rechazada", { estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO }, /rechazada/],
    ["dada de baja", { flgActivo: false }, /dada de baja/],
  ])("rechaza la carga en una regular %s", async (_caso, overrides, mensaje) => {
    const { repo, aprobar, svc } = preparar(regular(overrides as Partial<SolicitudRow>));

    await expect(
      svc.uploadDocumento(carga({ firmadoCliente: true, firmadoGerencia: true, ddApto: vi.fn().mockResolvedValue(true) })),
    ).rejects.toThrow(mensaje);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
    expect(aprobar).not.toHaveBeenCalled();
  });
});

describe("SolicitudesApplicationService - correos reserva_empresa", () => {
  it("no envia correo al observar una reserva_empresa", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.OBSERVADO);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand({
      tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA,
      estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO,
      email: "cliente@empresa.pe",
      userId: "user-1",
      docsAdjuntos: [{
        id: "doc-1",
        url: "/uploads/doc-1.pdf",
        nombre: "doc-1.pdf",
        userId: "user-1",
        uploadedBy: "cliente@empresa.pe",
        categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
        requisito: ANEXOS_KEYS.FICHA_RUC,
        estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
        createdAt: new Date("2026-11-20T10:00:00.000Z"),
      }],
    }));
    repo.observarDocumentos = vi.fn().mockResolvedValue(1);
    repo.crearAlertaReserva = vi.fn().mockResolvedValue(undefined);
    const svc = new SolicitudesApplicationService(repo, sgcMock());
    vi.mocked(enviarEmailPlantilla).mockClear();

    await svc.revisar({
      solicitudId: "sol-1",
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.OBSERVADO,
      comentario: "Corrige la ficha RUC",
      documentosObservados: ["doc-1"],
      reviewerEmail: "asociado@iimp.org.pe",
    });

    expect(enviarEmailPlantilla).not.toHaveBeenCalled();
  });

  it("no envia correo manual para reserva_empresa", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalleMultistand({
      tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA,
      email: "cliente@empresa.pe",
      userId: "user-1",
    }));
    const svc = new SolicitudesApplicationService(repo);
    vi.mocked(enviarEmailPlantilla).mockClear();

    await svc.notificarCliente(
      {
        solicitudId: "sol-1",
        to: "cliente@empresa.pe",
        modo: MODOS_NOTIFICACION.PERSONALIZADO,
        idioma: "es",
      },
      {
        sub: "admin-1",
        email: "admin@iimp.org.pe",
        name: "Admin",
        roles: ["admin"],
        permissions: [PERMISSIONS.ADMIN_FULL],
      } as never,
    );

    expect(enviarEmailPlantilla).not.toHaveBeenCalled();
  });
});
describe("SolicitudesApplicationService - revision completa por vinculo del SGC (auspicios)", () => {
  const auspicio = () => detalleMultistand({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, tieneFacturacion: true });

  it("aprobar: Asociado aprobado + aprobacion local del SGC con el comentario del vinculo", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO);
    repo.detalle = vi.fn().mockResolvedValue(auspicio());
    const sgc = sgcMock();
    const aprobar = vi.spyOn(sgc, "aprobarPorContratoFirmadoCompleto").mockResolvedValue(true);
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.aprobarRevisionCompleta(auspicio(), "sgc", "Vinculado al expediente X");

    expect(repo.crearOActualizarRevision).toHaveBeenCalledWith(
      expect.objectContaining({ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO, comentario: "Vinculado al expediente X", reviewerEmail: "sgc" }),
    );
    expect(aprobar).toHaveBeenCalledWith("sol-1", "sgc");
    expect(repo.marcarOrdenPago).not.toHaveBeenCalled();
  });

  it("revertir: Asociado vuelve a pendiente y se quita la aprobacion local del SGC; no toca la Facturacion", async () => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    const sgc = sgcMock();
    const revertir = vi.spyOn(sgc, "revertirAprobacionLocal").mockResolvedValue(undefined);
    const svc = new SolicitudesApplicationService(repo, sgc);

    await svc.revertirRevisionCompleta("sol-1", "sgc", "Desvinculado");

    expect(repo.crearOActualizarRevision).toHaveBeenCalledWith(
      expect.objectContaining({ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.PENDIENTE, reviewerEmail: "sgc" }),
    );
    expect(revertir).toHaveBeenCalledWith("sol-1", "sgc");
    expect(repo.marcarOrdenPago).not.toHaveBeenCalled();
  });
});

describe("documentos adicionales del Asociado en solicitudes regulares", () => {
  const documento = (overrides: Partial<SolicitudRow["docsAdjuntos"][number]> = {}): SolicitudRow["docsAdjuntos"][number] => ({
    id: "doc-1",
    url: "/uploads/carta.pdf",
    nombre: "carta.pdf",
    userId: "user-1",
    uploadedBy: "asociado@iimp.org.pe",
    categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
    requisito: null,
    origen: ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
    estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
    createdAt: new Date("2026-12-20T10:00:00.000Z"),
    ...overrides,
  });
  const regular = (overrides: Partial<SolicitudRow> = {}) =>
    detalleMultistand({
      tipo: null,
      flgActivo: true,
      estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
      sgcEnabled: true,
      sgcEstadoEnvio: null,
      sgcLifecycleStatus: null,
      sgcStage: null,
      sgcDocumentosEnviados: false,
      docsAdjuntos: [],
      revisiones: [revision(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE)],
      ...overrides,
    });
  const carga = (extra: Record<string, unknown> = {}) => ({
    solicitudId: "sol-1",
    url: "/uploads/carta-nueva.pdf",
    nombre: "carta.pdf",
    userSub: "asociado-1",
    userEmail: "asociado@iimp.org.pe",
    userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO],
    tipo: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
    subirAnexoAsociado: true,
    ...extra,
  });
  const preparar = (detalle: SolicitudRow) => {
    const repo = repoMock(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.PENDIENTE);
    repo.detalle = vi.fn().mockResolvedValue(detalle);
    return { repo, svc: new SolicitudesApplicationService(repo, sgcMock()) };
  };

  it("se registra a nombre del cliente, con el Asociado como autor y sin aprobar nada", async () => {
    const { repo, svc } = preparar(regular());

    await svc.uploadDocumento(carga());

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalledWith(
      "sol-1", "/uploads/carta-nueva.pdf", "carta.pdf", "user-1", "asociado@iimp.org.pe",
      TIPOS_DOCUMENTO_SOLICITUD.ANEXO, null, null, undefined, ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
    );
    expect(repo.crearOActualizarRevision).not.toHaveBeenCalled();
    expect(repo.marcarDocumentosReemplazados).not.toHaveBeenCalled();
    expect(repo.marcarDocumentosReemplazadosPorIds).not.toHaveBeenCalled();
  });

  it("un nombre repetido recibe un numero para que ambos lleguen al SGC", async () => {
    const { repo, svc } = preparar(regular({ docsAdjuntos: [documento()] }));

    await svc.uploadDocumento(carga());

    expect(vi.mocked(repo.crearDocumentoAdjunto).mock.calls[0]?.[2]).toBe("carta (2).pdf");
  });

  it("devuelta por Legal: se puede adjuntar", async () => {
    const { repo, svc } = preparar(
      regular({ estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO, sgcEstadoEnvio: "creado", sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED, sgcStage: SGC_STAGES.INTERNAL_REVIEW }),
    );

    await svc.uploadDocumento(carga());

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalled();
  });

  /** Aprobada con el contrato firmado por cliente y Gerencia: Vigente local, nunca enviada al SGC. */
  const aprobadaSinSgc = (extra: Partial<SolicitudRow> = {}) =>
    regular({
      estadoSolicitud: ESTADOS_SOLICITUD.APROBADO,
      sgcEstadoEnvio: "pendiente",
      sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
      sgcAprobadoSinEnvio: true,
      revisiones: [revision(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO)],
      ...extra,
    });

  it("aprobada con el contrato firmado por cliente y Gerencia (sin SGC): se puede adjuntar", async () => {
    const { repo, svc } = preparar(aprobadaSinSgc());

    await svc.uploadDocumento(carga());

    expect(repo.crearDocumentoAdjunto).toHaveBeenCalledWith(
      "sol-1", "/uploads/carta-nueva.pdf", "carta.pdf", "user-1", "asociado@iimp.org.pe",
      TIPOS_DOCUMENTO_SOLICITUD.ANEXO, null, null, undefined, ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
    );
  });

  it.each([
    ["Legal revisando", { sgcEstadoEnvio: "creado", sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.DRAFT, sgcStage: SGC_STAGES.INTERNAL_REVIEW }, /Legal está revisando/],
    ["aprobada por el SGC aunque con bypass ya enviado", { sgcEstadoEnvio: "creado", sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE, sgcAprobadoSinEnvio: false }, /Legal ya aprobó/],
    ["aprobada por Legal", { sgcEstadoEnvio: "creado", sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE, sgcStage: SGC_STAGES.VALIDITY }, /Legal ya aprobó/],
    ["rechazada", { estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO }, /rechazada/],
    ["dada de baja", { flgActivo: false }, /dada de baja/],
  ])("%s: responde el motivo y no registra nada", async (_caso, datos, mensaje) => {
    const { repo, svc } = preparar(regular(datos));

    await expect(svc.uploadDocumento(carga())).rejects.toThrow(mensaje);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  it("no admite los documentos obligatorios, otros formatos ni a quien no es Asociado", async () => {
    const { repo, svc } = preparar(regular());

    await expect(svc.uploadDocumento(carga({ requisito: ANEXOS_KEYS.FICHA_RUC }))).rejects.toThrow(/solo admite documentos adicionales/);
    await expect(svc.uploadDocumento(carga({ url: "/uploads/datos.csv" }))).rejects.toThrow(/Formato no permitido/);
    await expect(svc.uploadDocumento(carga({ userPermissions: [PERMISSIONS.MIS_RESERVAS_VIEW] }))).rejects.toThrow(/Solo el Asociado/);
    expect(repo.crearDocumentoAdjunto).not.toHaveBeenCalled();
  });

  describe("quitar", () => {
    const quitar = (detalle: SolicitudRow, permisos: string[], userSub = "asociado-1") => {
      const { repo, svc } = preparar(detalle);
      repo.findDocumento = vi.fn().mockResolvedValue({
        id: "doc-1", userId: "user-1", solicitudId: "sol-1", createdAt: new Date("2026-12-20T10:00:00.000Z"),
        estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO, flgActivo: true,
        categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO, origen: ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
      });
      return { repo, resultado: svc.eliminarDocumento({ docId: "doc-1", userSub, userPermissions: permisos }) };
    };

    it("el Asociado lo quita antes de aprobar", async () => {
      const { repo, resultado } = quitar(regular(), [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO]);
      await resultado;
      expect(repo.eliminarDocumento).toHaveBeenCalledWith("doc-1");
    });

    it("despues de aprobar ya no", async () => {
      const aprobada = regular({ revisiones: [revision(REVISION_AREAS.ASOCIADO, RESULTADOS_APROBACION.APROBADO)] });
      const { repo, resultado } = quitar(aprobada, [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO]);
      await expect(resultado).rejects.toThrow(/antes de que el Asociado apruebe/);
      expect(repo.eliminarDocumento).not.toHaveBeenCalled();
    });

    it("aprobada con el contrato firmado por cliente y Gerencia (sin SGC): el Asociado lo quita", async () => {
      const { repo, resultado } = quitar(aprobadaSinSgc(), [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO]);
      await resultado;
      expect(repo.eliminarDocumento).toHaveBeenCalledWith("doc-1");
    });

    it("el cliente no puede quitar lo que subio el IIMP, aunque figure a su nombre", async () => {
      const { repo, resultado } = quitar(regular(), [PERMISSIONS.MIS_RESERVAS_VIEW], "user-1");
      await expect(resultado).rejects.toThrow(/lo subió el IIMP/);
      expect(repo.eliminarDocumento).not.toHaveBeenCalled();
    });
  });
});
