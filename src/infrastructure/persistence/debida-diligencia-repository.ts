import "server-only";

import { prisma } from "@/lib/server/db";
import { iniciarRevisionSiRecibida } from "./dd-inicio-revision";
import type { Prisma } from "@prisma/client";
import type {
  DdBandejaParams,
  DdBandejaResult,
  DdBandejaRow,
  DdClientesParams,
  DdClientesRawResult,
  DdDocumentoEntity,
  DdEmpresaEstadoEntity,
  DdEmpresaEstadoImportData,
  DdEmpresasParams,
  DdEmpresasRawResult,
  DdEmpresaResumen,
  DdExpedienteEntity,
  DdGuardarData,
  DdHistorialCreacion,
  DdHistorialEventoEntity,
  DdMaestraItem,
  DdMatrizParams,
  DdMatrizResult,
  DdMatrizRow,
  DdMisExpedientesParams,
  DdMisExpedientesResult,
  DdObservacionCreacion,
  DdObservacionEntity,
  DdPanelKpis,
  DdPanelVinculo,
  DdReputacionActualizacion,
  DdReputacionCasoEntity,
  DdReputacionCreacion,
  DdReputacionObservacionActualizacion,
  DdReputacionGrupo,
  DdReputacionParams,
  DdReputacionResult,
  DdVinculoReputacionInput,
} from "@/domain/models/debida-diligencia";
import type {
  DdConclusionMatrizCierre,
  DdEstadoExpedienteData,
  DdReputacionCasoActualizado,
  DdResumenReputacionExpediente,
  IDebidaDiligenciaRepository,
} from "@/domain/ports/debida-diligencia-repository";
import {
  DD_CODIGO_DIGITOS,
  DD_CODIGO_PREFIJO,
  DD_DIAS_POR_VENCER,
  DD_DOCUMENTOS_FILTRO,
  DD_SOLICITUDES_FILTRO,
  DD_BANDEJA_ORDEN,
  DD_ASIGNACION_FILTRO,
  DD_FILTRO_POR_VENCER,
  DD_FILTRO_REQUIERE_DECLARACION_VIGENCIA,
  DD_FILTRO_VENCIDA,
  DD_FILTRO_LEGAL_SEGUIMIENTO,
  DD_ACCIONES_LEGAL,
  type DdAccionLegal,
  DD_TIPO_VINCULO_PERSONA_LABELS,
  DD_TIPOS_VINCULO_PERSONA,
  DD_FILTRO_SIN_INICIAR,
  DD_MULTIPLES_FILTRO,
  DD_FILTRO_TODAS,
  DD_IMPORTACION_REVISOR,
  DD_REPUTACION_FILTRO_PENDIENTE,
  DD_DOCUMENTO_ESTADOS,
  DD_DOCUMENTOS,
  DD_DOCUMENTOS_REQUERIDOS,
  DD_ESTADOS,
  DD_ESTADOS_EVALUACION,
  DD_MATRIZ_RESULTADOS_FINALES,
  DD_MATRIZ_RESULTADOS_FINALES_ABIERTOS,
  DD_MATRIZ_TIPOS_VINCULO,
  DD_ESTADOS_PENDIENTES,
  DD_OBSERVACION_AREAS,
  DD_OBSERVACION_ESTADOS,
  DD_ORIGENES,
  DD_REPUTACION_ESTADOS,
  DD_REPUTACION_ORDEN,
  DD_RESULTADOS,
  DD_VIGENCIA_MESES,
  DD_VINCULOS,
  DD_VINCULO_LABELS,
  ESTADOS_EMPRESA,
  type DdDocumentoEstado,
  type DdDocumentoTipo,
  type DdEstado,
} from "@/lib/shared/constants";
import { ddUtils } from "@/lib/shared/utils/debida-diligencia";
import { conclusionReputacionalTrasResultado } from "@/lib/shared/utils/dd-matriz-conclusion-reputacional";
import { dateUtils } from "@/lib/shared/utils/date";
import { normalizarDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import { normalizarTexto } from "@/lib/shared/utils/normalizar-texto";

const empresaSelect = {
  id: true,
  ruc: true,
  tipoDocumento: true,
  razonSocial: true,
  nombreComercial: true,
  sitioWeb: true,
  emailContacto: true,
  representanteLegalNombre: true,
  representanteLegalDni: true,
  representanteCorreo: true,
  logoUrl: true,
} satisfies Prisma.EmpresaSelect;

const eventoSelect = {
  id: true,
  anio: true,
  eventoPadre: { select: { nombre: true } },
} satisfies Prisma.EventoSelect;

/** Usuarios activos de la empresa: sin cuenta para ingresar, el cliente no puede subsanar. */
/** Guarda un caso reputacional y devuelve el estado que tenia antes (detecta el cierre). */
async function actualizarCasoReputacion(
  id: string,
  data: DdReputacionObservacionActualizacion | DdReputacionActualizacion,
): Promise<DdReputacionCasoActualizado> {
  return prisma.$transaction(async (tx) => {
    const previo = await tx.debidaDiligenciaReputacion.findUniqueOrThrow({
      where: { id },
      select: { estado: true },
    });
    const caso = await tx.debidaDiligenciaReputacion.update({
      where: { id },
      data: {
        estado: data.estado,
        resultado: data.resultado,
        comentario: data.comentario,
        linkHallazgos: data.linkHallazgos,
        revisor: data.revisor,
        fechaCierre: data.cerrar ? dateUtils.now() : null,
      },
      select: { derivadoPor: true, vinculoId: true, expedienteId: true },
    });
    return { ...caso, estadoAnterior: previo.estado };
  });
}

const usuariosActivosCount = {
  _count: { select: { usuarios: { where: { flgActivo: true } } } },
} satisfies Prisma.EmpresaSelect;

const expedienteInclude = {
  empresa: { select: { ...empresaSelect, ...usuariosActivosCount } },
  evento: { select: eventoSelect },
  beneficiarios: { orderBy: { orden: "asc" } },
  documentos: {
    orderBy: { createdAt: "asc" },
    include: { versiones: { orderBy: { version: "asc" } } },
  },
  observaciones: { orderBy: { createdAt: "asc" } },
  reputacion: {
    orderBy: { fechaDerivacion: "asc" },
    include: { vinculo: { select: { id: true, tipo: true, nombre: true, tipoDocumento: true, documento: true } } },
  },
} satisfies Prisma.DebidaDiligenciaInclude;

type ExpedienteRow = Prisma.DebidaDiligenciaGetPayload<{ include: typeof expedienteInclude }>;

const reputacionInclude = {
  vinculo: { select: { id: true, tipo: true, nombre: true, tipoDocumento: true, documento: true } },
  expediente: {
    select: {
      codigo: true,
      empresa: { select: empresaSelect },
      representanteNombre: true,
      representanteNacionalidad: true,
      beneficiarios: { select: { nombre: true, nacionalidad: true, tipoVinculoPersona: true } },
      observaciones: { where: { estado: DD_OBSERVACION_ESTADOS.ABIERTA } },
    },
  },
} satisfies Prisma.DebidaDiligenciaReputacionInclude;

type ReputacionRow = Prisma.DebidaDiligenciaReputacionGetPayload<{ include: typeof reputacionInclude }>;

type EmpresaRow = Prisma.EmpresaGetPayload<{ select: typeof empresaSelect }> & {
  _count?: { usuarios: number };
};

function mapEmpresa(row: EmpresaRow): DdEmpresaResumen {
  return {
    ...(row._count ? { cuentaActiva: row._count.usuarios > 0 } : {}),
    id: row.id,
    ruc: row.ruc,
    tipoDocumento: row.tipoDocumento,
    razonSocial: row.razonSocial,
    nombreComercial: row.nombreComercial ?? null,
    sitioWeb: row.sitioWeb ?? null,
    emailContacto: row.emailContacto ?? null,
    representanteLegalNombre: row.representanteLegalNombre ?? null,
    representanteLegalDni: row.representanteLegalDni ?? null,
    representanteCorreo: row.representanteCorreo ?? null,
    logoUrl: row.logoUrl ?? null,
  };
}

function mapExpediente(row: ExpedienteRow): DdExpedienteEntity {
  return {
    id: row.id,
    empresaId: row.empresaId,
    eventoId: row.eventoId,
    codigo: row.codigo,
    estado: row.estado as DdEstado,
    origen: row.origen,
    estadoOrigen: row.estadoOrigen ?? null,
    eventoProyecto: row.eventoProyecto ?? null,
    motivoImportacion: row.motivoImportacion ?? null,
    importacionId: row.importacionId ?? null,
    tipoRelacionComercial: row.tipoRelacionComercial as DdExpedienteEntity["tipoRelacionComercial"],
    tipoRelacionComercialOtro: row.tipoRelacionComercialOtro ?? null,
    actividadEconomica: row.actividadEconomica ?? null,
    actividadEconomicaOtro: row.actividadEconomicaOtro ?? null,
    paisConstitucion: row.paisConstitucion ?? null,
    sitioWeb: row.sitioWeb ?? null,
    emailRepresentante: row.emailRepresentante ?? null,
    aceptaDatos: row.aceptaDatos,
    aceptaVerificacion: row.aceptaVerificacion,
    declaraVerdad: row.declaraVerdad,
    vinculosCompletos: row.vinculosCompletos,
    vinculosCompletosPor: row.vinculosCompletosPor ?? null,
    vinculosCompletosEn: row.vinculosCompletosEn ?? null,
    representanteNombre: row.representanteNombre ?? null,
    representanteTipoDocumento: row.representanteTipoDocumento ?? null,
    representanteDocumento: row.representanteDocumento ?? null,
    representanteNacionalidad: row.representanteNacionalidad ?? null,
    fechaEnvio: row.fechaEnvio ?? null,
    fechaRevision: row.fechaRevision ?? null,
    fechaAprobacion: row.fechaAprobacion ?? null,
    fechaVencimiento: row.fechaVencimiento ?? null,
    fechaRechazo: row.fechaRechazo ?? null,
    revisadoPor: row.revisadoPor ?? null,
    motivoRechazo: row.motivoRechazo ?? null,
    fechaDerivacionLegal: row.fechaDerivacionLegal ?? null,
    derivadoLegalPor: row.derivadoLegalPor ?? null,
    informeLogisticaUrl: row.informeLogisticaUrl ?? null,
    fechaLegal: row.fechaLegal ?? null,
    legalRevisor: row.legalRevisor ?? null,
    decisionLegal: row.decisionLegal as DdExpedienteEntity["decisionLegal"],
    motivoLegal: row.motivoLegal ?? null,
    informeLegalNombre: row.informeLegalNombre ?? null,
    informeLegalUrl: row.informeLegalUrl ?? null,
    comentarioInternoLegal: row.comentarioInternoLegal ?? null,
    respuestaLegalCliente: row.respuestaLegalCliente ?? null,
    fechaRespuestaLegal: row.fechaRespuestaLegal ?? null,
    creadoPor: row.creadoPor,
    actualizadoPor: row.actualizadoPor ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    empresa: mapEmpresa(row.empresa),
    evento: {
      id: row.evento.id,
      nombre: `${row.evento.eventoPadre.nombre} ${row.evento.anio}`.trim(),
      anio: row.evento.anio,
    },
    beneficiarios: row.beneficiarios.map((b) => ({
      id: b.id,
      orden: b.orden,
      nombre: b.nombre,
      documento: b.documento,
      tipoDocumento: b.tipoDocumento ?? null,
      nacionalidad: b.nacionalidad,
      porcentaje: Number(b.porcentaje),
      tipoVinculoPersona: b.tipoVinculoPersona ?? null,
    })),
    documentos: row.documentos.map((d) => ({
      id: d.id,
      tipo: d.tipo as DdDocumentoEntity["tipo"],
      nombre: d.nombre,
      url: d.url,
      estado: d.estado as DdDocumentoEntity["estado"],
      observacion: d.observacion ?? null,
      updatedAt: d.updatedAt,
      versiones: d.versiones.map((v) => ({
        id: v.id,
        version: v.version,
        nombre: v.nombre,
        url: v.url,
        creadoPor: v.creadoPor ?? null,
        createdAt: v.createdAt,
      })),
    })),
    observaciones: row.observaciones.map((o) => ({
      id: o.id,
      area: o.area as DdObservacionEntity["area"],
      documentoTipo: o.documentoTipo as DdObservacionEntity["documentoTipo"],
      vinculoTipo: o.vinculoTipo as DdObservacionEntity["vinculoTipo"],
      beneficiarioId: o.beneficiarioId ?? null,
      vinculoNombre: o.vinculoNombre ?? null,
      texto: o.texto,
      estado: o.estado,
      creadoPor: o.creadoPor,
      fechaResolucion: o.fechaResolucion ?? null,
      createdAt: o.createdAt,
    })),
    reputacion: row.reputacion.map((r) => ({
      id: r.id,
      vinculoId: r.vinculoId ?? null,
      vinculoTipo: r.vinculo?.tipo ?? null,
      vinculoNombre: r.vinculo?.nombre ?? null,
      vinculoDocumento: r.vinculo?.documento ?? null,
      nombreARevisar: r.nombreARevisar,
      cargo: cargoNombreARevisar(row, r.nombreARevisar),
      nacionalidad: ddUtils.nacionalidadNombreARevisar(row, r.nombreARevisar),
      sitioWeb: r.sitioWeb ?? null,
      estado: r.estado as DdReputacionCasoEntity["estado"],
      resultado: r.resultado as DdReputacionCasoEntity["resultado"],
      comentario: r.comentario ?? null,
      linkHallazgos: r.linkHallazgos ?? null,
      derivadoPor: r.derivadoPor,
      fechaDerivacion: r.fechaDerivacion,
      revisor: r.revisor ?? null,
      fechaCierre: r.fechaCierre ?? null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })),
  };
}

function cargoNombreARevisar(expediente: ReputacionRow["expediente"], nombre: string): string | null {
  const buscado = nombre.trim();
  if (buscado === expediente.empresa.razonSocial.trim()) return "Empresa";
  if (expediente.representanteNombre?.trim() === buscado) return "Representante legal";
  const beneficiario = expediente.beneficiarios.find((item) => item.nombre.trim() === buscado);
  if (!beneficiario) return null;
  const rol = beneficiario.tipoVinculoPersona ?? DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL;
  return DD_TIPO_VINCULO_PERSONA_LABELS[rol as keyof typeof DD_TIPO_VINCULO_PERSONA_LABELS] ?? "Beneficiario final";
}

function mapReputacion(row: ReputacionRow): DdReputacionGrupo["casos"][number] {
  return {
    id: row.id,
    expedienteId: row.expedienteId,
    codigo: row.expediente.codigo,
    empresa: mapEmpresa(row.expediente.empresa),
    vinculoId: row.vinculoId ?? null,
    vinculoTipo: row.vinculo?.tipo ?? null,
    vinculoNombre: row.vinculo?.nombre ?? null,
    vinculoDocumento: row.vinculo?.documento ?? null,
    nombreARevisar: row.nombreARevisar,
    cargo: cargoNombreARevisar(row.expediente, row.nombreARevisar),
    nacionalidad: ddUtils.nacionalidadNombreARevisar(row.expediente, row.nombreARevisar),
    sitioWeb: row.sitioWeb ?? null,
    estado: row.estado as DdReputacionGrupo["casos"][number]["estado"],
    resultado: row.resultado as DdReputacionGrupo["casos"][number]["resultado"],
    comentario: row.comentario ?? null,
    linkHallazgos: row.linkHallazgos ?? null,
    derivadoPor: row.derivadoPor,
    fechaDerivacion: row.fechaDerivacion,
    revisor: row.revisor ?? null,
    fechaCierre: row.fechaCierre ?? null,
    observacionesAbiertas: row.expediente.observaciones.length,
  };
}

export class DebidaDiligenciaPrismaRepository implements IDebidaDiligenciaRepository {
  async findExpedientePorEmpresaEvento(empresaId: string, eventoId: string): Promise<DdExpedienteEntity | null> {
    const row = await prisma.debidaDiligencia.findFirst({
      where: { empresaId, eventoId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: expedienteInclude,
    });
    return row ? mapExpediente(row) : null;
  }

  async findExpedienteAprobadoVigentePorEmpresa(
    empresaId: string,
    ahora: Date,
  ): Promise<DdExpedienteEntity | null> {
    const limiteAprobacion = dateUtils.addMonths(ahora, -DD_VIGENCIA_MESES);
    const row = await prisma.debidaDiligencia.findFirst({
      where: {
        empresaId,
        estado: DD_ESTADOS.APROBADA,
        OR: [
          { fechaVencimiento: { gt: ahora } },
          { fechaVencimiento: null, fechaAprobacion: { gt: limiteAprobacion } },
        ],
      },
      orderBy: [{ fechaVencimiento: "desc" }, { createdAt: "desc" }],
      include: expedienteInclude,
    });
    return row ? mapExpediente(row) : null;
  }

  async tieneExpedienteImportadoAprobadoVigente(
    empresaId: string,
    ahora: Date,
  ): Promise<boolean> {
    const limiteAprobacion = dateUtils.addMonths(ahora, -DD_VIGENCIA_MESES);
    const row = await prisma.debidaDiligencia.findFirst({
      where: {
        empresaId,
        estado: DD_ESTADOS.APROBADA,
        origen: DD_ORIGENES.IMPORTADO,
        OR: [
          { fechaVencimiento: { gt: ahora } },
          { fechaVencimiento: null, fechaAprobacion: { gt: limiteAprobacion } },
        ],
      },
      select: { id: true },
    });
    return Boolean(row);
  }

  async findExpedienteAprobadoVigentePorEmpresaEvento(
    empresaId: string,
    eventoId: string,
    ahora: Date,
  ): Promise<DdExpedienteEntity | null> {
    const limiteAprobacion = dateUtils.addMonths(ahora, -DD_VIGENCIA_MESES);
    const row = await prisma.debidaDiligencia.findFirst({
      where: {
        empresaId,
        eventoId,
        estado: DD_ESTADOS.APROBADA,
        OR: [
          { fechaVencimiento: { gt: ahora } },
          /* Legado sin fecha de cese: la vigencia corre desde la aprobacion. */
          { fechaVencimiento: null, fechaAprobacion: { gt: limiteAprobacion } },
        ],
      },
      orderBy: [{ fechaVencimiento: "desc" }, { createdAt: "desc" }],
      include: expedienteInclude,
    });
    return row ? mapExpediente(row) : null;
  }

  async findExpedientePorId(id: string): Promise<DdExpedienteEntity | null> {
    const row = await prisma.debidaDiligencia.findUnique({ where: { id }, include: expedienteInclude });
    return row ? mapExpediente(row) : null;
  }

  async listarMisExpedientes(params: DdMisExpedientesParams): Promise<DdMisExpedientesResult> {
    const where: Prisma.DebidaDiligenciaWhereInput = { empresaId: params.empresaId };
    if (params.estado && params.estado !== DD_FILTRO_TODAS) {
      where.estado = params.estado;
    }
    if (params.eventoId) {
      where.eventoId = params.eventoId;
    }
    if (params.search?.trim()) {
      where.codigo = { contains: params.search.trim(), mode: "insensitive" };
    }

    const [rows, total] = await Promise.all([
      prisma.debidaDiligencia.findMany({
        where,
        include: expedienteInclude,
        orderBy: [{ createdAt: "desc" }, { codigo: "desc" }],
        skip: (params.page - 1) * params.perPage,
        take: params.perPage,
      }),
      prisma.debidaDiligencia.count({ where }),
    ]);

    return {
      data: rows.map(mapExpediente),
      total,
      page: params.page,
      perPage: params.perPage,
      totalPages: Math.ceil(total / params.perPage),
    };
  }

  async findEmpresaResumen(empresaId: string): Promise<DdEmpresaResumen | null> {
    const row = await prisma.empresa.findUnique({ where: { id: empresaId }, select: empresaSelect });
    return row ? mapEmpresa(row) : null;
  }

  async findEmpresaIdPorRazonSocial(razonSocial: string): Promise<string | null> {
    const row = await prisma.empresa.findFirst({
      where: { razonSocial: { equals: razonSocial.trim(), mode: "insensitive" } },
      select: { id: true },
    });
    return row?.id ?? null;
  }

  async findEmpresaEstado(
    documento: string | null,
    razonSocial: string | null,
  ): Promise<DdEmpresaEstadoEntity | null> {
    const or: Prisma.DebidaDiligenciaEmpresaEstadoWhereInput[] = [];
    const doc = documento?.trim();
    if (doc) {
      or.push({ documento: { equals: doc, mode: "insensitive" } });
      const normalizado = doc.replace(/[^A-Z0-9]/gi, "").toUpperCase();
      if (normalizado && normalizado !== doc.toUpperCase()) {
        or.push({ documento: { equals: normalizado, mode: "insensitive" } });
      }
    }
    if (razonSocial?.trim()) {
      or.push({ razonSocial: { equals: razonSocial.trim(), mode: "insensitive" } });
    }
    if (or.length === 0) return null;

    const row = await prisma.debidaDiligenciaEmpresaEstado.findFirst({
      where: { OR: or },
      orderBy: { updatedAt: "desc" },
    });
    return row as unknown as DdEmpresaEstadoEntity | null;
  }

  async tieneVinculoNoApto(empresaId: string): Promise<boolean> {
    const row = await prisma.ddMatrizVinculo.findFirst({
      where: {
        resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
        expediente: { empresaId },
      },
      select: { id: true },
    });
    return Boolean(row);
  }

  async tieneVinculoNoAptoPorDocumento(documento: string): Promise<boolean> {
    const doc = documento.trim();
    if (!doc) return false;
    const row = await prisma.ddMatrizVinculo.findFirst({
      where: {
        resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
        expediente: { empresa: { ruc: { equals: doc, mode: "insensitive" } } },
      },
      select: { id: true },
    });
    return Boolean(row);
  }

  async listarNombresMatriz(expedienteId: string): Promise<string[]> {
    const filas = await prisma.ddMatrizVinculo.findMany({
      where: { expedienteId },
      select: { nombre: true },
      orderBy: { createdAt: "asc" },
    });
    return [...new Set(filas.map((fila) => fila.nombre.trim()).filter(Boolean))];
  }

  async listarNombresReputacion(expedienteId: string): Promise<string[]> {
    const filas = await prisma.debidaDiligenciaReputacion.findMany({
      where: { expedienteId },
      select: { nombreARevisar: true },
    });
    return [...new Set(filas.map((fila) => fila.nombreARevisar.trim()).filter(Boolean))];
  }

  async siguienteCodigo(anio: string): Promise<string> {
    const prefijo = `${DD_CODIGO_PREFIJO}-${anio}-`;
    /*
     * Los codigos importados usan `I` (DD-2026-I1009) y rompen el orden
     * lexicografico: `I...` queda despues de los numericos y Number() da NaN.
     * Solo los correlativos regulares (sufijo numerico) cuentan para el maximo.
     */
    const filas = await prisma.debidaDiligencia.findMany({
      where: { codigo: { startsWith: prefijo } },
      select: { codigo: true },
    });
    const consecutivo = filas.reduce((maximo, fila) => {
      const sufijo = fila.codigo.slice(prefijo.length);
      if (!/^\d+$/.test(sufijo)) return maximo;
      return Math.max(maximo, Number(sufijo));
    }, 0);
    return `${prefijo}${String(consecutivo + 1).padStart(DD_CODIGO_DIGITOS, "0")}`;
  }

  async crearExpediente(data: {
    empresaId: string;
    eventoId: string;
    codigo: string;
    creadoPor: string;
  }): Promise<DdExpedienteEntity> {
    const row = await prisma.debidaDiligencia.create({
      data: {
        empresaId: data.empresaId,
        eventoId: data.eventoId,
        codigo: data.codigo,
        estado: DD_ESTADOS.BORRADOR,
        creadoPor: data.creadoPor,
      },
      include: expedienteInclude,
    });
    return mapExpediente(row);
  }

  /** Crea/actualiza un expediente proveniente de la migracion manual. */
  async importarExpediente(data: {
    empresaId: string;
    eventoId: string;
    codigo: string;
    estado: string;
    estadoOrigen: string | null;
    eventoProyecto: string | null;
    motivoImportacion: string | null;
    importacionId: string;
    creadoPor: string;
    actualizadoPor: string;
    fechaEnvio: Date | null;
    fechaRevision: Date | null;
    fechaAprobacion: Date | null;
    fechaVencimiento: Date | null;
    fechaRechazo: Date | null;
  }): Promise<{ id: string; creado: boolean }> {
    const existente = await prisma.debidaDiligencia.findFirst({
      where: { empresaId: data.empresaId, eventoId: data.eventoId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    /* La carga masiva nunca modifica un expediente ya iniciado por el cliente. */
    if (existente) return { id: existente.id, creado: false };

    const row = await prisma.debidaDiligencia.create({
      data: {
        empresaId: data.empresaId,
        eventoId: data.eventoId,
        codigo: data.codigo,
        estado: data.estado,
        origen: "importado",
        estadoOrigen: data.estadoOrigen,
        eventoProyecto: data.eventoProyecto,
        motivoImportacion: data.motivoImportacion,
        importacionId: data.importacionId,
        creadoPor: data.creadoPor,
        actualizadoPor: data.actualizadoPor,
        fechaEnvio: data.fechaEnvio,
        fechaRevision: data.fechaRevision,
        fechaAprobacion: data.fechaAprobacion,
        fechaVencimiento: data.fechaVencimiento,
        fechaRechazo: data.fechaRechazo,
        revisadoPor: DD_IMPORTACION_REVISOR,
      },
      select: { id: true },
    });
    return { id: row.id, creado: true };
  }

  async crearImportacion(data: {
    archivo: string;
    hash: string;
    eventoId: string;
    usuario: string;
    total: number;
    omitidos: number;
    errores: unknown;
  }): Promise<string> {
    const row = await prisma.ddImportacion.create({
      data: {
        archivo: data.archivo,
        hash: data.hash,
        eventoId: data.eventoId,
        usuario: data.usuario,
        total: data.total,
        omitidos: data.omitidos,
        errores: data.errores as never,
      },
      select: { id: true },
    });
    return row.id;
  }

  async cerrarImportacion(id: string, importados: number, actualizados: number, omitidos: number): Promise<void> {
    await prisma.ddImportacion.update({
      where: { id },
      data: { importados, actualizados, omitidos },
    });
  }

  async guardarFormulario(id: string, data: DdGuardarData, actualizadoPor: string): Promise<DdExpedienteEntity> {
    const row = await prisma.$transaction(async (tx) => {
      await tx.debidaDiligencia.update({
        where: { id },
        data: {
          tipoRelacionComercial: data.tipoRelacionComercial,
          tipoRelacionComercialOtro: data.tipoRelacionComercialOtro,
          actividadEconomica: data.actividadEconomica,
          actividadEconomicaOtro: data.actividadEconomicaOtro,
          paisConstitucion: data.paisConstitucion,
          sitioWeb: data.sitioWeb,
          emailRepresentante: data.emailRepresentante,
          aceptaDatos: data.aceptaDatos,
          aceptaVerificacion: data.aceptaVerificacion,
          declaraVerdad: data.declaraVerdad,
          representanteNombre: data.representanteNombre,
          representanteTipoDocumento: data.representanteTipoDocumento,
          representanteDocumento: data.representanteDocumento,
          representanteNacionalidad: data.representanteNacionalidad,
          actualizadoPor,
        },
      });

      const beneficiariosActuales = await tx.debidaDiligenciaBeneficiario.findMany({
        where: { expedienteId: id },
        select: { id: true, documento: true },
      });
      const beneficiariosPorDocumento = new Map(
        beneficiariosActuales.map((beneficiario) => [
          beneficiario.documento.trim().toUpperCase(),
          beneficiario.id,
        ]),
      );
      const beneficiariosConservados = new Set<string>();
      for (const [indice, b] of data.beneficiarios.entries()) {
        const datos = {
          orden: b.orden ?? indice,
          nombre: b.nombre,
          documento: b.documento,
          tipoDocumento: b.tipoDocumento ?? null,
          nacionalidad: b.nacionalidad,
          porcentaje: b.porcentaje,
          tipoVinculoPersona: b.tipoVinculoPersona ?? null,
        };
        const existenteId = beneficiariosPorDocumento.get(b.documento.trim().toUpperCase());
        if (existenteId) {
          await tx.debidaDiligenciaBeneficiario.update({
            where: { id: existenteId },
            data: datos,
          });
          beneficiariosConservados.add(existenteId);
        } else {
          const creado = await tx.debidaDiligenciaBeneficiario.create({
            data: { expedienteId: id, ...datos },
            select: { id: true },
          });
          /* Los recien creados tambien se conservan: sin esto el deleteMany de abajo los borraba. */
          beneficiariosConservados.add(creado.id);
          beneficiariosPorDocumento.set(b.documento.trim().toUpperCase(), creado.id);
        }
      }
      await tx.debidaDiligenciaBeneficiario.deleteMany({
        where: {
          expedienteId: id,
          ...(beneficiariosConservados.size > 0
            ? { id: { notIn: [...beneficiariosConservados] } }
            : {}),
        },
      });

      for (const documento of data.documentos) {
        const where = { expedienteId_tipo: { expedienteId: id, tipo: documento.tipo } };
        const existente = await tx.debidaDiligenciaDocumento.findUnique({
          where,
          select: { id: true, nombre: true, url: true, estado: true },
        });

        /* Si el cliente no cambio el archivo, se conserva su estado y su observacion. */
        if (existente?.url === documento.url) {
          await tx.debidaDiligenciaDocumento.update({
            where,
            data: { nombre: documento.nombre },
          });
          continue;
        }

        let documentoId: string;
        if (existente) {
          await tx.debidaDiligenciaDocumento.update({
            where,
            data: {
              nombre: documento.nombre,
              url: documento.url,
              estado: documento.estado,
              observacion: null,
            },
          });
          documentoId = existente.id;
        } else {
          const creado = await tx.debidaDiligenciaDocumento.create({
            data: {
              expedienteId: id,
              tipo: documento.tipo,
              nombre: documento.nombre,
              url: documento.url,
              estado: documento.estado,
            },
          });
          documentoId = creado.id;
        }

        const historial = await tx.debidaDiligenciaDocumentoVersion.findMany({
          where: { documentoId },
          select: { version: true, url: true },
          orderBy: { version: "desc" },
        });
        let siguienteVersion = (historial[0]?.version ?? 0) + 1;

        if (existente && !historial.some((v) => v.url === existente.url)) {
          await tx.debidaDiligenciaDocumentoVersion.create({
            data: {
              documentoId,
              version: siguienteVersion,
              nombre: existente.nombre,
              url: existente.url,
              creadoPor: actualizadoPor,
            },
          });
          siguienteVersion += 1;
        }

        await tx.debidaDiligenciaDocumentoVersion.create({
          data: {
            documentoId,
            version: siguienteVersion,
            nombre: documento.nombre,
            url: documento.url,
            creadoPor: actualizadoPor,
          },
        });
      }

      return tx.debidaDiligencia.findUniqueOrThrow({ where: { id }, include: expedienteInclude });
    });
    return mapExpediente(row);
  }

  async marcarDeclaracionVigencia(
    expedienteId: string,
    estado: DdDocumentoEstado,
    observacion: string | null,
  ): Promise<void> {
    await prisma.debidaDiligenciaDocumento.updateMany({
      where: { expedienteId, tipo: DD_DOCUMENTOS.DECLARACION_VIGENCIA },
      data: { estado, observacion },
    });
  }

  async resolverObservacionesDocumento(
    expedienteId: string,
    documentoTipo: DdDocumentoTipo,
  ): Promise<void> {
    await prisma.debidaDiligenciaObservacion.updateMany({
      where: {
        expedienteId,
        documentoTipo,
        estado: DD_OBSERVACION_ESTADOS.ABIERTA,
      },
      data: { estado: DD_OBSERVACION_ESTADOS.RESUELTA, fechaResolucion: dateUtils.now() },
    });
  }

  async resolverDocumentos(
    expedienteId: string,
    observados: DdDocumentoTipo[],
    observacion: string | null,
  ): Promise<void> {
    const todos = DD_DOCUMENTOS_REQUERIDOS.map((d) => d.tipo);
    await prisma.debidaDiligenciaDocumento.updateMany({
      where: { expedienteId, tipo: { in: observados } },
      data: { estado: DD_DOCUMENTO_ESTADOS.OBSERVADO, observacion },
    });
    const aprobados = todos.filter((tipo) => !observados.includes(tipo));
    if (aprobados.length > 0) {
      await prisma.debidaDiligenciaDocumento.updateMany({
        where: { expedienteId, tipo: { in: aprobados } },
        data: { estado: DD_DOCUMENTO_ESTADOS.APROBADO, observacion: null },
      });
      /* Al aprobar un documento, sus observaciones anteriores quedan resueltas. */
      await prisma.debidaDiligenciaObservacion.updateMany({
        where: {
          expedienteId,
          documentoTipo: { in: aprobados },
          estado: DD_OBSERVACION_ESTADOS.ABIERTA,
        },
        data: { estado: DD_OBSERVACION_ESTADOS.RESUELTA, fechaResolucion: dateUtils.now() },
      });
    }
  }

  async listarObservaciones(expedienteId: string): Promise<DdObservacionEntity[]> {
    const rows = await prisma.debidaDiligenciaObservacion.findMany({
      where: { expedienteId },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((o) => ({
      id: o.id,
      area: o.area as DdObservacionEntity["area"],
      documentoTipo: o.documentoTipo as DdObservacionEntity["documentoTipo"],
      vinculoTipo: o.vinculoTipo as DdObservacionEntity["vinculoTipo"],
      beneficiarioId: o.beneficiarioId ?? null,
      vinculoNombre: o.vinculoNombre ?? null,
      texto: o.texto,
      estado: o.estado,
      creadoPor: o.creadoPor,
      fechaResolucion: o.fechaResolucion ?? null,
      createdAt: o.createdAt,
    }));
  }

  async crearObservaciones(
    expedienteId: string,
    observaciones: DdObservacionCreacion[],
    creadoPor: string,
  ): Promise<void> {
    if (observaciones.length === 0) return;
    await prisma.debidaDiligenciaObservacion.createMany({
      data: observaciones.map((o) => ({
        expedienteId,
        area: o.area,
        documentoTipo: o.documentoTipo,
        vinculoTipo: o.vinculoTipo ?? null,
        beneficiarioId: o.beneficiarioId ?? null,
        vinculoNombre: o.vinculoNombre ?? null,
        texto: o.texto,
        estado: DD_OBSERVACION_ESTADOS.ABIERTA,
        creadoPor,
      })),
    });
  }

  async guardarObservacionDocumento(
    expedienteId: string,
    documentoTipo: DdDocumentoTipo,
    texto: string,
    creadoPor: string,
  ): Promise<void> {
    const existentes = await prisma.debidaDiligenciaObservacion.findMany({
      where: {
        expedienteId,
        documentoTipo,
        estado: DD_OBSERVACION_ESTADOS.ABIERTA,
      },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    const [existente] = existentes;
    if (existente) {
      await prisma.debidaDiligenciaObservacion.update({
        where: { id: existente.id },
        data: { texto, creadoPor },
      });
      const duplicadas = existentes.slice(1).map((observacion) => observacion.id);
      if (duplicadas.length > 0) {
        await prisma.debidaDiligenciaObservacion.updateMany({
          where: { id: { in: duplicadas } },
          data: { estado: DD_OBSERVACION_ESTADOS.RESUELTA, fechaResolucion: dateUtils.now() },
        });
      }
      return;
    }
    await prisma.debidaDiligenciaObservacion.create({
      data: {
        expedienteId,
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        documentoTipo,
        texto,
        estado: DD_OBSERVACION_ESTADOS.ABIERTA,
        creadoPor,
      },
    });
  }

  async resolverObservaciones(expedienteId: string): Promise<void> {
    await prisma.debidaDiligenciaObservacion.updateMany({
      where: { expedienteId, estado: DD_OBSERVACION_ESTADOS.ABIERTA },
      data: { estado: DD_OBSERVACION_ESTADOS.RESUELTA, fechaResolucion: dateUtils.now() },
    });
  }

  async registrarHistorial(
    expedienteId: string,
    data: DdHistorialCreacion,
  ): Promise<void> {
    await prisma.debidaDiligenciaHistorial.create({
      data: {
        expedienteId,
        tipo: data.tipo,
        area: data.area ?? null,
        estado: data.estado ?? null,
        titulo: data.titulo,
        detalle: data.detalle ?? null,
        actor: data.actor,
        metadata: (data.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async listarHistorial(expedienteId: string): Promise<DdHistorialEventoEntity[]> {
    const rows = await prisma.debidaDiligenciaHistorial.findMany({
      where: { expedienteId },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      tipo: row.tipo as DdHistorialEventoEntity["tipo"],
      area: row.area as DdHistorialEventoEntity["area"],
      estado: row.estado,
      titulo: row.titulo,
      detalle: row.detalle,
      actor: row.actor,
      metadata: (row.metadata as Record<string, unknown> | null) ?? null,
      createdAt: row.createdAt,
    }));
  }

  async listarConclusionesMatrizCierre(params: {
    limite?: Date;
    expedienteIds?: string[];
    max: number;
  }): Promise<DdConclusionMatrizCierre[]> {
    const observada = DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA;
    const rows = await prisma.ddMatrizVinculo.findMany({
      where: {
        tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA,
        ...(params.expedienteIds ? { expedienteId: { in: params.expedienteIds } } : {}),
        /* Solo la DOCUMENTACION OBSERVADA que SIG registro en la matriz: la deducida del estado
         * (observada desde la bandeja DD, sin conclusion guardada) no tiene plazo de cierre. */
        resultadoFinal: observada,
        expediente: {
          /* Esperando al cliente. En Legal (incluye Observado pendiente de Gerencia) no corre plazo. */
          estado: DD_ESTADOS.OBSERVADA,
          /* Observado dentro del sistema por SIG: los importados del Excel no tienen observaciones. */
          observaciones: { some: {} },
          /* Solo corre plazo si el cliente puede ingresar a subsanar (cuenta activa de la empresa). */
          empresa: { usuarios: { some: { flgActivo: true } } },
          /* "Requiere DD reforzada" de Legal no tiene plazo: el cliente responde sin cierre automatico.
           * Con OR null: decision_legal <> 'observar' en SQL descarta los NULL. */
          OR: [{ decisionLegal: null }, { decisionLegal: { not: DD_ACCIONES_LEGAL.OBSERVAR } }],
        },
        ...(params.limite
          ? {
              /* Inicio del plazo: cuando se registro la conclusion o, sin fecha, cuando se observo. */
              AND: [{
                OR: [
                  { finalFecha: { lte: params.limite } },
                  { finalFecha: null, expediente: { fechaRevision: { lte: params.limite } } },
                ],
              }],
            }
          : {}),
      },
      orderBy: { createdAt: "asc" },
      take: params.max,
      select: {
        expedienteId: true,
        resultadoFinal: true,
        finalFecha: true,
        expediente: {
          select: {
            estado: true,
            decisionLegal: true,
            fechaRevision: true,
            _count: { select: { observaciones: true } },
            empresa: { select: usuariosActivosCount },
          },
        },
      },
    });
    return rows.map((row) => ({
      expedienteId: row.expedienteId,
      resultadoFinal: row.resultadoFinal,
      finalFecha: row.finalFecha,
      estadoExpediente: row.expediente.estado,
      decisionLegal: row.expediente.decisionLegal,
      fechaRevision: row.expediente.fechaRevision,
      observacionesRegistradas: row.expediente._count.observaciones,
      empresaConCuenta: row.expediente.empresa._count.usuarios > 0,
    }));
  }

  async findResultadoFinalMatriz(expedienteId: string): Promise<string | null> {
    const row = await prisma.ddMatrizVinculo.findFirst({
      where: { expedienteId, tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA },
      select: { resultadoFinal: true },
    });
    return row?.resultadoFinal ?? null;
  }

  async registrarResultadoFinalMatriz(
    expedienteId: string,
    data: { resultadoFinal: string; comentario: string | null; actor: string; fecha: Date },
  ): Promise<void> {
    await prisma.ddMatrizVinculo.updateMany({
      where: { expedienteId, tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA },
      data: {
        resultadoFinal: data.resultadoFinal,
        finalFecha: data.fecha,
        finalPor: data.actor,
        finalComentario: data.comentario,
      },
    });
  }

  async registrarResultadoFinalVinculosAbiertos(
    expedienteId: string,
    data: { resultadoFinal: string; comentario: string | null; actor: string; fecha: Date },
  ): Promise<number> {
    const { count } = await prisma.ddMatrizVinculo.updateMany({
      where: {
        expedienteId,
        OR: [
          { resultadoFinal: null },
          { resultadoFinal: { in: [...DD_MATRIZ_RESULTADOS_FINALES_ABIERTOS] } },
        ],
      },
      data: {
        resultadoFinal: data.resultadoFinal,
        finalFecha: data.fecha,
        finalPor: data.actor,
        finalComentario: data.comentario,
      },
    });
    return count;
  }

  async actualizarEstado(id: string, data: DdEstadoExpedienteData): Promise<DdExpedienteEntity> {
    const anterior = await prisma.debidaDiligencia.findUnique({
      where: { id },
      select: { estado: true },
    });
    const reenvio =
      data.estado === DD_ESTADOS.EN_REVISION &&
      (anterior?.estado === DD_ESTADOS.OBSERVADA || anterior?.estado === DD_ESTADOS.EN_LEGAL);
    const row = await prisma.debidaDiligencia.update({
      where: { id },
      data: {
        estado: data.estado,
        fechaEnvio: data.fechaEnvio ?? undefined,
        fechaRevision: data.fechaRevision ?? undefined,
        fechaAprobacion: data.fechaAprobacion === undefined ? undefined : data.fechaAprobacion,
        fechaVencimiento: data.fechaVencimiento === undefined ? undefined : data.fechaVencimiento,
        fechaRechazo: data.fechaRechazo === undefined ? undefined : data.fechaRechazo,
        revisadoPor: data.revisadoPor ?? undefined,
        motivoRechazo: data.motivoRechazo ?? undefined,
        fechaDerivacionLegal: data.fechaDerivacionLegal ?? undefined,
        derivadoLegalPor: data.derivadoLegalPor ?? undefined,
        informeLogisticaUrl: data.informeLogisticaUrl ?? undefined,
        fechaLegal: data.fechaLegal ?? undefined,
        legalRevisor: data.legalRevisor ?? undefined,
        decisionLegal: data.decisionLegal ?? undefined,
        /* El comentario de Legal (lo ve el cliente) es de la ultima decision: null lo limpia. */
        motivoLegal: data.motivoLegal === undefined ? undefined : data.motivoLegal,
        informeLegalNombre: data.informeLegalNombre ?? undefined,
        informeLegalUrl: data.informeLegalUrl ?? undefined,
        /* El comentario interno conserva el ultimo registrado si la nueva decision no trae uno. */
        comentarioInternoLegal: data.comentarioInternoLegal ?? undefined,
        respuestaLegalCliente: data.respuestaLegalCliente ?? undefined,
        fechaRespuestaLegal: data.fechaRespuestaLegal ?? undefined,
        actualizadoPor: data.actualizadoPor ?? undefined,
      },
      include: expedienteInclude,
    });
    if (reenvio) {
      await prisma.ddMatrizVinculo.updateMany({
        where: { expedienteId: id, tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA },
        data: {
          resultadoFinal: null,
          finalFecha: null,
          finalPor: null,
          finalComentario: null,
        },
      });
    }
    return mapExpediente(row);
  }

  async actualizarLegalMatriz(
    expedienteId: string,
    data: {
      resultado: string;
      conclusion: string;
      observaciones: string | null;
      responsable: string;
      fecha: Date;
      cierreFinal?: {
        resultadoFinal: string;
        comentario: string | null;
      };
    },
  ): Promise<void> {
    await prisma.ddMatrizVinculo.updateMany({
      where: { expedienteId, tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA },
      data: {
        cmpResultado: data.resultado,
        cmpConclusion: data.conclusion,
        cmpObservaciones: data.observaciones,
        cmpResponsable: data.responsable,
        cmpFecha: data.fecha,
        ...(data.cierreFinal
          ? {
              resultadoFinal: data.cierreFinal.resultadoFinal,
              finalFecha: data.fecha,
              finalPor: data.responsable,
              finalComentario: data.cierreFinal.comentario,
            }
          : {}),
      },
    });
  }

  async marcarVinculosCompletos(
    expedienteId: string,
    completos: boolean,
    usuario: string,
  ): Promise<void> {
    await prisma.debidaDiligencia.update({
      where: { id: expedienteId },
      data: {
        vinculosCompletos: completos,
        vinculosCompletosPor: completos ? usuario : null,
        vinculosCompletosEn: completos ? new Date() : null,
        actualizadoPor: usuario,
      },
    });
  }

  async listarBandeja(params: DdBandejaParams): Promise<DdBandejaResult> {
    const ahora = dateUtils.now();
    const limiteVencimiento = dateUtils.addDays(dateUtils.startOfDay(ahora), DD_DIAS_POR_VENCER);
    const limiteAprobacion = dateUtils.addMonths(ahora, -DD_VIGENCIA_MESES);
    const limiteAprobacionPorVencer = dateUtils.addMonths(
      limiteVencimiento,
      -DD_VIGENCIA_MESES,
    );
    const eventoWhere: Prisma.DebidaDiligenciaWhereInput = params.eventoId
      ? { eventoId: params.eventoId }
      : {};
    const where: Prisma.DebidaDiligenciaWhereInput = { ...eventoWhere };
    const condicionesAnd: Prisma.DebidaDiligenciaWhereInput[] = [];

    if (params.estado === DD_FILTRO_POR_VENCER) {
      where.estado = DD_ESTADOS.APROBADA;
      where.OR = [
        { fechaVencimiento: { gt: ahora, lte: limiteVencimiento } },
        {
          fechaVencimiento: null,
          fechaAprobacion: { gt: limiteAprobacion, lte: limiteAprobacionPorVencer },
        },
      ];
    } else if (params.estado === DD_FILTRO_VENCIDA) {
      where.estado = DD_ESTADOS.APROBADA;
      where.OR = [
        { fechaVencimiento: { lt: ahora } },
        {
          fechaVencimiento: null,
          OR: [{ fechaAprobacion: null }, { fechaAprobacion: { lte: limiteAprobacion } }],
        },
      ];
    } else if (params.estado === DD_FILTRO_REQUIERE_DECLARACION_VIGENCIA) {
      where.estado = DD_ESTADOS.APROBADA;
      where.origen = DD_ORIGENES.IMPORTADO;
      where.OR = [
        { fechaVencimiento: { gt: ahora } },
        { fechaVencimiento: null, fechaAprobacion: { gt: limiteAprobacion } },
      ];
      where.documentos = {
        none: {
          tipo: DD_DOCUMENTOS.DECLARACION_VIGENCIA,
          estado: DD_DOCUMENTO_ESTADOS.APROBADO,
        },
      };
      if (params.eventoActivoId) {
        condicionesAnd.push({ eventoId: { not: params.eventoActivoId } });
      }
    } else if (params.estado === DD_FILTRO_LEGAL_SEGUIMIENTO) {
      condicionesAnd.push({
        OR: [
          { estado: DD_ESTADOS.EN_LEGAL },
          { estado: DD_ESTADOS.OBSERVADA, decisionLegal: DD_ACCIONES_LEGAL.OBSERVAR },
        ],
      });
    } else if (params.estado === DD_ESTADOS.PENDIENTE) {
      where.estado = { in: [...DD_ESTADOS_PENDIENTES] };
    } else if (params.estado && params.estado !== DD_FILTRO_TODAS) {
      where.estado = params.estado;
    }

    if (params.origen && params.origen !== DD_FILTRO_TODAS) {
      where.origen = params.origen;
    }
    if (params.multiples === DD_MULTIPLES_FILTRO.CON) {
      const empresas = await prisma.$queryRaw<Array<{ empresa_id: string }>>`
        SELECT empresa_id
        FROM debida_diligencia
        GROUP BY empresa_id
        HAVING COUNT(*) > 1
      `;
      where.empresaId = { in: empresas.map((empresa) => empresa.empresa_id) };
    }
    if (params.vinculo && params.vinculo !== DD_FILTRO_TODAS) {
      where.tipoRelacionComercial = { has: params.vinculo };
    }
    if (params.documentos === DD_DOCUMENTOS_FILTRO.CON) {
      where.documentos = { some: {} };
    } else if (params.documentos === DD_DOCUMENTOS_FILTRO.SIN) {
      where.documentos = { none: {} };
    }

    if (params.reputacion && params.reputacion !== DD_FILTRO_TODAS) {
      if (params.reputacion === DD_REPUTACION_FILTRO_PENDIENTE) {
        condicionesAnd.push({
          OR: [
            { reputacion: { some: { estado: { in: [DD_REPUTACION_ESTADOS.POR_REVISAR, DD_REPUTACION_ESTADOS.EN_ANALISIS] } } } },
            { reputacion: { none: {} } },
          ],
        });
      } else {
        where.reputacion = { some: { estado: params.reputacion } };
      }
    }

    if (params.asignacion && params.asignacion !== DD_FILTRO_TODAS) {
      if (params.asignacion === DD_ASIGNACION_FILTRO.IMPORTACION) {
        where.revisadoPor = DD_IMPORTACION_REVISOR;
      } else if (params.asignacion === DD_ASIGNACION_FILTRO.SIN_ASIGNAR) {
        where.revisadoPor = null;
      } else if (params.asignacion === DD_ASIGNACION_FILTRO.REVISOR) {
        where.revisadoPor = { not: null, notIn: [DD_IMPORTACION_REVISOR] };
      }
    }

    if (params.search?.trim()) {
      const q = params.search.trim();
      condicionesAnd.push({
        OR: [
          { codigo: { contains: q, mode: "insensitive" } },
          { empresa: { razonSocial: { contains: q, mode: "insensitive" } } },
          { empresa: { ruc: { contains: q } } },
        ],
      });
    }
    if (condicionesAnd.length > 0) where.AND = condicionesAnd;

    /* El filtro y el orden por solicitudes se resuelven sobre el conjunto completo. */
    const clasificarSolicitudes =
      (params.solicitudes === DD_SOLICITUDES_FILTRO.CON ||
        params.solicitudes === DD_SOLICITUDES_FILTRO.SIN) ||
      params.orden === DD_BANDEJA_ORDEN.SOLICITUDES;
    const orderBy = params.orden === DD_BANDEJA_ORDEN.CREADOS
      ? { createdAt: "desc" as const }
      : { updatedAt: "desc" as const };

    const [rows, total, grupos, vencidas, revalidacionPendiente] = await Promise.all([
      prisma.debidaDiligencia.findMany({
        where,
        orderBy,
        ...(clasificarSolicitudes
          ? {}
          : {
              skip: (params.page - 1) * params.perPage,
              take: params.perPage,
            }),
        include: {
          empresa: { select: empresaSelect },
          evento: { select: eventoSelect },
          beneficiarios: { orderBy: { orden: "asc" } },
          documentos: {
            select: {
              tipo: true,
              estado: true,
              nombre: true,
              url: true,
              versiones: {
                orderBy: { version: "desc" },
                take: 1,
                select: { version: true, nombre: true, url: true },
              },
            },
          },
          observaciones: { where: { estado: DD_OBSERVACION_ESTADOS.ABIERTA }, select: { id: true } },
          reputacion: { select: { estado: true } },
        },
      }),
      prisma.debidaDiligencia.count({ where }),
      prisma.debidaDiligencia.groupBy({
        by: ["estado"],
        where: eventoWhere,
        _count: { _all: true },
      }),
      prisma.debidaDiligencia.count({
        where: {
          ...eventoWhere,
          estado: DD_ESTADOS.APROBADA,
          OR: [
            { fechaVencimiento: { lt: ahora } },
            {
              fechaVencimiento: null,
              OR: [{ fechaAprobacion: null }, { fechaAprobacion: { lte: limiteAprobacion } }],
            },
          ],
        },
      }),
      prisma.debidaDiligencia.count({
        where: {
          ...(params.eventoId ? { eventoId: params.eventoId } : {}),
          ...(params.eventoActivoId
            ? { AND: [{ eventoId: { not: params.eventoActivoId } }] }
            : {}),
          estado: DD_ESTADOS.APROBADA,
          origen: DD_ORIGENES.IMPORTADO,
          OR: [
            { fechaVencimiento: { gt: ahora } },
            {
              fechaVencimiento: null,
              fechaAprobacion: { gt: limiteAprobacion },
            },
          ],
          documentos: {
            none: {
              tipo: DD_DOCUMENTOS.DECLARACION_VIGENCIA,
              estado: DD_DOCUMENTO_ESTADOS.APROBADO,
            },
          },
        },
      }),
    ]);

    const porEstado = new Map(grupos.map((g) => [g.estado, g._count._all]));
    const resumen = {
      total: grupos.reduce((acc, g) => acc + g._count._all, 0),
      pendientes: (porEstado.get(DD_ESTADOS.BORRADOR) ?? 0) + (porEstado.get(DD_ESTADOS.PENDIENTE) ?? 0),
      documentacionRecibida: porEstado.get(DD_ESTADOS.DOCUMENTACION_RECIBIDA) ?? 0,
      enRevision: porEstado.get(DD_ESTADOS.EN_REVISION) ?? 0,
      observadas: porEstado.get(DD_ESTADOS.OBSERVADA) ?? 0,
      aprobadas: porEstado.get(DD_ESTADOS.APROBADA) ?? 0,
      revalidacionPendiente,
      vencidas,
      rechazadas: porEstado.get(DD_ESTADOS.RECHAZADA) ?? 0,
    };

    const solicitudesPorDocumento = await this.contarSolicitudesPorDocumento(
      rows.map((row) => row.empresa.ruc),
    );

    const contarSolicitudes = (row: (typeof rows)[number]): number =>
      solicitudesPorDocumento.get(normalizarDocumentoEmpresa(row.empresa.ruc)) ?? 0;

    let filas = [...rows];
    if (params.solicitudes === DD_SOLICITUDES_FILTRO.CON) {
      filas = filas.filter((row) => contarSolicitudes(row) > 0);
    } else if (params.solicitudes === DD_SOLICITUDES_FILTRO.SIN) {
      filas = filas.filter((row) => contarSolicitudes(row) === 0);
    }

    if (params.orden === DD_BANDEJA_ORDEN.SOLICITUDES) {
      filas.sort(
        (a, b) =>
          contarSolicitudes(b) - contarSolicitudes(a) ||
          b.updatedAt.getTime() - a.updatedAt.getTime(),
      );
    }

    const totalVisibles = clasificarSolicitudes ? filas.length : total;
    const filasPagina = clasificarSolicitudes
      ? filas.slice((params.page - 1) * params.perPage, params.page * params.perPage)
      : filas;

    return {
      data: filasPagina.map((row) => {
        const reputacion = row.reputacion;
        const reputacionPendientes = reputacion.filter(
          (r) =>
            r.estado === DD_REPUTACION_ESTADOS.POR_REVISAR ||
            r.estado === DD_REPUTACION_ESTADOS.EN_ANALISIS,
        ).length;
        const reputacionSinHallazgos = reputacion.filter(
          (r) => r.estado === DD_REPUTACION_ESTADOS.SIN_HALLAZGOS,
        ).length;
        const reputacionConHallazgos = reputacion.filter(
          (r) => r.estado === DD_REPUTACION_ESTADOS.CON_HALLAZGOS,
        ).length;
        const reputacionRequiereInformacion = reputacion.filter(
          (r) => r.estado === DD_REPUTACION_ESTADOS.REQUIERE_INFORMACION,
        ).length;
        let reputacionEstado: DdBandejaRow["reputacionEstado"] = null;
        if (reputacion.length > 0) {
          if (reputacion.some((r) => r.estado === DD_REPUTACION_ESTADOS.CON_HALLAZGOS)) {
            reputacionEstado = DD_REPUTACION_ESTADOS.CON_HALLAZGOS;
          } else if (reputacion.some((r) => r.estado === DD_REPUTACION_ESTADOS.REQUIERE_INFORMACION)) {
            reputacionEstado = DD_REPUTACION_ESTADOS.REQUIERE_INFORMACION;
          } else if (reputacion.some((r) => r.estado === DD_REPUTACION_ESTADOS.POR_REVISAR || r.estado === DD_REPUTACION_ESTADOS.EN_ANALISIS)) {
            reputacionEstado = DD_REPUTACION_ESTADOS.POR_REVISAR;
          } else if (reputacion.some((r) => r.estado === DD_REPUTACION_ESTADOS.SIN_HALLAZGOS)) {
            reputacionEstado = DD_REPUTACION_ESTADOS.SIN_HALLAZGOS;
          } else {
            reputacionEstado = DD_REPUTACION_ESTADOS.CERRADA;
          }
        }
        return {
        id: row.id,
        codigo: row.codigo,
        estado: row.estado as DdEstado,
        requiereRevalidacion: ddUtils.requiereRevalidacionDeclaracion(
          row,
          params.eventoActivoId,
        ),
        declaracionVigenciaEstado: ddUtils.estadoDeclaracionVigencia(row.documentos),
        origen: row.origen,
        estadoOrigen: row.estadoOrigen ?? null,
        eventoProyecto: row.eventoProyecto ?? null,
        eventoNombre: `${row.evento.eventoPadre.nombre} ${row.evento.anio}`,
        motivoImportacion: row.motivoImportacion ?? null,
        tipoRelacionComercial: row.tipoRelacionComercial as DdMatrizRow["tipoRelacionComercial"],
        empresa: mapEmpresa(row.empresa),
        beneficiarios: row.beneficiarios.map((beneficiario) => ({
          id: beneficiario.id,
          orden: beneficiario.orden,
          nombre: beneficiario.nombre,
          documento: beneficiario.documento,
          tipoDocumento: beneficiario.tipoDocumento ?? null,
          nacionalidad: beneficiario.nacionalidad,
          porcentaje: Number(beneficiario.porcentaje),
          tipoVinculoPersona: beneficiario.tipoVinculoPersona ?? null,
        })),
        fechaInicio: row.origen === DD_ORIGENES.IMPORTADO ? row.fechaEnvio : row.createdAt,
        fechaCreacion: row.createdAt,
        solicitudesAlquiler: solicitudesPorDocumento.get(normalizarDocumentoEmpresa(row.empresa.ruc)) ?? 0,
        documentoCargados: row.documentos.filter(
          (d) =>
            DD_DOCUMENTOS_REQUERIDOS.some((requisito) => requisito.tipo === d.tipo) &&
            d.estado !== DD_DOCUMENTO_ESTADOS.PENDIENTE,
        ).length,
        documentoTotal: DD_DOCUMENTOS_REQUERIDOS.length,
        documentos: row.documentos.map((documento) => {
          const principal = documento.versiones[0];
          return {
            tipo: documento.tipo as DdDocumentoTipo,
            nombre: principal?.nombre ?? documento.nombre,
            url: principal?.url ?? documento.url,
            estado: documento.estado as DdDocumentoEstado,
            version: principal?.version ?? null,
          };
        }),
        fechaEnvio: row.fechaEnvio ?? null,
        fechaAprobacion: row.fechaAprobacion ?? null,
        fechaVencimiento: row.fechaVencimiento ?? null,
        revisadoPor: row.revisadoPor ?? null,
        motivoRechazo: row.motivoRechazo ?? null,
        observacionesAbiertas: row.observaciones.length,
        reputacionCasos: reputacion.length,
        reputacionEstado,
        reputacionPendientes,
        reputacionSinHallazgos,
        reputacionConHallazgos,
        reputacionRequiereInformacion,
        decisionLegal: (row.decisionLegal as DdAccionLegal | null) ?? null,
        motivoLegal: row.motivoLegal ?? null,
        fechaLegal: row.fechaLegal ?? null,
        fechaDerivacionLegal: row.fechaDerivacionLegal ?? null,
        };
      }),
      total: totalVisibles,
      page: params.page,
      perPage: params.perPage,
      totalPages: Math.ceil(totalVisibles / params.perPage),
      resumen,
    };
  }

  private async contarSolicitudesPorDocumento(documentos: string[]): Promise<Map<string, number>> {
    const buscados = new Set(documentos.map(normalizarDocumentoEmpresa).filter(Boolean));
    if (buscados.size === 0) return new Map();

    const solicitudes = await prisma.solicitud.findMany({
      where: { flgActivo: true },
      select: { datosFacturacion: true },
    });
    const conteo = new Map<string, number>();
    for (const solicitud of solicitudes) {
      const datos = solicitud.datosFacturacion as { numeroDocumento?: unknown } | null;
      const documento = typeof datos?.numeroDocumento === "string"
        ? normalizarDocumentoEmpresa(datos.numeroDocumento)
        : "";
      if (datos && buscados.has(documento)) {
        conteo.set(documento, (conteo.get(documento) ?? 0) + 1);
      }
    }
    return conteo;
  }

  async resumenPanel(eventoId: string): Promise<{
    kpis: DdPanelKpis;
    porVinculo: DdPanelVinculo[];
    vigencia: { vigentes: number; porVencer: number; vencidas: number; total: number };
  }> {
    const ahora = dateUtils.now();
    const limite = dateUtils.addDays(dateUtils.startOfDay(ahora), DD_DIAS_POR_VENCER);

    const [expedientes, empresas] = await Promise.all([
      prisma.debidaDiligencia.findMany({
        where: { eventoId },
        select: {
          estado: true,
          tipoRelacionComercial: true,
          fechaVencimiento: true,
          fechaAprobacion: true,
        },
      }),
      prisma.empresa.count({ where: { estado: ESTADOS_EMPRESA.ACTIVA } }),
    ]);

    let aprobadasVigentes = 0;
    let porVencer = 0;
    let enRevision = 0;
    let observadas = 0;
    let rechazadas = 0;
    let pendientes = 0;
    let vigentes = 0;
    let vencidas = 0;

    for (const expediente of expedientes) {
      /* El KPI del panel agrupa lo que espera a SIG: documentacion recibida y en revision. */
      if (
        expediente.estado === DD_ESTADOS.EN_REVISION ||
        expediente.estado === DD_ESTADOS.DOCUMENTACION_RECIBIDA
      ) {
        enRevision += 1;
      }
      else if (expediente.estado === DD_ESTADOS.OBSERVADA) observadas += 1;
      else if (expediente.estado === DD_ESTADOS.RECHAZADA) rechazadas += 1;
      else if (expediente.estado === DD_ESTADOS.BORRADOR || expediente.estado === DD_ESTADOS.PENDIENTE) {
        pendientes += 1;
      }

      if (expediente.estado === DD_ESTADOS.APROBADA) {
        const vence = ddUtils.fechaVencimientoEfectiva(
          expediente.estado,
          expediente.fechaVencimiento,
          expediente.fechaAprobacion,
        );
        if (vence && vence > limite) {
          aprobadasVigentes += 1;
          vigentes += 1;
        } else if (vence && vence > ahora) {
          porVencer += 1;
        } else {
          vencidas += 1;
        }
      }
    }

    const porVinculo: DdPanelVinculo[] = Object.values(DD_VINCULOS).map((vinculo) => {
      const delVinculo = expedientes.filter((e) => e.tipoRelacionComercial.includes(vinculo));
      return {
        vinculo,
        label: DD_VINCULO_LABELS[vinculo] ?? vinculo,
        total: delVinculo.length,
        aprobadas: delVinculo.filter((e) => e.estado === DD_ESTADOS.APROBADA).length,
        observadas: delVinculo.filter((e) => e.estado === DD_ESTADOS.OBSERVADA).length,
        pendientes: delVinculo.filter(
          (e) => e.estado !== DD_ESTADOS.APROBADA && e.estado !== DD_ESTADOS.OBSERVADA,
        ).length,
      };
    });

    const sinVinculo = expedientes.filter((e) => e.tipoRelacionComercial.length === 0).length;
    if (sinVinculo > 0) {
      porVinculo.push({
        vinculo: "sin_vinculo",
        label: "Sin clasificar",
        total: sinVinculo,
        aprobadas: expedientes.filter(
          (e) => e.tipoRelacionComercial.length === 0 && e.estado === DD_ESTADOS.APROBADA,
        ).length,
        observadas: expedientes.filter(
          (e) => e.tipoRelacionComercial.length === 0 && e.estado === DD_ESTADOS.OBSERVADA,
        ).length,
        pendientes: expedientes.filter(
          (e) =>
            e.tipoRelacionComercial.length === 0 &&
            e.estado !== DD_ESTADOS.APROBADA &&
            e.estado !== DD_ESTADOS.OBSERVADA,
        ).length,
      });
    }

    return {
      kpis: {
        total: expedientes.length,
        aprobadasVigentes,
        porVencer,
        enRevision,
        observadas,
        rechazadas,
        pendientes,
        empresasRegistradas: empresas,
      },
      porVinculo,
      vigencia: {
        vigentes,
        porVencer,
        vencidas,
        total: vigentes + porVencer + vencidas,
      },
    };
  }

  async listarMatriz(params: DdMatrizParams): Promise<DdMatrizResult> {
    const ahora = dateUtils.now();
    const limite = dateUtils.addDays(dateUtils.startOfDay(ahora), DD_DIAS_POR_VENCER);
    const where: Prisma.EmpresaWhereInput = { estado: ESTADOS_EMPRESA.ACTIVA };

    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { razonSocial: { contains: q, mode: "insensitive" } },
        { ruc: { contains: q } },
        { debidasDiligencias: { some: { eventoId: params.eventoId, codigo: { contains: q, mode: "insensitive" } } } },
      ];
    }

    const ddWhere: Prisma.DebidaDiligenciaWhereInput = { eventoId: params.eventoId };
    if (params.vinculo && params.vinculo !== DD_FILTRO_TODAS) {
      ddWhere.tipoRelacionComercial = { has: params.vinculo };
    }
    if (params.multiples === DD_MULTIPLES_FILTRO.CON) {
      const empresas = await prisma.$queryRaw<Array<{ empresa_id: string }>>`
        SELECT empresa_id
        FROM debida_diligencia
        GROUP BY empresa_id
        HAVING COUNT(*) > 1
      `;
      where.id = { in: empresas.map((empresa) => empresa.empresa_id) };
    }

    if (params.estado === DD_FILTRO_SIN_INICIAR) {
      where.debidasDiligencias = { none: { eventoId: params.eventoId } };
    } else if (params.estado === DD_FILTRO_POR_VENCER) {
      ddWhere.estado = DD_ESTADOS.APROBADA;
      ddWhere.fechaVencimiento = { gte: ahora, lte: limite };
      where.debidasDiligencias = { some: ddWhere };
    } else if (params.estado === DD_ESTADOS.PENDIENTE) {
      ddWhere.estado = { in: [...DD_ESTADOS_PENDIENTES] };
      where.debidasDiligencias = { some: ddWhere };
    } else if (params.estado && params.estado !== DD_FILTRO_TODAS) {
      ddWhere.estado = params.estado;
      where.debidasDiligencias = { some: ddWhere };
    } else if (params.vinculo && params.vinculo !== DD_FILTRO_TODAS) {
      where.debidasDiligencias = { some: ddWhere };
    }

    const [empresas, total] = await Promise.all([
      prisma.empresa.findMany({
        where,
        orderBy: { razonSocial: "asc" },
        skip: (params.page - 1) * params.perPage,
        take: params.perPage,
        select: empresaSelect,
      }),
      prisma.empresa.count({ where }),
    ]);

    const expedientes =
      params.estado === DD_FILTRO_SIN_INICIAR
        ? []
        : await prisma.debidaDiligencia.findMany({
            where: {
              ...ddWhere,
              empresaId: { in: empresas.map((e) => e.id) },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: {
              id: true,
              empresaId: true,
              codigo: true,
              estado: true,
              tipoRelacionComercial: true,
              fechaAprobacion: true,
              fechaVencimiento: true,
              revisadoPor: true,
            },
          });

    /* La matriz muestra la DD mas reciente; el resto queda en el historial. */
    const porEmpresa = new Map<string, (typeof expedientes)[number]>();
    for (const expediente of expedientes) {
      if (!porEmpresa.has(expediente.empresaId)) {
        porEmpresa.set(expediente.empresaId, expediente);
      }
    }

    return {
      data: empresas.map((empresa) => {
        const expediente = porEmpresa.get(empresa.id);
        return {
          id: expediente?.id ?? `empresa-${empresa.id}`,
          empresa: mapEmpresa(empresa),
          codigo: expediente?.codigo ?? null,
          estado: (expediente?.estado as DdEstado | undefined) ?? null,
          tipoRelacionComercial:
            (expediente?.tipoRelacionComercial as DdMatrizRow["tipoRelacionComercial"] | undefined) ?? [],
          fechaAprobacion: expediente?.fechaAprobacion ?? null,
          fechaVencimiento: expediente?.fechaVencimiento ?? null,
          revisadoPor: expediente?.revisadoPor ?? null,
        };
      }),
      total,
      page: params.page,
      perPage: params.perPage,
      totalPages: Math.ceil(total / params.perPage),
    };
  }

  async listarClientes(params: DdClientesParams): Promise<DdClientesRawResult> {
    const ahora = dateUtils.now();
    const and: Prisma.DebidaDiligenciaWhereInput[] = [{ eventoId: params.eventoId }];

    if (params.estado && params.estado !== DD_FILTRO_TODAS) {
      and.push({ estado: params.estado });
    }
    if (params.ruc?.trim()) {
      and.push({ empresa: { ruc: params.ruc.trim() } });
    }
    if (params.search?.trim()) {
      const q = params.search.trim();
      and.push({
        OR: [
          { codigo: { contains: q, mode: "insensitive" } },
          { empresa: { razonSocial: { contains: q, mode: "insensitive" } } },
          { empresa: { ruc: { contains: q } } },
          { representanteNombre: { contains: q, mode: "insensitive" } },
          { emailRepresentante: { contains: q, mode: "insensitive" } },
        ],
      });
    }
    if (params.resultado === DD_RESULTADOS.PENDIENTE) {
      and.push({
        estado: {
          in: [
            DD_ESTADOS.BORRADOR,
            DD_ESTADOS.PENDIENTE,
            DD_ESTADOS.DOCUMENTACION_RECIBIDA,
            DD_ESTADOS.EN_REVISION,
            DD_ESTADOS.OBSERVADA,
          ],
        },
      });
    } else if (params.resultado === DD_RESULTADOS.NO_APTO) {
      and.push({ estado: DD_ESTADOS.RECHAZADA });
    } else if (params.resultado === DD_RESULTADOS.APTO_CON_OBSERVACIONES) {
      and.push({
        estado: DD_ESTADOS.APROBADA,
        observaciones: { some: { estado: DD_OBSERVACION_ESTADOS.ABIERTA } },
      });
    } else if (params.resultado === DD_RESULTADOS.APTO) {
      and.push({
        estado: DD_ESTADOS.APROBADA,
        observaciones: { none: { estado: DD_OBSERVACION_ESTADOS.ABIERTA } },
      });
    }

    const limiteAprobacion = dateUtils.addMonths(ahora, -DD_VIGENCIA_MESES);
    if (params.estadoEvaluacion === DD_ESTADOS_EVALUACION.VIGENTE) {
      and.push({
        estado: DD_ESTADOS.APROBADA,
        OR: [
          { fechaVencimiento: { gt: ahora } },
          { fechaVencimiento: null, fechaAprobacion: { gt: limiteAprobacion } },
        ],
      });
    } else if (params.estadoEvaluacion === DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION) {
      and.push({
        OR: [
          { estado: { in: [DD_ESTADOS.OBSERVADA, DD_ESTADOS.RECHAZADA] } },
          { estado: DD_ESTADOS.APROBADA, fechaVencimiento: { lte: ahora } },
          {
            estado: DD_ESTADOS.APROBADA,
            fechaVencimiento: null,
            OR: [
              { fechaAprobacion: null },
              { fechaAprobacion: { lte: limiteAprobacion } },
            ],
          },
        ],
      });
    }

    const where: Prisma.DebidaDiligenciaWhereInput = { AND: and };

    const [rows, total, resumenRows] = await Promise.all([
      prisma.debidaDiligencia.findMany({
        where,
        include: expedienteInclude,
        orderBy: { updatedAt: "desc" },
        skip: (params.page - 1) * params.perPage,
        take: params.perPage,
      }),
      prisma.debidaDiligencia.count({ where }),
      prisma.debidaDiligencia.findMany({
        where: { eventoId: params.eventoId },
        select: {
          estado: true,
          fechaAprobacion: true,
          fechaVencimiento: true,
          documentos: { select: { tipo: true, estado: true } },
          observaciones: {
            where: { estado: DD_OBSERVACION_ESTADOS.ABIERTA },
            select: { id: true, documentoTipo: true },
          },
        },
      }),
    ]);

    let pendientes = 0;
    let aptos = 0;
    let aptosConObservaciones = 0;
    let noAptos = 0;
    let vigentes = 0;
    let requierenNuevaEvaluacion = 0;

    for (const expediente of resumenRows) {
      if (
        expediente.estado === DD_ESTADOS.BORRADOR ||
        expediente.estado === DD_ESTADOS.PENDIENTE ||
        expediente.estado === DD_ESTADOS.DOCUMENTACION_RECIBIDA ||
        expediente.estado === DD_ESTADOS.EN_REVISION ||
        expediente.estado === DD_ESTADOS.OBSERVADA
      ) {
        pendientes += 1;
      }
      if (expediente.estado === DD_ESTADOS.RECHAZADA) noAptos += 1;
      if (expediente.estado === DD_ESTADOS.APROBADA) {
        const estadosDocumento = new Map(
          expediente.documentos.map((documento) => [documento.tipo, documento.estado]),
        );
        const observacionesAbiertas = expediente.observaciones.filter(
          (observacion) =>
            !observacion.documentoTipo ||
            estadosDocumento.get(observacion.documentoTipo) !== DD_DOCUMENTO_ESTADOS.APROBADO,
        ).length;
        if (observacionesAbiertas > 0) aptosConObservaciones += 1;
        else aptos += 1;
        const vence = ddUtils.fechaVencimientoEfectiva(
          expediente.estado,
          expediente.fechaVencimiento,
          expediente.fechaAprobacion,
        );
        if (vence && vence > ahora) vigentes += 1;
      }
      const aprobadaVencida =
        expediente.estado === DD_ESTADOS.APROBADA &&
        (() => {
          const vence = ddUtils.fechaVencimientoEfectiva(
            expediente.estado,
            expediente.fechaVencimiento,
            expediente.fechaAprobacion,
          );
          return !vence || vence <= ahora;
        })();
      if (
        expediente.estado === DD_ESTADOS.OBSERVADA ||
        expediente.estado === DD_ESTADOS.RECHAZADA ||
        aprobadaVencida
      ) {
        requierenNuevaEvaluacion += 1;
      }
    }

    return {
      data: rows.map(mapExpediente),
      total,
      page: params.page,
      perPage: params.perPage,
      totalPages: Math.ceil(total / params.perPage),
      resumen: {
        total: resumenRows.length,
        pendientes,
        aptos,
        aptosConObservaciones,
        noAptos,
        vigentes,
        requierenNuevaEvaluacion,
      },
    };
  }

  async listarEmpresasEstados(params: DdEmpresasParams): Promise<DdEmpresasRawResult> {
    const ahora = dateUtils.now();
    const and: Prisma.DebidaDiligenciaEmpresaEstadoWhereInput[] = [];

    if (params.search?.trim()) {
      const q = params.search.trim();
      and.push({
        OR: [
          { razonSocial: { contains: q, mode: "insensitive" } },
          { documento: { contains: q, mode: "insensitive" } },
        ],
      });
    }
    if (params.documento?.trim()) {
      and.push({ documento: params.documento.trim() });
    }
    if (params.resultado) {
      and.push({ resultado: params.resultado });
    }
    if (params.evento?.trim()) {
      and.push({ eventoProyecto: { contains: params.evento.trim(), mode: "insensitive" } });
    }
    if (params.estadoEvaluacion === DD_ESTADOS_EVALUACION.VIGENTE) {
      and.push({
        resultado: { in: [DD_RESULTADOS.APTO, DD_RESULTADOS.APTO_CON_OBSERVACIONES] },
        fechaVencimiento: { gt: ahora },
      });
    } else if (params.estadoEvaluacion === DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION) {
      and.push({
        OR: [
          {
            resultado: { in: [DD_RESULTADOS.APTO, DD_RESULTADOS.APTO_CON_OBSERVACIONES] },
            fechaVencimiento: { lte: ahora },
          },
          {
            resultado: { in: [DD_RESULTADOS.APTO, DD_RESULTADOS.APTO_CON_OBSERVACIONES] },
            fechaVencimiento: null,
          },
        ],
      });
    }
    const where: Prisma.DebidaDiligenciaEmpresaEstadoWhereInput =
      and.length > 0 ? { AND: and } : {};

    const [rows, total, grupos, vigentes, vencidas] = await Promise.all([
      prisma.debidaDiligenciaEmpresaEstado.findMany({
        where,
        orderBy: { razonSocial: "asc" },
        skip: (params.page - 1) * params.perPage,
        take: params.perPage,
      }),
      prisma.debidaDiligenciaEmpresaEstado.count({ where }),
      prisma.debidaDiligenciaEmpresaEstado.groupBy({
        by: ["resultado"],
        _count: { _all: true },
      }),
      prisma.debidaDiligenciaEmpresaEstado.count({
        where: {
          resultado: { in: [DD_RESULTADOS.APTO, DD_RESULTADOS.APTO_CON_OBSERVACIONES] },
          fechaVencimiento: { gt: ahora },
        },
      }),
      prisma.debidaDiligenciaEmpresaEstado.count({
        where: {
          resultado: { in: [DD_RESULTADOS.APTO, DD_RESULTADOS.APTO_CON_OBSERVACIONES] },
          OR: [{ fechaVencimiento: { lte: ahora } }, { fechaVencimiento: null }],
        },
      }),
    ]);

    const porResultado = new Map(grupos.map((grupo) => [grupo.resultado, grupo._count._all]));
    return {
      data: rows.map((row) => ({
        id: row.id,
        documento: row.documento,
        razonSocial: row.razonSocial,
        tipoDocumento: row.tipoDocumento as DdEmpresaEstadoEntity["tipoDocumento"],
        motivoEvaluacion: row.motivoEvaluacion ?? null,
        eventoProyecto: row.eventoProyecto ?? null,
        resultado: row.resultado as DdEmpresaEstadoEntity["resultado"],
        estadoOrigen: row.estadoOrigen,
        fechaIngreso: row.fechaIngreso ?? null,
        fechaRevision: row.fechaRevision ?? null,
        fechaAprobacion: row.fechaAprobacion ?? null,
        fechaVencimiento: row.fechaVencimiento ?? null,
        declaracionVigenciaEstado: row.declaracionVigenciaEstado ?? null,
        origen: row.origen,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      total,
      page: params.page,
      perPage: params.perPage,
      totalPages: Math.ceil(total / params.perPage),
      resumen: {
        total: grupos.reduce((acc, grupo) => acc + grupo._count._all, 0),
        aptos: porResultado.get(DD_RESULTADOS.APTO) ?? 0,
        aptosConObservaciones: porResultado.get(DD_RESULTADOS.APTO_CON_OBSERVACIONES) ?? 0,
        pendientes: porResultado.get(DD_RESULTADOS.PENDIENTE) ?? 0,
        noAptos: porResultado.get(DD_RESULTADOS.NO_APTO) ?? 0,
        vigentes,
        requierenNuevaEvaluacion: vencidas,
      },
    };
  }

  async upsertEmpresasEstados(
    rows: DdEmpresaEstadoImportData[],
  ): Promise<{ importados: number; actualizados: number }> {
    if (rows.length === 0) return { importados: 0, actualizados: 0 };
    const existentes = await prisma.debidaDiligenciaEmpresaEstado.findMany({
      where: { documento: { in: rows.map((row) => row.documento) } },
      select: { documento: true },
    });
    const documentosExistentes = new Set(existentes.map((row) => row.documento));
    await prisma.$transaction(
      rows.map((row) =>
        prisma.debidaDiligenciaEmpresaEstado.upsert({
          where: { documento: row.documento },
          update: {
            razonSocial: row.razonSocial,
            tipoDocumento: row.tipoDocumento,
            motivoEvaluacion: row.motivoEvaluacion,
            eventoProyecto: row.eventoProyecto,
            resultado: row.resultado,
            estadoOrigen: row.estadoOrigen,
            fechaIngreso: row.fechaIngreso,
            fechaRevision: row.fechaRevision,
            fechaAprobacion: row.fechaAprobacion,
            fechaVencimiento: row.fechaVencimiento,
            declaracionVigenciaEstado: row.declaracionVigenciaEstado,
            origen: "excel_dd",
          },
          create: {
            documento: row.documento,
            razonSocial: row.razonSocial,
            tipoDocumento: row.tipoDocumento,
            motivoEvaluacion: row.motivoEvaluacion,
            eventoProyecto: row.eventoProyecto,
            resultado: row.resultado,
            estadoOrigen: row.estadoOrigen,
            fechaIngreso: row.fechaIngreso,
            fechaRevision: row.fechaRevision,
            fechaAprobacion: row.fechaAprobacion,
            fechaVencimiento: row.fechaVencimiento,
            declaracionVigenciaEstado: row.declaracionVigenciaEstado,
            origen: "excel_dd",
          },
        }),
      ),
    );
    return {
      importados: rows.length - documentosExistentes.size,
      actualizados: documentosExistentes.size,
    };
  }

  async crearCasosReputacion(expedienteId: string, casos: DdReputacionCreacion[]): Promise<void> {
    if (casos.length === 0) return;
    await prisma.debidaDiligenciaReputacion.createMany({
      data: casos.map((caso) => ({
        expedienteId,
        vinculoId: caso.vinculoId,
        nombreARevisar: caso.nombreARevisar,
        sitioWeb: caso.sitioWeb,
        derivadoPor: caso.derivadoPor,
      })),
      skipDuplicates: true,
    });
  }

  async listarMaestraDd(tipos?: string[]): Promise<DdMaestraItem[]> {
    return prisma.ddMaestra.findMany({
      where: {
        activo: true,
        ...(tipos && tipos.length > 0 ? { tipo: { in: tipos } } : {}),
      },
      select: {
        tipo: true,
        codigo: true,
        nombre: true,
        descripcion: true,
        orden: true,
      },
      orderBy: [{ tipo: "asc" }, { orden: "asc" }],
    });
  }

  async listarVinculosReputacion(expedienteId: string): Promise<DdVinculoReputacionInput[]> {
    return prisma.ddMatrizVinculo.findMany({
      where: { expedienteId },
      select: {
        id: true,
        nombre: true,
        tipo: true,
        tipoDocumento: true,
        documento: true,
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async listarVinculosConCasoReputacion(expedienteId: string): Promise<string[]> {
    const [casos, vinculos] = await Promise.all([
      prisma.debidaDiligenciaReputacion.findMany({
        where: { expedienteId },
        select: { vinculoId: true, nombreARevisar: true },
      }),
      prisma.ddMatrizVinculo.findMany({
        where: { expedienteId },
        select: {
          id: true,
          nombre: true,
          repResultado: true,
          repConclusion: true,
          repObservaciones: true,
        },
      }),
    ]);
    const vinculados = new Set(
      casos.map((row) => row.vinculoId).filter((id): id is string => Boolean(id)),
    );
    const legacyPorNombre = new Set(
      casos
        .filter((row) => !row.vinculoId)
        .map((row) => normalizarTexto(row.nombreARevisar)),
    );
    return vinculos
      .filter(
        (row) =>
          vinculados.has(row.id) ||
          legacyPorNombre.has(normalizarTexto(row.nombre)) ||
          Boolean(row.repResultado ?? row.repConclusion ?? row.repObservaciones),
      )
      .map((row) => row.id);
  }

  async actualizarObservacionMatriz(
    vinculoId: string,
    data: { resultado: string; observaciones: string | null; responsable: string; fecha: Date },
  ): Promise<void> {
    const actual = await prisma.ddMatrizVinculo.findUnique({
      where: { id: vinculoId },
      select: { repResultado: true, repConclusion: true },
    });
    /* Aceptado por Comunicaciones: la conclusion reputacional queda "sin observaciones" sin que SIG tenga que guardarla. */
    const conclusion = actual
      ? conclusionReputacionalTrasResultado(
          { resultado: actual.repResultado, conclusion: actual.repConclusion },
          data.resultado,
        )
      : undefined;
    await prisma.ddMatrizVinculo.update({
      where: { id: vinculoId },
      data: {
        repResultado: data.resultado,
        repObservaciones: data.observaciones,
        repResponsable: data.responsable,
        repFecha: data.fecha,
        ...(conclusion !== undefined ? { repConclusion: conclusion } : {}),
      },
    });
  }

  async actualizarDictamenMatriz(
    vinculoId: string,
    data: {
      resultado: string;
      conclusion: string;
      observaciones: string | null;
      responsable: string;
      fecha: Date;
    },
  ): Promise<void> {
    await prisma.ddMatrizVinculo.update({
      where: { id: vinculoId },
      data: {
        repResultado: data.resultado,
        repConclusion: data.conclusion,
        repObservaciones: data.observaciones,
        repResponsable: data.responsable,
        repFecha: data.fecha,
      },
    });
  }

  async listarReputacion(params: DdReputacionParams): Promise<DdReputacionResult> {
    const where: Prisma.DebidaDiligenciaReputacionWhereInput = {
      expediente: { eventoId: params.eventoId },
    };
    if (params.estado && params.estado !== DD_FILTRO_TODAS) {
      where.estado =
        params.estado === DD_REPUTACION_ESTADOS.POR_REVISAR
          ? { in: [DD_REPUTACION_ESTADOS.POR_REVISAR, DD_REPUTACION_ESTADOS.EN_ANALISIS] }
          : params.estado;
    }
    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { nombreARevisar: { contains: q, mode: "insensitive" } },
        { vinculo: { nombre: { contains: q, mode: "insensitive" } } },
        { vinculo: { documento: { contains: q, mode: "insensitive" } } },
        { expediente: { codigo: { contains: q, mode: "insensitive" } } },
        { expediente: { empresa: { razonSocial: { contains: q, mode: "insensitive" } } } },
      ];
    }
    if (params.desde || params.hasta) {
      where.fechaDerivacion = {
        ...(params.desde ? { gte: new Date(`${params.desde}T00:00:00-05:00`) } : {}),
        ...(params.hasta ? { lte: new Date(`${params.hasta}T23:59:59.999-05:00`) } : {}),
      };
    }

    const orden: Prisma.SortOrder =
      params.orden === DD_REPUTACION_ORDEN.ANTIGUOS ? "asc" : "desc";
    const [rows, legacyResueltos] = await Promise.all([
      prisma.debidaDiligenciaReputacion.findMany({
        where,
        orderBy: { fechaDerivacion: orden },
        include: reputacionInclude,
      }),
      prisma.debidaDiligenciaReputacion.findMany({
        where: {
          expediente: { eventoId: params.eventoId },
          vinculoId: null,
          OR: [
            { resultado: { not: null } },
            { estado: DD_REPUTACION_ESTADOS.CERRADA },
          ],
        },
        select: { expedienteId: true, nombreARevisar: true },
      }),
    ]);
    const casos = rows.map(mapReputacion);
    const claveCaso = (expedienteId: string, nombre: string) =>
      `${expedienteId}:${normalizarTexto(nombre)}`;
    const casosVinculados = new Set(
      casos
        .filter((caso) => caso.vinculoId)
        .map((caso) => claveCaso(caso.expedienteId, caso.nombreARevisar)),
    );
    const legacyResueltoKeys = new Set(
      legacyResueltos.map((caso) => claveCaso(caso.expedienteId, caso.nombreARevisar)),
    );
    const casosVisibles = casos.filter((caso) => {
      const clave = claveCaso(caso.expedienteId, caso.nombreARevisar);
      return caso.vinculoId
        ? !legacyResueltoKeys.has(clave)
        : legacyResueltoKeys.has(clave) || !casosVinculados.has(clave);
    });
    const grupos = new Map<string, DdReputacionGrupo>();

    for (const caso of casosVisibles) {
      let grupo = grupos.get(caso.expedienteId);
      if (!grupo) {
        grupo = {
          expedienteId: caso.expedienteId,
          codigo: caso.codigo,
          empresa: caso.empresa,
          casos: [],
          totalCasos: 0,
          pendientes: 0,
          cerrados: 0,
          fechaDerivacion: caso.fechaDerivacion,
        };
        grupos.set(caso.expedienteId, grupo);
      }
      grupo.casos.push(caso);
      grupo.totalCasos += 1;
      if (caso.estado === DD_REPUTACION_ESTADOS.CERRADA) grupo.cerrados += 1;
      else grupo.pendientes += 1;
      if (caso.fechaDerivacion.getTime() > grupo.fechaDerivacion.getTime()) {
        grupo.fechaDerivacion = caso.fechaDerivacion;
      }
    }

    const agrupados = [...grupos.values()].sort((a, b) =>
      orden === "asc"
        ? a.fechaDerivacion.getTime() - b.fechaDerivacion.getTime()
        : b.fechaDerivacion.getTime() - a.fechaDerivacion.getTime(),
    );
    const total = agrupados.length;
    const data = agrupados.slice((params.page - 1) * params.perPage, params.page * params.perPage);

    return {
      data,
      total,
      page: params.page,
      perPage: params.perPage,
      totalPages: Math.ceil(total / params.perPage),
    };
  }

  async iniciarReputacion(
    id: string,
    revisor: string,
  ): Promise<{ estado: string; vinculoId: string | null } | null> {
    const actual = await prisma.debidaDiligenciaReputacion.findUnique({
      where: { id },
      select: { estado: true, resultado: true, vinculoId: true },
    });
    if (!actual) return null;
    if (actual.resultado || actual.estado !== DD_REPUTACION_ESTADOS.POR_REVISAR) {
      return { estado: actual.estado, vinculoId: actual.vinculoId };
    }
    const actualizado = await prisma.debidaDiligenciaReputacion.update({
      where: { id },
      data: { estado: DD_REPUTACION_ESTADOS.EN_ANALISIS, revisor },
      select: { estado: true, vinculoId: true },
    });
    return actualizado;
  }

  async actualizarObservacionReputacion(
    id: string,
    data: DdReputacionObservacionActualizacion,
  ): Promise<DdReputacionCasoActualizado> {
    return actualizarCasoReputacion(id, data);
  }

  async actualizarReputacion(id: string, data: DdReputacionActualizacion): Promise<DdReputacionCasoActualizado> {
    return actualizarCasoReputacion(id, data);
  }

  async resumenReputacionExpediente(expedienteId: string): Promise<DdResumenReputacionExpediente | null> {
    const expediente = await prisma.debidaDiligencia.findUnique({
      where: { id: expedienteId },
      select: {
        codigo: true,
        empresa: { select: { razonSocial: true } },
        matrizVinculos: {
          where: { tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA },
          select: { id: true },
          take: 1,
        },
        reputacion: {
          orderBy: { fechaDerivacion: "asc" },
          select: { nombreARevisar: true, estado: true, resultado: true, vinculo: { select: { tipo: true } } },
        },
      },
    });
    if (!expediente) return null;
    return {
      codigo: expediente.codigo,
      razonSocial: expediente.empresa.razonSocial,
      matrizEmpresaId: expediente.matrizVinculos[0]?.id ?? null,
      pendientes: expediente.reputacion.filter((caso) => ddUtils.reputacionPendiente(caso.estado)).length,
      casos: expediente.reputacion.map((caso) => ({
        nombre: caso.nombreARevisar,
        tipo: caso.vinculo?.tipo ?? null,
        resultado: caso.resultado,
      })),
    };
  }

  async idFilaEmpresaMatriz(expedienteId: string): Promise<string | null> {
    const fila = await prisma.ddMatrizVinculo.findFirst({
      where: { expedienteId, tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA },
      select: { id: true },
    });
    return fila?.id ?? null;
  }

  async tieneCasosReputacion(expedienteId: string): Promise<boolean> {
    const total = await prisma.debidaDiligenciaReputacion.count({ where: { expedienteId } });
    return total > 0;
  }

  async iniciarRevisionSiRecibida(expedienteId: string, actor: string, motivo: string): Promise<boolean> {
    return iniciarRevisionSiRecibida(expedienteId, actor, motivo);
  }

  async registrarAuditoria(accion: string, entidad: string, actor: string, mensaje: string): Promise<void> {
    await prisma.auditLog.create({
      data: {
        tipo: "debida_diligencia",
        entidad,
        actor,
        mensaje,
        metadata: { accion },
      },
    });
  }

  async notificarLogistica(email: string, mensaje: string, url: string): Promise<void> {
    const cuenta = await prisma.userRole.findFirst({
      where: { email },
      select: { userId: true },
    });
    if (!cuenta) return;
    await prisma.alerta.create({
      data: {
        userId: cuenta.userId,
        tipo: "debida_diligencia_reputacion",
        titulo: "Revisión reputacional completada",
        mensaje,
        url,
      },
    });
  }
}






