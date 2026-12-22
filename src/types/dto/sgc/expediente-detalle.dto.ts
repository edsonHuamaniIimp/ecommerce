export interface SgcCompletedByDTO {
  actorName: string;
  areaName: string;
  completedAt: string;
  constancy: string;
}

export interface SgcStepDTO {
  code: string;
  name: string;
  kind: string;
  position: number;
  status: string;
  areaId: string | null;
  completedBy: SgcCompletedByDTO | null;
}

export interface SgcHistoryItemDTO {
  id: string;
  source: string;
  title: string;
  detail: string;
  actorName: string;
  occurredAt: string;
}

export interface SgcDocumentoResumenDTO {
  documentId: string;
  category: string;
  title: string;
  currentVersionId: string | null;
}

export interface SgcExpedienteDetalleDTO {
  contractId: string;
  code: string;
  name: string;
  stage: string;
  lifecycleStatus: string | null;
  areaName: string | null;
  contractTypeName: string | null;
  counterpartyName: string | null;
  counterpartyEmail: string | null;
  counterpartyTaxIdentifier: string | null;
  currency: string | null;
  totalMinorUnits: number | null;
  startDate: string | null;
  endDate: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  documents: SgcDocumentoResumenDTO[];
  steps: SgcStepDTO[];
  history: SgcHistoryItemDTO[];
  /** Si el SGC admite cerrar el expediente con el contrato firmado; ausente si no lo informa. */
  forcedFinalization?: SgcFinalizacionForzadaDTO | null;
}

export interface SgcFinalizacionForzadaDTO {
  available: boolean;
  reason: string | null;
  completed: { completedAt: string; documentVersionId: string; operatorEmail: string; sourceName: string } | null;
}
