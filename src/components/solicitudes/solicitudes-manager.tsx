"use client";

import { esSolicitudAdministrativa } from "@/lib/shared/utils/tipo-solicitud";
import Image from "next/image";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, Badge, Button, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Dialog, DialogContent, DialogHeader, DialogTitle, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@nrivera-iimp/ui-kit-iimp";
import { Search, Eye, FileText, CheckCircle2, Clock, XCircle, RefreshCw, Send, AlertTriangle, AlertCircle, Trash2, ClipboardCheck, CreditCard, Download, SlidersHorizontal, X, FileSpreadsheet, PanelRightOpen, Pencil, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Pagination } from "@/components/shared/pagination";
import { StatsCard } from "@/components/dashboard/stats-card";
import { authService } from "@/lib/client/api/services/auth-service";
import { maestraService } from "@/lib/client/api/services/maestra-service";
import { MAESTRA_TABLAS, ESTADOS_SOLICITUD, ESTADOS_PAGO_SOLICITUD, ESTADOS_PAGO_SOLICITUD_LABELS, RESULTADOS_APROBACION, REVISION_AREAS, REVISION_AREA_LABELS, REVISION_AREA_SGC_LABEL, ESTADOS_REEVALUACION, ESTADOS_SOLICITUD_MAESTRA_ID, ESTADOS_SOLICITUD_LABELS, ESTADOS_DOCUMENTO_SOLICITUD, ESTADOS_DOCUMENTO_SOLICITUD_LABELS, ESTADOS_DOCUMENTO_SOLICITUD_MAESTRA_ID, RESULTADOS_APROBACION_LABELS, SOLICITUDES_FILTRO_SGC, SOLICITUDES_FILTRO_SGC_LABELS, SOLICITUDES_FILTRO_CONTRATO, SOLICITUDES_FILTRO_CONTRATO_LABELS, BANDEJAS_SOLICITUD, SOLICITUDES_ORDEN, SOLICITUDES_ORDEN_LABELS, SOLICITUDES_EXPORT_MAX_FILAS, SOLICITUDES_FILTRO_DD, SOLICITUDES_DD_APTITUD, SOLICITUDES_DD_APTITUD_LABELS, SOLICITUDES_DD_MENSAJES, BADGE_STYLES, PERMISSIONS, SGC_LIFECYCLE_STATUSES, TIPOS_DOCUMENTO_SOLICITUD, TIPOS_SOLICITUD, ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS, RESPONSABLE_SEGUIMIENTO_LABELS, MONEDAS_SOLICITUD, MONEDAS_SOLICITUD_LABELS, ORDEN_EMBUDO_ETAPAS_SOLICITUD, EDICION_CUOTAS_SOLICITUD_TEXTOS, FACTURACION_ANTICIPADA_TEXTOS, MAX_FACTURACION_ANTICIPADA_LOTE, SOLICITUDES_FILTRO_TIPO, type MonedaSolicitud } from "@/lib/shared/constants";
import { motivoNoFacturacionAnticipada, pendienteAprobacionLegal } from "@/lib/shared/utils/facturacion-anticipada";
import { motivoNoEditarCuotasSolicitud, puedeEditarCuotasSolicitud } from "@/lib/shared/utils/edicion-cuotas-solicitud";
import { useConfirm } from "@/hooks/use-confirm";
import { origenesObservacion } from "@/lib/shared/utils/revision-areas";
import { etapaSeguimientoSolicitud } from "@/lib/shared/utils/etapa-solicitud";
import { codigoSolicitud } from "@/lib/shared/utils/codigo-solicitud";
import { formatearPrecioSolicitud } from "@/lib/shared/utils/moneda";
import { resumenTiposStand } from "@/lib/shared/utils/tipo-stand";
import { archivoUtils } from "@/lib/shared/utils/archivo";
import { solicitudesService } from "@/lib/client/api/services/solicitudes-service";
import type { SolicitudesListFiltros } from "@/lib/client/api/services/solicitudes-service";
import type { SolicitudesFiltroTipo } from "@/lib/shared/constants";
import type { SolicitudDTO } from "@/types/dto/solicitudes/solicitudes-response.dto";
import { TableSkeleton } from "@/components/shared/table-skeleton";
import { ddUtils } from "@/lib/shared/utils/debida-diligencia";
import { DdPaisBandera } from "@/components/debida-diligencia/dd-pais-bandera";
import { PaisSelect } from "@/components/shared/pais-select";
import { nombrePais } from "@/lib/shared/utils/pais";
import { SolicitudReview } from "./solicitud-review";
import { NotificarModal } from "./notificar-modal";
import { SolicitudDetallePanel } from "./solicitud-detalle-panel";
import { EtapaSolicitudBadge } from "./etapa-solicitud-badge";
import { EditarReservaEmpresaWizard } from "./editar-reserva-empresa-wizard";
import { EditarCuotasSolicitudDialog } from "./editar-cuotas-solicitud-dialog";
import { Tooltip, TooltipTrigger, TooltipContent } from "@nrivera-iimp/ui-kit-iimp";
import { useSearchParams } from "next/navigation";
import { dateUtils } from "@/lib/shared/utils/date";
import { useAlertaNavigate } from "@/hooks/use-alerta-navigate";
import { useMaestraLabels } from "@/hooks/use-maestra-labels";

type SolicitudRow = SolicitudDTO;

function estaPendientePago(row: SolicitudRow) {
  return row.estadoPago === ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO ||
    (!row.estadoPago && row.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE_PAGO);
}
function estaRechazada(row: SolicitudRow) { return row.estadoSolicitud === ESTADOS_SOLICITUD.RECHAZADO; }
/** Flujo homologado: individual y multiple usan la misma accion de revision. */
function puedeRevisar(row: SolicitudRow) {
  /* La reserva administrativa conserva el acceso a revisión/subsanación aunque
   * su estado de pago sea pendiente_pago. */
  return row.estadoSolicitud !== ESTADOS_SOLICITUD.PENDIENTE_PAGO || esSolicitudAdministrativa(row.tipo);
}
/** Edicion del plan: solo reservas administrativas, sin cobranza y sin contrato firmado. */
function puedeEditarPlan(row: SolicitudRow) {
  return esSolicitudAdministrativa(row.tipo) &&
    !row.tieneFacturacion &&
    row.estadoSolicitud !== ESTADOS_SOLICITUD.PENDIENTE_PAGO &&
    row.estadoSolicitud !== ESTADOS_SOLICITUD.PAGADO &&
    !row.docsAdjuntos?.some((doc) => doc.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO);
}
function tieneReevaluacionPendiente(row: SolicitudRow) { return row.reevaluaciones?.some((r) => r.estado === ESTADOS_REEVALUACION.PENDIENTE) ?? false; }
/** Facturacion anticipada posible ahora mismo (alquiler regular, SGC sin aprobar, DD APTA sin bypass de admin). */
function elegibleFacturacionAnticipada(row: SolicitudRow): boolean {
  return motivoNoFacturacionAnticipada(row, { ddApto: ddApta(row) }) === null;
}
/** La bandeja solo muestra APTO / NO APTO: misma regla que desbloquea la revision. */
function ddApta(row: SolicitudRow) { return ddUtils.aptitudSolicitud(row.ddEstado) === SOLICITUDES_DD_APTITUD.APTO; }

/** Areas que dejaron la solicitud en observado (local o SGC). */
function areasObservadas(row: SolicitudRow): string[] {
  return origenesObservacion(row).map((origen) => {
    if (origen === "asociado") return REVISION_AREA_LABELS[REVISION_AREAS.ASOCIADO] ?? "Asociado";
    if (origen === "legal") return REVISION_AREA_LABELS[REVISION_AREAS.LEGAL] ?? "Legal";
    return REVISION_AREA_SGC_LABEL;
  });
}

function tieneObservacion(row: SolicitudRow): boolean {
  return origenesObservacion(row).length > 0;
}

/** Columnas de la exportacion avanzada (CSV/Excel) de la bandeja filtrada. */
const SOLICITUDES_EXPORT_COLUMNAS = [
  "Código solicitud",
  "Stand(s)",
  "Bloque",
  "Empresa",
  "RUC",
  "País",
  "Usuario",
  "Correo",
  "Tipo stand",
  "Precio",
  "Moneda",
  "Tipo de cambio (S/ por US$)",
  "Etapa",
  "Quién debe actuar",
  "Docs totales",
  "Docs observados",
  "Creada",
  "Actualizada",
  "Facturación anticipada",
] as const;

/** Hoja "Info tecnica" del Excel: estados internos y del SGC, solo para soporte. */
const SOLICITUDES_EXPORT_COLUMNAS_TECNICAS = [
  "Código solicitud",
  "Stand(s)",
  "Empresa",
  "Estado interno",
  "Revision Asociado",
  "Revision Legal (local)",
  "SGC envio",
  "SGC estado",
  "SGC etapa",
] as const;

function standsExportacion(row: SolicitudRow): string {
  return row.standCodes?.length ? row.standCodes.join(", ") : row.standCode;
}

function filaExportacion(row: SolicitudRow): Array<string | number> {
  const etapa = etapaSeguimientoSolicitud(row);
  return [
    codigoSolicitud(row.id),
    standsExportacion(row),
    row.bloqueId ?? "",
    row.empresa ?? "",
    row.ruc ?? "",
    row.pais ? nombrePais(row.pais) : "",
    row.nombreUsuario ?? "",
    row.email ?? "",
    resumenTiposStand(row) ?? "",
    formatearPrecioSolicitud(row.precio, row.moneda, row.tipoCambio),
    MONEDAS_SOLICITUD_LABELS[row.moneda as MonedaSolicitud] ?? row.moneda ?? "",
    row.moneda === MONEDAS_SOLICITUD.PEN && row.tipoCambio ? row.tipoCambio : "",
    ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS[etapa],
    RESPONSABLE_SEGUIMIENTO_LABELS[etapa],
    (row.docsAdjuntosCount ?? 0) + ((row.documentos as string[])?.length ?? 0),
    (row.docsAdjuntos ?? []).filter((d) => d.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO).length,
    dateUtils.formatDateTime(row.createdAt),
    dateUtils.formatDateTime(row.updatedAt),
    row.facturacionAnticipadaAt ? dateUtils.formatDateTime(row.facturacionAnticipadaAt) : "",
  ];
}

function filaExportacionTecnica(row: SolicitudRow, estadoLabels: Record<string, string>): string[] {
  const estadoRev = (area: string) => {
    const rev = row.revisiones?.find((r) => r.area === area);
    const estado = rev?.estado ?? RESULTADOS_APROBACION.PENDIENTE;
    return RESULTADOS_APROBACION_LABELS[estado as keyof typeof RESULTADOS_APROBACION_LABELS] ?? estado;
  };
  const estado = row.estadoSolicitud as keyof typeof ESTADOS_SOLICITUD_LABELS;
  return [
    codigoSolicitud(row.id),
    standsExportacion(row),
    row.empresa ?? "",
    estadoLabels[row.estadoSolicitud] ?? ESTADOS_SOLICITUD_LABELS[estado] ?? row.estadoSolicitud,
    estadoRev(REVISION_AREAS.ASOCIADO),
    estadoRev(REVISION_AREAS.LEGAL),
    row.sgcEstadoEnvio ?? "",
    row.sgcLifecycleStatus ?? "",
    row.sgcStage ?? "",
  ];
}

function nombreArchivoExport(extension: "csv" | "xlsx"): string {
  const ahora = new Date();
  const dos = (n: number) => String(n).padStart(2, "0");
  const marca = `${ahora.getFullYear()}${dos(ahora.getMonth() + 1)}${dos(ahora.getDate())}-${dos(ahora.getHours())}${dos(ahora.getMinutes())}`;
  return `solicitudes-${marca}.${extension}`;
}

function csvCelda(valor: string | number): string {
  const texto = String(valor ?? "");
  return `"${texto.replace(/"/g, '""')}"`;
}

/** Filtro por etapa pedido desde la vista Estadisticas (el nonce permite repetir la misma etapa). */
export interface FiltroEtapaExterno {
  etapa: string;
  nonce: number;
}

interface SolicitudesManagerProps {
  eventoId: string;
  tipo: SolicitudesFiltroTipo;
  filtroEtapaExterno?: FiltroEtapaExterno | null;
}

function SolicitudesManagerContent({ eventoId, tipo, filtroEtapaExterno }: SolicitudesManagerProps) {
  const searchParams = useSearchParams();
  const autoOpenId = searchParams.get("id");
  const [rows, setRows] = useState<SolicitudRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pasandoFacturacion, setPasandoFacturacion] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [filters, setFilters] = useState<SolicitudesListFiltros>({ tipo });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [resumen, setResumen] = useState({ pendientes: 0, enRevision: 0, observadasAsociado: 0, observadasLegal: 0, aprobadas: 0 });
  const [ddResumen, setDdResumen] = useState({ aptas: 0, noAptas: 0 });
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailRow, setDetailRow] = useState<SolicitudRow | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRow, setReviewRow] = useState<SolicitudRow | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [notificarOpen, setNotificarOpen] = useState(false);
  const [notificarRow, setNotificarRow] = useState<SolicitudRow | null>(null);
  const [notificarSending, setNotificarSending] = useState(false);
  const [notificarError, setNotificarError] = useState<string | null>(null);
  const [reevaluacionRow, setReevaluacionRow] = useState<SolicitudRow | null>(null);
  const [reevaluacionOpen, setReevaluacionOpen] = useState(false);
  const [reevaluacionAction, setReevaluacionAction] = useState<"aprobar" | "rechazar" | null>(null);
  const [bajaRow, setBajaRow] = useState<SolicitudRow | null>(null);
  const [bajaOpen, setBajaOpen] = useState(false);
  const [editarPlanRow, setEditarPlanRow] = useState<SolicitudRow | null>(null);
  const [editarCuotasRow, setEditarCuotasRow] = useState<SolicitudRow | null>(null);
  const [userPermissions, setUserPermissions] = useState<string[]>([]);
  const [hasViewPerm, setHasViewPerm] = useState(false);
  const [solicitudEstadoLabels, setSolicitudEstadoLabels] = useState<Record<string, string>>({});
  const [conteoPaises, setConteoPaises] = useState<Record<string, number>>({});
  const [imgCarousel, setImgCarousel] = useState<{ images: string[]; idx: number } | null>(null);
  const documentoEstadoLabels = useMaestraLabels(
    MAESTRA_TABLAS.DOCUMENTO_ESTADO,
    ESTADOS_DOCUMENTO_SOLICITUD_MAESTRA_ID,
    ESTADOS_DOCUMENTO_SOLICITUD_LABELS,
  );

  const pageRef = useRef(page);
  const perPageRef = useRef(perPage);
  const filtersRef = useRef<SolicitudesListFiltros>(filters);
  const firstSearchRef = useRef(true);
  const loadSeqRef = useRef(0);
  const reviewOpenRef = useRef(reviewOpen);
  const autoOpenIdRef = useRef(autoOpenId);
  useEffect(() => { pageRef.current = page; }, [page]);
  useEffect(() => { perPageRef.current = perPage; }, [perPage]);
  useEffect(() => { filtersRef.current = filters; }, [filters]);
  useEffect(() => { reviewOpenRef.current = reviewOpen; }, [reviewOpen]);
  useEffect(() => { autoOpenIdRef.current = autoOpenId; }, [autoOpenId]);

  useEffect(() => {
    maestraService.listar(MAESTRA_TABLAS.SOLICITUD_ESTADO).then((items) => {
      const map: Record<string, string> = {};
      for (const item of items) {
        if (item.itemId !== null) map[String(item.itemId)] = item.nombre;
      }
      for (const [key, itemId] of Object.entries(ESTADOS_SOLICITUD_MAESTRA_ID)) {
        const label = map[String(itemId)];
        if (label) map[key] = label;
      }
      setSolicitudEstadoLabels(map);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      const session = await authService.getSession();
      const perms = session.permissions ?? [];
      setUserPermissions(perms);
      // Habilitar la revision si: gestiona la bandeja, es admin, o es revisor/notificador
      // de un area (asi no depende de que el permiso nuevo este cargado en el rol de la BD).
      const esRevisor =
        perms.includes(PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO) ||
        perms.includes(PERMISSIONS.SOLICITUDES_REVIEW_LEGAL);
      setHasViewPerm(
        perms.includes(PERMISSIONS.SOLICITUDES_GESTION) ||
        perms.includes(PERMISSIONS.ADMIN_FULL) ||
        esRevisor ||
        perms.includes(PERMISSIONS.SOLICITUDES_NOTIFY),
      );
    })();
  }, []);

  useEffect(() => {
    let activo = true;
    if (!eventoId) return;
    solicitudesService.paisesConteo(eventoId, tipo)
      .then((filas) => {
        if (!activo) return;
        const mapa: Record<string, number> = {};
        for (const fila of filas) {
          if (fila.pais) mapa[fila.pais] = fila.solicitudes;
        }
        setConteoPaises(mapa);
      })
      .catch(() => {});
    return () => { activo = false; };
  }, [eventoId, tipo]);

  const loadResumen = useCallback(async () => {
    if (!eventoId) return;
    try {
      const [pendientes, enRevision, observadasAsociado, observadasLegal, aprobadas] = await Promise.all([
        solicitudesService.listar(eventoId, 1, 1, undefined, undefined, { tipo, estado: ESTADOS_SOLICITUD.PENDIENTE }),
        solicitudesService.listar(eventoId, 1, 1, undefined, undefined, { tipo, estado: ESTADOS_SOLICITUD.EN_PROCESO }),
        solicitudesService.listar(eventoId, 1, 1, undefined, undefined, { tipo, observadoPor: "asociado" }),
        solicitudesService.listar(eventoId, 1, 1, undefined, undefined, { tipo, observadoPor: "legal" }),
        solicitudesService.listar(eventoId, 1, 1, undefined, undefined, { tipo, estado: ESTADOS_SOLICITUD.APROBADO }),
      ]);
      setResumen({
        pendientes: pendientes.total,
        enRevision: enRevision.total,
        observadasAsociado: observadasAsociado.total,
        observadasLegal: observadasLegal.total,
        aprobadas: aprobadas.total,
      });
    } catch {
      /* El resumen es informativo; no bloquea la bandeja. */
    }
  }, [eventoId, tipo]);

  const loadDdResumen = useCallback(async () => {
    if (!eventoId) return;
    try {
      let page = 1;
      let totalPages = 1;
      let aptas = 0;
      let noAptas = 0;
      do {
        const data = await solicitudesService.listar(eventoId, page, 500, undefined, undefined, { tipo });
        for (const row of data.data ?? []) {
          if (ddApta(row)) aptas += 1;
          else noAptas += 1;
        }
        totalPages = data.totalPages;
        page += 1;
      } while (page <= totalPages);
      setDdResumen({ aptas, noAptas });
    } catch {
      /* El resumen DD es informativo; no bloquea la bandeja. */
    }
  }, [eventoId, tipo]);

  const load = useCallback(async (p?: number, s?: string, pp?: number, f?: SolicitudesListFiltros) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    try {
      const data = await solicitudesService.listar(
        eventoId,
        p ?? pageRef.current,
        pp ?? perPageRef.current,
        s,
        undefined,
        f ?? filtersRef.current,
      );
      /* Descarta respuestas viejas cuando busqueda/filtros cambian rapido. */
      if (seq !== loadSeqRef.current) return;
      setRows(data.data?.filter((r) => r.flgActivo !== false) ?? []);
      /* El detalle abierto toma la fila recargada: p. ej. tras cambiar el titular, Documentos y Revisar
         muestran el contrato regenerado y no el de la copia con la que se abrio el panel. */
      setDetailRow((actual) => (actual ? (data.data?.find((r) => r.id === actual.id) ?? actual) : actual));
      setPagination({ page: data.page, total: data.total, totalPages: data.totalPages });
      void loadResumen();
      void loadDdResumen();

      if (autoOpenIdRef.current && !reviewOpenRef.current) {
        const found = data.data?.find((r) => r.id === autoOpenIdRef.current);
        if (found) { setReviewRow(found); setReviewOpen(true); }
        // Clean URL to avoid re-opening on reload
        const next = new URL(window.location.href);
        next.searchParams.delete("id");
        window.history.replaceState({}, "", next.toString());
      }
    } catch { /* ignore */ } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [eventoId, loadResumen, loadDdResumen]);

  useEffect(() => {
    (async () => { await load(); })();
  }, [load]);

  /* Busqueda con debounce (400 ms); el primer render no dispara una segunda carga. */
  useEffect(() => {
    if (firstSearchRef.current) { firstSearchRef.current = false; return; }
    const timer = setTimeout(() => {
      setPage(1);
      void load(1, search, perPageRef.current, filtersRef.current);
    }, 400);
    return () => clearTimeout(timer);
  }, [search, load]);

  /* La bandeja es de un solo tipo: el tipo viaja siempre y no se puede quitar con los filtros. */
  const aplicarFiltros = (siguiente: SolicitudesListFiltros) => {
    const next = { ...siguiente, tipo };
    setFilters(next);
    setPage(1);
    void load(1, search, perPage, next);
  };

  const alternarEstado = (estado: string) => {
    aplicarFiltros({
      ...filters,
      dd: undefined,
      observadoPor: undefined,
      estado: filters.estado === estado ? undefined : estado,
    });
  };

  const alternarObservadoPor = (origen: "asociado" | "legal") => {
    const activo = filters.observadoPor === origen;
    aplicarFiltros({
      ...filters,
      dd: undefined,
      estado: undefined,
      observadoPor: activo ? undefined : origen,
    });
  };

  const alternarDd = (dd: string) => {
    aplicarFiltros({
      ...filters,
      estado: undefined,
      dd: filters.dd === dd ? undefined : dd,
    });
  };

  const limpiarFiltros = () => aplicarFiltros({});

  /* Clic en una etapa de Estadisticas: la bandeja muestra solo esa etapa (sin filtros de estado que la contradigan). */
  const nonceEtapaRef = useRef<number | null>(null);
  useEffect(() => {
    if (!filtroEtapaExterno || nonceEtapaRef.current === filtroEtapaExterno.nonce) return;
    nonceEtapaRef.current = filtroEtapaExterno.nonce;
    const next: SolicitudesListFiltros = { ...filtersRef.current, tipo, estado: undefined, observadoPor: undefined, dd: undefined, etapa: filtroEtapaExterno.etapa };
    setFilters(next);
    setFiltersOpen(true);
    setPage(1);
    void load(1, search, perPageRef.current, next);
  }, [filtroEtapaExterno, tipo, search, load]);

  const filtrosActivos = [
    filters.estado,
    filters.dd,
    filters.pais,
    filters.areaPendiente,
    filters.sgc,
    filters.contrato,
    filters.docsObservados ? "observados" : undefined,
    filters.observadoPor,
    filters.desde,
    filters.hasta,
    filters.moneda,
    filters.etapa,
    filters.orden && filters.orden !== SOLICITUDES_ORDEN.RECIENTES ? filters.orden : undefined,
  ].filter(Boolean).length;

  const handleExport = async (formato: "csv" | "xlsx") => {
    setExporting(formato);
    try {
      const filas: SolicitudRow[] = [];
      const perPageExport = 200;
      let pageExport = 1;
      while (filas.length < SOLICITUDES_EXPORT_MAX_FILAS) {
        const data = await solicitudesService.listar(eventoId, pageExport, perPageExport, search, undefined, filters);
        const lote = (data.data ?? []).filter((r) => r.flgActivo !== false);
        filas.push(...lote);
        if (lote.length === 0 || pageExport >= data.totalPages) break;
        pageExport += 1;
      }
      const seleccion = filas.slice(0, SOLICITUDES_EXPORT_MAX_FILAS);
      if (seleccion.length === 0) {
        toast.error("No hay solicitudes para exportar con los filtros actuales");
        return;
      }
      const datos = seleccion.map((row) => filaExportacion(row));

      if (formato === "csv") {
        const contenido = [SOLICITUDES_EXPORT_COLUMNAS.map(csvCelda).join(",")]
          .concat(datos.map((fila) => fila.map(csvCelda).join(",")))
          .join("\r\n");
        const blob = new Blob([`\uFEFF${contenido}`], { type: "text/csv;charset=utf-8" });
        archivoUtils.descargarBlob(blob, nombreArchivoExport("csv"));
      } else {
        const ExcelJS = (await import("exceljs")).default;
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet("Solicitudes");
        ws.columns = SOLICITUDES_EXPORT_COLUMNAS.map((titulo) => ({
          header: titulo,
          key: titulo,
          width: Math.max(14, titulo.length + 4),
        }));
        ws.addRows(datos);
        ws.getRow(1).font = { bold: true };
        const wsTecnica = wb.addWorksheet("Info técnica");
        wsTecnica.columns = SOLICITUDES_EXPORT_COLUMNAS_TECNICAS.map((titulo) => ({
          header: titulo,
          key: titulo,
          width: Math.max(14, titulo.length + 4),
        }));
        wsTecnica.addRows(seleccion.map((row) => filaExportacionTecnica(row, solicitudEstadoLabels)));
        wsTecnica.getRow(1).font = { bold: true };
        const buffer = await wb.xlsx.writeBuffer();
        const blob = new Blob([buffer as ArrayBuffer], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        });
        archivoUtils.descargarBlob(blob, nombreArchivoExport("xlsx"));
      }
      toast.success(`${seleccion.length} solicitud(es) exportadas`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo exportar la bandeja");
    } finally {
      setExporting(null);
    }
  };

  useAlertaNavigate(BANDEJAS_SOLICITUD[tipo].ruta, (row) => {
    if (typeof row.id !== "string" || typeof row.standCode !== "string") return;
    setDetailRow(row as SolicitudRow);
    setDetailOpen(true);
  });

  const handleReviewSaved = async (updated: SolicitudRow) => {
    try {
      /*
       * `detalle` no calcula la DD; solo la bandeja (`listar`) la incluye.
       * Si reemplazamos la fila solo con el detalle, el badge de DD se pierde
       * y aparece "Sin iniciar" despues de enviar el contrato o guardar una revision.
       */
      const [fresh, ddEstado] = await Promise.all([
        solicitudesService.detalle(updated.id),
        solicitudesService.ddEstado(updated.id).catch(() => null),
      ]);
      setRows((prev) =>
        prev.map((row) => {
          if (row.id !== fresh.id) return row;
          if (ddEstado) return { ...fresh, ddEstado };
          return row.ddEstado ? { ...fresh, ddEstado: row.ddEstado } : fresh;
        }),
      );
      setReviewRow(ddEstado ? { ...fresh, ddEstado } : fresh);
    } catch {
      setRows((prev) =>
        prev.map((row) =>
          row.id === updated.id
            ? { ...updated, ...(updated.ddEstado || !row.ddEstado ? {} : { ddEstado: row.ddEstado }) }
            : row,
        ),
      );
      setReviewRow(updated);
    }
  };

  const handleOpenReview = async (rowId: string) => {
    setLoadingDetail(true);
    setReviewOpen(true);
    try {
      const data = await solicitudesService.detalle(rowId);
      setReviewRow(data);
    } catch { /* ignore */ }
    setLoadingDetail(false);
  };

  const handleNotificar = async (modo: "automatico" | "personalizado", mensaje?: string) => {
    if (!notificarRow) return;
    setNotificarSending(true);
    setNotificarError(null);
    try {
      await solicitudesService.notificar({
        solicitudId: notificarRow.id,
        to: notificarRow.email ?? "",
        modo,
        mensaje: mensaje || undefined,
      });
      setNotificarOpen(false);
      setNotificarRow(null);
      toast.success("Notificacion enviada al cliente");
    } catch (e) {
      setNotificarError(e instanceof Error ? e.message : "Error de conexion");
    }
    setNotificarSending(false);
  };

  const canNotify = userPermissions.includes(PERMISSIONS.SOLICITUDES_NOTIFY) || userPermissions.includes(PERMISSIONS.ADMIN_FULL);

  /* Facturacion anticipada (solo bandeja regular): por fila y por lote sobre la pagina visible. */
  const puedeFacturacionAnticipada =
    tipo === SOLICITUDES_FILTRO_TIPO.REGULAR &&
    (userPermissions.includes(PERMISSIONS.FACTURACION_VIEW) || canNotify);
  const elegiblesFacturacion = puedeFacturacionAnticipada
    ? rows.filter((row) => elegibleFacturacionAnticipada(row)).slice(0, MAX_FACTURACION_ANTICIPADA_LOTE)
    : [];
  const pasarAFacturacion = async (seleccion: SolicitudRow[]) => {
    if (seleccion.length === 0) return;
    const codigos = seleccion.map((row) => codigoSolicitud(row.id)).join(", ");
    const ok = await confirm({
      title: FACTURACION_ANTICIPADA_TEXTOS.CONFIRMAR_TITULO,
      description: `${FACTURACION_ANTICIPADA_TEXTOS.CONFIRMAR_DESCRIPCION} Solicitudes (${seleccion.length}): ${codigos}.`,
      confirmLabel: FACTURACION_ANTICIPADA_TEXTOS.ACCION,
    });
    if (!ok) return;
    setPasandoFacturacion(true);
    try {
      const res = await solicitudesService.facturacionAnticipada({ solicitudIds: seleccion.map((row) => row.id) });
      if (res.exitosas > 0) toast.success(`${res.exitosas} solicitud(es) pasadas a Facturación`);
      for (const fallo of res.resultados.filter((r) => !r.ok)) {
        toast.error(`${codigoSolicitud(fallo.solicitudId)}: ${fallo.mensaje ?? FACTURACION_ANTICIPADA_TEXTOS.ERROR}`);
      }
      load(page, search, perPage);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : FACTURACION_ANTICIPADA_TEXTOS.ERROR);
    } finally {
      setPasandoFacturacion(false);
    }
  };

  const confirmDarDeBaja = async () => {
    if (!bajaRow) return;
    try {
      await solicitudesService.darDeBaja({ solicitudId: bajaRow.id });
      toast.success("Solicitud dada de baja");
      setBajaOpen(false);
      setBajaRow(null);
      load(page, search, perPage);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    }
  };

  const handleOrdenPago = async () => {
    if (!reviewRow) return;
    try {
      await solicitudesService.ordenPago({ solicitudId: reviewRow.id });
      toast.success("Orden de pago generada");
      setReviewOpen(false);
      load(page, search, perPage);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    }
  };

  const handleAtenderReevaluacion = async (accion: "aprobar" | "rechazar") => {
    if (!reevaluacionRow) return;
    const reevaluacion = reevaluacionRow.reevaluaciones?.find((r) => r.estado === ESTADOS_REEVALUACION.PENDIENTE);
    if (!reevaluacion) return;

    if (accion === "rechazar") {
      setReevaluacionAction("rechazar");
      return;
    }

    try {
      await solicitudesService.atenderReevaluacion({ reevaluacionId: reevaluacion.id, accion: "aprobar" });
      toast.success("Re-evaluacion aprobada. La solicitud vuelve a revision.");
      setReevaluacionOpen(false);
      setReevaluacionRow(null);
      load(page, search, perPage);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    }
  };

  const confirmRechazarReevaluacion = async () => {
    if (!reevaluacionRow) return;
    const reevaluacion = reevaluacionRow.reevaluaciones?.find((r) => r.estado === ESTADOS_REEVALUACION.PENDIENTE);
    if (!reevaluacion) return;
    try {
      await solicitudesService.atenderReevaluacion({ reevaluacionId: reevaluacion.id, accion: "rechazar" });
      toast.success("Re-evaluacion rechazada.");
      setReevaluacionOpen(false);
      setReevaluacionAction(null);
      setReevaluacionRow(null);
      load(page, search, perPage);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
      setReevaluacionAction(null);
    }
  };

  /* Contenido compartido por la tabla (desktop) y las tarjetas (celular/tablet). */
  const renderDd = (row: SolicitudRow) => (
    <div className="space-y-1">
      {ddApta(row) ? (
        <Badge className={`pointer-events-none gap-1 text-[10px] ${BADGE_STYLES.SUCCESS}`}>
          <CheckCircle2 className="h-2.5 w-2.5" />
          <span>{SOLICITUDES_DD_APTITUD_LABELS[SOLICITUDES_DD_APTITUD.APTO]}</span>
        </Badge>
      ) : (
        <>
          <Badge className={`pointer-events-none gap-1 text-[10px] ${BADGE_STYLES.DESTRUCTIVE}`}>
            <XCircle className="h-2.5 w-2.5" />
            <span>{SOLICITUDES_DD_APTITUD_LABELS[SOLICITUDES_DD_APTITUD.NO_APTO]}</span>
          </Badge>
          <span className="block text-[10px] leading-snug text-muted-foreground">
            {SOLICITUDES_DD_MENSAJES.CONTACTAR_DD}
          </span>
        </>
      )}
    </div>
  );

  const renderRevision = (row: SolicitudRow) => {
    const esPabellonInternacional = esSolicitudAdministrativa(row.tipo);
    /* Dos lineas (revision y Facturacion): reservas administrativas y facturacion anticipada del alquiler regular. */
    const dosLineas = esPabellonInternacional || Boolean(row.facturacionAnticipadaAt);
    const estatusPendientePagoDuplicado =
      row.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE_PAGO &&
      row.estadoPago === ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO;
    return (
      <div className="space-y-1.5">
        {(!dosLineas || !estatusPendientePagoDuplicado) && (
        <div className="space-y-0.5">
          {dosLineas && (
            <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
              Revisión
            </span>
          )}
          {row.estadoSolicitud === ESTADOS_SOLICITUD.APROBADO ? (
            <Badge className={`text-[10px] pointer-events-none ${BADGE_STYLES.SUCCESS}`}>
              <CheckCircle2 className="mr-0.5 h-2.5 w-2.5" />
              {solicitudEstadoLabels[ESTADOS_SOLICITUD.APROBADO] ?? "Aprobado"}
            </Badge>
          ) : row.estadoSolicitud === ESTADOS_SOLICITUD.RECHAZADO ? (
            <Badge className={`text-[10px] pointer-events-none ${BADGE_STYLES.DESTRUCTIVE}`}>
              <XCircle className="mr-0.5 h-2.5 w-2.5" />
              {solicitudEstadoLabels[ESTADOS_SOLICITUD.RECHAZADO] ?? "Rechazado"}
            </Badge>
          ) : row.estadoSolicitud === ESTADOS_SOLICITUD.EN_PROCESO ? (
            <Badge className={`text-[10px] pointer-events-none ${BADGE_STYLES.INFO}`}>
              <Clock className="mr-0.5 h-2.5 w-2.5" />
              {solicitudEstadoLabels[ESTADOS_SOLICITUD.EN_PROCESO] ?? "En proceso"}
            </Badge>
          ) : row.estadoSolicitud === ESTADOS_SOLICITUD.PAGADO ? (
            <Badge className={`text-[10px] pointer-events-none ${BADGE_STYLES.SUCCESS}`}>
              <CheckCircle2 className="mr-0.5 h-2.5 w-2.5" />
              {solicitudEstadoLabels[ESTADOS_SOLICITUD.PAGADO] ?? "Pagado"}
            </Badge>
          ) : row.estadoSolicitud === ESTADOS_SOLICITUD.OBSERVADO || tieneObservacion(row) ? (
            <Badge className={`max-w-full whitespace-normal text-left text-[10px] leading-tight pointer-events-none ${BADGE_STYLES.WARNING}`}>
              <AlertCircle className="mr-0.5 h-2.5 w-2.5 shrink-0" />
              <span>
                {solicitudEstadoLabels[ESTADOS_SOLICITUD.OBSERVADO] ?? "Observado"} por{" "}
                {areasObservadas(row).join(" · ") || "area no identificada"}
              </span>
            </Badge>
          ) : row.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE_PAGO ? (
            <Badge className={`text-[10px] pointer-events-none ${BADGE_STYLES.INDIGO}`}>
              <Clock className="mr-0.5 h-2.5 w-2.5" />
              {solicitudEstadoLabels[ESTADOS_SOLICITUD.PENDIENTE_PAGO] ?? "Pendiente Pago"}
            </Badge>
          ) : row.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE ? (
            <Badge className={`text-[10px] pointer-events-none ${BADGE_STYLES.WARNING}`}>
              <Clock className="mr-0.5 h-2.5 w-2.5" />
              {solicitudEstadoLabels[ESTADOS_SOLICITUD.PENDIENTE] ?? "Pendiente"}
            </Badge>
          ) : null}
        </div>
        )}
        {dosLineas && row.estadoPago && (
          <div className="space-y-0.5">
            <span className="block text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
              Facturación
            </span>
            {row.estadoPago === ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO && (
              <Badge
                className={`text-[10px] pointer-events-none ${BADGE_STYLES.INDIGO}`}
                title={esSolicitudAdministrativa(row.tipo) ? (row.tipo === TIPOS_SOLICITUD.RESERVA_EMPRESA ? "Pabellón Internacional" : "Stands y auspicios") : undefined}
              >
                <Clock className="mr-0.5 h-2.5 w-2.5" />
                {ESTADOS_PAGO_SOLICITUD_LABELS[ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO]}
              </Badge>
            )}
            {row.estadoPago === ESTADOS_PAGO_SOLICITUD.PAGADO && (
              <Badge className={`text-[10px] pointer-events-none ${BADGE_STYLES.SUCCESS}`}>
                <CheckCircle2 className="mr-0.5 h-2.5 w-2.5" />
                {ESTADOS_PAGO_SOLICITUD_LABELS[ESTADOS_PAGO_SOLICITUD.PAGADO]}
              </Badge>
            )}
            {pendienteAprobacionLegal(row) && (
              <Badge className={`max-w-full whitespace-normal text-left text-[10px] leading-tight pointer-events-none ${BADGE_STYLES.WARNING}`}>
                <AlertCircle className="mr-0.5 h-2.5 w-2.5 shrink-0" />
                <span>{FACTURACION_ANTICIPADA_TEXTOS.PENDIENTE_LEGAL}</span>
              </Badge>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderAcciones = (row: SolicitudRow) => (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-xs text-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-primary lg:w-8 lg:px-0 lg:text-muted-foreground"
            aria-label="Ver detalle"
            onClick={() => { setDetailRow(row); setDetailOpen(true); }}
          >
            <PanelRightOpen className="h-4 w-4" />
            <span className="lg:hidden">Detalle</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top"><span>Ver detalle, documentos e historial</span></TooltipContent>
      </Tooltip>
      {userPermissions.includes(PERMISSIONS.ADMIN_FULL) && puedeEditarPlan(row) && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground" aria-label="Editar reserva" onClick={() => setEditarPlanRow(row)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top"><span>Editar reserva (3 pasos)</span></TooltipContent>
        </Tooltip>
      )}
      {puedeEditarCuotasSolicitud(userPermissions) && motivoNoEditarCuotasSolicitud(row) === null && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground" aria-label={EDICION_CUOTAS_SOLICITUD_TEXTOS.ACCION} onClick={() => setEditarCuotasRow(row)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top"><span>{EDICION_CUOTAS_SOLICITUD_TEXTOS.ACCION} (fechas y montos)</span></TooltipContent>
        </Tooltip>
      )}
      {hasViewPerm &&
        puedeRevisar(row) &&
        (!row.ddEstado?.requiereDeclaracionVigencia ||
          userPermissions.includes(PERMISSIONS.ADMIN_FULL)) && (
        <Button variant="default" size="sm" className="h-8 gap-1.5 px-2.5 text-xs lg:w-8 lg:px-0 xl:w-auto xl:px-2.5" aria-label="Revisar" title="Revisar" onClick={() => handleOpenReview(row.id)}>
          <ClipboardCheck className="h-3.5 w-3.5" />
          <span className="lg:hidden xl:inline">Revisar</span>
        </Button>
      )}
      {esSolicitudAdministrativa(row.tipo) &&
        (row.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
          row.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED) && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild variant="outline" size="sm" className="h-8 w-8 p-0 border-warning/50 text-warning">
              <a href={`/dashboard/solicitudes/${encodeURIComponent(row.id)}/subsanar-sgc`} aria-label="Subsanar SGC">
                <ShieldAlert className="h-3.5 w-3.5" />
              </a>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top"><span>Subsanar SGC</span></TooltipContent>
        </Tooltip>
      )}
      {puedeFacturacionAnticipada && elegibleFacturacionAnticipada(row) && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
              aria-label={FACTURACION_ANTICIPADA_TEXTOS.ACCION}
              disabled={pasandoFacturacion}
              onClick={() => { void pasarAFacturacion([row]); }}>
              <CreditCard className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top"><span>{FACTURACION_ANTICIPADA_TEXTOS.ACCION} (sin esperar al SGC)</span></TooltipContent>
        </Tooltip>
      )}
      {estaRechazada(row) && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-destructive hover:text-destructive"
              onClick={() => { setBajaRow(row); setBajaOpen(true); }}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top"><span>Dar de baja</span></TooltipContent>
        </Tooltip>
      )}
      {canNotify && estaRechazada(row) && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 w-8 p-0"
              onClick={() => { setNotificarRow(row); setNotificarOpen(true); }}>
              <Send className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top"><span>Notificar rechazo</span></TooltipContent>
        </Tooltip>
      )}
      {tieneReevaluacionPendiente(row) && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="default" size="sm" className="h-8 w-8 p-0 bg-warning hover:bg-warning/90"
              onClick={() => { setReevaluacionRow(row); setReevaluacionOpen(true); }}>
              <AlertTriangle className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top"><span>Solicitud de re-evaluacion pendiente</span></TooltipContent>
        </Tooltip>
      )}
      {estaPendientePago(row) && !row.tieneFacturacion && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="default" size="sm" className="h-8 w-8 p-0 bg-primary hover:bg-primary/90"
              onClick={async () => {
                try {
                  await solicitudesService.ordenPago({ solicitudId: row.id });
                  toast.success("Facturacion generada");
                  load(page, search, perPage);
                } catch (e) { toast.error(e instanceof Error ? e.message : "Error al generar facturacion"); }
              }}>
              <CreditCard className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top"><span>Generar facturacion</span></TooltipContent>
        </Tooltip>
      )}
    </div>
  );

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
        <StatsCard title="Pendientes" value={resumen.pendientes} icon={<Clock className="h-4 w-4" />} chip={{ texto: "Sin iniciar revision", variante: "muted" }} onClick={() => alternarEstado(ESTADOS_SOLICITUD.PENDIENTE)} active={filters.estado === ESTADOS_SOLICITUD.PENDIENTE} />
        <StatsCard title="En revision" value={resumen.enRevision} icon={<Eye className="h-4 w-4" />} chip={{ texto: "Requieren decision", variante: "primary" }} onClick={() => alternarEstado(ESTADOS_SOLICITUD.EN_PROCESO)} active={filters.estado === ESTADOS_SOLICITUD.EN_PROCESO} />
        <StatsCard title="Observadas por Asociado" value={resumen.observadasAsociado} icon={<AlertTriangle className="h-4 w-4" />} chip={{ texto: "Esperando correccion", variante: "gold" }} onClick={() => alternarObservadoPor("asociado")} active={filters.observadoPor === "asociado"} />
        <StatsCard title="Observadas por Legal" value={resumen.observadasLegal} icon={<AlertTriangle className="h-4 w-4" />} chip={{ texto: "SGC / Legal", variante: "gold" }} onClick={() => alternarObservadoPor("legal")} active={filters.observadoPor === "legal"} />
        <StatsCard title="Aprobadas" value={resumen.aprobadas} icon={<CheckCircle2 className="h-4 w-4" />} chip={{ texto: "Listas para continuar", variante: "primary" }} onClick={() => alternarEstado(ESTADOS_SOLICITUD.APROBADO)} active={filters.estado === ESTADOS_SOLICITUD.APROBADO} />
        <StatsCard title="DD APTAS" value={ddResumen.aptas} icon={<CheckCircle2 className="h-4 w-4" />} chip={{ texto: "Aptas para contratar", variante: "primary" }} onClick={() => alternarDd(SOLICITUDES_FILTRO_DD.APTAS)} active={filters.dd === SOLICITUDES_FILTRO_DD.APTAS} />
        <StatsCard title="DD NO APTAS" value={ddResumen.noAptas} icon={<XCircle className="h-4 w-4" />} chip={{ texto: SOLICITUDES_DD_MENSAJES.CHIP_NO_APTAS, variante: "gold" }} onClick={() => alternarDd(SOLICITUDES_FILTRO_DD.NO_APTAS)} active={filters.dd === SOLICITUDES_FILTRO_DD.NO_APTAS} />
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm font-semibold text-primary">En bandeja</span>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                {pagination.total} {pagination.total === 1 ? "activa" : "activas"}
              </span>
              {filtrosActivos > 0 && (
                <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.INFO}`}>
                  <span>{filtrosActivos} filtro(s)</span>
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {elegiblesFacturacion.length > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-xs" disabled={pasandoFacturacion || loading}
                      onClick={() => { void pasarAFacturacion(elegiblesFacturacion); }}>
                      <CreditCard className="h-3.5 w-3.5" />
                      <span>{FACTURACION_ANTICIPADA_TEXTOS.ACCION_LOTE} ({elegiblesFacturacion.length})</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top"><span>Solicitudes de esta página con Asociado aprobado, contrato firmado y DD APTA, aún sin aprobación del SGC</span></TooltipContent>
                </Tooltip>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-xs" disabled={exporting !== null || loading}>
                    <Download className={`h-3.5 w-3.5 ${exporting ? "animate-pulse" : ""}`} />
                    <span>{exporting ? "Exportando..." : "Exportar"}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel><span>Bandeja filtrada ({pagination.total})</span></DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={exporting !== null} onSelect={() => { void handleExport("xlsx"); }}>
                    <FileSpreadsheet className="mr-2 h-3.5 w-3.5" />
                    <span>Excel (.xlsx)</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={exporting !== null} onSelect={() => { void handleExport("csv"); }}>
                    <FileText className="mr-2 h-3.5 w-3.5" />
                    <span>CSV (.csv)</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 w-8 shrink-0 p-0" onClick={() => load(page, search, perPage, filters)} disabled={loading}>
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent><span>Recargar</span></TooltipContent>
              </Tooltip>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative w-full sm:flex-1">
              <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Buscar por empresa, stand, correo, contrato o código..." value={search} onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { setPage(1); load(1, e.currentTarget.value, perPage, filters); } }}
                className="h-8 border-border bg-secondary pl-8 text-xs placeholder:text-muted-foreground/60 focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary" />
            </div>
            <Button
              variant={filtersOpen ? "default" : "outline"}
              size="sm"
              className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filtros</span>
              {filtrosActivos > 0 && (
                <span className="rounded-full bg-primary-foreground/20 px-1.5 text-[10px] font-bold">{filtrosActivos}</span>
              )}
            </Button>
            <Select value={String(perPage)} onValueChange={(v) => { setPerPage(Number(v)); setPage(1); load(1, search, Number(v), filters); }}>
              <SelectTrigger className="h-8 w-[70px] shrink-0 border-border text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[5, 10, 15, 50].map((n) => (
                  <SelectItem key={n} value={String(n)}><span>{n}</span></SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {filtersOpen && (
            <div className="grid gap-2 rounded-lg border border-border bg-secondary/40 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-estado">Estado</label>
                <Select
                  value={filters.estado ?? "todos"}
                  onValueChange={(v) => aplicarFiltros({
                    ...filters,
                    estado: v === "todos" ? undefined : v,
                    observadoPor: v === ESTADOS_SOLICITUD.OBSERVADO ? filters.observadoPor : undefined,
                  })}
                >
                  <SelectTrigger id="filtro-estado" className="h-8 border-border text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos"><span>Todos los estados</span></SelectItem>
                    {Object.values(ESTADOS_SOLICITUD).map((estado) => (
                      <SelectItem key={estado} value={estado}><span>{solicitudEstadoLabels[estado] ?? ESTADOS_SOLICITUD_LABELS[estado]}</span></SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-etapa">Etapa</label>
                <Select
                  value={filters.etapa ?? "todas"}
                  onValueChange={(v) => aplicarFiltros({ ...filters, etapa: v === "todas" ? undefined : v })}
                >
                  <SelectTrigger id="filtro-etapa" className="h-8 border-border text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas"><span>Todas las etapas</span></SelectItem>
                    {ORDEN_EMBUDO_ETAPAS_SOLICITUD.map((etapa) => (
                      <SelectItem key={etapa} value={etapa}><span>{ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS[etapa]}</span></SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-moneda">Moneda</label>
                <Select
                  value={filters.moneda ?? "todas"}
                  onValueChange={(v) => aplicarFiltros({ ...filters, moneda: v === "todas" ? undefined : v })}
                >
                  <SelectTrigger id="filtro-moneda" className="h-8 border-border text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas"><span>Soles y dólares</span></SelectItem>
                    {Object.values(MONEDAS_SOLICITUD).map((moneda) => (
                      <SelectItem key={moneda} value={moneda}><span>{MONEDAS_SOLICITUD_LABELS[moneda]}</span></SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-observado-por">Observado por</label>
                <Select
                  value={filters.observadoPor ?? "todos"}
                  onValueChange={(v) => aplicarFiltros({
                    ...filters,
                    estado: undefined,
                    observadoPor: v === "todos" ? undefined : v as "asociado" | "legal",
                  })}
                >
                  <SelectTrigger id="filtro-observado-por" className="h-8 border-border text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos"><span>Todas las areas</span></SelectItem>
                    <SelectItem value="asociado"><span>Asociado</span></SelectItem>
                    <SelectItem value="legal"><span>Legal / SGC</span></SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-pais">País</label>
                <PaisSelect
                  id="filtro-pais"
                  value={filters.pais ?? ""}
                  onChange={(pais) => aplicarFiltros({ ...filters, pais: pais || undefined })}
                  placeholder="Todos los países"
                  triggerClassName="h-8 text-xs"
                  conteos={conteoPaises}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-area">Revision pendiente</label>
                <Select
                  value={filters.areaPendiente ?? "todas"}
                  onValueChange={(v) => aplicarFiltros({ ...filters, areaPendiente: v === "todas" ? undefined : v })}
                >
                  <SelectTrigger id="filtro-area" className="h-8 border-border text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas"><span>Cualquier area</span></SelectItem>
                    {Object.values(REVISION_AREAS).map((area) => (
                      <SelectItem key={area} value={area}><span>{REVISION_AREA_LABELS[area]}</span></SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-sgc">Expediente SGC</label>
                <Select
                  value={filters.sgc ?? "todos"}
                  onValueChange={(v) => aplicarFiltros({ ...filters, sgc: v === "todos" ? undefined : v })}
                >
                  <SelectTrigger id="filtro-sgc" className="h-8 border-border text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos"><span>Cualquier estado SGC</span></SelectItem>
                    {Object.values(SOLICITUDES_FILTRO_SGC).map((valor) => (
                      <SelectItem key={valor} value={valor}><span>{SOLICITUDES_FILTRO_SGC_LABELS[valor]}</span></SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-contrato">Contrato</label>
                <Select
                  value={filters.contrato ?? "todos"}
                  onValueChange={(v) => aplicarFiltros({ ...filters, contrato: v === "todos" ? undefined : v })}
                >
                  <SelectTrigger id="filtro-contrato" className="h-8 border-border text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos"><span>Cualquier contrato</span></SelectItem>
                    {Object.values(SOLICITUDES_FILTRO_CONTRATO).map((valor) => (
                      <SelectItem key={valor} value={valor}><span>{SOLICITUDES_FILTRO_CONTRATO_LABELS[valor]}</span></SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-observados">Documentos</label>
                <Select
                  value={filters.docsObservados ? "observados" : "todos"}
                  onValueChange={(v) => aplicarFiltros({ ...filters, docsObservados: v === "observados" ? true : undefined })}
                >
                  <SelectTrigger id="filtro-observados" className="h-8 border-border text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos"><span>Todos los documentos</span></SelectItem>
                    <SelectItem value="observados"><span>Solo con documentos observados</span></SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-desde">Creada desde</label>
                <Input id="filtro-desde" type="date" value={filters.desde ?? ""}
                  onChange={(e) => aplicarFiltros({ ...filters, desde: e.target.value || undefined })}
                  className="h-8 border-border bg-background text-xs" />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-hasta">Creada hasta</label>
                <Input id="filtro-hasta" type="date" value={filters.hasta ?? ""}
                  onChange={(e) => aplicarFiltros({ ...filters, hasta: e.target.value || undefined })}
                  className="h-8 border-border bg-background text-xs" />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-medium uppercase text-muted-foreground" htmlFor="filtro-orden">Orden</label>
                <Select
                  value={filters.orden ?? SOLICITUDES_ORDEN.RECIENTES}
                  onValueChange={(v) => aplicarFiltros({ ...filters, orden: v })}
                >
                  <SelectTrigger id="filtro-orden" className="h-8 border-border text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.values(SOLICITUDES_ORDEN).map((valor) => (
                      <SelectItem key={valor} value={valor}><span>{SOLICITUDES_ORDEN_LABELS[valor]}</span></SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end">
                <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs text-muted-foreground" onClick={limpiarFiltros} disabled={filtrosActivos === 0}>
                  <X className="h-3.5 w-3.5" />
                  <span>Limpiar filtros</span>
                </Button>
              </div>
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-3 pt-4">

          {loading ? (
            <TableSkeleton rows={perPage} columns={9} />
          ) : rows.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-muted-foreground">
                {filtrosActivos > 0 || search ? "No hay solicitudes que coincidan con los filtros." : "No hay solicitudes de alquiler pendientes."}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {filtrosActivos > 0 || search ? "Ajusta o limpia los filtros para ver mas resultados." : "Cuando un expositor solicite una reserva, aparecera aqui para su revision."}
              </p>
            </div>
          ) : (
            <>
              {/* Celular y tablet: una tarjeta por solicitud, sin scroll horizontal. */}
              <ul className="space-y-2 lg:hidden">
                {rows.map((row) => (
                  <li key={row.id} className="rounded-lg border border-border bg-card p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary">
                            {row.standCodes?.length > 1 ? `${row.standCodes.length} stands` : row.standCode}
                          </span>
                          {row.bloqueId && <span className="font-mono text-[10px] text-muted-foreground">{row.bloqueId}</span>}
                          <span className="font-mono text-[10px] text-muted-foreground" title="Código de solicitud">#{codigoSolicitud(row.id)}</span>
                        </div>
                        <p className="mt-1 break-words text-sm font-medium text-foreground">{row.empresa ?? "-"}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                          <DdPaisBandera pais={row.pais} />
                          <span>{row.pais ? nombrePais(row.pais) : "Sin país"}</span>
                          <span aria-hidden="true">·</span>
                          <span>{dateUtils.formatDateTime(row.createdAt)}</span>
                        </p>
                        {row.email && <p className="mt-0.5 truncate text-[11px] text-muted-foreground" title={row.email}>{row.email}</p>}
                      </div>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      <EtapaSolicitudBadge etapa={etapaSeguimientoSolicitud(row)} />
                      {renderDd(row)}
                    </div>
                    <div className="mt-2 flex flex-wrap items-end justify-between gap-2 border-t border-border pt-2">
                      <div className="min-w-0">{renderRevision(row)}</div>
                      <div className="ml-auto">{renderAcciones(row)}</div>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Desktop: tabla de ancho fijo; las columnas secundarias aparecen segun el espacio. */}
              <div className="hidden overflow-hidden rounded-lg border border-border lg:block">
                <Table className="w-full table-fixed">
                  <TableHeader>
                    <TableRow className="bg-secondary">
                      <TableHead className="w-[92px]"><span className="text-[10px] uppercase">Stand</span></TableHead>
                      <TableHead><span className="text-[10px] uppercase">Empresa</span></TableHead>
                      <TableHead className="hidden w-[120px] xl:table-cell"><span className="text-[10px] uppercase">País</span></TableHead>
                      <TableHead className="w-[118px]"><span className="text-[10px] uppercase">Debida diligencia</span></TableHead>
                      <TableHead className="hidden w-[200px] 2xl:table-cell"><span className="text-[10px] uppercase">Usuario</span></TableHead>
                      <TableHead className="w-[150px]"><span className="text-[10px] uppercase">Revision</span></TableHead>
                      <TableHead className="hidden w-[108px] xl:table-cell"><span className="text-[10px] uppercase">Fecha</span></TableHead>
                      <TableHead className="w-[112px] text-right xl:w-[156px]"><span className="text-[10px] uppercase">Accion</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id} className="transition-colors hover:bg-secondary/60">
                        <TableCell className="align-top font-medium">
                          <span className="inline-flex items-center rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary">
                            {row.standCodes?.length > 1 ? `${row.standCodes.length} stands` : row.standCode}
                          </span>
                          {row.bloqueId && <span className="mt-0.5 block truncate font-mono text-[10px] font-normal text-muted-foreground">{row.bloqueId}</span>}
                        </TableCell>
                        <TableCell className="align-top text-xs text-foreground">
                          <span className="line-clamp-2 whitespace-normal break-words" title={row.empresa ?? ""}>{row.empresa ?? "-"}</span>
                          <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground" title="Código de solicitud">#{codigoSolicitud(row.id)}</span>
                          <span className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground xl:hidden">
                            <DdPaisBandera pais={row.pais} />
                            <span className="truncate">{row.pais ? nombrePais(row.pais) : "Sin país"}</span>
                          </span>
                        </TableCell>
                        <TableCell className="hidden align-top xl:table-cell">
                          <span className="flex items-center gap-1.5 text-xs text-foreground">
                            <DdPaisBandera pais={row.pais} />
                            <span className="truncate">{row.pais ? nombrePais(row.pais) : "Sin país"}</span>
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-normal align-top">{renderDd(row)}</TableCell>
                        <TableCell className="hidden align-top 2xl:table-cell">
                          <span className="block truncate text-xs text-foreground" title={row.nombreUsuario ?? ""}>{row.nombreUsuario ?? "—"}</span>
                          <span className="block truncate text-[11px] text-muted-foreground" title={row.email ?? ""}>{row.email ?? "—"}</span>
                        </TableCell>
                        <TableCell className="whitespace-normal align-top">{renderRevision(row)}</TableCell>
                        <TableCell className="hidden whitespace-normal align-top text-xs text-muted-foreground xl:table-cell">
                          {dateUtils.formatDateTime(row.createdAt)}
                        </TableCell>
                        <TableCell className="px-1 text-right align-top">{renderAcciones(row)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs text-muted-foreground">
                  {pagination.total} resultados {"\u2014"} página {pagination.page} de {pagination.totalPages || 1}
                </span>
                <Pagination
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  onPageChange={(p) => { setPage(p); load(p, search, perPage); }}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Detalle: panel lateral con pestanas */}
      <SolicitudDetallePanel
        row={detailRow}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        documentoEstadoLabels={documentoEstadoLabels}
        estadoLabels={solicitudEstadoLabels}
        onVerImagenes={(images, idx) => setImgCarousel({ images, idx })}
        puedeElegirTitularContrato={
          userPermissions.includes(PERMISSIONS.ADMIN_FULL) || userPermissions.includes(PERMISSIONS.SOLICITUDES_UPLOAD)
        }
        puedeModificarEmpresas={
          userPermissions.includes(PERMISSIONS.ADMIN_FULL) || userPermissions.includes(PERMISSIONS.EMPRESAS_MANAGE)
        }
        onContratoActualizado={() => { void load(); }}
        onIrARevision={
          hasViewPerm &&
          detailRow &&
          (!estaPendientePago(detailRow) || esSolicitudAdministrativa(detailRow.tipo)) &&
          (!detailRow.ddEstado?.requiereDeclaracionVigencia || userPermissions.includes(PERMISSIONS.ADMIN_FULL))
            ? () => {
                setDetailOpen(false);
                setReviewRow(detailRow);
                setReviewOpen(true);
              }
            : null
        }
      />

      {/* Review dialog */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[92vh] flex flex-col !px-0 !py-0 overflow-hidden">
          {loadingDetail ? (
            <div className="flex items-center justify-center py-16">
              <p className="text-sm text-muted-foreground">Cargando solicitud...</p>
            </div>
          ) : reviewRow ? (
            <SolicitudReview
              key={reviewRow.id}
              row={reviewRow}
              userPermissions={userPermissions}
              onSaved={handleReviewSaved}
              onClose={() => setReviewOpen(false)}
              onOrdenPago={handleOrdenPago}
            />
          ) : (
            <div className="flex items-center justify-center py-16">
              <p className="text-sm text-muted-foreground">No se pudo cargar la solicitud.</p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Notificar dialog */}
      <Dialog open={notificarOpen} onOpenChange={setNotificarOpen}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] flex flex-col !px-0 !py-0 overflow-hidden">
          {notificarRow && (
            <NotificarModal
              standCode={notificarRow.standCode}
              empresa={notificarRow.empresa ?? "—"}
              tipoStand={notificarRow.tipoStand}
              email={notificarRow.email ?? ""}
              revisiones={notificarRow.revisiones}
              onSend={handleNotificar}
              onClose={() => { setNotificarOpen(false); setNotificarRow(null); }}
              sending={notificarSending}
              error={notificarError}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Re-evaluacion dialog */}
      <Dialog open={reevaluacionOpen} onOpenChange={setReevaluacionOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle><span>Solicitud de re-evaluacion</span></DialogTitle>
          </DialogHeader>
          {reevaluacionRow && (
            <div className="space-y-3 text-sm">
              <div className="rounded-lg border bg-muted/20 p-3 text-xs">
                <div><span className="text-muted-foreground">Stand:</span> <span className="font-mono font-medium">{reevaluacionRow.standCode}</span></div>
                {reevaluacionRow.empresa && <div><span className="text-muted-foreground">Empresa:</span> <span>{reevaluacionRow.empresa}</span></div>}
                <div><span className="text-muted-foreground">Estado:</span> <Badge className={`text-[10px] pointer-events-none ${BADGE_STYLES.DESTRUCTIVE}`}>Rechazado</Badge></div>
              </div>
              {(() => {
                const reev = reevaluacionRow.reevaluaciones?.find((r: { estado: string }) => r.estado === ESTADOS_REEVALUACION.PENDIENTE);
                if (!reev) return null;
                return (
                  <>
                    {reev.motivo && (
                      <div className="rounded-lg border bg-warning/10 p-3">
                        <p className="text-[10px] font-semibold text-warning mb-1">Justificacion del cliente:</p>
                        <p className="text-xs text-foreground italic">&quot;{reev.motivo}&quot;</p>
                      </div>
                    )}
                    {reev.documentos && Array.isArray(reev.documentos) && (reev.documentos as string[]).length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground mb-1">Documentos adjuntos:</p>
                        <div className="space-y-0.5">
                          {(reev.documentos as string[]).map((url: string, i: number) => (
                            <a key={i} href={url} target="_blank" className="flex items-center gap-1.5 text-xs text-primary hover:underline">
                              <FileText className="h-3 w-3" /> {url.split("/").pop()}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                    {reev.createdBy && (
                      <p className="text-[11px] text-muted-foreground">Enviada por: {reev.createdBy}</p>
                    )}
                  </>
                );
              })()}
              <div className="flex gap-2">
                <Button variant="default" size="sm" className="flex-1 rounded-full text-xs bg-primary hover:bg-primary/90"
                  onClick={() => handleAtenderReevaluacion("aprobar")}>
                  <span>Aprobar</span>
                </Button>
                <Button variant="destructive" size="sm" className="flex-1 rounded-full text-xs"
                  onClick={() => handleAtenderReevaluacion("rechazar")}>
                  <span>Rechazar</span>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm rechazar re-evaluacion */}
      <Dialog open={reevaluacionAction === "rechazar"} onOpenChange={() => setReevaluacionAction(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle><span>Confirmar rechazo</span></DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Al rechazar, la solicitud se eliminara y el stand volvera a estar disponible.</p>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" size="sm" className="flex-1 rounded-full text-xs" onClick={() => setReevaluacionAction(null)}>
              <span>Cancelar</span>
            </Button>
            <Button variant="destructive" size="sm" className="flex-1 rounded-full text-xs"
              onClick={confirmRechazarReevaluacion}>
              <span>Si, rechazar</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dar de baja confirm */}
      <Dialog open={bajaOpen} onOpenChange={setBajaOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle><span>Dar de baja solicitud</span></DialogTitle>
          </DialogHeader>
          {bajaRow && (
            <div className="space-y-3 text-sm">
              <div className="text-xs text-muted-foreground">
                La solicitud del stand <strong className="font-mono">{bajaRow.standCode}</strong> esta en estado <Badge className={`text-[10px] pointer-events-none ${BADGE_STYLES.DESTRUCTIVE}`}>Rechazado</Badge>.
              </div>
              <p className="text-xs text-muted-foreground">Al darla de baja, se eliminara logicamente y el stand volvera a estar disponible.</p>
              <div className="flex gap-2 pt-2">
                <Button variant="outline" size="sm" className="flex-1 rounded-full text-xs" onClick={() => setBajaOpen(false)}>
                  <span>Cancelar</span>
                </Button>
                <Button variant="destructive" size="sm" className="flex-1 rounded-full text-xs" onClick={confirmDarDeBaja}>
                  <span>Si, dar de baja</span>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {editarPlanRow && (
        <EditarReservaEmpresaWizard
          solicitud={editarPlanRow}
          onClose={() => setEditarPlanRow(null)}
          onSaved={() => { void load(); }}
        />
      )}

      <EditarCuotasSolicitudDialog
        solicitud={editarCuotasRow}
        onOpenChange={(abierto) => { if (!abierto) setEditarCuotasRow(null); }}
        onGuardado={() => { void load(); }}
      />

      {imgCarousel && (
        <Dialog open={true} onOpenChange={() => setImgCarousel(null)}>
          <DialogContent className="sm:max-w-2xl bg-black/90 border-slate-700">
            <Button type="button" variant="ghost" size="icon"
              className="absolute left-2 top-1/2 z-10 h-auto w-auto -translate-y-1/2 rounded-full bg-white/20 p-2 text-white hover:bg-white/40 hover:text-white"
              onClick={() => setImgCarousel((prev) => prev ? { ...prev, idx: Math.max(0, prev.idx - 1) } : null)}
              disabled={imgCarousel.idx === 0}
            >
              <span className="text-lg">‹</span>
            </Button>
            <Image width={1200} height={800} src={imgCarousel.images[imgCarousel.idx] ?? ""} alt={`Imagen ${imgCarousel.idx + 1}`} className="max-h-[70vh] w-full object-contain" />
            <Button type="button" variant="ghost" size="icon"
              className="absolute right-2 top-1/2 z-10 h-auto w-auto -translate-y-1/2 rounded-full bg-white/20 p-2 text-white hover:bg-white/40 hover:text-white"
              onClick={() => setImgCarousel((prev) => prev ? { ...prev, idx: Math.min(prev.images.length - 1, prev.idx + 1) } : null)}
              disabled={imgCarousel.idx === imgCarousel.images.length - 1}
            >
              <span className="text-lg">›</span>
            </Button>
            <p className="text-center text-xs text-white/60">{imgCarousel.idx + 1} / {imgCarousel.images.length}</p>
          </DialogContent>
        </Dialog>
      )}
      {confirmDialog}
    </>
  );
}

export function SolicitudesManager({ eventoId, tipo, filtroEtapaExterno }: SolicitudesManagerProps) {
  return (
    <Suspense fallback={null}>
      <SolicitudesManagerContent eventoId={eventoId} tipo={tipo} filtroEtapaExterno={filtroEtapaExterno} />
    </Suspense>
  );
}
