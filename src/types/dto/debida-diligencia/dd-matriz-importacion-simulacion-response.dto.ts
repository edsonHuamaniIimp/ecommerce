/** Dato de la DD o de un vinculo: se completa (estaba vacio) o difiere del registrado (no se aplica). */
export interface DdMatrizImportacionDatoDTO {
  campo: string;
  etiqueta: string;
  actual: string | null;
  excel: string;
  accion: string;
  /** Clave para desmarcarlo en "Qué se importa"; null si no se graba. */
  clave: string | null;
  excluido: boolean;
}

export interface DdMatrizImportacionVinculoDTO {
  tipo: string;
  /** Rol visible: "Representante legal", "Beneficiario final (60%)", "Empresa vinculada"... */
  cargo: string;
  nombre: string;
  documento: string | null;
  tipoDocumento: string | null;
  nacionalidad: string | null;
  porcentaje: number | null;
  accion: string;
  datos: DdMatrizImportacionDatoDTO[];
  /** Clave para desmarcarlo; null si no se graba (sin cambios). */
  clave: string | null;
  excluido: boolean;
}

export interface DdMatrizImportacionDocumentoDTO {
  tipo: string;
  titulo: string;
  url: string;
  accion: string;
  /** Clave para desmarcarlo; null si ya esta cargado. */
  clave: string | null;
  excluido: boolean;
}

export interface DdMatrizImportacionOpcionDTO {
  valor: string;
  etiqueta: string;
  detalle: string | null;
}

/** Situacion en que decide el usuario (paso Decidir). */
export interface DdMatrizImportacionConflictoDTO {
  tipo: string;
  titulo: string;
  mensaje: string;
  opciones: DdMatrizImportacionOpcionDTO[];
  /** Opcion recomendada; null si el usuario debe elegir sin sugerencia. */
  recomendada: string | null;
  /** Opcion elegida y valida; null mientras esta pendiente. */
  elegida: string | null;
}

export interface DdMatrizImportacionEmpresaDTO {
  documento: string;
  razonSocial: string;
  filas: number[];
  /** Marca temporal de la respuesta que manda (ISO). */
  fecha: string | null;
  empresaExiste: boolean;
  /** exacta (mismo identificador), elegida (candidata elegida) o null (empresa nueva). */
  coincidencia: string | null;
  expedienteCodigo: string | null;
  expedienteEstado: string | null;
  accion: string;
  motivo: string | null;
  datos: DdMatrizImportacionDatoDTO[];
  vinculos: DdMatrizImportacionVinculoDTO[];
  documentos: DdMatrizImportacionDocumentoDTO[];
  advertencias: string[];
  conflictos: DdMatrizImportacionConflictoDTO[];
  /** true mientras falte decidir algun conflicto. */
  pendiente: boolean;
}

export interface DdMatrizImportacionErrorDTO {
  fila: number;
  documento: string;
  mensaje: string;
}

export interface DdMatrizImportacionTotalesDTO {
  filas: number;
  empresas: number;
  crear: number;
  completar: number;
  sinCambios: number;
  omitir: number;
  noImportar: number;
  /** Empresas con algun conflicto. */
  conflictos: number;
  /** Empresas con decisiones pendientes. */
  pendientes: number;
  vinculosNuevos: number;
  vinculosCompletar: number;
  documentosNuevos: number;
  datosCompletar: number;
  diferencias: number;
  errores: number;
}

/** Respuesta de la simulacion: nada se graba todavia. */
export interface DdMatrizImportacionSimulacionResponseDTO {
  archivo: string;
  hash: string;
  eventoId: string;
  eventoLabel: string;
  totales: DdMatrizImportacionTotalesDTO;
  /** Columnas opcionales del formulario que el archivo no trae. */
  columnasFaltantes: string[];
  errores: DdMatrizImportacionErrorDTO[];
  empresas: DdMatrizImportacionEmpresaDTO[];
}
