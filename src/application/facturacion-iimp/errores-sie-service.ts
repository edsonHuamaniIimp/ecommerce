import {
  API_ERROR_CODES,
  ERRORES_SIE_DIAS_POR_DEFECTO,
  ERRORES_SIE_MAX_DIAS,
  ERRORES_SIE_MAX_INTENTOS,
  ESTADOS_FALLO_SIE,
  OPERACIONES_INTENTO_FACTURA,
  REGEX_FECHA_ISO,
  VISTA_FACTURACION_TIPO,
  type EstadoFalloSie,
  type TipoFalloSie,
  type VistaFacturacion,
} from "@/lib/shared/constants";
import { DomainError } from "@/lib/server/router";
import { dateUtils } from "@/lib/shared/utils/date";
import { clasificarFalloSie } from "@/lib/shared/utils/fallos-sie";
import { esSolicitudConAuspicios } from "@/lib/shared/utils/tipo-solicitud";
import type { IFacturacionIntentoConsulta } from "@/domain/ports/facturacion-intento-repository";
import type { FalloSieCuota, IntentoFallidoFactura, ListadoFallosSie, ReporteFallosSie } from "@/domain/models/errores-sie";

const MS_DIA = 24 * 60 * 60 * 1000;

export interface FiltrosFallosSie {
  vista: VistaFacturacion;
  eventoId?: string | null;
  /** AAAA-MM-DD (dia de Peru). Por defecto, los ultimos 30 dias hasta hoy. */
  desde?: string | null;
  hasta?: string | null;
  tipo?: TipoFalloSie | null;
  estado?: EstadoFalloSie | null;
  search?: string | null;
}

export interface ListarFallosSieParams extends FiltrosFallosSie {
  page: number;
  perPage: number;
}

/** Inicio (UTC) del dia AAAA-MM-DD de Peru. */
function inicioDiaLima(dia: string): Date {
  const iso = dateUtils.fromLimaDateTimeInput(`${dia}T00:00`);
  if (!iso) throw new DomainError("Fecha invalida (AAAA-MM-DD)", API_ERROR_CODES.VALIDATION, 400);
  return new Date(iso);
}

/** Rango [desde, hasta] en dias de Peru, validado y acotado. */
function resolverRango(desde?: string | null, hasta?: string | null): { desde: string; hasta: string; inicio: Date; fin: Date } {
  if ((desde && !REGEX_FECHA_ISO.test(desde)) || (hasta && !REGEX_FECHA_ISO.test(hasta))) {
    throw new DomainError("desde/hasta deben ser fechas AAAA-MM-DD", API_ERROR_CODES.VALIDATION, 400);
  }
  const hastaDia = hasta || dateUtils.todayLimaInputValue();
  const fin = new Date(inicioDiaLima(hastaDia).getTime() + MS_DIA);
  const desdeDia = desde || new Date(fin.getTime() - ERRORES_SIE_DIAS_POR_DEFECTO * MS_DIA).toISOString().slice(0, 10);
  const inicio = inicioDiaLima(desdeDia);
  if (inicio.getTime() >= fin.getTime()) {
    throw new DomainError("La fecha 'desde' debe ser anterior o igual a 'hasta'", API_ERROR_CODES.VALIDATION, 400);
  }
  if (fin.getTime() - inicio.getTime() > ERRORES_SIE_MAX_DIAS * MS_DIA) {
    throw new DomainError(`El rango no puede superar ${ERRORES_SIE_MAX_DIAS} dias`, API_ERROR_CODES.VALIDATION, 400);
  }
  return { desde: desdeDia, hasta: hastaDia, inicio, fin };
}

/** Resuelto: despues del fallo la operacion si quedo registrada en el SIE. */
function estadoDe(ultimo: IntentoFallidoFactura): EstadoFalloSie {
  let resuelto: boolean;
  if (ultimo.operacion === OPERACIONES_INTENTO_FACTURA.COMPLETAR_REQUISITOS) resuelto = ultimo.requisitosDeclarados;
  else if (esSolicitudConAuspicios(ultimo.tipoSolicitud)) resuelto = ultimo.cuotaConDocumentos;
  else resuelto = ultimo.iimpContrato !== null;
  return resuelto ? ESTADOS_FALLO_SIE.RESUELTO : ESTADOS_FALLO_SIE.PENDIENTE;
}

/** Agrupa los intentos (mas recientes primero) en una fila por cuota y operacion. */
function agruparPorCuota(intentos: IntentoFallidoFactura[]): FalloSieCuota[] {
  const grupos = new Map<string, IntentoFallidoFactura[]>();
  for (const intento of intentos) {
    const clave = `${intento.cuotaId}|${intento.operacion}`;
    const grupo = grupos.get(clave);
    if (grupo) grupo.push(intento);
    else grupos.set(clave, [intento]);
  }
  return [...grupos.values()].flatMap((grupo) => {
    const ultimo = grupo[0];
    if (!ultimo) return [];
    const primero = grupo[grupo.length - 1] ?? ultimo;
    return [{
      cuotaId: ultimo.cuotaId,
      solicitudId: ultimo.solicitudId,
      cuotaNumero: ultimo.cuotaNumero,
      empresa: ultimo.empresa,
      documento: ultimo.documento,
      stands: ultimo.stands,
      moneda: ultimo.moneda,
      operacion: ultimo.operacion,
      primerFallo: primero.creadoEn,
      ultimoFallo: ultimo.creadoEn,
      intentos: grupo.length,
      origen: ultimo.origen,
      actor: ultimo.actor,
      tipo: clasificarFalloSie(ultimo),
      httpStatus: ultimo.httpStatus,
      mensaje: ultimo.mensaje,
      identificadorSie: grupo.find((i) => i.identificadorSie)?.identificadorSie ?? null,
      estado: estadoDe(ultimo),
    }];
  });
}

function coincideBusqueda(fila: FalloSieCuota, termino: string): boolean {
  const campos = [fila.empresa, fila.documento, fila.stands, fila.solicitudId, fila.actor, fila.mensaje, fila.identificadorSie];
  return campos.some((campo) => campo?.toLowerCase().includes(termino));
}

/**
 * Pestaña "Errores SIE" de Facturacion: lee la bitacora `facturacion_solicitud_intento`, agrupa los
 * intentos por cuota, clasifica el ultimo fallo y dice si despues se resolvio.
 */
export class ErroresSieApplicationService {
  constructor(private readonly consulta: IFacturacionIntentoConsulta) {}

  private async cuotasFiltradas(filtros: FiltrosFallosSie) {
    const rango = resolverRango(filtros.desde, filtros.hasta);
    const intentos = await this.consulta.listarFallos({
      desde: rango.inicio,
      hasta: rango.fin,
      tipoSolicitud: VISTA_FACTURACION_TIPO[filtros.vista],
      eventoId: filtros.eventoId ?? null,
      limite: ERRORES_SIE_MAX_INTENTOS,
    });
    const termino = filtros.search?.trim().toLowerCase() ?? "";
    const enBusqueda = agruparPorCuota(intentos).filter((fila) => !termino || coincideBusqueda(fila, termino));
    const filtradas = enBusqueda.filter(
      (fila) => (!filtros.tipo || fila.tipo === filtros.tipo) && (!filtros.estado || fila.estado === filtros.estado),
    );
    return { rango, intentos, enBusqueda, filtradas };
  }

  async listar(params: ListarFallosSieParams): Promise<ListadoFallosSie> {
    const { rango, enBusqueda, filtradas } = await this.cuotasFiltradas(params);
    const porTipo = new Map<TipoFalloSie, number>();
    for (const fila of enBusqueda) porTipo.set(fila.tipo, (porTipo.get(fila.tipo) ?? 0) + 1);
    const perPage = Math.max(1, params.perPage);
    const inicio = (Math.max(1, params.page) - 1) * perPage;
    return {
      data: filtradas.slice(inicio, inicio + perPage),
      total: filtradas.length,
      resumen: {
        cuotas: enBusqueda.length,
        pendientes: enBusqueda.filter((f) => f.estado === ESTADOS_FALLO_SIE.PENDIENTE).length,
        resueltos: enBusqueda.filter((f) => f.estado === ESTADOS_FALLO_SIE.RESUELTO).length,
        intentos: enBusqueda.reduce((suma, f) => suma + f.intentos, 0),
        porTipo: [...porTipo.entries()].map(([tipo, cuotas]) => ({ tipo, cuotas })).sort((a, b) => b.cuotas - a.cuotas),
      },
      desde: rango.desde,
      hasta: rango.hasta,
    };
  }

  /** Datos del Excel: las cuotas filtradas y todos sus intentos del rango. */
  async reporte(filtros: FiltrosFallosSie): Promise<ReporteFallosSie> {
    const { rango, intentos, filtradas } = await this.cuotasFiltradas(filtros);
    const claves = new Set(filtradas.map((f) => `${f.cuotaId}|${f.operacion}`));
    return {
      generadoEn: dateUtils.now(),
      desde: rango.desde,
      hasta: rango.hasta,
      cuotas: filtradas,
      intentos: intentos
        .filter((i) => claves.has(`${i.cuotaId}|${i.operacion}`))
        .map((i) => ({ ...i, tipo: clasificarFalloSie(i) })),
    };
  }
}
