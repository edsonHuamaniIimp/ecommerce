import { describe, it, expect, vi } from "vitest";
import { SgcIntegracionApplicationService } from "../sgc-integracion-service";
import type { SgcIntegracionConfig } from "../sgc-integracion-service";
import type { ISgcRepository } from "@/domain/ports/sgc-repository";
import type { ISgcClient } from "@/domain/ports/sgc-client";
import type { IDocumentoOrigen } from "@/domain/ports/documento-origen";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type {
  SgcDocumentoResumen,
  SgcExpedienteDetalle,
  SgcExpedienteEntity,
} from "@/domain/models/sgc";
import {
  SGC_APPROVAL_RESULT,
  SGC_DESCARGA,
  SGC_DOCUMENT_CATEGORIES,
  SGC_ESTADO_ENVIO,
  SGC_LIFECYCLE_STATUSES,
  SGC_STAGES,
  SGC_SUBSANACION_MOTIVO,
} from "@/lib/shared/constants";
const CONFIG: SgcIntegracionConfig = {
  enabled: true,
  areaCode: "EVENTOS",
  contractTypeCode: "AUSPICIO",
};
function expediente(): SgcExpedienteEntity {
  return {
    id: "exp-1",
    solicitudId: "sol-1",
    code: "STAND-1",
    contractId: "contract-1",
    estadoEnvio: SGC_ESTADO_ENVIO.CREADO,
    stage: null,
    lifecycleStatus: null,
    version: 1,
    areaCode: "EVENTOS",
    contractTypeCode: "AUSPICIO",
    subsanacionMotivo: null,
    lastSyncedAt: null,
    lastError: null,
  };
}
function expedienteDetalle(
  documentos: SgcDocumentoResumen[],
): SgcExpedienteDetalle {
  return {
    contractId: "contract-1",
    code: "STAND-1",
    name: "x",
    stage: SGC_STAGES.VALIDITY,
    lifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
    areaName: null,
    contractTypeName: null,
    counterpartyName: null,
    counterpartyEmail: null,
    counterpartyTaxIdentifier: null,
    currency: null,
    totalMinorUnits: null,
    startDate: null,
    endDate: null,
    version: 1,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    documents: documentos,
    steps: [],
    history: [],
  };
}
function sgcRepoMock(): ISgcRepository {
  return {
    findExpedientePorSolicitud: vi.fn().mockResolvedValue(expediente()),
    findExpedientePorContractId: vi.fn().mockResolvedValue(expediente()),
    listarConContractId: vi.fn().mockResolvedValue([expediente()]),
    listarConEstadoEnvio: vi.fn().mockResolvedValue([]),
    crearExpediente: vi.fn().mockResolvedValue(expediente()),
    actualizarExpediente: vi.fn().mockResolvedValue(expediente()),
    crearDocumento: vi.fn(),
    actualizarDocumento: vi.fn(),
    crearSubsanacion: vi.fn(),
    listarSubsanaciones: vi.fn().mockResolvedValue([]),
    marcarSubsanacionReenviada: vi.fn().mockResolvedValue(undefined),
  };
}
function clientMock(documentos: SgcDocumentoResumen[]): ISgcClient {
  return {
    crearExpediente: vi.fn(),
    actualizarExpediente: vi.fn().mockResolvedValue(undefined),
    consultarExpediente: vi
      .fn()
      .mockResolvedValue(expedienteDetalle(documentos)),
    listarExpedientes: vi.fn(),
    reservarSubida: vi
      .fn()
      .mockResolvedValue({
        uploadUrl: "https://sgc/upload/1",
        headers: {},
        documentId: "doc-1",
        versionId: "version-2",
        versionNumber: 2,
        expiresInSeconds: 300,
      }),
    transferirArchivo: vi.fn().mockResolvedValue(undefined),
    reservarSubidaCierre: vi.fn(), forzarFinalizado: vi.fn(), confirmarSubida: vi
      .fn()
      .mockResolvedValue({ outcome: SGC_APPROVAL_RESULT.ACCEPTED }),
    consultarDocumento: vi.fn(),
    resolverVersion: vi.fn(),
    obtenerUrlDescarga: vi
      .fn()
      .mockResolvedValue({
        url: "https://sgc/api/descargas/token-1",
        expiresInSeconds: null,
        permanent: true,
      }),
    descargarArchivo: vi.fn().mockResolvedValue({
      body: new ReadableStream<Uint8Array>(),
      contentType: "application/pdf",
      contentLength: 10,
    }),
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
        bytes: new Uint8Array([1]),
        mimeType: "application/pdf",
        fileName: "corregido.pdf",
      }),
  };
}
function build(
  repo: ISgcRepository,
  client: ISgcClient,
  origen: IDocumentoOrigen,
  config: SgcIntegracionConfig = CONFIG,
) {
  return new SgcIntegracionApplicationService(
    {} as ISolicitudesRepository,
    repo,
    client,
    origen,
    config,
  );
}
const CONTRATO_VIGENTE: SgcDocumentoResumen = {
  documentId: "doc-1",
  category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
  title: "Contrato",
  currentVersionId: "version-1",
  currentFileName: "contrato-firmado-E-51.pdf",
};
describe("SgcIntegracionApplicationService.abrirContratoFirmado", () => {
  it("pide el enlace al momento y descarga la version vigente del contrato", async () => {
    const client = clientMock([CONTRATO_VIGENTE]);
    const svc = build(sgcRepoMock(), client, documentoOrigenMock());
    const archivo = await svc.abrirContratoFirmado("sol-1");
    expect(client.obtenerUrlDescarga).toHaveBeenCalledWith("version-1");
    expect(client.descargarArchivo).toHaveBeenCalledWith("https://sgc/api/descargas/token-1");
    expect(archivo?.fileName).toBe("contrato-firmado-E-51.pdf");
    expect(archivo?.contentType).toBe("application/pdf");
  });
  it("usa un nombre por defecto si el SGC no informa el archivo", async () => {
    const client = clientMock([{ ...CONTRATO_VIGENTE, currentFileName: null }]);
    const svc = build(sgcRepoMock(), client, documentoOrigenMock());
    expect((await svc.abrirContratoFirmado("sol-1"))?.fileName).toBe(SGC_DESCARGA.NOMBRE_POR_DEFECTO);
  });
  it("no entrega nada si el SGC aun no aprobo el tramite (borrador u observado)", async () => {
    const client = clientMock([CONTRATO_VIGENTE]);
    vi.mocked(client.consultarExpediente).mockResolvedValue({
      ...expedienteDetalle([CONTRATO_VIGENTE]),
      lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
    });
    const svc = build(sgcRepoMock(), client, documentoOrigenMock());
    expect(await svc.abrirContratoFirmado("sol-1")).toBeNull();
    expect(client.obtenerUrlDescarga).not.toHaveBeenCalled();
  });
  it("si el SGC no informa el estado, decide el guardado en la BD", async () => {
    const client = clientMock([CONTRATO_VIGENTE]);
    vi.mocked(client.consultarExpediente).mockResolvedValue({
      ...expedienteDetalle([CONTRATO_VIGENTE]),
      lifecycleStatus: null as unknown as SgcExpedienteDetalle["lifecycleStatus"],
    });
    const repo = sgcRepoMock();
    vi.mocked(repo.findExpedientePorSolicitud).mockResolvedValue({
      ...expediente(),
      lifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
    });
    expect(await build(repo, client, documentoOrigenMock()).abrirContratoFirmado("sol-1")).not.toBeNull();
    vi.mocked(repo.findExpedientePorSolicitud).mockResolvedValue(expediente());
    expect(await build(repo, client, documentoOrigenMock()).abrirContratoFirmado("sol-1")).toBeNull();
  });
  it("deberia devolver null si no hay contrato", async () => {
    const client = clientMock([
      {
        documentId: "doc-2",
        category: SGC_DOCUMENT_CATEGORIES.ANNEX,
        title: "Anexo",
        currentVersionId: "version-9",
      },
    ]);
    const svc = build(sgcRepoMock(), client, documentoOrigenMock());
    expect(await svc.abrirContratoFirmado("sol-1")).toBeNull();
    expect(client.obtenerUrlDescarga).not.toHaveBeenCalled();
  });
  it("deberia devolver null si la integracion esta deshabilitada", async () => {
    const client = clientMock([]);
    const svc = build(sgcRepoMock(), client, documentoOrigenMock(), {
      ...CONFIG,
      enabled: false,
    });
    expect(await svc.abrirContratoFirmado("sol-1")).toBeNull();
    expect(client.consultarExpediente).not.toHaveBeenCalled();
  });
  it("propaga el error del SGC (la ruta responde 502)", async () => {
    const client = clientMock([CONTRATO_VIGENTE]);
    vi.mocked(client.descargarArchivo).mockRejectedValue(new Error("Descarga del SGC rechazada: 403"));
    const svc = build(sgcRepoMock(), client, documentoOrigenMock());
    await expect(svc.abrirContratoFirmado("sol-1")).rejects.toThrow("403");
  });
});
describe("SgcIntegracionApplicationService.contratoFirmadoDisponible", () => {
  it("es true con el tramite aprobado en la BD, sin llamar al SGC", async () => {
    const repo = sgcRepoMock();
    vi.mocked(repo.findExpedientePorSolicitud).mockResolvedValue({
      ...expediente(),
      lifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED,
    });
    const client = clientMock([]);
    const svc = build(repo, client, documentoOrigenMock());
    expect(await svc.contratoFirmadoDisponible("sol-1")).toBe(true);
    expect(client.consultarExpediente).not.toHaveBeenCalled();
  });
  it("es false sin aprobacion, sin expediente o con la integracion deshabilitada", async () => {
    const repo = sgcRepoMock();
    vi.mocked(repo.findExpedientePorSolicitud).mockResolvedValue({
      ...expediente(),
      lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED,
    });
    expect(await build(repo, clientMock([]), documentoOrigenMock()).contratoFirmadoDisponible("sol-1")).toBe(false);
    vi.mocked(repo.findExpedientePorSolicitud).mockResolvedValue(null);
    expect(await build(repo, clientMock([]), documentoOrigenMock()).contratoFirmadoDisponible("sol-1")).toBe(false);
    const apagado = build(sgcRepoMock(), clientMock([]), documentoOrigenMock(), { ...CONFIG, enabled: false });
    expect(await apagado.contratoFirmadoDisponible("sol-1")).toBe(false);
  });
});
describe("SgcIntegracionApplicationService.subsanarContrato", () => {
  it("deberia empujar una version corregida sobre el mismo documentId", async () => {
    const client = clientMock([]);
    const svc = build(sgcRepoMock(), client, documentoOrigenMock());
    await svc.subsanarContrato("sol-1", {
      url: "/uploads/corregido.pdf",
      title: "Contrato corregido",
      documentId: "doc-1",
    });
    expect(client.reservarSubida).toHaveBeenCalledWith(
      "contract-1",
      expect.objectContaining({
        documentId: "doc-1",
        replacementReason: SGC_SUBSANACION_MOTIVO,
        category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      }),
    );
  });
});
