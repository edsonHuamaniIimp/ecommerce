/**
 * Cuerpo de `PUT /api/integracion/sgc/vinculo`. `contractId: null` desvincula; el mismo valor
 * vigente no cambia nada.
 */
export interface VincularSgcRequestDTO {
  solicitudId: string;
  contractId: string | null;
  /** Usuario del SGC que hace el cambio (para la auditoria). */
  usuario?: string | null;
}
