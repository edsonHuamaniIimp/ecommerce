import type { DdAccionLegal, DdDocumentoTipo } from "@/lib/shared/constants";

export interface DdLegalResolverRequestDTO {
  expedienteId: string;
  /** aprobar (No requiere DD reforzada), observar (Requiere DD reforzada), rechazar (Observado) o conforme. */
  decision: DdAccionLegal;
  /** Comentario de Legal visible para el cliente. */
  motivo: string | null;
  /** Comentario interno: solo lo leen Legal y Logistica. */
  comentarioInterno?: string | null;
  /** Decision de Gerencia sobre un expediente Observado: conforme o rechazar (NO APTO). */
  gerencia?: boolean;
  /** Documentos que Legal marca para correccion al observar. */
  documentosObservados?: DdDocumentoTipo[];
  informeLegalNombre: string | null;
  informeLegalUrl: string | null;
}
