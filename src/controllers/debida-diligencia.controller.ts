import { NextResponse } from "next/server";
import { services } from "@/lib/server/services";
import { success, error } from "@/lib/server/api-response";
import { API_ERROR_CODES } from "@/lib/shared/constants";
import { DomainError } from "@/domain/errors/domain-error";
import { getSession } from "@/lib/server/auth";
import {
  mapDdBandejaToDTO,
  mapDdClientesToDTO,
  mapDdEmpresaToDTO,
  mapDdEmpresasToDTO,
  mapDdEstadoExternoToDTO,
  mapDdExpedienteToDTO,
  mapDdHistorialToDTO,
  mapDdMatrizToDTO,
  mapDdPanelToDTO,
  mapDdReputacionToDTO,
} from "@/lib/shared/mappers/debida-diligencia";
import {
  ddClientesQuerySchema,
  ddDeclararVinculosCompletosSchema,
  ddDerivarComunicacionesLoteSchema,
  ddDerivarComunicacionesSchema,
  ddEmpresasQuerySchema,
  ddEnviarSchema,
  ddGuardarSchema,
  ddLegalResolverSchema,
  ddMatrizQuerySchema,
  ddPaginacionSchema,
  ddRegularizarVigenciaSchema,
  ddReputacionIniciarSchema,
  ddReputacionObservarSchema,
  ddReputacionQuerySchema,
  ddReputacionResolverSchema,
  ddRevisarSchema,
} from "@/validators/debida-diligencia.validator";
import { ddClasificarArchivosSchema } from "@/validators/dd-clasificar-archivos.validator";
import type { DdMiExpedienteDTO } from "@/types/dto/debida-diligencia";
import type { DdSession } from "@/application/debida-diligencia/debida-diligencia-service";
import type { DdExpedienteEntity } from "@/domain/models/debida-diligencia";
import { ddUtils } from "@/lib/shared/utils/debida-diligencia";

async function sesionRequerida(): Promise<DdSession> {
  const session = await getSession();
  if (!session) throw new DomainError("No autorizado", API_ERROR_CODES.UNAUTHORIZED, 401);
  return {
    email: session.email,
    roles: session.roles,
    permissions: session.permissions,
    eventoId: session.eventoId,
  };
}

/** Expediente para staff: Legal y Logistica tambien leen el comentario interno de Legal. */
function expedienteStaffDTO(expediente: DdExpedienteEntity, session: DdSession) {
  return mapDdExpedienteToDTO(expediente, session.eventoId, {
    verComentarioInterno: ddUtils.veComentarioInternoLegal(session.roles, session.permissions),
  });
}

export const debidaDiligenciaController = {
  /** Expediente de la empresa del usuario autenticado. */
  async miExpediente(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const params = new URL(request.url).searchParams;
    const resultado = await services.debidaDiligencia.obtenerMiExpediente(session, {
      soloEvento: params.get("soloEvento") === "1",
    });
    const data: DdMiExpedienteDTO = {
      expediente: resultado.expediente ? mapDdExpedienteToDTO(resultado.expediente, session.eventoId) : null,
      empresa: resultado.empresa ? mapDdEmpresaToDTO(resultado.empresa) : null,
      estadoExterno: mapDdEstadoExternoToDTO(resultado.estadoExterno),
      esOtroEvento: resultado.esOtroEvento,
      requiereDeclaracionVigencia: resultado.requiereDeclaracionVigencia,
      puedeRegularizarDeclaracionVigencia: resultado.puedeRegularizarDeclaracionVigencia,
      declaracionVigenciaEstado: resultado.declaracionVigenciaEstado,
      cerradaSinRespuesta: resultado.cerradaSinRespuesta,
    };
    return success(data);
  },

  /** Historial paginado de todas las DD de la empresa del usuario. */
  async misExpedientes(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const params = new URL(request.url).searchParams;
    const parsed = ddPaginacionSchema.safeParse({
      page: params.get("page") ?? undefined,
      perPage: params.get("perPage") ?? undefined,
      search: params.get("search") ?? undefined,
      estado: params.get("estado") ?? undefined,
    });
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const resultado = await services.debidaDiligencia.misExpedientes(
      {
        page: parsed.data.page,
        perPage: parsed.data.perPage,
        search: parsed.data.search,
        estado: parsed.data.estado,
        eventoId: params.get("eventoId")?.trim() || undefined,
      },
      session,
    );
    return success({
      items: resultado.data.map((item) => mapDdExpedienteToDTO(item, session.eventoId)),
      pagination: {
        page: resultado.page,
        perPage: resultado.perPage,
        total: resultado.total,
        totalPages: resultado.totalPages,
      },
    });
  },

  /** Guarda el wizard (borrador o correccion). */
  async guardar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddGuardarSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const expediente = await services.debidaDiligencia.guardar(parsed.data, session);
    return success(mapDdExpedienteToDTO(expediente, session.eventoId));
  },

  /** Inicia una nueva DD cuando la ultima esta vencida o rechazada. */
  async iniciarNueva(): Promise<NextResponse> {
    const session = await sesionRequerida();
    const expediente = await services.debidaDiligencia.iniciarNueva(session);
    return success(mapDdExpedienteToDTO(expediente, session.eventoId));
  },

  /** Envia el expediente a revision; al responder a Legal incluye el comentario del cliente. */
  async enviar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const cuerpo: unknown = await request.json().catch(() => ({}));
    const parsed = ddEnviarSchema.safeParse(cuerpo ?? {});
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const expediente = await services.debidaDiligencia.enviar(session, parsed.data);
    return success(mapDdExpedienteToDTO(expediente, session.eventoId));
  },

  /** Adjunta la declaracion de vigencia a una DD aprobada de otro evento. */
  async regularizarVigencia(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddRegularizarVigenciaSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const expediente = await services.debidaDiligencia.regularizarDeclaracionVigencia(
      parsed.data,
      session,
    );
    return success(mapDdExpedienteToDTO(expediente, session.eventoId));
  },

  /** Bandeja paginada de Logistica. */
  async bandeja(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const params = new URL(request.url).searchParams;
    const parsed = ddPaginacionSchema.safeParse({
      page: params.get("page") ?? undefined,
      perPage: params.get("perPage") ?? undefined,
      search: params.get("search") ?? undefined,
      estado: params.get("estado") ?? undefined,
      origen: params.get("origen") ?? undefined,
      vinculo: params.get("vinculo") ?? undefined,
      documentos: params.get("documentos") ?? undefined,
      reputacion: params.get("reputacion") ?? undefined,
      asignacion: params.get("asignacion") ?? undefined,
      solicitudes: params.get("solicitudes") ?? undefined,
      multiples: params.get("multiples") ?? undefined,
      orden: params.get("orden") ?? undefined,
    });
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const eventoId = params.get("eventoId")?.trim() || undefined;
    const resultado = await services.debidaDiligencia.bandeja(
      { ...parsed.data, eventoId },
      session,
    );
    return success(mapDdBandejaToDTO(resultado));
  },

  /** Bandeja de expedientes derivados a Legal. */
  async bandejaLegal(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const params = new URL(request.url).searchParams;
    const parsed = ddPaginacionSchema.safeParse({
      page: params.get("page") ?? undefined,
      perPage: params.get("perPage") ?? undefined,
      search: params.get("search") ?? undefined,
      estado: params.get("estado") ?? undefined,
    });
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const resultado = await services.debidaDiligencia.bandejaLegal(parsed.data, session);
    return success(mapDdBandejaToDTO(resultado));
  },

  /** Decision final de Legal con informe adjunto. */
  async resolverLegal(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddLegalResolverSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const expediente = await services.debidaDiligencia.resolverLegal(parsed.data, session);
    return success(expedienteStaffDTO(expediente, session));
  },

  /** Empresas con su estado consolidado de DD. */
  async empresas(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const params = new URL(request.url).searchParams;
    const parsed = ddEmpresasQuerySchema.safeParse({
      page: params.get("page") ?? undefined,
      perPage: params.get("perPage") ?? undefined,
      search: params.get("search") ?? undefined,
      documento: params.get("documento") ?? undefined,
      resultado: params.get("resultado") ?? undefined,
      estadoEvaluacion: params.get("estadoEvaluacion") ?? undefined,
      evento: params.get("evento") ?? undefined,
    });
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const resultado = await services.debidaDiligencia.empresas(parsed.data, session);
    return success(mapDdEmpresasToDTO(resultado));
  },

  /** Clientes con evaluacion DD, resultados y vigencia. */
  async clientes(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const params = new URL(request.url).searchParams;
    const parsed = ddClientesQuerySchema.safeParse({
      page: params.get("page") ?? undefined,
      perPage: params.get("perPage") ?? undefined,
      search: params.get("search") ?? undefined,
      ruc: params.get("ruc") ?? undefined,
      estado: params.get("estado") ?? undefined,
      resultado: params.get("resultado") ?? undefined,
      estadoEvaluacion: params.get("estadoEvaluacion") ?? undefined,
    });
    if (!parsed.success) {
      return error(
        API_ERROR_CODES.VALIDATION,
        parsed.error.issues.map((i) => i.message).join("; "),
        400,
      );
    }
    const resultado = await services.debidaDiligencia.clientes(parsed.data, session);
    return success(mapDdClientesToDTO(resultado, session.eventoId));
  },

  /** Detalle de un expediente. */
  /** Sugerencias de vínculo/categoría para archivos de una empresa (solo nombres). */
  async clasificarArchivos(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const raw = await request.json();
    const parsed = ddClasificarArchivosSchema.safeParse(raw);
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const resultado = await services.ddClasificarArchivos.clasificar(parsed.data, session);
    return success(resultado);
  },

  async detalle(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const id = new URL(request.url).searchParams.get("id")?.trim();
    if (!id) return error(API_ERROR_CODES.VALIDATION, "id requerido", 400);
    const expediente = await services.debidaDiligencia.detalle(id, session);
    return success(expedienteStaffDTO(expediente, session));
  },

  /** Historial de observaciones y eventos del expediente. */
  async historial(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const id = new URL(request.url).searchParams.get("id")?.trim();
    if (!id) return error(API_ERROR_CODES.VALIDATION, "id requerido", 400);
    const { eventos, observaciones } = await services.debidaDiligencia.historial(id, session);
    return success(mapDdHistorialToDTO(eventos, observaciones));
  },

  /** Resolucion de Logistica. */
  async revisar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddRevisarSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const expediente = await services.debidaDiligencia.revisar(parsed.data, session);
    return success(expedienteStaffDTO(expediente, session));
  },

  /** Deriva manualmente empresa, representante y beneficiarios a Comunicaciones. */
  async derivarComunicaciones(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddDerivarComunicacionesSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    return success(await services.debidaDiligencia.derivarComunicaciones(parsed.data, session));
  },

  /**
   * Deriva a Comunicaciones los vinculos marcados de uno o varios expedientes en una sola accion
   * (un solo aviso a Comunicaciones).
   * @request DdDerivarComunicacionesLoteRequestDTO
   */
  async derivarComunicacionesLote(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddDerivarComunicacionesLoteSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    return success(await services.debidaDiligencia.derivarComunicacionesLote(parsed.data, session));
  },

  /** SIG declara revisados y completos todos los vinculos antes de derivar. */
  async declararVinculosCompletos(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddDeclararVinculosCompletosSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const expediente = await services.debidaDiligencia.declararVinculosCompletos(
      parsed.data,
      session,
    );
    return success(expedienteStaffDTO(expediente, session));
  },

  /** Panel del modulo: KPIs, vigencias y matriz. */
  async panel(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const eventoId = new URL(request.url).searchParams.get("eventoId")?.trim() || undefined;
    const panel = await services.debidaDiligencia.panel(eventoId, session);
    return success(mapDdPanelToDTO(panel));
  },

  /** Matriz paginada de empresas del panel. */
  async matriz(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const params = new URL(request.url).searchParams;
    const parsed = ddMatrizQuerySchema.safeParse({
      eventoId: params.get("eventoId") ?? undefined,
      page: params.get("page") ?? undefined,
      perPage: params.get("perPage") ?? undefined,
      search: params.get("search") ?? undefined,
      estado: params.get("estado") ?? undefined,
      vinculo: params.get("vinculo") ?? undefined,
      multiples: params.get("multiples") ?? undefined,
    });
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const resultado = await services.debidaDiligencia.matriz(parsed.data, session);
    return success(mapDdMatrizToDTO(resultado));
  },

  /** Catalogo maestro DD para etiquetas y orden de estados. */
  async maestraDd(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const params = new URL(request.url).searchParams;
    const tipos = params
      .getAll("tipo")
      .map((tipo) => tipo.trim())
      .filter(Boolean)
      .slice(0, 10);
    const data = await services.debidaDiligencia.maestraDdListar(
      tipos.length > 0 ? tipos : undefined,
      session,
    );
    return success({ data });
  },

  /** Bandeja de revision reputacional. */
  async reputacionListar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const params = new URL(request.url).searchParams;
    const parsed = ddReputacionQuerySchema.safeParse({
      page: params.get("page") ?? undefined,
      perPage: params.get("perPage") ?? undefined,
      search: params.get("search") ?? undefined,
      estado: params.get("estado") ?? undefined,
      desde: params.get("desde") ?? undefined,
      hasta: params.get("hasta") ?? undefined,
      orden: params.get("orden") ?? undefined,
    });
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const resultado = await services.debidaDiligencia.reputacionListar(parsed.data, session);
    return success(mapDdReputacionToDTO(resultado));
  },

  /** Inicio de revision de un caso reputacional. */
  async reputacionIniciar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddReputacionIniciarSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const resultado = await services.debidaDiligencia.iniciarReputacion(parsed.data.id, session);
    return success(resultado);
  },

  /** Observaciones de Comunicaciones; el dictamen queda para SIG. */
  async reputacionObservar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddReputacionObservarSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    await services.debidaDiligencia.reputacionObservar(parsed.data, session);
    return success({ ok: true });
  },

  /** Resolucion de un caso reputacional. */
  async reputacionResolver(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const parsed = ddReputacionResolverSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    await services.debidaDiligencia.reputacionResolver(parsed.data, session);
    return success({ ok: true });
  },
};
