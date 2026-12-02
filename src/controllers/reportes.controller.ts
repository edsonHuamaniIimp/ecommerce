import { NextResponse } from "next/server";
import { success, error } from "@/lib/server/api-response";
import { getSession } from "@/lib/server/auth";
import { services } from "@/lib/server/services";
import { API_ERROR_CODES, SOLICITUDES_FILTRO_TIPO, type SolicitudesFiltroTipo } from "@/lib/shared/constants";
import { construirExcelReporte, construirExcelSolicitudesPreReservas } from "@/lib/server/reportes-excel";
import { construirExcelPendientesAprobacion } from "@/lib/server/pendientes-aprobacion-excel";

/** Parametros del reporte de pendientes de aprobacion; error si falta el evento o el tipo no existe. */
function leerParamsPendientes(request: Request): { eventoId: string; tipo?: SolicitudesFiltroTipo } | NextResponse {
  const params = new URL(request.url).searchParams;
  const eventoId = params.get("eventoId")?.trim();
  if (!eventoId) return error(API_ERROR_CODES.VALIDATION, "eventoId requerido", 400);
  const tipo = params.get("tipo")?.trim() || undefined;
  if (tipo && !(Object.values(SOLICITUDES_FILTRO_TIPO) as string[]).includes(tipo)) {
    return error(API_ERROR_CODES.VALIDATION, "tipo invalido", 400);
  }
  return { eventoId, tipo: tipo as SolicitudesFiltroTipo | undefined };
}

export const reportesController = {
  /** Solicitudes activas sin orden de pago: etapa, quien debe actuar, monto y dias sin movimiento. */
  async pendientesAprobacion(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const params = leerParamsPendientes(request);
    if (params instanceof NextResponse) return params;
    return success(await services.pendientesAprobacion.obtener(params, session.permissions));
  },

  /** Excel de pendientes de aprobacion (mismos filtros). */
  async exportarPendientesAprobacion(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const params = leerParamsPendientes(request);
    if (params instanceof NextResponse) return params;
    const data = await services.pendientesAprobacion.obtener(params, session.permissions);
    const archivo = await construirExcelPendientesAprobacion(data);
    return new NextResponse(new Uint8Array(archivo), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="pendientes-aprobacion-${data.generadoEn.slice(0, 10)}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  },

  async solicitudesPorPais(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const params = new URL(request.url).searchParams;
    const eventoId = params.get("eventoId")?.trim() || undefined;
    const incluirInactivas = params.get("incluirInactivas") === "1";

    const data = await services.reportesSolicitudes.resumenPorPais(
      { eventoId, incluirInactivas },
      session.permissions,
    );
    return success({ data });
  },

  async empresasPorPais(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const params = new URL(request.url).searchParams;
    const eventoId = params.get("eventoId")?.trim() || undefined;
    const incluirInactivas = params.get("incluirInactivas") === "1";

    const data = await services.reportesSolicitudes.empresasPorPais(
      { eventoId, incluirInactivas },
      session.permissions,
    );
    return success({ data });
  },

  async mapaPabellones(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const params = new URL(request.url).searchParams;
    const eventoId = params.get("eventoId")?.trim() || undefined;
    const incluirInactivas = params.get("incluirInactivas") === "1";

    const data = await services.reportesSolicitudes.mapaPabellones(
      { eventoId, incluirInactivas },
      session.permissions,
    );
    return success(data);
  },
  async exportar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const params = new URL(request.url).searchParams;
    const eventoId = params.get("eventoId")?.trim() || undefined;
    const incluirInactivas = params.get("incluirInactivas") === "1";
    const generadoEn = new Date();

    const data = await services.reportesSolicitudes.exportacion(
      { eventoId, incluirInactivas },
      session.permissions,
    );
    const archivo = await construirExcelReporte(data, { eventoId, incluirInactivas, generadoEn });
    const fecha = generadoEn.toISOString().slice(0, 10);

    return new NextResponse(new Uint8Array(archivo), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="reporte-solicitudes-${fecha}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  },

  async exportarSolicitudesPreReservas(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const params = new URL(request.url).searchParams;
    const eventoId = params.get("eventoId")?.trim() || undefined;
    const generadoEn = new Date();

    const data = await services.reportesSolicitudes.exportacionSolicitudesPreReservas(
      { eventoId },
      session.permissions,
    );
    const archivo = await construirExcelSolicitudesPreReservas(data, { eventoId, generadoEn });
    const fecha = generadoEn.toISOString().slice(0, 10);

    return new NextResponse(new Uint8Array(archivo), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="reporte-solicitudes-pre-reservas-${fecha}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  },
};
