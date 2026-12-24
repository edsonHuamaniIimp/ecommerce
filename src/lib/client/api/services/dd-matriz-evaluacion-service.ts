import "client-only";

import { internalApi } from "./internal-api";
import { DD_MATRIZ_ADJUNTO_MAX_BYTES, type DdDocumentoTipo, type DdMatrizResultadoFinal } from "@/lib/shared/constants";
import { ddArchivoUtils } from "@/lib/shared/utils/debida-diligencia-archivo";
import type {
  DdMatrizAsistenteRequestDTO,
  DdMatrizAsistenteResponseDTO,
  DdMatrizAutomatizacionDTO,
  DdVinculoObservadoRequestDTO,
  DdMatrizEvaluacionAdjuntoEliminarRequestDTO,
  DdMatrizEvaluacionAdjuntoResponseDTO,
  DdMatrizEvaluacionDetalleDTO,
  DdMatrizEvaluacionExportarRequestDTO,
  DdMatrizEvaluacionExportarResponseDTO,
  DdMatrizEvaluacionGuardarRequestDTO,
  DdMatrizEvaluacionQueryDTO,
  DdMatrizEvaluacionResumenDTO,
  DdMatrizEvaluacionResponseDTO,
  DdMatrizEvaluacionVinculoRequestDTO,
  DdMatrizImportacionDecisionDTO,
  DdMatrizImportacionResultadoResponseDTO,
  DdMatrizImportacionSimulacionResponseDTO,
} from "@/types/dto/debida-diligencia";

const BASE = "/api/debida-diligencia/matriz-evaluacion";

/** Fachada cliente de la Matriz de evaluacion DD (por vinculo empresa/persona). */
export const ddMatrizEvaluacionService = {
  listar(params: DdMatrizEvaluacionQueryDTO = {}) {
    const qs = new URLSearchParams();
    if (params.eventoId) qs.set("eventoId", params.eventoId);
    if (params.expedienteId) qs.set("expedienteId", params.expedienteId);
    if (params.page) qs.set("page", String(params.page));
    if (params.perPage) qs.set("perPage", String(params.perPage));
    if (params.search) qs.set("search", params.search);
    if (params.tipo) qs.set("tipo", params.tipo);
    if (params.ambito) qs.set("ambito", params.ambito);
    if (params.pais) qs.set("pais", params.pais);
    if (params.fechaDesde) qs.set("fechaDesde", params.fechaDesde);
    if (params.fechaHasta) qs.set("fechaHasta", params.fechaHasta);
    if (params.origen) qs.set("origen", params.origen);
    if (params.vigencia) qs.set("vigencia", params.vigencia);
    if (params.sinPais) qs.set("sinPais", "true");
    if (params.resultadoFinal) qs.set("resultadoFinal", params.resultadoFinal);
    if (params.sinEvaluar) qs.set("sinEvaluar", "true");
    if (params.porEmpresa) qs.set("porEmpresa", "true");
    const sufijo = qs.toString() ? `?${qs.toString()}` : "";
    return internalApi.get<DdMatrizEvaluacionResponseDTO>(`${BASE}${sufijo}`);
  },

  /** Indicadores (stats) de toda la matriz del evento o de todos. */
  resumen(eventoId?: string) {
    const qs = eventoId ? `?eventoId=${encodeURIComponent(eventoId)}` : "";
    return internalApi.get<DdMatrizEvaluacionResumenDTO>(`${BASE}/resumen${qs}`);
  },

  /** Id de la fila de la empresa de un expediente (abre su detalle en la matriz). */
  abrir(expedienteId: string) {
    return internalApi.get<{ id: string }>(`${BASE}/abrir?expedienteId=${encodeURIComponent(expedienteId)}`);
  },

  detalle(id: string) {
    return internalApi.get<DdMatrizEvaluacionDetalleDTO>(`${BASE}/detalle?id=${encodeURIComponent(id)}`);
  },

  /** Datos completos para el Excel oficial: ids elegidos o los filtros de la lista. */
  exportar(body: DdMatrizEvaluacionExportarRequestDTO) {
    return internalApi.post<DdMatrizEvaluacionExportarResponseDTO>(`${BASE}/exportar`, body);
  },

  guardar(body: DdMatrizEvaluacionGuardarRequestDTO) {
    return internalApi.post<DdMatrizEvaluacionDetalleDTO>(`${BASE}/guardar`, body);
  },

  /**
   * Registra el resultado final del expediente (fila de la empresa) desde el modal de revision:
   * el mismo flujo en la Matriz, el detalle de vinculo y el Centro documental.
   */
  async registrarResultadoFinal(
    expedienteId: string,
    resultado: DdMatrizResultadoFinal,
    comentario?: string,
    cierre?: {
      clienteComentario?: string | null;
      documentosObservados?: DdDocumentoTipo[];
      vinculosObservados?: DdVinculoObservadoRequestDTO[];
      /** Bypass confirmado por el usuario: declara APTO sin el veredicto de Comunicaciones. */
      omitirValidacionComunicaciones?: boolean;
    },
  ): Promise<void> {
    const { id } = await this.abrir(expedienteId);
    await this.guardar({
      id,
      resultadoFinal: resultado,
      omitirValidacionComunicaciones: cierre?.omitirValidacionComunicaciones || undefined,
      finalComentario: comentario?.trim() || null,
      clienteComentario: cierre?.clienteComentario ?? null,
      documentosObservados: cierre?.documentosObservados ?? [],
      vinculosObservados: cierre?.vinculosObservados ?? [],
    });
  },

  agregarVinculo(body: DdMatrizEvaluacionVinculoRequestDTO) {
    return internalApi.post<DdMatrizEvaluacionDetalleDTO>(`${BASE}/vinculo`, body);
  },

  eliminarVinculo(id: string) {
    return internalApi.post<{ ok: boolean }>(`${BASE}/vinculo/eliminar`, { id });
  },

  automatizarTodo(vinculoId: string) {
    return internalApi.post<DdMatrizAutomatizacionDTO>(`${BASE}/automatizar-todo`, { vinculoId });
  },

  estadoAutomatizacion(jobId: string) {
    return internalApi.get<DdMatrizAutomatizacionDTO>(`${BASE}/automatizacion?jobId=${encodeURIComponent(jobId)}`);
  },

  automatizarEvidencia(vinculoId: string, codigo: string) {
    return internalApi.post<DdMatrizEvaluacionAdjuntoResponseDTO>(`${BASE}/automatizar`, { vinculoId, codigo });
  },

  /** Redacta la observacion del criterio con IA (archivo completo) u OCR + IA. No guarda nada. */
  asistente(body: DdMatrizAsistenteRequestDTO) {
    return internalApi.post<DdMatrizAsistenteResponseDTO>(`${BASE}/asistente`, body);
  },

  /** Sube una evidencia o sustento. Si pesa mas de lo permitido avisa sin enviarlo. */
  async subirAdjunto(vinculoId: string, categoria: string, file: File) {
    const errorPeso = ddArchivoUtils.validarPeso(file.size, DD_MATRIZ_ADJUNTO_MAX_BYTES);
    if (errorPeso) throw new Error(errorPeso);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("vinculoId", vinculoId);
    formData.append("categoria", categoria);
    return internalApi.postForm<DdMatrizEvaluacionAdjuntoResponseDTO>(`${BASE}/adjunto`, formData);
  },

  /** Simula la importacion de DD desde el Excel del formulario (no graba), con lo ya decidido. */
  simularImportacion(file: File, eventoId: string, decisiones: DdMatrizImportacionDecisionDTO[] = []) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("eventoId", eventoId);
    formData.append("decisiones", JSON.stringify(decisiones));
    return internalApi.postForm<DdMatrizImportacionSimulacionResponseDTO>(`${BASE}/importar/simular`, formData);
  },

  /** Aplica la importacion revisada: reenvia el mismo Excel con el hash de la simulacion. */
  aplicarImportacion(file: File, eventoId: string, hash: string, decisiones: DdMatrizImportacionDecisionDTO[]) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("eventoId", eventoId);
    formData.append("hash", hash);
    formData.append("decisiones", JSON.stringify(decisiones));
    return internalApi.postForm<DdMatrizImportacionResultadoResponseDTO>(`${BASE}/importar/aplicar`, formData);
  },

  eliminarAdjunto(body: DdMatrizEvaluacionAdjuntoEliminarRequestDTO) {
    return internalApi.post<{ ok: boolean }>(`${BASE}/adjunto/eliminar`, body);
  },
};

