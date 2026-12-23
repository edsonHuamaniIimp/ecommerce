"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Badge,
  Button,
  Label,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@nrivera-iimp/ui-kit-iimp";
import { AlertTriangle, ArrowLeft, CalendarDays, History, Info, Layers, Loader2, Lock, Save, Wallet } from "lucide-react";
import { toast } from "sonner";
import {
  CLASE_CONTADOR,
  CLASE_PESTANA,
  CronogramaEditor,
  CronogramaVersion,
  SeccionPanel,
  TarjetaVersion,
  aCronograma,
} from "@/components/facturacion/cronograma-cuotas";
import { filasDesdeCuotas, type FilaCronograma } from "@/components/facturacion/editar-cuotas-logica";
import { solicitudesService } from "@/lib/client/api/services/solicitudes-service";
import { EDICION_CUOTAS_SOLICITUD_TEXTOS, MAX_MOTIVO_EDICION_CUOTAS, MIN_MOTIVO_EDICION_CUOTAS } from "@/lib/shared/constants";
import { codigoSolicitud } from "@/lib/shared/utils/codigo-solicitud";
import { dateUtils } from "@/lib/shared/utils/date";
import { cambiosCronograma, cronogramaConPorcentajesEnteros, mismoCronograma, validarCronogramaNuevo, type CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";
import { formatearMonto, monedaContratoDesdeSimbolo } from "@/lib/shared/utils/moneda";
import type { SolicitudDTO } from "@/types/dto/solicitudes/solicitudes-response.dto";
import type { EdicionCuotasSolicitudResponseDTO } from "@/types/dto/solicitudes/editar-cuotas-solicitud-response.dto";

interface Props {
  /** Solicitud a editar; `null` = panel cerrado. */
  solicitud: Pick<SolicitudDTO, "id" | "empresa" | "standCodes"> | null;
  onOpenChange: (open: boolean) => void;
  /** Se invoca tras guardar, para refrescar la bandeja (cuotas y contrato nuevos). */
  onGuardado?: () => void;
}

const PASOS = { EDITAR: "editar", CONFIRMAR: "confirmar" } as const;
type Paso = (typeof PASOS)[keyof typeof PASOS];

const PESTANAS = { CUOTAS: "cuotas", HISTORIAL: "historial" } as const;

/** La solicitud ya esta en Facturacion (sin movimientos): el cambio tambien reemplaza sus cuotas. */
function AvisoFacturacion() {
  return (
    <p className="flex gap-2 rounded-md border border-info/30 bg-info/10 p-3 text-xs text-foreground">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{EDICION_CUOTAS_SOLICITUD_TEXTOS.FACTURACION}</span>
    </p>
  );
}

/** Pabellones con montos exactos: se guardan, pero el SIE aun no los acepta. */
function AvisoSie() {
  return (
    <p className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{EDICION_CUOTAS_SOLICITUD_TEXTOS.SIE_SOLO_ENTEROS}</span>
    </p>
  );
}

/** Lo que pasa con el contrato (y Facturacion) al guardar, en el orden en que importa a quien edita. */
function AvisosContrato({
  contrato,
  actualizaFacturacion,
}: {
  contrato: EdicionCuotasSolicitudResponseDTO["contrato"];
  actualizaFacturacion: boolean;
}) {
  if (!contrato.regenera) {
    return (
      <div className="space-y-2">
        {actualizaFacturacion && <AvisoFacturacion />}
        <p className="flex gap-2 rounded-md bg-secondary/60 p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{EDICION_CUOTAS_SOLICITUD_TEXTOS.SIN_CONTRATO}</span>
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {actualizaFacturacion && <AvisoFacturacion />}
      <p className="flex gap-2 rounded-md bg-secondary/60 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{EDICION_CUOTAS_SOLICITUD_TEXTOS.REGENERA}</span>
      </p>
      {contrato.subidoComoArchivo && (
        <p className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{EDICION_CUOTAS_SOLICITUD_TEXTOS.CONTRATO_SUBIDO}</span>
        </p>
      )}
      {contrato.firmado && (
        <p className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {EDICION_CUOTAS_SOLICITUD_TEXTOS.FIRMA_ANTERIOR} {EDICION_CUOTAS_SOLICITUD_TEXTOS.ESPERAR_FIRMA}
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * "Editar cuotas" de la bandeja de Solicitudes (stands regulares y pabellones), en panel lateral: fechas y montos de las cuotas
 * antes de que apruebe el Asociado. No pide adenda ni cambia el estado. Al guardar se regenera el contrato con las
 * cuotas nuevas y, si estaba firmado, hay que firmarlo otra vez. Si ya esta en Facturacion sin movimientos, tambien se
 * reemplazan sus cuotas.
 */
export function EditarCuotasSolicitudDialog({ solicitud, onOpenChange, onGuardado }: Props) {
  const [datos, setDatos] = useState<EdicionCuotasSolicitudResponseDTO | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filas, setFilas] = useState<FilaCronograma[]>([]);
  const [motivo, setMotivo] = useState("");
  const [paso, setPaso] = useState<Paso>(PASOS.EDITAR);
  const [guardando, setGuardando] = useState(false);
  const solicitudId = solicitud?.id ?? null;

  const cargar = useCallback(async (id: string) => {
    setCargando(true);
    setError(null);
    setDatos(null);
    setPaso(PASOS.EDITAR);
    setMotivo("");
    try {
      const respuesta = await solicitudesService.obtenerEdicionCuotas(id);
      setDatos(respuesta);
      setFilas(filasDesdeCuotas(respuesta.cuotas, respuesta.total));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el cronograma de cuotas");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (!solicitudId) return;
    /* Se difiere al siguiente tick: el panel se monta antes de lanzar la consulta. */
    const t = setTimeout(() => { void cargar(solicitudId); }, 0);
    return () => clearTimeout(t);
  }, [solicitudId, cargar]);

  const vigentes = useMemo<CuotaCronograma[]>(
    () => (datos?.cuotas ?? []).map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: c.fechaVencimiento })),
    [datos],
  );
  const nuevas = useMemo(() => aCronograma(filas), [filas]);
  const cuotasCambiaron = datos !== null && !mismoCronograma(vigentes, nuevas);
  const hoy = dateUtils.todayLimaInputValue();
  const errorCronograma = useMemo(() => {
    if (!datos || !cuotasCambiaron) return null;
    return validarCronogramaNuevo({
      vigentes: vigentes.map((c) => ({ ...c, bloqueo: null })),
      nuevas,
      total: datos.total,
      hoy,
      porcentajeEntero: datos.porcentajeEntero,
    });
  }, [datos, cuotasCambiaron, vigentes, nuevas, hoy]);
  const cambios = useMemo(() => (cuotasCambiaron ? cambiosCronograma(vigentes, nuevas) : []), [cuotasCambiaron, vigentes, nuevas]);

  const avisarSie =
    datos !== null && cuotasCambiaron && !errorCronograma && !datos.porcentajeEntero && datos.sieExigePorcentajeEntero &&
    !cronogramaConPorcentajesEnteros(nuevas, datos.total);

  const motivoValido = motivo.trim().length >= MIN_MOTIVO_EDICION_CUOTAS;
  const puedeContinuar = cuotasCambiaron && !errorCronograma && motivoValido;
  /* Lo que falta para poder continuar, en el orden en que se llena el formulario. */
  const pendiente = !cuotasCambiaron
    ? "Modifica al menos una cuota."
    : errorCronograma
      ? null
      : !motivoValido
        ? "Indica el motivo del cambio."
        : null;
  const editable = datos?.editable ?? false;

  const guardar = async () => {
    if (!datos) return;
    setGuardando(true);
    try {
      const resultado = await solicitudesService.editarCuotas({
        solicitudId: datos.solicitudId,
        cuotas: nuevas.map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: c.fechaVencimiento ?? "" })),
        motivo: motivo.trim(),
      });
      const mensaje = resultado.requiereNuevaFirma
        ? "Cuotas actualizadas y contrato regenerado. Falta la nueva firma del cliente."
        : resultado.contratoRegenerado
          ? "Cuotas actualizadas y contrato regenerado."
          : "Cuotas actualizadas.";
      toast.success(
        resultado.facturacionActualizada ? `${mensaje} ${EDICION_CUOTAS_SOLICITUD_TEXTOS.FACTURACION_ACTUALIZADA}` : mensaje,
      );
      onGuardado?.();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudieron guardar los cambios");
      setPaso(PASOS.EDITAR);
    } finally {
      setGuardando(false);
    }
  };

  const moneda = monedaContratoDesdeSimbolo(datos?.moneda);
  const monto = (valor: number) => formatearMonto(valor, moneda, { decimales: 2 });

  return (
    /* Mientras se genera el contrato no se cierra: quien edita debe ver si termino bien. */
    <Sheet open={solicitud !== null} onOpenChange={(abierto) => { if (!guardando) onOpenChange(abierto); }}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-xl lg:max-w-2xl">
        {solicitud && (
          <>
            <SheetHeader className="shrink-0 space-y-2 border-b border-border px-5 pt-5 pb-4 pr-12 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary">
                  {codigoSolicitud(solicitud.id)}
                </span>
                {solicitud.standCodes.length > 0 && (
                  <span className="text-[11px] text-muted-foreground">Stand {solicitud.standCodes.join(", ")}</span>
                )}
                {datos && (
                  <Badge variant="outline" className="text-[10px]">
                    <span>Versión de cuotas {datos.versionVigente}{datos.versionVigente === 1 ? " · original" : ""}</span>
                  </Badge>
                )}
              </div>
              <SheetTitle className="text-base leading-snug">
                <span>{solicitud.empresa ?? EDICION_CUOTAS_SOLICITUD_TEXTOS.ACCION}</span>
              </SheetTitle>
              <SheetDescription className="text-xs">
                <span>{EDICION_CUOTAS_SOLICITUD_TEXTOS.DESCRIPCION}</span>
              </SheetDescription>
              {datos && (
                <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Wallet className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{monto(datos.total)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-foreground">
                    <Layers className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{datos.cuotas.length} {datos.cuotas.length === 1 ? "cuota" : "cuotas"}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <History className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{datos.versiones.length} {datos.versiones.length === 1 ? "cambio" : "cambios"}</span>
                  </div>
                </div>
              )}
            </SheetHeader>

            {cargando && (
              <div className="space-y-2 px-5 py-4">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-40 w-full" />
              </div>
            )}

            {error && (
              <div className="px-5 py-4">
                <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>
              </div>
            )}

            {datos && paso === PASOS.EDITAR && (
              <Tabs defaultValue={PESTANAS.CUOTAS} className="flex min-h-0 flex-1 flex-col">
                <div className="shrink-0 border-b border-border bg-background px-2 sm:px-3">
                  <TabsList className="grid h-auto w-full grid-cols-2 gap-0 rounded-none bg-transparent p-0">
                    <TabsTrigger value={PESTANAS.CUOTAS} className={CLASE_PESTANA}>
                      <CalendarDays className="h-4 w-4" />
                      <span>Cuotas</span>
                    </TabsTrigger>
                    <TabsTrigger value={PESTANAS.HISTORIAL} className={CLASE_PESTANA}>
                      <History className="h-4 w-4" />
                      <span>Historial</span>
                      <span className={CLASE_CONTADOR}>{datos.versiones.length}</span>
                    </TabsTrigger>
                  </TabsList>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                  <TabsContent value={PESTANAS.CUOTAS} className="mt-0 space-y-5">
                    {!editable && datos.motivoNoEditable && (
                      <p className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
                        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{datos.motivoNoEditable}</span>
                      </p>
                    )}
                    <CronogramaEditor
                      filas={filas}
                      onCambiar={setFilas}
                      total={datos.total}
                      moneda={moneda}
                      editable={editable}
                      entero={datos.porcentajeEntero}
                      hoy={hoy}
                      error={errorCronograma}
                      idPrefijo="sol-cuota"
                      monto={monto}
                    />
                    {editable && (
                      <>
                        <SeccionPanel titulo="Motivo">
                          <Label htmlFor="motivo-cuotas-solicitud" className="sr-only">Motivo del cambio de cuotas</Label>
                          <Textarea
                            id="motivo-cuotas-solicitud"
                            value={motivo}
                            onChange={(e) => setMotivo(e.target.value.slice(0, MAX_MOTIVO_EDICION_CUOTAS))}
                            rows={3}
                            className="text-xs"
                            placeholder="Ej.: la empresa pidió pasar la segunda cuota a marzo"
                          />
                          <p className="text-right text-[10px] text-muted-foreground">{motivo.length}/{MAX_MOTIVO_EDICION_CUOTAS}</p>
                        </SeccionPanel>
                        {avisarSie && <AvisoSie />}
                        <AvisosContrato contrato={datos.contrato} actualizaFacturacion={datos.actualizaFacturacion} />
                      </>
                    )}
                  </TabsContent>

                  <TabsContent value={PESTANAS.HISTORIAL} className="mt-0 space-y-3">
                    {datos.versiones.length === 0 ? (
                      <p className="flex items-center gap-2 rounded-md bg-secondary/60 p-3 text-xs text-muted-foreground">
                        <Info className="h-3.5 w-3.5" />
                        <span>Las cuotas no se han modificado: rige el cronograma original de la solicitud.</span>
                      </p>
                    ) : (
                      [...datos.versiones].reverse().map((v) => <TarjetaVersion key={v.id} version={v} monto={monto} />)
                    )}
                  </TabsContent>
                </div>

                {editable && (
                  <div className="shrink-0 space-y-2 border-t border-border bg-background px-5 py-3">
                    {pendiente && <p className="text-[11px] text-muted-foreground">{pendiente}</p>}
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1 rounded-full" onClick={() => onOpenChange(false)}>
                        Cancelar
                      </Button>
                      <Button size="sm" className="flex-1 rounded-full" disabled={!puedeContinuar} onClick={() => setPaso(PASOS.CONFIRMAR)}>
                        <span>Revisar cambios</span>
                      </Button>
                    </div>
                  </div>
                )}
              </Tabs>
            )}

            {datos && paso === PASOS.CONFIRMAR && (
              <>
                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
                  <SeccionPanel titulo="Cambios">
                    <ul className="list-disc space-y-1 pl-5 text-xs text-foreground">
                      {cambios.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                  </SeccionPanel>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <CronogramaVersion titulo={`Actual (versión ${datos.versionVigente})`} cuotas={vigentes} monto={monto} />
                    <CronogramaVersion titulo={`Nueva (versión ${datos.versionVigente + 1})`} cuotas={nuevas} monto={monto} />
                  </div>
                  <SeccionPanel titulo="Motivo">
                    <p className="text-xs text-foreground">{motivo.trim()}</p>
                  </SeccionPanel>
                  {avisarSie && <AvisoSie />}
                  <SeccionPanel titulo="Contrato">
                    <AvisosContrato contrato={datos.contrato} actualizaFacturacion={datos.actualizaFacturacion} />
                  </SeccionPanel>
                </div>
                <div className="flex shrink-0 gap-2 border-t border-border bg-background px-5 py-3">
                  <Button variant="outline" size="sm" className="flex-1 rounded-full" onClick={() => setPaso(PASOS.EDITAR)} disabled={guardando}>
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Volver</span>
                  </Button>
                  <Button size="sm" className="flex-1 rounded-full" onClick={() => { void guardar(); }} disabled={guardando}>
                    {guardando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{guardando && datos.contrato.regenera ? "Generando contrato…" : "Confirmar y guardar"}</span>
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
