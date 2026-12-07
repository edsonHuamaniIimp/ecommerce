import type {
  DdDocumentoTipo,
  DdMatrizImportAccion,
  DdMatrizImportCampo,
  DdMatrizImportCoincidencia,
  DdMatrizImportConflicto,
  DdMatrizImportDatoAccion,
  DdMatrizImportDocumentoAccion,
  DdMatrizImportVinculoAccion,
  DdMatrizTipoVinculo,
  DdTipoVinculoPersona,
} from "@/lib/shared/constants";

/** Persona o empresa declarada en el formulario (representante legal o beneficiario). */
export interface DdMatrizImportPersona {
  nombre: string;
  documento: string | null;
  tipoDocumento: string | null;
  nacionalidad: string | null;
}

/** Beneficiario (10% o mas) leido del texto libre del formulario. */
export interface DdMatrizImportBeneficiario extends DdMatrizImportPersona {
  documento: string;
  /** Porcentaje de participacion; null si no viene o no es valido. */
  porcentaje: number | null;
  /** Beneficiario final (persona) o empresa vinculada (persona juridica). */
  rol: DdTipoVinculoPersona;
}

/** Link de Google Drive de un documento base de la DD. */
export interface DdMatrizImportDocumentoLink {
  tipo: DdDocumentoTipo;
  url: string;
}

/** Una respuesta del formulario (una fila del Excel), ya normalizada. */
export interface DdMatrizImportRespuesta {
  /** Numero de fila en Excel (base 1), para los mensajes. */
  fila: number;
  /** Marca temporal de la respuesta; null si no viene. */
  fecha: Date | null;
  /** Identificador fiscal normalizado (sin espacios, puntos ni guiones). */
  documentoEmpresa: string;
  razonSocial: string;
  aceptaDatos: boolean;
  aceptaVerificacion: boolean;
  /** Tipos de relacion comercial (DD_VINCULOS). */
  tiposRelacion: string[];
  /** Texto de la relacion cuando no esta en el catalogo (va como "Otro"). */
  tipoRelacionOtro: string | null;
  /** Pais de constitucion ISO alpha-2; null si viene vacio o no se reconoce. */
  pais: string | null;
  paisTexto: string | null;
  /** Actividad del catalogo del formulario (DD_ACTIVIDADES_ECONOMICAS). */
  actividadEconomica: string | null;
  actividadEconomicaOtro: string | null;
  representante: DdMatrizImportPersona | null;
  beneficiarios: DdMatrizImportBeneficiario[];
  /** Partes del texto de beneficiarios que no se pudieron leer (se cargan a mano). */
  beneficiariosNoLeidos: string[];
  documentos: DdMatrizImportDocumentoLink[];
  email: string | null;
  /** Avisos de la fila (relacion o actividad fuera del catalogo, documento ilegible...). */
  avisos: string[];
}

export interface DdMatrizImportErrorFila {
  fila: number;
  documento: string;
  mensaje: string;
}

/** Resultado de leer el Excel (sin tocar la base de datos). */
export interface DdMatrizImportLectura {
  filas: DdMatrizImportRespuesta[];
  errores: DdMatrizImportErrorFila[];
  /** Columnas opcionales del formulario que el archivo no trae. */
  columnasFaltantes: string[];
}

/** Vinculo de persona o empresa ya registrado en la matriz (sin el representante legal). */
export interface DdMatrizImportVinculoActual {
  id: string;
  tipo: DdMatrizTipoVinculo;
  nombre: string;
  documento: string | null;
}

/** Expediente DD de la empresa en el evento, con lo que el importador compara. */
export interface DdMatrizImportExpedienteActual {
  id: string;
  codigo: string;
  estado: string;
  origen: string;
  paisConstitucion: string | null;
  actividadEconomica: string | null;
  actividadEconomicaOtro: string | null;
  tiposRelacion: string[];
  tipoRelacionOtro: string | null;
  email: string | null;
  aceptaDatos: boolean;
  aceptaVerificacion: boolean;
  /** Representante legal de la DD; null si no tiene nombre. */
  representante: DdMatrizImportPersona | null;
  vinculos: DdMatrizImportVinculoActual[];
  /** Tipos de documento base ya cargados. */
  documentos: string[];
}

/** Empresa registrada que podria ser la del Excel: otro documento o la misma razon social. */
export interface DdMatrizImportCandidato {
  id: string;
  documento: string;
  razonSocial: string;
  pais: string;
  /** DOCUMENTO (variante del identificador) o RAZON_SOCIAL. */
  coincidencia: DdMatrizImportCoincidencia;
}

/** DD de la empresa en otro evento. */
export interface DdMatrizImportDdOtroEvento {
  codigo: string;
  estado: string;
  eventoLabel: string;
  fechaVencimiento: Date | null;
  fechaAprobacion: Date | null;
}

/** Empresa del Excel que se busca entre las registradas. */
export interface DdMatrizImportConsultaEmpresa {
  documento: string;
  razonSocial: string;
}

/** Lo que ya existe para un identificador fiscal en el evento elegido. */
export interface DdMatrizImportContexto {
  documento: string;
  /** Empresa con ese identificador o la que el usuario eligio entre las candidatas. */
  empresa: { id: string; razonSocial: string; pais: string } | null;
  /** EXACTA (mismo identificador), ELEGIDA (candidata elegida) o null (empresa nueva). */
  coincidencia: DdMatrizImportCoincidencia | null;
  expediente: DdMatrizImportExpedienteActual | null;
  /** Empresas parecidas (solo si no hay una con el mismo identificador). */
  candidatos: DdMatrizImportCandidato[];
  /** DD de la empresa en otros eventos, la mas reciente primero. */
  otrasDd: DdMatrizImportDdOtroEvento[];
}

/** Lo que el usuario decidio para una empresa del Excel (pasos Decidir y Que se importa). */
export interface DdMatrizImportDecision {
  documento: string;
  /** Opcion elegida en cada conflicto. */
  opciones: Partial<Record<DdMatrizImportConflicto, string>>;
  /** false cuando el usuario la desmarco. */
  incluir: boolean;
  /** Claves de los items desmarcados (datos, vinculos y documentos). */
  excluir: string[];
}

export interface DdMatrizImportOpcion {
  valor: string;
  etiqueta: string;
  detalle: string | null;
}

/** Conflicto de una empresa: que opciones hay, cual se recomienda y cual eligio el usuario. */
export interface DdMatrizImportConflictoPlan {
  tipo: DdMatrizImportConflicto;
  mensaje: string;
  opciones: DdMatrizImportOpcion[];
  recomendada: string | null;
  /** Opcion valida elegida; null mientras esta pendiente. */
  elegida: string | null;
}

export interface DdMatrizImportEvento {
  id: string;
  tipoEvento: number;
  label: string;
}

/** Un dato que se completa (estaba vacio) o que difiere del registrado (no se aplica). */
export interface DdMatrizImportDato {
  campo: DdMatrizImportCampo;
  actual: string | null;
  excel: string;
  accion: DdMatrizImportDatoAccion;
  /** Clave para desmarcarlo; null si no se graba (diferencia o dato de un vinculo). */
  clave: string | null;
  excluido: boolean;
}

export interface DdMatrizImportVinculoPlan {
  tipo: DdMatrizTipoVinculo;
  persona: DdMatrizImportPersona;
  porcentaje: number | null;
  /** Rol del beneficiario en la DD; null para el representante legal. */
  rol: DdTipoVinculoPersona | null;
  accion: DdMatrizImportVinculoAccion;
  datos: DdMatrizImportDato[];
  /** Clave para desmarcarlo; null si no se graba (sin cambios). */
  clave: string | null;
  excluido: boolean;
}

export interface DdMatrizImportDocumentoPlan {
  tipo: DdDocumentoTipo;
  url: string;
  accion: DdMatrizImportDocumentoAccion;
  /** Clave para desmarcarlo; null si ya esta cargado. */
  clave: string | null;
  excluido: boolean;
}

/** Plan de una empresa del archivo: que se crea, que se completa y que se informa. */
export interface DdMatrizImportEmpresaPlan {
  documento: string;
  razonSocial: string;
  filas: number[];
  /** Marca temporal de la respuesta que manda. */
  fecha: Date | null;
  empresaId: string | null;
  /** Como se encontro la empresa registrada (EXACTA o ELEGIDA); null si es nueva. */
  coincidencia: DdMatrizImportCoincidencia | null;
  expedienteId: string | null;
  expedienteCodigo: string | null;
  expedienteEstado: string | null;
  accion: DdMatrizImportAccion;
  motivo: string | null;
  /** Situaciones en que decide el usuario. */
  conflictos: DdMatrizImportConflictoPlan[];
  /** true mientras algun conflicto no tenga una opcion valida elegida. */
  pendiente: boolean;
  /** Respuesta combinada (la mas reciente completada con las anteriores), para aplicarla. */
  respuesta: DdMatrizImportRespuesta;
  datos: DdMatrizImportDato[];
  vinculos: DdMatrizImportVinculoPlan[];
  documentos: DdMatrizImportDocumentoPlan[];
  advertencias: string[];
}

export interface DdMatrizImportTotales {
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

export interface DdMatrizImportSimulacion {
  archivo: string;
  hash: string;
  evento: DdMatrizImportEvento;
  totales: DdMatrizImportTotales;
  columnasFaltantes: string[];
  errores: DdMatrizImportErrorFila[];
  empresas: DdMatrizImportEmpresaPlan[];
}

/** Campos de la DD que el importador llena (solo los que estaban vacios). */
export interface DdMatrizImportCamposExpediente {
  tipoRelacionComercial: string[];
  tipoRelacionComercialOtro: string | null;
  actividadEconomica: string;
  actividadEconomicaOtro: string | null;
  paisConstitucion: string | null;
  emailRepresentante: string;
  aceptaDatos: boolean;
  aceptaVerificacion: boolean;
  representanteNombre: string;
  representanteTipoDocumento: string | null;
  representanteDocumento: string | null;
  representanteNacionalidad: string | null;
}

export interface DdMatrizImportBeneficiarioNuevo {
  nombre: string;
  documento: string;
  tipoDocumento: string | null;
  /** Vacia si el formulario no la trae (la columna no admite null). */
  nacionalidad: string;
  /** 0 si el formulario no trae el porcentaje (la columna no admite null). */
  porcentaje: number;
  tipoVinculoPersona: DdTipoVinculoPersona;
}

export interface DdMatrizImportDocumentoNuevo {
  tipo: DdDocumentoTipo;
  nombre: string;
  url: string;
}

/** Lo que se graba en la DD de una empresa del archivo. */
export interface DdMatrizImportCambios {
  expediente: Partial<DdMatrizImportCamposExpediente>;
  beneficiarios: DdMatrizImportBeneficiarioNuevo[];
  documentos: DdMatrizImportDocumentoNuevo[];
  resumen: { datos: number; vinculos: number; documentos: number };
}

/** Entrada del historial de la DD importada o completada. */
export interface DdMatrizImportHistorial {
  titulo: string;
  detalle: string;
  metadata: Record<string, unknown>;
}

export interface DdMatrizImportLoteNuevo {
  archivo: string;
  hash: string;
  eventoId: string;
  usuario: string;
  /** Empresas del archivo. */
  total: number;
  errores: DdMatrizImportErrorFila[];
  /** Decisiones del usuario (auditoria). */
  decisiones: DdMatrizImportDecision[];
}

export interface DdMatrizImportLoteCierre {
  importados: number;
  actualizados: number;
  omitidos: number;
  errores: DdMatrizImportErrorFila[];
}

export interface DdMatrizImportExpedienteNuevo {
  empresaId: string;
  eventoId: string;
  codigo: string;
  loteId: string;
  usuario: string;
  /** Marca temporal de la respuesta: la fecha en que la empresa envio su DD. */
  fechaEnvio: Date;
  cambios: DdMatrizImportCambios;
  historial: DdMatrizImportHistorial;
}

export interface DdMatrizImportExpedienteCompletar {
  expedienteId: string;
  usuario: string;
  cambios: DdMatrizImportCambios;
  historial: DdMatrizImportHistorial;
}

/** Empresa que no se pudo grabar (el resto del lote sigue). */
export interface DdMatrizImportFallida {
  /** Primera fila del Excel de la empresa. */
  fila: number;
  documento: string;
  razonSocial: string;
  mensaje: string;
}

/** Resultado de aplicar la importacion. */
export interface DdMatrizImportResultado {
  loteId: string;
  archivo: string;
  evento: DdMatrizImportEvento;
  creadas: number;
  completadas: number;
  sinCambios: number;
  omitidas: number;
  /** Empresas que el usuario decidio no importar. */
  noImportadas: number;
  vinculosNuevos: number;
  documentosNuevos: number;
  datosCompletados: number;
  /** Respuestas del Excel que no se pudieron leer (no se importan). */
  errores: DdMatrizImportErrorFila[];
  fallidas: DdMatrizImportFallida[];
}
