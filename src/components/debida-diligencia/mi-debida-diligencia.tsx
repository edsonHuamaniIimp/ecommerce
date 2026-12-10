"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Progress,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@nrivera-iimp/ui-kit-iimp";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Map as MapIcon,
  Mail,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { PaginaDashboard } from "@/components/dashboard/pagina-dashboard";
import { DdEstadoBadge, DdDocumentoBadge, DdVigenciaBadge } from "./dd-estado-badge";
import { DdDocumentoPreviewDialog } from "./dd-documento-preview-dialog";
import { DdHistorialDialog } from "./dd-historial-dialog";
import { useSesion } from "@/hooks/use-sesion";
import { debidaDiligenciaService } from "@/lib/client/api/services/debida-diligencia-service";
import { dateUtils } from "@/lib/shared/utils/date";
import { DD_VIGENCIAS, ddUtils } from "@/lib/shared/utils/debida-diligencia";
import {
  DD_ACCIONES_LEGAL,
  DD_DOCUMENTOS_REQUERIDOS,
  DD_ESTADOS,
  DD_HITO_ESTADOS,
  DD_OBSERVACION_AREA_LABELS,
  DD_OBSERVACION_AREAS,
  DD_OBSERVACION_ESTADOS,
  DD_RUTAS,
  DD_IMPORTACION_REVISOR,
  DD_IMPORTACION_REVISOR_LABEL,
  DD_VIGENCIA_MESES,
} from "@/lib/shared/constants";
import type { DdHitoEstado } from "@/lib/shared/constants";
import type { DdMiExpedienteDTO } from "@/types/dto/debida-diligencia";

interface Hito {
  titulo: string;
  fecha: string | null;
  estado: DdHitoEstado;
  detalle: string;
}

/** Vista "Mi debida diligencia" del Portal del Expositor. */
export function MiDebidaDiligencia() {
  const { session, cargando } = useSesion();
  const router = useRouter();
  const eventoId = session?.eventoId ?? "";
  const [data, setData] = useState<DdMiExpedienteDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [documentosOpen, setDocumentosOpen] = useState(false);
  const [previewDocumento, setPreviewDocumento] = useState<{ url: string; nombre: string } | null>(null);
  const [historialOpen, setHistorialOpen] = useState(false);
  const [iniciandoNueva, setIniciandoNueva] = useState(false);

  useEffect(() => {
    if (!eventoId) return;
    let activo = true;
    debidaDiligenciaService
      .miExpediente()
      .then((r) => { if (activo) setData(r); })
      .catch(() => { if (activo) setData(null); })
      .finally(() => { if (activo) setLoading(false); });
    return () => { activo = false; };
  }, [eventoId]);

  const expediente = data?.expediente ?? null;
  const empresa = data?.empresa ?? null;
  const estadoExterno = data?.estadoExterno ?? null;
  const esOtroEvento = data?.esOtroEvento === true;
  const puedeRegularizarDeclaracionVigencia =
    data?.puedeRegularizarDeclaracionVigencia === true;
  const externoApto = estadoExterno?.aptoParaContratar === true;
  const editable = ddUtils.puedeEditar(expediente?.estado);
  /* Cerrada (rechazada o SIN RESPUESTA): ya no se puede subsanar, solo presentar una nueva. */
  const cerrada = expediente?.estado === DD_ESTADOS.RECHAZADA;
  /* Legal indico "Requiere DD reforzada": el cliente responde (comentario y documentos), sin plazo. */
  const respondeALegal =
    expediente?.estado === DD_ESTADOS.OBSERVADA && expediente.decisionLegal === DD_ACCIONES_LEGAL.OBSERVAR;
  const cerradaSinRespuesta = data?.cerradaSinRespuesta === true;
  const observacionesAbiertas = ddUtils.observacionesAbiertasCliente(
    expediente?.observaciones ?? [],
    expediente?.documentos ?? [],
  );
  const observacionesAgrupadas = useMemo(
    () => ddUtils.agruparObservacionesPorComentario(observacionesAbiertas).map((grupo) => ({
      ...grupo,
      documentos: grupo.documentos.map((tipo) => ({
        tipo,
        titulo: DD_DOCUMENTOS_REQUERIDOS.find((documento) => documento.tipo === tipo)?.titulo ?? tipo,
      })),
    })),
    [observacionesAbiertas],
  );
  const documentosObservadosCount = new Set(
    observacionesAbiertas.flatMap((observacion) => observacion.documentoTipo ? [observacion.documentoTipo] : []),
  ).size;
  const vinculosObservadosCount = new Set(
    observacionesAbiertas.flatMap((observacion) => observacion.vinculoNombre ? [observacion.vinculoNombre] : []),
  ).size;
  const vigencia = useMemo(() => {
    if (!expediente || expediente.estado !== DD_ESTADOS.APROBADA) return null;
    const transcurridos = Math.max(0, Math.min(DD_VIGENCIA_MESES, dateUtils.monthsBetween(expediente.fechaAprobacion, dateUtils.now()) ?? 0));
    return {
      transcurridos,
      porcentaje: (transcurridos / DD_VIGENCIA_MESES) * 100,
    };
  }, [expediente]);

  const hitos: Hito[] = useMemo(() => {
    if (!expediente) return [];
    const enviado = Boolean(expediente.fechaEnvio);
    const revisado = Boolean(expediente.fechaRevision);
    const observado = expediente.estado === DD_ESTADOS.OBSERVADA || observacionesAbiertas.length > 0;
    const aprobado = expediente.estado === DD_ESTADOS.APROBADA;
    const rechazado = expediente.estado === DD_ESTADOS.RECHAZADA;
    /* Subsanacion: el cliente reenvio despues de la ultima revision y espera una nueva. */
    const reenviado =
      !observado && revisado && dateUtils.isAfter(expediente.fechaEnvio, expediente.fechaRevision);
    /* Hubo observaciones al cliente ya cerradas (de Logistica, de un documento o de un vinculo).
     * La observacion interna de la derivacion a Legal no cuenta. */
    const subsanadas =
      reenviado ||
      (expediente.observaciones ?? []).some(
        (observacion) =>
          observacion.estado !== DD_OBSERVACION_ESTADOS.ABIERTA &&
          (observacion.area === DD_OBSERVACION_AREAS.LOGISTICA ||
            Boolean(observacion.documentoTipo) ||
            Boolean(observacion.vinculoTipo)),
      );
    const enLegal = expediente.estado === DD_ESTADOS.EN_LEGAL;
    /* En una DD cerrada las observaciones ya no se pueden corregir. */
    const pendientes = rechazado ? "sin subsanar" : "por corregir";
    return [
      {
        titulo: "Formulario enviado",
        fecha: expediente.fechaEnvio,
        estado: enviado ? DD_HITO_ESTADOS.COMPLETADO : DD_HITO_ESTADOS.PENDIENTE,
        detalle: enviado ? "Recibimos tu información." : "Completa y envía el formulario.",
      },
      {
        titulo: reenviado && enLegal ? "Revisión de Legal" : "Revisión de Logística",
        fecha: expediente.fechaRevision,
        estado: revisado && !reenviado ? DD_HITO_ESTADOS.COMPLETADO : enviado ? DD_HITO_ESTADOS.ACTIVO : DD_HITO_ESTADOS.PENDIENTE,
        detalle: reenviado
          ? enLegal
            ? "Legal revisa la respuesta que enviaste."
            : "Logística revisa las correcciones que enviaste."
          : revisado
          ? "Logística revisó los documentos."
          : expediente.estado === DD_ESTADOS.DOCUMENTACION_RECIBIDA
            ? "Documentación recibida. Pendiente de que Logística inicie la revisión."
            : expediente.estado === DD_ESTADOS.EN_REVISION
              ? "Logística está revisando los documentos."
              : "Pendiente de revisión.",
      },
      {
        titulo: observado ? "Observaciones" : subsanadas ? "Observaciones subsanadas" : "Sin observaciones",
        fecha: observado ? expediente.fechaRevision : subsanadas && reenviado ? expediente.fechaEnvio : null,
        estado: observado ? DD_HITO_ESTADOS.ALERTA : revisado ? DD_HITO_ESTADOS.COMPLETADO : DD_HITO_ESTADOS.PENDIENTE,
        detalle: observado
          ? documentosObservadosCount > 0
            ? `${documentosObservadosCount} documento(s) observado(s) ${pendientes}.`
            : vinculosObservadosCount > 0
              ? `${vinculosObservadosCount} vínculo(s) observado(s) ${pendientes}.`
              : `${observacionesAgrupadas.length} observación(es) ${pendientes}.`
          : subsanadas
            ? reenviado
              ? "Enviaste las correcciones; quedan pendientes de una nueva revisión."
              : "Las observaciones anteriores fueron subsanadas."
          : revisado
            ? "No se registraron observaciones."
            : "Se mostrarán aquí si las hubiera.",
      },
      {
        titulo: rechazado ? (cerradaSinRespuesta ? "Cerrada sin respuesta" : "Expediente rechazado") : "Aprobación final",
        fecha: aprobado ? expediente.fechaAprobacion : rechazado ? expediente.fechaRechazo : null,
        estado: aprobado ? DD_HITO_ESTADOS.COMPLETADO : rechazado ? DD_HITO_ESTADOS.ALERTA : DD_HITO_ESTADOS.PENDIENTE,
        detalle: aprobado
          ? `Aprobada por ${
              expediente.revisadoPor === DD_IMPORTACION_REVISOR
                ? DD_IMPORTACION_REVISOR_LABEL
                : expediente.revisadoPor ?? "Logística"
            }.`
          : rechazado
            ? expediente.motivoRechazo ?? "Consulta el informe legal."
            : "Pendiente de aprobación.",
      },
    ];
  }, [
    expediente,
    cerradaSinRespuesta,
    observacionesAbiertas.length,
    observacionesAgrupadas.length,
    documentosObservadosCount,
    vinculosObservadosCount,
  ]);

  const cargandoVista = cargando || (Boolean(eventoId) && loading && data === null);
  const ddVencida =
    expediente?.estado === DD_ESTADOS.APROBADA &&
    ddUtils.estadoVigencia(
      expediente.estado,
      expediente.fechaVencimiento,
      undefined,
      expediente.fechaAprobacion,
    ) === DD_VIGENCIAS.VENCIDA;
  const puedeIniciarNueva =
    Boolean(expediente) &&
    (expediente?.estado === DD_ESTADOS.RECHAZADA || ddVencida);

  const iniciarNueva = async () => {
    setIniciandoNueva(true);
    try {
      await debidaDiligenciaService.iniciarNueva();
      router.push(DD_RUTAS.FORMULARIO);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo iniciar una nueva debida diligencia");
      setIniciandoNueva(false);
    }
  };

  return (
    <PaginaDashboard
      titulo="Mi debida diligencia"
      descripcion="Consulta el estado, la vigencia y las observaciones de la evaluación de tu empresa."
      cargando={cargandoVista}
      tieneEvento={Boolean(eventoId)}
      accion={
        empresa ? (
          <Badge className="pointer-events-none gap-1 bg-primary/10 text-[11px] text-primary">
            <ShieldCheck className="h-3 w-3" />
            <span>{empresa.razonSocial}</span>
          </Badge>
        ) : undefined
      }
    >
      {!data && loading ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-xl lg:col-span-2" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : !expediente && externoApto ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div className="max-w-lg">
              <h2 className="text-base font-semibold text-foreground">Debida diligencia aprobada</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {empresa?.razonSocial ?? "Tu empresa"} ya cuenta con una evaluación APTA en el registro oficial.
                La documentación se completará en la siguiente etapa.
              </p>
              {estadoExterno?.fechaVencimiento ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Vigencia hasta {dateUtils.format(estadoExterno.fechaVencimiento)}.
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : !expediente ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div className="max-w-lg">
              <h2 className="text-base font-semibold text-foreground">Aún no has iniciado tu debida diligencia</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {empresa
                  ? "Completa el formulario de 4 pasos para que Logística y Comunicaciones evalúen a tu empresa. Puedes guardar borradores y continuar después."
                  : "Tu cuenta no está vinculada a una empresa. Actualiza tus datos en el perfil para iniciar la debida diligencia."}
              </p>
            </div>
            <Button asChild className="gap-2">
              <Link href={empresa ? DD_RUTAS.FORMULARIO : "/dashboard/perfil"}>
                <span>{empresa ? "Comenzar debida diligencia" : "Completar mi perfil"}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {esOtroEvento ? (
            <Alert className="border-primary/30 bg-primary/5 lg:col-span-3">
              <AlertCircle className="h-4 w-4 text-primary" />
              <AlertDescription>
                Tu debida diligencia vigente corresponde a{" "}
                <strong className="text-foreground">{expediente.evento.nombre}</strong>.
                El evento activo es{" "}
                <strong className="text-foreground">
                  {session?.eventoNombre ?? "otro evento"}
                </strong>
                .
                {puedeRegularizarDeclaracionVigencia ? (
                  <span className="mt-3 block">
                    <Button asChild size="sm" className="gap-1.5 text-xs">
                      <Link
                        href={`${DD_RUTAS.REGULARIZAR_VIGENCIA}?expedienteId=${expediente.id}`}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Subir Declaración de vigencia de información</span>
                      </Link>
                    </Button>
                  </span>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}
          {!esOtroEvento && puedeRegularizarDeclaracionVigencia ? (
            <Alert className="border-warning/30 bg-warning/5 lg:col-span-3">
              <AlertCircle className="h-4 w-4 text-warning" />
              <AlertDescription>
                Tu DD está aprobada, pero falta cargar o corregir la Declaración jurada de vigencia de información.
                La vigencia original no cambia.
                <span className="mt-3 block">
                  <Button asChild size="sm" className="gap-1.5 text-xs">
                    <Link
                      href={`${DD_RUTAS.REGULARIZAR_VIGENCIA}?expedienteId=${expediente.id}`}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Subir Declaración de vigencia de información</span>
                    </Link>
                  </Button>
                </span>
              </AlertDescription>
            </Alert>
          ) : null}
          {ddVencida ? (
            <Card className="border-warning/50 bg-warning/5 lg:col-span-3">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">Tu debida diligencia venció</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      La fecha de cese fue el {dateUtils.format(expediente.fechaVencimiento)}. Inicia una nueva
                      evaluación para volver a acreditar a tu empresa.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0 gap-1.5 text-xs"
                  disabled={iniciandoNueva}
                  onClick={() => void iniciarNueva()}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${iniciandoNueva ? "animate-spin" : ""}`} />
                  <span>Iniciar nueva DD</span>
                </Button>
              </CardContent>
            </Card>
          ) : null}
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardHeader className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle><span className="text-base font-bold text-primary">Estado de la evaluación</span></CardTitle>
                    <DdEstadoBadge estado={expediente.estado} cerradaSinRespuesta={cerradaSinRespuesta} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Expediente {expediente.codigo} · {expediente.evento.nombre}
                  </p>
                </div>
                    <DdVigenciaBadge
                      estado={expediente.estado}
                      fechaVencimiento={expediente.fechaVencimiento}
                      fechaAprobacion={expediente.fechaAprobacion}
                    />
              </CardHeader>
              <CardContent className="pt-5">
                <ol className="relative space-y-5">
                  <span aria-hidden="true" className="absolute top-2 bottom-2 left-[11px] w-px bg-border" />
                  {hitos.map((hito) => (
                    <li key={hito.titulo} className="relative flex gap-3">
                      <span
                        className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                          hito.estado === DD_HITO_ESTADOS.COMPLETADO
                            ? "border-success bg-success text-success-foreground"
                            : hito.estado === DD_HITO_ESTADOS.ACTIVO
                              ? "border-primary bg-primary text-primary-foreground"
                              : hito.estado === DD_HITO_ESTADOS.ALERTA
                                ? "border-warning bg-warning/15 text-warning"
                                : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        {hito.estado === DD_HITO_ESTADOS.COMPLETADO ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : hito.estado === DD_HITO_ESTADOS.ACTIVO ? (
                          <Clock className="h-3.5 w-3.5" />
                        ) : hito.estado === DD_HITO_ESTADOS.ALERTA ? (
                          <AlertCircle className="h-3.5 w-3.5" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <p className="text-xs font-semibold text-foreground">{hito.titulo}</p>
                          {hito.fecha ? (
                            <span className="text-[11px] text-muted-foreground">{dateUtils.format(hito.fecha)}</span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{hito.detalle}</p>
                      </div>
                    </li>
                  ))}
                </ol>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  {editable ? (
                    <Button asChild size="sm" className="gap-1.5 text-xs">
                      <Link href={DD_RUTAS.FORMULARIO}>
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>
                          {respondeALegal
                            ? "Responder a Legal"
                            : expediente.estado === DD_ESTADOS.OBSERVADA
                              ? "Corregir y solicitar nueva evaluación"
                              : "Continuar formulario"}
                        </span>
                      </Link>
                    </Button>
                  ) : null}
                  {puedeIniciarNueva ? (
                    <Button
                      type="button"
                      size="sm"
                      className="gap-1.5 text-xs"
                      disabled={iniciandoNueva}
                      onClick={() => void iniciarNueva()}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${iniciandoNueva ? "animate-spin" : ""}`} />
                      <span>{expediente.estado === DD_ESTADOS.APROBADA ? "Renovar debida diligencia" : "Iniciar nueva debida diligencia"}</span>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs"
                    disabled={expediente.documentos.length === 0}
                    onClick={() => setDocumentosOpen(true)}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Ver documentos enviados</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs"
                    onClick={() => setHistorialOpen(true)}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>Ver historial</span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {observacionesAbiertas.length > 0 && !cerrada ? (
              <Card>
                <CardHeader className="border-b border-border pb-4">
                  <CardTitle>
                    <span className="text-base font-bold text-primary">
                      {respondeALegal ? "Comentarios de Legal" : "Observaciones"} ({observacionesAgrupadas.length})
                    </span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {respondeALegal
                      ? "Legal requiere información adicional. Responde a sus comentarios y adjunta los documentos solicitados. No hay plazo de respuesta."
                      : documentosObservadosCount > 0 || vinculosObservadosCount > 0
                      ? `Corrige ${documentosObservadosCount} documento(s) y ${vinculosObservadosCount} vínculo(s) observado(s), y vuelve a enviar tu expediente.`
                      : "Revisa las observaciones y vuelve a enviar tu expediente."}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  {observacionesAgrupadas.map((observacion) => (
                    <div key={observacion.id} className="rounded-lg border border-warning/40 border-l-[3px] border-l-warning bg-warning/5 p-3">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="font-semibold text-warning">{DD_OBSERVACION_AREA_LABELS[observacion.area] ?? observacion.area}</span>
                        <span>·</span>
                        <span>{dateUtils.format(observacion.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-xs text-foreground">{observacion.texto}</p>
                      {observacion.documentos.length > 0 ? (
                        <div className="mt-1 text-[11px] text-muted-foreground">
                          <span className="font-semibold text-foreground">
                            Documento{observacion.documentos.length === 1 ? "" : "s"}:
                          </span>{" "}
                          {observacion.documentos.map((documento) => documento.titulo).join(", ")}
                        </div>
                      ) : null}
                      {observacion.vinculos.length > 0 ? (
                        <div className="mt-1 text-[11px] text-muted-foreground">
                          <span className="font-semibold text-foreground">
                            Vínculo{observacion.vinculos.length === 1 ? "" : "s"}:
                          </span>{" "}
                          {observacion.vinculos.join(", ")}
                        </div>
                      ) : null}
                      <Button asChild variant="link" size="sm" className="mt-1 h-auto p-0 text-[11px] text-primary">
                        <Link href={DD_RUTAS.FORMULARIO}>
                          {respondeALegal
                            ? "Responder a Legal"
                            : observacion.documentos.length === 0 && observacion.vinculos.length > 0
                            ? "Corregir vínculos"
                            : observacion.documentos.length === 1
                              ? "Corregir documento"
                              : "Corregir documentos"}
                        </Link>
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}

            {cerrada ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  <span className="block text-xs font-semibold">
                    {cerradaSinRespuesta ? "Debida diligencia cerrada sin respuesta" : "Debida diligencia rechazada"}
                  </span>
                  <span className="text-xs">
                    {(expediente.decisionLegal === DD_ACCIONES_LEGAL.RECHAZAR
                      ? expediente.motivoLegal
                      : expediente.motivoRechazo) ?? "La debida diligencia fue declarada NO APTO."}
                  </span>
                </AlertDescription>
              </Alert>
            ) : null}

            {expediente.informeLegalUrl && expediente.estado !== DD_ESTADOS.EN_LEGAL ? (
              <Card>
                <CardHeader className="border-b border-border pb-4">
                  <CardTitle>
                    <span className="text-base font-bold text-primary">Informe legal</span>
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Documento emitido por el área Legal.
                  </p>
                </CardHeader>
                <CardContent className="space-y-3 pt-4">
                  <div className="flex items-start gap-2">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        {expediente.informeLegalNombre ?? "Informe legal"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {expediente.legalRevisor ? `Revisado por ${expediente.legalRevisor}` : ""}
                        {expediente.fechaLegal ? ` · ${dateUtils.formatDateTime(expediente.fechaLegal)}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 gap-1.5 text-xs"
                      onClick={() =>
                        setPreviewDocumento({
                          url: expediente.informeLegalUrl as string,
                          nombre: expediente.informeLegalNombre ?? "Informe legal",
                        })
                      }
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Ver informe legal</span>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                      <a href={expediente.informeLegalUrl} download={expediente.informeLegalNombre ?? undefined}>
                        <span>Descargar</span>
                      </a>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader className="border-b border-border pb-3">
                <CardTitle><span className="text-sm font-bold text-primary">Vigencia</span></CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-4">
                {expediente.estado === DD_ESTADOS.APROBADA ? (
                  <>
                    <p className="text-xs text-muted-foreground">
                      Fecha de cese:{" "}
                      <strong className="text-foreground">{dateUtils.format(expediente.fechaVencimiento)}</strong>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      La evaluación tiene una vigencia de {DD_VIGENCIA_MESES} meses desde su aprobación.
                    </p>
                <DdVigenciaBadge
                  estado={expediente.estado}
                  fechaVencimiento={expediente.fechaVencimiento}
                  fechaAprobacion={expediente.fechaAprobacion}
                />
                    <Progress className="mt-2 h-1.5" value={vigencia?.porcentaje ?? 0} />
                    <p className="text-[11px] text-muted-foreground">
                      {vigencia ? `${vigencia.transcurridos.toFixed(1)} de ${DD_VIGENCIA_MESES} meses transcurridos.` : `Debe renovarse cada ${DD_VIGENCIA_MESES} meses.`}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    La vigencia de {DD_VIGENCIA_MESES} meses se activa cuando Logística aprueba el expediente.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-border pb-3">
                <CardTitle><span className="text-sm font-bold text-primary">¿Puedo reservar?</span></CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Puede reservar un stand, pero no avanzará en las aprobaciones hasta que la debida diligencia quede aprobada.
                </p>
                <Button asChild variant="outline" size="sm" className="w-full gap-1.5 text-xs">
                  <Link href="/mapa">
                    <MapIcon className="h-3.5 w-3.5" />
                    <span>Ir al plano de stands</span>
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-border pb-3">
                <CardTitle><span className="text-sm font-bold text-primary">Contacto</span></CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                <p className="flex items-start gap-2 text-xs text-muted-foreground">
                  <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="break-all">{expediente.emailRepresentante ?? empresa?.representanteCorreo ?? "No declarado"}</span>
                </p>
                <Button asChild variant="outline" size="sm" className="w-full text-xs">
                  <Link href="/dashboard/perfil">Actualizar correo</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <DdHistorialDialog
        expedienteId={expediente?.id ?? null}
        open={historialOpen}
        onOpenChange={setHistorialOpen}
      />

      <Dialog open={documentosOpen} onOpenChange={setDocumentosOpen}>
        <DialogContent className="max-h-[85vh] w-[calc(100vw-2rem)] overflow-hidden sm:max-w-2xl">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base font-semibold">Documentos enviados</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 overflow-auto">
            <Table className="w-full table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[52%] text-[10px] uppercase tracking-wide">Documento</TableHead>
                  <TableHead className="w-[16%] text-[10px] uppercase tracking-wide">Estado</TableHead>
                  <TableHead className="w-[32%] text-right text-[10px] uppercase tracking-wide">Archivo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expediente?.documentos.map((documento) => (
                  <TableRow key={documento.id}>
                    <TableCell className="min-w-0 whitespace-normal align-top text-xs">
                      <span className="block break-words font-medium text-foreground">
                        {DD_DOCUMENTOS_REQUERIDOS.find((d) => d.tipo === documento.tipo)?.titulo ?? documento.tipo}
                      </span>
                      <span
                        className="block max-w-full truncate text-[11px] text-muted-foreground"
                        title={documento.nombre}
                      >
                        {documento.nombre}
                      </span>
                      {documento.versiones.length > 1 ? (
                        <details className="mt-1 min-w-0">
                          <summary className="cursor-pointer text-[10px] font-semibold text-primary">
                            Versiones ({documento.versiones.length})
                          </summary>
                          <ul className="mt-1 space-y-0.5">
                            {documento.versiones.map((version) => (
                              <li key={version.id} className="min-w-0">
                                <Button
                                  type="button"
                                  variant="link"
                                  size="sm"
                                  className="h-auto w-full max-w-full justify-start truncate p-0 text-left text-[10px]"
                                  title={`v${version.version} · ${version.nombre}`}
                                  onClick={() =>
                                    setPreviewDocumento({
                                      url: version.url,
                                      nombre: version.nombre,
                                    })
                                  }
                                >
                                  v{version.version} · {version.nombre}
                                </Button>
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </TableCell>
                    <TableCell className="align-top">
                      <DdDocumentoBadge estado={documento.estado} />
                    </TableCell>
                    <TableCell className="text-right align-top">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 text-[11px]"
                        onClick={() => {
                          setDocumentosOpen(false);
                          setPreviewDocumento(documento);
                        }}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Ver</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>

      <DdDocumentoPreviewDialog documento={previewDocumento} onClose={() => setPreviewDocumento(null)} />
    </PaginaDashboard>
  );
}
