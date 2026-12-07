/**
 * Formulario multipart de POST `/api/debida-diligencia/matriz-evaluacion/importar/aplicar`.
 * Se reenvia el mismo Excel revisado; `hash` es el de la simulacion: si el archivo cambio, se rechaza.
 * `decisiones` es el JSON de `DdMatrizImportacionDecisionDTO[]` revisado: si al grabar aparece un
 * conflicto sin decidir, se rechaza para volver a revisar.
 */
export interface DdMatrizImportacionAplicarRequestDTO {
  eventoId: string;
  hash: string;
  file: File;
  decisiones?: string;
}
