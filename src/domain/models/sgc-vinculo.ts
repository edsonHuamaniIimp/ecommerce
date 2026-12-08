/**
 * Vinculo de una solicitud de auspicios (`reserva_empresa_auspicio`) con un expediente trabajado
 * directamente en el SGC. Lo registra y modifica el SGC por la API de integracion.
 */
export interface SgcVinculoSolicitud {
  /** contractId del expediente en el SGC (el que acepta su API). */
  contractId: string;
  /** Codigo visible del expediente en el SGC (copia tomada al vincular). */
  codigo: string | null;
  vinculadoAt: Date | null;
  vinculadoPor: string | null;
  /** true si la revision completa la hizo el vinculo: desvincular la revierte. */
  aproboRevision: boolean;
}

/** Cambio del vinculo que se persiste (contractId null = desvincular). */
export interface GuardarSgcVinculoData {
  contractId: string | null;
  codigo: string | null;
  por: string;
  aproboRevision: boolean;
}
