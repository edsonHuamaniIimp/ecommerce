import type { DdMatrizDetalleResultado, DdMatrizListarResultado } from "@/application/debida-diligencia/dd-matriz-evaluacion-service";
import type { DdMatrizExportItem } from "@/domain/models/dd-matriz-evaluacion";
import type { DdMatrizAdjuntoEntity, DdMatrizBloque, DdMatrizFilaEntity } from "@/domain/models/dd-matriz-evaluacion";
import type {
  DdMatrizAdjuntoDTO,
  DdMatrizBloqueDTO,
  DdMatrizEvaluacionDetalleDTO,
  DdMatrizEvaluacionExportFilaDTO,
  DdMatrizEvaluacionFilaDTO,
  DdMatrizEvaluacionResponseDTO,
  DdMatrizGeneralesDTO,
  DdMatrizListaDTO,
} from "@/types/dto/debida-diligencia";
import { listasAplicables, resultadoFinalEfectivo } from "@/lib/shared/utils/dd-matriz-evaluacion";

const iso = (fecha: Date | null): string | null => (fecha ? fecha.toISOString() : null);
const soloFecha = (fecha: Date | null): string | null => (fecha ? fecha.toISOString().slice(0, 10) : null);

export function mapDdMatrizEvaluacionFilaToDTO(fila: DdMatrizFilaEntity): DdMatrizEvaluacionFilaDTO {
  return {
    id: fila.id,
    expedienteId: fila.expediente.expedienteId,
    eventoId: fila.expediente.eventoId,
    eventoLabel: fila.expediente.eventoLabel,
    codigo: fila.expediente.codigo,
    expedienteEstado: fila.expediente.estado,
    empresaRazonSocial: fila.expediente.empresaRazonSocial,
    empresaRuc: fila.expediente.empresaRuc,
    empresaTipoDocumento: fila.expediente.empresaTipoDocumento,
    motivo: fila.expediente.motivo,
    eventoProyecto: fila.expediente.eventoProyecto,
    fechaIngreso: fila.expediente.fechaIngreso.toISOString(),
    expedienteDecisionLegal: fila.expediente.decisionLegal ?? null,
    tipo: fila.tipo,
    origen: fila.origen,
    nombre: fila.nombre,
    tipoDocumento: fila.tipoDocumento,
    documento: fila.documento,
    cargo: fila.cargo,
    ambito: fila.ambito,
    pais: fila.pais,
    sigResultado: fila.sigResultado,
    sigConclusion: fila.sigConclusion,
    sigFecha: iso(fila.sigFecha),
    repResultado: fila.repResultado,
    repConclusion: fila.repConclusion,
    repFecha: iso(fila.repFecha),
    cmpResultado: fila.cmpResultado,
    cmpConclusion: fila.cmpConclusion,
    cmpFecha: iso(fila.cmpFecha),
    resultadoFinal: fila.resultadoFinal,
    finalFecha: iso(fila.finalFecha),
    reputacionCasos: fila.reputacionCasos,
    reputacionPendientes: fila.reputacionPendientes,
    reputacionEnAnalisis: fila.reputacionEnAnalisis,
    reputacionConHallazgos: fila.reputacionConHallazgos,
    updatedAt: fila.updatedAt.toISOString(),
  };
}

export function mapDdMatrizEvaluacionListaToDTO(resultado: DdMatrizListarResultado): DdMatrizEvaluacionResponseDTO {
  return {
    data: resultado.data.map(mapDdMatrizEvaluacionFilaToDTO),
    total: resultado.total,
    page: resultado.page,
    perPage: resultado.perPage,
    totalPages: resultado.totalPages,
    paises: resultado.paises.map((p) => ({ pais: p.pais, total: p.total })),
    nuevas: resultado.nuevas,
  };
}

function mapBloque(bloque: DdMatrizBloque): DdMatrizBloqueDTO {
  return {
    fecha: iso(bloque.fecha),
    responsable: bloque.responsable,
    resultado: bloque.resultado,
    observaciones: bloque.observaciones,
    conclusion: bloque.conclusion,
  };
}

export function mapDdMatrizAdjuntoToDTO(adjunto: DdMatrizAdjuntoEntity): DdMatrizAdjuntoDTO {
  return {
    id: adjunto.id,
    categoria: adjunto.categoria,
    nombre: adjunto.nombre,
    url: adjunto.url,
    mimeType: adjunto.mimeType,
    tamano: adjunto.tamano,
    creadoPor: adjunto.creadoPor,
    createdAt: adjunto.createdAt.toISOString(),
  };
}

export function mapDdMatrizEvaluacionDetalleToDTO(detalle: DdMatrizDetalleResultado): DdMatrizEvaluacionDetalleDTO {
  const { vinculo, empresa, adjuntos, permisos } = detalle;
  const generalesOrigen = empresa ?? vinculo;
  const generales: DdMatrizGeneralesDTO = {
    fechaInicioActividades: soloFecha(generalesOrigen.fechaInicioActividades),
    estadoContribuyente: generalesOrigen.estadoContribuyente,
    direccionLegal: generalesOrigen.direccionLegal ?? vinculo.expediente.empresaDireccionFiscal,
    actividadEconomica: generalesOrigen.actividadEconomica ?? vinculo.expediente.actividadEconomica,
    motivo: generalesOrigen.motivo ?? vinculo.expediente.motivo,
    eventoProyecto: generalesOrigen.eventoProyecto ?? vinculo.expediente.eventoProyecto,
    paisEmpresa: empresa?.pais ?? vinculo.expediente.empresaPais,
    historialIimp: generalesOrigen.historialIimp,
    beneficioMutuo: generalesOrigen.beneficioMutuo,
  };
  const listas: DdMatrizListaDTO[] = listasAplicables(
    vinculo.tipo,
    vinculo.ambito,
    vinculo.tipoDocumento,
  ).map((lista) => ({
    codigo: lista.codigo,
    label: lista.label,
    color: lista.color,
    valor: vinculo.listas[lista.codigo] ?? null,
    observacion: vinculo.listasObservaciones[lista.codigo] ?? null,
  }));

  return {
    id: vinculo.id,
    tipo: vinculo.tipo,
    origen: vinculo.origen,
    nombre: vinculo.nombre,
    tipoDocumento: vinculo.tipoDocumento,
    documento: vinculo.documento,
    nacionalidad: vinculo.nacionalidad,
    cargo: vinculo.cargo,
    ambito: vinculo.ambito,
    ambitoEditado: vinculo.ambitoEditado,
    pais: vinculo.pais,
    paisEditado: vinculo.paisEditado,
    expediente: {
      expedienteId: vinculo.expediente.expedienteId,
      eventoId: vinculo.expediente.eventoId,
      codigo: vinculo.expediente.codigo,
      estado: vinculo.expediente.estado,
      empresaRazonSocial: vinculo.expediente.empresaRazonSocial,
      empresaRuc: vinculo.expediente.empresaRuc,
      empresaTipoDocumento: vinculo.expediente.empresaTipoDocumento,
      paisConstitucion: vinculo.expediente.paisConstitucion,
      actividadEconomica: vinculo.expediente.actividadEconomica,
      tipoRelacionComercial: vinculo.expediente.tipoRelacionComercial,
      motivo: vinculo.expediente.motivo,
      eventoProyecto: vinculo.expediente.eventoProyecto,
      fechaIngreso: vinculo.expediente.fechaIngreso.toISOString(),
      revisadoPor: vinculo.expediente.revisadoPor,
      fechaRevision: iso(vinculo.expediente.fechaRevision),
      decisionLegal: vinculo.expediente.decisionLegal ?? null,
    },
    generales,
    listas,
    sig: mapBloque(vinculo.sig),
    reputacional: mapBloque(vinculo.reputacional),
    compliance: mapBloque(vinculo.compliance),
    resultadoFinal: vinculo.resultadoFinal,
    finalFecha: iso(vinculo.finalFecha),
    finalPor: vinculo.finalPor,
    finalComentario: vinculo.finalComentario,
    adjuntos: adjuntos.map(mapDdMatrizAdjuntoToDTO),
    permisos,
    updatedAt: vinculo.updatedAt.toISOString(),
  };
}

/** Fila de exportacion en el formato de la matriz oficial; los datos generales salen de la fila de la empresa. */
export function mapDdMatrizExportFilaToDTO(item: DdMatrizExportItem): DdMatrizEvaluacionExportFilaDTO {
  const { vinculo, empresa } = item;
  const origen = empresa ?? vinculo;
  const ctx = vinculo.expediente;
  return {
    expedienteCodigo: ctx.codigo,
    eventoId: ctx.eventoId,
    eventoLabel: ctx.eventoLabel,
    fechaIngreso: ctx.fechaIngreso.toISOString(),
    fechaRevisionExpediente: iso(ctx.fechaRevision),
    revisadoPor: ctx.revisadoPor,
    decisionLegal: ctx.decisionLegal ?? null,
    empresa: {
      razonSocial: ctx.empresaRazonSocial,
      ruc: ctx.empresaRuc,
      ambito: origen.ambito,
      pais: origen.pais ?? ctx.empresaPais,
      fechaInicioActividades: soloFecha(origen.fechaInicioActividades),
      estadoContribuyente: origen.estadoContribuyente,
      direccionLegal: origen.direccionLegal ?? ctx.empresaDireccionFiscal,
      actividadEconomica: origen.actividadEconomica ?? ctx.actividadEconomica,
      motivo: origen.motivo ?? ctx.motivo,
      eventoProyecto: origen.eventoProyecto ?? ctx.eventoProyecto,
      historialIimp: origen.historialIimp,
      beneficioMutuo: origen.beneficioMutuo,
      listas: origen.listas,
    },
    vinculo: {
      id: vinculo.id,
      tipo: vinculo.tipo,
      nombre: vinculo.nombre,
      tipoDocumento: vinculo.tipoDocumento,
      documento: vinculo.documento,
      nacionalidad: vinculo.nacionalidad,
      cargo: vinculo.cargo,
      ambito: vinculo.ambito,
      pais: vinculo.pais,
      listas: vinculo.listas,
      listasObservaciones: vinculo.listasObservaciones,
      sig: mapBloque(vinculo.sig),
      reputacional: mapBloque(vinculo.reputacional),
      compliance: mapBloque(vinculo.compliance),
      /* El efectivo (estado del expediente cuando no hay resultado guardado) es el que ve la bandeja. */
      resultadoFinal: resultadoFinalEfectivo(vinculo.resultadoFinal, ctx.estado),
    },
  };
}
