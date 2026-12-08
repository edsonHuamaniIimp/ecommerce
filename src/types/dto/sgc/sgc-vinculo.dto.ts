/** Vinculo actual de una solicitud de auspicios con un expediente del SGC. */
export interface SgcVinculoDTO {
  contractId: string;
  codigo: string | null;
  vinculadoAt: string | null;
  vinculadoPor: string | null;
  /** true si la revision completa la hizo el vinculo (desvincular la revierte). */
  aproboRevision: boolean;
}
