/** Fila resumida de la Matriz de evaluacion DD (un vinculo empresa/persona). */
export interface DdMatrizEvaluacionFilaDTO {
  id: string;
  expedienteId: string;
  eventoId: string;
  eventoLabel: string;
  codigo: string;
  expedienteEstado: string;
  empresaRazonSocial: string;
  empresaRuc: string;
  /** Tipo de documento de la empresa (6 = RUC, 0 = no domiciliado). */
  empresaTipoDocumento: string | null;
  motivo: string | null;
  eventoProyecto: string | null;
  fechaIngreso: string;
  /** Decision de Legal: con "conforme" la Compliance ACEPTADO se titula CONFORME. */
  expedienteDecisionLegal: string | null;
  tipo: string;
  origen: string;
  nombre: string;
  tipoDocumento: string | null;
  documento: string | null;
  cargo: string | null;
  ambito: string;
  /** Pais ISO alpha-2; null si no se conoce. */
  pais: string | null;
  sigResultado: string | null;
  sigConclusion: string | null;
  sigFecha: string | null;
  repResultado: string | null;
  repConclusion: string | null;
  repFecha: string | null;
  cmpResultado: string | null;
  cmpConclusion: string | null;
  cmpFecha: string | null;
  resultadoFinal: string | null;
  finalFecha: string | null;
  /** Casos reputacionales creados por la derivación a Comunicaciones. */
  reputacionCasos: number;
  /** Casos aún pendientes o en análisis en Comunicaciones. */
  reputacionPendientes: number;
  /** Casos que Comunicaciones marcó como En revisión. */
  reputacionEnAnalisis: number;
  /** Casos con hallazgos registrados por Comunicaciones. */
  reputacionConHallazgos: number;
  updatedAt: string;
}
