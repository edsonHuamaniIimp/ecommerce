import type { SolicitudRow } from "@/domain/models/entities";
import type { SgcExpedienteDetalle } from "@/domain/models/sgc";
import type { SgcVinculoSolicitud } from "@/domain/models/sgc-vinculo";
import type { SgcVinculoDTO } from "@/types/dto/sgc/sgc-vinculo.dto";
import type { SolicitudAuspicioSgcDTO } from "@/types/dto/sgc/solicitud-auspicio-sgc.dto";
import type { ExpedienteSgcVinculadoDTO } from "@/types/dto/sgc/expediente-sgc-vinculado.dto";
import { codigoSolicitud } from "@/lib/shared/utils/codigo-solicitud";
import { sumarMontos } from "@/lib/shared/utils/importes";
import { revisionCompletaReserva } from "@/lib/shared/utils/sgc-estado";
import { dateUtils } from "@/lib/shared/utils/date";

/** Unidades minimas por unidad de moneda (el SGC envia los montos en centimos). */
const UNIDADES_MINIMAS = 100;

export function mapSgcVinculoToDTO(vinculo: SgcVinculoSolicitud | null | undefined): SgcVinculoDTO | null {
  if (!vinculo) return null;
  return {
    contractId: vinculo.contractId,
    codigo: vinculo.codigo,
    vinculadoAt: vinculo.vinculadoAt ? dateUtils.toIso(vinculo.vinculadoAt) : null,
    vinculadoPor: vinculo.vinculadoPor,
    aproboRevision: vinculo.aproboRevision,
  };
}

/** true si la solicitud ya tiene la revision completa (Asociado y SGC aprobados). */
export function revisionCompletaDeSolicitud(row: SolicitudRow): boolean {
  return revisionCompletaReserva(row.revisionAsociado?.estado, row.sgcLifecycleStatus, row.sgcEnabled);
}

export function mapSolicitudAuspicioSgc(row: SolicitudRow): SolicitudAuspicioSgcDTO {
  const cuotas = row.planCuotas?.cuotas ?? [];
  return {
    solicitudId: row.id,
    codigo: codigoSolicitud(row.id),
    razonSocial: row.empresa,
    ruc: row.ruc ?? null,
    stands: row.standCodes,
    auspicios: (row.auspicios ?? []).map((auspicio) => ({
      codigo: auspicio.codAuspicio,
      nombre: auspicio.nombre,
      tipo: auspicio.tipo,
      importeNeto: auspicio.importeContrato,
    })),
    moneda: row.planCuotas?.moneda ?? row.moneda ?? "",
    montoTotal: cuotas.length > 0 ? sumarMontos(cuotas) : null,
    revisionCompleta: revisionCompletaDeSolicitud(row),
    estadoSolicitud: row.estadoSolicitud,
    estadoPago: row.estadoPago ?? null,
    creadaAt: dateUtils.toIso(row.createdAt),
    vinculoSgc: mapSgcVinculoToDTO(row.sgcVinculo),
  };
}

export function mapExpedienteSgcVinculado(
  expediente: SgcExpedienteDetalle,
  vinculo: SgcVinculoSolicitud,
): ExpedienteSgcVinculadoDTO {
  return {
    contractId: vinculo.contractId,
    codigo: expediente.code,
    nombre: expediente.name,
    etapa: expediente.stage,
    estado: expediente.lifecycleStatus,
    tipoContrato: expediente.contractTypeName ?? expediente.contractTypeCode ?? null,
    area: expediente.areaName,
    contraparte: expediente.counterpartyName,
    ruc: expediente.counterpartyTaxIdentifier,
    moneda: expediente.currency,
    monto: expediente.totalMinorUnits === null ? null : expediente.totalMinorUnits / UNIDADES_MINIMAS,
    fechaInicio: expediente.startDate,
    fechaFin: expediente.endDate,
    actualizadoAt: expediente.updatedAt,
    documentos: (expediente.documents ?? []).map((documento) => ({
      documentId: documento.documentId,
      categoria: documento.category,
      titulo: documento.title,
      versionId: documento.currentVersionId,
    })),
    pasos: (expediente.steps ?? [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((paso) => ({ nombre: paso.name, estado: paso.status })),
    vinculadoAt: vinculo.vinculadoAt ? dateUtils.toIso(vinculo.vinculadoAt) : null,
    vinculadoPor: vinculo.vinculadoPor,
  };
}
