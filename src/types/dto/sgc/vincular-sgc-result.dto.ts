import type { SgcVinculoAccion } from "@/lib/shared/constants";
import type { SgcVinculoDTO } from "./sgc-vinculo.dto";

/** Resultado de `PUT /api/integracion/sgc/vinculo`. */
export interface VincularSgcResultDTO {
  solicitudId: string;
  codigo: string;
  accion: SgcVinculoAccion;
  vinculoSgc: SgcVinculoDTO | null;
  /** Estado de la revision despues del cambio. */
  revisionCompleta: boolean;
  /** true si esta llamada aprobo la revision; false si la mantuvo o no aplica. */
  aproboRevision: boolean;
  /** true si esta llamada revirtio la revision (desvincular). */
  revirtioRevision: boolean;
}
