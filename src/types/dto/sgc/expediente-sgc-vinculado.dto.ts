/** Documento del expediente del SGC vinculado (pieza con su version vigente). */
export interface ExpedienteSgcVinculadoDocumentoDTO {
  documentId: string;
  categoria: string;
  titulo: string;
  versionId: string | null;
}

/** Paso del flujo del expediente en el SGC. */
export interface ExpedienteSgcVinculadoPasoDTO {
  nombre: string;
  estado: string;
}

/** Datos basicos del expediente del SGC vinculado a una solicitud de auspicios (consulta al SGC). */
export interface ExpedienteSgcVinculadoDTO {
  contractId: string;
  codigo: string;
  nombre: string;
  etapa: string;
  estado: string | null;
  tipoContrato: string | null;
  area: string | null;
  contraparte: string | null;
  ruc: string | null;
  moneda: string | null;
  /** Monto en unidades (el SGC lo envia en unidades minimas). */
  monto: number | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  actualizadoAt: string;
  documentos: ExpedienteSgcVinculadoDocumentoDTO[];
  pasos: ExpedienteSgcVinculadoPasoDTO[];
  vinculadoAt: string | null;
  vinculadoPor: string | null;
}
