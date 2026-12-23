import { esSolicitudAdministrativa } from "@/lib/shared/utils/tipo-solicitud";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { success, error } from "@/lib/server/api-response";
import { API_ERROR_CODES, VISTAS_FACTURACION, type VistaFacturacion } from "@/lib/shared/constants";
import { getSession } from "@/lib/server/auth";
import { services } from "@/lib/server/services";
import { respuestaContratoFirmadoSgc } from "@/lib/server/contrato-firmado-sgc";
import { RUTAS_CONTRATO_FIRMADO_SGC } from "@/lib/shared/constants";
import { facturacionRepo } from "@/infrastructure/persistence/facturacion-repository";
import { FacturacionEstadisticasApplicationService } from "@/application/facturacion/facturacion-estadisticas";
import { FacturacionPendientesApplicationService } from "@/application/facturacion/facturacion-pendientes";
import { construirExcelPendientesFacturacion } from "@/lib/server/facturacion-pendientes-excel";
import { actualizarDatosFacturacionSchema, adjuntarComprobanteFiscalSchema, correosCopiaSchema, editarCuotasSchema, documentosCuotaSchema, enviarRecordatoriosSchema, erroresSieQuerySchema } from "@/validators/facturacion.validator";
import { construirExcelErroresSie } from "@/lib/server/errores-sie-excel";
import { aErroresSieResponseDTO } from "@/lib/shared/mappers/errores-sie";
import type { RequisitosFacturacionInput } from "@/application/facturacion-iimp/solicitar-factura-service";
import type { ReservaIimpArchivoInput } from "@/domain/ports/reserva-iimp-client";
import type { ActualizarDatosFacturacionRequestDTO, AdjuntarComprobanteFiscalRequestDTO, EditarCuotasRequestDTO, EliminarFacturacionResponseDTO, EnviarRecordatoriosRequestDTO } from "@/types/dto/facturacion";

const service = services.facturacion;
const estadisticasService = new FacturacionEstadisticasApplicationService(facturacionRepo, services.facturacionProgramada);
const pendientesService = new FacturacionPendientesApplicationService(facturacionRepo);

const REGEX_DIA = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** Vista de Facturacion de la consulta (obligatoria); null si falta o no existe. */
function leerVista(searchParams: URLSearchParams): VistaFacturacion | null {
  const vista = searchParams.get("vista");
  return vista && (Object.values(VISTAS_FACTURACION) as string[]).includes(vista) ? (vista as VistaFacturacion) : null;
}

export const facturacionController = {
  async listar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") ?? "1");
    const perPage = parseInt(searchParams.get("per_page") ?? "10");
    const eventoId = searchParams.get("eventoId") ?? undefined;
    const estado = searchParams.get("estado") ?? undefined;
    const search = searchParams.get("search") ?? undefined;
    const tipo = searchParams.get("tipo") ?? undefined;
    const requerimiento = searchParams.get("requerimiento") ?? undefined;
    const vista = leerVista(searchParams);
    if (!vista) {
      return error(API_ERROR_CODES.VALIDATION, "vista requerida (regular | pabellones_internacionales | auspicios)", 400);
    }
    const resultado = await service.listar({ page, perPage, eventoId, estado, search, tipo, requerimiento, vista });
    /* Solicitudes internas: adjunta la solicitud de factura programada vigente (si existe). */
    const programadas = await services.facturacionProgramada.vigentes(
      resultado.data.filter((r) => esSolicitudAdministrativa(r.tipoSolicitud)).map((r) => r.solicitudId),
    );
    const data = resultado.data.map((r) => {
      const p = programadas.find((x) => x.solicitudId === r.solicitudId);
      return {
        ...r,
        programada: p
          ? { fechaProgramada: p.fechaProgramada, estado: p.estado, ultimoError: p.ultimoError, cuotaId: p.cuotaId }
          : null,
      };
    });
    return success({ ...resultado, data });
  },

  /** Estadisticas de una vista de Facturacion (agregados por moneda, calendario de cuotas, embudo, ranking). */
  async estadisticas(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const { searchParams } = new URL(request.url);
    const vista = leerVista(searchParams);
    if (!vista) return error(API_ERROR_CODES.VALIDATION, "vista requerida (regular | pabellones_internacionales | auspicios)", 400);
    const desde = searchParams.get("desde") ?? undefined;
    const hasta = searchParams.get("hasta") ?? undefined;
    if ((desde && !REGEX_DIA.test(desde)) || (hasta && !REGEX_DIA.test(hasta))) {
      return error(API_ERROR_CODES.VALIDATION, "desde/hasta deben ser fechas AAAA-MM-DD", 400);
    }
    const resultado = await estadisticasService.obtener({ vista, eventoId: searchParams.get("eventoId") ?? undefined, desde, hasta });
    return success(resultado);
  },

  /** Excel "Pendientes de facturar" de una vista (resumen por empresa, cuotas, proximas a vencer, sin orden de pago). */
  async exportarPendientes(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const { searchParams } = new URL(request.url);
    const vista = leerVista(searchParams);
    if (!vista) return error(API_ERROR_CODES.VALIDATION, "vista requerida (regular | pabellones_internacionales | auspicios)", 400);
    const desde = searchParams.get("desde") ?? undefined;
    const hasta = searchParams.get("hasta") ?? undefined;
    if ((desde && !REGEX_DIA.test(desde)) || (hasta && !REGEX_DIA.test(hasta))) {
      return error(API_ERROR_CODES.VALIDATION, "desde/hasta deben ser fechas AAAA-MM-DD", 400);
    }
    const data = await pendientesService.obtener({ vista, eventoId: searchParams.get("eventoId") ?? undefined, desde, hasta });
    const archivo = await construirExcelPendientesFacturacion(data);
    const fecha = data.generadoEn.toISOString().slice(0, 10);
    return new NextResponse(new Uint8Array(archivo), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="pendientes-facturar-${vista}-${fecha}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  },

  /** Pestaña "Errores SIE": cuotas con solicitudes de factura fallidas contra el SIE (bitacora), paginadas. */
  async erroresSie(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const query = erroresSieQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const resultado = await services.erroresSie.listar({ ...query, perPage: query.per_page });
    return success(aErroresSieResponseDTO(resultado));
  },

  /** Excel de la pestaña "Errores SIE" con los mismos filtros (hojas Cuotas, Intentos y Resumen). */
  async exportarErroresSie(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const query = erroresSieQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const reporte = await services.erroresSie.reporte(query);
    const archivo = await construirExcelErroresSie(reporte);
    return new NextResponse(new Uint8Array(archivo), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="errores-sie-${query.vista}-${reporte.desde}-a-${reporte.hasta}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  },

  async detalle(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return error(API_ERROR_CODES.VALIDATION, "id requerido", 400);
    const row = await service.detalle(id);
    if (!row) return error(API_ERROR_CODES.NOT_FOUND, "No encontrado", 404);
    return success(row);
  },

  /** Expediente de la solicitud (datos + documentos + contrato firmado del SGC). */
  async expediente(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const { searchParams } = new URL(request.url);
    const solicitudId = searchParams.get("solicitudId");
    if (!solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    const expediente = await service.expediente(solicitudId);
    /* Boton del contrato firmado: solo si el SGC lo aprobo (segun la BD, sin llamar al SGC). Apunta a
     * nuestra ruta, que pide el enlace al momento del clic (el del SGC vencia a los 60 s). */
    const disponible = await services.sgc.contratoFirmadoDisponible(solicitudId).catch(() => false);
    const contratoFirmadoSgc = disponible ? { url: RUTAS_CONTRATO_FIRMADO_SGC.FACTURACION(solicitudId) } : null;
    return success({ ...expediente, contratoFirmadoSgc });
  },

  /** Contrato firmado del SGC de la solicitud (PDF entregado por nuestro servidor). */
  async contratoFirmado(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const solicitudId = new URL(request.url).searchParams.get("solicitudId")?.trim();
    if (!solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);
    return respuestaContratoFirmadoSgc(solicitudId);
  },

  /** Registra la solicitud de factura en nombre del cliente (Facturacion). */
  async solicitarFactura(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarSolicitudFactura(session.permissions);
    const { cuotaId, archivos, requisitos, documentos, correosCopia } = (await request.json()) as {
      cuotaId: string;
      archivos?: unknown;
      requisitos?: RequisitosFacturacionInput | null;
      /** Stands y auspicios: lineas de la factura de la cuota, una por concepto (suman el monto de la cuota). */
      documentos?: unknown;
      /** Stands y auspicios: correos adicionales en copia (CC) del correo de la factura al cliente. */
      correosCopia?: unknown;
    };
    if (!cuotaId) return error(API_ERROR_CODES.VALIDATION, "cuotaId requerido", 400);
    const lista = Array.isArray(archivos) ? (archivos as ReservaIimpArchivoInput[]) : [];
    let docs: z.infer<typeof documentosCuotaSchema> | null = null;
    if (documentos !== undefined && documentos !== null) {
      const parsed = documentosCuotaSchema.safeParse(documentos);
      if (!parsed.success) return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
      docs = parsed.data;
    }
    let copias: string[] = [];
    if (correosCopia !== undefined && correosCopia !== null) {
      const parsed = correosCopiaSchema.safeParse(correosCopia);
      if (!parsed.success) return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
      copias = parsed.data;
    }
    return success(await services.solicitarFactura.solicitarComoStaff(cuotaId, lista, requisitos ?? null, { registradoPor: session.email }, docs, copias));
  },

  /** Programa la solicitud de factura (solicitudes internas): se guarda como tarea y la ejecuta el cron. */
  async programarFactura(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarSolicitudFactura(session.permissions);
    const { cuotaId, fechaProgramada, archivos, requisitos } = (await request.json()) as {
      cuotaId: string;
      fechaProgramada: string;
      archivos?: unknown;
      requisitos?: RequisitosFacturacionInput | null;
    };
    if (!cuotaId || !fechaProgramada) return error(API_ERROR_CODES.VALIDATION, "cuotaId y fechaProgramada requeridos", 400);
    const lista = Array.isArray(archivos) ? (archivos as ReservaIimpArchivoInput[]) : [];
    const tarea = await services.facturacionProgramada.programar(cuotaId, fechaProgramada, lista, requisitos ?? null, session.email ?? null);
    return success({ id: tarea.id, fechaProgramada: tarea.fechaProgramada, estado: tarea.estado });
  },

  /** Cancela la solicitud de factura programada de una solicitud. */
  async cancelarProgramada(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarSolicitudFactura(session.permissions);
    const { solicitudId } = (await request.json()) as { solicitudId?: string };
    if (!solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);
    await services.facturacionProgramada.cancelar(solicitudId);
    return success({ ok: true });
  },

  /** Completa los requisitos de una solicitud ya enviada (Facturacion actua en nombre del cliente). */
  async completarRequisitos(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const { cuotaId, archivos, requisitos } = (await request.json()) as {
      cuotaId: string;
      archivos?: unknown;
      requisitos?: RequisitosFacturacionInput | null;
    };
    if (!cuotaId) return error(API_ERROR_CODES.VALIDATION, "cuotaId requerido", 400);
    const lista = Array.isArray(archivos) ? (archivos as ReservaIimpArchivoInput[]) : [];
    await services.solicitarFactura.completarRequisitosComoStaff(cuotaId, lista, requisitos ?? null);
    return success({ ok: true });
  },

  /** Vista previa de "Actualizar datos": que cambiaria en la solicitud con la ficha vigente de su empresa (GET ?solicitudId=). */
  async datosActualizables(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const parsed = actualizarDatosFacturacionSchema.safeParse({ solicitudId: new URL(request.url).searchParams.get("solicitudId") ?? "" });
    if (!parsed.success) return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    return success(await services.actualizarDatosFacturacion.previsualizar(parsed.data.solicitudId));
  },

  /** Aplica "Actualizar datos": refresca los datos de facturacion de la solicitud desde la ficha de su empresa. */
  async actualizarDatos(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const parsed = actualizarDatosFacturacionSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    const body: ActualizarDatosFacturacionRequestDTO = parsed.data;
    return success(await services.actualizarDatosFacturacion.aplicar(body.solicitudId, session.email ?? null));
  },

  /** Editor de cuotas (lapiz de stands y auspicios): cronograma vigente, que cuotas estan fijas e historial (GET ?facturacionId=). */
  async edicionCuotas(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const facturacionId = new URL(request.url).searchParams.get("facturacionId")?.trim();
    if (!facturacionId) return error(API_ERROR_CODES.VALIDATION, "facturacionId requerido", 400);
    return success(await services.editarCuotasFacturacion.obtener(facturacionId));
  },

  /** Guarda el cronograma nuevo de cuotas: la version anterior queda en el historial de la solicitud. */
  async editarCuotas(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const parsed = editarCuotasSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    const body: EditarCuotasRequestDTO = parsed.data;
    return success(await services.editarCuotasFacturacion.aplicar(body, session.email ?? null));
  },

  /** Candidatos a recordatorio: sin solicitud de factura y con documentos declarados pendientes. */  async recordatorios(): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    return success(await services.recordatoriosFacturacion.listarCandidatos());
  },

  /** Envia los recordatorios seleccionados por correo (con enlace al manual del cliente). */
  async enviarRecordatorios(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const parsed = enviarRecordatoriosSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const body: EnviarRecordatoriosRequestDTO = parsed.data;
    return success(await services.recordatoriosFacturacion.enviar(body, session.email));
  },

  async agregarCuota(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const { facturacionId, monto, fechaVencimiento } = (await request.json()) as { facturacionId: string; monto: number; fechaVencimiento?: string | null };
    if (!facturacionId || !monto) return error(API_ERROR_CODES.VALIDATION, "facturacionId y monto requeridos", 400);
    await service.agregarCuota(facturacionId, monto, fechaVencimiento ?? null, session.email);
    return success({ ok: true });
  },

  /** Factura de una cuota: lo ya solicitado y el reparto por defecto por concepto (GET ?cuotaId=). */
  async divisionesCuota(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const cuotaId = new URL(request.url).searchParams.get("cuotaId");
    if (!cuotaId) return error(API_ERROR_CODES.VALIDATION, "cuotaId requerido", 400);
    return success(await service.facturaCuota(cuotaId));
  },

  async pagarCuota(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const { cuotaId, comprobante } = (await request.json()) as { cuotaId: string; comprobante?: string };
    if (!cuotaId) return error(API_ERROR_CODES.VALIDATION, "cuotaId requerido", 400);
    await service.pagarCuota(cuotaId, session.email, comprobante ?? null);
    return success({ ok: true });
  },

  /** Adjunta el comprobante fiscal (boleta/factura) de una cuota pagada y notifica al cliente. */
  async adjuntarComprobante(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const parsed = adjuntarComprobanteFiscalSchema.safeParse(await request.json());
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues.map((i) => i.message).join("; "), 400);
    }
    const body: AdjuntarComprobanteFiscalRequestDTO = parsed.data;
    await service.adjuntarComprobanteFiscal(
      body.cuotaId,
      { tipo: body.tipo, numero: body.numero, url: body.url },
      session.email,
    );
    return success({ ok: true });
  },

  async actualizar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const { id, ...data } = (await request.json()) as { id: string; tipo?: string; modoPago?: string };
    if (!id) return error(API_ERROR_CODES.VALIDATION, "id requerido", 400);
    await service.actualizar(id, data, session.email);
    return success({ ok: true });
  },

  async eliminar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return error(API_ERROR_CODES.VALIDATION, "id requerido", 400);
    const { solicitudLiberada } = await service.eliminar(id, session.email);
    const respuesta: EliminarFacturacionResponseDTO = { ok: true, solicitudLiberada };
    return success(respuesta);
  },

  async eliminarCuota(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    service.autorizarGestion(session.permissions);
    const { cuotaId } = (await request.json()) as { cuotaId: string };
    if (!cuotaId) return error(API_ERROR_CODES.VALIDATION, "cuotaId requerido", 400);
    await service.eliminarCuota(cuotaId, session.email);
    return success({ ok: true });
  },
};
