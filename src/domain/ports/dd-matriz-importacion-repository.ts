import type {
  DdMatrizImportConsultaEmpresa,
  DdMatrizImportContexto,
  DdMatrizImportEvento,
  DdMatrizImportExpedienteCompletar,
  DdMatrizImportExpedienteNuevo,
  DdMatrizImportLoteCierre,
  DdMatrizImportLoteNuevo,
} from "@/domain/models/dd-matriz-importacion";

/** Puerto del importador de DD desde el formulario. */
export interface IDdMatrizImportacionRepository {
  /** Evento destino; null si no existe. */
  findEvento(eventoId: string): Promise<DdMatrizImportEvento | null>;
  /**
   * Por cada empresa del Excel: la registrada con el mismo identificador (o la candidata que el
   * usuario eligio), su expediente DD mas reciente en el evento (datos, representante,
   * beneficiarios de la matriz y documentos), sus DD de otros eventos y, si el identificador no
   * existe, las empresas registradas parecidas.
   * @param elegidas documento del Excel -> id de la candidata elegida (solo vale si es candidata).
   */
  contextos(
    eventoId: string,
    consultas: DdMatrizImportConsultaEmpresa[],
    elegidas?: ReadonlyMap<string, string>,
  ): Promise<DdMatrizImportContexto[]>;
  /** Abre el lote de la importacion; devuelve su id. */
  crearLote(lote: DdMatrizImportLoteNuevo): Promise<string>;
  cerrarLote(loteId: string, cierre: DdMatrizImportLoteCierre): Promise<void>;
  /** Crea la DD (Documentacion recibida) con sus beneficiarios, documentos e historial. Atomico. */
  crearExpediente(datos: DdMatrizImportExpedienteNuevo): Promise<{ id: string; codigo: string }>;
  /**
   * Completa una DD existente sin pisar: solo llena los campos que siguen vacios al grabar y
   * agrega beneficiarios y documentos. Atomico.
   */
  completarExpediente(datos: DdMatrizImportExpedienteCompletar): Promise<void>;
}
