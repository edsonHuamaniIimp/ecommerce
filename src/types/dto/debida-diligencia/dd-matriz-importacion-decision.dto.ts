/**
 * Lo que el usuario decidio para una empresa del Excel (campo `decisiones` del multipart de
 * simular y aplicar, como JSON de un arreglo de estas decisiones).
 */
export interface DdMatrizImportacionDecisionDTO {
  /** Identificador fiscal normalizado de la empresa del Excel. */
  documento: string;
  /** Opcion elegida por tipo de conflicto (DD_MATRIZ_IMPORT_CONFLICTOS -> valor de la opcion). */
  opciones: Record<string, string>;
  /** false cuando el usuario desmarco la empresa en "Qué se importa". */
  incluir: boolean;
  /** Claves de los items desmarcados (datos, vinculos y documentos). */
  excluir: string[];
}
