"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { ArrowLeft, CalendarDays, Eye, FileText, History, Info, Layers, Loader2, Lock, Save, Upload, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { facturacionService } from "@/lib/client/api/services/facturacion-service";
import { uploadService } from "@/lib/client/api/services/upload-service";
import { dateUtils } from "@/lib/shared/utils/date";
import { formatearMonto, monedaContratoDesdeSimbolo } from "@/lib/shared/utils/moneda";
import { redondear2 } from "@/lib/shared/utils/importes";
import { cambiosCronograma, mismoCronograma, validarCronogramaNuevo, type CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";
import {
  ADENDA_CUOTAS_ACCEPT,
  ADENDA_CUOTAS_EXTENSIONES,
  MAX_ADENDAS_EDICION_CUOTAS,
  MAX_MOTIVO_EDICION_CUOTAS,
  MIN_ADENDAS_EDICION_CUOTAS,
  MIN_MOTIVO_EDICION_CUOTAS,
  UPLOAD_MAX_BYTES,
} from "@/lib/shared/constants";
import {
  CLASE_CONTADOR,
  CLASE_PESTANA,
  CronogramaEditor,
  CronogramaVersion,
  ETIQUETA_ADENDA,
  ListaAdendas,
  SeccionPanel,
  TarjetaVersion,
  aCronograma,
} from "@/components/facturacion/cronograma-cuotas";
import { filasDesdeCuotas, type FilaCronograma } from "@/components/facturacion/editar-cuotas-logica";
import type { EdicionCuotasResponseDTO } from "@/types/dto/facturacion";

/** Fila de la bandeja que abre el editor. */
export interface FilaEdicionCuotas {
  id: string;
  standCode: string;
  empresa: string | null;
  montoTotal: number;
  moneda: string;
}

interface Props {
  /** Facturacion a editar; `null` = panel cerrado. */
  fila: FilaEdicionCuotas | null;
  onOpenChange: (open: boolean) => void;
  /** Se invoca tras guardar, para refrescar la bandeja. */
  onGuardado?: () => void;
}

/** Adenda ya subida (o subiendose) que acompana el cambio. */
interface AdendaSubida {
  clave: string;
  nombre: string;
  url: string | null;
}

const PASOS = { EDITAR: "editar", CONFIRMAR: "confirmar" } as const;
type Paso = (typeof PASOS)[keyof typeof PASOS];

const PESTANAS = { CUOTAS: "cuotas", HISTORIAL: "historial" } as const;

function extensionPermitida(nombre: string): boolean {
  const ext = nombre.slice(nombre.lastIndexOf(".")).toLowerCase();
  return (ADENDA_CUOTAS_EXTENSIONES as readonly string[]).includes(ext);
}

/**
 * Lapiz de las bandejas de Facturacion de stands regulares y de stands y auspicios, en panel lateral: cronograma de cuotas (montos, fechas,
 * agregar o quitar) sustentado con al menos una adenda y un motivo. Las cuotas pagadas, facturadas o con factura
 * solicitada quedan fijas. Cada cambio guarda la version anterior (pestana Historial e historial de la solicitud).
 */
export function EditarCuotasFacturacionDialog({ fila, onOpenChange, onGuardado }: Props) {
  const [datos, setDatos] = useState<EdicionCuotasResponseDTO | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filas, setFilas] = useState<FilaCronograma[]>([]);
  const [adendas, setAdendas] = useState<AdendaSubida[]>([]);
  const [motivo, setMotivo] = useState("");
  const [paso, setPaso] = useState<Paso>(PASOS.EDITAR);
  const [guardando, setGuardando] = useState(false);
  const inputArchivo = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async (f: FilaEdicionCuotas) => {
    setCargando(true);
    setError(null);
    setDatos(null);
    setPaso(PASOS.EDITAR);
    setMotivo("");
    setAdendas([]);
    try {
      const respuesta = await facturacionService.obtenerEdicionCuotas(f.id);
      setDatos(respuesta);
      setFilas(filasDesdeCuotas(respuesta.cuotas, respuesta.total));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el cronograma de cuotas");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (!fila) return;
    /* Se difiere al siguiente tick: el panel se monta antes de lanzar la consulta. */
    const t = setTimeout(() => { void cargar(fila); }, 0);
    return () => clearTimeout(t);
  }, [fila, cargar]);

  const vigentes = useMemo<CuotaCronograma[]>(
    () => (datos?.cuotas ?? []).map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: c.fechaVencimiento })),
    [datos],
  );
  const nuevas = useMemo(() => aCronograma(filas), [filas]);
  const cuotasCambiaron = datos !== null && !mismoCronograma(vigentes, nuevas);
  /* Datos antiguos: cuotas que no suman el total de la facturacion (positivo = falta). Se avisa; no se adivina cual vale. */
  const descuadreVigente = datos ? redondear2(datos.total - vigentes.reduce((s, c) => s + c.monto, 0)) : 0;
  const hoy = dateUtils.todayLimaInputValue();

  const errorCronograma = useMemo(() => {
    if (!datos || !cuotasCambiaron) return null;
    return validarCronogramaNuevo({
      vigentes: datos.cuotas.map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: c.fechaVencimiento, bloqueo: c.bloqueo })),
      nuevas,
      total: datos.total,
      hoy,
    });
  }, [datos, cuotasCambiaron, nuevas, hoy]);

  const adendasListas = adendas.filter((a): a is AdendaSubida & { url: string } => a.url !== null);
  const subiendo = adendas.some((a) => a.url === null);
  const motivoValido = motivo.trim().length >= MIN_MOTIVO_EDICION_CUOTAS;
  const adendasValidas = adendasListas.length >= MIN_ADENDAS_EDICION_CUOTAS && !subiendo;
  const puedeContinuar = cuotasCambiaron && !errorCronograma && motivoValido && adendasValidas;
  const cambios = useMemo(() => (cuotasCambiaron ? cambiosCronograma(vigentes, nuevas) : []), [cuotasCambiaron, vigentes, nuevas]);

  /* Lo que falta para poder continuar, en el orden en que se llena el formulario. */
  const pendiente = !cuotasCambiaron
    ? "Modifica al menos una cuota."
    : errorCronograma
      ? null
      : adendasListas.length < MIN_ADENDAS_EDICION_CUOTAS
        ? `Sube al menos ${MIN_ADENDAS_EDICION_CUOTAS} ${ETIQUETA_ADENDA.toLowerCase()}.`
        : !motivoValido
          ? "Indica el motivo del cambio."
          : null;

  const editable = datos?.editable ?? false;
  /* Stands regulares: porcentajes enteros (el SIE no acepta decimales); auspicios: por monto. */
  const entero = datos?.porcentajeEntero ?? false;


  const subirAdendas = async (archivos: FileList | null) => {
    if (!archivos || archivos.length === 0) return;
    const disponibles = MAX_ADENDAS_EDICION_CUOTAS - adendas.length;
    const lista = Array.from(archivos).slice(0, Math.max(disponibles, 0));
    if (archivos.length > lista.length) toast.error(`Máximo ${MAX_ADENDAS_EDICION_CUOTAS} adendas por cambio`);
    for (const archivo of lista) {
      if (!extensionPermitida(archivo.name)) {
        toast.error(`${archivo.name}: formato no permitido (${ADENDA_CUOTAS_EXTENSIONES.join(", ")})`);
        continue;
      }
      if (archivo.size > UPLOAD_MAX_BYTES) {
        toast.error(`${archivo.name}: supera ${UPLOAD_MAX_BYTES / 1024 / 1024} MB`);
        continue;
      }
      const clave = `a-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setAdendas((actuales) => [...actuales, { clave, nombre: archivo.name, url: null }]);
      try {
        const url = await uploadService.subir(archivo);
        setAdendas((actuales) => actuales.map((a) => (a.clave === clave ? { ...a, url } : a)));
      } catch (e) {
        setAdendas((actuales) => actuales.filter((a) => a.clave !== clave));
        toast.error(e instanceof Error ? e.message : `No se pudo subir ${archivo.name}`);
      }
    }
  };

  const guardar = async () => {
    if (!datos) return;
    setGuardando(true);
    try {
      const resultado = await facturacionService.editarCuotas({
        facturacionId: datos.facturacionId,
        cuotas: nuevas.map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: c.fechaVencimiento ?? "" })),
        motivo: motivo.trim(),
        adendas: adendasListas.map((a) => ({ nombre: a.nombre, url: a.url })),
      });
      toast.success(`Cuotas actualizadas: ahora rige la versión ${resultado.versionVigente}`);
      onGuardado?.();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudieron guardar los cambios");
      setPaso(PASOS.EDITAR);
    } finally {
      setGuardando(false);
    }
  };

  /* Facturacion guarda el simbolo (`S/`, `US$`); el formato y la etiqueta esperan el codigo (PEN, USD). */
  const moneda = monedaContratoDesdeSimbolo(datos?.moneda ?? fila?.moneda);
  const monto = (valor: number) => formatearMonto(valor, moneda, { decimales: 2 });

  return (
    <Sheet open={fila !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-xl lg:max-w-2xl">
        {fila && (
          <>
            <SheetHeader className="shrink-0 space-y-2 border-b border-border px-5 pt-5 pb-4 pr-12 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary">{fila.standCode}</span>
                {datos && (
                  <Badge variant="outline" className="text-[10px]">
                    <span>Versión de cuotas {datos.versionVigente}{datos.versionVigente === 1 ? " · original" : ""}</span>
                  </Badge>
                )}
              </div>
              <SheetTitle className="text-base leading-snug"><span>{fila.empresa ?? "Editar cuotas"}</span></SheetTitle>
              <SheetDescription className="text-xs">
                <span>Cambia montos y fechas de las cuotas de facturación. El plan original de la solicitud no cambia.</span>
              </SheetDescription>
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Wallet className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{monto(datos?.total ?? fila.montoTotal)}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-foreground">
                  <Layers className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{datos ? `${datos.cuotas.length} ${datos.cuotas.length === 1 ? "cuota" : "cuotas"}` : "—"}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <History className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{datos ? `${datos.versiones.length} ${datos.versiones.length === 1 ? "cambio" : "cambios"}` : "—"}</span>
                </div>
              </div>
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
                    {editable && descuadreVigente !== 0 && (
                      <p className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          Las cuotas vigentes suman {monto(redondear2(datos.total - descuadreVigente))} y el total de la facturación es{" "}
                          {monto(datos.total)}. Para guardar, las cuotas deben sumar el total: revisa los montos antes de confirmar.
                        </span>
                      </p>
                    )}

                    <CronogramaEditor
                      filas={filas}
                      onCambiar={setFilas}
                      total={datos.total}
                      moneda={moneda}
                      editable={editable}
                      entero={entero}
                      hoy={hoy}
                      error={cuotasCambiaron ? errorCronograma : null}
                      idPrefijo="fact-cuota"
                      monto={monto}
                    />

                    {editable && (
                      <>
                        <SeccionPanel titulo={`${ETIQUETA_ADENDA} (${adendasListas.length})`}>
                          <p className="text-[11px] text-muted-foreground">
                            Obligatorio: sube la {ETIQUETA_ADENDA.toLowerCase()} firmada que sustenta el cambio (mínimo {MIN_ADENDAS_EDICION_CUOTAS}).
                          </p>
                          {adendas.length > 0 && (
                            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                              {adendas.map((a) => (
                                <li key={a.clave} className="flex items-center gap-2.5 px-3 py-2">
                                  <FileText className="h-4 w-4 shrink-0 text-primary" />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs font-medium text-foreground" title={a.nombre}>{a.nombre}</p>
                                    <span className="text-[10px] text-muted-foreground">{ETIQUETA_ADENDA}</span>
                                  </div>
                                  {a.url === null ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                                  ) : (
                                    <>
                                      <Button asChild variant="ghost" size="sm" className="h-7 w-7 shrink-0 p-0">
                                        <a href={a.url} target="_blank" rel="noreferrer" aria-label={`Abrir ${a.nombre}`}>
                                          <Eye className="h-3.5 w-3.5" />
                                        </a>
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 w-7 shrink-0 p-0 text-destructive/70 hover:text-destructive"
                                        onClick={() => setAdendas((actuales) => actuales.filter((x) => x.clave !== a.clave))}
                                        aria-label={`Quitar ${a.nombre}`}
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </Button>
                                    </>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                          <input
                            ref={inputArchivo}
                            type="file"
                            multiple
                            accept={ADENDA_CUOTAS_ACCEPT}
                            className="hidden"
                            onChange={(e) => { void subirAdendas(e.target.files); e.target.value = ""; }}
                          />
                          <button
                            type="button"
                            onClick={() => inputArchivo.current?.click()}
                            disabled={adendas.length >= MAX_ADENDAS_EDICION_CUOTAS}
                            className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border px-4 py-4 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Upload className="h-4 w-4" />
                            <span className="font-medium">Subir {ETIQUETA_ADENDA.toLowerCase()}</span>
                            <span className="text-[10px]">{ADENDA_CUOTAS_EXTENSIONES.join(", ")} · hasta {UPLOAD_MAX_BYTES / 1024 / 1024} MB</span>
                          </button>
                        </SeccionPanel>

                        <SeccionPanel titulo="Motivo">
                          <Label htmlFor="motivo-cuotas" className="sr-only">Motivo del cambio de cuotas</Label>
                          <Textarea
                            id="motivo-cuotas"
                            value={motivo}
                            onChange={(e) => setMotivo(e.target.value.slice(0, MAX_MOTIVO_EDICION_CUOTAS))}
                            rows={3}
                            className="text-xs"
                            placeholder="Ej.: la empresa pidió pasar la segunda cuota a marzo (adenda firmada el 05/12)"
                          />
                          <p className="text-right text-[10px] text-muted-foreground">{motivo.length}/{MAX_MOTIVO_EDICION_CUOTAS}</p>
                        </SeccionPanel>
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
                        {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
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
                  <SeccionPanel titulo={`${ETIQUETA_ADENDA} (${adendasListas.length})`}>
                    <ListaAdendas documentos={adendasListas} />
                  </SeccionPanel>
                  <SeccionPanel titulo="Motivo">
                    <p className="text-xs text-foreground">{motivo.trim()}</p>
                  </SeccionPanel>
                  <p className="flex gap-2 rounded-md bg-secondary/60 p-3 text-xs text-muted-foreground">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Facturación usará el cronograma nuevo (también al registrar en el SIE). El contrato y el plan original de la
                      solicitud no cambian; la versión actual queda en el historial con sus adendas.
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 gap-2 border-t border-border bg-background px-5 py-3">
                  <Button variant="outline" size="sm" className="flex-1 rounded-full" onClick={() => setPaso(PASOS.EDITAR)} disabled={guardando}>
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Volver</span>
                  </Button>
                  <Button size="sm" className="flex-1 rounded-full" onClick={() => { void guardar(); }} disabled={guardando}>
                    {guardando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>Confirmar y guardar</span>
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
