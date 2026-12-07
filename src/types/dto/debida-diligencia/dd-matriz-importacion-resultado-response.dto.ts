import type { DdMatrizImportacionErrorDTO } from "./dd-matriz-importacion-simulacion-response.dto";

/** Empresa que no se pudo grabar; el resto del lote se grabo. */
export interface DdMatrizImportacionFallidaDTO {
  fila: number;
  documento: string;
  razonSocial: string;
  mensaje: string;
}

/** Respuesta de POST `/api/debida-diligencia/matriz-evaluacion/importar/aplicar`. */
export interface DdMatrizImportacionResultadoResponseDTO {
  loteId: string;
  archivo: string;
  eventoId: string;
  eventoLabel: string;
  creadas: number;
  completadas: number;
  sinCambios: number;
  omitidas: number;
  /** Empresas que el usuario decidio no importar o desmarco. */
  noImportadas: number;
  vinculosNuevos: number;
  documentosNuevos: number;
  datosCompletados: number;
  /** Respuestas del Excel que no se pudieron leer (no se importaron). */
  errores: DdMatrizImportacionErrorDTO[];
  fallidas: DdMatrizImportacionFallidaDTO[];
}
