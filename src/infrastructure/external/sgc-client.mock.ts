import type { ISgcClient } from "@/domain/ports/sgc-client";
import { SgcApiError } from "@/domain/models/sgc";
import type {
  SgcActualizarExpedienteInput,
  SgcArchivoDescargado,
  SgcConfirmarSubidaResult,
  SgcContractTypesCatalogo,
  SgcCrearExpedienteInput,
  SgcCrearExpedienteResult,
  SgcDocumentoDetalle,
  SgcExpedienteDetalle,
  SgcForzarFinalizadoInput,
  SgcForzarFinalizadoResult,
  SgcListarFiltros,
  SgcPaginaExpedientes,
  SgcReservarCierreInput,
  SgcReservarSubidaInput,
  SgcReservarSubidaResult,
  SgcResendResult,
  SgcTemplate,
  SgcUrlDescarga,
  SgcVersion,
  SgcVersionResuelta,
} from "@/domain/models/sgc";
import { SGC_APPROVAL_RESULT, SGC_CREATE_STATUS, SGC_DOCUMENT_CATEGORIES, SGC_LIFECYCLE_STATUSES, SGC_STAGES, SGC_VERSION_STATUS } from "@/lib/shared/constants";

const MOCK_BASE_URL = "https://mock-sgc.local";
const MOCK_EXPIRES_UPLOAD_SECONDS = 300;
const MOCK_EXPIRES_DOWNLOAD_SECONDS = 60;
/** PDF de una pagina en blanco (el mock no tiene almacenamiento real). */
const MOCK_PDF_CONTRATO =
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
  "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

interface MockDocumento {
  documentId: string;
  contractId: string;
  category: string;
  title: string;
  fileName: string;
  currentVersionId: string | null;
  versions: SgcVersion[];
}

interface SgcMockStore {
  expedientes: Map<string, SgcExpedienteDetalle>;
  documentos: Map<string, MockDocumento>;
  porIdempotency: Map<string, string>;
  secuencia: number;
}

/**
 * El store vive en `globalThis` para sobrevivir a los bundles por ruta de Next dev
 * (cada route handler tiene su propia instancia de módulo). Sin esto, `registrar`
 * y `detalle` usarían mocks distintos y el panel daría 500.
 */
function getStore(): SgcMockStore {
  const g = globalThis as unknown as { __sgcMockStore?: SgcMockStore };
  if (!g.__sgcMockStore) {
    g.__sgcMockStore = { expedientes: new Map(), documentos: new Map(), porIdempotency: new Map(), secuencia: 0 };
  }
  return g.__sgcMockStore;
}

/** Reinicia el store en memoria (usar en tests para aislar). */
export function resetSgcClientMock(): void {
  (globalThis as unknown as { __sgcMockStore?: SgcMockStore }).__sgcMockStore = undefined;
}

/**
 * Adaptador en memoria del cliente SGC. Permite desarrollar y probar el flujo
 * de integracion sin credenciales ni conectividad (SGC_MODE=mock).
 */
export class SgcClientMock implements ISgcClient {
  private readonly expedientes = getStore().expedientes;
  private readonly documentos = getStore().documentos;
  private readonly porIdempotency = getStore().porIdempotency;

  private nuevoId(): string {
    const store = getStore();
    store.secuencia += 1;
    // El contador vive en memoria y se reinicia con el proceso; se incluye un sello
    // de tiempo para que los ids del mock no colisionen con `contract_id`/`code`
    // ya persistidos en la BD local (unique constraint).
    return `mock-${Date.now().toString(36)}-${store.secuencia.toString().padStart(4, "0")}`;
  }

  async crearExpediente(input: SgcCrearExpedienteInput, idempotencyKey: string): Promise<SgcCrearExpedienteResult> {
    const existente = this.porIdempotency.get(idempotencyKey);
    if (existente) return { contractId: existente, status: SGC_CREATE_STATUS.CREATED };

    const contractId = this.nuevoId();
    const ahora = new Date().toISOString();
    this.expedientes.set(contractId, {
      contractId,
      code: input.code,
      name: input.name,
      stage: SGC_STAGES.DRAFTING,
      lifecycleStatus: null,
      areaName: null,
      contractTypeName: null,
      counterpartyName: input.counterpartyLegalName,
      counterpartyEmail: null,
      counterpartyTaxIdentifier: input.counterpartyTaxIdentifier,
      currency: null,
      totalMinorUnits: null,
      startDate: null,
      endDate: null,
      version: 1,
      createdAt: ahora,
      updatedAt: ahora,
      documents: [],
      steps: [],
      history: [],
    });
    this.porIdempotency.set(idempotencyKey, contractId);
    return { contractId, status: SGC_CREATE_STATUS.CREATED };
  }

  async actualizarExpediente(contractId: string, input: SgcActualizarExpedienteInput): Promise<void> {
    const exp = await this.consultarExpediente(contractId);
    if (input.name !== undefined) exp.name = input.name;
    if (input.counterpartyLegalName !== undefined) exp.counterpartyName = input.counterpartyLegalName;
    if (input.counterpartyTaxIdentifier !== undefined) exp.counterpartyTaxIdentifier = input.counterpartyTaxIdentifier;
    exp.updatedAt = new Date().toISOString();
  }

  async consultarExpediente(contractId: string): Promise<SgcExpedienteDetalle> {
    const exp = this.expedientes.get(contractId);
    if (!exp) throw new SgcApiError(`Expediente no encontrado: ${contractId}`, 404);
    return exp;
  }

  async listarExpedientes(filtros: SgcListarFiltros): Promise<SgcPaginaExpedientes> {
    const items = [...this.expedientes.values()].filter((e) => !filtros.stage || e.stage === filtros.stage);
    return {
      items,
      page: filtros.page ?? 1,
      pageSize: filtros.pageSize ?? items.length,
      total: items.length,
    };
  }

  async reservarSubida(contractId: string, input: SgcReservarSubidaInput): Promise<SgcReservarSubidaResult> {
    const exp = this.expedientes.get(contractId);
    if (!exp) throw new SgcApiError(`Expediente no encontrado: ${contractId}`, 404);

    const documentId = input.documentId ?? this.nuevoId();
    const versionId = this.nuevoId();
    let doc = this.documentos.get(documentId);
    if (!doc) {
      doc = {
        documentId,
        contractId,
        category: input.category,
        title: input.title,
        fileName: input.fileName,
        currentVersionId: null,
        versions: [],
      };
      this.documentos.set(documentId, doc);
      exp.documents.push({ documentId, category: input.category, title: input.title, currentVersionId: null });
    }

    const versionNumber = doc.versions.length + 1;
    doc.versions = doc.versions.map((v) => ({ ...v, isCurrent: false }));
    doc.currentVersionId = versionId;
    doc.fileName = input.fileName;
    doc.versions.unshift({
      versionId,
      versionNumber,
      isCurrent: true,
      status: SGC_VERSION_STATUS.AVAILABLE,
      fileName: input.fileName,
      checksumSha256: input.checksumSha256,
      createdAt: new Date().toISOString(),
      approvalMarkKind: null,
      rejectionReason: null,
      sizeBytes: input.sizeBytes,
    });

    const resumen = exp.documents.find((d) => d.documentId === documentId);
    if (resumen) resumen.currentVersionId = versionId;
    /* Con el contrato cargado, el SGC admite cerrar el expediente con el PDF firmado (guia §12.1). */
    if (input.category === SGC_DOCUMENT_CATEGORIES.CONTRACT && !exp.forcedFinalization?.completed) {
      exp.forcedFinalization = { available: true, reason: null, completed: null };
    }

    return {
      uploadUrl: `${MOCK_BASE_URL}/upload/${versionId}`,
      headers: {
        "content-type": input.declaredMimeType,
        "x-amz-meta-checksum-sha256": input.checksumSha256,
      },
      documentId,
      versionId,
      versionNumber,
      expiresInSeconds: MOCK_EXPIRES_UPLOAD_SECONDS,
    };
  }

  async transferirArchivo(): Promise<void> {
    return;
  }

  async confirmarSubida(versionId: string): Promise<SgcConfirmarSubidaResult> {
    const doc = [...this.documentos.values()].find((d) => d.versions.some((v) => v.versionId === versionId));
    if (!doc) throw new SgcApiError(`Version no encontrada: ${versionId}`, 404);
    return { outcome: SGC_APPROVAL_RESULT.ACCEPTED, previewStatus: SGC_VERSION_STATUS.AVAILABLE };
  }

  async reservarSubidaCierre(contractId: string, input: SgcReservarCierreInput): Promise<SgcReservarSubidaResult> {
    const exp = await this.consultarExpediente(contractId);
    const contrato = exp.documents.find((d) => d.category === SGC_DOCUMENT_CATEGORIES.CONTRACT);
    if (!contrato) throw new SgcApiError('SGC 409: {"error":"El expediente todavía no tiene el contrato cargado."}', 409);
    return this.reservarSubida(contractId, {
      ...input,
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      title: contrato.title,
      declaredMimeType: "application/pdf",
      replacementReason: "PDF firmado para finalización forzada.",
      documentId: contrato.documentId,
    });
  }

  async forzarFinalizado(contractId: string, input: SgcForzarFinalizadoInput): Promise<SgcForzarFinalizadoResult> {
    const exp = await this.consultarExpediente(contractId);
    const completed = {
      completedAt: new Date().toISOString(),
      documentVersionId: input.documentVersionId,
      operatorEmail: input.operatorEmail,
      sourceName: "MOCK",
    };
    exp.lifecycleStatus = SGC_LIFECYCLE_STATUSES.FINALIZED;
    exp.stage = SGC_STAGES.APPROVAL;
    exp.forcedFinalization = { available: false, reason: "El expediente ya tiene una finalización forzada.", completed };
    return { contractId, status: SGC_LIFECYCLE_STATUSES.FINALIZED, forced: true, ...completed };
  }

  async consultarDocumento(documentId: string): Promise<SgcDocumentoDetalle> {
    const doc = this.documentos.get(documentId);
    if (!doc) throw new SgcApiError(`Documento no encontrado: ${documentId}`, 404);
    return {
      documentId: doc.documentId,
      contractId: doc.contractId,
      category: doc.category,
      title: doc.title,
      currentVersionId: doc.currentVersionId,
      versions: doc.versions,
    };
  }

  async resolverVersion(versionId: string): Promise<SgcVersionResuelta> {
    for (const doc of this.documentos.values()) {
      const version = doc.versions.find((v) => v.versionId === versionId);
      if (version) {
        return {
          versionId,
          documentId: doc.documentId,
          contractId: doc.contractId,
          category: doc.category,
          versionNumber: version.versionNumber,
          status: version.status,
          fileName: version.fileName,
          checksumSha256: version.checksumSha256,
          createdAt: version.createdAt,
        };
      }
    }
    throw new SgcApiError(`Version no encontrada: ${versionId}`, 404);
  }

  async obtenerUrlDescarga(versionId: string): Promise<SgcUrlDescarga> {
    await this.resolverVersion(versionId);
    return {
      url: `${MOCK_BASE_URL}/download/${versionId}`,
      expiresInSeconds: MOCK_EXPIRES_DOWNLOAD_SECONDS,
    };
  }

  async descargarArchivo(): Promise<SgcArchivoDescargado> {
    const bytes = new TextEncoder().encode(MOCK_PDF_CONTRATO);
    return {
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes);
          controller.close();
        },
      }),
      contentType: "application/pdf",
      contentLength: bytes.byteLength,
    };
  }

  async reabrirExpediente(contractId: string): Promise<SgcResendResult> {
    const expediente = [...this.expedientes.values()].find((e) => e.contractId === contractId);
    if (!expediente) throw new SgcApiError(`Expediente no encontrado: ${contractId}`, 404);
    return { contractId, status: "resent" };
  }

  async listarTiposContrato(): Promise<SgcContractTypesCatalogo> {
    return { areas: [], items: [] };
  }

  async listarTemplates(): Promise<SgcTemplate[]> {
    return [];
  }

  async obtenerTemplate(code: string): Promise<SgcTemplate> {
    throw new SgcApiError(`Template no encontrado: ${code}`, 404);
  }
}
