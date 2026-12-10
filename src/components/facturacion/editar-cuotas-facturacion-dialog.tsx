"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Badge,
  Button,
  Input,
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
import { ArrowLeft, CalendarDays, Equal, Eye, FileText, History, Info, Layers, Loader2, Lock, Plus, Save, Trash2, Upload, Wallet, X } from "lucide-react";
import { toast } from "sonner";
import { facturacionService } from "@/lib/client/api/services/facturacion-service";
import { uploadService } from "@/lib/client/api/services/upload-service";
import { dateUtils } from "@/lib/shared/utils/date";
import { etiquetaMoneda, formatearMonto, monedaContratoDesdeSimbolo } from "@/lib/shared/utils/moneda";
import { redondear2 } from "@/lib/shared/utils/importes";
import { cambiosCronograma, mismoCronograma, validarCronogramaNuevo, type CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";
import {
  ADENDA_CUOTAS_ACCEPT,
  ADENDA_CUOTAS_EXTENSIONES,
  BLOQUEOS_CUOTA_EDICION_LABELS,
  CUOTAS_PORCENTAJE_PASO,
  CUOTAS_PORCENTAJE_TOTAL,
  ESTADO_CUOTA_LABELS,
  MAX_ADENDAS_EDICION_CUOTAS,
  MAX_CUOTAS_PERSONALIZADAS,
  MAX_MOTIVO_EDICION_CUOTAS,
  MIN_ADENDAS_EDICION_CUOTAS,
  MIN_MOTIVO_EDICION_CUOTAS,
  TIPOS_DOCUMENTO_EDICION_CUOTAS,
  TIPOS_DOCUMENTO_EDICION_CUOTAS_LABELS,
  UPLOAD_MAX_BYTES,
} from "@/lib/shared/constants";
import {
  agregarCuota,
  cambiarFecha,
  cambiarMonto,
  cambiarPorcentaje,
  fechaMinima,
  filasDesdeCuotas,
  quitarCuota,
  repartirIgual,
  resumenFilas,
  type FilaCronograma,
} from "@/components/facturacion/editar-cuotas-logica";
import type { CuotaVersionDTO, EdicionCuotasResponseDTO, VersionCuotasDTO } from "@/types/dto/facturacion";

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

/* Mismo estilo de pestanas que el panel de detalle de solicitudes. */
const CLASE_PESTANA =
  "group relative flex h-auto min-w-0 items-center justify-center gap-1.5 rounded-none border-b-2 border-transparent bg-transparent px-1.5 pt-2.5 pb-2 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:text-primary data-[state=active]:shadow-none";
const CLASE_CONTADOR =
  "inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-semibold tabular-nums leading-none text-foreground ring-1 ring-border group-data-[state=active]:bg-primary group-data-[state=active]:text-primary-foreground group-data-[state=active]:ring-primary";

const ETIQUETA_ADENDA = TIPOS_DOCUMENTO_EDICION_CUOTAS_LABELS[TIPOS_DOCUMENTO_EDICION_CUOTAS.ADENDA];

function aCronograma(filas: FilaCronograma[]): CuotaCronograma[] {
  return filas.map((f, i) => ({ numero: i + 1, monto: redondear2(Number(f.monto)), fechaVencimiento: f.fecha || null }));
}

function extensionPermitida(nombre: string): boolean {
  const ext = nombre.slice(nombre.lastIndexOf(".")).toLowerCase();
  return (ADENDA_CUOTAS_EXTENSIONES as readonly string[]).includes(ext);
}

function Seccion({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{titulo}</h4>
        {extra}
      </div>
      {children}
    </section>
  );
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
  const resumen = resumenFilas(filas, datos?.total ?? 0);
  const cuadra = Math.abs(resumen.diferencia) < 0.005;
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

  /* Una cuota se puede quitar si no esta fija y ninguna fija va despues (quitarla renumeraria a la fija). */
  const ultimaFija = filas.reduce((ultima, f, i) => (f.bloqueo ? i : ultima), -1);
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

                    <Seccion
                      titulo={`Cronograma · ${filas.length} ${filas.length === 1 ? "cuota" : "cuotas"}`}
                      extra={editable ? (
                        <div className="flex gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1.5 rounded-full text-[11px]"
                            onClick={() => setFilas((actuales) => repartirIgual(actuales, datos.total, entero))}
                            title="Reparte lo que no está fijo en partes iguales entre las cuotas editables"
                          >
                            <Equal className="h-3 w-3" />
                            <span>Repartir igual</span>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 gap-1.5 rounded-full text-[11px]"
                            onClick={() => setFilas((actuales) => agregarCuota(actuales, datos.total, hoy, entero))}
                            disabled={filas.length >= MAX_CUOTAS_PERSONALIZADAS}
                          >
                            <Plus className="h-3 w-3" />
                            <span>Agregar cuota</span>
                          </Button>
                        </div>
                      ) : undefined}
                    >
                      <div className="space-y-2">
                        {filas.map((f, i) => {
                          const fija = !editable || f.bloqueo !== null;
                          const removible = editable && !f.bloqueo && i > ultimaFija && filas.length > 1;
                          return (
                            <div
                              key={f.clave}
                              className={`flex items-start gap-2 rounded-lg border border-border p-2.5 ${fija ? "bg-secondary/60" : "bg-secondary/30"}`}
                            >
                              <span className="mt-5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-card text-[11px] font-bold text-foreground">
                                {i + 1}
                              </span>
                              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-3">
                                <div className="space-y-1">
                                  <Label htmlFor={`fact-cuota-fecha-${f.clave}`} className="text-[10px] text-muted-foreground">
                                    <span>Fecha de vencimiento</span>
                                  </Label>
                                  <Input
                                    id={`fact-cuota-fecha-${f.clave}`}
                                    type="date"
                                    min={fija ? undefined : fechaMinima(filas, i, hoy)}
                                    className="h-8 text-xs"
                                    value={f.fecha}
                                    disabled={fija}
                                    onChange={(e) => setFilas((actuales) => cambiarFecha(actuales, i, e.target.value))}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label htmlFor={`fact-cuota-porcentaje-${f.clave}`} className="text-[10px] text-muted-foreground">
                                    <span>Porcentaje</span>
                                  </Label>
                                  <div className="flex items-center gap-1.5">
                                    <Input
                                      id={`fact-cuota-porcentaje-${f.clave}`}
                                      type="number"
                                      min={entero ? 1 : CUOTAS_PORCENTAJE_PASO}
                                      max={CUOTAS_PORCENTAJE_TOTAL}
                                      step={entero ? 1 : CUOTAS_PORCENTAJE_PASO}
                                      inputMode={entero ? "numeric" : "decimal"}
                                      className="h-8 text-xs"
                                      value={f.porcentaje}
                                      disabled={fija}
                                      onChange={(e) => setFilas((actuales) => cambiarPorcentaje(actuales, i, e.target.value, datos.total, entero))}
                                    />
                                    <span className="text-xs text-muted-foreground">%</span>
                                  </div>
                                </div>
                                <div className="space-y-1">
                                  <Label htmlFor={`fact-cuota-monto-${f.clave}`} className="text-[10px] text-muted-foreground">
                                    <span>Monto ({etiquetaMoneda(moneda)})</span>
                                  </Label>
                                  <Input
                                    id={`fact-cuota-monto-${f.clave}`}
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    inputMode="decimal"
                                    className="h-8 text-xs"
                                    value={f.monto}
                                    disabled={fija}
                                    readOnly={entero}
                                    title={entero ? "Se calcula del porcentaje" : undefined}
                                    onChange={(e) => setFilas((actuales) => cambiarMonto(actuales, i, e.target.value, datos.total))}
                                  />
                                </div>
                                <div className="text-[10px] text-muted-foreground sm:col-span-3">
                                  {f.bloqueo ? (
                                    <span className="inline-flex items-center gap-1 font-medium text-foreground">
                                      <Lock className="h-3 w-3" />
                                      <span>{BLOQUEOS_CUOTA_EDICION_LABELS[f.bloqueo]}: no se puede cambiar</span>
                                    </span>
                                  ) : (
                                    <span>{f.estado ? (ESTADO_CUOTA_LABELS[f.estado] ?? f.estado) : "Cuota nueva"}</span>
                                  )}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="mt-5 h-7 w-7 shrink-0 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                title={removible ? "Quitar cuota" : "Esta cuota no se puede quitar"}
                                disabled={!removible}
                                onClick={() => setFilas((actuales) => quitarCuota(actuales, i, datos.total))}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          );
                        })}
                      </div>

                      <div className="space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className={cuadra ? "font-medium text-success" : "font-medium text-warning"}>
                            Suma de porcentajes: {resumen.sumaPorcentajes}% de {CUOTAS_PORCENTAJE_TOTAL}%
                          </span>
                          {!resumen.completas && <span className="text-warning">Completa fecha y monto de cada cuota.</span>}
                        </div>
                        {entero && editable && (
                          <p className="text-muted-foreground">
                            Stands: el porcentaje de cada cuota es entero (el SIE no acepta decimales) y el monto se calcula solo; la última cuota recibe el saldo.
                          </p>
                        )}
                        <div className={cuadra ? "text-muted-foreground" : "font-medium text-warning"}>
                          Suma de montos: {monto(resumen.sumaMontos)} de {monto(datos.total)}
                          {!cuadra && <> · {resumen.diferencia > 0 ? "falta" : "sobra"} {monto(Math.abs(resumen.diferencia))}</>}
                        </div>
                      </div>
                      {cuotasCambiaron && errorCronograma && cuadra && (
                        <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">{errorCronograma}</p>
                      )}
                    </Seccion>

                    {editable && (
                      <>
                        <Seccion titulo={`${ETIQUETA_ADENDA} (${adendasListas.length})`}>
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
                        </Seccion>

                        <Seccion titulo="Motivo">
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
                        </Seccion>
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
                  <Seccion titulo="Cambios">
                    <ul className="list-disc space-y-1 pl-5 text-xs text-foreground">
                      {cambios.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                  </Seccion>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <CronogramaVersion titulo={`Actual (versión ${datos.versionVigente})`} cuotas={vigentes} monto={monto} />
                    <CronogramaVersion titulo={`Nueva (versión ${datos.versionVigente + 1})`} cuotas={nuevas} monto={monto} />
                  </div>
                  <Seccion titulo={`${ETIQUETA_ADENDA} (${adendasListas.length})`}>
                    <ListaAdendas documentos={adendasListas} />
                  </Seccion>
                  <Seccion titulo="Motivo">
                    <p className="text-xs text-foreground">{motivo.trim()}</p>
                  </Seccion>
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

/** Un cambio del historial: versiones, motivo, adendas y cronogramas antes/despues. */
function TarjetaVersion({ version: v, monto }: { version: VersionCuotasDTO; monto: (valor: number) => string }) {
  return (
    <div className="space-y-3 rounded-lg border border-border p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-foreground">
          <History className="h-3.5 w-3.5 text-muted-foreground" />
          <span>Versión {v.version} → {v.versionNueva}</span>
        </span>
        <span className="text-[11px] text-muted-foreground">
          {dateUtils.formatDateTime(v.createdAt)}{v.createdBy ? ` · ${v.createdBy}` : ""}
        </span>
      </div>
      <p><span className="font-medium">Motivo:</span> {v.motivo}</p>
      {v.cambios.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
          {v.cambios.map((c) => <li key={c}>{c}</li>)}
        </ul>
      )}
      {v.documentos.length > 0 && <ListaAdendas documentos={v.documentos} />}
      <div className="grid gap-2 sm:grid-cols-2">
        <CronogramaVersion titulo={`Versión ${v.version} (anterior)`} cuotas={v.cuotasAnteriores} monto={monto} />
        <CronogramaVersion titulo={`Versión ${v.versionNueva}`} cuotas={v.cuotasNuevas} monto={monto} />
      </div>
    </div>
  );
}

/** Adendas con enlace para abrirlas. */
function ListaAdendas({ documentos }: { documentos: Array<{ nombre: string; url: string }> }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
      {documentos.map((d) => (
        <li key={d.url} className="flex items-center gap-2.5 px-3 py-1.5">
          <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
          <a href={d.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-xs font-medium text-foreground hover:text-primary hover:underline" title={d.nombre}>
            {d.nombre}
          </a>
          <span className="text-[10px] text-muted-foreground">{ETIQUETA_ADENDA}</span>
        </li>
      ))}
    </ul>
  );
}

/** Tabla compacta de un cronograma (para comparar versiones). */
function CronogramaVersion({ titulo, cuotas, monto }: { titulo: string; cuotas: CuotaVersionDTO[]; monto: (valor: number) => string }) {
  return (
    <div className="rounded-lg bg-secondary/60 p-2.5">
      <p className="mb-1 text-[11px] font-semibold text-foreground">{titulo}</p>
      <ul className="space-y-0.5 text-[11px] text-muted-foreground">
        {[...cuotas].sort((a, b) => a.numero - b.numero).map((c) => (
          <li key={c.numero} className="flex justify-between gap-2">
            <span>{c.numero}) {c.fechaVencimiento ? dateUtils.format(c.fechaVencimiento) : "—"}</span>
            <span className="font-mono">{monto(c.monto)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
