"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { Badge, Button, Label, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@nrivera-iimp/ui-kit-iimp";
import { CheckCircle2, Clock, Download, ExternalLink, Eye, FileText, Upload, X, Trash2, PenLine, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { solicitudesService } from "@/lib/client/api/services/solicitudes-service";
import { contratosService } from "@/lib/client/api/services/contratos-service";
import { perfilService } from "@/lib/client/api/services/perfil-service";
import { portalEmpresaService } from "@/lib/client/api/services/portal-empresa-service";
import { uploadService } from "@/lib/client/api/services/upload-service";
import { esAnexoDelAsociado } from "@/lib/shared/utils/anexos-asociado";
import { ANEXO_ASOCIADO_TEXTOS, ANEXOS_BLOQUEANTES, ANEXOS_CLIENTE_TEXTOS, ANEXOS_OTROS_EXTENSIONES, ANEXOS_REQUERIDOS, ANEXOS_UPLOAD_EXTENSIONES_TODAS, ANEXOS_UPLOAD_MAX_BYTES, ESTADOS_DOCUMENTO_SOLICITUD, FIRMA_PERFIL_EXTENSIONES, FIRMA_PERFIL_MAX_BYTES, ORIGENES_DOCUMENTO, TIPOS_DOCUMENTO_SOLICITUD, SGC_OBSERVACION_ESTADOS, extensionesPermitidasAnexo } from "@/lib/shared/constants";
import { archivoUtils } from "@/lib/shared/utils/archivo";
import { mensajeVisibleObservacionSgc, repararTextoSgc, tituloVisibleObservacionSgc } from "@/lib/shared/utils/sgc";
import { ComentarioAreaLegalSgc } from "@/components/sgc/comentario-area-legal-sgc";
import { ObservacionesSgcLista } from "@/components/sgc/observaciones-sgc-lista";
import { dateUtils } from "@/lib/shared/utils/date";
import { clienteGestionaAnexos, devolucionSgcSinDetalle, documentoCubreObservacionSgc, enVentanaDocumentosSgc, esObservacionSgcContrato, estadoCorreccionSgc, observacionContratoSgcPendiente, observacionesSgcSubsanadas, piezasObservacionSgc, textoArchivosPendientesSgc, type SgcObservacionLike } from "@/lib/shared/utils/solicitud-documentos";
import { FirmaContratoWorkspace } from "./firma-contrato-workspace";
import type { SolicitudDTO } from "@/types/dto/solicitudes/solicitudes-response.dto";
import type { EmpresaRepresentanteAdicionalDTO } from "@/types/dto/empresas";

interface Props {
  solicitud: SolicitudDTO;
  /** "contrato" = subir el contrato firmado; "anexos" = documentos anexos del SGC. */
  modo?: "contrato" | "anexos";
  /** Modo prueba (solo admin en "Ver como"): permite probar la firma sin guardar ni firmar nada. */
  modoPrueba?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

/** Archivo elegido aun no enviado: su URL y el requisito que cubre (null = otro anexo). */
/** Tipo de vista previa segun la extension del archivo. */
function tipoPreview(url: string): "pdf" | "imagen" | "otro" {
  const ext = url.split("?")[0]?.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "webp", "gif", "bmp"].includes(ext)) return "imagen";
  return "otro";
}

interface Pendiente {
  url: string;
  nombre: string;
  requisito: string | null;
  observacionId?: string | null;
  observacionTitulo?: string | null;
  documentoId?: string | null;
  piezaId?: string | null;
}

interface Firmante {
  key: string;
  nombre: string;
  nombres?: string;
  apellidos?: string;
  rol: string;
  firmaUrl: string | null;
  principal: boolean;
  rep?: EmpresaRepresentanteAdicionalDTO;
}

/** Cantidad de archivos que exige una observacion del SGC (piezas o expectedDocuments). */
function totalEsperadoObservacion(o: SgcObservacionLike): number {
  if (o.pieces?.length) return o.pieces.length;
  return Math.max(1, Math.trunc(o.expectedDocuments ?? o.expectedDocumentTitles?.length ?? 1));
}

/** Archivos de la observacion ya aceptados por el SGC. */
function aceptadosObservacion(o: SgcObservacionLike): number {
  if (o.pieces?.length) return o.pieces.filter((piece) => Boolean(piece.acceptedDocumentId)).length;
  if (o.documentIds?.length) return Math.min(totalEsperadoObservacion(o), o.documentIds.length);
  if (o.documentsMissing !== null && o.documentsMissing !== undefined) {
    return Math.max(0, totalEsperadoObservacion(o) - o.documentsMissing);
  }
  return 0;
}

/** Separa un nombre completo en nombres y apellidos (dos ultimas palabras). */
function separarNombreCompleto(nombre: string): { nombres: string; apellidos: string } {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length <= 2) return { nombres: partes[0] ?? "", apellidos: partes.slice(1).join(" ") };
  return { nombres: partes.slice(0, -2).join(" "), apellidos: partes.slice(-2).join(" ") };
}

export function ClienteUploadModal({ solicitud, modo = "anexos", modoPrueba = false, onClose, onSaved }: Props) {
  const esContrato = modo === "contrato";
  /** Politica fija: solo firma digital, sin subida manual del contrato. */
  /* Politica fija: todo contrato se firma digitalmente desde Mis solicitudes. */
  const soloFirmaDigital = esContrato;
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [firmaWorkspaceOpen, setFirmaWorkspaceOpen] = useState(false);
  const [abriendoFirma, setAbriendoFirma] = useState(false);
  const [pngOriginales, setPngOriginales] = useState<Record<string, string>>({});
  const [contratoPreviewUrl, setContratoPreviewUrl] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ url: string; nombre: string } | null>(null);
  /** Corte de la iteracion actual: solo se elimina lo subido despues de la ultima revision. */
  const ultimaRevision = (solicitud.revisiones ?? []).reduce<string | Date | null>(
    (ultima, r) => (!ultima || dateUtils.isAfter(r.updatedAt, ultima) ? r.updatedAt : ultima),
    null,
  );
  const puedeEliminarDoc = (doc: { estado?: string | null; createdAt: string | Date; categoria?: string | null; origen?: string | null }) =>
    !esAnexoDelAsociado(doc) &&
    (!doc.estado || doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) &&
    (!ultimaRevision || dateUtils.isAfter(doc.createdAt, ultimaRevision));
  const [error, setError] = useState<string | null>(null);
  const [firmantes, setFirmantes] = useState<Firmante[]>([]);
  const [subiendoFirmaId, setSubiendoFirmaId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const firmaRef = useRef<HTMLInputElement>(null);
  const resumeAutomaticoRef = useRef<(() => void) | null>(null);
  const firmaObjetivoRef = useRef<string | null>(null);
  const requisitoRef = useRef<string | null>(null);
  const observacionRef = useRef<string | null>(null);
  const observacionTituloRef = useRef<string | null>(null);
  const documentoRef = useRef<string | null>(null);
  const piezaRef = useRef<string | null>(null);

  /* Firmas de todos los representantes: principal + adicionales de la empresa. */
  const cargarFirmantes = useCallback(async (): Promise<void> => {
    const perfil = await perfilService.get().catch(() => null);
    const nombrePrincipal = perfil?.representanteNombre?.trim() ||
      perfil?.empresa?.representanteLegalNombre?.trim() ||
      perfil?.email ||
      "Representante legal";
    const partesPrincipal = separarNombreCompleto(nombrePrincipal);
    /* El nombre del firmante SIEMPRE sale del Representante legal (nombre completo),
     * nunca de los campos de identidad de la cuenta (nombre/apellidos del usuario). */
    const principal: Firmante = {
      key: "principal",
      nombre: nombrePrincipal,
      nombres: partesPrincipal.nombres,
      apellidos: partesPrincipal.apellidos,
      rol: "Representante legal principal",
      firmaUrl: perfil?.firmaUrl ?? null,
      principal: true,
    };
    const adicionales: Firmante[] = (perfil?.empresa?.representantesAdicionales ?? []).map((rep) => {
      const partes = separarNombreCompleto(rep.nombre);
      return {
        key: rep.id,
        nombre: rep.nombre,
        nombres: partes.nombres,
        apellidos: partes.apellidos,
        rol: "Representante legal adicional",
        firmaUrl: rep.firmaUrl ?? null,
        principal: false,
        rep,
      };
    });
    setFirmantes([principal, ...adicionales]);
    const originales: Record<string, string> = {};
    if (perfil?.firmaUrl) originales.principal = perfil.firmaUrl;
    for (const rep of perfil?.empresa?.representantesAdicionales ?? []) {
      if (rep.firmaUrl) originales[rep.id] = rep.firmaUrl;
    }
    setPngOriginales(originales);
  }, []);

  useEffect(() => {
    const tarea = setTimeout(() => { void cargarFirmantes(); }, 0);
    return () => clearTimeout(tarea);
  }, [solicitud.id, cargarFirmantes]);

  const handleUpload = async (files: File[]) => {
    if (modoPrueba) { toast.info("Modo prueba: no se guardan documentos."); return; }
    const permitidas = extensionesPermitidasAnexo(requisitoRef.current);
    const validos = files.filter((file) => {
      /* Anexos: formatos por requisito (mismas constantes que el wizard y el backend). */
      if (!requisitoRef.current && esContrato) return true;
      if (!archivoUtils.extensionPermitida(file.name, permitidas)) {
        setError(`Formato no permitido: ${file.name}. Adjunta ${permitidas.map((extension) => extension.toUpperCase()).join(", ")}.`);
        return false;
      }
      if (file.size > ANEXOS_UPLOAD_MAX_BYTES) {
        setError(`El archivo ${file.name} supera el maximo de ${ANEXOS_UPLOAD_MAX_BYTES / 1024 / 1024} MB.`);
        return false;
      }
      return true;
    });
    if (validos.length === 0) return;
    /* Una pieza del SGC recibe exactamente un archivo: nunca se reparte un lote. */
    const piezaDestino = piezaRef.current;
    const aSubir = piezaDestino ? validos.slice(0, 1) : validos;
    setUploading(true);
    setError(null);
    try {
      const subidos: Pendiente[] = [];
      for (const file of aSubir) {
        const url = await solicitudesService.subirArchivo(file);
        subidos.push({
          url,
          nombre: file.name,
          requisito: requisitoRef.current,
          observacionId: observacionRef.current,
          observacionTitulo: observacionTituloRef.current,
          documentoId: documentoRef.current,
          piezaId: piezaRef.current,
        });
      }
      /* Elegir otro archivo para la misma pieza reemplaza el anterior aun no enviado. */
      setPendientes(prev => [
        ...(piezaDestino ? prev.filter((p) => p.piezaId !== piezaDestino) : prev),
        ...subidos,
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al subir");
    }
    setUploading(false);
  };

  const abrirSelector = (
    requisito: string | null,
    observacionId: string | null = null,
    observacionTitulo: string | null = null,
    documentoId: string | null = null,
    piezaId: string | null = null,
  ) => {
    requisitoRef.current = requisito;
    observacionRef.current = observacionId;
    observacionTituloRef.current = observacionTitulo;
    documentoRef.current = documentoId;
    piezaRef.current = piezaId;
    const input = fileRef.current;
    if (!input) return;
    const extensiones = requisito ? extensionesPermitidasAnexo(requisito) : ANEXOS_OTROS_EXTENSIONES;
    input.accept = extensiones.map((extension) => `.${extension}`).join(",");
    /* Para una pieza del SGC se elige un solo archivo; el resto admite varios. */
    input.multiple = !piezaId;
    input.click();
  };

  const handleRemove = (idx: number) => {
    setPendientes(prev => prev.filter((_, i) => i !== idx));
  };

  const handleEnviar = async () => {
    if (modoPrueba) { toast.info("Modo prueba: no se envía nada."); return; }
    if (pendientes.length === 0) return;
    setSending(true);
    setError(null);
    try {
      for (const p of pendientes) {
        const esFirmado = esContrato && !p.requisito;
        await solicitudesService.uploadDocumento({
          solicitudId: solicitud.id,
          url: p.url,
          nombre: p.nombre || p.url.split("/").pop() || "documento",
          tipo: esFirmado ? TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO : TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
          requisito: p.requisito,
          sgcObservationId: p.observacionId ?? null,
          sgcDocumentId: p.documentoId ?? null,
          sgcTitle: p.observacionTitulo ?? null,
          sgcPieceId: p.piezaId ?? null,
        });
      }
      toast.success(
        pendientes.some((p) => esContrato && !p.requisito)
          ? "Contrato firmado y documentos enviados correctamente"
          : "Documentos enviados correctamente",
      );
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al enviar");
    }
    setSending(false);
  };

  /** Sube la firma PNG del representante seleccionado y la persiste. */
  const onFirmaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const objetivo = firmaObjetivoRef.current;
    e.target.value = "";
    if (!file || !objetivo) return;
    if (!archivoUtils.extensionPermitida(file.name, FIRMA_PERFIL_EXTENSIONES)) {
      setError("La firma debe ser una imagen PNG.");
      return;
    }
    if (file.size > FIRMA_PERFIL_MAX_BYTES) {
      setError(`La firma supera el máximo de ${FIRMA_PERFIL_MAX_BYTES / 1024 / 1024} MB.`);
      return;
    }
    setSubiendoFirmaId(objetivo);
    setError(null);
    try {
      const url = await uploadService.subir(file);
      setPngOriginales((prev) => ({ ...prev, [objetivo]: url }));
      if (objetivo === "principal") {
        await perfilService.update({ firmaUrl: url });
        setFirmantes((prev) => prev.map((f) => f.principal ? { ...f, firmaUrl: url } : f));
        toast.success("Firma del representante principal cargada.");
        setTimeout(() => { resumeAutomaticoRef.current?.(); }, 150);
        return;
      }

      const actualizados = firmantes.map((f) => {
        if (f.key !== objetivo || !f.rep) return f;
        const rep = { ...f.rep, firmaUrl: url };
        return { ...f, firmaUrl: url, rep };
      });
      const adicionales = actualizados
        .filter((f): f is Firmante & { rep: EmpresaRepresentanteAdicionalDTO } => !f.principal && Boolean(f.rep))
        .map((f) => ({
          id: f.rep.id,
          nombre: f.rep.nombre,
          tipoDocumento: f.rep.tipoDocumento,
          documento: f.rep.documento,
          correo: f.rep.correo,
          celular: f.rep.celular,
          direccion: f.rep.direccion,
          firmaUrl: f.firmaUrl,
        }));
      await portalEmpresaService.guardarRepresentantes(adicionales);
      setFirmantes(actualizados);
      toast.success("Firma del representante adicional cargada.");
      setTimeout(() => { resumeAutomaticoRef.current?.(); }, 150);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir la firma.");
    } finally {
      setSubiendoFirmaId(null);
      firmaObjetivoRef.current = null;
    }
  };

  const abrirSelectorFirma = (id: string) => {
    firmaObjetivoRef.current = id;
    firmaRef.current?.click();
  };

  const adminDocs = [...(solicitud.docsAdjuntos ?? [])]
    .filter(d => d.userId !== solicitud.userId)
    .sort((a, b) => (dateUtils.toMs(b.createdAt) ?? 0) - (dateUtils.toMs(a.createdAt) ?? 0));
  /* Contrato mas reciente del admin/contrato generado por el sistema: habilita la firma digital. */
  const contratoAdmin = esContrato
    ? adminDocs.find(d => (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) && (d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO || d.categoria === null))
    : null;
  /* Observaciones por documento del SGC (campo OPCIONAL; si no vienen, todo sigue como antes). */
  const observacionesSgc = (solicitud.sgcObservaciones ?? []).filter(
    (o) => o.status !== SGC_OBSERVACION_ESTADOS.RESOLVED && o.message.trim().length > 0,
  );
  const observacionesSgcAnexos = observacionesSgc.filter((o) => !esObservacionSgcContrato(o));
  const correccionSgcAnexos = estadoCorreccionSgc({
    ...solicitud,
    sgcObservaciones: observacionesSgcAnexos,
  });
  const observacionesSgcAnexosCorregidas =
    observacionesSgcAnexos.length > 0 && correccionSgcAnexos.faltantes.length === 0;
  const correccionReenviadaSgc = Boolean(solicitud.sgcSubsanacionReenviadaAt);
  const observacionesSgcCorregidas = observacionesSgc.length > 0 && observacionesSgcSubsanadas(solicitud);
  const correccionSgc = estadoCorreccionSgc(solicitud);
  const observacionesSgcSinFila = observacionesSgc.filter(
    (o) =>
      !ANEXOS_REQUERIDOS.some((a) => a.key === o.requisito) &&
      /* El contrato no es un anexo: se firma desde el flujo de contrato. */
      !esObservacionSgcContrato(o),
  );
  const observacionContratoSgc = observacionesSgc.find(esObservacionSgcContrato) ?? null;
  /* El SGC devolvio sin marcar documentos: el cliente puede reemplazar cualquier anexo. */
  const sinDetalleSgc = !esContrato && devolucionSgcSinDetalle(solicitud);
  /* Solo el contrato esta observado y el comentario puede pedir otro anexo (ISC/EXCELLENCE): se
   * permite reemplazar cualquier anexo; el servidor envia lo subido tras la devolucion vigente. */
  const anexosLibresSgc =
    !esContrato && Boolean(observacionContratoSgc) && observacionesSgcAnexos.length === 0 && enVentanaDocumentosSgc(solicitud);
  const contratoSgcPendiente = observacionContratoSgcPendiente(solicitud);
  const requiereNuevoContratoSgc = contratoSgcPendiente && (
    !contratoAdmin ||
    contratoAdmin.origen !== ORIGENES_DOCUMENTO.GENERADO ||
    !observacionContratoSgc?.createdAt ||
    dateUtils.isBefore(contratoAdmin.createdAt, observacionContratoSgc.createdAt)
  );
  /* El contrato observado aun no tiene la version corregida del administrador:
   * se bloquea la firma y se muestra el estado de regeneracion. */
  const contratoEnRegeneracion = esContrato && requiereNuevoContratoSgc;
  const contratoCorregidoListo = Boolean(
    esContrato && contratoSgcPendiente && !requiereNuevoContratoSgc && contratoAdmin,
  );
  const firmantesSinFirma = firmantes.filter((f) => !pngOriginales[f.key]);
  const firmasCompletas = firmantes.length > 0 && firmantesSinFirma.length === 0;


  /** Firma digital: el servidor regenera el contrato de la plantilla y estampa la firma de cada representante. */
  const handleFirmarDigital = async (sellos?: Array<{
    esSello: boolean;
    nombres: string;
    apellidos: string;
    fecha: string;
    imagen?: string;
    secciones: Array<{ pagina: number; x: number; y: number; w: number; h: number }>;
  }>) => {
    if (modoPrueba) {
      toast.info("Modo prueba: no se firmó nada.");
      onClose();
      return;
    }
    const capturasCompletas = Boolean(sellos?.length) &&
      sellos!.every((s) => s.esSello || Boolean(s.imagen));
    if (!capturasCompletas && !firmasCompletas) {
      const nombres = firmantesSinFirma.map((f) => f.nombre).join(", ");
      setError(nombres
        ? `Sube la firma PNG de: ${nombres}.`
        : "Sube la firma PNG de todos los representantes antes de firmar el contrato.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      if (soloFirmaDigital && !contratoAdmin && !contratoPreviewUrl) {
        await contratosService.generar({ solicitudId: solicitud.id });
      }
      const firmado = await contratosService.firmar({ solicitudId: solicitud.id, sellos });
      const urlFirmado = firmado.pdfUrl ?? firmado.docxUrl;
      await solicitudesService.uploadDocumento({
        solicitudId: solicitud.id,
        url: urlFirmado,
        nombre: urlFirmado.split("/").pop() ?? "contrato-firmado",
        tipo: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
        requisito: null,
        firmaDigital: true,
        sgcObservationId: observacionContratoSgc?.observationId ?? null,
        sgcDocumentId: observacionContratoSgc?.documentId ?? null,
        sgcTitle: observacionContratoSgc?.title ?? null,
      });
      toast.success("Contrato firmado digitalmente");
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo firmar digitalmente. Verifica las firmas de los representantes e intenta de nuevo.");
    }
    setSending(false);
  };

  /** Abre el lienzo de firma; genera el PDF si aun no existe. */
  const abrirFirmaWorkspace = async () => {
    if (abriendoFirma) return;
    const existente = contratoPreviewUrl ?? (requiereNuevoContratoSgc ? null : (contratoAdmin?.url ?? null));
    if (modoPrueba && !existente) {
      toast.info("Modo prueba: esta solicitud aún no tiene contrato para probar.");
      return;
    }
    if (existente) {
      if (!/\.pdf($|\?)/i.test(existente)) {
        setError("El contrato vigente no tiene una versión PDF para previsualizar.");
        return;
      }
      setContratoPreviewUrl(existente);
      setFirmaWorkspaceOpen(true);
      return;
    }
    if (requiereNuevoContratoSgc) {
      setError("El administrador aún no generó la versión corregida del contrato. Espera esa versión para firmar.");
      return;
    }
    setAbriendoFirma(true);
    setError(null);
    try {
      const generado = await contratosService.generar({ solicitudId: solicitud.id });
      const url = generado.pdfUrl;
      if (!url) throw new Error("El contrato se genero sin PDF; no se puede mostrar la vista de firma.");
      setContratoPreviewUrl(url);
      setFirmaWorkspaceOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo preparar la vista de firma.");
    } finally {
      setAbriendoFirma(false);
    }
  };
  /* Documentos del cliente: anexos y contrato firmado (el modo define cual se muestra). */
  const misDocs = (solicitud.docsAdjuntos ?? []).filter(d => d.userId === solicitud.userId);
  const firmados = misDocs.filter(d => d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO);
  const anexos = misDocs.filter(d => d.categoria !== TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO);
  const firmadoActivo = firmados
    .filter(d => !d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO)
    .sort((a, b) => (dateUtils.toMs(b.createdAt) ?? 0) - (dateUtils.toMs(a.createdAt) ?? 0))[0];
  /* La firma vigente es anterior al contrato corregido: hay que volver a firmar. */
  const firmadoAnterior = Boolean(
    contratoAdmin && firmadoActivo &&
    dateUtils.isBefore(firmadoActivo.createdAt, contratoAdmin.createdAt),
  );
  const firmaManualPendiente = pendientes.some(p => !p.requisito);
  const firmaManualVigente = Boolean(
    contratoAdmin && firmadoActivo &&
    dateUtils.isSameOrAfter(firmadoActivo.createdAt, contratoAdmin.createdAt),
  );
  /* La vista de firma solo aplica a la plantilla generada y sin una firma manual vigente. */
  const puedeAbrirFirma = firmantes.length > 0 &&
    !contratoEnRegeneracion &&
    !firmaManualPendiente &&
    (contratoSgcPendiente || (!firmaManualVigente && (!contratoAdmin || contratoAdmin.origen === ORIGENES_DOCUMENTO.GENERADO)));
  const motivoGeneral = solicitud.revisionAsociado?.comentario?.trim() ?? null;
  const observadosAnexos = anexos.filter(d => d.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO);
  const faltanObs = observadosAnexos.filter((obs) => {
    const reemplazo = anexos.some((d) =>
      (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) &&
      (d.categoria ?? null) === (obs.categoria ?? null) &&
      (d.requisito ?? null) === (obs.requisito ?? null) &&
      dateUtils.isAfter(d.createdAt, obs.createdAt));
    const pendiente = pendientes.some((p) => (p.requisito ?? null) === (obs.requisito ?? null));
    return !reemplazo && !pendiente;
  });
  const coincidePendienteObservacion = (o: SgcObservacionLike) => (p: Pendiente): boolean => {
    if (o.observationId) {
      return p.observacionId === o.observationId ||
        Boolean(o.pieces?.some((piece) => piece.id === p.piezaId));
    }
    const titulos = o.expectedDocumentTitles ?? [];
    const tituloBase = o.title ?? o.nombre ?? null;
    if (titulos.length > 0) {
      return titulos.includes(p.observacionTitulo ?? "") ||
        (tituloBase ? p.observacionTitulo === tituloBase : false) ||
        p.requisito === null;
    }
    if (tituloBase) return p.observacionTitulo === tituloBase;
    if (o.requisito) return p.requisito === o.requisito;
    return p.requisito === null;
  };
  const pendientesDeObservacion = (o: SgcObservacionLike) =>
    pendientes.filter(coincidePendienteObservacion(o));
  const documentosObservacion = (o: SgcObservacionLike) =>
    anexos.filter((d) => documentoCubreObservacionSgc(d, o));
  /* Piezas v11 que aun no tienen archivo (ni aceptado, ni guardado, ni listo para enviar). */
  const piezasFaltantes = new Set(
    correccionSgcAnexos.faltantes.map((f) => f.pieceId).filter((id): id is string => Boolean(id)),
  );
  const piezasSinArchivo = observacionesSgcAnexos.some((o) => {
    if (o.pieces?.length) {
      return piezasObservacionSgc(solicitud, o).some((pieza) =>
        piezasFaltantes.has(pieza.id) && !pendientes.some((p) => p.piezaId === pieza.id));
    }
    const tieneFaltante = correccionSgcAnexos.faltantes.some((f) =>
      o.observationId
        ? f.observationId === o.observationId
        : f.title === (o.title ?? o.nombre ?? "Documento"),
    );
    if (!tieneFaltante) return false;
    return aceptadosObservacion(o) + pendientesDeObservacion(o).length < totalEsperadoObservacion(o);
  });
  /* Solo suma lo que cubre algo aun faltante: reemplazar una pieza ya cubierta no avanza el contador. */
  const pendientesSgcAnexos = pendientes.filter((p) =>
    p.piezaId
      ? piezasFaltantes.has(p.piezaId)
      : Boolean(p.observacionId || p.observacionTitulo || p.requisito),
  ).length;
  const cubiertosSgcAnexos = Math.min(
    correccionSgcAnexos.requeridos,
    correccionSgcAnexos.cubiertos + pendientesSgcAnexos,
  );
  const otrosDocs = (esContrato ? firmados : anexos)
    .filter((d) => {
      if (d.requisito || (d.estado && d.estado !== ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO)) return false;
      if (esContrato) return true;
      /* Los archivos vinculados a una observacion del SGC pertenecen al grupo,
       * no a "Otros documentos". */
      return !d.sgcObservationId && !d.sgcDocumentId && !d.sgcTitle && !d.sgcPieceId;
    });
  const obligatorios = ANEXOS_REQUERIDOS.filter(a => ANEXOS_BLOQUEANTES.includes(a.key));
  /* Stand regular pendiente u observado por el Asociado: cualquier anexo admite una version nueva. */
  const gestionaAnexosCliente = !esContrato && clienteGestionaAnexos(solicitud);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="shrink-0 border-b border-border px-5 pt-4 pb-3">
        <h3 className="text-sm font-semibold text-foreground">
          {soloFirmaDigital
            ? observacionContratoSgc ? "Subsanar contrato" : "Firmar contrato"
            : esContrato ? "Subir contrato firmado" : "Adjuntar documentos"}
        </h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Stands: <span className="font-mono font-medium text-foreground">{solicitud.standCodes?.join(", ")}</span>
        </p>
        {modoPrueba && (
          <p className="mt-2 rounded-md border border-warning/40 bg-warning/10 px-2.5 py-2 text-[11px] font-semibold text-warning">
            MODO PRUEBA: puedes probar el flujo de firma, pero no se guardará ni se firmará nada.
          </p>
        )}
        <div className="mt-2 rounded-md border border-info/30 bg-info/10 px-2.5 py-2">
          {soloFirmaDigital ? (
            <p className="text-[11px] font-semibold text-foreground">
              El contrato de esta solicitud se firma <span className="text-primary">solo digitalmente</span>.
              La firma se estampa directamente en el sistema con la firma registrada de cada representante.
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              <span className="font-semibold text-foreground">Obligatorios para la revisión del área legal:</span>{" "}
              {obligatorios.map(a => a.label).join(" y ")}. Sin ellos no se puede enviar el trámite.
              {gestionaAnexosCliente && <span className="mt-1 block">{ANEXOS_CLIENTE_TEXTOS.AYUDA_VERSION}</span>}
            </p>
          )}
        </div>
        {solicitud.revisionAsociado?.comentario && (
          <div className="mt-2 rounded-md border border-border bg-muted/40 px-2.5 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Observación del área revisora
            </p>
            <p className="mt-0.5 text-[11px] text-foreground">{solicitud.revisionAsociado.comentario}</p>
          </div>
        )}
        {/* Al firmar el contrato corregido el cliente debe ver que pidio el area legal y su
         * comentario (antes solo se veia "Contrato corregido listo"). */}
        {esContrato && observacionContratoSgc && !contratoEnRegeneracion && !(contratoCorregidoListo && observacionesSgcCorregidas) && (
          <div className={`mt-2 rounded-md border px-2.5 py-2 ${observacionesSgcCorregidas ? "border-success/30 bg-success/5" : "border-destructive/30 bg-destructive/5"}`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wider ${observacionesSgcCorregidas ? "text-success" : "text-destructive"}`}>
              {observacionesSgcCorregidas
                ? correccionReenviadaSgc ? "Corrección enviada al área legal" : "Corrección registrada"
                : "Observación del área legal"}
            </p>
            {observacionesSgcCorregidas ? (
              <p className="mt-0.5 text-[11px] text-foreground">
                Tu corrección fue enviada. Solicita una nueva revisión para que el área legal la valide.
              </p>
            ) : (
              <>
                <ObservacionesSgcLista observaciones={observacionesSgc} vineta="•" className="mt-0.5 space-y-0.5 text-[11px] text-foreground" />
                <ComentarioAreaLegalSgc motivo={solicitud.sgcDevolucionMotivo} className="mt-1.5" />
                {observacionesSgcAnexos.length > 0 ? (
                  <p className="mt-1.5 text-[11px] text-foreground">
                    Además de firmar, corrige los documentos observados con <strong>Subir / reemplazar documentos</strong>.
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-foreground">
                    Si el área legal te pide otro documento en su comentario, súbelo con <strong>Subir / reemplazar documentos</strong> (en tu solicitud) antes de pulsar <strong>Solicitar nueva revisión</strong>: se enviará junto con el contrato.
                  </p>
                )}
              </>
            )}
          </div>
        )}
        {contratoCorregidoListo && (
          <div className="mt-2 flex items-start gap-2 rounded-md border border-success/30 bg-success/10 px-2.5 py-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <div>
              <p className="text-[11px] font-semibold text-success">Contrato corregido listo</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                Revisa el contrato y confirma la firma digital para enviar la corrección.
              </p>
            </div>
          </div>
        )}
        {contratoEnRegeneracion && (
          <div className="mt-2 flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 px-2.5 py-2">
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-warning" />
            <div>
              <p className="text-[11px] font-semibold text-warning">Preparando contrato corregido</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                El área legal observó el contrato y el sistema está preparando la versión corregida.
                Cierra esta ventana y vuelve a abrirla en unos segundos para firmar.
              </p>
            </div>
          </div>
        )}
        {!esContrato && observacionContratoSgc && (
          <p className="mt-2 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-2 text-[11px] text-primary">
            El contrato se firma aparte, con el botón de firma de tu solicitud. En esta ventana sube o reemplaza solo los anexos.
          </p>
        )}
        {sinDetalleSgc && (
          <p className="mt-2 rounded-md border border-warning/40 bg-warning/10 px-2.5 py-2 text-[11px] text-foreground">
            El área legal devolvió el trámite sin marcar documentos. Reemplaza aquí los documentos que te solicitó;
            solo se enviarán los que subas ahora.
          </p>
        )}
        {!esContrato && observacionesSgcAnexos.length > 0 && (
          <div className={`mt-2 rounded-md border px-2.5 py-2 ${observacionesSgcAnexosCorregidas ? "border-success/30 bg-success/5" : "border-destructive/30 bg-destructive/5"}`}>
            <p className={`text-[10px] font-semibold uppercase tracking-wider ${observacionesSgcAnexosCorregidas ? "text-success" : "text-destructive"}`}>
              {observacionesSgcAnexosCorregidas
                ? correccionReenviadaSgc ? "Corrección enviada al área legal" : "Corrección registrada"
                : `${textoArchivosPendientesSgc(correccionSgcAnexos.requeridos, cubiertosSgcAnexos).slice(0, -1)}${pendientesSgcAnexos > 0 ? ` (${pendientesSgcAnexos} listo${pendientesSgcAnexos === 1 ? "" : "s"} para enviar)` : ""}.`}
            </p>
            {observacionesSgcAnexosCorregidas ? (
              <p className="mt-0.5 text-[11px] text-foreground">Tu corrección fue enviada. Solicita una nueva revisión para que el área legal la valide.</p>
            ) : (
              <ObservacionesSgcLista observaciones={observacionesSgcAnexos} vineta="•" className="mt-0.5 space-y-0.5 text-[11px] text-foreground" />
            )}
            {!observacionesSgcAnexosCorregidas && <ComentarioAreaLegalSgc motivo={solicitud.sgcDevolucionMotivo} className="mt-1.5" />}
          </div>
        )}
        {esContrato && contratoAdmin && !contratoEnRegeneracion && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-2.5 py-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                  {contratoCorregidoListo ? "Contrato corregido para firmar" : "Contrato vigente del administrador"}
                </p>
                <Badge className="pointer-events-none text-[9px] bg-primary/10 text-primary border-primary/20">
                  <span>{contratoCorregidoListo ? "Listo para firmar" : "Version vigente"}</span>
                </Badge>
              </div>
              <p className="truncate text-[11px] font-medium text-foreground">{contratoAdmin.nombre}</p>
              <p className="text-[10px] text-muted-foreground">{dateUtils.formatDateTime(contratoAdmin.createdAt)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 p-0 text-primary hover:bg-primary/10"
                title="Vista previa"
                onClick={() => setPreviewDoc({ url: contratoAdmin.url, nombre: contratoAdmin.nombre })}
              >
                <Eye className="h-3.5 w-3.5" />
              </Button>
              <a
                href={contratoAdmin.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-primary/40 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/10"
              >
                <Eye className="h-3 w-3" />
                <span>Ver contrato</span>
              </a>
            </div>
          </div>
        )}
        <input
          ref={firmaRef}
          type="file"
          accept=".png,image/png"
          className="hidden"
          onChange={(e) => { void onFirmaFile(e); }}
        />
        {soloFirmaDigital && !contratoEnRegeneracion && !observacionContratoSgc && (
          <div className="mt-2 space-y-2 rounded-md border border-border bg-secondary/40 px-2.5 py-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-foreground">
                Firmas de los representantes legales
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Sube la firma PNG de cada representante. Todas se estamparán en el contrato.
              </p>
            </div>
            {firmantes.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">Cargando representantes...</p>
            ) : (
              <div className="space-y-1.5">
                {firmantes.map((f) => {
                  const png = pngOriginales[f.key];
                  return (
                  <div key={f.key} className="flex flex-wrap items-center gap-2 rounded-md border border-border/70 bg-background px-2.5 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-[11px] font-semibold text-foreground">{f.nombre}</p>
                        <Badge className="pointer-events-none text-[9px] bg-muted text-muted-foreground border-border">
                          <span>{f.principal ? "Principal" : "Adicional"}</span>
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {png ? "Firma cargada" : "Firma pendiente"} · {f.rol}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {png && (
                        <img
                          src={png}
                          alt={`Firma de ${f.nombre}`}
                          className="h-8 max-w-[90px] object-contain"
                        />
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0 gap-1.5 rounded-full text-xs"
                        disabled={subiendoFirmaId !== null}
                        onClick={() => abrirSelectorFirma(f.key)}
                      >
                        {subiendoFirmaId === f.key ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                        <span>
                          {subiendoFirmaId === f.key
                            ? "Subiendo..."
                            : png ? "Cambiar firma" : "Subir firma"}
                        </span>
                      </Button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-5">
        {!esContrato && adminDocs.length > 0 && (
          <div>
            <Label className="text-xs mb-1 block">{esContrato ? "Contrato del administrador (firma digital)" : "Documentos del administrador"}</Label>
            <div className="space-y-1 rounded-md border bg-secondary p-2">
              {adminDocs.map((doc, i) => (
                <div key={i} className="flex items-center gap-1.5 rounded px-1 py-0.5 text-xs">
                  <FileText className="h-3 w-3 text-muted-foreground" />
                  <a href={doc.url} target="_blank" className="text-primary hover:underline truncate flex-1">{doc.nombre}</a>
                  {esContrato && i === 0 && (
                    <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold text-primary">versión más reciente</span>
                  )}
                  {doc.uploadedBy && <span className="shrink-0 text-[10px] text-muted-foreground">{doc.uploadedBy}</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {!soloFirmaDigital && (
          <div className="space-y-2 rounded-xl border border-border/70 p-3">
            <div>
              <Label className="text-xs">{esContrato ? "Documentos requeridos (anexos del contrato)" : "Documentos requeridos"}</Label>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                {esContrato
                  ? "Anexos que acompañan al contrato firmado; adjunta los que fueron observados."
                  : "Adjunta los documentos solicitados por el área revisora."}
              </p>
            </div>
            <div className="space-y-1">
              {ANEXOS_REQUERIDOS.map((a) => {
                const existente = anexos
                  .filter(d => d.requisito === a.key && (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO))
                  .sort((x, y) => (dateUtils.toMs(y.createdAt) ?? 0) - (dateUtils.toMs(x.createdAt) ?? 0))[0];
                const observado = anexos.find(d => d.requisito === a.key && d.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO);
                const observacionSgc = observacionesSgc.find(o => o.requisito === a.key) ?? null;
                const observacionFaltante = Boolean(observacionSgc && (!observacionSgc.documentId || observacionSgc.requiresNewDocument));
                const observacionCorregida = Boolean(
                  observacionSgc &&
                    !correccionSgc.faltantes.some((f) =>
                      observacionSgc.observationId
                        ? f.observationId === observacionSgc.observationId
                        : f.title === (observacionSgc.title ?? observacionSgc.nombre ?? "Documento"),
                    ),
                );
                const motivoPropio = observado?.motivoObservacion?.trim() && observado.motivoObservacion.trim() !== motivoGeneral
                  ? observado.motivoObservacion.trim()
                  : null;
                const idxPendiente = pendientes.findIndex(p => p.requisito === a.key);
                const pendiente = idxPendiente >= 0 ? pendientes[idxPendiente] : null;
                return (
                  <div key={a.key} className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs ${(!existente && observado) || (observacionSgc && !observacionCorregida) ? "border-warning/50 bg-warning/5" : "border-border/70 bg-background"}`}>
                    {existente
                      ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      : <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                    <span className="flex-1">
                      {a.label}
                      {ANEXOS_BLOQUEANTES.includes(a.key) && (
                        <span className="ml-1 text-[10px] font-semibold text-red-500">obligatorio</span>
                      )}
                      {!existente && observado && (
                        <span className="block text-[10px] text-warning">
                          Observado{motivoPropio ? `: ${motivoPropio}` : ""}: sube una nueva versión
                        </span>
                      )}
                      {observacionSgc && (
                        observacionCorregida
                          ? <span className="block text-[10px] text-emerald-600">Corregido: pendiente de validación del área legal</span>
                          : <span className="block text-[10px] text-destructive">Área legal: {mensajeVisibleObservacionSgc(observacionSgc)}</span>
                      )}
                    </span>
                    {pendiente ? (
                      <span className="flex shrink-0 items-center gap-2">
                        {existente && (
                          <a href={existente.url} target="_blank" className="text-primary hover:underline">Ver</a>
                        )}
                        <span className="text-[10px] font-medium text-emerald-600">Listo para enviar</span>
                        <button className="text-red-500 hover:text-destructive" onClick={() => handleRemove(idxPendiente)}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ) : (
                      <span className="flex shrink-0 items-center gap-2">
                        {existente && (
                          <a href={existente.url} target="_blank" className="text-primary hover:underline">Ver</a>
                        )}
                        {(!existente || (observacionSgc && !observacionCorregida) || observado || sinDetalleSgc || anexosLibresSgc || gestionaAnexosCliente) && (
                          <Button variant="outline" size="sm" className="h-7 shrink-0 rounded-full px-2.5 text-[11px]"
                            disabled={uploading} onClick={() => abrirSelector(a.key, observacionSgc?.observationId ?? null, observacionSgc?.title ?? null, observacionSgc?.documentId ?? null)}>
                            {observacionFaltante || !existente || observado ? "Adjuntar" : "Reemplazar"}
                          </Button>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
              {observacionesSgcSinFila.map((o, i) => {
                const local = (o.documentoLocalId
                  ? anexos.find((d) => d.id === o.documentoLocalId)
                  : undefined)
                  ?? (o.nombre ? anexos.find((d) => d.nombre === o.nombre) : undefined)
                  ?? null;
                const corregida = !correccionSgcAnexos.faltantes.some((f) =>
                  o.observationId
                    ? f.observationId === o.observationId
                    : f.title === (o.title ?? o.nombre ?? "Documento"),
                );
                /* Grupo v11 con piezas: cada pieza tiene su propio boton y recibe un solo
                 * archivo con su pieceId fijo. El estado sale de los archivos guardados
                 * (vinculo explicito), no del orden de carga. */
                const estadoPiezas = piezasObservacionSgc(solicitud, o);
                if (estadoPiezas.length > 0) {
                  return (
                    <div
                      key={o.observationId ?? `obs-sgc-piezas-${i}`}
                      className={`rounded-lg border px-3 py-2.5 text-xs ${corregida ? "border-border/70 bg-background" : "border-warning/50 bg-warning/5"}`}
                    >
                      <span className="flex flex-wrap items-center gap-1.5">
                        {o.title || o.nombre ? tituloVisibleObservacionSgc(o) : "Documentos adicionales"}
                        <Badge className="pointer-events-none border-primary/20 bg-primary/10 text-[9px] text-primary">
                          <span>Archivo nuevo</span>
                        </Badge>
                      </span>
                      <span className="mt-1 block text-[10px] text-muted-foreground">
                        {estadoPiezas.length === 1 ? "El área legal pide 1 archivo." : `El área legal pide ${estadoPiezas.length} archivos. Adjunta uno en cada fila.`}
                      </span>
                      <div className="mt-2 space-y-1.5">
                        {estadoPiezas.map((pieza) => {
                          const idxPieza = pendientes.findIndex((p) => p.piezaId === pieza.id);
                          const enEspera = idxPieza >= 0 ? pendientes[idxPieza] : null;
                          const estado = pieza.aceptada
                            ? "Recibido"
                            : enEspera
                              ? "Listo para enviar"
                              : pieza.documento
                                ? "Adjuntado"
                                : "Pendiente";
                          const completa = pieza.aceptada || Boolean(pieza.documento) || Boolean(enEspera);
                          return (
                            <div key={pieza.id} className="flex items-center gap-2 rounded-md border border-border/60 bg-background px-2 py-1.5">
                              {completa
                                ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                : <Clock className="h-3.5 w-3.5 shrink-0 text-warning" />}
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[11px]" title={repararTextoSgc(pieza.title)}>{repararTextoSgc(pieza.title)}</span>
                                <span className={`block truncate text-[10px] ${completa ? "text-emerald-600" : "text-muted-foreground"}`}>
                                  {estado}{enEspera ? ` · ${enEspera.nombre}` : ""}
                                </span>
                              </span>
                              {pieza.documento?.url && !enEspera && (
                                <a href={pieza.documento.url} target="_blank" rel="noreferrer" className="shrink-0 text-primary hover:underline">Ver</a>
                              )}
                              {!pieza.aceptada && (enEspera ? (
                                <button
                                  type="button"
                                  className="shrink-0 text-red-500 hover:text-destructive"
                                  aria-label={`Quitar archivo de ${pieza.title}`}
                                  onClick={() => handleRemove(idxPieza)}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 shrink-0 gap-1.5 rounded-full px-2.5 text-[11px]"
                                  disabled={uploading}
                                  onClick={() => abrirSelector(null, o.observationId ?? null, pieza.title, null, pieza.id)}
                                >
                                  <Upload className="h-3 w-3" />
                                  <span>{pieza.documento ? "Reemplazar" : "Adjuntar"}</span>
                                </Button>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                      {corregida
                        ? <span className="mt-1.5 block text-[10px] text-emerald-600">Corregido: pendiente de validación del área legal</span>
                        : <span className="mt-1.5 block text-[10px] text-destructive">Área legal: {mensajeVisibleObservacionSgc(o)}</span>}
                    </div>
                  );
                }
                const pendientesObs = pendientesDeObservacion(o);
                const idxPendiente = pendientes.findIndex(coincidePendienteObservacion(o));
                const pendiente = idxPendiente >= 0 ? pendientes[idxPendiente] : null;
                const totalEsperados = totalEsperadoObservacion(o);
                const aceptados = Math.min(
                  totalEsperados,
                  Math.max(aceptadosObservacion(o), documentosObservacion(o).length),
                );
                const siguienteIndice = aceptados + pendientesObs.length;
                /* Las observaciones con piezas se resuelven arriba; aqui solo grupos sin piezas. */
                const tituloSiguiente = siguienteIndice < totalEsperados
                  ? o.expectedDocumentTitles?.[siguienteIndice] ?? o.title ?? o.nombre ?? `Archivo ${siguienteIndice + 1}`
                  : null;
                const piezaId = null;
                const numeroSiguiente = Math.min(totalEsperados, siguienteIndice + 1);
                const piezasVisibles = Array.from({ length: totalEsperados }, (_, idx) => ({
                      key: `esperado-${idx}`,
                      title: o.expectedDocumentTitles?.[idx] ?? `Archivo ${idx + 1}`,
                      estado: idx < aceptados
                        ? "Recibido"
                        : idx < aceptados + pendientesObs.length
                          ? "Listo para enviar"
                          : "Pendiente",
                    }));
                const puedeAgregar = Boolean(tituloSiguiente);
                const requiereVersionExistente = Boolean(o.documentId);
                return (
                  <div
                    key={o.observationId ?? `obs-sgc-sin-fila-${i}`}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs ${corregida ? "border-border/70 bg-background" : "border-warning/50 bg-warning/5"}`}
                  >
                    {local
                      ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      : <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                    <span className="flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {o.title || o.nombre ? tituloVisibleObservacionSgc(o) : "Documento adicional"}
                        <Badge className={`pointer-events-none text-[9px] ${requiereVersionExistente ? "border-warning/30 bg-warning/10 text-warning" : "border-primary/20 bg-primary/10 text-primary"}`}>
                          <span>{requiereVersionExistente ? "Versión corregida" : "Archivo nuevo"}</span>
                        </Badge>
                      </span>
                      {totalEsperados > 1 && (
                        <span className="mt-1 block text-[10px] text-muted-foreground">
                          El área legal pide {totalEsperados} archivos.
                        </span>
                      )}
                      <span className="mt-1 block space-y-0.5">
                        {piezasVisibles.map((pieza) => (
                          <span key={pieza.key} className="flex items-center gap-1.5 text-[10px]">
                            {pieza.estado === "Recibido"
                              ? <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                              : <Clock className="h-3 w-3 shrink-0 text-warning" />}
                            <span className="truncate">{repararTextoSgc(pieza.title)}</span>
                            <span className={pieza.estado === "Recibido" ? "text-emerald-600" : "text-muted-foreground"}>
                              {pieza.estado}
                            </span>
                          </span>
                        ))}
                      </span>
                      {corregida
                        ? <span className="block text-[10px] text-emerald-600">Corregido: pendiente de validación del área legal</span>
                        : <span className="block text-[10px] text-destructive">Área legal: {mensajeVisibleObservacionSgc(o)}</span>}
                    </span>
                    {pendiente ? (
                      <span className="flex shrink-0 items-center gap-2">
                        {local && (
                          <a href={local.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">Ver</a>
                        )}
                        <span className="text-[10px] font-medium text-emerald-600">
                          Listo para enviar{pendientesObs.length > 1 ? ` (${pendientesObs.length})` : ""}
                        </span>
                        {puedeAgregar && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 shrink-0 gap-1.5 rounded-full px-2.5 text-[11px]"
                            disabled={uploading}
                            onClick={() => abrirSelector(null, o.observationId ?? null, tituloSiguiente, o.documentId ?? null, piezaId)}
                          >
                            <Upload className="h-3 w-3" />
                            <span>Agregar archivo {numeroSiguiente} de {totalEsperados}</span>
                          </Button>
                        )}
                        <button className="text-red-500 hover:text-destructive" onClick={() => handleRemove(idxPendiente)}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ) : (
                      <span className="flex shrink-0 items-center gap-2">
                        {local && (
                          <a href={local.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">Ver</a>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 shrink-0 rounded-full px-2.5 text-[11px]"
                          disabled={uploading || !puedeAgregar}
                          onClick={() => abrirSelector(null, o.observationId ?? null, tituloSiguiente, o.documentId ?? null, piezaId)}
                        >
                          {local ? "Reemplazar" : requiereVersionExistente ? "Subir versión corregida" : `Adjuntar archivo ${numeroSiguiente} de ${totalEsperados}`}
                        </Button>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {faltanObs.length > 0 && (
              <p className="rounded-md border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-[11px] text-warning">
                Falta reemplazar {faltanObs.length} {faltanObs.length === 1 ? "anexo observado" : "anexos observados"} antes de enviar.
              </p>
            )}
          </div>
        )}

        <div className="space-y-2 rounded-xl border border-border/70 p-3">
          <Label className="text-xs">
            {esContrato ? `Tus contratos firmados (${otrosDocs.length})` : "Otros documentos (opcional)"}
          </Label>
          {otrosDocs.length > 0 && (
            <div className="space-y-1 rounded-md border p-2 mb-2">
              {otrosDocs.map((doc, index) => (
                <div key={doc.id} className="group flex items-center gap-2 rounded-md px-1.5 py-1.5 text-xs transition-colors hover:bg-secondary/60">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[9px] font-semibold text-muted-foreground">
                    {index + 1}
                  </span>
                  <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <a href={doc.url} target="_blank" className="block truncate font-medium text-primary hover:underline">{doc.nombre}</a>
                    <span className="block truncate text-[10px] text-muted-foreground">{esAnexoDelAsociado(doc) ? `${ANEXO_ASOCIADO_TEXTOS.SUBIDO_POR_IIMP} · ` : doc.uploadedBy ? `${doc.uploadedBy} · ` : ""}{dateUtils.formatDateTime(doc.createdAt)}</span>
                  </div>
                  {firmadoAnterior && doc.id === firmadoActivo?.id && (
                    <Badge className="pointer-events-none shrink-0 text-[9px] bg-muted text-muted-foreground border-border">
                      <span>Versión anterior</span>
                    </Badge>
                  )}
                  {!modoPrueba && !soloFirmaDigital && puedeEliminarDoc(doc) && (
                    <button className="shrink-0 text-red-500 opacity-100 hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100"
                      onClick={() => setDeleteConfirm(doc.id)}>
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {!soloFirmaDigital && pendientes.some(p => !p.requisito) && (
            <div className="space-y-1 rounded-md border p-2 mb-2">
              {pendientes.map((p, i) => p.requisito ? null : (
                <div key={i} className="flex items-center gap-1.5 rounded px-1 py-0.5 text-xs group">
                  <FileText className="h-3 w-3 text-muted-foreground" />
                  <span className="truncate flex-1">{p.nombre || p.url.split("/").pop()}</span>
                  <button className="opacity-0 group-hover:opacity-100 text-red-500" onClick={() => handleRemove(i)}>
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {!soloFirmaDigital && (
            <input ref={fileRef} type="file" multiple className="hidden" accept={esContrato ? ANEXOS_OTROS_EXTENSIONES.map((extension) => `.${extension}`).join(",") : ANEXOS_UPLOAD_EXTENSIONES_TODAS.map((extension) => `.${extension}`).join(",")} onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) void handleUpload(files);
              e.target.value = "";
            }} />
          )}
          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
            {esContrato && (
              <Button
                size="sm"
                className="w-full rounded-full text-xs font-semibold sm:w-auto"
                disabled={uploading || sending || abriendoFirma || !puedeAbrirFirma || contratoEnRegeneracion}
                title={contratoEnRegeneracion ? "Estamos preparando el contrato corregido. Vuelve a abrir esta ventana en unos segundos." : !puedeAbrirFirma ? contratoSgcPendiente ? "Se preparará la nueva versión del contrato para firmar." : "No hay una versión PDF del contrato para firmar." : firmantesSinFirma.length > 0 ? `Faltan ${firmantesSinFirma.length} firma(s); puedes capturarlas en la vista de firma.` : undefined}
                onClick={() => { void abrirFirmaWorkspace(); }}
              >
                {contratoEnRegeneracion || abriendoFirma ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <PenLine className="mr-1 h-3 w-3" />}
                {contratoEnRegeneracion ? "Preparando contrato corregido..." : abriendoFirma ? "Preparando contrato..." : observacionContratoSgc ? "Firmar contrato corregido" : "Firmar contrato"}
              </Button>
            )}
            {!soloFirmaDigital && (
              <Button variant="outline" size="sm" className="w-full rounded-full text-xs sm:w-auto" disabled={uploading} onClick={() => abrirSelector(null)}>
                <Upload className="mr-1 h-3 w-3" />
                {uploading ? "Subiendo..." : esContrato ? "Subir contrato firmado" : "Agregar otro documento"}
              </Button>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">{error}</div>
        )}
      </div>

      <div className="shrink-0 border-t border-slate-100 px-5 py-3">
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="outline" size="sm" className="rounded-full px-3 text-xs font-medium" onClick={onClose}>
            Cancelar
          </Button>
          {!soloFirmaDigital && (
            <Button size="sm" className="rounded-full px-4 text-xs font-semibold"
              disabled={sending || pendientes.length === 0 || faltanObs.length > 0 || piezasSinArchivo}
              title={faltanObs.length > 0
                ? "Reemplaza todos los anexos observados antes de enviar"
                : piezasSinArchivo
                  ? "Adjunta un archivo por cada documento que pide el área legal"
                  : undefined}
              onClick={handleEnviar}>
              {sending ? "Enviando..." : "Enviar documentos"}
            </Button>
          )}
        </div>
      </div>

      <Dialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle><span>Eliminar documento</span></DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Estas seguro de eliminar este documento?</p>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" size="sm" className="flex-1 rounded-full text-xs" onClick={() => setDeleteConfirm(null)}>Cancelar</Button>
            <Button variant="destructive" size="sm" className="flex-1 rounded-full text-xs" onClick={async () => {
              if (!deleteConfirm) return;
              try {
                await solicitudesService.eliminarDocumento(deleteConfirm);
                toast.success("Documento eliminado");
                onSaved();
                onClose();
              } catch (e) { toast.error(e instanceof Error ? e.message : "Error"); }
              setDeleteConfirm(null);
            }}>Eliminar</Button>
          </div>
        </DialogContent>
      </Dialog>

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
                  Vista previa no disponible para este formato. Descargalo o abrelo en otra pestana.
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
                    <span>Abrir en otra pestana</span>
                  </a>
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {firmaWorkspaceOpen && contratoPreviewUrl && (
        <FirmaContratoWorkspace
          contratoUrl={contratoPreviewUrl}
          firmantes={firmantes}
          pngOriginales={pngOriginales}
          modoPrueba={modoPrueba}
          onPendienteAutomatico={(fn) => { resumeAutomaticoRef.current = fn; }}
          onRepresentantesActualizados={async () => {
            await cargarFirmantes();
            const detalle = await solicitudesService.detalle(solicitud.id).catch(() => null);
            const contratosAdmin = (detalle?.docsAdjuntos ?? [])
              .filter((d) =>
                d.userId === null &&
                (d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO || d.categoria == null) &&
                (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO),
              )
              .sort((a, b) => (dateUtils.toMs(b.createdAt) ?? 0) - (dateUtils.toMs(a.createdAt) ?? 0));
            const nuevo = contratosAdmin[0];
            if (nuevo?.url) setContratoPreviewUrl(nuevo.url);
          }}
          onFinalizar={async (sellos) => {
            await handleFirmarDigital(sellos);
            setFirmaWorkspaceOpen(false);
          }}
          onFaltaFirma={(key) => {
            toast.info("Selecciona la firma PNG del representante.");
            abrirSelectorFirma(key);
          }}
          onClose={() => setFirmaWorkspaceOpen(false)}
        />
      )}
    </div>
  );
}
