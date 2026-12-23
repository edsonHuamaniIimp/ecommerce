import { describe, it, expect, vi } from "vitest";
import { SgcIntegracionApplicationService } from "../sgc-integracion-service";
import type { SgcIntegracionConfig } from "../sgc-integracion-service";
import type {
  CrearSgcDocumentoData,
  ISgcRepository,
} from "@/domain/ports/sgc-repository";
import type { ISgcClient } from "@/domain/ports/sgc-client";
import type { IDocumentoOrigen } from "@/domain/ports/documento-origen";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { SgcExpedienteEntity } from "@/domain/models/sgc";
import { SgcApiError } from "@/domain/models/sgc";
import type { SolicitudRow } from "@/domain/models/entities";
import {
  SGC_APPROVAL_RESULT,
  SGC_DOCUMENT_CATEGORIES,
  SGC_DOCUMENTO_ESTADO,
  SGC_ESTADO_ENVIO,
  SGC_MOTIVO_CARGA_INICIAL,
  SGC_LIFECYCLE_STATUSES,
  SGC_OBSERVACION_ESTADOS,
  SGC_TITULOS_DOCUMENTO,
  ESTADOS_DOCUMENTO_SOLICITUD,
  ORIGENES_DOCUMENTO,
  TIPOS_DOCUMENTO_SOLICITUD,
} from "@/lib/shared/constants";
import { nombreArchivoSgc, sha256Hex } from "@/lib/shared/utils/sgc";
const CONFIG: SgcIntegracionConfig = {
  enabled: true,
  areaCode: "EVENTOS",
  contractTypeCode: "AUSPICIO",
};
const BYTES = new Uint8Array([1, 2, 3, 4]);
function expediente(): SgcExpedienteEntity {
  return {
    id: "exp-1",
    solicitudId: "sol-1",
    code: "STAND-1",
    contractId: "contract-1",
    estadoEnvio: SGC_ESTADO_ENVIO.CREADO,
    stage: null,
    lifecycleStatus: null,
    version: null,
    areaCode: "EVENTOS",
    contractTypeCode: "AUSPICIO",
    subsanacionMotivo: null,
    lastSyncedAt: null,
    lastError: null,
  };
}
function detalle(overrides: Partial<SolicitudRow> = {}): SolicitudRow {
  return {
    id: "sol-1",
    gessStandId: "g1",
    standCode: "STAND-1",
    standCodes: ["STAND-1"],
    tipoStand: null,
    medidas: null,
    empresa: "Expositor S.A.C.",
    email: null,
    userId: null,
    bloqueId: null,
    estado: null,
    estadoSolicitud: "aprobado",
    flgActivo: true,
    documentos: [],
    imagenes: [],
    docsAdjuntosCount: 0,
    clienteDocsAdjuntosCount: 0,
    docsAdminCount: 0,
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
function sgcRepoMock(
  existente: SgcExpedienteEntity | null = expediente(),
): ISgcRepository {
  return {
    findExpedientePorSolicitud: vi.fn().mockResolvedValue(existente),
    findExpedientePorContractId: vi.fn().mockResolvedValue(null),
    listarConContractId: vi.fn().mockResolvedValue([]),
    listarConEstadoEnvio: vi.fn().mockResolvedValue([]),
    crearExpediente: vi.fn(),
    actualizarExpediente: vi.fn(),
    crearDocumento: vi
      .fn()
      .mockImplementation((data: CrearSgcDocumentoData) =>
        Promise.resolve({
          id: "doc-1",
          currentVersionId: null,
          estado: SGC_DOCUMENTO_ESTADO.RESERVADO,
          ...data,
        }),
      ),
    actualizarDocumento: vi.fn(),
    crearSubsanacion: vi.fn(),
    listarSubsanaciones: vi.fn().mockResolvedValue([]),
    marcarSubsanacionReenviada: vi.fn().mockResolvedValue(undefined),
  };
}
function clientMock(
  outcome: string = SGC_APPROVAL_RESULT.ACCEPTED,
): ISgcClient {
  return {
    crearExpediente: vi.fn(),
    actualizarExpediente: vi.fn().mockResolvedValue(undefined),
    consultarExpediente: vi.fn().mockResolvedValue({ documents: [], missingDocuments: [] }),
    listarExpedientes: vi.fn(),
    reservarSubida: vi
      .fn()
      .mockResolvedValue({
        uploadUrl: "https://sgc/upload/1",
        headers: { "content-type": "application/pdf" },
        documentId: "document-1",
        versionId: "version-1",
        versionNumber: 1,
        expiresInSeconds: 300,
      }),
    transferirArchivo: vi.fn().mockResolvedValue(undefined),
    reservarSubidaCierre: vi.fn(), forzarFinalizado: vi.fn(), confirmarSubida: vi.fn().mockResolvedValue({ outcome }),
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
function documentoOrigenMock(): IDocumentoOrigen {
  return {
    leer: vi
      .fn()
      .mockResolvedValue({
        bytes: BYTES,
        mimeType: "application/pdf",
        fileName: "contrato.pdf",
      }),
  };
}
function solicitudRepoMock(
  row: SolicitudRow | null = detalle(),
): ISolicitudesRepository {
  return {
    listar: vi.fn(),
    detalle: vi.fn().mockResolvedValue(row), listarPorIds: vi.fn().mockResolvedValue([]),
    crearOActualizarRevision: vi.fn(),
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
    findDocumentoPorHashEnOtraSolicitud: vi.fn(),
    observarDocumentos: vi.fn(),
    marcarDocumentosReemplazados: vi.fn(),
    marcarDocumentosReemplazadosPorIds: vi.fn(),
    eliminarDocumento: vi.fn(),
    crearAlertaRevision: vi.fn(),
    crearAlertaRol: vi.fn(),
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
function build(
  repo: ISgcRepository,
  client: ISgcClient,
  origen: IDocumentoOrigen,
  solicitudRepo: ISolicitudesRepository,
) {
  return new SgcIntegracionApplicationService(
    solicitudRepo,
    repo,
    client,
    origen,
    CONFIG,
  );
}
describe("SgcIntegracionApplicationService.subirPiezaDocumental", () => {
  it("deberia reservar, transferir y confirmar una pieza nueva", async () => {
    const repo = sgcRepoMock();
    const client = clientMock();
    const svc = build(repo, client, documentoOrigenMock(), solicitudRepoMock());
    const doc = await svc.subirPiezaDocumental("sol-1", {
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      title: "Contrato v1",
      fileName: "contrato.pdf",
      mimeType: "application/pdf",
      bytes: BYTES,
    });
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        checksumSha256: await sha256Hex(BYTES),
        declaredMimeType: "application/pdf",
      }),
    );
    expect(client.transferirArchivo).toHaveBeenCalledWith(
      "https://sgc/upload/1",
      { "content-type": "application/pdf" },
      BYTES,
    );
    expect(client.confirmarSubida).toHaveBeenCalledWith("version-1");
    expect(repo.crearDocumento).toHaveBeenCalled();
    expect(repo.actualizarDocumento).toHaveBeenCalledWith(
      "document-1",
      expect.objectContaining({
        estado: SGC_DOCUMENTO_ESTADO.CONFIRMADO,
        currentVersionId: "version-1",
      }),
    );
    expect(doc?.estado).toBe(SGC_DOCUMENTO_ESTADO.CONFIRMADO);
  });

  it("renueva la reserva y versiona la misma pieza cuando la URL de subida expiro", async () => {
    const repo = sgcRepoMock();
    const client = clientMock();
    vi.mocked(client.reservarSubida)
      .mockResolvedValueOnce({
        uploadUrl: "https://sgc/upload/expired",
        headers: { "content-type": "application/pdf" },
        documentId: "document-1",
        versionId: "version-1",
        versionNumber: 1,
        expiresInSeconds: 300,
      })
      .mockResolvedValueOnce({
        uploadUrl: "https://sgc/upload/fresh",
        headers: { "content-type": "application/pdf" },
        documentId: "document-1",
        versionId: "version-2",
        versionNumber: 2,
        expiresInSeconds: 300,
      });
    vi.mocked(client.transferirArchivo)
      .mockRejectedValueOnce(new SgcApiError("Subida rechazada por el almacenamiento: 403 - Request has expired", 403))
      .mockResolvedValueOnce(undefined);
    const svc = build(repo, client, documentoOrigenMock(), solicitudRepoMock());

    const doc = await svc.subirPiezaDocumental("sol-1", {
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      title: "Contrato v1",
      fileName: "contrato.pdf",
      mimeType: "application/pdf",
      bytes: BYTES,
    });

    expect(client.reservarSubida).toHaveBeenCalledTimes(2);
    expect(client.reservarSubida).toHaveBeenLastCalledWith(
      "contract-1",
      expect.objectContaining({ documentId: "document-1" }),
      { idempotencySuffix: expect.stringMatching(/^retry\//) },
    );
    expect(client.transferirArchivo).toHaveBeenLastCalledWith(
      "https://sgc/upload/fresh",
      { "content-type": "application/pdf" },
      BYTES,
    );
    expect(client.confirmarSubida).toHaveBeenCalledWith("version-2");
    expect(doc?.currentVersionId).toBe("version-2");
  });
  it("deberia marcar la version como rechazada sin lanzar", async () => {
    const svc = build(
      sgcRepoMock(),
      clientMock(SGC_APPROVAL_RESULT.REJECTED),
      documentoOrigenMock(),
      solicitudRepoMock(),
    );
    const doc = await svc.subirPiezaDocumental("sol-1", {
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      title: "Contrato v1",
      fileName: "contrato.pdf",
      mimeType: "application/pdf",
      bytes: BYTES,
    });
    expect(doc?.estado).toBe(SGC_DOCUMENTO_ESTADO.RECHAZADO);
  });
  it("deberia crear una version nueva sin crear otra pieza cuando recibe documentId", async () => {
    const repo = sgcRepoMock();
    const client = clientMock();
    const svc = build(repo, client, documentoOrigenMock(), solicitudRepoMock());
    await svc.subirPiezaDocumental("sol-1", {
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      title: "Contrato v2",
      fileName: "contrato-v2.pdf",
      mimeType: "application/pdf",
      bytes: BYTES,
      documentId: "document-1",
    });
    expect(repo.crearDocumento).not.toHaveBeenCalled();
    expect(repo.actualizarDocumento).toHaveBeenCalledWith(
      "document-1",
      expect.objectContaining({ estado: SGC_DOCUMENTO_ESTADO.RESERVADO }),
    );
  });
  it("deberia no hacer nada si la integracion esta deshabilitada", async () => {
    const repo = sgcRepoMock();
    const client = clientMock();
    const svc = new SgcIntegracionApplicationService(
      solicitudRepoMock(),
      repo,
      client,
      documentoOrigenMock(),
      { ...CONFIG, enabled: false },
    );
    const doc = await svc.subirPiezaDocumental("sol-1", {
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      title: "x",
      fileName: "x.pdf",
      mimeType: "application/pdf",
      bytes: BYTES,
    });
    expect(doc).toBeNull();
    expect(client.reservarSubida).not.toHaveBeenCalled();
  });
  it("deberia no subir si el expediente aun no tiene contractId", async () => {
    const repo = sgcRepoMock({ ...expediente(), contractId: null });
    const client = clientMock();
    const svc = build(repo, client, documentoOrigenMock(), solicitudRepoMock());
    const doc = await svc.subirPiezaDocumental("sol-1", {
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      title: "x",
      fileName: "x.pdf",
      mimeType: "application/pdf",
      bytes: BYTES,
    });
    expect(doc).toBeNull();
    expect(client.reservarSubida).not.toHaveBeenCalled();
  });
});
describe("SgcIntegracionApplicationService.subirDocumentoDesdeUrl", () => {
  it("deberia leer el binario desde el origen y subirlo", async () => {
    const client = clientMock();
    const origen = documentoOrigenMock();
    const svc = build(sgcRepoMock(), client, origen, solicitudRepoMock());
    await svc.subirDocumentoDesdeUrl("sol-1", {
      category: SGC_DOCUMENT_CATEGORIES.ANNEX,
      title: "Anexo 1",
      url: "/uploads/anexo.pdf",
    });
    expect(origen.leer).toHaveBeenCalledWith("/uploads/anexo.pdf");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        declaredMimeType: "application/pdf",
        documentId: null,
        /* El SGC exige un replacementReason no vacio tambien en la carga inicial. */ replacementReason:
          SGC_MOTIVO_CARGA_INICIAL,
      }),
    );
  });
  it("deberia conservar el replacementReason explicito (subsanacion)", async () => {
    const client = clientMock();
    const svc = build(
      sgcRepoMock(),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(),
    );
    await svc.subsanarContrato("sol-1", {
      url: "/uploads/contrato-v2.pdf",
      title: "Contrato v2",
      documentId: "doc-1",
    });
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        documentId: "doc-1",
        replacementReason: expect.any(String),
      }),
    );
    /* Tras subir la correccion se reabre el tramite (POST /resend). */ expect(
      client.reabrirExpediente,
    ).toHaveBeenCalledWith(
      "contract-1",
      expect.stringContaining("stands/resend/"),
    );
  });
});
describe("SgcIntegracionApplicationService.subirContratoDeSolicitud", () => {
  it("usa el documento legacy (columna documentos) cuando no hay docsAdjuntos", async () => {
    const client = clientMock();
    const origen = documentoOrigenMock();
    const row = detalle({
      documentos: ["/uploads/legacy.pdf"],
      docsAdjuntos: [],
    });
    const svc = build(sgcRepoMock(), client, origen, solicitudRepoMock(row));
    const doc = await svc.subirContratoDeSolicitud("sol-1");
    expect(doc).not.toBeNull();
    expect(origen.leer).toHaveBeenCalledWith("/uploads/legacy.pdf");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({ category: SGC_DOCUMENT_CATEGORIES.CONTRACT }),
    );
  });
});
describe("SgcIntegracionApplicationService.subirAnexosDeSolicitud", () => {
  it("deberia empujar cada adjunto del cliente como anexo (con contrato del admin)", async () => {
    const client = clientMock();
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [
        {
          id: "d0",
          url: "/uploads/contrato.pdf",
          nombre: "contrato.pdf",
          userId: null,
          uploadedBy: "admin@iimp.org.pe",
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
        {
          id: "d1",
          url: "/uploads/a.pdf",
          nombre: "a.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
        {
          id: "d2",
          url: "/uploads/b.pdf",
          nombre: "b.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
      ],
    });
    const svc = build(
      sgcRepoMock(),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    const docs = await svc.subirAnexosDeSolicitud("sol-1");
    expect(docs).toHaveLength(2);
    expect(client.reservarSubida).toHaveBeenCalledTimes(2);
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({ category: SGC_DOCUMENT_CATEGORIES.ANNEX }),
    );
  });

  it("envia todos los documentos adicionales, incluidos los que adjunto el Asociado", async () => {
    const client = clientMock();
    const adicional = (id: string, nombre: string, origen: string | null) => ({
      id, url: `/uploads/${id}.pdf`, nombre, userId: "user-1", uploadedBy: null,
      categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO, requisito: null, origen, createdAt: new Date(),
    });
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [
        adicional("d1", "carta.pdf", null),
        adicional("d2", "carta (2).pdf", ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO),
        adicional("d3", "poder especial.pdf", ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO),
      ],
    });
    const svc = build(sgcRepoMock(), client, documentoOrigenMock(), solicitudRepoMock(row));

    await svc.subirAnexosDeSolicitud("sol-1");

    const titulos = vi.mocked(client.reservarSubida).mock.calls.map(([, reserva]) => reserva.title).sort();
    expect(titulos).toEqual(["carta", "carta (2)", "poder especial"]);
  });
  it("envia titulo legible y fileName del requisito (no el nombre random)", async () => {
    const client = clientMock();
    const url = "/uploads/1792421435025_jwc6v4.pdf";
    const hash = (await sha256Hex(new TextEncoder().encode(url))).slice(0, 6);
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [
        {
          id: "d1",
          url,
          nombre: "1792421435025_jwc6v4.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: "anexo",
          requisito: "vigencia-poder",
          createdAt: new Date(),
        },
      ],
    });
    const svc = build(sgcRepoMock(), client, documentoOrigenMock(), solicitudRepoMock(row));
    await svc.subirAnexosDeSolicitud("sol-1");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        title: "Vigencia de Poder (o equivalente, en caso de empresa extranjera)",
        fileName: `vigencia-poder-stand-1-${hash}.pdf`,
      }),
    );
  });
  it("no duplica anexos legacy cuyo fileName no incluye el stand", async () => {
    const client = clientMock();
    const url = "/uploads/1792421435025_jwc6v4.pdf";
    const hash = (await sha256Hex(new TextEncoder().encode(url))).slice(0, 6);
    vi.mocked(client.consultarExpediente).mockResolvedValue({
      documents: [{
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        title: "Vigencia de Poder (o equivalente, en caso de empresa extranjera)",
        currentFileName: `vigencia-poder-${hash}.pdf`,
      }],
    } as never);
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [{
        id: "d1",
        url,
        nombre: "1792421435025_jwc6v4.pdf",
        userId: "user-1",
        uploadedBy: null,
        categoria: "anexo",
        requisito: "vigencia-poder",
        createdAt: new Date(),
      }],
    });
    const svc = build(sgcRepoMock(), client, documentoOrigenMock(), solicitudRepoMock(row));
    const docs = await svc.subirAnexosDeSolicitud("sol-1");
    expect(docs).toHaveLength(0);
    expect(client.reservarSubida).not.toHaveBeenCalled();
  });

  it("reenvia una version nueva aunque el requisito y el titulo coincidan", async () => {
    const client = clientMock();
    vi.mocked(client.consultarExpediente).mockResolvedValue({
      documents: [{
        documentId: "sgc-doc-1",
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        title: "Vigencia de Poder (o equivalente, en caso de empresa extranjera)",
        currentFileName: "vigencia-poder-aaaaaa.pdf",
      }],
    } as never);
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [{
        id: "d1",
        url: "/uploads/vigencia-poder-corregida.pdf",
        nombre: "Vigencia de Poder corregida.pdf",
        userId: "user-1",
        uploadedBy: null,
        categoria: "anexo",
        requisito: "vigencia-poder",
        createdAt: new Date(),
      }],
    });
    const svc = build(
      sgcRepoMock({ ...expediente(), lifecycleStatus: SGC_LIFECYCLE_STATUSES.REJECTED }),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    await svc.subirAnexosDeSolicitud("sol-1");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        documentId: "sgc-doc-1",
        replacementReason: expect.any(String),
      }),
    );
  });

  /* Subsanacion: solo se envia lo que el SGC observo (caso ULMA: el SGC no tenia ningun anexo
   * y el reenvio habria subido tambien los originales y una foto suelta). */
  describe("soloObservado: la subsanacion solo envia lo observado", () => {
    const antes = new Date("2026-10-21T01:44:00.000Z");
    const despues = new Date("2026-11-19T21:43:00.000Z");
    const anexo = (id: string, url: string, extra: Record<string, unknown>) => ({
      id,
      url,
      nombre: `${id}.pdf`,
      userId: "user-1",
      uploadedBy: null,
      categoria: "anexo",
      requisito: null,
      createdAt: despues,
      ...extra,
    });

    it("grupo de piezas: sube las piezas y no los originales ni archivos sueltos", async () => {
      const piezasSgc = [
        { id: "p1", title: "Vigencia actualizada", acceptedDocumentId: null },
        { id: "p2", title: "DNI del apoderado", acceptedDocumentId: null },
        { id: "p3", title: "Ficha RUC actualizada", acceptedDocumentId: null },
      ];
      const grupo = {
        observationId: "obs-grupo",
        title: "Se solicita documentos",
        category: "annex",
        status: SGC_OBSERVACION_ESTADOS.OPEN,
        expectedDocuments: 3,
        documentsMissing: 3,
        pieces: piezasSgc,
      };
      const docsLocales = [
        anexo("orig-ruc", "/uploads/orig-ruc.pdf", { requisito: "ficha-ruc", createdAt: antes }),
        anexo("orig-vig", "/uploads/orig-vig.pdf", { requisito: "vigencia-poder", createdAt: antes }),
        anexo("suelto", "/uploads/suelto.jpg", { nombre: "Representante legal.jpg" }),
        ...piezasSgc.map((p) => anexo(`pieza-${p.id}`, `/uploads/${p.id}.pdf`, { sgcObservationId: "obs-grupo", sgcPieceId: p.id, sgcTitle: p.title })),
      ];
      const preparar = () => {
        const client = clientMock();
        vi.mocked(client.consultarExpediente).mockResolvedValue({ documents: [], missingDocuments: [grupo] } as never);
        const svc = build(
          sgcRepoMock({
            ...expediente(),
            lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
            observaciones: [{ ...grupo, message: "Falta adjuntar", createdAt: "2026-11-19T16:10:00.000Z", documentId: null, requiresNewDocument: true }],
          }),
          client,
          documentoOrigenMock(),
          solicitudRepoMock(detalle({ userId: "user-1", docsAdjuntos: docsLocales })),
        );
        return { client, svc };
      };

      const { client, svc } = preparar();
      await svc.subirAnexosDeSolicitud("sol-1", { soloObservado: true });
      const reservas = vi.mocked(client.reservarSubida).mock.calls.map(([, input]) => input);
      expect(reservas).toHaveLength(3);
      expect(reservas.map((r) => r.pieceId).sort()).toEqual(["p1", "p2", "p3"]);
      expect(reservas.every((r) => r.observationId === "obs-grupo")).toBe(true);

      /* Sin la opcion se mantiene el comportamiento de carga completa (envio inicial). */
      const completo = preparar();
      await completo.svc.subirAnexosDeSolicitud("sol-1");
      expect(vi.mocked(completo.client.reservarSubida).mock.calls.length).toBeGreaterThan(3);
    });

    /* Caso ESAN: devolucion sin observaciones; Legal pidio la Vigencia solo en su comentario. */
    it("devolucion sin detalle: envia lo subido despues de la devolucion y nada anterior", async () => {
      const TITULO = "Vigencia de Poder (o equivalente, en caso de empresa extranjera)";
      const devolucion = "2026-11-23T15:21:52.725Z";
      const client = clientMock();
      vi.mocked(client.consultarExpediente).mockResolvedValue({
        lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
        updatedAt: devolucion,
        documents: [{
          documentId: "sgc-vig",
          category: SGC_DOCUMENT_CATEGORIES.ANNEX,
          title: TITULO,
          currentFileName: "vigencia-poder-367-8c5949.pdf",
          observations: [{ observationId: "obs-vieja", documentId: "sgc-vig", status: SGC_OBSERVACION_ESTADOS.RESOLVED, message: "Corrige" }],
        }],
        missingDocuments: [],
      } as never);
      const svc = build(
        sgcRepoMock({
          ...expediente(),
          lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
          observaciones: [{ observationId: "devolucion-sin-obs-v5", category: "contract", documentId: "sgc-contrato", message: "Firma de nuevo", status: SGC_OBSERVACION_ESTADOS.OPEN, requiresDocumentChange: true, createdAt: devolucion }],
        }),
        client,
        documentoOrigenMock(),
        solicitudRepoMock(detalle({
          userId: "user-1",
          docsAdjuntos: [
            anexo("ruc-viejo", "/uploads/ruc-viejo.pdf", { requisito: "ficha-ruc", createdAt: new Date("2026-11-13T15:38:00.000Z") }),
            anexo("vig-nueva", "/uploads/vig-nueva.pdf", { requisito: "vigencia-poder", createdAt: new Date("2026-11-24T19:00:00.000Z") }),
          ],
        })),
      );
      await svc.subirAnexosDeSolicitud("sol-1", { soloObservado: true });
      expect(client.reservarSubida).toHaveBeenCalledTimes(1);
      expect(client.reservarSubida).toHaveBeenCalledWith("contract-1", expect.objectContaining({ documentId: "sgc-vig", title: TITULO }));
    });

    it("observacion individual: versiona el documento observado y omite anexos no observados", async () => {
      const TITULO = "Vigencia de Poder (o equivalente, en caso de empresa extranjera)";
      const client = clientMock();
      vi.mocked(client.consultarExpediente).mockResolvedValue({
        documents: [{
          documentId: "sgc-vig",
          category: SGC_DOCUMENT_CATEGORIES.ANNEX,
          title: TITULO,
          currentFileName: "vigencia-poder-aaaaaa.pdf",
          observations: [{ observationId: "obs-vig", documentId: "sgc-vig", status: SGC_OBSERVACION_ESTADOS.OPEN, message: "Corrige" }],
        }],
        missingDocuments: [],
      } as never);
      const svc = build(
        sgcRepoMock({
          ...expediente(),
          lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
          observaciones: [{ observationId: "obs-vig", documentId: "sgc-vig", title: TITULO, message: "Corrige", status: SGC_OBSERVACION_ESTADOS.OPEN, requiresDocumentChange: true, createdAt: "2026-11-19T16:10:00.000Z" }],
        }),
        client,
        documentoOrigenMock(),
        solicitudRepoMock(detalle({
          userId: "user-1",
          docsAdjuntos: [
            anexo("vig-nueva", "/uploads/vig-nueva.pdf", { requisito: "vigencia-poder" }),
            anexo("ruc-nuevo", "/uploads/ruc-nuevo.pdf", { requisito: "ficha-ruc" }),
          ],
        })),
      );
      await svc.subirAnexosDeSolicitud("sol-1", { soloObservado: true });
      expect(client.reservarSubida).toHaveBeenCalledTimes(1);
      expect(client.reservarSubida).toHaveBeenCalledWith("contract-1", expect.objectContaining({ documentId: "sgc-vig", title: TITULO }));
    });

    /* Casos ISC/EXCELLENCE: el SGC marca solo el contrato y el comentario pide la Vigencia. */
    describe("devolucion que solo marca el contrato", () => {
      const TITULO = "Vigencia de Poder (o equivalente, en caso de empresa extranjera)";
      const devolucion = "2026-11-25T20:11:51.000Z";
      const preparar = (falla = false) => {
        const client = clientMock();
        vi.mocked(client.consultarExpediente).mockResolvedValue({
          lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
          lastReturn: { returnId: "r1", reason: "Corregir el contrato. Comentario: adjuntar Vigencia actualizada.", requiresDocumentChange: true, occurredAt: devolucion, resolvedAt: null },
          documents: [
            { documentId: "sgc-contrato", category: SGC_DOCUMENT_CATEGORIES.CONTRACT, title: "Contrato", observations: [{ observationId: "obs-c", documentId: "sgc-contrato", status: SGC_OBSERVACION_ESTADOS.OPEN, message: "Corrige el contrato" }] },
            { documentId: "sgc-vig", category: SGC_DOCUMENT_CATEGORIES.ANNEX, title: TITULO, currentFileName: "vigencia-poder-111111.pdf", observations: [] },
          ],
          missingDocuments: [],
        } as never);
        if (falla) vi.mocked(client.reservarSubida).mockRejectedValue(new Error("SGC 409: pieza ajena"));
        const svc = build(
          sgcRepoMock({
            ...expediente(),
            lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
            observaciones: [{ observationId: "obs-c", documentId: "sgc-contrato", category: "contract", title: "Contrato", message: "Corrige el contrato", status: SGC_OBSERVACION_ESTADOS.OPEN, requiresDocumentChange: true, createdAt: devolucion }],
          }),
          client,
          documentoOrigenMock(),
          solicitudRepoMock(detalle({
            userId: "user-1",
            docsAdjuntos: [
              anexo("ruc-viejo", "/uploads/ruc-viejo.pdf", { requisito: "ficha-ruc", createdAt: new Date("2026-11-13T15:38:00.000Z") }),
              anexo("vig-nueva", "/uploads/vig-nueva.pdf", { requisito: "vigencia-poder", createdAt: new Date("2026-11-26T10:00:00.000Z") }),
            ],
          })),
        );
        return { client, svc };
      };

      it("envia lo que el cliente subio despues de la devolucion y nada anterior", async () => {
        const { client, svc } = preparar();
        await svc.subirAnexosDeSolicitud("sol-1", { soloObservado: true });
        expect(client.reservarSubida).toHaveBeenCalledTimes(1);
        expect(client.reservarSubida).toHaveBeenCalledWith("contract-1", expect.objectContaining({ documentId: "sgc-vig", title: TITULO }));
      });

      it("si el SGC rechaza ese extra, no frena el reenvio", async () => {
        const { svc } = preparar(true);
        await expect(svc.subirAnexosDeSolicitud("sol-1", { soloObservado: true })).resolves.toEqual([]);
      });
    });
  });

  /* Caso SCANIA: tras una subsanacion el original (requisito) sigue "activo" junto a la
   * correccion vinculada al SGC. En la ronda siguiente el original se subia como version
   * nueva encima de la correccion. */
  describe("no regresa un documento corregido al original", () => {
    const TITULO = "Vigencia de Poder (o equivalente, en caso de empresa extranjera)";
    const urlOriginal = "/uploads/original-vigencia.pdf";
    const urlCorregida = "/uploads/corregida-vigencia.pdf";
    const original = {
      id: "orig",
      url: urlOriginal,
      nombre: "original-vigencia.pdf",
      userId: "user-1",
      uploadedBy: null,
      categoria: "anexo",
      requisito: "vigencia-poder",
      createdAt: new Date("2026-10-23T00:42:00.000Z"),
    };
    const corregida = {
      id: "corr",
      url: urlCorregida,
      nombre: "corregida-vigencia.pdf",
      userId: "user-1",
      uploadedBy: null,
      categoria: "anexo",
      requisito: null,
      sgcObservationId: "obs-vigencia",
      sgcDocumentId: "sgc-doc-1",
      sgcTitle: TITULO,
      createdAt: new Date("2026-11-19T23:29:14.000Z"),
    };

    async function ejecutar(observaciones: Array<Record<string, unknown>>, nombreVigenteEnSgc: string) {
      const client = clientMock();
      vi.mocked(client.consultarExpediente).mockResolvedValue({
        documents: [{
          documentId: "sgc-doc-1",
          category: SGC_DOCUMENT_CATEGORIES.ANNEX,
          title: TITULO,
          currentFileName: nombreVigenteEnSgc,
          observations: observaciones,
        }],
        missingDocuments: [],
      } as never);
      const row = detalle({ userId: "user-1", docsAdjuntos: [original, corregida] });
      const svc = build(
        sgcRepoMock({ ...expediente(), lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED }),
        client,
        documentoOrigenMock(),
        solicitudRepoMock(row),
      );
      await svc.subirAnexosDeSolicitud("sol-1");
      return client;
    }

    it("con la observacion resuelta, ninguno de los dos se reenvia", async () => {
      const client = await ejecutar(
        [{ observationId: "obs-vigencia", status: SGC_OBSERVACION_ESTADOS.RESOLVED, message: "Corrige", requiresDocumentChange: true }],
        "vigencia-de-poder-corregida-aaaaaa.pdf",
      );
      expect(client.reservarSubida).not.toHaveBeenCalled();
    });

    it("con la correccion ya vigente en el SGC, el original no se sube como version nueva", async () => {
      const hash = (await sha256Hex(new TextEncoder().encode(urlCorregida))).slice(0, 6);
      const client = await ejecutar(
        [],
        nombreArchivoSgc({ titulo: TITULO, nombreOriginal: corregida.nombre, identificador: "STAND-1", hash }),
      );
      expect(client.reservarSubida).not.toHaveBeenCalled();
    });
  });

  it("versiona un anexo arbitrario por documentId aunque el titulo coincida", async () => {
    const client = clientMock();
    const titulo = "Vigencia de poder de Apoderado Clase A";
    vi.mocked(client.consultarExpediente).mockResolvedValue({
      documents: [{
        documentId: "sgc-doc-arbitrario",
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        title: titulo,
        currentFileName: "vigencia-poder-anterior.pdf",
      }],
    } as never);
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [{
        id: "d-arbitrario",
        url: "/uploads/vigencia-poder-clase-a.pdf",
        nombre: "vigencia-poder-clase-a.pdf",
        userId: "user-1",
        uploadedBy: null,
        categoria: "anexo",
        requisito: null,
        sgcObservationId: "obs-arbitraria",
        sgcDocumentId: "sgc-doc-arbitrario",
        sgcTitle: titulo,
        createdAt: new Date(),
      }],
    });
    const svc = build(
      sgcRepoMock({
        ...expediente(),
        lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
        observaciones: [{
          observationId: "obs-arbitraria",
          documentId: "sgc-doc-arbitrario",
          title: titulo,
          message: "Adjunta la vigencia de poder del apoderado Clase A",
          status: "open",
          createdAt: new Date("2026-11-01T00:00:00.000Z").toISOString(),
        }],
      }),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    await svc.subirAnexosDeSolicitud("sol-1");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        title: titulo,
        documentId: "sgc-doc-arbitrario",
        replacementReason: expect.any(String),
      }),
    );
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.not.objectContaining({ observationId: expect.anything() }),
    );
  });

  it("envia observationId y pieceId solo cuando la observacion es un grupo v11", async () => {
    const client = clientMock();
    const row = detalle({
      sgcObservaciones: [{
        observationId: "obs-grupo",
        documentId: null,
        title: "Vigencia y DNI adicionales",
        message: "Falta adjuntar vigencia y DNI adicionales.",
        pieces: [{ id: "piece-1", title: "Vigencia adicional", acceptedDocumentId: null }],
        status: "open",
        createdAt: new Date().toISOString(),
      }],
      docsAdjuntos: [{
        id: "d-pieza",
        url: "/uploads/vigencia-adicional.pdf",
        nombre: "vigencia-adicional.pdf",
        userId: "user-1",
        uploadedBy: null,
        categoria: "anexo",
        requisito: null,
        sgcObservationId: "obs-grupo",
        sgcPieceId: "piece-1",
        sgcDocumentId: null,
        sgcTitle: "Vigencia adicional",
        createdAt: new Date(),
      }],
    });
    const svc = build(
      sgcRepoMock({
        ...expediente(),
        lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
        observaciones: [{
          observationId: "obs-grupo",
          documentId: null,
          title: "Vigencia y DNI adicionales",
          message: "Falta adjuntar vigencia y DNI adicionales.",
          pieces: [{ id: "piece-1", title: "Vigencia adicional", acceptedDocumentId: null }],
          status: "open",
          createdAt: new Date().toISOString(),
        }],
      }),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    await svc.subirAnexosDeSolicitud("sol-1");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        observationId: "obs-grupo",
        pieceId: "piece-1",
      }),
    );
  });


  it("envia observationId para un grupo antiguo sin pieces", async () => {
    const client = clientMock();
    const observacion = {
      observationId: "obs-grupo-antiguo",
      documentId: null,
      title: "Documentos adicionales del representante",
      message: "Falta adjuntar los documentos del representante.",
      expectedDocuments: 2,
      expectedDocumentTitles: ["Vigencia de poder", "DNI"],
      status: "open",
      createdAt: new Date().toISOString(),
    };
    const row = detalle({
      sgcObservaciones: [observacion],
      docsAdjuntos: [
        {
          id: "d-vigencia",
          url: "/uploads/vigencia.pdf",
          nombre: "vigencia.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: "anexo",
          requisito: null,
          sgcObservationId: "obs-grupo-antiguo",
          sgcPieceId: null,
          sgcDocumentId: null,
          sgcTitle: "Vigencia de poder",
          createdAt: new Date(),
        },
        {
          id: "d-dni",
          url: "/uploads/dni.pdf",
          nombre: "dni.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: "anexo",
          requisito: null,
          sgcObservationId: "obs-grupo-antiguo",
          sgcPieceId: null,
          sgcDocumentId: null,
          sgcTitle: "DNI",
          createdAt: new Date(),
        },
      ],
    });
    const svc = build(
      sgcRepoMock({
        ...expediente(),
        lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
        observaciones: [observacion],
      }),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    await svc.subirAnexosDeSolicitud("sol-1");
    expect(client.reservarSubida).toHaveBeenCalledTimes(2);
    for (const call of vi.mocked(client.reservarSubida).mock.calls) {
      expect(call[1]).toEqual(expect.objectContaining({ observationId: "obs-grupo-antiguo" }));
      expect(call[1]).not.toEqual(expect.objectContaining({ pieceId: expect.anything() }));
    }
  });


  it("reutiliza el documentId legacy al reemplazar un anexo con nombre random", async () => {
    const client = clientMock();
    vi.mocked(client.consultarExpediente).mockResolvedValue({
      documents: [{
        documentId: "sgc-legacy-1",
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        title: "1792421435025_jwc6v4.pdf",
        currentFileName: "1792421435025_jwc6v4.pdf",
      }],
    } as never);
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [
        {
          id: "d-old",
          url: "/uploads/1792421435025_jwc6v4.pdf",
          nombre: "1792421435025_jwc6v4.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: "anexo",
          requisito: "vigencia-poder",
          estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO,
          createdAt: new Date("2026-10-01T00:00:00.000Z"),
        },
        {
          id: "d-new",
          url: "/uploads/vigencia-corregida.pdf",
          nombre: "Vigencia corregida.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: "anexo",
          requisito: "vigencia-poder",
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          createdAt: new Date("2026-10-02T00:00:00.000Z"),
        },
      ],
    });
    const svc = build(
      sgcRepoMock({ ...expediente(), lifecycleStatus: SGC_LIFECYCLE_STATUSES.REJECTED }),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    await svc.subirAnexosDeSolicitud("sol-1");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        documentId: "sgc-legacy-1",
        replacementReason: expect.any(String),
      }),
    );
  });

  it("no repite como anexo un documento con el mismo nombre que el contrato", async () => {
    const client = clientMock();
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [
        {
          id: "d0",
          url: "/uploads/contrato.pdf",
          nombre: "a.pdf",
          userId: null,
          uploadedBy: "admin@iimp.org.pe",
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
        {
          id: "d1",
          url: "/uploads/a-otra-url.pdf",
          nombre: "a.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
        {
          id: "d2",
          url: "/uploads/b.pdf",
          nombre: "b.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
      ],
    });
    const svc = build(
      sgcRepoMock(),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    /* El contrato del admin se llama "a.pdf"; el anexo "a.pdf" (otra URL) se excluye por nombre -> solo b.pdf */ const docs =
      await svc.subirAnexosDeSolicitud("sol-1");
    expect(docs).toHaveLength(1);
  });
  it("infiere observationId y pieceId desde el titulo cuando el archivo local no los guardo", async () => {
    const client = clientMock();
    const observacion = {
      observationId: "obs-inferida",
      documentId: null,
      title: "Representante adicional",
      message: "Falta adjuntar los documentos del representante.",
      pieces: [
        { id: "piece-vigencia", title: "Vigencia de poder", acceptedDocumentId: null },
        { id: "piece-dni", title: "DNI", acceptedDocumentId: null },
      ],
      status: "open",
      createdAt: new Date().toISOString(),
    };
    const row = detalle({
      sgcObservaciones: [observacion],
      docsAdjuntos: [{
        id: "d-inferida",
        url: "/uploads/vigencia-inferida.pdf",
        nombre: "vigencia-inferida.pdf",
        userId: "user-1",
        uploadedBy: null,
        categoria: "anexo",
        requisito: null,
        sgcObservationId: null,
        sgcPieceId: null,
        sgcDocumentId: null,
        sgcTitle: "Vigencia de poder",
        createdAt: new Date(),
      }],
    });
    const svc = build(
      sgcRepoMock({
        ...expediente(),
        lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
        observaciones: [observacion],
      }),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    await svc.subirAnexosDeSolicitud("sol-1");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        observationId: "obs-inferida",
        pieceId: "piece-vigencia",
      }),
    );
  });

  it("deberia excluir el documento del admin (userId null) de los anexos", async () => {
    const client = clientMock();
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [
        {
          id: "admin",
          url: "/uploads/contrato.pdf",
          nombre: "contrato.pdf",
          userId: null,
          uploadedBy: "admin@iimp.org.pe",
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
        {
          id: "cli",
          url: "/uploads/evidencia.pdf",
          nombre: "evidencia.pdf",
          userId: "user-1",
          uploadedBy: "cli@x.pe",
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
      ],
    });
    const svc = build(
      sgcRepoMock(),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    const docs = await svc.subirAnexosDeSolicitud("sol-1");
    expect(docs).toHaveLength(1);
    expect(client.reservarSubida).toHaveBeenCalledTimes(1);
  });
  it("deberia excluir el contrato firmado del cliente de los anexos", async () => {
    const client = clientMock();
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [
        {
          id: "d0",
          url: "/uploads/contrato.pdf",
          nombre: "contrato.pdf",
          userId: null,
          uploadedBy: "admin@iimp.org.pe",
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
        {
          id: "d1",
          url: "/uploads/firmado.pdf",
          nombre: "firmado.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: "contrato_firmado",
          requisito: null,
          createdAt: new Date(),
        },
        {
          id: "d2",
          url: "/uploads/anexo.pdf",
          nombre: "anexo.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: "anexo",
          requisito: null,
          createdAt: new Date(),
        },
      ],
    });
    const svc = build(
      sgcRepoMock(),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    const docs = await svc.subirAnexosDeSolicitud("sol-1");
    expect(docs).toHaveLength(1);
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({ category: SGC_DOCUMENT_CATEGORIES.ANNEX }),
    );
  });
});
describe("SgcIntegracionApplicationService.subirContratoDeSolicitud", () => {
  it("deberia subir el documento del admin (userId null) como contrato", async () => {
    const client = clientMock();
    const origen = documentoOrigenMock();
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [
        {
          id: "admin",
          url: "/uploads/contrato.pdf",
          nombre: "contrato.pdf",
          userId: null,
          uploadedBy: "admin@iimp.org.pe",
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
        {
          id: "cli",
          url: "/uploads/evidencia.pdf",
          nombre: "evidencia.pdf",
          userId: "user-1",
          uploadedBy: "cli@x.pe",
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
      ],
    });
    const svc = build(sgcRepoMock(), client, origen, solicitudRepoMock(row));
    await svc.subirContratoDeSolicitud("sol-1");
    expect(origen.leer).toHaveBeenCalledWith("/uploads/contrato.pdf");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({ category: SGC_DOCUMENT_CATEGORIES.CONTRACT }),
    );
  });

  it("envia titulo y nombre de archivo legibles del contrato", async () => {
    const client = clientMock();
    const row = detalle({
      documentos: [],
      docsAdjuntos: [
        {
          id: "c1",
          url: "/uploads/contrato-E-45E-44-1793033114782.pdf",
          nombre: "contrato-E-45E-44-1793033114782.pdf",
          userId: null,
          uploadedBy: "sistema",
          categoria: "contrato",
          requisito: null,
          createdAt: new Date(),
        },
      ],
    });
    const svc = build(sgcRepoMock(), client, documentoOrigenMock(), solicitudRepoMock(row));
    await svc.subirContratoDeSolicitud("sol-1");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
        title: SGC_TITULOS_DOCUMENTO.CONTRATO,
        fileName: expect.stringMatching(/^contrato-.*\.pdf$/),
      }),
    );
  });

  it("prefiere el contrato firmado del cliente como contrato para el SGC", async () => {
    const client = clientMock();
    const origen = documentoOrigenMock();
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [
        {
          id: "admin",
          url: "/uploads/contrato.pdf",
          nombre: "contrato.pdf",
          userId: null,
          uploadedBy: "admin@iimp.org.pe",
          categoria: null,
          requisito: null,
          createdAt: new Date(),
        },
        {
          id: "firmado",
          url: "/uploads/firmado.pdf",
          nombre: "firmado.pdf",
          userId: "user-1",
          uploadedBy: null,
          categoria: "contrato_firmado",
          requisito: null,
          createdAt: new Date(),
        },
      ],
    });
    const svc = build(sgcRepoMock(), client, origen, solicitudRepoMock(row));
    await svc.subirContratoDeSolicitud("sol-1");
    expect(origen.leer).toHaveBeenCalledWith("/uploads/firmado.pdf");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({ category: SGC_DOCUMENT_CATEGORIES.CONTRACT }),
    );
  });
});

  it("versiona por titulo aunque el SGC tambien reporte un faltante con el mismo titulo", async () => {
    const client = clientMock();
    vi.mocked(client.consultarExpediente).mockResolvedValue({ documents: [] } as never);
    const titulo = "Falta agregar vigencia de otro representante legal y otra pdf de DNI";
    const row = detalle({
      userId: "user-1",
      docsAdjuntos: [{
        id: "doc-falta",
        url: "/uploads/falta.pdf",
        nombre: "falta-agregar-vigencia-519.pdf",
        userId: "user-1",
        uploadedBy: "cliente@example.com",
        categoria: "anexo",
        requisito: null,
        sgcTitle: titulo,
        createdAt: new Date("2026-11-13T07:37:00.000Z"),
      }],
    });
    const svc = build(
      sgcRepoMock({
        ...expediente(),
        lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
        observaciones: [
          {
            observationId: "obs-version",
            documentId: "sgc-doc-falta",
            title: titulo,
            message: "Corrige el adjunto",
            status: "open",
            requiresDocumentChange: true,
            createdAt: new Date("2026-11-13T06:41:00.000Z").toISOString(),
          },
          {
            title: titulo,
            documentId: null,
            message: "Falta adjuntar",
            status: "open",
            requiresNewDocument: true,
            createdAt: new Date("2026-11-13T06:41:00.000Z").toISOString(),
          },
        ],
      }),
      client,
      documentoOrigenMock(),
      solicitudRepoMock(row),
    );
    await svc.subirAnexosDeSolicitud("sol-1");
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({ category: SGC_DOCUMENT_CATEGORIES.ANNEX, documentId: "sgc-doc-falta" }),
    );
  });
