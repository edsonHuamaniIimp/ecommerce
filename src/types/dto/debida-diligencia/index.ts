export type {
  DdBeneficiarioDTO,
  DdDocumentoDTO,
  DdDocumentoVersionDTO,
  DdEmpresaDTO,
  DdEstadoExternoDTO,
  DdEventoDTO,
  DdExpedienteDTO,
  DdMiExpedienteDTO,
  DdObservacionDTO,
  DdReputacionCasoDTO,
} from "./dd-expediente.dto";
export type { DdGuardarRequestDTO } from "./dd-guardar-request.dto";
export type { DdRegularizarVigenciaRequestDTO } from "./dd-regularizar-vigencia-request.dto";
export type { DdHistorialItemDTO, DdHistorialResponseDTO } from "./dd-historial.dto";
export type {
  DdMisExpedientesQueryDTO,
  DdMisExpedientesResponseDTO,
} from "./dd-mis-expedientes.dto";
export type { DdDocumentoUploadResponseDTO } from "./dd-documento-upload-response.dto";
export type { DdInformeLegalUploadResponseDTO } from "./dd-informe-legal-upload-response.dto";
export type { DdLegalResolverRequestDTO } from "./dd-legal-resolver-request.dto";
export type { DdEnviarRequestDTO } from "./dd-enviar-request.dto";
export type {
  DdClienteEvaluacionDTO,
  DdClientesResponseDTO,
  DdClientesResumenDTO,
} from "./dd-clientes.dto";
export type {
  DdEmpresaEstadoDTO,
  DdEmpresasResponseDTO,
  DdEmpresasResumenDTO,
} from "./dd-empresas.dto";
export type {
  DdEmpresaImportErrorDTO,
  DdEmpresasImportResponseDTO,
} from "./dd-empresas-import-response.dto";
export type { DdRevisarRequestDTO } from "./dd-revisar-request.dto";
export type { DdBandejaQueryDTO } from "./dd-bandeja-query.dto";
export type { DdBandejaResponseDTO, DdBandejaResumenDTO, DdBandejaRowDTO } from "./dd-bandeja-response.dto";
export type {
  DdMatrizRowDTO,
  DdPanelDTO,
  DdPanelKpisDTO,
  DdPanelVigenciaDTO,
  DdPanelVinculoDTO,
} from "./dd-panel.dto";
export type { DdMatrizQueryDTO } from "./dd-matriz-query.dto";
export type { DdMatrizResponseDTO } from "./dd-matriz-response.dto";
export type {
  DdReputacionEmpresaDTO,
  DdReputacionGrupoDTO,
  DdReputacionIniciarResponseDTO,
  DdReputacionResponseDTO,
  DdReputacionRowDTO,
} from "./dd-reputacion.dto";
export type { DdReputacionQueryDTO } from "./dd-reputacion-query.dto";
export type { DdMaestraItemDTO, DdMaestraResponseDTO } from "./dd-maestra.dto";
export type {
  DdConfiguracionDTO,
  DdConfiguracionRequestDTO,
  DdAuditoriaItemDTO,
} from "./dd-configuracion.dto";
export type { DdReputacionResolverRequestDTO } from "./dd-reputacion-resolver-request.dto";
export type { DdReputacionObservarRequestDTO } from "./dd-reputacion-observar-request.dto";
export type { DdDeclararVinculosCompletosRequestDTO } from "./dd-declarar-vinculos-completos-request.dto";
export type {
  DdDerivarComunicacionesGrupoDTO,
  DdDerivarComunicacionesLoteRequestDTO,
} from "./dd-derivar-comunicaciones-lote-request.dto";
export type {
  DdDerivarComunicacionesConteoDTO,
  DdDerivarComunicacionesExpedienteDTO,
  DdDerivarComunicacionesLoteResponseDTO,
} from "./dd-derivar-comunicaciones-lote-response.dto";
export type { DdMatrizEvaluacionQueryDTO } from "./dd-matriz-evaluacion-query.dto";
export type { DdMatrizEvaluacionFilaDTO } from "./dd-matriz-evaluacion-fila.dto";
export type { DdMatrizEvaluacionResponseDTO } from "./dd-matriz-evaluacion-response.dto";
export type {
  DdMatrizAdjuntoDTO,
  DdMatrizBloqueDTO,
  DdMatrizEvaluacionDetalleDTO,
  DdMatrizExpedienteDTO,
  DdMatrizGeneralesDTO,
  DdMatrizListaDTO,
  DdMatrizPermisosDTO,
} from "./dd-matriz-evaluacion-detalle.dto";
export type {
  DdMatrizBloqueRequestDTO,
  DdMatrizEvaluacionGuardarRequestDTO,
  DdVinculoObservadoRequestDTO,
} from "./dd-matriz-evaluacion-guardar-request.dto";
export type { DdMatrizEvaluacionExportarRequestDTO } from "./dd-matriz-evaluacion-exportar-request.dto";
export type {
  DdMatrizEvaluacionExportarResponseDTO,
  DdMatrizEvaluacionExportFilaDTO,
  DdMatrizExportEmpresaDTO,
  DdMatrizExportVinculoDTO,
} from "./dd-matriz-evaluacion-exportar-response.dto";
export type { DdMatrizConteoDTO, DdMatrizEvaluacionResumenDTO } from "./dd-matriz-evaluacion-resumen.dto";
export type { DdMatrizEvaluacionVinculoRequestDTO } from "./dd-matriz-evaluacion-vinculo-request.dto";
export type { DdMatrizEvaluacionAdjuntoEliminarRequestDTO } from "./dd-matriz-evaluacion-adjunto-request.dto";
export type { DdMatrizEvaluacionAdjuntoResponseDTO } from "./dd-matriz-evaluacion-adjunto-response.dto";
export type { DdMatrizAsistenteRequestDTO } from "./dd-matriz-asistente-request.dto";
export type {
  DdMatrizAsistenteEvidenciaDTO,
  DdMatrizAsistenteResponseDTO,
} from "./dd-matriz-asistente-response.dto";
export type {
  DdClasificarArchivosArchivoDTO,
  DdClasificarArchivosRequestDTO,
  DdClasificarArchivosVinculoDTO,
} from "./dd-clasificar-archivos-request.dto";
export type {
  DdClasificarArchivosResponseDTO,
  DdClasificarArchivosSugerenciaDTO,
} from "./dd-clasificar-archivos-response.dto";
export type {
  DdIntegracionDocumentoDTO,
  DdIntegracionDocumentoVersionDTO,
  DdIntegracionDocumentosResponseDTO,
  DdIntegracionEmpresaDTO,
  DdIntegracionExpedienteDTO,
} from "./dd-integracion-documentos-response.dto";



export type {
  DdMatrizAutomatizacionCriterioDTO,
  DdMatrizAutomatizacionDTO,
} from "./dd-matriz-automatizacion.dto";
export type { DdMatrizImportacionSimularRequestDTO } from "./dd-matriz-importacion-simular-request.dto";
export type { DdMatrizImportacionAplicarRequestDTO } from "./dd-matriz-importacion-aplicar-request.dto";
export type { DdMatrizImportacionDecisionDTO } from "./dd-matriz-importacion-decision.dto";
export type {
  DdMatrizImportacionFallidaDTO,
  DdMatrizImportacionResultadoResponseDTO,
} from "./dd-matriz-importacion-resultado-response.dto";
export type {
  DdMatrizImportacionConflictoDTO,
  DdMatrizImportacionDatoDTO,
  DdMatrizImportacionDocumentoDTO,
  DdMatrizImportacionEmpresaDTO,
  DdMatrizImportacionErrorDTO,
  DdMatrizImportacionOpcionDTO,
  DdMatrizImportacionSimulacionResponseDTO,
  DdMatrizImportacionTotalesDTO,
  DdMatrizImportacionVinculoDTO,
} from "./dd-matriz-importacion-simulacion-response.dto";
