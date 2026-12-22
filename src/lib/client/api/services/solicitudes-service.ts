import 'client-only';

import { internalApi } from "./internal-api";
import type { SolicitudesPaginatedDTO, SolicitudDTO } from "@/types/dto/solicitudes/solicitudes-response.dto";
import type { SolicitudDdEstadoDTO } from "@/types/dto/solicitudes/solicitud-dd-estado.dto";
import type { ExpedienteSgcVinculadoDTO } from "@/types/dto/sgc/expediente-sgc-vinculado.dto";
import type { SolicitudesEstadisticasDTO } from "@/types/dto/solicitudes/solicitudes-estadisticas.dto";
import type { FacturacionAnticipadaRequestDTO } from "@/types/dto/solicitudes/facturacion-anticipada-request.dto";
import type { FacturacionAnticipadaResultDTO } from "@/types/dto/solicitudes/facturacion-anticipada-result.dto";
import type { ContratoTitularRequestDTO } from "@/types/dto/solicitudes/contrato-titular-request.dto";
import type { ContratoTitularCambioDTO, ContratoTitularDTO } from "@/types/dto/solicitudes/contrato-titular.dto";
import type { CerrarSgcRequestDTO } from "@/types/dto/solicitudes/cerrar-sgc-request.dto";
import type { CerrarSgcResponseDTO } from "@/types/dto/solicitudes/cerrar-sgc-response.dto";
import type { EditarCuotasSolicitudRequestDTO } from "@/types/dto/solicitudes/editar-cuotas-solicitud-request.dto";
import type { EdicionCuotasSolicitudResponseDTO, EditarCuotasSolicitudResponseDTO } from "@/types/dto/solicitudes/editar-cuotas-solicitud-response.dto";
import type { MonedaContrato } from "@/lib/shared/utils/moneda";
import type { SolicitudesFiltroTipo } from "@/lib/shared/constants";

interface RevisionSalidaDTO {
  id: string;
  solicitudId: string;
  area: string;
  estado: string;
  comentario: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Filtros avanzados de la bandeja de solicitudes (server-side). */
export interface PaisConteoDTO {
  pais: string | null;
  solicitudes: number;
}

export interface SolicitudesListFiltros {
  estado?: string;
  dd?: string;
  empresa?: string;
  /** Empresa exacta del modo "Ver como" (solo admin). */
  empresaId?: string;
  standCode?: string;
  pais?: string;
  areaPendiente?: string;
  sgc?: string;
  contrato?: string;
  docsObservados?: boolean;
  observadoPor?: "asociado" | "legal";
  tipo?: SolicitudesFiltroTipo;
  desde?: string;
  hasta?: string;
  orden?: string;
  /** Moneda del contrato (MONEDAS_SOLICITUD). */
  moneda?: string;
  /** Etapa de seguimiento (ETAPAS_SEGUIMIENTO_SOLICITUD). */
  etapa?: string;
}

export const solicitudesService = {
  listar(
    eventoId: string,
    page: number,
    perPage: number,
    search?: string,
    userId?: string,
    filtros?: SolicitudesListFiltros,
  ) {
    const qs = new URLSearchParams({ eventoId, page: String(page), per_page: String(perPage) });
    if (search) qs.set("search", search);
    if (userId) qs.set("userId", userId);
    if (filtros) {
      if (filtros.estado) qs.set("estado", filtros.estado);
      if (filtros.dd) qs.set("dd", filtros.dd);
      if (filtros.empresa) qs.set("empresa", filtros.empresa);
      if (filtros.empresaId) qs.set("empresaId", filtros.empresaId);
      if (filtros.standCode) qs.set("standCode", filtros.standCode);
      if (filtros.pais) qs.set("pais", filtros.pais);
      if (filtros.areaPendiente) qs.set("areaPendiente", filtros.areaPendiente);
      if (filtros.sgc) qs.set("sgc", filtros.sgc);
      if (filtros.contrato) qs.set("contrato", filtros.contrato);
      if (filtros.docsObservados) qs.set("docsObservados", "true");
      if (filtros.observadoPor) qs.set("observadoPor", filtros.observadoPor);
      if (filtros.tipo) qs.set("tipo", filtros.tipo);
      if (filtros.desde) qs.set("desde", filtros.desde);
      if (filtros.hasta) qs.set("hasta", filtros.hasta);
      if (filtros.orden) qs.set("orden", filtros.orden);
      if (filtros.moneda) qs.set("moneda", filtros.moneda);
      if (filtros.etapa) qs.set("etapa", filtros.etapa);
    }
    return internalApi.get<SolicitudesPaginatedDTO>(`/api/solicitudes/listar?${qs.toString()}`);
  },

  /** Embudo de la vista Estadisticas: solicitudes activas por etapa de seguimiento. */
  estadisticas(eventoId: string, tipo?: SolicitudesFiltroTipo, moneda?: string) {
    const qs = new URLSearchParams({ eventoId });
    if (tipo) qs.set("tipo", tipo);
    if (moneda) qs.set("moneda", moneda);
    return internalApi.get<SolicitudesEstadisticasDTO>(`/api/solicitudes/estadisticas?${qs.toString()}`);
  },

  async paisesConteo(eventoId: string, tipo?: SolicitudesFiltroTipo): Promise<PaisConteoDTO[]> {
    const qs = new URLSearchParams({ eventoId });
    if (tipo) qs.set("tipo", tipo);
    const response = await internalApi.get<{ data: PaisConteoDTO[] }>(
      `/api/solicitudes/paises?${qs.toString()}`,
    );
    return response.data ?? [];
  },

  detalle(id: string) {
    return internalApi.get<SolicitudDTO>(`/api/solicitudes/detalle?id=${encodeURIComponent(id)}`);
  },

  ddEstado(id: string) {
    return internalApi.get<SolicitudDdEstadoDTO>(
      `/api/solicitudes/dd-estado?id=${encodeURIComponent(id)}`,
    );
  },

  /** Expediente del SGC vinculado a una solicitud de auspicios (consulta en vivo al SGC). */
  sgcVinculo(solicitudId: string) {
    return internalApi.get<ExpedienteSgcVinculadoDTO>(
      `/api/solicitudes/sgc-vinculo?solicitudId=${encodeURIComponent(solicitudId)}`,
    );
  },

  /** Enlace de descarga de un documento del expediente del SGC vinculado. */
  sgcVinculoDocumento(solicitudId: string, versionId: string) {
    const qs = new URLSearchParams({ solicitudId, versionId });
    return internalApi.get<{ url: string }>(`/api/solicitudes/sgc-vinculo-documento?${qs.toString()}`);
  },

  revisar(body: { solicitudId: string; area: string; estado: string; comentario?: string; documentosObservados?: string[] }) {
    return internalApi.post<RevisionSalidaDTO>(`/api/solicitudes/revisar`, body);
  },

  /** Cambia USD/PEN mientras no exista cobranza; invalida contrato/firma y vuelve a revision. */
  cambiarMoneda(body: { solicitudId: string; moneda: MonedaContrato }) {
    return internalApi.post<{ moneda: MonedaContrato; tipoCambio: number }>(
      `/api/solicitudes/cambiar-moneda`,
      body,
    );
  },

  /** Reenvio del cliente tras la observacion local: valida reemplazos y vuelve a revision. */
  reenviarObservacion(body: { solicitudId: string }) {
    return internalApi.post<{ ok: boolean }>(`/api/solicitudes/reenviar-observacion`, body);
  },

  notificar(body: { solicitudId: string; to: string; modo: "automatico" | "personalizado"; mensaje?: string }) {
    return internalApi.post<{ ok: boolean }>(`/api/solicitudes/notificar`, body);
  },

  modificar(body: { solicitudId: string; documentos?: string[] }) {
    return internalApi.post<{ ok: boolean }>(`/api/solicitudes/modificar`, body);
  },

  reevaluar(body: { solicitudId: string; motivo?: string; documentos?: string[] }) {
    return internalApi.post<Record<string, unknown>>(`/api/solicitudes/reevaluar`, body);
  },

  darDeBaja(body: { solicitudId: string }) {
    return internalApi.post<{ ok: boolean }>(`/api/solicitudes/baja`, body);
  },

  ordenPago(body: { solicitudId: string }) {
    return internalApi.post<{ ok: boolean }>(`/api/solicitudes/orden-pago`, body);
  },

  /** Facturacion anticipada (alquiler regular): pasa una o varias solicitudes a Facturacion antes del SGC. */
  facturacionAnticipada(body: FacturacionAnticipadaRequestDTO) {
    return internalApi.post<FacturacionAnticipadaResultDTO>(`/api/solicitudes/facturacion-anticipada`, body);
  },

  atenderReevaluacion(body: { reevaluacionId: string; accion: "aprobar" | "rechazar" }) {
    return internalApi.post<{ ok: boolean }>(`/api/solicitudes/atender-reevaluacion`, body);
  },

  /** Habilitador del revisor: muestra al cliente la firma del contrato posterior. */
  /** Titular del contrato y empresas elegibles (solo administrador). */
  contratoTitular(id: string) {
    return internalApi.get<ContratoTitularDTO>(`/api/solicitudes/contrato-titular?id=${encodeURIComponent(id)}`);
  },

  /** Elige el titular del contrato y regenera el contrato del administrador. */
  cambiarContratoTitular(body: ContratoTitularRequestDTO) {
    return internalApi.post<ContratoTitularCambioDTO>(`/api/solicitudes/contrato-titular`, body);
  },

  /** Cronograma de cuotas de una solicitud regular, si se puede editar e historial de cambios. */
  obtenerEdicionCuotas(id: string) {
    return internalApi.get<EdicionCuotasSolicitudResponseDTO>(`/api/solicitudes/editar-cuotas?id=${encodeURIComponent(id)}`);
  },

  /** Cambia las cuotas (sin adenda) y regenera el contrato; no cambia el estado ni pasa a Facturacion. */
  editarCuotas(body: EditarCuotasSolicitudRequestDTO) {
    return internalApi.post<EditarCuotasSolicitudResponseDTO>(`/api/solicitudes/editar-cuotas`, body);
  },

  /** Cierra el expediente del SGC con el contrato firmado por el cliente y Gerencia. No tiene deshacer. */
  cerrarSgc(body: CerrarSgcRequestDTO) {
    return internalApi.post<CerrarSgcResponseDTO>(`/api/solicitudes/cerrar-sgc`, body);
  },

  habilitarContrato(body: { solicitudId: string }) {
    return internalApi.post<{ contratoHabilitado: boolean }>(`/api/solicitudes/habilitar-contrato`, body);
  },

  uploadDocumento(body: { solicitudId: string; url: string; nombre: string; tipo?: string; requisito?: string | null; permitirAnexosIniciales?: boolean; firmaDigital?: boolean; subirFirmaAsociado?: boolean; firmadoCliente?: boolean; firmadoGerencia?: boolean; subirContratoAsociado?: boolean; subirAnexoAsociado?: boolean; sgcObservationId?: string | null; sgcDocumentId?: string | null; sgcTitle?: string | null; sgcPieceId?: string | null }) {
    return internalApi.post<Record<string, unknown>>(`/api/solicitudes/upload-doc`, body);
  },

  async subirArchivo(file: File): Promise<string> {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const json = await res.json() as { success?: boolean; data?: { url: string } };
    if (!json.success || !json.data?.url) throw new Error("Error al subir archivo");
    return json.data.url;
  },

  eliminarDocumento(docId: string) {
    return internalApi.post<{ ok: boolean }>(`/api/solicitudes/eliminar-doc`, { docId });
  },

  /** RF-08: guarda la URL de la imagen del recorte del pabellon (para el contrato). */
  guardarRecortePlano(body: { solicitudId: string; url: string }) {
    return internalApi.post<{ ok: boolean }>(`/api/solicitudes/recorte-plano`, body);
  },

  historial(gessStandId: string) {
    return internalApi.get<Record<string, unknown>[]>(`/api/solicitudes/historial?id=${gessStandId}`);
  },
};
