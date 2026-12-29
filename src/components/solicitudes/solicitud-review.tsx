"use client";

import { esSolicitudAdministrativa, esSolicitudConAuspicios } from "@/lib/shared/utils/tipo-solicitud";
import { useEffect, useRef, useState } from "react";
import { Alert, AlertDescription, Button, Badge, Textarea, Label, Dialog, DialogContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DialogFooter, DialogHeader, DialogTitle } from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, CheckCircle2, XCircle, Clock, UserCircle2, ChevronDown, ChevronLeft, ChevronRight, FileText, Pencil, Eye, Download, ExternalLink, Loader2, RefreshCw, Trash2 } from "lucide-react";
import {
  REVISION_AREAS,
  REVISION_AREA_LABELS,
  REVISION_AREA_PERMISSIONS,
  REVISION_AREA_SGC_STEP,
  RESULTADOS_APROBACION,
  BADGE_STYLES,
  PERMISSIONS,
  TIPOS_DOCUMENTO_SOLICITUD,
  CATEGORIAS_DOCUMENTO,
  SGC_LIFECYCLE_STATUSES,
  SGC_SUBSANACION_MODOS,
  ESTADOS_SOLICITUD,
  ESTADOS_PAGO_SOLICITUD,
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_DOCUMENTO_SOLICITUD_LABELS,
  ESTADOS_DOCUMENTO_SOLICITUD_MAESTRA_ID,
  MAESTRA_TABLAS,
  ANEXOS_REQUERIDOS,
  ANEXOS_CLIENTE_TEXTOS,
  ORIGENES_DOCUMENTO,
  SOLICITUDES_DD_APTITUD,
  SOLICITUDES_DD_MENSAJES,
  FACTURACION_ANTICIPADA_TEXTOS,
  MOTIVOS_FACTURACION_ANTICIPADA_MENSAJES,
  ANEXO_ASOCIADO_TEXTOS,
  CARGA_FIRMA_ASOCIADO_TEXTOS,
  CIERRE_SGC_TEXTOS,
  MOTIVOS_CARGA_ANEXO_ASOCIADO_MENSAJES,
  type ResultadoAprobacion,
} from "@/lib/shared/constants";
import { anexoQuedaEnSolicitud, esAnexoDelAsociado, motivoNoCargaAnexoAsociado, puedeGestionarAnexosAsociado, puedeQuitarAnexoAsociado } from "@/lib/shared/utils/anexos-asociado";
import { puedeAsociadoCargarContratoFirmado } from "@/lib/shared/utils/carga-firma-asociado";
import { cierreSgcDisponible, motivoNoCierreSgc, puedeCerrarExpedienteSgc, type CierreSgcDisponible } from "@/lib/shared/utils/cierre-sgc";
import { motivoNoFacturacionAnticipada, pendienteAprobacionLegal } from "@/lib/shared/utils/facturacion-anticipada";
import { ddUtils } from "@/lib/shared/utils/debida-diligencia";
import { useMaestraLabels } from "@/hooks/use-maestra-labels";
import { areasRevisionLocal, legalDelegadaAlSgc } from "@/lib/shared/utils/revision-areas";
import { anexosBloqueantesFaltantes, anexosRequeridosFaltantes, claveDocumentoLogico, contratoClientePendienteFirma, contratoFirmadoPendienteReemplazo, contratoFirmadoSubidoPorAsociado, esObservacionSgcContrato, hayContratoAdminNuevoParaFirmar, hayFirmadoPosteriorAlContratoCorregido, modoSubsanacionEfectivo, rechazoEsperaFirmaCliente, sgcObservacionesAbiertas } from "@/lib/shared/utils/solicitud-documentos";
import { solicitudesService } from "@/lib/client/api/services/solicitudes-service";
import { contratosService } from "@/lib/client/api/services/contratos-service";
import { sgcService } from "@/lib/client/api/services/sgc-service";
import { toast } from "sonner";
import { useConfirm } from "@/hooks/use-confirm";
import type { SolicitudDTO } from "@/types/dto/solicitudes/solicitudes-response.dto";
import type { SolicitudDdEstadoDTO } from "@/types/dto/solicitudes/solicitud-dd-estado.dto";
import { RevisionStepIndicator } from "./revision-step-indicator";
import { CerrarSgc } from "./cerrar-sgc";
import { MontajistaAsignada } from "./montajista-asignada";
import { useSesion } from "@/hooks/use-sesion";
import { SgcExpedientePanel } from "@/components/sgc/sgc-expediente-panel";
import { SgcVinculoPanel } from "@/components/sgc/sgc-vinculo-panel";
import { SgcDocumentoUpload } from "@/components/sgc/sgc-documento-upload";
import { dateUtils } from "@/lib/shared/utils/date";
import { stringUtils } from "@/lib/shared/utils/string";
import { resumenTiposStand } from "@/lib/shared/utils/tipo-stand";
import { puedeGenerarOrdenPago, sgcAprobado, sgcEnRevisionLegal } from "@/lib/shared/utils/sgc-estado";

type SolicitudRow = SolicitudDTO;

interface RevisionData {
  id: string;
  solicitudId: string;
  area: string;
  estado: string;
  comentario: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
}

function getRevision(row: SolicitudRow, area: string): RevisionData | null {
  return row.revisiones.find((r) => r.area === area) ?? null;
}

/** Etiqueta del requisito de un documento (RF-13): Ficha RUC, Vigencia de Poder, DNI/Pasaporte. */
function etiquetaRequisito(requisito?: string | null): string | null {
  return ANEXOS_REQUERIDOS.find((a) => a.key === requisito)?.label ?? null;
}

/** Tipo de vista previa segun la extension del archivo. */
function tipoPreview(url: string): "pdf" | "imagen" | "otro" {
  const ext = url.split("?")[0]?.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "webp", "gif", "bmp"].includes(ext)) return "imagen";
  return "otro";
}

function canReviewArea(permissions: string[], area: string): boolean {
  const perm = REVISION_AREA_PERMISSIONS[area as keyof typeof REVISION_AREA_PERMISSIONS];
  if (!perm) return false;
  return permissions.includes(perm) || permissions.includes(PERMISSIONS.ADMIN_FULL);
}

export function SolicitudReview({
  row,
  userPermissions,
  onSaved,
  onClose,
  onOrdenPago,
}: {
  row: SolicitudRow;
  userPermissions: string[];
  onSaved: (updated: SolicitudRow) => void;
  onClose: () => void;
  onOrdenPago?: () => void;
}) {
  const [currentStep, setCurrentStep] = useState(0);
  const stepStorageKey = `solicitud-review:${row.id}:step`;
  const documentoEstadoLabels = useMaestraLabels(
    MAESTRA_TABLAS.DOCUMENTO_ESTADO,
    ESTADOS_DOCUMENTO_SOLICITUD_MAESTRA_ID,
    ESTADOS_DOCUMENTO_SOLICITUD_LABELS,
  );
  const [reviewState, setReviewState] = useState<Record<string, { accion: string; comentario: string }>>({
    [REVISION_AREAS.ASOCIADO]: { accion: row.revisionAsociado?.estado ?? RESULTADOS_APROBACION.PENDIENTE, comentario: row.revisionAsociado?.comentario ?? "" },
    [REVISION_AREAS.LEGAL]: { accion: row.revisionLegal?.estado ?? RESULTADOS_APROBACION.PENDIENTE, comentario: row.revisionLegal?.comentario ?? "" },
  });
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [regenerandoContrato, setRegenerandoContrato] = useState(false);
  const [habilitandoContrato, setHabilitandoContrato] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [confirmReject, setConfirmReject] = useState<{ area: string; accion: string } | null>(null);
  /** Documentos (IDs) marcados para observar en el paso Asociado. */
  const [docsObservar, setDocsObservar] = useState<string[]>([]);
  const [versionesAbiertas, setVersionesAbiertas] = useState<Record<string, boolean>>({});
  const [confirmObservar, setConfirmObservar] = useState(false);
  const [editing, setEditing] = useState(false);
  const [aprobandoBypass, setAprobandoBypass] = useState(false);
  /** Si el SGC admite cerrar el expediente con el contrato firmado (llega con el detalle del expediente). */
  const [cierreSgc, setCierreSgc] = useState<CierreSgcDisponible | null>(null);
  const [pasandoFacturacion, setPasandoFacturacion] = useState(false);
  /** Documento adicional que se esta quitando. */
  const [quitandoDoc, setQuitandoDoc] = useState<string | null>(null);
  /** Documento en vista previa (modal en la misma vista). */
  const [previewDoc, setPreviewDoc] = useState<{ url: string; nombre: string } | null>(null);
  /** Copia local para reflejar de inmediato los documentos recien subidos. */
  const [docsAdjuntosLocales, setDocsAdjuntosLocales] = useState(row.docsAdjuntos ?? []);
  const { confirm, confirmDialog } = useConfirm();
  const { session } = useSesion();
  const [ddEstado, setDdEstado] = useState<SolicitudDdEstadoDTO | null>(null);
  const [ddCargando, setDdCargando] = useState(true);

  useEffect(() => {
    let activo = true;
    solicitudesService
      .ddEstado(row.id)
      .then((estado) => { if (activo) setDdEstado(estado); })
      .catch(() => { if (activo) setDdEstado(null); })
      .finally(() => { if (activo) setDdCargando(false); });
    return () => { activo = false; };
  }, [row.id]);

  /* Misma regla APTO / NO APTO que la bandeja; sin evaluacion queda NO APTO. */
  const ddBloqueado = !ddCargando && ddUtils.aptitudSolicitud(ddEstado) !== SOLICITUDES_DD_APTITUD.APTO;
  const isAdmin = userPermissions.includes(PERMISSIONS.ADMIN_FULL);
  const esReservaEmpresa = esSolicitudAdministrativa(row.tipo);
  const firmaSubidaAsociado = esReservaEmpresa && contratoFirmadoSubidoPorAsociado(row);
  /* La reserva administrativa no pasa por Debida Diligencia: el admin ya valido la empresa. */
  const ddAccionesBloqueadas = !esReservaEmpresa && (ddCargando || (ddBloqueado && !isAdmin));

  const contratoPendienteFirma = esReservaEmpresa && contratoClientePendienteFirma(row);
  /* Aprobar y Observar siempre esperan la firma; Rechazar no en auspicios (el cliente firma en el SGC). */
  const rechazoBloqueadoPorFirma = rechazoEsperaFirmaCliente(row);
  const contratosFirmadosVigentes = row.docsAdjuntos.filter(
    (doc) =>
      doc.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO &&
      (!doc.estado || doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO),
  );
  const contratoFirmadoVigente = contratosFirmadosVigentes.length > 0;
  const areas = esReservaEmpresa
    ? [REVISION_AREAS.ASOCIADO]
    : areasRevisionLocal(row.revisiones, { sgcEnabled: row.sgcEnabled });
  // El SGC es el ultimo paso (Legal delegada) SOLO si la integracion esta habilitada.
  const legalDelegada = legalDelegadaAlSgc(row.revisiones);
  const ingresoFlujoRegular =
    !esReservaEmpresa ||
    firmaSubidaAsociado ||
    Boolean(row.sgcEstadoEnvio) ||
    Boolean(row.sgcLifecycleStatus);
  const mostrarSgc = ingresoFlujoRegular && row.sgcEnabled && legalDelegada;
  const sgcStepIndex = areas.length;
  const stepAreas: Record<number, string> = {
    ...Object.fromEntries(areas.map((area, idx) => [idx, area])),
    ...(mostrarSgc ? { [sgcStepIndex]: REVISION_AREA_SGC_STEP } : {}),
  };
  const totalSteps = areas.length + (mostrarSgc ? 1 : 0);
  const esPasoSgc = mostrarSgc && currentStep === sgcStepIndex;
  const isLast = currentStep === totalSteps - 1;
  const isFirst = currentStep === 0;

  /** BYPASS SOLO ADMIN: aprueba Legal (SGC) sin esperar al SGC real. */
  /** Resube el contrato generado desde la plantilla con los datos de la solicitud (correccion SGC). */
  const regenerarContratoGenerado = async () => {
    setRegenerandoContrato(true);
    try {
      await contratosService.generar({ solicitudId: row.id });
      if (
        !row.contratoHabilitado &&
        (row.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE ||
          row.estadoSolicitud === ESTADOS_SOLICITUD.OBSERVADO)
      ) {
        await solicitudesService.habilitarContrato({ solicitudId: row.id });
      }
      toast.success("Contrato regenerado y habilitado para firma");
      onSaved(row);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo regenerar el contrato");
    } finally {
      setRegenerandoContrato(false);
    }
  };

  /** Genera el contrato desde la plantilla (si aun no existe) y habilita la firma. */
  const habilitarContrato = async () => {
    setHabilitandoContrato(true);
    try {
      const contratoExistente = row.docsAdjuntos.some(
        (doc) => doc.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO &&
          (!doc.estado || doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO),
      );
      if (!contratoExistente) {
        await contratosService.generar({ solicitudId: row.id });
      }
      await solicitudesService.habilitarContrato({ solicitudId: row.id });
      toast.success(contratoExistente
        ? "Contrato habilitado para la firma del cliente"
        : "Contrato generado y habilitado para la firma del cliente");
      onSaved(row);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo generar/habilitar el contrato");
    } finally {
      setHabilitandoContrato(false);
    }
  };

  /** Confirmacion del flujo alterno: el Asociado registra el PDF firmado por el cliente. */
  const confirmarSubidaFirmaAsociado = async (archivos: File[]): Promise<boolean> => {
    const nombre = archivos[0]?.name ?? "contrato firmado";
    const usuario = session?.email ?? "el Asociado";
    return confirm({
      title: "Registrar contrato firmado por el cliente",
      description:
        `Vas a registrar "${nombre}" como equivalente al contrato firmado por el cliente. ` +
        `Quedara auditado que lo subio ${usuario}.`,
      confirmLabel: "Subir contrato firmado",
      cancelLabel: "Cancelar",
    });
  };

  /** Refresca el detalle para que los documentos subidos aparezcan sin cerrar el modal. */
  const refrescarDocumentos = async () => {
    try {
      const fresh = await solicitudesService.detalle(row.id);
      setDocsAdjuntosLocales(fresh.docsAdjuntos ?? []);
      onSaved(fresh);
    } catch {
      onSaved(row);
    }
  };

  /** Quita un documento adicional que el Asociado subio por error (antes de su aprobacion). */
  const quitarAnexoAsociado = async (doc: { id: string; nombre: string }) => {
    const ok = await confirm({
      title: ANEXO_ASOCIADO_TEXTOS.QUITAR_TITULO,
      description: `${doc.nombre}. ${ANEXO_ASOCIADO_TEXTOS.QUITAR_DESCRIPCION}`,
      confirmLabel: ANEXO_ASOCIADO_TEXTOS.QUITAR,
      destructive: true,
    });
    if (!ok) return;
    setQuitandoDoc(doc.id);
    try {
      await solicitudesService.eliminarDocumento(doc.id);
      toast.success(ANEXO_ASOCIADO_TEXTOS.QUITADO);
      await refrescarDocumentos();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo quitar el documento");
    } finally {
      setQuitandoDoc(null);
    }
  };

  const aprobarLegalBypass = async () => {
    if (ddAccionesBloqueadas) return;
    const ok = await confirm({
      title: "Aprobar Legal (SGC) — bypass admin",
      description:
        "Marca el expediente como aprobado (Vigente) sin esperar la aprobacion real del SGC, para habilitar la orden de pago. ¿Continuar?",
      confirmLabel: "Aprobar",
      destructive: true,
    });
    if (!ok) return;
    setAprobandoBypass(true);
    try {
      await sgcService.aprobarBypass(row.id);
      toast.success("Legal (SGC) aprobado (bypass admin)");
      onSaved(row);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al aprobar el SGC");
    } finally {
      setAprobandoBypass(false);
    }
  };

  /** Facturacion anticipada: entra a Facturacion sin esperar al Asociado ni al SGC. */
  const pasarAFacturacion = async () => {
    const ok = await confirm({
      title: FACTURACION_ANTICIPADA_TEXTOS.CONFIRMAR_TITULO,
      description: FACTURACION_ANTICIPADA_TEXTOS.CONFIRMAR_DESCRIPCION,
      confirmLabel: FACTURACION_ANTICIPADA_TEXTOS.ACCION,
    });
    if (!ok) return;
    setPasandoFacturacion(true);
    try {
      const resultado = (await solicitudesService.facturacionAnticipada({ solicitudIds: [row.id] })).resultados[0];
      if (resultado?.ok) {
        toast.success("Solicitud pasada a Facturación");
        onSaved(row);
      } else {
        toast.error(resultado?.mensaje ?? FACTURACION_ANTICIPADA_TEXTOS.ERROR);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : FACTURACION_ANTICIPADA_TEXTOS.ERROR);
    } finally {
      setPasandoFacturacion(false);
    }
  };

  /* Documentos legacy del stand (columna JSON `documentos`, normalizados). */
  const documentosLegacy = ((row.documentos as string[]) ?? []).map((url) => ({
    url,
    nombre: stringUtils.nombreArchivo(url),
    categoria: row.documentosCategorias?.[url],
  }));

  /* Contrato para el SGC, por prioridad (igual que `sgc-integracion-service.seleccionarContrato`):
     1) firmado por el cliente (`contrato_firmado`), 2) v1 del administrador (`userId` null),
     3) documento legacy (reserva de 1 stand, que sube el contrato al reservar).
     Los reemplazados son historial (p. ej. la firma anterior a un cambio de cuotas): no viajan al SGC. */
  const docsNoReemplazados = row.docsAdjuntos.filter((d) => d.estado !== ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO);
  const contratoFirmadoCliente = docsNoReemplazados
    .filter((d) => d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO)
    .map((d) => ({ nombre: d.nombre, url: d.url }));
  const contratosSolicitud = docsNoReemplazados
    .filter((d) => d.userId === null)
    .map((d) => ({ nombre: d.nombre, url: d.url }));
  const contratoSgc = [...contratoFirmadoCliente, ...contratosSolicitud];
  if (contratoSgc.length === 0) {
    // Si el admin categorizo un documento legacy como "contrato", se prefiere ese.
    const legacyContrato = documentosLegacy.find((d) => d.categoria === CATEGORIAS_DOCUMENTO.CONTRATO) ?? documentosLegacy[0];
    if (legacyContrato) contratoSgc.push(legacyContrato);
  }
  const tieneContrato = contratoSgc.length > 0;
  const contratoUrl = contratoSgc[0]?.url;
  const puedeEnviarContrato =
    row.contratoHabilitado !== true &&
    row.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE &&
    (isAdmin ||
      canReviewArea(userPermissions, REVISION_AREAS.ASOCIADO) ||
      canReviewArea(userPermissions, REVISION_AREAS.LEGAL));
  /* El admin ya adjunto un contrato posterior al ultimo firmado del cliente (subsanacion). */
  const tieneContratoAdminNuevo = hayContratoAdminNuevoParaFirmar(row);
  const contratoAdminObservado = row.docsAdjuntos.some(
    (d) =>
      d.userId === null &&
      d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO &&
      d.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO,
  );
  /* Observacion del contrato desde el SGC (no marca el documento local como observado). */
  const sgcContratoObservado = sgcObservacionesAbiertas(row).find(esObservacionSgcContrato) ?? null;
  /* El contrato firmado por el cliente fue observado y aun no tiene reemplazo. */
  const contratoFirmadoObservadoPendiente = contratoFirmadoPendienteReemplazo(row);
  /*
   * Ya existe un contrato del admin posterior a la firma observada, o una version
   * activa posterior a un contrato observado/reemplazado. La correccion de este
   * ciclo ya se genero: se muestra el estado, no otro boton de regenerar.
   */
  const contratosAdmin = row.docsAdjuntos
    .filter(
      (d) =>
        d.userId === null &&
        (d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO || d.categoria === null || d.categoria === undefined),
    )
    .sort((a, b) => (dateUtils.toMs(b.createdAt) ?? 0) - (dateUtils.toMs(a.createdAt) ?? 0));
  const contratoAdminActivo = contratosAdmin.find(
    (d) => !d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
  );
  const contratoAdminReemplazado = contratosAdmin.find(
    (d) => d.estado === ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO,
  );
  const contratoAdminRegenerado = Boolean(
    contratoAdminActivo &&
      contratoAdminReemplazado &&
      dateUtils.isAfter(contratoAdminActivo.createdAt, contratoAdminReemplazado.createdAt),
  );
  /* Si el admin regenero despues de la observacion del SGC, ya no se ofrece regenerar. */
  const contratoRegeneradoSgc = Boolean(
    sgcContratoObservado?.createdAt &&
      contratoAdminActivo &&
      dateUtils.isAfter(contratoAdminActivo.createdAt, sgcContratoObservado.createdAt),
  );
  const contratoRegenerado =
    contratoAdminRegenerado ||
    (contratoFirmadoObservadoPendiente && tieneContratoAdminNuevo) ||
    contratoRegeneradoSgc;
  /* El cliente ya volvio a firmar la correccion: no corresponde regenerar otra vez. */
  const contratoCorregidoYaFirmado = hayFirmadoPosteriorAlContratoCorregido(row);

  /* Anexos: documentos del cliente (tabla, sin el contrato firmado) + legacy, deduplicados,
     excluyendo el que ya se usa como contrato. */
  const anexosMap = new Map<string, {
    nombre: string;
    url: string;
    uploadedBy?: string | null;
    createdAt?: string | null;
  }>();
  for (const d of documentosLegacy) anexosMap.set(d.url, d);
  for (const d of docsAdjuntosLocales.filter((x) => x.userId !== null && x.categoria !== TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO)) {
    anexosMap.set(d.url, {
      nombre: d.nombre,
      url: d.url,
      uploadedBy: d.uploadedBy,
      createdAt: d.createdAt,
    });
  }
  if (contratoUrl) anexosMap.delete(contratoUrl);
  const anexosSolicitud = [...anexosMap.values()];

  const goToStep = (step: number) => {
    if (ddAccionesBloqueadas) return;
    setEditing(false);
    setSubmitError(null);
    setDocsObservar([]);
    setCurrentStep(step);
  };

  const stepState = (area: string): ResultadoAprobacion => {
    const rev = getRevision(row, area);
    return (rev?.estado as ResultadoAprobacion) ?? RESULTADOS_APROBACION.PENDIENTE;
  };

  const handleReview = async (area: string, accion: string) => {
    if (ddAccionesBloqueadas) return;
    const state = reviewState[area];
    if (!state) return;

    if (accion === RESULTADOS_APROBACION.RECHAZADO && !state.comentario.trim()) {
      setValidationErrors((prev) => ({ ...prev, [area]: "La justificacion es obligatoria para rechazar" }));
      return;
    }
    if (accion === RESULTADOS_APROBACION.OBSERVADO) {
      if (!state.comentario.trim()) {
        setValidationErrors((prev) => ({ ...prev, [area]: "La justificacion es obligatoria para observar" }));
        return;
      }
      if (docsObservar.length === 0) {
        setValidationErrors((prev) => ({ ...prev, [area]: "Marca al menos un documento para observar" }));
        return;
      }
    }

    setValidationErrors((prev) => ({ ...prev, [area]: "" }));
    setSubmitting(area);
    setSubmitError(null);
    try {
      const saved = await solicitudesService.revisar({
        solicitudId: row.id,
        area,
        estado: accion,
        comentario: state.comentario || undefined,
        ...(accion === RESULTADOS_APROBACION.OBSERVADO ? { documentosObservados: docsObservar } : {}),
      });
      const updated = { ...row };
      const idx = updated.revisiones.findIndex((r) => r.area === area);
      const mappedRev: SolicitudRow["revisiones"][number] = {
        id: saved.id,
        solicitudId: saved.solicitudId,
        area: saved.area,
        estado: saved.estado,
        comentario: saved.comentario,
        createdBy: saved.createdBy,
        updatedBy: saved.updatedBy,
        createdAt: saved.createdAt,
        updatedAt: saved.updatedAt,
      };
      if (idx >= 0) {
        updated.revisiones = [...updated.revisiones];
        updated.revisiones[idx] = mappedRev;
      } else {
        updated.revisiones = [...updated.revisiones, mappedRev];
      }
      updated.revisionAsociado = updated.revisiones.find((r) => r.area === REVISION_AREAS.ASOCIADO) ?? null;
      updated.revisionLegal = updated.revisiones.find((r) => r.area === REVISION_AREAS.LEGAL) ?? null;
      onSaved(updated);
      setEditing(false);
      setDocsObservar([]);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Error al guardar la revision");
    }
    setSubmitting(null);
  };

  const handleObservar = () => {
    if (ddAccionesBloqueadas) return;
    const state = reviewState[currentArea];
    if (!state || !state.comentario.trim()) {
      setValidationErrors((prev) => ({ ...prev, [currentArea]: "La justificacion es obligatoria para observar" }));
      return;
    }
    if (docsObservar.length === 0) {
      setValidationErrors((prev) => ({ ...prev, [currentArea]: "Marca al menos un documento para observar" }));
      return;
    }
    setConfirmObservar(true);
  };

  const handleRechazar = () => {
    if (ddAccionesBloqueadas) return;
    const state = reviewState[currentArea];
    if (!state || !state.comentario.trim()) {
      setValidationErrors((prev) => ({ ...prev, [currentArea]: "La justificacion es obligatoria para rechazar" }));
      return;
    }
    setConfirmReject({ area: currentArea, accion: RESULTADOS_APROBACION.RECHAZADO });
  };

  const currentArea = stepAreas[currentStep] ?? areas[0] ?? REVISION_AREAS.ASOCIADO;
  const currentRev = getRevision(row, currentArea);
  const canReview = canReviewArea(userPermissions, currentArea);
  /* Regla unica con el servidor: administrativa en su ventana de firma; regular antes de la aprobacion
     del Asociado (que envia al SGC) y fuera del SGC. */
  const puedeSubirFirmaAsociado =
    row.sgcEnabled &&
    currentArea === REVISION_AREAS.ASOCIADO &&
    (isAdmin || canReview) &&
    puedeAsociadoCargarContratoFirmado(row);
  /* Cliente + Gerencia en una regular aprueba sin la revision del Asociado: exige DD APTA (sin bypass). */
  const motivoBloqueoFirmaAmbos =
    !esReservaEmpresa && (ddCargando || ddBloqueado) ? CARGA_FIRMA_ASOCIADO_TEXTOS.DD_NO_APTA_AMBOS : null;
  const todasAprobadas = areas.every((area) => {
    const rev = getRevision(row, area);
    return rev?.estado === RESULTADOS_APROBACION.APROBADO;
  });
  /* Documentos adicionales: regla unica con el servidor. Una regular ya aprobada por el Asociado los adjunta en el
     paso Legal (SGC), donde se ve si el SGC todavia los recibe. */
  const gestionaAnexos = puedeGestionarAnexosAsociado(userPermissions);
  const motivoNoAnexo = motivoNoCargaAnexoAsociado(row);
  /* Aprobada con el contrato firmado por cliente y Gerencia: no paso por el SGC y los adicionales quedan aqui. */
  const anexoEnSolicitud = anexoQuedaEnSolicitud(row);
  const puedeSubirAnexoAsociado =
    row.sgcEnabled &&
    currentArea === REVISION_AREAS.ASOCIADO &&
    (esReservaEmpresa
      ? isAdmin || canReview
      : gestionaAnexos && (!todasAprobadas || anexoEnSolicitud) && motivoNoAnexo === null);
  /* Persiste el paso seleccionado durante la sesion (recarga/reapertura del detalle). */
  useEffect(() => {
    try {
      const guardado = Number(window.sessionStorage.getItem(stepStorageKey));
      if (!Number.isInteger(guardado) || guardado < 0 || guardado >= totalSteps) return;
      if (mostrarSgc && guardado === sgcStepIndex && !todasAprobadas) return;
      const timer = window.setTimeout(() => setCurrentStep(guardado), 0);
      return () => window.clearTimeout(timer);
    } catch {
      /* sessionStorage no disponible: se conserva el paso 0. */
    }
    return undefined;
  }, [stepStorageKey, totalSteps, mostrarSgc, sgcStepIndex, todasAprobadas]);

  const requiereSgc = mostrarSgc;
  const sgcOk = sgcAprobado(row.sgcLifecycleStatus);
  /* Cerrar con contrato firmado: regla unica con el servidor + lo que informa el SGC. Exige DD APTA (sin bypass). */
  const cierreSgcPosible = puedeCerrarExpedienteSgc(userPermissions) && motivoNoCierreSgc(row) === null;
  /* Si se observo la solicitud con el expediente ya creado, el Asociado vuelve a pendiente y el paso SGC queda
     cerrado: el cierre se ofrece en el paso Asociado, sin abrir las demas acciones del SGC. */
  const cierreEnPasoAsociado = cierreSgcPosible && !todasAprobadas && !esPasoSgc && !ddAccionesBloqueadas;
  const refrescarRef = useRef(refrescarDocumentos);
  useEffect(() => {
    refrescarRef.current = refrescarDocumentos;
  });
  useEffect(() => {
    if (!cierreEnPasoAsociado) return;
    let vigente = true;
    sgcService
      .detalle(row.id)
      .then((detalle) => {
        if (!vigente) return;
        setCierreSgc(cierreSgcDisponible(detalle));
        /* Un cierre que quedo a medias se completa al consultar el expediente. */
        if (detalle.forcedFinalization?.completed) void refrescarRef.current();
      })
      .catch(() => {
        /* Sin respuesta del SGC no se ofrece el cierre; el resto de la revision sigue igual. */
      });
    return () => {
      vigente = false;
    };
  }, [cierreEnPasoAsociado, row.id]);
  const mostrarCierreSgc =
    cierreSgcPosible &&
    cierreSgc !== null &&
    (cierreSgc.disponible || cierreSgc.motivo !== null);
  const motivoBloqueoCierreSgc = !cierreSgc?.disponible
    ? (cierreSgc?.motivo ?? null)
    : ddCargando || ddBloqueado
      ? CIERRE_SGC_TEXTOS.DD_NO_APTA
      : null;
  /* Facturacion anticipada (alquiler regular): visible en el paso SGC mientras el SGC no apruebe. */
  const puedeFacturacionAnticipada =
    userPermissions.includes(PERMISSIONS.FACTURACION_VIEW) ||
    userPermissions.includes(PERMISSIONS.SOLICITUDES_NOTIFY) ||
    isAdmin;
  const mostrarFacturacionAnticipada =
    puedeFacturacionAnticipada && !esReservaEmpresa && requiereSgc && !sgcOk && !row.tieneFacturacion;
  const motivoFacturacionAnticipada = motivoNoFacturacionAnticipada(row, { ddApto: !ddBloqueado }); /* DD APTA obligatoria: sin bypass de admin. */
  const facturacionAnticipadaPendiente = pendienteAprobacionLegal(row);
  /* Solo exige DD APTA: tambien se ofrece en el paso del Asociado (el paso SGC no se alcanza sin su aprobacion). */
  const bloqueFacturacionAnticipada = (mostrarFacturacionAnticipada || facturacionAnticipadaPendiente) ? (
    <>
      {mostrarFacturacionAnticipada && (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full gap-1.5"
            disabled={pasandoFacturacion || ddCargando || motivoFacturacionAnticipada !== null}
            onClick={() => { void pasarAFacturacion(); }}
            title="Pasa la solicitud a Facturación sin esperar al Asociado ni al SGC; sus cuotas ya se pueden facturar en el SIE"
          >
            <span>{pasandoFacturacion ? "Pasando..." : FACTURACION_ANTICIPADA_TEXTOS.ACCION}</span>
          </Button>
          {motivoFacturacionAnticipada && (
            <p className="text-[11px] text-muted-foreground">
              {MOTIVOS_FACTURACION_ANTICIPADA_MENSAJES[motivoFacturacionAnticipada]}
            </p>
          )}
        </>
      )}
      {facturacionAnticipadaPendiente && (
        <p className="text-[11px] text-info">
          {FACTURACION_ANTICIPADA_TEXTOS.EN_FACTURACION}: {FACTURACION_ANTICIPADA_TEXTOS.NOTA_EN_FACTURACION}
        </p>
      )}
    </>
  ) : null;
  const sgcEnLegal = sgcEnRevisionLegal(row.sgcStage, row.sgcLifecycleStatus);
  // El SGC devolvio (observed) o rechazo (rejected): ahi si se puede reemplazar el contrato.
  const sgcSubsanable =
    row.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
    row.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED;
  // Con el contrato ya enviado al SGC no se ofrece reemplazarlo hasta que lo devuelva/rechace.
  const puedeReemplazarContrato = !row.sgcDocumentosEnviados || sgcSubsanable;
  const puedeOrdenPago = !ddAccionesBloqueadas && todasAprobadas && row.estadoPago !== ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO && puedeGenerarOrdenPago(requiereSgc, row.sgcLifecycleStatus);

  // Linear flow: can only go to step N if step N-1 is done
  const stepCanGo = (step: number): boolean => {
    if (ddAccionesBloqueadas) return step === currentStep;
    if (mostrarSgc && step === sgcStepIndex) return todasAprobadas;
    if (step === 0) return true;
    const prevArea = stepAreas[step - 1];
    if (!prevArea) return false;
    const prevRev = getRevision(row, prevArea);
    return prevRev !== null && prevRev.estado !== RESULTADOS_APROBACION.PENDIENTE;
  };
  /** Se puede observar mientras el paso Asociado esta editable. */
  const puedeObservar =
    !ddAccionesBloqueadas &&
    !contratoPendienteFirma &&
    !sgcEnLegal &&
    currentArea === REVISION_AREAS.ASOCIADO &&
    (!currentRev || currentRev.estado === RESULTADOS_APROBACION.PENDIENTE || editing) &&
    canReview;
  const toggleObservar = (docId: string) => {
    setDocsObservar((prev) => (prev.includes(docId) ? prev.filter((x) => x !== docId) : [...prev, docId]));
  };

  const canAdvance =
    !ddAccionesBloqueadas &&
    currentRev !== null &&
    currentRev.estado !== RESULTADOS_APROBACION.PENDIENTE &&
    currentRev.estado !== RESULTADOS_APROBACION.OBSERVADO;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* ===== HEADER ===== */}
      <div className="shrink-0 space-y-3 border-b border-border px-5 pt-4 pb-3">
        <div className="pr-6">
          <h2 className="text-sm font-semibold text-foreground">Revisar solicitud</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="font-mono font-medium text-foreground">{row.standCode}</span>
            {row.bloqueId && (
              <span className="flex items-center gap-2">
                <span className="text-muted-foreground/50">·</span>
                <span>{row.bloqueId}</span>
              </span>
            )}
            {resumenTiposStand(row) && (
              <span className="flex items-center gap-2">
                <span className="text-muted-foreground/50">·</span>
                <span>{resumenTiposStand(row)}</span>
              </span>
            )}
            {row.empresa && (
              <span className="flex items-center gap-2">
                <span className="text-muted-foreground/50">·</span>
                <span className="max-w-[200px] truncate">{row.empresa}</span>
              </span>
            )}
          </div>
        </div>

        <RevisionStepIndicator
          currentStep={currentStep}
          stepState={stepState}
          onGoStep={goToStep}
          stepCanGo={stepCanGo}
          areas={areas}
          mostrarSgc={mostrarSgc}
          sgcDone={sgcOk}
          sgcCurrent={esPasoSgc}
          sgcCanGo={todasAprobadas}
          onGoSgc={() => goToStep(sgcStepIndex)}
        />


      </div>

      {/* ===== BODY ===== */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {!esReservaEmpresa && !ddCargando && ddBloqueado && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <span className="block text-xs font-semibold">{SOLICITUDES_DD_MENSAJES.TITULO_NO_APTA}</span>
              <span className="mt-1 block text-xs leading-relaxed">{SOLICITUDES_DD_MENSAJES.NO_APTA}</span>
              {isAdmin && (
                <span className="mt-1 block text-[11px] font-semibold">
                  Bypass de administrador habilitado: puedes revisar y decidir igualmente.
                </span>
              )}
            </AlertDescription>
          </Alert>
        )}

        {/* Client documents */}
        {(() => {
          const docs: Array<{ id?: string; url: string; nombre: string; fecha?: string; origen: string; origenDocumento?: string | null; uploadedBy?: string | null; categoria?: string; requisito?: string | null; sgcTitle?: string | null; sgcPieceId?: string | null; estado?: string | null; motivoObservacion?: string | null; userId?: string | null }> = [];

          // Single-stand: documentos JSON field (client-submitted at solicitud creation)
          const jsonDocs = (row.documentos as string[]) ?? [];
          for (const url of jsonDocs) {
            docs.push({ url, nombre: stringUtils.nombreArchivo(url), origen: "solicitud", categoria: row.documentosCategorias?.[url] });
          }

          // Docs del flujo nuevo (cliente y administrador): todos son observables
          const adjuntos = docsAdjuntosLocales ?? [];
          for (const d of adjuntos) {
            docs.push({ id: d.id, url: d.url, nombre: d.nombre, fecha: d.createdAt, origen: "adjunto", origenDocumento: d.origen, uploadedBy: d.uploadedBy, categoria: d.categoria ?? undefined, requisito: d.requisito, sgcTitle: d.sgcTitle, sgcPieceId: d.sgcPieceId, estado: d.estado, motivoObservacion: d.motivoObservacion, userId: d.userId });
          }

          // Re-evaluacion documents
          for (const reev of row.reevaluaciones ?? []) {
            const reevDocs = (reev.documentos as string[]) ?? [];
            for (const url of reevDocs) {
              docs.push({ url, nombre: stringUtils.nombreArchivo(url), fecha: reev.createdAt, origen: "reevaluacion" });
            }
          }

          // Deduplicate by URL
          const seen = new Set<string>();
          const unique = docs.filter(d => { if (seen.has(d.url)) return false; seen.add(d.url); return true; });

          /*
           * Agrupa por documento logico (requisito/categoria): la version vigente
           * arriba y las anteriores (observadas/reemplazadas) en historial. La
           * iteracion observar -> subsanar -> reenviar puede repetirse N veces.
           */
          const grupoDe = (d: (typeof unique)[number]): string => {
            if (d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO) return "contrato-admin";
            if (d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO) return "contrato-firmado";
            return claveDocumentoLogico(d);
          };
          const porGrupo = new Map<string, typeof unique>();
          for (const d of unique) {
            const key = grupoDe(d);
            const bucket = porGrupo.get(key);
            if (bucket) bucket.push(d);
            else porGrupo.set(key, [d]);
          }
          const fechaMs = (d: (typeof unique)[number]) => dateUtils.toMs(d.fecha) ?? 0;
          const grupos = [...porGrupo.entries()]
            .map(([key, versiones]) => {
              const ordenadas = [...versiones].sort((a, b) => fechaMs(b) - fechaMs(a));
              const actual = ordenadas.find((d) => !d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) ?? ordenadas[0]!;
              const anteriores = ordenadas.filter((d) => d.url !== actual.url);
              const subidoPorAsociado = actual.origenDocumento === ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO;
              const etiqueta = key === "contrato-admin"
                ? "Contrato (administrador)"
                : key === "contrato-firmado"
                  ? subidoPorAsociado
                    ? "Contrato firmado (subido por Asociado)"
                    : "Contrato firmado (cliente)"
                  : etiquetaRequisito(actual.requisito) ?? actual.nombre;
              return { key, actual, anteriores, etiqueta, fecha: fechaMs(ordenadas[0]!) };
            })
            .sort((a, b) => {
              const orden = (k: string) => k === "contrato-admin" ? 0 : k === "contrato-firmado" ? 1 : 2;
              return orden(a.key) - orden(b.key) || b.fecha - a.fecha;
            });

          /* Stand regular: la seccion (y "Enviar contrato") se ve aunque el cliente haya eliminado todo. */
          if (unique.length === 0 && esReservaEmpresa) return null;
          const faltanDocsCliente = esReservaEmpresa
            ? []
            : anexosRequeridosFaltantes(row.docsAdjuntos).map((key) => etiquetaRequisito(key) ?? key);

          /** El DOCX se sube con la misma base que el PDF del contrato. */
          const urlWordDesdePdf = (url: string): string | null => {
            const coincidencia = url.match(/^(.*)\.pdf(\?.*)?$/i);
            return coincidencia ? `${coincidencia[1]}.docx${coincidencia[2] ?? ""}` : null;
          };
          const nombreWord = (nombre: string) => nombre.replace(/\.pdf$/i, ".docx");

          const accionesDoc = (doc: (typeof unique)[number], grupoKey?: string) => {
            const esContratoAdmin = grupoKey === "contrato-admin";
            const docId = doc.id;
            const wordUrl = esContratoAdmin ? urlWordDesdePdf(doc.url) : null;
            return (
              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 p-0 text-muted-foreground hover:text-primary"
                  title="Vista previa"
                  onClick={() => setPreviewDoc({ url: doc.url, nombre: doc.nombre })}
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
                {esContratoAdmin ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 p-0 text-muted-foreground hover:text-primary"
                        title="Descargar contrato (PDF o Word)"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      {/\.pdf(\?.*)?$/i.test(doc.url) && (
                        <DropdownMenuItem asChild>
                          <a href={doc.url} download={doc.nombre} className="cursor-pointer gap-2 text-xs">
                            <FileText className="h-3.5 w-3.5" />
                            <span>PDF</span>
                          </a>
                        </DropdownMenuItem>
                      )}
                      {wordUrl && (
                        <DropdownMenuItem asChild>
                          <a href={wordUrl} download={nombreWord(doc.nombre)} className="cursor-pointer gap-2 text-xs">
                            <FileText className="h-3.5 w-3.5" />
                            <span>Word (.docx)</span>
                          </a>
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Button type="button" variant="ghost" size="icon" className="h-6 w-6 p-0 text-muted-foreground hover:text-primary" title="Descargar" asChild>
                    <a href={doc.url} download={doc.nombre}>
                      <Download className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                )}
                <Button type="button" variant="ghost" size="icon" className="h-6 w-6 p-0 text-muted-foreground hover:text-primary" title="Abrir en otra pestana" asChild>
                  <a href={doc.url} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
                {docId && gestionaAnexos && puedeQuitarAnexoAsociado(row, { categoria: doc.categoria, origen: doc.origenDocumento, estado: doc.estado }) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                    title={ANEXO_ASOCIADO_TEXTOS.QUITAR_TITULO}
                    aria-label={`${ANEXO_ASOCIADO_TEXTOS.QUITAR} ${doc.nombre}`}
                    disabled={quitandoDoc !== null}
                    onClick={() => { void quitarAnexoAsociado({ id: docId, nombre: doc.nombre }); }}
                  >
                    {quitandoDoc === docId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </Button>
                )}
              </div>
            );
          };

          return (
            <div className="border-t border-border pt-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Documentos adjuntos</h4>
                <div className="flex flex-wrap items-center gap-2">
                  {puedeEnviarContrato && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5 border-primary/40 text-xs font-medium text-primary hover:bg-primary/10"
                      disabled={habilitandoContrato || ddAccionesBloqueadas}
                      title="Habilita al cliente la firma del contrato"
                      onClick={() => { void habilitarContrato(); }}
                    >
                      {habilitandoContrato ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                      <span>Enviar contrato</span>
                    </Button>
                  )}
                  <span className="text-[11px] text-muted-foreground">{grupos.length} documento(s) {"\u00b7"} {unique.length} archivo(s)</span>
                </div>
              </div>
              {unique.length === 0 && (
                <p className="mb-2 text-[11px] text-muted-foreground">{ANEXOS_CLIENTE_TEXTOS.REVISAR_VACIO}</p>
              )}
              {faltanDocsCliente.length > 0 && (
                <p className="mb-2 rounded-md border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-[11px] text-warning">
                  <span className="font-semibold">{ANEXOS_CLIENTE_TEXTOS.REVISAR_FALTAN}</span> {faltanDocsCliente.join(", ")}
                </p>
              )}
              {(isAdmin || canReviewArea(userPermissions, REVISION_AREAS.ASOCIADO)) &&
                (contratoAdminObservado || contratoFirmadoObservadoPendiente || Boolean(sgcContratoObservado)) && (
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
                  <p className="text-[11px] text-foreground">
                    {contratoRegenerado
                      ? "El contrato ya fue regenerado y enviado. Esperando que el cliente lo firme."
                      : sgcContratoObservado
                        ? "El área legal observó el contrato. Genera la versión corregida y habilita la firma del cliente."
                        : contratoAdminObservado
                          ? "El contrato fue observado. Genera la version corregida y habilita la firma del cliente."
                          : "El contrato firmado por el cliente fue observado. Genera la version corregida y habilita la firma para que vuelva a firmarlo."}
                  </p>
                  {contratoRegenerado ? (
                    <Badge className={`pointer-events-none shrink-0 text-[9px] ${BADGE_STYLES.WARNING}`}>
                      <span>Enviado, esperando firma</span>
                    </Badge>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 border-primary/40 text-xs font-medium text-primary hover:bg-primary/10"
                      disabled={regenerandoContrato}
                      onClick={() => { void regenerarContratoGenerado(); }}
                    >
                      {regenerandoContrato ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                      <span>Regenerar y enviar contrato</span>
                    </Button>
                  )}
                </div>
              )}
              <div className="space-y-2">
                {grupos.map((grupo) => {
                  const actual = grupo.actual;
                  const abierto = Boolean(versionesAbiertas[grupo.key]);
                  const actualActivo = !actual.estado || actual.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO;
                  return (
                    <div
                      key={grupo.key}
                      className={`overflow-hidden rounded-xl border ${
                        grupo.key === "contrato-admin"
                          ? "border-info/40 bg-info/5"
                          : grupo.key === "contrato-firmado"
                            ? "border-success/40 bg-success/5"
                            : "border-border/70 bg-secondary/40"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2.5 px-3 py-2.5 text-xs sm:flex-nowrap">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-foreground">{grupo.etiqueta}</p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {grupo.key === "contrato-admin" && "Emitido por el IIMP · "}
                            {grupo.key === "contrato-firmado" && (actual.origenDocumento === ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO
                              ? `Subido por el Asociado${actual.uploadedBy ? ` (${actual.uploadedBy})` : ""} · `
                              : "Firmado por el cliente · ")}
                            {esAnexoDelAsociado({ categoria: actual.categoria, origen: actual.origenDocumento })
                              ? `Subido por el Asociado${actual.uploadedBy ? ` (${actual.uploadedBy})` : ""}`
                              : grupo.etiqueta === actual.nombre && actual.uploadedBy
                                ? `Subido por ${actual.uploadedBy}`
                                : actual.nombre}
                          </p>
                          {actual.motivoObservacion && actual.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO && (
                            <p className="truncate text-[10px] text-warning">Observado: {actual.motivoObservacion}</p>
                          )}
                        </div>
                        {actualActivo && (
                          <Badge className={`pointer-events-none shrink-0 text-[9px] ${BADGE_STYLES.NEUTRAL}`}>
                            <span>Actual</span>
                          </Badge>
                        )}
                        {actual.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO && (
                          <Badge className={`pointer-events-none shrink-0 text-[9px] ${BADGE_STYLES.WARNING}`}>
                            <span>{documentoEstadoLabels[ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO]}</span>
                          </Badge>
                        )}
                        {actual.estado === ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO && (
                          <Badge className={`pointer-events-none shrink-0 text-[9px] ${BADGE_STYLES.NEUTRAL}`}>
                            <span>{documentoEstadoLabels[ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO]}</span>
                          </Badge>
                        )}
                        {puedeObservar && actual.id && actualActivo && Boolean(actual.userId) && (
                          <label className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors ${docsObservar.includes(actual.id) ? "border-primary bg-primary/10 text-primary" : "border-primary/40 text-primary hover:bg-primary/5"}`}>
                            <input
                              type="checkbox"
                              checked={docsObservar.includes(actual.id)}
                              onChange={() => toggleObservar(actual.id as string)}
                              className="h-3 w-3 accent-primary"
                            />
                            <span>Observar</span>
                          </label>
                        )}
                        <span className="shrink-0 text-[10px] text-muted-foreground">{actual.fecha ? dateUtils.formatDateTime(actual.fecha) : "-"}</span>
                        {accionesDoc(actual, grupo.key)}
                      </div>
                      {grupo.anteriores.length > 0 && (
                        <>
                          <button
                            type="button"
                            className="flex w-full items-center justify-between border-t border-border/60 bg-muted/30 px-3 py-1.5 text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                            onClick={() => setVersionesAbiertas((prev) => ({ ...prev, [grupo.key]: !prev[grupo.key] }))}
                          >
                            <span>{abierto ? "Ocultar" : "Ver"} versiones anteriores ({grupo.anteriores.length})</span>
                            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${abierto ? "rotate-180" : ""}`} />
                          </button>
                          {abierto && (
                            <div className="divide-y divide-border/60">
                              {grupo.anteriores.map((doc) => (
                                <div key={doc.url} className="flex flex-wrap items-center gap-2.5 px-3 py-2 text-[11px] sm:flex-nowrap">
                                  <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-muted-foreground">{doc.nombre}</p>
                                    {doc.motivoObservacion && (
                                      <p className="truncate text-[10px] text-warning">{doc.motivoObservacion}</p>
                                    )}
                                  </div>
                                  {doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO && (
                                    <Badge className={`pointer-events-none shrink-0 text-[9px] ${BADGE_STYLES.WARNING}`}>
                                      <span>{documentoEstadoLabels[ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO]}</span>
                                    </Badge>
                                  )}
                                  {doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO && (
                                    <Badge className={`pointer-events-none shrink-0 text-[9px] ${BADGE_STYLES.NEUTRAL}`}>
                                      <span>{documentoEstadoLabels[ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO]}</span>
                                    </Badge>
                                  )}
                                  <span className="shrink-0 text-[10px] text-muted-foreground">{doc.fecha ? dateUtils.formatDateTime(doc.fecha) : "-"}</span>
                                  {accionesDoc(doc, grupo.key)}
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
        {submitError && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {submitError}
          </div>
        )}

        {/* Empresa montajista (solo admin, con la reserva pagada/oficializada) */}
        {isAdmin && row.estadoSolicitud === ESTADOS_SOLICITUD.PAGADO && (
          <MontajistaAsignada
            standApiId={row.standApiId}
            standCode={row.standCode}
            asignadaId={row.empresaMontajistaId}
            asignadaNombre={row.empresaMontajistaNombre}
            tipoEvento={session?.tipoEvento ?? 0}
            codigoEvento={session?.codigoEvento ?? 0}
            onChanged={() => onSaved(row)}
          />
        )}

        {/* Auspicios: expediente trabajado en el SGC y vinculado por su API */}
        {esSolicitudConAuspicios(row.tipo) && row.sgcVinculo && (
          <SgcVinculoPanel key={row.sgcVinculo.contractId} solicitudId={row.id} vinculo={row.sgcVinculo} />
        )}

        {/* Integracion SGC — revision Legal delegada (ultimo paso) */}
        {esPasoSgc && !ddAccionesBloqueadas && (
          <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
            <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Revision Legal (SGC)</h4>
            <SgcExpedientePanel
              key={`${row.sgcEstadoEnvio ?? "none"}-${row.sgcLifecycleStatus ?? "none"}-${row.sgcSubsanacionMotivo ?? "none"}-${row.sgcSubsanacionModo ?? "none"}`}
              solicitudId={row.id}
              tieneContratoAdmin={tieneContrato}
              tieneContratoAdminNuevo={tieneContratoAdminNuevo}
              tieneAnexos={anexosSolicitud.length > 0}
              requisitosFaltantes={anexosBloqueantesFaltantes(row.docsAdjuntos)}
              tieneContratoFirmado={
                modoSubsanacionEfectivo(row) === SGC_SUBSANACION_MODOS.NUEVO_CONTRATO
                  ? hayFirmadoPosteriorAlContratoCorregido(row)
                  : contratoFirmadoCliente.length > 0
              }
              motivo={row.sgcSubsanacionMotivo ?? row.sgcDevolucionMotivo ?? null}
              modo={modoSubsanacionEfectivo(row)}
              onSolicitudChanged={() => onSaved(row)}
              onSynced={(s) => {
                setCierreSgc(s.cierre);
                /* Si lo sincronizado difiere de la fila, refrescamos para actualizar
                   el step Legal (SGC) y habilitar la orden de pago (flujo regular). */
                if (s.lifecycleStatus !== row.sgcLifecycleStatus || s.stage !== row.sgcStage) {
                  onSaved(row);
                }
              }}
            />
            {!sgcOk && (
              <>
                {puedeReemplazarContrato && (
                  <SgcDocumentoUpload
                    solicitudId={row.id}
                    tipo={TIPOS_DOCUMENTO_SOLICITUD.CONTRATO}
                    titulo={sgcSubsanable ? "Contrato corregido (v1)" : "Contrato (v1)"}
                    archivos={contratoSgc}
                    ctaVacio={sgcSubsanable ? "Subir PDF personalizado" : "Adjuntar contrato (v1)"}
                    ctaConArchivos={sgcSubsanable ? "Reemplazar con PDF personalizado" : "Reemplazar contrato (v1)"}
                    vacioTexto="Aún no hay contrato: ni el firmado por el cliente ni el contrato (v1) del administrador."
                    varios={false}
                    onAttached={() => onSaved(row)}
                  />
                )}
                {sgcSubsanable && !contratoRegenerado && !contratoCorregidoYaFirmado && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full gap-1.5"
                    disabled={regenerandoContrato}
                    onClick={() => { void regenerarContratoGenerado(); }}
                    title="Regenera el contrato desde la plantilla con los datos de la solicitud (el cliente podrá firmarlo digitalmente)"
                  >
                    {regenerandoContrato ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1 h-3.5 w-3.5" />}
                    Resubir contrato generado (plantilla)
                  </Button>
                )}
              </>
            )}
            {/* Documentos adicionales: mientras el SGC los recibe y tambien si Legal aprobo con el contrato firmado
                por cliente y Gerencia (sin SGC: quedan en la solicitud). */}
            {(!sgcOk || anexoEnSolicitud) && (
              motivoNoAnexo !== null ? (
                <p className="rounded-md border border-info/30 bg-info/10 px-3 py-2 text-[11px] text-muted-foreground">
                  <span>{MOTIVOS_CARGA_ANEXO_ASOCIADO_MENSAJES[motivoNoAnexo]}</span>
                </p>
              ) : gestionaAnexos && (
                <SgcDocumentoUpload
                  solicitudId={row.id}
                  tipo={TIPOS_DOCUMENTO_SOLICITUD.ANEXO}
                  titulo={ANEXO_ASOCIADO_TEXTOS.TITULO}
                  hint={[
                    sgcSubsanable
                      ? ANEXO_ASOCIADO_TEXTOS.AYUDA_DEVUELTO
                      : anexoEnSolicitud
                        ? ANEXO_ASOCIADO_TEXTOS.AYUDA_APROBADA_SIN_SGC
                        : ANEXO_ASOCIADO_TEXTOS.AYUDA_POR_ENVIAR,
                  ]}
                  archivos={anexosSolicitud}
                  ctaVacio={ANEXO_ASOCIADO_TEXTOS.ACCION_VACIO}
                  ctaConArchivos={ANEXO_ASOCIADO_TEXTOS.ACCION}
                  vacioTexto={ANEXO_ASOCIADO_TEXTOS.VACIO}
                  subirAnexoAsociado
                  onAttached={() => { void refrescarDocumentos(); }}
                />
              )
            )}
            {todasAprobadas && requiereSgc && !sgcOk && !facturacionAnticipadaPendiente && (
              <p className="mt-2 text-[11px] text-warning">
                Pendiente de aprobacion del SGC. La orden de pago se habilita cuando el contrato pase a Vigencia.
              </p>
            )}
            {mostrarCierreSgc && (
              <CerrarSgc solicitud={row} motivoBloqueo={motivoBloqueoCierreSgc} onCerrado={() => { void refrescarDocumentos(); }} />
            )}
            {isAdmin && !sgcOk && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full gap-1.5 border-amber-300 text-amber-700 hover:bg-amber-50"
                disabled={aprobandoBypass}
                onClick={() => { void aprobarLegalBypass(); }}
                title="Solo administrador: aprueba Legal (SGC) para habilitar la orden de pago"
              >
                <span>{aprobandoBypass ? "Aprobando..." : "Bypass admin: aprobar Legal (SGC)"}</span>
              </Button>
            )}
            {bloqueFacturacionAnticipada}
          </div>
        )}

        {!esPasoSgc && (
          <section className="space-y-3">
        {/* Step title + status badge */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
            Revision de {REVISION_AREA_LABELS[currentArea as keyof typeof REVISION_AREA_LABELS]}
          </h4>
          <Badge className={`text-[10px] pointer-events-none ${
            currentRev?.estado === RESULTADOS_APROBACION.APROBADO
              ? BADGE_STYLES.SUCCESS
              : currentRev?.estado === RESULTADOS_APROBACION.RECHAZADO
                ? BADGE_STYLES.DESTRUCTIVE
                : currentRev?.estado === RESULTADOS_APROBACION.OBSERVADO
                  ? BADGE_STYLES.WARNING
                  : BADGE_STYLES.WARNING
          }`}>
            {currentRev?.estado === RESULTADOS_APROBACION.APROBADO ? (
              <><CheckCircle2 className="mr-0.5 h-2.5 w-2.5" /> Aprobado</>
            ) : currentRev?.estado === RESULTADOS_APROBACION.RECHAZADO ? (
              <><XCircle className="mr-0.5 h-2.5 w-2.5" /> Rechazado</>
            ) : currentRev?.estado === RESULTADOS_APROBACION.OBSERVADO ? (
              <><AlertCircle className="mr-0.5 h-2.5 w-2.5" /> Observado</>
            ) : (
              <><Clock className="mr-0.5 h-2.5 w-2.5" /> Pendiente</>
            )}
          </Badge>
        </div>

        {contratoPendienteFirma && (
          <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] text-warning">
            El cliente aun no firmo el contrato. La revision del Asociado se habilita cuando suba el contrato firmado.
          </p>
        )}

        {cierreEnPasoAsociado && mostrarCierreSgc && (
          <CerrarSgc solicitud={row} motivoBloqueo={motivoBloqueoCierreSgc} onCerrado={() => { void refrescarDocumentos(); }} />
        )}

        {puedeSubirFirmaAsociado && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-3">
            <p className="text-xs font-semibold text-foreground">Firma del cliente</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {esReservaEmpresa ? (
                <>
                  Si el cliente entregó el contrato firmado en PDF, puedes registrarlo aquí en su nombre.
                  Quedará auditado con tu usuario. Si indicas que lo firmaron el cliente y Gerencia, queda aprobado por el Asociado y el SGC sin enviarse al SGC; con una sola firma sigue el flujo regular (Asociado y luego SGC).
                </>
              ) : (
                CARGA_FIRMA_ASOCIADO_TEXTOS.DESCRIPCION_REGULAR
              )}
            </p>
            {contratoFirmadoVigente && (
              <p className="mt-1 text-[11px] font-medium text-warning">
                Ya existe un contrato firmado vigente. Si subes uno nuevo, el anterior pasará al historial y el nuevo será el equivalente válido.
              </p>
            )}
            <SgcDocumentoUpload
              solicitudId={row.id}
              tipo={TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO}
              titulo="Contrato firmado equivalente"
              hint={["Solo PDF.", "El archivo reemplaza la firma digital del cliente."]}
              archivos={contratosFirmadosVigentes}
              ctaVacio="Subir contrato firmado por el cliente"
              ctaConArchivos="Reemplazar contrato firmado"
              vacioTexto="Aun no hay un contrato firmado registrado."
              varios={false}
              subirFirmaAsociado
              declararFirmantes
              motivoBloqueoAmbos={motivoBloqueoFirmaAmbos}
              confirmarSubida={confirmarSubidaFirmaAsociado}
              onAttached={() => { void refrescarDocumentos(); }}
            />
          </div>
        )}

        {puedeSubirAnexoAsociado && (
          <SgcDocumentoUpload
            solicitudId={row.id}
            tipo={TIPOS_DOCUMENTO_SOLICITUD.ANEXO}
            titulo={ANEXO_ASOCIADO_TEXTOS.TITULO}
            hint={[
              esReservaEmpresa
                ? ANEXO_ASOCIADO_TEXTOS.AYUDA_ADMINISTRATIVA
                : anexoEnSolicitud
                  ? ANEXO_ASOCIADO_TEXTOS.AYUDA_APROBADA_SIN_SGC
                  : ANEXO_ASOCIADO_TEXTOS.AYUDA_ASOCIADO,
            ]}
            archivos={anexosSolicitud}
            ctaVacio={ANEXO_ASOCIADO_TEXTOS.ACCION_VACIO}
            ctaConArchivos={ANEXO_ASOCIADO_TEXTOS.ACCION}
            vacioTexto={ANEXO_ASOCIADO_TEXTOS.VACIO}
            subirAnexoAsociado
            onAttached={() => { void refrescarDocumentos(); }}
          />
        )}

        {sgcEnLegal && (
          <p className="rounded-md border border-info/30 bg-info/10 px-3 py-2 text-[11px] text-muted-foreground">
            El expediente está en revisión Legal (SGC). Los cambios de estado están inhabilitados
            hasta que el SGC lo devuelva.
          </p>
        )}

        {/* Audit info */}
        {currentRev?.createdBy && (
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <UserCircle2 className="h-3 w-3" />
              Revisado por: {currentRev.createdBy}
            </span>
            {currentRev.updatedBy && currentRev.updatedBy !== currentRev.createdBy && (
              <span className="flex items-center gap-1">
                <UserCircle2 className="h-3 w-3" />
                Modificado por: {currentRev.updatedBy}
              </span>
            )}
            <span>{dateUtils.formatDateTime(currentRev.createdAt)}</span>
          </div>
        )}

        {/* Already reviewed — read-only view */}
        {currentRev && currentRev.estado !== RESULTADOS_APROBACION.PENDIENTE && !editing && (
          <div className="space-y-3">
            {currentRev.comentario && (
              <div className="rounded-md bg-secondary border border-border p-3">
                <p className="text-[10px] font-semibold text-muted-foreground mb-1">Justificacion:</p>
                <p className="text-xs text-muted-foreground whitespace-pre-wrap">{currentRev.comentario}</p>
              </div>
            )}
            {canReview && (!ddBloqueado || isAdmin || esReservaEmpresa) && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs font-medium"
                disabled={sgcEnLegal}
                title={sgcEnLegal ? "El expediente está en revisión Legal (SGC)" : undefined}
                onClick={() => setEditing(true)}
              >
                <Pencil className="h-3 w-3" />
                <span>Cambiar estado</span>
              </Button>
            )}
            {!canReview && (
              <p className="text-xs text-muted-foreground">
                No tienes permisos para revisar esta area.
              </p>
            )}
          </div>
        )}

        {/* Pending or editing — show form */}
        {(!currentRev || currentRev.estado === RESULTADOS_APROBACION.PENDIENTE || editing) && canReview && (!ddBloqueado || isAdmin || esReservaEmpresa) && !sgcEnLegal && (
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Comentario / Justificacion</Label>
              <Textarea
                value={reviewState[currentArea]?.comentario ?? ""}
                onChange={(e) => {
                  setReviewState((prev) => {
                    const current = prev[currentArea];
                    if (!current) return prev;
                    return {
                      ...prev,
                      [currentArea]: { ...current, comentario: e.target.value },
                    };
                  });
                  setValidationErrors((prev) => ({ ...prev, [currentArea]: "" }));
                }}
                placeholder="Escribe tu descargo o justificacion..."
                className="mt-1 text-xs min-h-[100px]"
              />
              {validationErrors[currentArea] && (
                <p className="mt-1 text-[11px] text-destructive font-medium">{validationErrors[currentArea]}</p>
              )}
            </div>
            {docsObservar.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                Tienes {docsObservar.length} documento(s) marcados para observar. Desmarca para aprobar o rechazar.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={rechazoBloqueadoPorFirma || ddAccionesBloqueadas || !!submitting || docsObservar.length > 0}
                title={rechazoBloqueadoPorFirma ? "El cliente aun no firmo el contrato" : docsObservar.length > 0 ? "Desmarca los documentos para rechazar" : undefined}
                className="gap-1.5 border-destructive/40 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 hover:text-destructive disabled:border-border disabled:text-muted-foreground"
                onClick={handleRechazar}
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>{submitting === currentArea ? "..." : "Rechazar"}</span>
              </Button>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {editing && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs font-medium"
                    onClick={() => setEditing(false)}
                  >
                    <span>Cancelar</span>
                  </Button>
                )}
                {currentArea === REVISION_AREAS.ASOCIADO && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={contratoPendienteFirma || ddAccionesBloqueadas || !!submitting}
                    className="gap-1.5 border-primary/40 text-xs font-medium text-primary hover:bg-primary/10"
                    onClick={handleObservar}
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>{submitting === currentArea ? "..." : `Observar${docsObservar.length > 0 ? ` (${docsObservar.length})` : ""}`}</span>
                  </Button>
                )}
                <Button
                  size="sm"
                  disabled={contratoPendienteFirma || ddAccionesBloqueadas || !!submitting || docsObservar.length > 0}
                  title={contratoPendienteFirma ? "El cliente aun no firmo el contrato" : docsObservar.length > 0 ? "Desmarca los documentos para aprobar" : undefined}
                  className="gap-1.5 text-xs font-semibold"
                  onClick={() => handleReview(currentArea, RESULTADOS_APROBACION.APROBADO)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{submitting === currentArea ? "..." : "Aprobar"}</span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Pending or editing but no permission */}
        {(!currentRev || currentRev.estado === RESULTADOS_APROBACION.PENDIENTE || editing) && !canReview && (
          <div className="py-2">
            <p className="text-xs text-muted-foreground">
              No tienes permisos para revisar esta area.
            </p>
            {!isAdmin && (
              <div className="mt-2 text-xs text-muted-foreground">
                <p className="font-medium">Puedes revisar:</p>
                <div className="mt-1 flex gap-2">
                  {areas.filter((a) => canReviewArea(userPermissions, a)).map((a) => (
                    <Button
                      key={a}
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-auto px-2.5 py-0.5 text-[11px] hover:bg-success/10 hover:text-success"
                      onClick={() => {
                        const idx = areas.indexOf(a);
                        goToStep(idx);
                      }}
                    >
                      <span>{REVISION_AREA_LABELS[a]}</span>
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {bloqueFacturacionAnticipada && (
          <div className="space-y-2 border-t border-border pt-3">{bloqueFacturacionAnticipada}</div>
        )}
          </section>
        )}
      </div>

      {/* ===== FOOTER ===== */}
      <div className="shrink-0 border-t border-border px-5 py-3">
        <div className="flex w-full items-center justify-between gap-2">
          <div>
            {!isFirst && (
              <Button
                variant="outline"
                size="sm"
                disabled={ddAccionesBloqueadas || !!submitting}
                className="gap-1.5 text-xs font-medium"
                onClick={() => goToStep(Math.max(0, currentStep - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Anterior</span>
              </Button>
            )}
          </div>
          <div>
            {!isLast && (
              <Button
                size="sm"
                disabled={ddAccionesBloqueadas || !canAdvance}
                className="gap-1.5 text-xs font-semibold"
                onClick={() => goToStep(Math.min(totalSteps - 1, currentStep + 1))}
              >
                <span>Siguiente</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            )}
            {isLast && puedeOrdenPago && onOrdenPago ? (
              <Button
                size="sm"
                className="text-xs font-semibold"
                onClick={onOrdenPago}
              >
                <span>Generar orden de pago</span>
              </Button>
            ) : isLast && (
              <Button
                variant="outline"
                size="sm"
                className="text-xs font-medium"
                onClick={onClose}
              >
                <span>Cerrar</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation dialog for observation */}
      <Dialog open={confirmObservar} onOpenChange={() => setConfirmObservar(false)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold"><span>Confirmar observacion</span></DialogTitle>
          </DialogHeader>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Se observaran <strong className="text-foreground">{docsObservar.length}</strong> documento(s) del area{" "}
            <strong className="text-foreground">Asociado</strong>. La solicitud pasara a <strong className="text-foreground">Observado</strong> y
            el cliente sera notificado para subir las nuevas versiones. Los documentos observados no se eliminan.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setConfirmObservar(false)}
            >
              <span>Cancelar</span>
            </Button>
            <Button
              size="sm"
              className="text-xs font-medium"
              onClick={() => {
                setConfirmObservar(false);
                handleReview(currentArea, RESULTADOS_APROBACION.OBSERVADO);
              }}
            >
              <span>Si, observar</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation dialog for rejection */}
      <Dialog open={!!confirmReject} onOpenChange={() => setConfirmReject(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold"><span>Confirmar rechazo</span></DialogTitle>
          </DialogHeader>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Estas seguro de <strong className="text-foreground">rechazar</strong> la revision de{" "}
            <strong className="text-foreground">{REVISION_AREA_LABELS[confirmReject?.area as keyof typeof REVISION_AREA_LABELS] ?? ""}</strong>?
            Esta accion quedara registrada con tu justificacion.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setConfirmReject(null)}
            >
              <span>Cancelar</span>
            </Button>
            <Button
              size="sm"
              variant="destructive"
              className="text-xs font-medium"
              onClick={() => {
                if (confirmReject) {
                  /* Un rechazo no lleva documentos marcados: se limpian. */
                  setDocsObservar([]);
                  handleReview(confirmReject.area, confirmReject.accion);
                  setConfirmReject(null);
                }
              }}
            >
              <span>Si, rechazar</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Vista previa del documento (modal en la misma vista) */}
      <Dialog open={!!previewDoc} onOpenChange={(open) => { if (!open) setPreviewDoc(null); }}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="truncate pr-6 text-sm font-semibold"><span>{previewDoc?.nombre ?? ""}</span></DialogTitle>
          </DialogHeader>
          {previewDoc && (
            <div className="space-y-3">
              {tipoPreview(previewDoc.url) === "pdf" && (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.nombre}
                  className="h-[65vh] w-full rounded-lg border border-border bg-white"
                />
              )}
              {tipoPreview(previewDoc.url) === "imagen" && (
                 
                <img
                  src={previewDoc.url}
                  alt={previewDoc.nombre}
                  className="mx-auto max-h-[65vh] rounded-lg border border-border object-contain"
                />
              )}
              {tipoPreview(previewDoc.url) === "otro" && (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  <span>Vista previa no disponible para este formato (DOCX). Descárgalo o ábrelo en otra pestaña.</span>
                </p>
              )}
              <DialogFooter className="gap-2">
                <Button variant="outline" size="sm" className="text-xs" asChild>
                  <a href={previewDoc.url} download={previewDoc.nombre}>
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    <span>Descargar</span>
                  </a>
                </Button>
                <Button size="sm" className="text-xs" asChild>
                  <a href={previewDoc.url} target="_blank" rel="noreferrer">
                    <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                    <span>Abrir en otra pestaña</span>
                  </a>
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {confirmDialog}
    </div>
  );
}
