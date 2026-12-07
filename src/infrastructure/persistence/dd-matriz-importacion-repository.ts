import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import {
  DD_DOCUMENTO_ESTADOS,
  DD_ESTADOS,
  DD_HISTORIAL_TIPOS,
  DD_MATRIZ_IMPORT_COINCIDENCIAS,
  DD_MATRIZ_TIPOS_VINCULO,
  DD_ORIGENES,
  TIPOS_EVENTO_LABELS,
  type DdMatrizImportCoincidencia,
  type DdMatrizTipoVinculo,
} from "@/lib/shared/constants";
import type { IDdMatrizImportacionRepository } from "@/domain/ports/dd-matriz-importacion-repository";
import type {
  DdMatrizImportCambios,
  DdMatrizImportCamposExpediente,
  DdMatrizImportCandidato,
  DdMatrizImportConsultaEmpresa,
  DdMatrizImportContexto,
  DdMatrizImportDdOtroEvento,
  DdMatrizImportEvento,
  DdMatrizImportExpedienteActual,
  DdMatrizImportExpedienteCompletar,
  DdMatrizImportExpedienteNuevo,
  DdMatrizImportHistorial,
  DdMatrizImportLoteCierre,
  DdMatrizImportLoteNuevo,
} from "@/domain/models/dd-matriz-importacion";
import { claveDocumentoPersona } from "@/lib/shared/utils/dd-matriz-importacion";
import { candidatosEmpresa } from "@/lib/shared/utils/dd-matriz-importacion-empresas";

/** Tipos de la matriz que no son beneficiarios ni empresas vinculadas. */
const TIPOS_FUERA_DE_BENEFICIARIOS: string[] = [DD_MATRIZ_TIPOS_VINCULO.EMPRESA, DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE];

/** Largo de dd_importacion.archivo. */
const LARGO_ARCHIVO_LOTE = 255;

const EMPRESA_SELECT = { id: true, ruc: true, razonSocial: true, pais: true } as const;
type EmpresaFila = { id: string; ruc: string; razonSocial: string; pais: string };

const etiquetaEvento = (evento: { tipoEvento: number; anio: string | number }): string =>
  `${TIPOS_EVENTO_LABELS[evento.tipoEvento] ?? "Evento"} ${evento.anio}`;

const vacio = (valor: unknown): boolean =>
  valor === null || valor === undefined || valor === false || (typeof valor === "string" && !valor.trim()) || (Array.isArray(valor) && valor.length === 0);

/** Solo los campos que siguen vacios en la DD al grabar: nunca pisa un dato registrado. */
function soloVacios(
  actual: Record<string, unknown>,
  cambios: Partial<DdMatrizImportCamposExpediente>,
): Partial<DdMatrizImportCamposExpediente> {
  return Object.fromEntries(
    Object.entries(cambios).filter(([campo]) => vacio(actual[campo])),
  ) as Partial<DdMatrizImportCamposExpediente>;
}

/** Importador de DD desde el formulario: lecturas para el plan y escrituras al aplicarlo. */
export class DdMatrizImportacionPrismaRepository implements IDdMatrizImportacionRepository {
  async findEvento(eventoId: string): Promise<DdMatrizImportEvento | null> {
    const evento = await prisma.evento.findUnique({
      where: { id: eventoId },
      select: { id: true, tipoEvento: true, anio: true },
    });
    if (!evento) return null;
    return { id: evento.id, tipoEvento: evento.tipoEvento, label: etiquetaEvento(evento) };
  }

  async contextos(
    eventoId: string,
    consultas: DdMatrizImportConsultaEmpresa[],
    elegidas: ReadonlyMap<string, string> = new Map(),
  ): Promise<DdMatrizImportContexto[]> {
    if (consultas.length === 0) return [];
    const exactas = await prisma.empresa.findMany({
      where: { ruc: { in: consultas.map((consulta) => consulta.documento) } },
      select: EMPRESA_SELECT,
    });
    const exactaPorDocumento = new Map(exactas.map((empresa) => [empresa.ruc, empresa]));

    /* Empresas nuevas: candidatas por documento equivalente o razon social (no las del mismo Excel). */
    const candidatosPorDocumento = new Map<string, DdMatrizImportCandidato[]>();
    const nuevas = consultas.filter((consulta) => !exactaPorDocumento.has(consulta.documento));
    if (nuevas.length > 0) {
      const idsExactas = new Set(exactas.map((empresa) => empresa.id));
      const registradas = (await prisma.empresa.findMany({ select: EMPRESA_SELECT })).filter(
        (empresa) => !idsExactas.has(empresa.id),
      );
      for (const consulta of nuevas) {
        candidatosPorDocumento.set(
          consulta.documento,
          candidatosEmpresa(consulta.documento, consulta.razonSocial, registradas),
        );
      }
    }

    const usadas = new Map<string, { empresa: EmpresaFila; coincidencia: DdMatrizImportCoincidencia }>();
    for (const consulta of consultas) {
      const exacta = exactaPorDocumento.get(consulta.documento);
      if (exacta) {
        usadas.set(consulta.documento, { empresa: exacta, coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.EXACTA });
        continue;
      }
      const idElegido = elegidas.get(consulta.documento);
      const elegida = candidatosPorDocumento.get(consulta.documento)?.find((candidato) => candidato.id === idElegido);
      if (elegida) {
        usadas.set(consulta.documento, {
          empresa: { id: elegida.id, ruc: elegida.documento, razonSocial: elegida.razonSocial, pais: elegida.pais },
          coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.ELEGIDA,
        });
      }
    }
    const empresaIds = [...new Set([...usadas.values()].map((usada) => usada.empresa.id))];
    const expedientes = empresaIds.length > 0 ? await this.expedientesDelEvento(eventoId, empresaIds) : new Map();
    const otras = empresaIds.length > 0 ? await this.ddDeOtrosEventos(eventoId, empresaIds) : new Map();

    return consultas.map((consulta) => {
      const usada = usadas.get(consulta.documento);
      return {
        documento: consulta.documento,
        empresa: usada ? { id: usada.empresa.id, razonSocial: usada.empresa.razonSocial, pais: usada.empresa.pais } : null,
        coincidencia: usada?.coincidencia ?? null,
        expediente: usada ? (expedientes.get(usada.empresa.id) ?? null) : null,
        candidatos: candidatosPorDocumento.get(consulta.documento) ?? [],
        otrasDd: usada ? (otras.get(usada.empresa.id) ?? []) : [],
      };
    });
  }

  /** Expediente mas reciente de cada empresa en el evento, con lo que el importador compara. */
  private async expedientesDelEvento(
    eventoId: string,
    empresaIds: string[],
  ): Promise<Map<string, DdMatrizImportExpedienteActual>> {
    const expedientes = await prisma.debidaDiligencia.findMany({
      where: { eventoId, empresaId: { in: empresaIds } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        empresaId: true,
        codigo: true,
        estado: true,
        origen: true,
        paisConstitucion: true,
        actividadEconomica: true,
        actividadEconomicaOtro: true,
        tipoRelacionComercial: true,
        tipoRelacionComercialOtro: true,
        emailRepresentante: true,
        aceptaDatos: true,
        aceptaVerificacion: true,
        representanteNombre: true,
        representanteDocumento: true,
        representanteTipoDocumento: true,
        representanteNacionalidad: true,
        documentos: { select: { tipo: true } },
        matrizVinculos: {
          where: { tipo: { notIn: TIPOS_FUERA_DE_BENEFICIARIOS } },
          orderBy: { createdAt: "asc" },
          select: { id: true, tipo: true, nombre: true, documento: true },
        },
      },
    });

    /* El mas reciente por empresa (vienen ordenados por fecha descendente). */
    const porEmpresa = new Map<string, DdMatrizImportExpedienteActual>();
    for (const expediente of expedientes) {
      if (porEmpresa.has(expediente.empresaId)) continue;
      const nombreRepresentante = expediente.representanteNombre?.trim() ?? "";
      porEmpresa.set(expediente.empresaId, {
        id: expediente.id,
        codigo: expediente.codigo,
        estado: expediente.estado,
        origen: expediente.origen,
        paisConstitucion: expediente.paisConstitucion,
        actividadEconomica: expediente.actividadEconomica,
        actividadEconomicaOtro: expediente.actividadEconomicaOtro,
        tiposRelacion: expediente.tipoRelacionComercial,
        tipoRelacionOtro: expediente.tipoRelacionComercialOtro,
        email: expediente.emailRepresentante,
        aceptaDatos: expediente.aceptaDatos,
        aceptaVerificacion: expediente.aceptaVerificacion,
        representante: nombreRepresentante
          ? {
              nombre: nombreRepresentante,
              documento: expediente.representanteDocumento,
              tipoDocumento: expediente.representanteTipoDocumento,
              nacionalidad: expediente.representanteNacionalidad,
            }
          : null,
        vinculos: expediente.matrizVinculos.map((vinculo) => ({
          id: vinculo.id,
          tipo: vinculo.tipo as DdMatrizTipoVinculo,
          nombre: vinculo.nombre,
          documento: vinculo.documento,
        })),
        documentos: expediente.documentos.map((documento) => documento.tipo),
      });
    }
    return porEmpresa;
  }

  /** DD de cada empresa en otros eventos, la mas reciente primero. */
  private async ddDeOtrosEventos(
    eventoId: string,
    empresaIds: string[],
  ): Promise<Map<string, DdMatrizImportDdOtroEvento[]>> {
    const filas = await prisma.debidaDiligencia.findMany({
      where: { empresaId: { in: empresaIds }, eventoId: { not: eventoId } },
      orderBy: { createdAt: "desc" },
      select: {
        empresaId: true,
        codigo: true,
        estado: true,
        fechaVencimiento: true,
        fechaAprobacion: true,
        evento: { select: { tipoEvento: true, anio: true } },
      },
    });
    const porEmpresa = new Map<string, DdMatrizImportDdOtroEvento[]>();
    for (const fila of filas) {
      const lista = porEmpresa.get(fila.empresaId) ?? [];
      lista.push({
        codigo: fila.codigo,
        estado: fila.estado,
        eventoLabel: etiquetaEvento(fila.evento),
        fechaVencimiento: fila.fechaVencimiento,
        fechaAprobacion: fila.fechaAprobacion,
      });
      porEmpresa.set(fila.empresaId, lista);
    }
    return porEmpresa;
  }

  async crearLote(lote: DdMatrizImportLoteNuevo): Promise<string> {
    const row = await prisma.ddImportacion.create({
      data: {
        archivo: lote.archivo.slice(0, LARGO_ARCHIVO_LOTE),
        hash: lote.hash,
        eventoId: lote.eventoId,
        usuario: lote.usuario,
        total: lote.total,
        errores: lote.errores as unknown as Prisma.InputJsonValue,
        decisiones: lote.decisiones as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    return row.id;
  }

  async cerrarLote(loteId: string, cierre: DdMatrizImportLoteCierre): Promise<void> {
    await prisma.ddImportacion.update({
      where: { id: loteId },
      data: {
        importados: cierre.importados,
        actualizados: cierre.actualizados,
        omitidos: cierre.omitidos,
        errores: cierre.errores as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async crearExpediente(datos: DdMatrizImportExpedienteNuevo): Promise<{ id: string; codigo: string }> {
    return prisma.$transaction(async (tx) => {
      const expediente = await tx.debidaDiligencia.create({
        data: {
          empresaId: datos.empresaId,
          eventoId: datos.eventoId,
          codigo: datos.codigo,
          estado: DD_ESTADOS.DOCUMENTACION_RECIBIDA,
          origen: DD_ORIGENES.IMPORTADO,
          importacionId: datos.loteId,
          fechaEnvio: datos.fechaEnvio,
          creadoPor: datos.usuario,
          actualizadoPor: datos.usuario,
          ...datos.cambios.expediente,
        },
        select: { id: true, codigo: true },
      });
      await this.agregarRelacionados(tx, expediente.id, datos.cambios, datos.usuario);
      await this.registrarHistorial(tx, expediente.id, DD_ESTADOS.DOCUMENTACION_RECIBIDA, datos.historial, datos.usuario);
      return expediente;
    });
  }

  async completarExpediente(datos: DdMatrizImportExpedienteCompletar): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const actual = await tx.debidaDiligencia.findUniqueOrThrow({
        where: { id: datos.expedienteId },
        select: {
          estado: true,
          tipoRelacionComercial: true,
          tipoRelacionComercialOtro: true,
          actividadEconomica: true,
          actividadEconomicaOtro: true,
          paisConstitucion: true,
          emailRepresentante: true,
          aceptaDatos: true,
          aceptaVerificacion: true,
          representanteNombre: true,
          representanteTipoDocumento: true,
          representanteDocumento: true,
          representanteNacionalidad: true,
        },
      });
      const campos = soloVacios(actual, datos.cambios.expediente);
      await tx.debidaDiligencia.update({
        where: { id: datos.expedienteId },
        data: { ...campos, actualizadoPor: datos.usuario },
      });
      await this.agregarRelacionados(tx, datos.expedienteId, datos.cambios, datos.usuario);
      await this.registrarHistorial(tx, datos.expedienteId, actual.estado, datos.historial, datos.usuario);
    });
  }

  /** Beneficiarios (sin repetir documento) y documentos (solo tipos que faltan, con su version 1). */
  private async agregarRelacionados(
    tx: Prisma.TransactionClient,
    expedienteId: string,
    cambios: DdMatrizImportCambios,
    usuario: string,
  ): Promise<void> {
    if (cambios.beneficiarios.length > 0) {
      const registrados = await tx.debidaDiligenciaBeneficiario.findMany({
        where: { expedienteId },
        select: { documento: true },
      });
      const documentos = new Set(registrados.map((beneficiario) => claveDocumentoPersona(beneficiario.documento)));
      const nuevos = cambios.beneficiarios.filter((beneficiario) => !documentos.has(claveDocumentoPersona(beneficiario.documento)));
      if (nuevos.length > 0) {
        await tx.debidaDiligenciaBeneficiario.createMany({
          data: nuevos.map((beneficiario, indice) => ({
            expedienteId,
            orden: registrados.length + indice,
            nombre: beneficiario.nombre,
            documento: beneficiario.documento,
            tipoDocumento: beneficiario.tipoDocumento,
            nacionalidad: beneficiario.nacionalidad,
            porcentaje: beneficiario.porcentaje,
            tipoVinculoPersona: beneficiario.tipoVinculoPersona,
          })),
        });
      }
    }

    if (cambios.documentos.length === 0) return;
    const cargados = await tx.debidaDiligenciaDocumento.findMany({ where: { expedienteId }, select: { tipo: true } });
    const tipos = new Set(cargados.map((documento) => documento.tipo));
    for (const documento of cambios.documentos) {
      if (tipos.has(documento.tipo)) continue;
      await tx.debidaDiligenciaDocumento.create({
        data: {
          expedienteId,
          tipo: documento.tipo,
          nombre: documento.nombre,
          url: documento.url,
          estado: DD_DOCUMENTO_ESTADOS.CARGADO,
          versiones: { create: { version: 1, nombre: documento.nombre, url: documento.url, creadoPor: usuario } },
        },
      });
    }
  }

  private async registrarHistorial(
    tx: Prisma.TransactionClient,
    expedienteId: string,
    estado: string,
    historial: DdMatrizImportHistorial,
    usuario: string,
  ): Promise<void> {
    await tx.debidaDiligenciaHistorial.create({
      data: {
        expedienteId,
        tipo: DD_HISTORIAL_TIPOS.IMPORTACION,
        estado,
        titulo: historial.titulo,
        detalle: historial.detalle,
        actor: usuario,
        metadata: historial.metadata as Prisma.InputJsonValue,
      },
    });
  }
}
