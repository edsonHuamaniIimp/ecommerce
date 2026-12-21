import type { EmpresaDTO } from "./empresa.dto";

/** Respuesta del alta de empresa: la ficha y los avisos para quien la registro (no bloquean el alta). */
export interface CrearEmpresaResponseDTO extends EmpresaDTO {
  avisos: string[];
}
