/**
 * Formulario multipart de POST `/api/debida-diligencia/matriz-evaluacion/importar/simular`.
 * `file` es el Excel de respuestas del formulario (.xlsx); se envia como FormData.
 * `decisiones` (opcional) es el JSON de `DdMatrizImportacionDecisionDTO[]`: con el, la simulacion
 * devuelve el plan con lo que el usuario ya decidio.
 */
export interface DdMatrizImportacionSimularRequestDTO {
  eventoId: string;
  file: File;
  decisiones?: string;
}
