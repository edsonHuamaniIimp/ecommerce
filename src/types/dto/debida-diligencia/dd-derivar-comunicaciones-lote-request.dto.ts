/** Grupo de la derivacion a Comunicaciones: un expediente y sus vinculos elegidos (sin ids = todos). */
export interface DdDerivarComunicacionesGrupoDTO {
  expedienteId: string;
  vinculoIds?: string[];
}

/** Derivacion a Comunicaciones de los vinculos marcados en la matriz: un solo aviso por accion. */
export interface DdDerivarComunicacionesLoteRequestDTO {
  grupos: DdDerivarComunicacionesGrupoDTO[];
}
