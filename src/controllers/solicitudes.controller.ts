import { esSolicitudAdministrativa } from "@/lib/shared/utils/tipo-solicitud";
import { NextResponse, after } from "next/server";
import { services } from "@/lib/server/services";
import { success, error } from "@/lib/server/api-response";
import { respuestaContratoFirmadoSgc } from "@/lib/server/contrato-firmado-sgc";
import { MENSAJE_CONTRATO_FIRMADO_NO_DISPONIBLE } from "@/lib/shared/constants";
import { API_ERROR_CODES, CONTRATO_TITULAR_LABELS, TIPOS_DOCUMENTO_EDICION_CUOTAS_LABELS } from "@/lib/shared/constants";
import type { SolicitudesFiltroContrato, SolicitudesFiltroSgc, SolicitudesFiltroTipo, SolicitudesOrden } from "@/lib/shared/constants";
import type { SolicitudRow } from "@/domain/models/entities";
import type { SolicitudDdEstadoDTO } from "@/types/dto/solicitudes/solicitud-dd-estado.dto";
import type { ExpedienteSgcVinculadoDTO } from "@/types/dto/sgc/expediente-sgc-vinculado.dto";
import { sgcDocumentoVinculadoSchema, sgcExpedienteVinculadoSchema } from "@/validators/integracion-sgc.validator";
import { getSession } from "@/lib/server/auth";
import { solicitudesListarSchema, solicitudesEstadisticasSchema, solicitudesPaisesSchema, solicitudesDetalleSchema, solicitudesCambiarMonedaSchema, solicitudesRevisarSchema, solicitudesNotificarSchema, solicitudesReenviarObservacionSchema, solicitudesHabilitarContratoSchema, solicitudesContratoTitularSchema, solicitudesEditarCuotasSchema, solicitudesCerrarSgcSchema, solicitudesFacturacionAnticipadaSchema, uploadDocumentoSchema, solicitudesRecortePlanoSchema } from "@/validators/solicitudes.validator";
import type { FacturacionAnticipadaRequestDTO } from "@/types/dto/solicitudes/facturacion-anticipada-request.dto";
import type { ContratoTitularRequestDTO } from "@/types/dto/solicitudes/contrato-titular-request.dto";
import type { ContratoTitularCambioDTO, ContratoTitularDTO } from "@/types/dto/solicitudes/contrato-titular.dto";
import type { CerrarSgcRequestDTO } from "@/types/dto/solicitudes/cerrar-sgc-request.dto";
import type { CerrarSgcResponseDTO } from "@/types/dto/solicitudes/cerrar-sgc-response.dto";
import type { EditarCuotasSolicitudRequestDTO } from "@/types/dto/solicitudes/editar-cuotas-solicitud-request.dto";
import type { EdicionCuotasSolicitudResponseDTO, EditarCuotasSolicitudResponseDTO } from "@/types/dto/solicitudes/editar-cuotas-solicitud-response.dto";
import type { FacturacionAnticipadaResultDTO } from "@/types/dto/solicitudes/facturacion-anticipada-result.dto";
import { REVISION_AREA_LABELS, REVISION_AREA_PERMISSIONS, RESULTADOS_APROBACION, ESTADOS_REEVALUACION, ESTADOS_REVISION, PERMISSIONS, SGC_LIFECYCLE_STATUSES, SOLICITUDES_DD_APTITUD, SOLICITUDES_DD_MENSAJES, SOLICITUDES_FILTRO_DD, VER_COMO } from "@/lib/shared/constants";
import { areasRevisionLocal } from "@/lib/shared/utils/revision-areas";
import { tieneObservacionSgcContrato } from "@/lib/shared/utils/solicitud-documentos";
import { mapDdEvaluacionSolicitudToDTO } from "@/lib/shared/mappers/debida-diligencia";
import { ddUtils } from "@/lib/shared/utils/debida-diligencia";
import { isSgcEnabled } from "@/lib/server/sgc-config";
import { sgcAprobado } from "@/lib/shared/utils/sgc-estado";
import { requestMetadata } from "@/lib/server/request-metadata";
import { sumarMontos } from "@/lib/shared/utils/importes";
import { resumenCronograma } from "@/lib/shared/utils/edicion-cuotas";
import { auditarVerComo } from "@/lib/server/ver-como-audit";
import { exigirAccesoABandejaPorId, resolverBandejaDeListado, respuestaSinAccesoABandeja, sinAccesoABandeja } from "@/lib/server/acceso-bandeja-solicitud";
import { exigirLimiteVerComo } from "@/lib/server/ver-como-rate-limit";
import { etapaSeguimientoSolicitud } from "@/lib/shared/utils/etapa-solicitud";

/** Registra un evento de auditoria sin tocar una solicitud concreta. */
async function auditarEntidad(
  request: Request,
  session: { sub: string },
  entidad: string,
  accion: string,
  mensaje: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  const requestMeta = requestMetadata(request);
  await services.auditoria
    .registrar({
      tipo: "solicitudes",
      entidad,
      actor: session.sub,
      mensaje,
      ip: requestMeta.ip,
      userAgent: requestMeta.userAgent,
      metodo: requestMeta.metodo,
      ruta: requestMeta.ruta,
      metadata: { accion, ...metadata },
    })
    .catch(() => {});
}

/** DD APTA de la empresa de la solicitud (sin bypass de administradores). */
async function ddAptaParaContratar(detalle: SolicitudRow, eventoSesion: string | null | undefined): Promise<boolean> {
  const eventoId = detalle.eventoId ?? eventoSesion;
  if (!eventoId) return false;
  return (await services.debidaDiligencia.evaluacionDeUsuario(detalle.email, eventoId, detalle.empresa)).aptoParaContratar;
}

/** Registra la operacion en el log central y actualiza la auditoria de la fila. */
async function auditarOperacion(
  request: Request,
  session: { sub: string },
  accion: string,
  solicitudId: string,
  mensaje: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  const requestMeta = requestMetadata(request);
  await services.solicitudes.repo
    .touchAuditoria(solicitudId, session.sub, requestMeta.ip)
    .catch(() => {});
  await services.auditoria
    .registrar({
      tipo: "solicitudes",
      entidad: `solicitud:${solicitudId}`,
      actor: session.sub,
      mensaje,
      ip: requestMeta.ip,
      userAgent: requestMeta.userAgent,
      metodo: requestMeta.metodo,
      ruta: requestMeta.ruta,
      metadata: { accion, ...metadata },
    })
    .catch(() => {});
}

/** True si el usuario puede ver/operar solicitudes de terceros (staff/admin). */
function puedeVerTodas(session: { permissions: string[] }): boolean {
  return (
    session.permissions.includes(PERMISSIONS.SOLICITUDES_GESTION) ||
    session.permissions.includes(PERMISSIONS.SOLICITUDES_NOTIFY) ||
    session.permissions.includes(PERMISSIONS.ADMIN_FULL)
  );
}

type SolicitudConDd = SolicitudRow & { ddEstado?: SolicitudDdEstadoDTO };

/** Calcula el estado DD de las filas que se devuelven al cliente. */
async function evaluarDdSolicitudes(
  rows: SolicitudRow[],
  eventoId: string,
): Promise<SolicitudConDd[]> {
  return Promise.all(
    rows.map(async (row) => {
      try {
        const evaluacion = await services.debidaDiligencia.evaluacionDeUsuario(
          row.email,
          eventoId,
          row.empresa,
        );
        return { ...row, ddEstado: mapDdEvaluacionSolicitudToDTO(row.id, evaluacion) };
      } catch {
        return row;
      }
    }),
  );
}

export const solicitudesController = {
  async listar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const url = new URL(request.url);
    const esAdmin = session.permissions.includes(PERMISSIONS.ADMIN_FULL);
    const empresaIdRaw = url.searchParams.get("empresaId") ?? undefined;
    /* Solo admin puede consultar la bandeja completa de otra empresa. */
    if (empresaIdRaw && !esAdmin) {
      return error(API_ERROR_CODES.FORBIDDEN, "Ver como requiere permisos de administrador", 403);
    }
    const empresaId = esAdmin ? empresaIdRaw : undefined;
    const parsed = solicitudesListarSchema.parse({
      eventoId: url.searchParams.get("eventoId") ?? "",
      page: url.searchParams.get("page") ?? "1",
      per_page: url.searchParams.get("per_page") ?? "10",
      search: url.searchParams.get("search") ?? undefined,
      estado: url.searchParams.get("estado") ?? undefined,
      dd: url.searchParams.get("dd") ?? undefined,
      empresa: url.searchParams.get("empresa") ?? undefined,
      empresaId,
      standCode: url.searchParams.get("standCode") ?? undefined,
      pais: url.searchParams.get("pais") ?? undefined,
      areaPendiente: url.searchParams.get("areaPendiente") ?? undefined,
      sgc: url.searchParams.get("sgc") ?? undefined,
      contrato: url.searchParams.get("contrato") ?? undefined,
      tipo: url.searchParams.get("tipo") ?? undefined,
      docsObservados: url.searchParams.get("docsObservados") ?? undefined,
      observadoPor: url.searchParams.get("observadoPor") ?? undefined,
      desde: url.searchParams.get("desde") ?? undefined,
      hasta: url.searchParams.get("hasta") ?? undefined,
      orden: url.searchParams.get("orden") ?? undefined,
      moneda: url.searchParams.get("moneda") ?? undefined,
      etapa: url.searchParams.get("etapa") ?? undefined,
    });
    /* Bandeja por tipo: el personal solo lista los tipos para los que tiene permiso; el titular ve las suyas. */
    const bandeja = puedeVerTodas(session)
      ? resolverBandejaDeListado(session.permissions, parsed.tipo as SolicitudesFiltroTipo | undefined)
      : { tipo: parsed.tipo as SolicitudesFiltroTipo | undefined, denegado: false };
    if (bandeja.denegado) return respuestaSinAccesoABandeja();
    /* Scoping de dueno: el cliente solo ve sus solicitudes; el staff puede filtrar. */
    const userId = puedeVerTodas(session)
      ? (empresaId ? undefined : (url.searchParams.get("userId") ?? undefined))
      : session.sub;
    if (empresaId) {
      const requestMeta = requestMetadata(request);
      exigirLimiteVerComo(
        session.sub,
        requestMeta.ip,
        VER_COMO.ACCION_VER_SOLICITUDES,
        VER_COMO.LIMITE_ACCESOS,
      );
      const empresa = await services.empresas.obtener(empresaId);
      await auditarVerComo(
        request,
        session,
        VER_COMO.ACCION_VER_SOLICITUDES,
        `Consultó las solicitudes de ${empresa.razonSocial} (${empresa.ruc}) en Ver como.`,
        {
          empresaId: empresa.id,
          ruc: empresa.ruc,
          razonSocial: empresa.razonSocial,
          page: parsed.page,
          perPage: parsed.per_page,
          search: parsed.search ?? null,
          estado: parsed.estado ?? null,
          dd: parsed.dd ?? null,
          empresa: parsed.empresa ?? null,
          standCode: parsed.standCode ?? null,
          pais: parsed.pais ?? null,
          areaPendiente: parsed.areaPendiente ?? null,
          sgc: parsed.sgc ?? null,
          contrato: parsed.contrato ?? null,
          docsObservados: parsed.docsObservados === "true",
          observadoPor: parsed.observadoPor ?? null,
          desde: parsed.desde ?? null,
          hasta: parsed.hasta ?? null,
          orden: parsed.orden,
        },
      );
    }
    const baseParams = {
      eventoId: parsed.eventoId,
      search: parsed.search,
      userId,
      estado: parsed.estado,
      empresa: parsed.empresa,
      empresaId: parsed.empresaId,
      standCode: parsed.standCode,
      pais: parsed.pais,
      areaPendiente: parsed.areaPendiente,
      sgc: parsed.sgc as SolicitudesFiltroSgc | undefined,
      contrato: parsed.contrato as SolicitudesFiltroContrato | undefined,
      docsObservados: parsed.docsObservados === "true",
      observadoPor: parsed.observadoPor,
      tipo: bandeja.tipo,
      desde: parsed.desde,
      hasta: parsed.hasta,
      orden: parsed.orden as SolicitudesOrden,
      moneda: parsed.moneda,
    };

    /* Filtros calculados (DD y etapa): se recorre la bandeja completa y se pagina en memoria. */
    if (parsed.dd || parsed.etapa) {
      let filas = await services.solicitudes.listarTodas(baseParams);
      if (parsed.etapa) filas = filas.filter((row) => etapaSeguimientoSolicitud(row) === parsed.etapa);
      const start = (parsed.page - 1) * parsed.per_page;
      let data: SolicitudConDd[];
      let total: number;
      if (parsed.dd) {
        const evaluated = await evaluarDdSolicitudes(filas, parsed.eventoId);
        const filtered = evaluated.filter((row) => {
          const apta = ddUtils.aptitudSolicitud(row.ddEstado) === SOLICITUDES_DD_APTITUD.APTO;
          return parsed.dd === SOLICITUDES_FILTRO_DD.APTAS ? apta : !apta;
        });
        total = filtered.length;
        data = filtered.slice(start, start + parsed.per_page);
      } else {
        total = filas.length;
        data = await evaluarDdSolicitudes(filas.slice(start, start + parsed.per_page), parsed.eventoId);
      }
      const response = success({
        data,
        total,
        page: parsed.page,
        perPage: parsed.per_page,
        totalPages: Math.ceil(total / parsed.per_page),
      });
      if (empresaId) response.headers.set("Cache-Control", "no-store");
      return response;
    }

    const result = await services.solicitudes.listar({
      ...baseParams,
      page: parsed.page,
      perPage: parsed.per_page,
    });
    const data = await evaluarDdSolicitudes(result.data, parsed.eventoId);

    /* La regeneracion del contrato tarda (DOCX/PDF). Se agenda despues de
     * enviar la bandeja para no bloquearla; el listado ya muestra la
     * observacion y el siguiente refresh vera el contrato corregido. */
    const contratosPendientes = result.data
      .filter(
        (row) =>
          (row.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
            row.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED) &&
          tieneObservacionSgcContrato(row),
      )
      .slice(0, 5);
    if (contratosPendientes.length > 0) {
      after(async () => {
        for (const row of contratosPendientes) {
          await services.sgc.consultarExpediente(row.id).catch(() => null);
        }
      });
    }

    const response = success({ ...result, data });
    if (empresaId) response.headers.set("Cache-Control", "no-store");
    return response;
  },

  /** Vista Estadisticas de la bandeja: solicitudes activas por etapa (solo personal con acceso a la bandeja). */
  async estadisticas(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (!puedeVerTodas(session)) return error(API_ERROR_CODES.FORBIDDEN, "Sin permisos", 403);

    const url = new URL(request.url);
    const { eventoId, tipo, moneda } = solicitudesEstadisticasSchema.parse({
      eventoId: url.searchParams.get("eventoId") ?? "",
      tipo: url.searchParams.get("tipo") ?? undefined,
      moneda: url.searchParams.get("moneda") ?? undefined,
    });
    const bandeja = resolverBandejaDeListado(session.permissions, tipo as SolicitudesFiltroTipo | undefined);
    if (bandeja.denegado) return respuestaSinAccesoABandeja();
    const data = await services.solicitudes.estadisticasEtapas({ eventoId, tipo: bandeja.tipo, moneda });
    return success(data);
  },

  async paisesConteo(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (!puedeVerTodas(session)) return success({ data: [] });

    const url = new URL(request.url);
    const { eventoId, tipo } = solicitudesPaisesSchema.parse({
      eventoId: url.searchParams.get("eventoId") ?? "",
      tipo: url.searchParams.get("tipo") ?? undefined,
    });
    const bandeja = resolverBandejaDeListado(session.permissions, tipo as SolicitudesFiltroTipo | undefined);
    if (bandeja.denegado) return respuestaSinAccesoABandeja();
    const data = await services.solicitudes.paisesConteo({ eventoId, tipo: bandeja.tipo });
    return success({ data });
  },

  async detalle(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const url = new URL(request.url);
    const { id } = solicitudesDetalleSchema.parse({ id: url.searchParams.get("id") ?? "" });
    const row = await services.solicitudes.detalle(id);
    if (!row) return error(API_ERROR_CODES.NOT_FOUND, "Solicitud no encontrada", 404);
    if (!puedeVerTodas(session) && row.userId && row.userId !== session.sub) {
      return error(API_ERROR_CODES.FORBIDDEN, "No puedes ver solicitudes de otro usuario", 403);
    }
    if (sinAccesoABandeja(session, row)) return respuestaSinAccesoABandeja();
    return success(row);
  },

  /** El cliente titular (o staff) obtiene el enlace temporal del contrato firmado en el SGC. */
  async contratoSgc(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const url = new URL(request.url);
    const { id } = solicitudesDetalleSchema.parse({ id: url.searchParams.get("id") ?? "" });
    const row = await services.solicitudes.detalle(id);
    if (!row) return error(API_ERROR_CODES.NOT_FOUND, "Solicitud no encontrada", 404);
    if (!puedeVerTodas(session) && (!row.userId || row.userId !== session.sub)) {
      return error(API_ERROR_CODES.FORBIDDEN, "No puedes ver solicitudes de otro usuario", 403);
    }
    if (sinAccesoABandeja(session, row)) return respuestaSinAccesoABandeja();
    if (!sgcAprobado(row.sgcLifecycleStatus)) {
      return error(API_ERROR_CODES.NOT_FOUND, MENSAJE_CONTRATO_FIRMADO_NO_DISPONIBLE, 404);
    }

    /* Entrega el PDF (el enlace del SGC se resuelve en el servidor al momento del clic). */
    return respuestaContratoFirmadoSgc(id);
  },

  /** Expediente del SGC vinculado a una solicitud de auspicios (consulta en vivo al SGC; solo personal). */
  async sgcVinculo(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (!puedeVerTodas(session)) return error(API_ERROR_CODES.FORBIDDEN, "Sin permiso", 403);
    const url = new URL(request.url);
    const { solicitudId } = sgcExpedienteVinculadoSchema.parse({ solicitudId: url.searchParams.get("solicitudId") ?? "" });
    const sinAcceso = await exigirAccesoABandejaPorId(session, solicitudId);
    if (sinAcceso) return sinAcceso;
    const result: ExpedienteSgcVinculadoDTO = await services.sgcVinculo.expedienteVinculado(solicitudId);
    return success(result);
  },

  /** Enlace de descarga de un documento del expediente del SGC vinculado (solo personal). */
  async sgcVinculoDocumento(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (!puedeVerTodas(session)) return error(API_ERROR_CODES.FORBIDDEN, "Sin permiso", 403);
    const url = new URL(request.url);
    const { solicitudId, versionId } = sgcDocumentoVinculadoSchema.parse({
      solicitudId: url.searchParams.get("solicitudId") ?? "",
      versionId: url.searchParams.get("versionId") ?? "",
    });
    const sinAcceso = await exigirAccesoABandejaPorId(session, solicitudId);
    if (sinAcceso) return sinAcceso;
    const { url: enlace } = await services.sgcVinculo.urlDocumentoVinculado(solicitudId, versionId);
    return success({ url: enlace });
  },

  /** Estado de DD de la empresa de la solicitud (para bloquear su revision). */
  async ddEstado(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const url = new URL(request.url);
    const { id } = solicitudesDetalleSchema.parse({ id: url.searchParams.get("id") ?? "" });
    const row = await services.solicitudes.detalle(id);
    if (!row) return error(API_ERROR_CODES.NOT_FOUND, "Solicitud no encontrada", 404);
    if (!puedeVerTodas(session) && row.userId && row.userId !== session.sub) {
      return error(API_ERROR_CODES.FORBIDDEN, "No puedes ver solicitudes de otro usuario", 403);
    }
    if (sinAccesoABandeja(session, row)) return respuestaSinAccesoABandeja();
    if (!session.eventoId) {
      return error(API_ERROR_CODES.VALIDATION, "Selecciona un evento activo para continuar", 400);
    }

    const evaluacion = await services.debidaDiligencia.evaluacionDeUsuario(
      row.email,
      session.eventoId,
      row.empresa,
    );
    return success(mapDdEvaluacionSolicitudToDTO(row.id, evaluacion));
  },

  async revisar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const body = solicitudesRevisarSchema.parse(await request.json());

    /* Permiso por area (el admin pasa por admin:full) - validacion en el borde HTTP. */
    const permisoArea = REVISION_AREA_PERMISSIONS[body.area as keyof typeof REVISION_AREA_PERMISSIONS];
    if (!permisoArea) return error(API_ERROR_CODES.VALIDATION, "Area desconocida", 400);
    if (!session.permissions.includes(permisoArea) && !session.permissions.includes(PERMISSIONS.ADMIN_FULL)) {
      return error(API_ERROR_CODES.FORBIDDEN, "Sin permiso para revisar esta area", 403);
    }

    /* Bloqueo de negocio: sin DD APTA y vigente no se puede revisar la solicitud. */
    const solicitud = await services.solicitudes.detalle(body.solicitudId);
    if (!solicitud) return error(API_ERROR_CODES.NOT_FOUND, "Solicitud no encontrada", 404);
    if (sinAccesoABandeja(session, solicitud)) return respuestaSinAccesoABandeja();
    if (!session.eventoId) {
      return error(API_ERROR_CODES.VALIDATION, "Selecciona un evento activo para continuar", 400);
    }
    const evaluacionDd = await services.debidaDiligencia.evaluacionDeUsuario(
      solicitud.email,
      session.eventoId,
      solicitud.empresa,
    );
    /* Bypass exclusivo de administradores (admin:full): pueden revisar sin DD APTA. */
    const ddBypassAdmin = !evaluacionDd.aptoParaContratar && session.permissions.includes(PERMISSIONS.ADMIN_FULL);
    const esReservaEmpresa = esSolicitudAdministrativa(solicitud.tipo);
    if (!esReservaEmpresa && !evaluacionDd.aptoParaContratar && !ddBypassAdmin) {
      return error(API_ERROR_CODES.CONFLICT, SOLICITUDES_DD_MENSAJES.NO_APTA, 409);
    }

    const revision = await services.solicitudes.revisar({ ...body, reviewerEmail: session.email });
    await auditarOperacion(
      request,
      session,
      "revisar",
      body.solicitudId,
      `Revisión de ${body.area}: ${body.estado}`,
      { area: body.area, estado: body.estado, revisionId: revision.id, ...(ddBypassAdmin ? { ddBypass: true } : {}) },
    );
    return success(revision);
  },

  /** POST /api/solicitudes/reenviar-observacion — el cliente reenvia tras observar documentos. */
  async reenviarObservacion(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const parsed = solicitudesReenviarObservacionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    await services.solicitudes.reenviarObservacion(parsed.data.solicitudId, session.sub, session.email);
    await auditarOperacion(
      request,
      session,
      "reenviar-observacion",
      parsed.data.solicitudId,
      "El cliente reenvió la solicitud tras una observación",
    );
    return success({ ok: true });
  },

  /** @request SolicitudesNotificarRequestDTO */
  async notificar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const parsed = solicitudesNotificarSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }

    /* El idioma del destinatario se resuelve via servicio de auth; la autorizacion
       y el envio los decide la capa de aplicacion. */
    const sinAcceso = await exigirAccesoABandejaPorId(session, parsed.data.solicitudId);
    if (sinAcceso) return sinAcceso;
    const idioma = await services.auth.resolverIdiomaUsuario(parsed.data.to);
    await services.solicitudes.notificarCliente({ ...parsed.data, idioma }, session);
    await auditarOperacion(
      request,
      session,
      "notificar",
      parsed.data.solicitudId,
      "Se notificó al cliente",
      { to: parsed.data.to, modo: parsed.data.modo },
    );
    return success({ ok: true });
  },

  /** El cliente (o staff) cambia USD/PEN antes de que exista cobranza. */
  async cambiarMoneda(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const parsed = solicitudesCambiarMonedaSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }

    const sinAcceso = await exigirAccesoABandejaPorId(session, parsed.data.solicitudId);
    if (sinAcceso) return sinAcceso;

    const resultado = await services.solicitudes.cambiarMoneda({
      ...parsed.data,
      userSub: session.sub,
      userPermissions: session.permissions,
      actor: session.email,
    });
    await auditarOperacion(
      request,
      session,
      "cambiar-moneda",
      parsed.data.solicitudId,
      `Cambio de moneda a ${resultado.moneda}`,
      { moneda: resultado.moneda, tipoCambio: resultado.tipoCambio },
    );
    return success(resultado);
  },

  async modificar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const raw = await request.json() as { solicitudId: string; documentos?: string[] };
    if (!raw.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    const detalle = await services.solicitudes.detalle(raw.solicitudId);
    if (!detalle) return error(API_ERROR_CODES.NOT_FOUND, "Solicitud no encontrada", 404);
    if (detalle.userId && detalle.userId !== session.sub && !session.permissions.includes(PERMISSIONS.ADMIN_FULL)) {
      return error(API_ERROR_CODES.FORBIDDEN, "No puedes modificar solicitudes de otro usuario", 403);
    }
    if (!areasRevisionLocal(detalle.revisiones, { sgcEnabled: isSgcEnabled() }).every((area) => detalle.revisiones.find((r) => r.area === area)?.estado !== RESULTADOS_APROBACION.PENDIENTE)) {
      return error(API_ERROR_CODES.CONFLICT, "La solicitud aun esta en revision", 409);
    }
    for (const rev of detalle.revisiones) {
      await services.solicitudes.revisar({ solicitudId: raw.solicitudId, area: rev.area, estado: RESULTADOS_APROBACION.PENDIENTE, comentario: undefined, reviewerEmail: session.email });
    }
    await auditarOperacion(request, session, "modificar", raw.solicitudId, "Se reabrió la solicitud para modificación");
    return success({ ok: true });
  },

  async reevaluar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const raw = await request.json() as { solicitudId: string; motivo?: string; documentos?: string[] };
    if (!raw.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    /* Solo el titular (o admin) puede pedir la re-evaluacion de su solicitud. */
    const detalle = await services.solicitudes.detalle(raw.solicitudId);
    if (!detalle) return error(API_ERROR_CODES.NOT_FOUND, "Solicitud no encontrada", 404);
    if (detalle.userId !== session.sub && !session.permissions.includes(PERMISSIONS.ADMIN_FULL)) {
      return error(API_ERROR_CODES.FORBIDDEN, "No puedes re-evaluar solicitudes de otro usuario", 403);
    }

    if (await services.solicitudes.repo.tieneReevaluacionPendiente(raw.solicitudId)) {
      return error(API_ERROR_CODES.CONFLICT, "Ya existe una solicitud de re-evaluacion pendiente", 409);
    }
    const created = await services.solicitudes.repo.crearReevaluacion(
      raw.solicitudId, ESTADOS_REEVALUACION.PENDIENTE, raw.motivo ?? null, raw.documentos ?? [], session.email,
    );
    await auditarOperacion(request, session, "reevaluar", raw.solicitudId, "Se solicitó una reevaluación", { reevaluacionId: created.id });
    return success(created);
  },

  async atenderReevaluacion(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (!session.permissions.includes(PERMISSIONS.SOLICITUDES_NOTIFY) && !session.permissions.includes(PERMISSIONS.ADMIN_FULL)) {
      return error(API_ERROR_CODES.FORBIDDEN, "Sin permisos", 403);
    }
    const raw = await request.json() as { reevaluacionId: string; accion: "aprobar" | "rechazar" };
    if (!raw.reevaluacionId || !raw.accion) return error(API_ERROR_CODES.VALIDATION, "reevaluacionId y accion requeridos", 400);

    if (raw.accion === "aprobar") {
      await services.solicitudes.repo.atenderReevaluacionAprobacion(raw.reevaluacionId, session.email);
    } else {
      await services.solicitudes.repo.atenderReevaluacionRechazo(raw.reevaluacionId, session.email);
    }
    await auditarEntidad(request, session, `reevaluacion:${raw.reevaluacionId}`, "atender-reevaluacion", `Reevaluación ${raw.accion}`, { accion: raw.accion });
    return success({ ok: true });
  },

  async darDeBaja(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (!session.permissions.includes(PERMISSIONS.ADMIN_FULL) && !session.permissions.includes(PERMISSIONS.SOLICITUDES_NOTIFY)) {
      return error(API_ERROR_CODES.FORBIDDEN, "Sin permisos", 403);
    }
    const raw = await request.json() as { solicitudId: string };
    if (!raw.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);
    const sinAcceso = await exigirAccesoABandejaPorId(session, raw.solicitudId);
    if (sinAcceso) return sinAcceso;
    await services.solicitudes.repo.darDeBajaSolicitud(raw.solicitudId, session.email);
    await auditarOperacion(request, session, "baja", raw.solicitudId, "Se dio de baja la solicitud");
    return success({ ok: true });
  },

  async ordenPago(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (
      !session.permissions.includes(PERMISSIONS.FACTURACION_VIEW) &&
      !session.permissions.includes(PERMISSIONS.SOLICITUDES_NOTIFY) &&
      !session.permissions.includes(PERMISSIONS.ADMIN_FULL)
    ) {
      return error(API_ERROR_CODES.FORBIDDEN, "Sin permiso para generar la orden de pago", 403);
    }
    const raw = await request.json() as { solicitudId: string };
    if (!raw.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);
    const sinAcceso = await exigirAccesoABandejaPorId(session, raw.solicitudId);
    if (sinAcceso) return sinAcceso;
    await services.solicitudes.repo.marcarOrdenPago(raw.solicitudId);
    const detalle = await services.solicitudes.repo.detalle(raw.solicitudId);
    const plan = detalle?.planCuotas ?? null;
    const cuotas = plan?.cuotas ?? [];
    await auditarOperacion(request, session, "orden-pago", raw.solicitudId, "Se generó la orden de pago", {
      montoTotal: cuotas.length > 0 ? sumarMontos(cuotas) : null,
      moneda: plan?.moneda ?? detalle?.moneda ?? null,
      tipoCambio: plan?.tipoCambio ?? detalle?.tipoCambio ?? null,
      descuentoPorcentaje: plan?.descuentoPorcentaje ?? 0,
      descuentoTipo: plan?.descuentoTipo ?? "porcentaje",
      descuentoValor: plan?.descuentoValor ?? plan?.descuentoPorcentaje ?? 0,
      netoLista: plan?.netoLista ?? null,
      descuentoMonto: plan?.descuentoMonto ?? null,
      netoDescontado: plan?.netoDescontado ?? null,
      igv: plan?.igv ?? null,
      total: plan?.total ?? null,
      cuotas: cuotas.map((cuota) => ({
        numero: cuota.numero,
        porcentaje: cuota.porcentaje,
        monto: cuota.monto,
        fechaVencimiento: cuota.fechaVencimiento,
      })),
    });
    return success({ ok: true });
  },

  /**
   * Facturacion anticipada (alquiler regular): pasa una o varias solicitudes a Facturacion antes de que el
   * SGC apruebe el contrato. La revision legal sigue en el SGC; las cuotas se facturan en el SIE sin esperarlo.
   * @request FacturacionAnticipadaRequestDTO
   */
  async facturacionAnticipada(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (
      !session.permissions.includes(PERMISSIONS.FACTURACION_VIEW) &&
      !session.permissions.includes(PERMISSIONS.SOLICITUDES_NOTIFY) &&
      !session.permissions.includes(PERMISSIONS.ADMIN_FULL)
    ) {
      return error(API_ERROR_CODES.FORBIDDEN, "Sin permiso para pasar solicitudes a Facturación", 403);
    }
    const eventoId = session.eventoId;
    if (!eventoId) return error(API_ERROR_CODES.VALIDATION, "Selecciona un evento activo para continuar", 400);
    const dto: FacturacionAnticipadaRequestDTO = solicitudesFacturacionAnticipadaSchema.parse(await request.json());
    for (const solicitudId of dto.solicitudIds) {
      const sinAcceso = await exigirAccesoABandejaPorId(session, solicitudId);
      if (sinAcceso) return sinAcceso;
    }

    /* DD APTA obligatoria para todos (sin bypass de administradores): entra a cobranza antes del SGC. */
    const resultados = await services.solicitudes.pasarAFacturacionAnticipadaLote({
      solicitudIds: dto.solicitudIds,
      actor: session.email,
      ddApto: async (detalle) =>
        (await services.debidaDiligencia.evaluacionDeUsuario(detalle.email, eventoId, detalle.empresa)).aptoParaContratar,
    });
    for (const resultado of resultados) {
      if (!resultado.ok) continue;
      await auditarOperacion(
        request,
        session,
        "facturacion-anticipada",
        resultado.solicitudId,
        "Pasó la solicitud a Facturación antes de la aprobación del SGC",
      );
    }
    const result: FacturacionAnticipadaResultDTO = {
      exitosas: resultados.filter((resultado) => resultado.ok).length,
      fallidas: resultados.filter((resultado) => !resultado.ok).length,
      resultados,
    };
    return success(result);
  },

  async historial(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const gessStandId = new URL(request.url).searchParams.get("id");
    if (!gessStandId) return error(API_ERROR_CODES.VALIDATION, "id requerido", 400);

    /* Scoping de dueno: el cliente solo ve el historial de sus solicitudes. */
    if (!puedeVerTodas(session)) {
      const solicitud = await services.solicitudes.detalle(gessStandId);
      if (solicitud && solicitud.userId && solicitud.userId !== session.sub) {
        return error(API_ERROR_CODES.FORBIDDEN, "No puedes ver el historial de otro usuario", 403);
      }
    }
    const sinAcceso = await exigirAccesoABandejaPorId(session, gessStandId);
    if (sinAcceso) return sinAcceso;

    const { revisiones, historial, sgcEventos } = await services.solicitudes.repo.obtenerHistorial(gessStandId);

    const items: {
      fecha: string;
      area: string;
      accion: string;
      detalle: string;
      usuario: string | null;
      esActual: boolean;
      /** Documentos del evento con enlace (adendas de un cambio de cuotas). */
      documentos?: Array<{ etiqueta: string; nombre: string; url: string }>;
    }[] = [];

    for (const h of historial) {
      const label = REVISION_AREA_LABELS[h.area as keyof typeof REVISION_AREA_LABELS] ?? h.area;
      const esReevaluacion = h.motivo.includes("re-evaluacion");
      const esCambioEstado = h.motivo.startsWith("cambio a ");
      const esActualizacion = h.motivo === "actualizo justificacion";

      let accion: string;
      let estadoPrevio: string;
      let estadoNuevo: string;
      let justificacion: string;

      if (esReevaluacion) {
        accion = "Aprobacion de re-evaluacion"; estadoPrevio = h.estadoAnterior; estadoNuevo = ESTADOS_REVISION.PENDIENTE; justificacion = h.comentarioAnterior ?? "";
      } else if (esCambioEstado) {
        accion = "Cambio de estado"; estadoPrevio = h.estadoAnterior; estadoNuevo = h.motivo.replace("cambio a ", ""); justificacion = h.comentarioAnterior ?? "";
      } else if (esActualizacion) {
        accion = "Actualizo justificacion"; estadoPrevio = h.estadoAnterior; estadoNuevo = h.estadoAnterior; justificacion = h.comentarioAnterior ?? "";
      } else {
        accion = h.motivo; estadoPrevio = h.estadoAnterior; estadoNuevo = h.estadoAnterior; justificacion = h.comentarioAnterior ?? "";
      }
      items.push({ fecha: h.createdAt.toISOString(), area: label, accion, detalle: `Estado: ${estadoPrevio} → ${estadoNuevo}${justificacion ? `\nJustificacion: "${justificacion}"` : ""}`, usuario: h.createdBy, esActual: false });
    }

    for (const r of revisiones) {
      const label = REVISION_AREA_LABELS[r.area as keyof typeof REVISION_AREA_LABELS] ?? r.area;
      const estadoLabel = r.estado === ESTADOS_REVISION.APROBADO ? "Aprobado" : r.estado === ESTADOS_REVISION.RECHAZADO ? "Rechazado" : r.estado === ESTADOS_REVISION.PENDIENTE ? "Pendiente" : r.estado;
      items.push({ fecha: r.updatedAt.toISOString(), area: label, accion: "Estado actual", detalle: `Estado: ${estadoLabel}${r.comentario ? `\nJustificacion: "${r.comentario}"` : ""}`, usuario: r.updatedBy, esActual: true });
    }

    const sgcLabels: Record<string, string> = {
      "workflow.started": "Enviado al SGC",
      "workflow.advanced": "SGC avanzó el trámite",
      "workflow.returned": "SGC devolvió el trámite",
      "workflow.approved": "SGC aprobó el trámite",
      "workflow.rejected": "SGC rechazó el trámite",
      "contract.closed": "SGC cerró el contrato",
      "workflow.completed": "SGC finalizó el trámite",
      cierre_contrato_firmado: "Expediente cerrado con contrato firmado",
      subsanacion_declarada: "Subsanación declarada",
      subsanacion_reenviada: "Subsanación reenviada al SGC",
    };
    for (const e of sgcEventos) {
      items.push({
        fecha: e.createdAt.toISOString(),
        area: "Legal (SGC)",
        accion: sgcLabels[e.tipo] ?? "Evento SGC",
        detalle: e.detalle,
        usuario: e.actor,
        esActual: false,
      });
    }

    /* Cambios del cronograma de cuotas (solo personal interno), en Solicitudes y en Facturacion: la version anterior y lo que cambio. */
    if (puedeVerTodas(session)) {
      const [enSolicitudes, enFacturacion] = await Promise.all([
        services.editarCuotasSolicitud.versiones(gessStandId).catch(() => []),
        services.editarCuotasFacturacion.versionesDeSolicitud(gessStandId).catch(() => []),
      ]);
      const versiones = [
        ...enSolicitudes.map((v) => ({ ...v, area: "Solicitudes" })),
        ...enFacturacion.map((v) => ({ ...v, area: "Facturación" })),
      ];
      for (const v of versiones) {
        items.push({
          fecha: v.createdAt,
          area: v.area,
          accion: `Cambio de cuotas (versión ${v.version} → ${v.versionNueva})`,
          detalle: [
            `Motivo: "${v.motivo}"`,
            `Cambios: ${v.cambios.join("; ") || "—"}`,
            `Versión ${v.version} (anterior): ${resumenCronograma(v.cuotasAnteriores)}`,
            `Versión ${v.versionNueva}: ${resumenCronograma(v.cuotasNuevas)}`,
          ].join("\n"),
          usuario: v.createdBy,
          esActual: false,
          documentos: v.documentos.map((d) => ({ etiqueta: TIPOS_DOCUMENTO_EDICION_CUOTAS_LABELS[d.tipo] ?? d.tipo, nombre: d.nombre, url: d.url })),
        });
      }
    }

    items.sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());
    return success(items);
  },

  /** Editor de cuotas de una solicitud regular: cronograma vigente, si se puede editar e historial (GET ?id=). */
  async edicionCuotas(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const { id } = solicitudesDetalleSchema.parse({ id: new URL(request.url).searchParams.get("id") ?? "" });
    const sinAcceso = await exigirAccesoABandejaPorId(session, id);
    if (sinAcceso) return sinAcceso;

    const result: EdicionCuotasSolicitudResponseDTO = await services.editarCuotasSolicitud.obtener(id, {
      sub: session.sub,
      email: session.email ?? null,
      permisos: session.permissions,
    });
    return success(result);
  },

  /** @request EditarCuotasSolicitudRequestDTO — cambia las cuotas antes de la aprobacion del Asociado y regenera el contrato. */
  async editarCuotas(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const parsed = solicitudesEditarCuotasSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    const dto: EditarCuotasSolicitudRequestDTO = parsed.data;
    const sinAcceso = await exigirAccesoABandejaPorId(session, dto.solicitudId);
    if (sinAcceso) return sinAcceso;

    const result: EditarCuotasSolicitudResponseDTO = await services.editarCuotasSolicitud.aplicar(dto, {
      sub: session.sub,
      email: session.email ?? null,
      permisos: session.permissions,
    });
    await auditarOperacion(
      request,
      session,
      "editar-cuotas",
      dto.solicitudId,
      `Cambió las cuotas de la solicitud (versión ${result.versionVigente})`,
      { ...result, motivo: dto.motivo },
    );
    return success(result);
  },

  /** @request CerrarSgcRequestDTO — cierra el expediente del SGC con el contrato firmado (solo regulares). Sin deshacer. */
  async cerrarSgc(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const parsed = solicitudesCerrarSgcSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, [...new Set(parsed.error.issues.map((i) => i.message))].join("; "), 400);
    }
    const dto: CerrarSgcRequestDTO = parsed.data;
    const sinAcceso = await exigirAccesoABandejaPorId(session, dto.solicitudId);
    if (sinAcceso) return sinAcceso;

    const result: CerrarSgcResponseDTO = await services.cerrarExpedienteSgc.cerrar(
      dto,
      { email: session.email, permisos: session.permissions },
      (detalle) => ddAptaParaContratar(detalle, session.eventoId),
    );
    await auditarOperacion(
      request,
      session,
      "cerrar-sgc",
      dto.solicitudId,
      "Cerró el expediente del SGC con el contrato firmado por el cliente y Gerencia",
      { ...result, archivoEnviado: dto.nombre },
    );
    return success(result);
  },

  /** Titular del contrato y empresas elegibles (caso especial; solo administrador). */
  async contratoTitular(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const url = new URL(request.url);
    const { id } = solicitudesDetalleSchema.parse({ id: url.searchParams.get("id") ?? "" });
    const sinAcceso = await exigirAccesoABandejaPorId(session, id);
    if (sinAcceso) return sinAcceso;

    const result: ContratoTitularDTO = await services.contrato.consultarTitular({
      solicitudId: id,
      userPermissions: session.permissions,
    });
    return success(result);
  },

  /** @request ContratoTitularRequestDTO — elige el titular del contrato y regenera el contrato del administrador. */
  async cambiarContratoTitular(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const dto: ContratoTitularRequestDTO = solicitudesContratoTitularSchema.parse(await request.json());
    const sinAcceso = await exigirAccesoABandejaPorId(session, dto.solicitudId);
    if (sinAcceso) return sinAcceso;

    const result: ContratoTitularCambioDTO = await services.contrato.cambiarTitular({
      ...dto,
      actor: session.email,
      userEmail: session.email,
      userSub: session.sub,
      userPermissions: session.permissions,
    });
    if (result.contrato) {
      await auditarOperacion(
        request,
        session,
        "contrato-titular",
        dto.solicitudId,
        `Cambió el titular del contrato a: ${CONTRATO_TITULAR_LABELS[dto.titular]}`,
        { titular: dto.titular, contrato: result.contrato.nombre },
      );
    }
    return success(result);
  },

  /** Habilita la firma del contrato posterior; no genera documento ni cambia el flujo. */
  async habilitarContrato(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const parsed = solicitudesHabilitarContratoSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }

  const puedeHabilitar =
    session.permissions.includes(PERMISSIONS.ADMIN_FULL) ||
    session.permissions.includes(PERMISSIONS.SOLICITUDES_UPLOAD) ||
    session.permissions.includes(PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO);
    if (!puedeHabilitar) {
      return error(API_ERROR_CODES.FORBIDDEN, "Sin permiso para habilitar el contrato", 403);
    }

    const sinAcceso = await exigirAccesoABandejaPorId(session, parsed.data.solicitudId);
    if (sinAcceso) return sinAcceso;

    await services.solicitudes.habilitarContrato(parsed.data.solicitudId);
    await auditarOperacion(
      request,
      session,
      "habilitar-contrato",
      parsed.data.solicitudId,
      "Habilito la firma del contrato posterior",
    );
    return success({ contratoHabilitado: true });
  },

  async uploadDocumento(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const parsed = uploadDocumentoSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const raw = parsed.data;
    const sinAcceso = await exigirAccesoABandejaPorId(session, raw.solicitudId);
    if (sinAcceso) return sinAcceso;

    const doc = await services.solicitudes.uploadDocumento({
      solicitudId: raw.solicitudId,
      url: raw.url,
      nombre: raw.nombre ?? raw.url.split("/").pop() ?? "documento",
      userSub: session.sub,
      userEmail: session.email,
      userPermissions: session.permissions,
      tipo: raw.tipo,
      requisito: raw.requisito ?? null,
      permitirAnexosIniciales: raw.permitirAnexosIniciales === true,
      firmaDigital: raw.firmaDigital === true,
      subirFirmaAsociado: raw.subirFirmaAsociado === true,
      firmadoCliente: raw.firmadoCliente === true,
      firmadoGerencia: raw.firmadoGerencia === true,
      /* Solo se consulta en una regular firmada por el cliente y Gerencia: DD APTA obligatoria (sin bypass). */
      ddApto: (detalle) => ddAptaParaContratar(detalle, session.eventoId),
      subirContratoAsociado: raw.subirContratoAsociado === true,
      subirAnexoAsociado: raw.subirAnexoAsociado === true,
      sgcObservationId: raw.sgcObservationId ?? null,
      sgcDocumentId: raw.sgcDocumentId ?? null,
      sgcTitle: raw.sgcTitle ?? null,
      sgcPieceId: raw.sgcPieceId ?? null,
    });
    await auditarOperacion(request, session, "upload-documento", raw.solicitudId, "Se adjuntó un documento", { tipo: raw.tipo ?? null, nombre: raw.nombre ?? null, subirFirmaAsociado: raw.subirFirmaAsociado === true, firmadoCliente: raw.firmadoCliente === true, firmadoGerencia: raw.firmadoGerencia === true, subirAnexoAsociado: raw.subirAnexoAsociado === true });
    return success(doc);
  },

  /** RF-08: guarda la URL de la imagen del recorte del pabellon (generada por el cliente). */
  async guardarRecortePlano(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const parsed = solicitudesRecortePlanoSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const sinAcceso = await exigirAccesoABandejaPorId(session, parsed.data.solicitudId);
    if (sinAcceso) return sinAcceso;
    await services.solicitudes.guardarRecortePlano({
      solicitudId: parsed.data.solicitudId,
      url: parsed.data.url,
      userSub: session.sub,
      userPermissions: session.permissions,
    });
    await auditarOperacion(request, session, "recorte-plano", parsed.data.solicitudId, "Se actualizó el recorte del plano");
    return success({ ok: true });
  },

  async eliminarDocumento(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const raw = await request.json() as { docId: string };
    if (!raw.docId) return error(API_ERROR_CODES.VALIDATION, "docId requerido", 400);
    const documento = await services.solicitudes.repo.findDocumento(raw.docId);
    const sinAcceso = documento ? await exigirAccesoABandejaPorId(session, documento.solicitudId) : null;
    if (sinAcceso) return sinAcceso;
    await services.solicitudes.eliminarDocumento({ docId: raw.docId, userSub: session.sub, userPermissions: session.permissions });
    if (documento) await auditarOperacion(request, session, "eliminar-documento", documento.solicitudId, "Se eliminó un documento", { docId: raw.docId });
    return success({ ok: true });
  },
};
