"use client";

import { editaCuotasDesdeFacturacion, esSolicitudAdministrativa, esSolicitudConAuspicios } from "@/lib/shared/utils/tipo-solicitud";
import { empresasContratoFacturacion } from "@/lib/client/api/services/empresas-contrato-service";
import { admiteEmpresasContrato, puedeCambiarEmpresasEnFacturacion } from "@/lib/shared/utils/empresas-contrato";
import { numeroSolicitudIImp } from "@/lib/shared/utils/numero-solicitud";
import { Fragment, useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, Badge, Button, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Dialog, DialogContent, DialogHeader, DialogTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from "@nrivera-iimp/ui-kit-iimp";
import { CreditCard, CheckCircle2, Clock, Download, ExternalLink, Eye, Info, Loader2, Check, Plus, Search, Pencil, Trash2, X, Upload, FileText, Archive, Receipt, XCircle, Bell, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { internalApi } from "@/lib/client/api/services/internal-api";
import type { EliminarFacturacionResponseDTO } from "@/types/dto/facturacion";
import { facturacionService } from "@/lib/client/api/services/facturacion-service";
import { uploadService } from "@/lib/client/api/services/upload-service";
import { authService } from "@/lib/client/api/services/auth-service";
import { dateUtils } from "@/lib/shared/utils/date";
import { useConfirm } from "@/hooks/use-confirm";
import { StatsCard } from "@/components/dashboard/stats-card";
import { DocumentoPreviewDialog } from "@/components/shared/documento-preview-dialog";
import { NotificarRecordatoriosDialog } from "@/components/facturacion/notificar-recordatorios-dialog";
import { ActualizarDatosFacturacionDialog } from "@/components/facturacion/actualizar-datos-facturacion-dialog";
import { EditarCuotasFacturacionDialog, type FilaEdicionCuotas } from "@/components/facturacion/editar-cuotas-facturacion-dialog";
import { EmpresasContratoCard } from "@/components/solicitudes/empresas-contrato-card";
import { EnviarReservaIimp } from "@/components/pagos/enviar-reserva-iimp";
import { requisitosVacios } from "@/lib/shared/utils/requisitos-facturacion";
import { diasParaHabilitarSolicitudFactura, solicitudFacturaHabilitada } from "@/lib/shared/utils/facturacion";
import { BADGE_STYLES, COMPROBANTE_FISCAL_ACCEPT, EMPRESAS_CONTRATO_TEXTOS, ESTADO_CUOTA_LABELS, ESTADOS_FACTURACION, ESTADOS_FACTURACION_PROGRAMADA, ESTADOS_CUOTA, ANEXOS_REQUERIDOS, ESTADOS_DOCUMENTO_SOLICITUD, ESTADOS_SOLICITUD_LABELS, PERMISSIONS, REQUERIMIENTOS_FACTURACION, TIPOS_DOCUMENTO_EMPRESA_LABELS, TIPOS_DOCUMENTO_PERSONA_LABELS, TIPOS_DOCUMENTO_SOLICITUD_LABELS, TIPO_COMPROBANTE_LABELS, TIPOS_FACTURACION, TIPOS_COMPROBANTE, NIUBIZ_HABILITADO, FACTURACION_ANTICIPADA_TEXTOS, BAJA_FACTURACION_TEXTOS, type EstadoSolicitud, type VistaFacturacion } from "@/lib/shared/constants";
import { TIPOS_ARCHIVO_LABELS } from "@/components/pagos/form-archivo-iimp";
import { numberUtils } from "@/lib/shared/utils/number";
import { ConfiguracionPabellonPanel } from "@/components/facturacion/configuracion-pabellon-panel";
import { ConfiguracionAuspiciosPanel, type AuspicioExpediente } from "@/components/facturacion/configuracion-auspicios-panel";
import { Pagination } from "@/components/shared/pagination";
import type { PlanCuotasSolicitud } from "@/domain/models/entities";

interface ComprobanteFiscalItem {
  tipo: string;
  numero: string;
  url: string;
  at: string;
  by: string | null;
}

interface CuotaItem {
  id: string;
  numero: number;
  monto: number;
  fechaVencimiento: string | null;
  estado: string;
  comprobante: string | null;
  comprobanteFiscal: ComprobanteFiscalItem | null;
  /** Documento notificado por el sistema de facturacion (nombre) o emitido por el IIMP. */
  documentoSie: string | null;
  documentoSieAnulado: boolean;
  documentoSieFechaEmision: string | null;
  iimpDocumento: { serie: string; numero: number; fechaEmision: string } | null;
  /** Stands y auspicios: monto de la cuota ya pedido en solicitudes de factura (puede ser parcial). */
  montoSolicitado?: number;
}

/** true si la cuota tiene un documento de factura vigente. */
function cuotaFacturada(c: CuotaItem): boolean {
  return !c.documentoSieAnulado && Boolean(c.comprobanteFiscal || c.documentoSie || c.iimpDocumento);
}

/** Fecha de emision real de la factura de la cuota (SIE o IIMP); null si no se notifico. */
function fechaEmisionCuota(c: CuotaItem): string | null {
  return c.documentoSieFechaEmision ?? c.iimpDocumento?.fechaEmision ?? null;
}

/** Progreso de las cuotas de una facturacion: facturadas y pagadas. */
function CuotasProgreso({ cuotas }: { cuotas: CuotaItem[] }) {
  if (cuotas.length === 0) return <span className="text-[10px] text-muted-foreground">Sin cuotas</span>;
  const total = cuotas.length;
  const pagadas = cuotas.filter((c) => c.estado === ESTADOS_CUOTA.PAGADO).length;
  const facturadas = cuotas.filter(cuotaFacturada).length;
  return (
    <div className="min-w-[120px]">
      <div className="flex items-center gap-1">
        {cuotas.map((c) => {
          const pagada = c.estado === ESTADOS_CUOTA.PAGADO;
          const facturada = cuotaFacturada(c);
          const titulo = `Cuota ${c.numero}: ${pagada ? "pagada" : facturada ? "facturada" : "pendiente de facturar"}`;
          return (
            <Badge
              key={c.id}
              title={titulo}
              className={`pointer-events-none h-5 w-5 justify-center p-0 text-[9px] ${pagada ? BADGE_STYLES.SUCCESS : facturada ? BADGE_STYLES.INFO : BADGE_STYLES.NEUTRAL}`}
            >
              <span>{c.numero}</span>
            </Badge>
          );
        })}
      </div>
      <p className="mt-0.5 text-[10px] text-muted-foreground" title={`${facturadas} de ${total} facturadas · ${pagadas} de ${total} pagadas`}>
        {facturadas}/{total} facturadas · {pagadas}/{total} pagadas
      </p>
    </div>
  );
}

interface FacturacionItem {
  id: string;
  solicitudId: string;
  tipo: string;
  estado: string;
  montoTotal: number;
  moneda: string;
  modoPago: string;
  /** El plan de pago lo definio el cliente en el contrato: no editable por Facturacion. */
  planCliente: boolean;
  standCode: string;
  /** Correo del usuario cliente que registro la reserva. */
  correoSolicitante: string | null;
  /** Razon social de la empresa indicada en la facturacion de la reserva. */
  empresaFacturacion: string | null;
  /** Requisitos declarados por el cliente (vacio si aun no los completo). */
  requisitos: RequisitosExpediente | null;
  /** Contrato del IIMP (null = la reserva aun no se registro). */
  iimpContrato: string | null;
  /** Tipo de solicitud: null = regular; reserva_empresa = administrativa. */
  tipoSolicitud: string | null;
  /** Facturacion anticipada sin aprobacion del SGC (solo informativo: la cuota se factura igual en el SIE). */
  pendienteAprobacionLegal?: boolean;
  /** Solicitud de factura programada vigente (solo solicitudes internas). */
  programada: { fechaProgramada: string; estado: string; ultimoError: string | null; cuotaId: string } | null;
  solicitudEstado: string;
  createdAt: string;
  cuotas: CuotaItem[];
}

/** Documento del expediente de la solicitud (contrato, firmado, anexos). */
interface ExpedienteDocumento {
  id: string;
  categoria: string | null;
  requisito: string | null;
  nombre: string | null;
  url: string;
  estado: string | null;
  createdAt: string;
}

/** Archivo de la cuenta corriente del IIMP vinculado a una cuota. */
interface ExpedienteArchivo {
  item: number;
  tipo: string;
  cuota: number | null;
  link: string;
  nombre: string | null;
  fecha: string;
}

/** Documentos del cliente en una cuota: voucher, comprobante fiscal, SIE e IIMP. */
interface ExpedienteCuota {
  id: string;
  numero: number;
  estado: string;
  monto: number;
  fechaVencimiento: string | null;
  voucher: string | null;
  comprobanteFiscal: ComprobanteFiscalItem | null;
  documentoSie: string | null;
  documentoSieAnulado: boolean;
  documentoSieFechaEmision: string | null;
  iimpDocumento: { serie: string; numero: number; fechaEmision: string } | null;
  archivos: ExpedienteArchivo[];
  /** Stands y auspicios: documentos pedidos de la cuota (de todas sus solicitudes de factura). */
  divisiones: Array<{ numero: number; concepto: string; monto: number; descripcion: string | null; estado: string; lote: number }>;
}

/** Empresa y contactos del expediente (ficha que la empresa cargo previamente). */
interface EmpresaExpediente {
  ruc: string;
  tipoDocumento: string;
  pais: string;
  razonSocial: string;
  nombreComercial: string | null;
  nombreFriso: string | null;
  direccionFiscal: string | null;
  inicioOperaciones: string | null;
  telefono: string | null;
  emailContacto: string | null;
  emailFacturacion: string | null;
  sitioWeb: string | null;
  partidaElectronica: string | null;
  actividadEconomica: string | null;
  estadoContribuyente: string | null;
  facturarANombre: string | null;
  tipoComprobante: string;
  representanteLegal: {
    nombre: string | null;
    tipoDocumento: string;
    documento: string | null;
    correo: string | null;
    celular: string | null;
    direccion: string | null;
  };
  responsables: {
    extemin: { nombre: string | null; tipoDocumento: string | null; documento: string | null; telefono: string | null; email: string | null };
    pagos: { nombre: string | null; tipoDocumento: string | null; documento: string | null; telefono: string | null; email: string | null };
  };
}

/** Snapshot de facturacion capturado en el wizard de reserva. */
interface FacturacionSnapshot {
  tipoComprobante: string | null;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  razonSocial: string | null;
  direccion: string | null;
  telefono: string | null;
  contacto: string | null;
  email: string | null;
}

/** Declaracion de requisitos de facturacion hecha por el cliente al solicitar. */
interface RequisitosExpediente {
  oc?: boolean;
  hes?: boolean;
  plataforma?: boolean;
  plataformaNombre?: string | null;
  plataformaUrl?: string | null;
  valorizacion?: boolean;
  otros?: string | null;
  ninguna?: boolean;
  cuota?: number;
  /** Texto libre para la factura de la cuota (SIE TextoLibre). */
  descripcionFactura?: string | null;
}

/** Expediente que ve Facturacion: empresa, reserva y documentos + contrato firmado del SGC. */
interface ExpedienteItem {
  solicitudId: string;
  empresaNombre: string | null;
  /** Pabellones: una empresa firma el contrato y otra recibe la factura. */
  empresasDistintas: boolean;
  email: string | null;
  estadoSolicitud: string;
  contrato: string | null;
  cuentaCorriente: string | null;
  reservaAt: string | null;
  planCuotas: unknown;
  requisitos: RequisitosExpediente | null;
  facturacion: FacturacionSnapshot | null;
  empresa: EmpresaExpediente | null;
  documentos: ExpedienteDocumento[];
  cuotas: ExpedienteCuota[];
  moneda: string | null;
  /** Stands y auspicios: auspicios de la solicitud (referencia a KBServicios + importe pactado). */
  auspicios: AuspicioExpediente[];
  /** Ruta propia que entrega el PDF (solo con el tramite aprobado por el SGC). */
  contratoFirmadoSgc: { url: string } | null;
}

/** Par etiqueta/valor del expediente. */
function Dato({ label, valor, mono = false }: { label: string; valor: string | null | undefined; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`truncate text-xs text-slate-800 ${mono ? "font-mono" : ""}`} title={valor ?? undefined}>
        {valor ?? "—"}
      </p>
    </div>
  );
}

/** Fila del checklist de requisitos tal como la respondio el cliente al solicitar. */
function RequisitoFila({ marcado, titulo, descripcion }: { marcado?: boolean; titulo: string; descripcion: string }) {
  return (
    <div className={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 ${marcado ? "border-primary/30 bg-primary/5" : "border-border bg-muted/20"}`}>
      {marcado ? (
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
      ) : (
        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
      )}
      <p className="text-[11px] leading-snug text-foreground">
        <strong>{titulo}</strong>: <span className={marcado ? "" : "text-muted-foreground"}>{descripcion}</span>
      </p>
    </div>
  );
}

/** Titulo legible del documento: requisito del anexo, categoria o nombre. */
function tituloDocumento(d: ExpedienteDocumento): string {
  return (
    ANEXOS_REQUERIDOS.find((r) => r.key === d.requisito)?.label
    ?? TIPOS_DOCUMENTO_SOLICITUD_LABELS[d.categoria ?? ""]
    ?? "Documento"
  );
}

const ITEMS_PER_PAGE = 10;

interface FacturacionViewProps {
  /**
   * Vista de Facturacion: declara el tipo de solicitud que muestra (no se mezclan tipos).
   * regular = /dashboard/facturacion; pabellones_internacionales = /dashboard/facturacion-pi
   * (reserva_empresa); auspicios = /dashboard/facturacion-auspicios (reserva_empresa_auspicio).
   */
  vista: VistaFacturacion;
  /** Filtro de requerimiento pedido desde fuera (p. ej. clic en el embudo de estadisticas); `nonce` fuerza reaplicarlo. */
  requerimientoExterno?: { valor: string | null; nonce: number } | null;
}

export function FacturacionView({ vista, requerimientoExterno = null }: FacturacionViewProps) {
  const [rows, setRows] = useState<FacturacionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailRow, setDetailRow] = useState<FacturacionItem | null>(null);
  /** Modal de recordatorios por correo (sin solicitud / documentos pendientes). */
  const [notifyOpen, setNotifyOpen] = useState(false);
  /** Facturacion completa en nombre del cliente una solicitud enviada sin requisitos. */
  const [completar, setCompletar] = useState<{ cuotaId: string; numero: number; standCode: string } | null>(null);
  /** Facturacion registra la solicitud en nombre del cliente (con cuota de origen). */
  const [solicitarAdmin, setSolicitarAdmin] = useState<{
    cuotaId: string;
    numero: number;
    standCode: string;
    cuotas: Array<{ id: string; numero: number }>;
    interna: boolean;
    /** Stands y auspicios: todas las cuotas, para configurar sus documentos en el mismo modal. */
    cuotasDocumentos?: Array<{ id: string; numero: number; monto: number; estado: string; facturada: boolean; montoSolicitado: number }>;
    moneda?: string;
  } | null>(null);
  /** Solicitud interna cuyos datos de facturacion se refrescan desde la ficha de su empresa (modal de confirmacion). */
  const [actualizarDatosId, setActualizarDatosId] = useState<string | null>(null);
  /* Lapiz de stands y auspicios: cronograma de cuotas (con adenda) e historial de versiones; sin tipo de pago. */
  const [edicionCuotas, setEdicionCuotas] = useState<FilaEdicionCuotas | null>(null);
  /** Documento abierto en la vista previa (modal en la misma pagina). */
  const [previewDoc, setPreviewDoc] = useState<{ url: string; nombre: string } | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [payRow, setPayRow] = useState<FacturacionItem | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editRow, setEditRow] = useState<FacturacionItem | null>(null);
  const [editTipo, setEditTipo] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [archiveId, setArchiveId] = useState<string | null>(null);
  const [modoPago, setModoPago] = useState("cuotas");
  const [deleteCuotaId, setDeleteCuotaId] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const [payCuotaId, setPayCuotaId] = useState<string | null>(null);
  const [comprobanteFile, setComprobanteFile] = useState<File | null>(null);
  const [uploadingComprobante, setUploadingComprobante] = useState(false);

  // Expediente de la solicitud (contrato firmado del SGC, contrato generado y anexos).
  const [expediente, setExpediente] = useState<ExpedienteItem | null>(null);
  const [cargandoExpediente, setCargandoExpediente] = useState(false);

  // Comprobante fiscal (boleta/factura) que adjunta Facturacion a una cuota pagada.
  const [fiscalCuotaId, setFiscalCuotaId] = useState<string | null>(null);
  const [fiscalTipo, setFiscalTipo] = useState<string>(TIPOS_COMPROBANTE.FACTURA);
  const [fiscalNumero, setFiscalNumero] = useState("");
  const [fiscalFile, setFiscalFile] = useState<File | null>(null);
  const [savingFiscal, setSavingFiscal] = useState(false);

  // Cuota form state
  const [newCuotaMonto, setNewCuotaMonto] = useState("");
  const [newCuotaVencimiento, setNewCuotaVencimiento] = useState("");
  const [addingCuota, setAddingCuota] = useState(false);
  const [eventoId, setEventoId] = useState<string | null>(null);
  /** Permisos de la sesion: "Solicitar factura" depende de facturacion:solicitar. */
  const [permissions, setPermissions] = useState<string[]>([]);

  // Filtros de la bandeja: busqueda, tipo de pago y requerimiento de facturacion.
  const [search, setSearch] = useState("");
  const [tipo, setTipo] = useState<string | null>(null);
  const [requerimiento, setRequerimiento] = useState<string | null>(null);
  /* Filtro pedido desde fuera (embudo de estadisticas): se aplica una vez por pedido, durante el render. */
  const [nonceAplicado, setNonceAplicado] = useState<number | undefined>(requerimientoExterno?.nonce);
  if (requerimientoExterno && requerimientoExterno.nonce !== nonceAplicado) {
    setNonceAplicado(requerimientoExterno.nonce);
    setRequerimiento(requerimientoExterno.valor);
  }
  // Indicadores por requerimiento de facturacion (solo emision: sin pagos).
  const [stats, setStats] = useState<{
    total: number;
    sinSolicitud: number;
    conSolicitudSinFactura: number;
    conFactura: number;
    anulada: number;
  } | null>(null);

  /** Cancela la solicitud de factura programada de una solicitud interna. */
  const cancelarProgramada = async (solicitudId: string) => {
    try {
      await facturacionService.cancelarProgramada(solicitudId);
      toast.success("Programación cancelada");
      void load(page);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cancelar la programación");
    }
  };

  const load = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(p), per_page: String(ITEMS_PER_PAGE) });
      if (eventoId) qs.set("eventoId", eventoId);
      if (search.trim()) qs.set("search", search.trim());
      if (tipo) qs.set("tipo", tipo);
      qs.set("vista", vista);
      if (requerimiento) qs.set("requerimiento", requerimiento);
      const data = await internalApi.get<{ data: FacturacionItem[]; total: number }>(`/api/facturacion/listar?${qs.toString()}`);
      setRows(data.data ?? []);
      setTotal(data.total ?? 0);
      setPage(p);
    } catch { }
    setLoading(false);
  }, [eventoId, search, tipo, vista, requerimiento]);

  /** Indicadores: cuenta total, por estado y por requerimiento de facturacion. */
  const loadStats = useCallback(async (ev: string) => {
    const contador = async (filtros?: { estado?: string; requerimiento?: string }) => {
      const qs = new URLSearchParams({ page: "1", per_page: "1", eventoId: ev });
      qs.set("vista", vista);
      if (filtros?.estado) qs.set("estado", filtros.estado);
      if (filtros?.requerimiento) qs.set("requerimiento", filtros.requerimiento);
      try {
        const data = await internalApi.get<{ total: number }>(`/api/facturacion/listar?${qs.toString()}`);
        return data.total ?? 0;
      } catch {
        return 0;
      }
    };
    const [total, sinSolicitud, conSolicitudSinFactura, conFactura, anulada] = await Promise.all([
      contador(),
      contador({ requerimiento: REQUERIMIENTOS_FACTURACION.SIN_SOLICITUD }),
      contador({ requerimiento: REQUERIMIENTOS_FACTURACION.CON_SOLICITUD_SIN_FACTURA }),
      contador({ requerimiento: REQUERIMIENTOS_FACTURACION.CON_FACTURA }),
      contador({ requerimiento: REQUERIMIENTOS_FACTURACION.ANULADA }),
    ]);
    setStats({ total, sinSolicitud, conSolicitudSinFactura, conFactura, anulada });
  }, [vista]);

  useEffect(() => {
    authService.getSession().then((s) => {
      setEventoId(s.eventoId ?? null);
      setPermissions(s.permissions ?? []);
    });
  }, []);

  useEffect(() => {
    if (eventoId === null) return;
    void (async () => { await loadStats(eventoId); })();
  }, [eventoId, loadStats]);

  useEffect(() => {
    if (eventoId === null) return;
    /* Debounce: la busqueda libre y los filtros recargan la tabla con retardo corto. */
    const t = setTimeout(() => { void (async () => { await load(1); })(); }, 300);
    return () => clearTimeout(t);
  }, [eventoId, load]);

  const cargarExpediente = async (solicitudId: string) => {
    setCargandoExpediente(true);
    setExpediente(null);
    try {
      setExpediente(await internalApi.get<ExpedienteItem>(`/api/facturacion/expediente?solicitudId=${encodeURIComponent(solicitudId)}`));
    } catch {
      setExpediente(null);
    }
    setCargandoExpediente(false);
  };

  const handleOpenDetail = async (row: FacturacionItem) => {
    try {
      const data = await internalApi.get<FacturacionItem>(`/api/facturacion/detalle?id=${row.id}`);
      setDetailRow(data);
      setDetailOpen(true);
      void cargarExpediente(data.solicitudId);
    } catch { toast.error("Error al cargar detalle"); }
  };

  /** Tras cambiar las empresas de un pabellon: refresca bandeja y detalle sin cerrarlo ni volver a la primera pestana. */
  const refrescarDetalle = async (row: FacturacionItem) => {
    void load(page);
    const [detalle, exp] = await Promise.all([
      internalApi.get<FacturacionItem>(`/api/facturacion/detalle?id=${row.id}`).catch(() => null),
      internalApi.get<ExpedienteItem>(`/api/facturacion/expediente?solicitudId=${encodeURIComponent(row.solicitudId)}`).catch(() => null),
    ]);
    if (detalle) setDetailRow((actual) => (actual?.id === detalle.id ? detalle : actual));
    if (exp) setExpediente((actual) => (actual?.solicitudId === exp.solicitudId ? exp : actual));
  };


  /** Confirma el pago de una cuota usando el voucher que adjunto el cliente. */
  const confirmarConVoucher = async (cuotaId: string, comprobante: string) => {
    const ok = await confirm({
      title: "Confirmar pago",
      description: "¿Confirmar el pago de esta cuota con el voucher adjunto del cliente?",
      confirmLabel: "Confirmar",
    });
    if (!ok) return;
    try {
      await internalApi.post("/api/facturacion/pagar-cuota", { cuotaId, comprobante });
      toast.success("Cuota marcada como pagada");
      if (payRow) {
        const d = await internalApi.get<FacturacionItem>(`/api/facturacion/detalle?id=${payRow.id}`);
        setPayRow(d);
      }
      load(page);
    } catch { toast.error("Error al confirmar el pago"); }
  };

  const abrirComprobanteFiscal = (cuota: CuotaItem) => {
    setFiscalCuotaId(cuota.id);
    setFiscalTipo(cuota.comprobanteFiscal?.tipo ?? TIPOS_COMPROBANTE.FACTURA);
    setFiscalNumero(cuota.comprobanteFiscal?.numero ?? "");
    setFiscalFile(null);
  };

  /** Sube el archivo y adjunta el comprobante fiscal; el cliente recibe correo. */
  const guardarComprobanteFiscal = async () => {
    if (!fiscalCuotaId || !fiscalFile || !fiscalNumero.trim()) return;
    setSavingFiscal(true);
    try {
      const url = await uploadService.subir(fiscalFile);
      await internalApi.post("/api/facturacion/adjuntar-comprobante", {
        cuotaId: fiscalCuotaId,
        tipo: fiscalTipo,
        numero: fiscalNumero.trim(),
        url,
      });
      toast.success("Comprobante adjuntado");
      setFiscalCuotaId(null);
      if (payRow) {
        const d = await internalApi.get<FacturacionItem>(`/api/facturacion/detalle?id=${payRow.id}`);
        setPayRow(d);
      }
      load(page);
    } catch { toast.error("Error al adjuntar el comprobante"); }
    setSavingFiscal(false);
  };

  const handleAddCuota = async () => {
    if (!payRow || !newCuotaMonto) return;
    setAddingCuota(true);
    try {
      await internalApi.post(`/api/facturacion/agregar-cuota`, {
        facturacionId: payRow.id,
        monto: Number(newCuotaMonto),
        fechaVencimiento: newCuotaVencimiento || null,
      });
      toast.success("Cuota agregada");
      const updated = await internalApi.get<FacturacionItem>(`/api/facturacion/detalle?id=${payRow.id}`);
      setPayRow(updated);
      setNewCuotaMonto("");
      setNewCuotaVencimiento("");
    } catch { toast.error("Error"); }
    setAddingCuota(false);
  };

  const totalPages = Math.ceil(total / ITEMS_PER_PAGE);
  const puedeSolicitarFactura =
    permissions.includes(PERMISSIONS.FACTURACION_SOLICITAR) || permissions.includes(PERMISSIONS.ADMIN_FULL);
  /** Gestion de Facturacion (mismo permiso que exige el backend para "Actualizar datos"). */
  const puedeGestionar =
    permissions.includes(PERMISSIONS.FACTURACION_VIEW) || permissions.includes(PERMISSIONS.ADMIN_FULL);
  /** Pabellones: elegir quien firma y quien factura, y corregir sus datos. Todo el que entra a Facturacion PI. */
  const eligeEmpresas = (tipoSolicitud: string | null) =>
    admiteEmpresasContrato(tipoSolicitud) && puedeCambiarEmpresasEnFacturacion(permissions);

  return (
    <main className="flex-1 py-6">
      {/* Indicadores: clic para filtrar por estado o requerimiento de facturacion */}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatsCard
          title="Total"
          value={stats?.total ?? 0}
          icon={<CreditCard className="h-4 w-4" />}
          onClick={() => setRequerimiento(null)}
          active={requerimiento === null}
        />
        <StatsCard
          title="Sin solicitud de factura"
          value={stats?.sinSolicitud ?? 0}
          icon={<FileText className="h-4 w-4" />}
          onClick={() => {
            setRequerimiento((prev) => (prev === REQUERIMIENTOS_FACTURACION.SIN_SOLICITUD ? null : REQUERIMIENTOS_FACTURACION.SIN_SOLICITUD));
          }}
          active={requerimiento === REQUERIMIENTOS_FACTURACION.SIN_SOLICITUD}
        />
        <StatsCard
          title="Solicitudes enviadas sin factura"
          value={stats?.conSolicitudSinFactura ?? 0}
          icon={<Clock className="h-4 w-4" />}
          onClick={() => {
            setRequerimiento((prev) => (prev === REQUERIMIENTOS_FACTURACION.CON_SOLICITUD_SIN_FACTURA ? null : REQUERIMIENTOS_FACTURACION.CON_SOLICITUD_SIN_FACTURA));
          }}
          active={requerimiento === REQUERIMIENTOS_FACTURACION.CON_SOLICITUD_SIN_FACTURA}
        />
        <StatsCard
          title="Facturas generadas"
          value={stats?.conFactura ?? 0}
          icon={<Receipt className="h-4 w-4" />}
          onClick={() => {
            setRequerimiento((prev) => (prev === REQUERIMIENTOS_FACTURACION.CON_FACTURA ? null : REQUERIMIENTOS_FACTURACION.CON_FACTURA));
          }}
          active={requerimiento === REQUERIMIENTOS_FACTURACION.CON_FACTURA}
        />

        <StatsCard
          title="Facturas anuladas"
          value={stats?.anulada ?? 0}
          icon={<XCircle className="h-4 w-4" />}
          onClick={() => {
            setRequerimiento((prev) => (prev === REQUERIMIENTOS_FACTURACION.ANULADA ? null : REQUERIMIENTOS_FACTURACION.ANULADA));
          }}
          active={requerimiento === REQUERIMIENTOS_FACTURACION.ANULADA}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CreditCard className="h-5 w-5" />
              <span>Facturacion</span>
              <Badge variant="secondary" className="text-[10px] ml-2">{total} registros</Badge>
            </span>
            <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={() => setNotifyOpen(true)}>
              <Bell className="h-3.5 w-3.5" />
              <span>Notificar</span>
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex items-start gap-2 rounded-md border border-info/30 bg-info/10 px-3 py-2 text-[11px] text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info" />
            <span>El comprobante de pago adjuntado por el cliente es <strong>referencial</strong>: Facturación y Cobranzas valida los pagos por los canales formales.</span>
          </div>
          {/* Filtros de la bandeja */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 pl-8 text-xs"
                placeholder="Buscar stand, razón social, RUC, correo o contrato IIMP"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={requerimiento ?? "todos"} onValueChange={(v) => setRequerimiento(v === "todos" ? null : v)}>
              <SelectTrigger className="h-9 w-48 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos"><span>Todos los requerimientos</span></SelectItem>
                <SelectItem value={REQUERIMIENTOS_FACTURACION.SIN_SOLICITUD}><span>Sin solicitud de factura</span></SelectItem>
                <SelectItem value={REQUERIMIENTOS_FACTURACION.CON_SOLICITUD_SIN_FACTURA}><span>Solicitud enviada sin factura</span></SelectItem>
                <SelectItem value={REQUERIMIENTOS_FACTURACION.CON_FACTURA}><span>Con factura generada</span></SelectItem>
                <SelectItem value={REQUERIMIENTOS_FACTURACION.SIN_FACTURA}><span>Sin factura</span></SelectItem>
                <SelectItem value={REQUERIMIENTOS_FACTURACION.ANULADA}><span>Factura anulada</span></SelectItem>
              </SelectContent>
            </Select>
            <Select value={tipo ?? "todos"} onValueChange={(v) => setTipo(v === "todos" ? null : v)}>
              <SelectTrigger className="h-9 w-40 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos"><span>Todos los tipos de pago</span></SelectItem>
                <SelectItem value={TIPOS_FACTURACION.MANUAL}><span>Manual</span></SelectItem>
                <SelectItem value={TIPOS_FACTURACION.NIU_BIZZ} disabled={!NIUBIZ_HABILITADO}><span>Niubizz</span></SelectItem>
              </SelectContent>
            </Select>
            {(search || tipo || requerimiento) && (
              <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={() => { setSearch(""); setTipo(null); setRequerimiento(null); }}>
                <X className="h-3.5 w-3.5" />
                <span>Limpiar</span>
              </Button>
            )}
          </div>
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
          ) : rows.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-12">No hay registros de facturacion.</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Stand</TableHead>
                    <TableHead className="text-xs">Estado</TableHead>
                    <TableHead className="text-xs">Monto</TableHead>
                    <TableHead className="text-xs">Siguiente paso</TableHead>
                    {requerimiento === REQUERIMIENTOS_FACTURACION.CON_FACTURA ? (
                      <>
                        <TableHead className="text-xs hidden md:table-cell">Cuota</TableHead>
                        <TableHead className="text-xs hidden md:table-cell">Emisión de factura</TableHead>
                      </>
                    ) : (
                      <TableHead className="text-xs hidden md:table-cell">Cuotas</TableHead>
                    )}
                    <TableHead className="text-xs hidden sm:table-cell">Tipo de pago</TableHead>
                    <TableHead className="text-xs hidden lg:table-cell">Empresa</TableHead>
                    <TableHead className="text-xs hidden md:table-cell">Fecha de solicitud</TableHead>
                    <TableHead className="text-xs w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const esConFactura = requerimiento === REQUERIMIENTOS_FACTURACION.CON_FACTURA;
                    const cuotasFacturadas = row.cuotas.filter(cuotaFacturada);
                    /* Cuota de origen de los requisitos, para completarlos en nombre del cliente. */
                    const cuotaRequisitos = row.cuotas.find((c) => c.numero === (row.requisitos?.cuota ?? 1)) ?? row.cuotas[0];
                    /* Cuota sugerida para registrar la solicitud (primera no pagada). */
                    /* Stands y auspicios: la cuota se factura una sola vez (un documento con una linea por concepto); queda disponible hasta que se solicita. */
                    const esAus = esSolicitudConAuspicios(row.tipoSolicitud);
                    const saldoDeCuota = (c: CuotaItem) => Math.round((c.monto - (c.montoSolicitado ?? 0)) * 100) / 100;
                    const cuotaSolicitud = esAus
                      ? row.cuotas.find((c) => c.estado !== ESTADOS_CUOTA.PAGADO && !c.comprobanteFiscal && saldoDeCuota(c) > 0)
                      : (row.cuotas.find((c) => c.estado !== ESTADOS_CUOTA.PAGADO) ?? row.cuotas[0]);
                    const totalSolicitado = row.cuotas.reduce((t, c) => t + Math.min(c.monto, c.montoSolicitado ?? 0), 0);
                    const totalCuotas = row.cuotas.reduce((t, c) => t + c.monto, 0);
                    const diasSolicitud = cuotaSolicitud && cuotaSolicitud.numero !== 1
                      ? diasParaHabilitarSolicitudFactura(cuotaSolicitud.fechaVencimiento)
                      : null;
                    const solicitudHabilitada = cuotaSolicitud
                      ? solicitudFacturaHabilitada(cuotaSolicitud.fechaVencimiento, cuotaSolicitud.numero)
                      : false;
                    const cuotasRegistro = row.cuotas
                      .filter((c) => solicitudFacturaHabilitada(c.fechaVencimiento, c.numero))
                      .filter((c) => !esAus || (c.estado !== ESTADOS_CUOTA.PAGADO && !c.comprobanteFiscal && saldoDeCuota(c) > 0))
                      .map((c) => ({ id: c.id, numero: c.numero }));
                    /* Con factura generada se renderiza una fila por cada cuota facturada. */
                    const filas: Array<CuotaItem | null> = esConFactura
                      ? (cuotasFacturadas.length > 0 ? cuotasFacturadas : [null])
                      : [null];
                    return (
                      <Fragment key={row.id}>
                        {filas.map((cuota, index) => {
                          const fecha = cuota ? fechaEmisionCuota(cuota) : null;
                          return (
                            <TableRow key={cuota ? `${row.id}-${cuota.id}` : row.id} className={esConFactura ? "hover:!bg-transparent" : undefined}>
                              {index === 0 && (
                                <>
                                  <TableCell rowSpan={filas.length} className="align-top text-xs font-mono font-medium">
                                    <div className="flex flex-col gap-1">
                                      <span>{row.standCode}</span>
                                      {esSolicitudAdministrativa(row.tipoSolicitud) && (
                                        <Badge className={`pointer-events-none w-fit text-[9px] ${BADGE_STYLES.INFO}`}>
                                          <span>Solicitud interna</span>
                                        </Badge>
                                      )}
                                      {row.pendienteAprobacionLegal && (
                                        <Badge className={`pointer-events-none w-fit whitespace-normal text-left text-[9px] ${BADGE_STYLES.WARNING}`}>
                                          <span>{FACTURACION_ANTICIPADA_TEXTOS.PENDIENTE_LEGAL}</span>
                                        </Badge>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell rowSpan={filas.length} className="align-top">
                                    <Badge className={`text-[10px] pointer-events-none ${row.estado === ESTADOS_FACTURACION.PAGADO ? BADGE_STYLES.SUCCESS : row.estado === ESTADOS_FACTURACION.PENDIENTE ? BADGE_STYLES.WARNING : BADGE_STYLES.NEUTRAL}`}>
                                      {row.estado === ESTADOS_FACTURACION.PAGADO ? "Completado" : row.estado === ESTADOS_FACTURACION.PENDIENTE ? "En proceso" : row.estado}
                                    </Badge>
                                  </TableCell>
                                  <TableCell rowSpan={filas.length} className="align-top text-xs font-medium">{row.montoTotal.toFixed(2)} {row.moneda}</TableCell>
                                  <TableCell rowSpan={filas.length} className="align-top">
                                    {(esAus || !row.iimpContrato) && cuotaSolicitud ? (
                                      <div className="flex flex-col items-start gap-1">
                                        <Badge className={`pointer-events-none text-[9px] ${BADGE_STYLES.WARNING}`}>
                                          <span>{esAus && totalSolicitado > 0 ? `Solicitado ${totalSolicitado.toFixed(2)} de ${totalCuotas.toFixed(2)}` : "Sin solicitud"}</span>
                                        </Badge>
                                        <Button
                                          size="sm"
                                          className="h-7 gap-1 px-2 text-[10px]"
                                          disabled={!puedeSolicitarFactura || !solicitudHabilitada}
                                          title={
                                            !puedeSolicitarFactura
                                              ? "Requiere el permiso \"Solicitar factura\""
                                              : !solicitudHabilitada && diasSolicitud !== null
                                                ? `Disponible en ${diasSolicitud} día${diasSolicitud === 1 ? "" : "s"} (30 días antes de la cuota)`
                                                : undefined
                                          }
                                          onClick={() => setSolicitarAdmin({
                                            cuotaId: cuotaSolicitud.id,
                                            numero: cuotaSolicitud.numero,
                                            standCode: row.standCode,
                                            cuotas: cuotasRegistro,
                                            interna: esSolicitudAdministrativa(row.tipoSolicitud),
                                            ...(esSolicitudConAuspicios(row.tipoSolicitud)
                                              ? {
                                                  moneda: row.moneda,
                                                  cuotasDocumentos: row.cuotas.map((c) => ({
                                                    id: c.id,
                                                    numero: c.numero,
                                                    monto: c.monto,
                                                    estado: c.estado,
                                                    facturada: Boolean(c.comprobanteFiscal),
                                                    montoSolicitado: c.montoSolicitado ?? 0,
                                                  })),
                                                }
                                              : {}),
                                          })}
                                        >
                                          <FileText className="h-3 w-3" />
                                          <span>Solicitar factura</span>
                                        </Button>
                                        {row.programada && (
                                          <div className="space-y-0.5">
                                            <Badge className={`pointer-events-none text-[9px] ${row.programada.estado === ESTADOS_FACTURACION_PROGRAMADA.ERROR ? BADGE_STYLES.DESTRUCTIVE : BADGE_STYLES.INFO}`}>
                                              <span>{row.programada.estado === ESTADOS_FACTURACION_PROGRAMADA.ERROR ? "Programada con error" : row.programada.estado === ESTADOS_FACTURACION_PROGRAMADA.PROCESANDO ? "Registrando..." : "Programada"}</span>
                                            </Badge>
                                            <p className="text-[9px] text-muted-foreground">
                                              {dateUtils.formatDateTime(row.programada.fechaProgramada)}
                                            </p>
                                            {row.programada.ultimoError && (
                                              <p className="max-w-[180px] text-[9px] text-destructive">{row.programada.ultimoError}</p>
                                            )}
                                            {puedeSolicitarFactura && row.programada.estado !== ESTADOS_FACTURACION_PROGRAMADA.PROCESANDO && (
                                              <button
                                                type="button"
                                                className="text-[9px] font-medium text-destructive underline"
                                                onClick={() => { void cancelarProgramada(row.solicitudId); }}
                                              >
                                                Cancelar programación
                                              </button>
                                            )}
                                          </div>
                                        )}
                                        {!solicitudHabilitada && diasSolicitud !== null && (
                                          <p className="text-[9px] text-muted-foreground">
                                            Disponible en {diasSolicitud} día{diasSolicitud === 1 ? "" : "s"}
                                          </p>
                                        )}
                                      </div>
                                    ) : row.iimpContrato && requisitosVacios(row.requisitos) && cuotaRequisitos ? (
                                      <div className="flex flex-col items-start gap-1">
                                        <Badge className={`pointer-events-none text-[9px] ${BADGE_STYLES.WARNING}`}>
                                          <span>Requisitos pendientes</span>
                                        </Badge>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-7 gap-1 px-2 text-[10px]"
                                          onClick={() => setCompletar({ cuotaId: cuotaRequisitos.id, numero: cuotaRequisitos.numero, standCode: row.standCode })}
                                        >
                                          <FileText className="h-3 w-3" />
                                          <span>Completar requisitos</span>
                                        </Button>
                                      </div>
                                    ) : esAus && totalSolicitado > 0 ? (
                                      <Badge className={`pointer-events-none text-[9px] ${BADGE_STYLES.SUCCESS}`}>
                                        <span>Solicitado completo</span>
                                      </Badge>
                                    ) : row.iimpContrato ? (
                                      <Badge className={`pointer-events-none text-[9px] ${row.cuotas.some(cuotaFacturada) ? BADGE_STYLES.SUCCESS : BADGE_STYLES.INFO}`}>
                                        <span>{row.cuotas.some(cuotaFacturada) ? "Factura emitida" : "Requisitos OK"}</span>
                                      </Badge>
                                    ) : null}
                                  </TableCell>
                                </>
                              )}
                              {esConFactura ? (
                                <>
                                  <TableCell className="hidden md:table-cell">
                                    {cuota ? (
                                      <div className="flex items-center gap-1.5">
                                        <Badge className={`pointer-events-none h-5 w-5 justify-center p-0 text-[9px] ${cuota.estado === ESTADOS_CUOTA.PAGADO ? BADGE_STYLES.SUCCESS : BADGE_STYLES.INFO}`}>
                                          <span>{cuota.numero}</span>
                                        </Badge>
                                        <span className="text-[10px] text-muted-foreground">{cuota.estado === ESTADOS_CUOTA.PAGADO ? "Pagada" : "Facturada"}</span>
                                      </div>
                                    ) : "—"}
                                  </TableCell>
                                  <TableCell className="hidden md:table-cell text-[10px] text-muted-foreground">
                                    {fecha ? dateUtils.format(fecha) : "—"}
                                  </TableCell>
                                </>
                              ) : (
                                <TableCell className="hidden md:table-cell"><CuotasProgreso cuotas={row.cuotas} /></TableCell>
                              )}
                              {index === 0 && (
                                <>
                                  <TableCell rowSpan={filas.length} className="align-top text-xs hidden sm:table-cell">{row.tipo === TIPOS_FACTURACION.NIU_BIZZ ? "Niubizz" : "Manual"}</TableCell>
                                  <TableCell rowSpan={filas.length} className="align-top hidden max-w-[220px] lg:table-cell">
                                    <p className="truncate text-xs font-medium text-slate-700" title={row.empresaFacturacion ?? undefined}>{row.empresaFacturacion ?? "—"}</p>
                                    <p className="truncate text-[10px] text-slate-400" title={row.correoSolicitante ?? undefined}>{row.correoSolicitante ?? "—"}</p>
                                  </TableCell>
                                  <TableCell rowSpan={filas.length} className="align-top text-xs text-slate-400 hidden md:table-cell">{dateUtils.formatDateTime(row.createdAt)}</TableCell>
                                  <TableCell rowSpan={filas.length} className="align-top">
                                    <div className="flex gap-0.5">
                                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => handleOpenDetail(row)} title="Ver detalle">
                                        <Eye className="h-3.5 w-3.5" />
                                      </Button>
                                      {puedeGestionar && esSolicitudAdministrativa(row.tipoSolicitud) && row.estado !== ESTADOS_FACTURACION.ARCHIVADO && (
                                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-sky-600 hover:text-sky-700"
                                          onClick={() => setActualizarDatosId(row.solicitudId)} title="Actualizar datos desde la empresa">
                                          <RefreshCw className="h-3.5 w-3.5" />
                                        </Button>
                                      )}
                                      {row.estado === ESTADOS_FACTURACION.PAGADO && (
                                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-purple-500 hover:text-purple-600"
                                          onClick={() => setArchiveId(row.id)} title="Archivar">
                                          <Archive className="h-3.5 w-3.5" />
                                        </Button>
                                      )}
                                      {row.estado !== ESTADOS_FACTURACION.ARCHIVADO && (
                                        <>
                                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => {
                                              if (editaCuotasDesdeFacturacion(row.tipoSolicitud)) {
                                                setEdicionCuotas({ id: row.id, standCode: row.standCode, empresa: row.empresaFacturacion, montoTotal: row.montoTotal, moneda: row.moneda });
                                                return;
                                              }
                                              setEditRow(row); setEditTipo(row.tipo); setEditOpen(true);
                                            }}
                                            title={editaCuotasDesdeFacturacion(row.tipoSolicitud) ? "Editar cuotas" : "Cambiar tipo de pago"}>
                                            <Pencil className="h-3.5 w-3.5" />
                                          </Button>
                                          {/* Stands regulares: el lapiz edita cuotas; el tipo de pago (manual o Niubiz) sigue en su propio boton. */}
                                          {editaCuotasDesdeFacturacion(row.tipoSolicitud) && !esSolicitudConAuspicios(row.tipoSolicitud) && (
                                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0"
                                              onClick={() => { setEditRow(row); setEditTipo(row.tipo); setEditOpen(true); }}
                                              title="Cambiar tipo de pago">
                                              <CreditCard className="h-3.5 w-3.5" />
                                            </Button>
                                          )}
                                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-red-400 hover:text-red-600"
                                            onClick={() => setDeleteId(row.id)} title="Eliminar">
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </Button>
                                        </>
                                      )}
                                    </div>
                                  </TableCell>
                                </>
                              )}
                            </TableRow>
                          );
                        })}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <span className="text-xs text-muted-foreground">{total} resultados — pagina {page} de {totalPages}</span>
                  <Pagination page={page} totalPages={totalPages} onPageChange={(p) => void load(p)} />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <NotificarRecordatoriosDialog
        open={notifyOpen}
        onOpenChange={setNotifyOpen}
        onEnviado={() => {
          if (eventoId) void loadStats(eventoId);
          void load(page);
        }}
      />


      <EnviarReservaIimp
        key={solicitarAdmin?.cuotaId ?? "solicitar-admin"}
        open={solicitarAdmin !== null}
        onOpenChange={(v) => { if (!v) setSolicitarAdmin(null); }}
        cuotaId={solicitarAdmin?.cuotaId ?? ""}
        cuotaNumero={solicitarAdmin?.numero}
        standCode={solicitarAdmin?.standCode}
        cuotas={solicitarAdmin?.cuotas}
        interna={solicitarAdmin?.interna ?? false}
        cuotasDocumentos={solicitarAdmin?.cuotasDocumentos}
        moneda={solicitarAdmin?.moneda}
        modo="solicitud"
        admin
        onEnviado={() => {
          if (eventoId) void loadStats(eventoId);
          void load(page);
        }}
      />

      <EnviarReservaIimp
        key={completar?.cuotaId ?? "completar-requisitos"}
        open={completar !== null}
        onOpenChange={(v) => { if (!v) setCompletar(null); }}
        cuotaId={completar?.cuotaId ?? ""}
        cuotaNumero={completar?.numero}
        standCode={completar?.standCode}
        modo="completar"
        admin
        onEnviado={() => {
          if (eventoId) void loadStats(eventoId);
          void load(page);
        }}
      />

      {/* Detail dialog — solo lectura, organizado por objetivo de informacion */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-6xl max-h-[92vh] flex flex-col !px-0 !py-0 overflow-hidden">
          <div className="shrink-0 border-b border-border px-5 pb-3 pt-4 !pr-12">
            <h3 className="text-sm font-semibold text-foreground">Detalle de facturación{detailRow ? ` · ${detailRow.standCode}` : ""}</h3>
            {detailRow && (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {detailRow.empresaFacturacion ?? "Sin empresa"} · {detailRow.correoSolicitante ?? "sin correo"}
              </p>
            )}
            {detailRow && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                Código de solicitud: <span className="select-all font-mono text-foreground">{numeroSolicitudIImp(detailRow.solicitudId)}</span>
              </p>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
          {detailRow && (
            <div className="space-y-4">
              {/* Resumen de la facturacion (siempre visible) */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border bg-muted/20 p-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {esSolicitudConAuspicios(detailRow.tipoSolicitud) ? "Stands / auspicios" : "Stand"}
                  </p>
                  <p className="font-mono font-medium text-foreground">
                    {esSolicitudConAuspicios(detailRow.tipoSolicitud)
                      ? [
                          detailRow.standCode !== "—" ? `Stands: ${detailRow.standCode}` : null,
                          expediente?.auspicios?.length ? `${expediente.auspicios.length} auspicio(s)` : null,
                        ].filter(Boolean).join(" · ") || "—"
                      : detailRow.standCode}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Estado</p>
                  <Badge className={`pointer-events-none text-[10px] ${detailRow.estado === ESTADOS_FACTURACION.PAGADO ? BADGE_STYLES.SUCCESS : detailRow.estado === ESTADOS_FACTURACION.PENDIENTE ? BADGE_STYLES.WARNING : BADGE_STYLES.INDIGO}`}>
                    <span>{detailRow.estado === ESTADOS_FACTURACION.PAGADO ? "Completado" : detailRow.estado === ESTADOS_FACTURACION.PENDIENTE ? "En proceso" : detailRow.estado === ESTADOS_FACTURACION.ARCHIVADO ? "Archivado" : detailRow.estado}</span>
                  </Badge>
                </div>
                <div><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Monto total</p><p className="font-medium text-foreground">{numberUtils.monto(detailRow.montoTotal, detailRow.moneda, { decimales: 2 })}</p></div>
                <div><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Modalidad</p><p className="text-foreground">{detailRow.modoPago === "completo" ? "Pago completo" : "Pago por cuotas"}</p></div>
                <div><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Cuotas</p><p className="text-foreground">{detailRow.cuotas.length}</p></div>
                <div><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Registrado</p><p className="text-foreground">{dateUtils.formatDateTime(detailRow.createdAt)}</p></div>
              </div>

              {cargandoExpediente ? (
                <div className="space-y-3">
                  <Skeleton className="h-10 w-full rounded-lg" />
                  <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                    <Skeleton className="h-44 w-full rounded-lg" />
                    <Skeleton className="h-44 w-full rounded-lg" />
                  </div>
                </div>
              ) : expediente ? (
                <Tabs defaultValue="cuotas" className="w-full">
                  <TabsList className="h-auto flex-wrap justify-start">
                    <TabsTrigger value="cuotas" className="text-[11px]"><span>Cuotas y documentos ({expediente.cuotas.length})</span></TabsTrigger>
                    {eligeEmpresas(detailRow.tipoSolicitud) && (
                      <TabsTrigger value="empresas-contrato" className="text-[11px]"><span>{EMPRESAS_CONTRATO_TEXTOS.PESTANA_FACTURACION}</span></TabsTrigger>
                    )}
                    <TabsTrigger value="contacto" className="text-[11px]"><span>Contacto y facturación</span></TabsTrigger>
                    <TabsTrigger value="empresa" className="text-[11px]"><span>Empresa</span></TabsTrigger>
                    <TabsTrigger value="solicitud" className="text-[11px]"><span>Solicitud y anexos</span></TabsTrigger>
                    {esSolicitudAdministrativa(detailRow.tipoSolicitud) && (
                      <TabsTrigger value="configuracion-pabellon" className="text-[11px]">
                        <span>{esSolicitudConAuspicios(detailRow.tipoSolicitud) ? "Stands y auspicios" : "Configuración pabellones internacionales"}</span>
                      </TabsTrigger>
                    )}
                  </TabsList>

                  {esSolicitudConAuspicios(detailRow.tipoSolicitud) && (
                    <TabsContent value="configuracion-pabellon" className="pt-2">
                      <ConfiguracionAuspiciosPanel
                        plan={expediente.planCuotas as PlanCuotasSolicitud | null}
                        moneda={expediente.moneda}
                        standCodes={detailRow.standCode === "—" ? [] : detailRow.standCode.split(", ")}
                        auspicios={expediente.auspicios ?? []}
                        cuotas={expediente.cuotas.map((c) => ({ numero: c.numero, monto: c.monto, estado: c.estado, divisiones: c.divisiones ?? [] }))}
                      />
                    </TabsContent>
                  )}

                  {esSolicitudAdministrativa(detailRow.tipoSolicitud) && !esSolicitudConAuspicios(detailRow.tipoSolicitud) && (
                    <TabsContent value="configuracion-pabellon" className="pt-2">
                      <ConfiguracionPabellonPanel
                        plan={expediente.planCuotas as PlanCuotasSolicitud | null}
                        moneda={expediente.moneda}
                      />
                    </TabsContent>
                  )}

                  <TabsContent value="cuotas" className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                      <span>Contrato IIMP: <span className="font-mono text-foreground">{expediente.contrato ?? "—"}</span></span>
                      <span>Cuenta corriente: <span className="font-mono text-foreground">{expediente.cuentaCorriente ?? "—"}</span></span>
                      <span>Total cuotas: <span className="font-medium text-foreground">{numberUtils.monto(expediente.cuotas.reduce((s, c) => s + c.monto, 0), expediente.moneda ?? "", { decimales: 2 })}</span></span>
                    </div>
                    {expediente.cuotas.length === 0 ? (
                      <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">Sin cuotas registradas en esta facturación.</p>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                        {expediente.cuotas.map((c) => {
                          const items: Array<{ id: string; titulo: string; detalle: string; url: string; downloadUrl?: string }> = [
                            ...c.archivos.map((a) => ({
                              id: `archivo-${a.item}`,
                              titulo: TIPOS_ARCHIVO_LABELS[a.tipo] ?? a.tipo,
                              detalle: a.nombre ?? a.link,
                              url: a.link,
                            })),
                            ...(c.voucher ? [{ id: "voucher", titulo: "Voucher de pago", detalle: c.voucher, url: c.voucher }] : []),
                            ...(c.comprobanteFiscal
                              ? [{
                                  id: "comprobante-fiscal",
                                  titulo: `Comprobante fiscal (${c.comprobanteFiscal.tipo} ${c.comprobanteFiscal.numero})`,
                                  detalle: c.comprobanteFiscal.url,
                                  url: c.comprobanteFiscal.url,
                                }]
                              : []),
                            ...(!c.comprobanteFiscal && !c.documentoSieAnulado && (c.iimpDocumento || c.documentoSie)
                              ? [{
                                  id: "factura",
                                  titulo: c.iimpDocumento
                                    ? `Factura IIMP ${c.iimpDocumento.serie}-${c.iimpDocumento.numero}`
                                    : `Factura ${c.documentoSie ?? ""}`,
                                  detalle: c.iimpDocumento
                                    ? `${c.iimpDocumento.serie}-${c.iimpDocumento.numero}.pdf`
                                    : (c.documentoSie ?? ""),
                                  url: `/api/pagos/factura?cuotaId=${encodeURIComponent(c.id)}&inline=1`,
                                  downloadUrl: `/api/pagos/factura?cuotaId=${encodeURIComponent(c.id)}`,
                                }]
                              : []),
                          ];
                          return (
                            <div key={c.numero} className="rounded-lg border p-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-bold text-foreground">{c.numero}</span>
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold text-foreground">{numberUtils.monto(c.monto, expediente.moneda ?? "", { decimales: 2 })}</p>
                                    <p className="text-[10px] text-muted-foreground">
                                      Vence: {dateUtils.format(c.fechaVencimiento)}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground">
                                      {(c.documentoSieFechaEmision ?? c.iimpDocumento?.fechaEmision)
                                        ? `Factura emitida: ${dateUtils.format(c.documentoSieFechaEmision ?? c.iimpDocumento?.fechaEmision)}`
                                        : "Factura: pendiente de emisión"}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-end gap-1">
                                  <Badge className={`pointer-events-none text-[9px] ${c.estado === ESTADOS_CUOTA.PAGADO ? BADGE_STYLES.SUCCESS : c.estado === ESTADOS_CUOTA.VENCIDO ? BADGE_STYLES.DESTRUCTIVE : BADGE_STYLES.WARNING}`}>
                                    <span>{ESTADO_CUOTA_LABELS[c.estado] ?? c.estado}</span>
                                  </Badge>
                                </div>
                              </div>
                              <div className="mt-2 space-y-1">
                                {items.length === 0 ? (
                                  <p className="rounded-md bg-muted/40 px-2 py-1.5 text-[10px] text-muted-foreground">Sin documentos del cliente en esta cuota.</p>
                                ) : (
                                  items.map((it) => (
                                    <div key={it.id} className="flex items-center gap-2 rounded-md border border-border px-2 py-1">
                                      <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                      <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-foreground" title={it.titulo}>{it.titulo}</span>
                                      <span className="hidden shrink truncate text-[10px] text-muted-foreground sm:inline">{it.detalle}</span>
                                      <div className="flex shrink-0 items-center gap-0.5">
                                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" title="Vista previa" onClick={() => setPreviewDoc({ url: it.url, nombre: it.titulo })}>
                                          <Eye className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" title="Abrir en otra pestaña" asChild>
                                          <a href={it.url} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /></a>
                                        </Button>
                                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" title="Descargar" asChild>
                                          <a href={it.downloadUrl ?? it.url} download={it.detalle}><Download className="h-3.5 w-3.5" /></a>
                                        </Button>
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                              {c.documentoSieAnulado && <p className="mt-1.5 text-[10px] font-medium text-destructive">Factura anulada por el IIMP</p>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </TabsContent>

                  {eligeEmpresas(detailRow.tipoSolicitud) && (
                    <TabsContent value="empresas-contrato" className="pt-2">
                      <EmpresasContratoCard
                        servicio={empresasContratoFacturacion}
                        solicitudId={detailRow.solicitudId}
                        puedeModificar
                        onChanged={() => { void refrescarDetalle(detailRow); }}
                      />
                    </TabsContent>
                  )}

                  <TabsContent value="contacto" className="grid grid-cols-1 gap-3 pt-2 lg:grid-cols-2">
                    <div className="rounded-lg border p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Facturación de la reserva</p>
                      {expediente.facturacion ? (
                        <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                          <Dato label="Razón social" valor={expediente.facturacion.razonSocial} />
                          <Dato label="Documento" valor={[expediente.facturacion.tipoDocumento, expediente.facturacion.numeroDocumento].filter(Boolean).join(" ")} />
                          <Dato label="Dirección" valor={expediente.facturacion.direccion} />
                          <Dato label="Teléfono" valor={expediente.facturacion.telefono} />
                          <Dato label="Contacto de pagos" valor={expediente.facturacion.contacto} />
                          <Dato label="Correo" valor={expediente.facturacion.email} />
                          <Dato label="Comprobante" valor={TIPO_COMPROBANTE_LABELS[expediente.facturacion.tipoComprobante ?? ""] ?? expediente.facturacion.tipoComprobante} />
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">La reserva no tiene datos de facturación registrados.</p>
                      )}
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{expediente.empresasDistintas ? "Representante legal de la empresa que factura" : "Representante legal (firma del contrato)"}</p>
                      {expediente.empresa?.representanteLegal.nombre ? (
                        <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                          <Dato label="Nombre" valor={expediente.empresa.representanteLegal.nombre} />
                          <Dato label="Documento" valor={[TIPOS_DOCUMENTO_PERSONA_LABELS[expediente.empresa.representanteLegal.tipoDocumento] ?? "", expediente.empresa.representanteLegal.documento].filter(Boolean).join(" ")} />
                          <Dato label="Correo" valor={expediente.empresa.representanteLegal.correo} />
                          <Dato label="Celular" valor={expediente.empresa.representanteLegal.celular} />
                          <Dato label="Dirección" valor={expediente.empresa.representanteLegal.direccion} />
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">Sin representante registrado.</p>
                      )}
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Responsable de pagos</p>
                      {expediente.empresa?.responsables.pagos.nombre ? (
                        <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                          <Dato label="Nombre" valor={expediente.empresa.responsables.pagos.nombre} />
                          <Dato label="Documento" valor={[TIPOS_DOCUMENTO_PERSONA_LABELS[expediente.empresa.responsables.pagos.tipoDocumento ?? ""] ?? "", expediente.empresa.responsables.pagos.documento].filter(Boolean).join(" ")} />
                          <Dato label="Teléfono" valor={expediente.empresa.responsables.pagos.telefono} />
                          <Dato label="Correo" valor={expediente.empresa.responsables.pagos.email} />
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">Sin responsable de pagos registrado.</p>
                      )}
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Coordinación EXTEMIN</p>
                      {expediente.empresa?.responsables.extemin.nombre ? (
                        <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                          <Dato label="Nombre" valor={expediente.empresa.responsables.extemin.nombre} />
                          <Dato label="Documento" valor={[TIPOS_DOCUMENTO_PERSONA_LABELS[expediente.empresa.responsables.extemin.tipoDocumento ?? ""] ?? "", expediente.empresa.responsables.extemin.documento].filter(Boolean).join(" ")} />
                          <Dato label="Teléfono" valor={expediente.empresa.responsables.extemin.telefono} />
                          <Dato label="Correo" valor={expediente.empresa.responsables.extemin.email} />
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">Sin responsable EXTEMIN registrado.</p>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="empresa" className="pt-2">
                    <div className="rounded-lg border p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Ficha de la empresa</p>
                      {expediente.empresa ? (
                        <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                          <Dato label="Razón social" valor={expediente.empresa.razonSocial} />
                          <Dato label="Nombre comercial" valor={expediente.empresa.nombreComercial} />
                          <Dato label="RUC" valor={expediente.empresa.ruc} mono />
                          <Dato label="Tipo de documento" valor={TIPOS_DOCUMENTO_EMPRESA_LABELS[expediente.empresa.tipoDocumento] ?? expediente.empresa.tipoDocumento} />
                          <Dato label="País" valor={expediente.empresa.pais} />
                          <Dato label="Inicio de operaciones" valor={expediente.empresa.inicioOperaciones ? dateUtils.format(expediente.empresa.inicioOperaciones) : null} />
                          <Dato label="Dirección fiscal" valor={expediente.empresa.direccionFiscal} />
                          <Dato label="Teléfono" valor={expediente.empresa.telefono} />
                          <Dato label="Correo de contacto" valor={expediente.empresa.emailContacto} />
                          <Dato label="Correo de facturación" valor={expediente.empresa.emailFacturacion} />
                          <Dato label="Sitio web" valor={expediente.empresa.sitioWeb} />
                          <Dato label="Partida electrónica" valor={expediente.empresa.partidaElectronica} mono />
                          <Dato label="Actividad económica" valor={expediente.empresa.actividadEconomica} />
                          <Dato label="Estado SUNAT" valor={expediente.empresa.estadoContribuyente} />
                          <Dato label="Facturar a nombre de" valor={expediente.empresa.facturarANombre} />
                          <Dato label="Nombre para friso" valor={expediente.empresa.nombreFriso} />
                          <Dato label="Comprobante" valor={TIPO_COMPROBANTE_LABELS[expediente.empresa.tipoComprobante] ?? expediente.empresa.tipoComprobante} />
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">La empresa no está registrada en Empresas.</p>
                      )}
                    </div>
                  </TabsContent>

                  <TabsContent value="solicitud" className="space-y-3 pt-2">
                    <div className="rounded-lg border p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Datos de la solicitud</p>
                      <div className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-3">
                        <Dato label="Contrato IIMP" valor={expediente.contrato} mono />
                        <Dato label="Cuenta corriente" valor={expediente.cuentaCorriente} mono />
                        <Dato label="Estado de la solicitud" valor={ESTADOS_SOLICITUD_LABELS[expediente.estadoSolicitud as EstadoSolicitud] ?? expediente.estadoSolicitud} />
                        <Dato label="Reserva registrada" valor={expediente.reservaAt ? dateUtils.formatDateTime(expediente.reservaAt) : null} />
                        <Dato label="Empresa (solicitud)" valor={expediente.empresaNombre} />
                        <Dato label="Correo del solicitante" valor={expediente.email} />
                      </div>
                    </div>

                    {expediente.requisitos && (
                      <div className="rounded-lg border p-3">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Requisitos de facturación (respuesta del cliente)
                          </p>
                          {expediente.requisitos.cuota ? (
                            <Badge variant="secondary" className="pointer-events-none text-[9px]">
                              <span>Declarado en la cuota {expediente.requisitos.cuota}</span>
                            </Badge>
                          ) : null}
                        </div>
                        <div className="space-y-1.5">
                          <RequisitoFila marcado={expediente.requisitos.oc} titulo="Orden de compra (OC)" descripcion="documento que autoriza la compra del producto o servicio." />
                          <RequisitoFila marcado={expediente.requisitos.hes} titulo="Hoja de entrada de servicio (HES)" descripcion="constancia de conformidad del servicio recibido." />
                          <RequisitoFila marcado={expediente.requisitos.plataforma} titulo="Registro en plataforma o portal de proveedores" descripcion="indica si tu empresa requiere registrar la factura en una plataforma para su validación o aprobación." />
                          <RequisitoFila marcado={expediente.requisitos.valorizacion} titulo="Valorización o cotización aprobada" descripcion="documento que sustenta el importe contratado." />
                          <RequisitoFila marcado={Boolean(expediente.requisitos.otros)} titulo="Otros requisitos" descripcion="especifica qué documento necesita tu empresa." />
                          <RequisitoFila marcado={expediente.requisitos.ninguna} titulo="Ninguna de las anteriores" descripcion="mi empresa no requiere estos documentos (por ejemplo, empresas extranjeras o sin orden de compra)." />
                        </div>
                        {expediente.requisitos.descripcionFactura && (
                          <div className="mt-2 rounded-md border border-border bg-muted/20 px-2.5 py-1.5 text-[11px]">
                            <span className="font-semibold text-foreground">Descripción de mi factura: </span>
                            <span className="text-muted-foreground">{expediente.requisitos.descripcionFactura}</span>
                          </div>
                        )}
                        {expediente.requisitos.plataforma && (
                          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-muted/40 px-2.5 py-1.5 text-[10px] text-muted-foreground">
                            <span>Plataforma: <span className="font-medium text-foreground">{expediente.requisitos.plataformaNombre ?? "—"}</span></span>
                            {expediente.requisitos.plataformaUrl && (
                              <a href={expediente.requisitos.plataformaUrl} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1 text-primary hover:underline">
                                <ExternalLink className="h-3 w-3 shrink-0" /><span className="truncate">{expediente.requisitos.plataformaUrl}</span>
                              </a>
                            )}
                          </div>
                        )}
                        {expediente.requisitos.otros && (
                          <p className="mt-2 rounded-md bg-muted/40 px-2.5 py-1.5 text-[10px] text-muted-foreground">
                            Otros: <span className="font-medium text-foreground">{expediente.requisitos.otros}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {expediente.contratoFirmadoSgc && (
                      <Button size="sm" variant="outline" className="w-full" asChild>
                        <a href={expediente.contratoFirmadoSgc.url} target="_blank" rel="noreferrer">
                          <FileText className="mr-1.5 h-3.5 w-3.5" />
                          <span>Ver contrato firmado (SGC)</span>
                        </a>
                      </Button>
                    )}

                    <div className="overflow-hidden rounded-lg border">
                      <p className="border-b bg-muted/20 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Documentos de la solicitud ({expediente.documentos.length})
                      </p>
                      {expediente.documentos.length === 0 ? (
                        <p className="px-3 py-3 text-xs text-muted-foreground">Sin documentos adjuntos en la solicitud.</p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2 p-2 sm:grid-cols-2">
                          {expediente.documentos.map((d) => (
                            <div key={d.id} className="flex items-start gap-2 rounded-lg border border-border px-3 py-2">
                              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-medium text-foreground">{tituloDocumento(d)}</p>
                                <p className="truncate text-[10px] text-muted-foreground">{d.nombre ?? d.url}</p>
                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                  {d.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO && (
                                    <Badge className={`pointer-events-none text-[9px] ${BADGE_STYLES.WARNING}`}><span>Observado</span></Badge>
                                  )}
                                  <Badge variant="secondary" className="pointer-events-none text-[9px]">
                                    <span>{TIPOS_DOCUMENTO_SOLICITUD_LABELS[d.categoria ?? ""] ?? "Documento"}</span>
                                  </Badge>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" title="Vista previa" onClick={() => setPreviewDoc({ url: d.url, nombre: tituloDocumento(d) })}>
                                  <Eye className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" title="Abrir en otra pestaña" asChild>
                                  <a href={d.url} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /></a>
                                </Button>
                                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" title="Descargar" asChild>
                                  <a href={d.url} download={d.nombre ?? tituloDocumento(d)}><Download className="h-3.5 w-3.5" /></a>
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
              ) : (
                <p className="text-xs text-muted-foreground">No se pudo cargar el expediente.</p>
              )}
            </div>
          )}
          </div>
          <div className="shrink-0 border-t border-slate-100 px-5 py-3 flex justify-end">
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => setDetailOpen(false)}>Cerrar</Button>
          </div>
        </DialogContent>
      </Dialog>

      <DocumentoPreviewDialog documento={previewDoc} onClose={() => setPreviewDoc(null)} />

      {/* Pay dialog — editable cuotas */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col !px-0 !py-0 overflow-hidden">
          {/* Header */}
          <div className="shrink-0 px-5 pt-4 pb-2 border-b border-slate-100 !pr-12">
            <h3 className="text-sm font-semibold text-slate-800">Detalle de facturacion</h3>
          </div>
          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
          {payRow && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/20 p-3 text-xs">
                <div><span className="text-muted-foreground">Stand:</span> <span className="font-mono font-medium">{payRow.standCode}</span></div>
                <div><span className="text-muted-foreground">Estado:</span> <Badge className={`text-[10px] pointer-events-none ${payRow.estado === ESTADOS_FACTURACION.PAGADO ? BADGE_STYLES.SUCCESS : BADGE_STYLES.WARNING}`}>{payRow.estado === ESTADOS_FACTURACION.PAGADO ? "Completado" : "En proceso"}</Badge></div>
                <div><span className="text-muted-foreground">Monto total:</span> <span className="font-medium">{payRow.montoTotal.toFixed(2)} {payRow.moneda}</span></div>
                <div><span className="text-muted-foreground">Tipo:</span> <span>{payRow.tipo === TIPOS_FACTURACION.NIU_BIZZ ? "Niubizz" : "Manual"}</span></div>
              </div>

              {/* Plan definido por el cliente en el contrato: no editable. */}
              {payRow.planCliente && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-700">
                  Las cuotas las definio el cliente en el contrato y no son editables. Aqui solo se confirman los pagos
                  (voucher del cliente) y se adjunta el comprobante fiscal.
                </div>
              )}

              {/* Modo de pago selector (solo si el plan no viene del contrato) */}
              {!payRow.planCliente && (
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2">Modo de pago</p>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input type="radio" name="modoPagoDetail" checked={modoPago === "completo"}
                      onChange={async () => {
                        setModoPago("completo");
                        try { await internalApi.patch("/api/facturacion/actualizar", { id: payRow.id, modoPago: "completo" }); }
                        catch { toast.error("Error"); }
                      }} className="text-emerald-600" />
                    Pago completo
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs">
                    <input type="radio" name="modoPagoDetail" checked={modoPago !== "completo"}
                      onChange={async () => {
                        setModoPago("cuotas");
                        try { await internalApi.patch("/api/facturacion/actualizar", { id: payRow.id, modoPago: "cuotas" }); }
                        catch { toast.error("Error"); }
                      }} className="text-emerald-600" />
                    Pago por cuotas
                  </label>
                </div>
              </div>
              )}

              {/* Cuotas section — con cuotas configuradas */}
              {(modoPago !== "completo" || payRow.cuotas.length > 0) && (
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2">
                  Cuotas ({payRow.cuotas.length})
                  {payRow.cuotas.length > 0 && (
                    <span className="font-normal text-slate-400 ml-1">
                      — Total: {payRow.cuotas.reduce((s, c) => s + c.monto, 0).toFixed(2)} / {payRow.montoTotal.toFixed(2)} {payRow.moneda}
                    </span>
                  )}
                </p>
                {payRow.cuotas.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center">
                    <p className="text-xs text-slate-400">Sin cuotas registradas</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Usa el formulario inferior para agregar cuotas.</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {payRow.cuotas.map((c) => (
                      <div key={c.id} className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs">
                        <span className="font-mono font-medium text-slate-600">#{c.numero}</span>
                        <span className="flex-1">{c.monto.toFixed(2)} {payRow.moneda}</span>
                        {c.fechaVencimiento && <span className="text-[10px] text-slate-400">{dateUtils.formatDateTime(c.fechaVencimiento)}</span>}
                        <Badge className={`text-[9px] pointer-events-none ${c.estado === ESTADOS_CUOTA.PAGADO ? BADGE_STYLES.SUCCESS : BADGE_STYLES.WARNING}`}>
                          {c.estado === ESTADOS_CUOTA.PAGADO ? "Pagado" : "Pendiente"}
                        </Badge>
                        {c.comprobante && (
                          <a href={c.comprobante} target="_blank" className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-700" title="Ver voucher adjunto">
                            <FileText className="h-3 w-3" />
                            <span>Voucher</span>
                          </a>
                        )}
                        {c.comprobanteFiscal && (
                          <a href={c.comprobanteFiscal.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-700" title={`Comprobante fiscal: ${c.comprobanteFiscal.tipo} ${c.comprobanteFiscal.numero}`}>
                            <Receipt className="h-3 w-3" />
                            <span>Comprobante</span>
                          </a>
                        )}
                        {c.estado === ESTADOS_CUOTA.PAGADO && (
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-slate-500"
                            title={c.comprobanteFiscal ? "Reemplazar comprobante fiscal" : "Adjuntar comprobante fiscal"}
                            onClick={() => abrirComprobanteFiscal(c)} disabled={savingFiscal}>
                            <Receipt className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {c.estado === ESTADOS_CUOTA.PENDIENTE && c.comprobante && (
                          <Button variant="ghost" size="sm" className="h-6 px-2 text-[11px] font-semibold text-emerald-600"
                            title="Confirmar pago con el voucher del cliente"
                            onClick={() => { if (c.comprobante) void confirmarConVoucher(c.id, c.comprobante); }}>
                            <Check className="h-3.5 w-3.5" />
                            <span>Confirmar</span>
                          </Button>
                        )}
                        {c.estado === ESTADOS_CUOTA.PENDIENTE && !c.comprobante && (
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-emerald-600"
                            title="Registrar pago (adjuntar comprobante)"
                            onClick={() => { setPayCuotaId(c.id); setComprobanteFile(null); }}>
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {!payRow.planCliente && (
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-red-400 hover:text-red-600"
                            title="Eliminar cuota"
                            onClick={() => setDeleteCuotaId(c.id)}>
                            <X className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}
            </div>
          )}
          </div>
          {/* Footer — agregar cuota solo si el plan no viene del contrato */}
          {payRow && !payRow.planCliente && modoPago !== "completo" && (
            (() => {
              const sumaCuotas = payRow.cuotas.reduce((s, c) => s + c.monto, 0);
              const pendiente = payRow.montoTotal - sumaCuotas;
              const excede = sumaCuotas >= payRow.montoTotal;
              const montoValido = newCuotaMonto && Number(newCuotaMonto) > 0;
              const fechaValida = !!newCuotaVencimiento;
              const hoy = dateUtils.todayInputValue();
              const fechaPasada = fechaValida && newCuotaVencimiento < hoy;
              const superaPendiente = montoValido && Number(newCuotaMonto) > pendiente;
              const valido = montoValido && fechaValida && !excede && !superaPendiente && !fechaPasada;

              return (
            <div className="shrink-0 border-t border-slate-100 px-5 py-3 space-y-2">
              <div className="flex gap-2">
                <Input className="text-xs flex-1" type="number" step="0.01" min="0.01"
                  placeholder={`Monto (max ${pendiente.toFixed(2)})`}
                  value={newCuotaMonto} onChange={(e) => setNewCuotaMonto(e.target.value)} />
                <Input className="text-xs w-36" type="date" value={newCuotaVencimiento}
                  min={hoy}
                  onChange={(e) => setNewCuotaVencimiento(e.target.value)} required />
                <Button size="sm" variant="outline" className="rounded-full shrink-0" onClick={handleAddCuota}
                  disabled={addingCuota || !valido}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
              {excede && <p className="text-[10px] text-red-500 text-center">Las cuotas ya cubren el monto total de {payRow.montoTotal.toFixed(2)}.</p>}
              {!excede && superaPendiente && <p className="text-[10px] text-red-500 text-center">El monto supera el pendiente ({pendiente.toFixed(2)}). Maximo: {pendiente.toFixed(2)}.</p>}
              {!excede && !superaPendiente && fechaPasada && <p className="text-[10px] text-red-500 text-center">La fecha de emisión no puede ser anterior a hoy.</p>}
              {!excede && !superaPendiente && !fechaPasada && !valido && <p className="text-[10px] text-amber-500 text-center">Ingresa monto y fecha para agregar.</p>}
              {!excede && !superaPendiente && valido && <p className="text-[10px] text-slate-400 text-center">Pendiente: {pendiente.toFixed(2)} {payRow.moneda} — quedara { (pendiente - Number(newCuotaMonto)).toFixed(2) } despues de agregar.</p>}
            </div>
            );
            })()
          )}
        </DialogContent>
      </Dialog>

      {/* Edit modal — configurar tipo de pago */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-5 w-5" />
              <span>Configurar facturacion</span>
            </DialogTitle>
          </DialogHeader>
          {editRow && (
            <div className="space-y-4 text-sm">
              <div className="text-xs text-slate-500">
                <span className="font-mono font-medium text-slate-700">{editRow.standCode}</span>
                <span className="mx-2">·</span>
                <span>{editRow.montoTotal.toFixed(2)} {editRow.moneda}</span>
              </div>
              <div>
                <Label className="text-xs">Tipo de pago</Label>
                <Select value={editTipo} onValueChange={setEditTipo}>
                  <SelectTrigger className="text-xs mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TIPOS_FACTURACION.MANUAL}><span>Manual</span></SelectItem>
                    <SelectItem value={TIPOS_FACTURACION.NIU_BIZZ} disabled={!NIUBIZ_HABILITADO}><span>Niubizz</span></SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button size="sm" className="rounded-full w-full" onClick={async () => {
                try {
                  await internalApi.patch(`/api/facturacion/actualizar`, { id: editRow.id, tipo: editTipo });
                  toast.success("Actualizado");
                  setEditOpen(false);
                  load(page);
                } catch { toast.error("Error al actualizar"); }
              }}>
                Guardar cambios
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <EditarCuotasFacturacionDialog
        fila={edicionCuotas}
        onOpenChange={(abierto) => { if (!abierto) setEdicionCuotas(null); }}
        onGuardado={() => { void load(page); }}
      />

      <ActualizarDatosFacturacionDialog
        solicitudId={actualizarDatosId}
        onOpenChange={(abierto) => { if (!abierto) setActualizarDatosId(null); }}
        onActualizado={() => { void load(page); }}
      />

      {/* Confirm delete dialog */}
      <Dialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle><span>{BAJA_FACTURACION_TEXTOS.TITULO}</span></DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">{BAJA_FACTURACION_TEXTOS.DESCRIPCION}</p>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" size="sm" className="flex-1 rounded-full" onClick={() => setDeleteId(null)}>Cancelar</Button>
            <Button variant="destructive" size="sm" className="flex-1 rounded-full" onClick={async () => {
              if (!deleteId) return;
              try {
                const { solicitudLiberada } = await internalApi.delete<EliminarFacturacionResponseDTO>(`/api/facturacion/eliminar?id=${deleteId}`);
                toast.success(solicitudLiberada ? BAJA_FACTURACION_TEXTOS.SOLICITUD_LIBERADA : BAJA_FACTURACION_TEXTOS.DADA_DE_BAJA);
                load(page);
              } catch { toast.error(BAJA_FACTURACION_TEXTOS.ERROR); }
              setDeleteId(null);
            }}><span>{BAJA_FACTURACION_TEXTOS.CONFIRMAR}</span></Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm delete cuota */}
      <Dialog open={!!deleteCuotaId} onOpenChange={() => setDeleteCuotaId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle><span>Eliminar cuota</span></DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">La cuota sera eliminada permanentemente. Esta accion no se puede deshacer.</p>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" size="sm" className="flex-1 rounded-full" onClick={() => setDeleteCuotaId(null)}>Cancelar</Button>
            <Button variant="destructive" size="sm" className="flex-1 rounded-full" onClick={async () => {
              if (!deleteCuotaId) return;
              try { await internalApi.post("/api/facturacion/eliminar-cuota", { cuotaId: deleteCuotaId }); toast.success("Eliminada");
                if (payRow) { const d = await internalApi.get<FacturacionItem>(`/api/facturacion/detalle?id=${payRow.id}`); setPayRow(d); } }
              catch { toast.error("Error"); }
              setDeleteCuotaId(null);
            }}>Eliminar</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Pay cuota — upload comprobante */}
      <Dialog open={!!payCuotaId} onOpenChange={() => setPayCuotaId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle><span>Registrar pago de cuota</span></DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-xs text-slate-500">Adjunta el comprobante de pago (documento o imagen).</p>
            <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-4 transition-all ${
              comprobanteFile ? "border-emerald-300 bg-emerald-50/50" : "border-slate-300 bg-slate-50/50 hover:border-emerald-300"
            }`}>
              {comprobanteFile ? (
                <div className="flex items-center gap-2 text-xs text-emerald-700">
                  <Check className="h-4 w-4" />
                  <span className="truncate max-w-[180px]">{comprobanteFile.name}</span>
                </div>
              ) : (
                <>
                  <Upload className="h-6 w-6 text-slate-400" />
                  <span className="text-xs font-medium text-slate-600">Subir comprobante</span>
                  <span className="text-[10px] text-slate-400">PDF, JPG, PNG, DOCX — max 10 MB</span>
                </>
              )}
              <input type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.docx"
                onChange={(e) => { const f = e.target.files?.[0] ?? null; setComprobanteFile(f); }} />
            </label>
            <Button size="sm" className="rounded-full w-full" disabled={!comprobanteFile || uploadingComprobante}
              onClick={async () => {
                if (!payCuotaId || !comprobanteFile) return;
                setUploadingComprobante(true);
                try {
      const urlComprobante = await uploadService.subir(comprobanteFile);
      await internalApi.post("/api/facturacion/pagar-cuota", { cuotaId: payCuotaId, comprobante: urlComprobante });
                  toast.success("Cuota pagada");
                  setPayCuotaId(null);
                  if (payRow) { const d = await internalApi.get<FacturacionItem>(`/api/facturacion/detalle?id=${payRow.id}`); setPayRow(d); }
                  load(page);
                } catch { toast.error("Error"); }
                setUploadingComprobante(false);
              }}>
              {uploadingComprobante ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Check className="h-4 w-4 mr-1" />}
              Confirmar pago
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm archive dialog */}
      <Dialog open={!!archiveId} onOpenChange={() => setArchiveId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle><span>Archivar facturacion</span></DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">Una vez archivado, el registro quedara en modo solo lectura y no se podra volver atras.</p>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" size="sm" className="flex-1 rounded-full" onClick={() => setArchiveId(null)}>Cancelar</Button>
            <Button variant="default" size="sm" className="flex-1 rounded-full bg-purple-600 hover:bg-purple-700"
              onClick={async () => {
                if (!archiveId) return;
                try { await internalApi.patch("/api/facturacion/actualizar", { id: archiveId, estado: ESTADOS_FACTURACION.ARCHIVADO }); toast.success("Archivado"); load(page); }
                catch { toast.error("Error"); }
                setArchiveId(null);
              }}>Archivar</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Comprobante fiscal — boleta/factura adjuntada por Facturacion */}
      <Dialog open={!!fiscalCuotaId} onOpenChange={() => setFiscalCuotaId(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle><span>Comprobante fiscal</span></DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-xs text-slate-500">
              Adjunta la boleta o factura de la cuota pagada. El cliente podra verla y descargarla
              en el portal, y recibira un correo de aviso.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Tipo</Label>
                <Select value={fiscalTipo} onValueChange={setFiscalTipo}>
                  <SelectTrigger className="text-xs mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TIPOS_COMPROBANTE.FACTURA}><span>Factura</span></SelectItem>
                    <SelectItem value={TIPOS_COMPROBANTE.BOLETA}><span>Boleta</span></SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Numero</Label>
                <Input className="text-xs mt-1" placeholder="F001-1234" maxLength={30}
                  value={fiscalNumero} onChange={(e) => setFiscalNumero(e.target.value)} />
              </div>
            </div>
            <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-4 transition-all ${
              fiscalFile ? "border-emerald-300 bg-emerald-50/50" : "border-slate-300 bg-slate-50/50 hover:border-emerald-300"
            }`}>
              {fiscalFile ? (
                <div className="flex items-center gap-2 text-xs text-emerald-700">
                  <Check className="h-4 w-4" />
                  <span className="truncate max-w-[180px]">{fiscalFile.name}</span>
                </div>
              ) : (
                <>
                  <Upload className="h-6 w-6 text-slate-400" />
                  <span className="text-xs font-medium text-slate-600">Subir comprobante</span>
                  <span className="text-[10px] text-slate-400">PDF o imagen — max 10 MB</span>
                </>
              )}
              <input type="file" className="hidden" accept={COMPROBANTE_FISCAL_ACCEPT}
                onChange={(e) => { const f = e.target.files?.[0] ?? null; setFiscalFile(f); e.target.value = ""; }} />
            </label>
            <Button size="sm" className="rounded-full w-full"
              disabled={!fiscalFile || !fiscalNumero.trim() || savingFiscal}
              onClick={() => { void guardarComprobanteFiscal(); }}>
              {savingFiscal ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Check className="h-4 w-4 mr-1" />}
              Guardar comprobante
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {confirmDialog}
    </main>
  );
}
