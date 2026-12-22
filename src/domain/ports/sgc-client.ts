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
  SgcVersionResuelta,
} from "@/domain/models/sgc";

export interface SgcReservarSubidaOpciones {
  /** Sufijo para forzar un ticket nuevo cuando el anterior expiro (reintento). */
  idempotencySuffix?: string;
}

export interface ISgcClient {
  crearExpediente(input: SgcCrearExpedienteInput, idempotencyKey: string): Promise<SgcCrearExpedienteResult>;
  actualizarExpediente(contractId: string, input: SgcActualizarExpedienteInput): Promise<void>;
  consultarExpediente(contractId: string): Promise<SgcExpedienteDetalle>;
  listarExpedientes(filtros: SgcListarFiltros): Promise<SgcPaginaExpedientes>;
  /** Reabre el tramite tras subir la correccion de una devolucion (subsanacion). */
  reabrirExpediente(contractId: string, idempotencyKey: string): Promise<SgcResendResult>;
  /** Catalogo de tipos de contrato/areas con la ruta vigente — GET /contract-types. */
  listarTiposContrato(): Promise<SgcContractTypesCatalogo>;
  /** Repositorios de templates activos — GET /templates. */
  listarTemplates(): Promise<SgcTemplate[]>;
  /** Un repositorio de templates por codigo — GET /templates/{code}. */
  obtenerTemplate(code: string): Promise<SgcTemplate>;
  reservarSubida(contractId: string, input: SgcReservarSubidaInput, opciones?: SgcReservarSubidaOpciones): Promise<SgcReservarSubidaResult>;
  transferirArchivo(uploadUrl: string, headers: Record<string, string>, binario: Uint8Array): Promise<void>;
  confirmarSubida(versionId: string): Promise<SgcConfirmarSubidaResult>;
  /** Reserva la subida del PDF firmado para cerrar el expediente (guia §12). No cambia el expediente. */
  reservarSubidaCierre(contractId: string, input: SgcReservarCierreInput, idempotencyKey: string): Promise<SgcReservarSubidaResult>;
  /** Cierra el expediente desde cualquier etapa con el PDF ya confirmado (guia §12). No tiene deshacer. */
  forzarFinalizado(contractId: string, input: SgcForzarFinalizadoInput, idempotencyKey: string): Promise<SgcForzarFinalizadoResult>;
  consultarDocumento(documentId: string): Promise<SgcDocumentoDetalle>;
  resolverVersion(versionId: string): Promise<SgcVersionResuelta>;
  obtenerUrlDescarga(versionId: string): Promise<SgcUrlDescarga>;
  /**
   * Descarga el archivo de un enlace de `obtenerUrlDescarga` (sigue la redireccion a S3).
   * Solo acepta destinos HTTPS del propio SGC o del almacenamiento; no envia la clave.
   */
  descargarArchivo(url: string): Promise<SgcArchivoDescargado>;
}
