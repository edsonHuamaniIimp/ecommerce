import {
  DD_DOCUMENTOS_REQUERIDOS,
  DD_MATRIZ_IMPORT_CAMPO_LABELS,
  DD_MATRIZ_IMPORT_CONFLICTO_LABELS,
  DD_MATRIZ_TIPO_VINCULO_LABELS,
  DD_TIPO_VINCULO_PERSONA_LABELS,
} from "@/lib/shared/constants";
import type {
  DdMatrizImportConflictoPlan,
  DdMatrizImportDato,
  DdMatrizImportDecision,
  DdMatrizImportResultado,
  DdMatrizImportSimulacion,
  DdMatrizImportVinculoPlan,
} from "@/domain/models/dd-matriz-importacion";
import type {
  DdMatrizImportacionConflictoDTO,
  DdMatrizImportacionDatoDTO,
  DdMatrizImportacionDecisionDTO,
  DdMatrizImportacionResultadoResponseDTO,
  DdMatrizImportacionSimulacionResponseDTO,
} from "@/types/dto/debida-diligencia";

const mapDato = (dato: DdMatrizImportDato): DdMatrizImportacionDatoDTO => ({
  campo: dato.campo,
  etiqueta: DD_MATRIZ_IMPORT_CAMPO_LABELS[dato.campo],
  actual: dato.actual,
  excel: dato.excel,
  accion: dato.accion,
  clave: dato.clave,
  excluido: dato.excluido,
});

const mapConflicto = (conflicto: DdMatrizImportConflictoPlan): DdMatrizImportacionConflictoDTO => ({
  tipo: conflicto.tipo,
  titulo: DD_MATRIZ_IMPORT_CONFLICTO_LABELS[conflicto.tipo],
  mensaje: conflicto.mensaje,
  opciones: conflicto.opciones.map((opcion) => ({ ...opcion })),
  recomendada: conflicto.recomendada,
  elegida: conflicto.elegida,
});

/** Decision del request (ya validada) al modelo del dominio. */
export function mapDdMatrizImportDecisionFromDTO(dto: DdMatrizImportacionDecisionDTO): DdMatrizImportDecision {
  return {
    documento: dto.documento,
    opciones: { ...dto.opciones },
    incluir: dto.incluir,
    excluir: [...dto.excluir],
  };
}

/** Rol visible del vinculo, con el porcentaje de participacion si lo trae. */
function cargoVinculo(vinculo: DdMatrizImportVinculoPlan): string {
  const base = vinculo.rol ? DD_TIPO_VINCULO_PERSONA_LABELS[vinculo.rol] : DD_MATRIZ_TIPO_VINCULO_LABELS[vinculo.tipo];
  return vinculo.porcentaje !== null ? `${base} (${vinculo.porcentaje}%)` : base;
}

const tituloDocumento = (tipo: string): string =>
  DD_DOCUMENTOS_REQUERIDOS.find((documento) => documento.tipo === tipo)?.titulo ?? tipo;

export function mapDdMatrizImportSimulacionToDTO(
  simulacion: DdMatrizImportSimulacion,
): DdMatrizImportacionSimulacionResponseDTO {
  return {
    archivo: simulacion.archivo,
    hash: simulacion.hash,
    eventoId: simulacion.evento.id,
    eventoLabel: simulacion.evento.label,
    totales: simulacion.totales,
    columnasFaltantes: simulacion.columnasFaltantes,
    errores: simulacion.errores,
    empresas: simulacion.empresas.map((empresa) => ({
      documento: empresa.documento,
      razonSocial: empresa.razonSocial,
      filas: empresa.filas,
      fecha: empresa.fecha?.toISOString() ?? null,
      empresaExiste: empresa.empresaId !== null,
      coincidencia: empresa.coincidencia,
      expedienteCodigo: empresa.expedienteCodigo,
      expedienteEstado: empresa.expedienteEstado,
      accion: empresa.accion,
      motivo: empresa.motivo,
      datos: empresa.datos.map(mapDato),
      vinculos: empresa.vinculos.map((vinculo) => ({
        tipo: vinculo.tipo,
        cargo: cargoVinculo(vinculo),
        nombre: vinculo.persona.nombre,
        documento: vinculo.persona.documento,
        tipoDocumento: vinculo.persona.tipoDocumento,
        nacionalidad: vinculo.persona.nacionalidad,
        porcentaje: vinculo.porcentaje,
        accion: vinculo.accion,
        datos: vinculo.datos.map(mapDato),
        clave: vinculo.clave,
        excluido: vinculo.excluido,
      })),
      documentos: empresa.documentos.map((documento) => ({
        tipo: documento.tipo,
        titulo: tituloDocumento(documento.tipo),
        url: documento.url,
        accion: documento.accion,
        clave: documento.clave,
        excluido: documento.excluido,
      })),
      advertencias: empresa.advertencias,
      conflictos: empresa.conflictos.map(mapConflicto),
      pendiente: empresa.pendiente,
    })),
  };
}

export function mapDdMatrizImportResultadoToDTO(resultado: DdMatrizImportResultado): DdMatrizImportacionResultadoResponseDTO {
  return {
    loteId: resultado.loteId,
    archivo: resultado.archivo,
    eventoId: resultado.evento.id,
    eventoLabel: resultado.evento.label,
    creadas: resultado.creadas,
    completadas: resultado.completadas,
    sinCambios: resultado.sinCambios,
    omitidas: resultado.omitidas,
    noImportadas: resultado.noImportadas,
    vinculosNuevos: resultado.vinculosNuevos,
    documentosNuevos: resultado.documentosNuevos,
    datosCompletados: resultado.datosCompletados,
    errores: resultado.errores,
    fallidas: resultado.fallidas,
  };
}
