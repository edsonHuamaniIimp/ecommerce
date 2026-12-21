import 'client-only';

import { internalApi } from "./internal-api";
import type { RequisitosFacturacionDTO, ArchivoIImpInputDTO, ResultadoSolicitudFacturaDTO } from "./pagos-service";
import type {
  ActualizarDatosFacturacionRequestDTO,
  ActualizarDatosFacturacionResponseDTO,
  DatosFacturacionActualizablesResponseDTO,
  DivisionCuotaDTO,
  EdicionCuotasResponseDTO,
  EditarCuotasRequestDTO,
  EditarCuotasResponseDTO,
  FacturaCuotaResponseDTO,
  EnviarRecordatoriosRequestDTO,
  EnviarRecordatoriosResultDTO,
  ErroresSieResponseDTO,
  RecordatoriosResponseDTO,
} from "@/types/dto/facturacion";
import type { EstadoFalloSie, TipoFalloSie, VistaFacturacion } from "@/lib/shared/constants";

/** Filtros de la pestaña "Errores SIE" (fechas AAAA-MM-DD, dias de Peru). */
export interface FiltrosErroresSie {
  vista: VistaFacturacion;
  eventoId?: string | null;
  desde?: string;
  hasta?: string;
  tipo?: TipoFalloSie | null;
  estado?: EstadoFalloSie | null;
  search?: string;
}

/** Query string de los filtros (omite los vacios). */
function queryErroresSie(filtros: FiltrosErroresSie, pagina?: { page: number; perPage: number }): string {
  const qs = new URLSearchParams({ vista: filtros.vista });
  if (filtros.eventoId) qs.set("eventoId", filtros.eventoId);
  if (filtros.desde) qs.set("desde", filtros.desde);
  if (filtros.hasta) qs.set("hasta", filtros.hasta);
  if (filtros.tipo) qs.set("tipo", filtros.tipo);
  if (filtros.estado) qs.set("estado", filtros.estado);
  if (filtros.search?.trim()) qs.set("search", filtros.search.trim());
  if (pagina) {
    qs.set("page", String(pagina.page));
    qs.set("per_page", String(pagina.perPage));
  }
  return qs.toString();
}

export const facturacionService = {
  /** Pestaña "Errores SIE": cuotas con solicitudes de factura fallidas contra el SIE. */
  erroresSie(filtros: FiltrosErroresSie, page: number, perPage: number) {
    return internalApi.get<ErroresSieResponseDTO>(`/api/facturacion/errores-sie?${queryErroresSie(filtros, { page, perPage })}`);
  },

  /** URL del Excel de la pestaña "Errores SIE" con los mismos filtros. */
  urlExcelErroresSie(filtros: FiltrosErroresSie): string {
    return `/api/facturacion/errores-sie/excel?${queryErroresSie(filtros)}`;
  },

  /** Datos de sesion Niubiz para pagar una cuota. */
  sesionNiubizz(facturacionId: string) {
    return internalApi.post<Record<string, unknown>>("/api/facturacion/niubizz/sesion", { facturacionId });
  },

  /** Empresas a notificar: sin solicitud de factura y con documentos declarados pendientes. */
  listarRecordatorios() {
    return internalApi.get<RecordatoriosResponseDTO>("/api/facturacion/recordatorios");
  },

  /** Envia los recordatorios seleccionados (correo con enlace al manual del cliente). */
  enviarRecordatorios(body: EnviarRecordatoriosRequestDTO) {
    return internalApi.post<EnviarRecordatoriosResultDTO>("/api/facturacion/recordatorios/enviar", body);
  },

  /** Facturacion registra la solicitud de factura en nombre del cliente. */
  solicitarFactura(cuotaId: string, requisitos: RequisitosFacturacionDTO, archivos: ArchivoIImpInputDTO[] = [], documentos?: DivisionCuotaDTO[], correosCopia: string[] = []) {
    return internalApi.post<ResultadoSolicitudFacturaDTO>("/api/facturacion/solicitar-factura", {
      cuotaId,
      ...(archivos.length > 0 ? { archivos } : {}),
      ...(documentos && documentos.length > 0 ? { documentos } : {}),
      ...(correosCopia.length > 0 ? { correosCopia } : {}),
      requisitos,
    });
  },

  /** Solicitudes internas: guarda la solicitud como tarea y el cron la registra en la fecha indicada (ISO 8601). */
  programarFactura(cuotaId: string, fechaProgramada: string, requisitos: RequisitosFacturacionDTO, archivos: ArchivoIImpInputDTO[] = []) {
    return internalApi.post<{ id: string; fechaProgramada: string; estado: string }>("/api/facturacion/programar-factura", {
      cuotaId,
      fechaProgramada,
      ...(archivos.length > 0 ? { archivos } : {}),
      requisitos,
    });
  },

  /** Factura de una cuota de stands y auspicios: la ya solicitada y la distribucion sugerida por concepto. */
  divisionesCuota(cuotaId: string) {
    return internalApi.get<FacturaCuotaResponseDTO>(`/api/facturacion/divisiones?cuotaId=${encodeURIComponent(cuotaId)}`);
  },

  /** Vista previa de "Actualizar datos": que cambiaria en la solicitud con la ficha vigente de su empresa. */
  previsualizarActualizacionDatos(solicitudId: string) {
    return internalApi.get<DatosFacturacionActualizablesResponseDTO>(
      `/api/facturacion/actualizar-datos?solicitudId=${encodeURIComponent(solicitudId)}`,
    );
  },

  /** Aplica "Actualizar datos": refresca los datos de facturacion de la solicitud desde su empresa. */
  actualizarDatos(solicitudId: string) {
    const body: ActualizarDatosFacturacionRequestDTO = { solicitudId };
    return internalApi.post<ActualizarDatosFacturacionResponseDTO>("/api/facturacion/actualizar-datos", body);
  },

  /** Editor de cuotas: cronograma vigente, cuotas fijas e historial de versiones. */
  obtenerEdicionCuotas(facturacionId: string) {
    return internalApi.get<EdicionCuotasResponseDTO>(`/api/facturacion/editar-cuotas?facturacionId=${encodeURIComponent(facturacionId)}`);
  },

  /** Guarda el cronograma nuevo de cuotas (la version anterior queda en el historial). */
  editarCuotas(body: EditarCuotasRequestDTO) {
    return internalApi.post<EditarCuotasResponseDTO>("/api/facturacion/editar-cuotas", body);
  },

  /** Cancela la solicitud de factura programada de la solicitud. */
  cancelarProgramada(solicitudId: string) {
    return internalApi.post<{ ok: boolean }>("/api/facturacion/cancelar-programada", { solicitudId });
  },

  /** Facturacion completa los requisitos de una solicitud ya enviada (sin reenviar la reserva). */
  completarRequisitos(cuotaId: string, requisitos: RequisitosFacturacionDTO, archivos: ArchivoIImpInputDTO[] = []) {
    return internalApi.post<{ ok: boolean }>("/api/facturacion/completar-requisitos", {
      cuotaId,
      ...(archivos.length > 0 ? { archivos } : {}),
      requisitos,
    });
  },
};
