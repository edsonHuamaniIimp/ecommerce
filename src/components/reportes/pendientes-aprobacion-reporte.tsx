"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Clock, FileSpreadsheet, Hourglass, Loader2, RefreshCw, UserRound, Wallet } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@nrivera-iimp/ui-kit-iimp";
import { StatsCard } from "@/components/dashboard/stats-card";
import { EJE, ESTILO_VIZ, GraficoCard, TooltipViz } from "@/components/facturacion/facturacion-estadisticas";
import { internalApi } from "@/lib/client/api/services/internal-api";
import { archivoUtils } from "@/lib/shared/utils/archivo";
import { numberUtils } from "@/lib/shared/utils/number";
import {
  ETAPAS_APROBACION_SOLICITUD,
  ETAPAS_APROBACION_SOLICITUD_LABELS,
  RESPONSABLES_ETAPA,
  RESPONSABLES_ETAPA_LABELS,
  SOLICITUDES_FILTRO_TIPO,
  SOLICITUDES_FILTRO_TIPO_LABELS,
  TRAMOS_DIAS_SIN_MOVIMIENTO,
  type EtapaAprobacionSolicitud,
} from "@/lib/shared/constants";
import type { PendientesAprobacionReporteDTO } from "@/types/dto/reportes";

/** Valor del selector que no filtra por tipo de solicitud. */
const TODOS_LOS_TIPOS = "todos";
/** Filas visibles en la tabla (el Excel trae todas). */
const MAX_FILAS_TABLA = 100;

const ETIQUETA_TRAMO = new Map<string, string>(TRAMOS_DIAS_SIN_MOVIMIENTO.map((t) => [t.tramo, t.etiqueta]));

function textoMontos(montos: Array<{ moneda: string; monto: number }>): string {
  return montos.length > 0 ? montos.map((m) => numberUtils.monto(m.monto, m.moneda, { decimales: 0 })).join(" · ") : "—";
}

/**
 * Reporte de solicitudes que aun no llegan a Facturacion: etapa del flujo de aprobacion,
 * quien debe actuar, monto en juego y dias sin movimiento.
 */
export function PendientesAprobacionReporte({ eventoId }: { eventoId: string | null | undefined }) {
  const [tipo, setTipo] = useState<string>(TODOS_LOS_TIPOS);
  const [datos, setDatos] = useState<PendientesAprobacionReporteDTO | null>(null);
  const [cargando, setCargando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [etapaFiltro, setEtapaFiltro] = useState<EtapaAprobacionSolicitud | null>(null);

  const query = useCallback(() => {
    const qs = new URLSearchParams();
    if (eventoId) qs.set("eventoId", eventoId);
    if (tipo !== TODOS_LOS_TIPOS) qs.set("tipo", tipo);
    return qs.toString();
  }, [eventoId, tipo]);

  const cargar = useCallback(async () => {
    if (!eventoId) return;
    setCargando(true);
    try {
      setDatos(await internalApi.get<PendientesAprobacionReporteDTO>(`/api/reportes/pendientes-aprobacion?${query()}`));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo cargar el reporte");
    } finally {
      setCargando(false);
    }
  }, [eventoId, query]);

  useEffect(() => {
    /* Fuera del ciclo del efecto (misma pauta que la pagina): evita setState sincrono en el efecto. */
    const timer = window.setTimeout(() => { void cargar(); }, 0);
    return () => window.clearTimeout(timer);
  }, [cargar]);

  const exportar = async () => {
    setExportando(true);
    try {
      const response = await fetch(`/api/reportes/exportar-pendientes-aprobacion?${query()}`, { credentials: "include" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message ?? `No se pudo generar el Excel (${response.status})`);
      }
      const blob = await response.blob();
      const nombre = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "pendientes-aprobacion.xlsx";
      archivoUtils.descargarBlob(blob, nombre);
      toast.success("Excel de pendientes de aprobación generado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo descargar el Excel");
    } finally {
      setExportando(false);
    }
  };

  const etapas = useMemo(
    () => (datos?.etapas ?? []).map((e) => ({ ...e, etiqueta: ETAPAS_APROBACION_SOLICITUD_LABELS[e.etapa] })),
    [datos],
  );
  const responsables = (datos?.responsables ?? []).map((r) => ({ ...r, etiqueta: RESPONSABLES_ETAPA_LABELS[r.responsable] }));
  const antiguedad = (datos?.antiguedad ?? []).map((a) => ({ ...a, etiqueta: ETIQUETA_TRAMO.get(a.tramo) ?? a.tramo }));
  const esperandoCliente = datos?.responsables.find((r) => r.responsable === RESPONSABLES_ETAPA.CLIENTE)?.solicitudes ?? 0;
  const estancadas = datos?.antiguedad.find((a) => a.tramo === "31+")?.solicitudes ?? 0;
  const filas = (datos?.filas ?? []).filter((f) => !etapaFiltro || f.etapa === etapaFiltro);

  return (
    <div className="fact-viz space-y-4">
      <style>{ESTILO_VIZ}</style>

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Antes de Facturación</p>
          <h2 className="mt-0.5 text-base font-semibold tracking-tight text-foreground">Pendientes de aprobación</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Solicitudes activas sin orden de pago: en qué etapa están y quién debe actuar.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={tipo} onValueChange={(valor) => { setTipo(valor); setEtapaFiltro(null); }}>
            <SelectTrigger className="h-8 w-[190px] text-xs" aria-label="Tipo de solicitud">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS_LOS_TIPOS}><span>Todos los tipos</span></SelectItem>
              {Object.values(SOLICITUDES_FILTRO_TIPO).map((t) => (
                <SelectItem key={t} value={t}><span>{SOLICITUDES_FILTRO_TIPO_LABELS[t]}</span></SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" className="h-8 w-8 p-0" title="Actualizar" aria-label="Actualizar" onClick={() => void cargar()} disabled={cargando}>
            <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} />
          </Button>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => void exportar()} disabled={exportando || !eventoId}>
            {exportando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span>{exportando ? "Generando..." : "Descargar Excel"}</span>
          </Button>
        </div>
      </div>

      {!eventoId ? (
        <p className="py-10 text-center text-xs text-muted-foreground">Selecciona un evento para ver el reporte.</p>
      ) : cargando && !datos ? (
        <div className="flex items-center justify-center gap-2 py-20 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Clasificando solicitudes…</span>
        </div>
      ) : datos ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatsCard title="Pendientes de aprobación" value={numberUtils.numero(datos.totalPendientes)} icon={<Hourglass className="h-4 w-4" />} footer={{ texto: "rechazadas aparte", destacado: numberUtils.numero(datos.totalRechazadas) }} />
            <StatsCard title="Monto en juego" value={textoMontos(datos.montos)} icon={<Wallet className="h-4 w-4" />} valueClassName="text-base tabular-nums" />
            <StatsCard title="Esperando al cliente" value={numberUtils.numero(esperandoCliente)} icon={<UserRound className="h-4 w-4" />} chip={{ texto: `${numberUtils.porcentaje(esperandoCliente, datos.totalPendientes)}% de las pendientes`, variante: "primary" }} />
            <StatsCard title="Más de 30 días sin movimiento" value={numberUtils.numero(estancadas)} icon={<Clock className="h-4 w-4" />} chip={{ texto: `${numberUtils.porcentaje(estancadas, datos.totalPendientes)}% de las pendientes`, variante: "primary" }} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <GraficoCard
              titulo="Solicitudes por etapa"
              descripcion="Clic en una barra para filtrar la tabla"
              cabeceras={["Etapa", "Solicitudes", "Monto en juego"]}
              filas={etapas.map((e) => [e.etiqueta, e.solicitudes, textoMontos(e.montos)])}
              vacio={etapas.length === 0}
            >
              <ResponsiveContainer width="100%" height={Math.max(220, etapas.length * 34 + 40)}>
                <BarChart data={etapas} layout="vertical" margin={{ left: 8, right: 28 }} accessibilityLayer>
                  <CartesianGrid horizontal={false} stroke="var(--viz-grid)" />
                  <XAxis type="number" allowDecimals={false} tick={EJE} stroke="var(--viz-axis)" />
                  <YAxis type="category" dataKey="etiqueta" width={190} tick={EJE} stroke="var(--viz-axis)" />
                  <Tooltip content={<TooltipViz formato={(v) => `${numberUtils.numero(v)} solicitudes`} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                  <Bar
                    dataKey="solicitudes"
                    name="Solicitudes"
                    fill="var(--viz-1)"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={24}
                    cursor="pointer"
                    label={{ position: "right", fontSize: 11, fill: "var(--viz-text)" }}
                    onClick={(item) => {
                      const fila = item as unknown as { etapa?: EtapaAprobacionSolicitud; payload?: { etapa?: EtapaAprobacionSolicitud } };
                      const etapa = fila.payload?.etapa ?? fila.etapa ?? null;
                      setEtapaFiltro((actual) => (actual === etapa ? null : etapa));
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </GraficoCard>

            <div className="grid gap-4">
              <GraficoCard
                titulo="Quién debe actuar"
                cabeceras={["Responsable", "Solicitudes", "%", "Monto en juego"]}
                filas={responsables.map((r) => [r.etiqueta, r.solicitudes, `${numberUtils.porcentaje(r.solicitudes, datos.totalPendientes)}%`, textoMontos(r.montos)])}
                vacio={responsables.length === 0}
              >
                <ResponsiveContainer width="100%" height={170}>
                  <BarChart data={responsables} margin={{ left: 0, right: 8, top: 16 }} accessibilityLayer>
                    <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                    <XAxis dataKey="etiqueta" tick={EJE} stroke="var(--viz-axis)" />
                    <YAxis allowDecimals={false} tick={EJE} stroke="var(--viz-axis)" width={32} />
                    <Tooltip content={<TooltipViz formato={(v) => `${numberUtils.numero(v)} solicitudes`} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                    <Bar dataKey="solicitudes" name="Solicitudes" fill="var(--viz-1)" radius={[4, 4, 0, 0]} maxBarSize={48} label={{ position: "top", fontSize: 11, fill: "var(--viz-text)" }} />
                  </BarChart>
                </ResponsiveContainer>
              </GraficoCard>

              <GraficoCard
                titulo="Días sin movimiento"
                descripcion="Desde la última actualización de la solicitud"
                cabeceras={["Tramo", "Solicitudes"]}
                filas={antiguedad.map((a) => [a.etiqueta, a.solicitudes])}
                vacio={antiguedad.every((a) => a.solicitudes === 0)}
              >
                <ResponsiveContainer width="100%" height={170}>
                  <BarChart data={antiguedad} margin={{ left: 0, right: 8, top: 16 }} accessibilityLayer>
                    <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                    <XAxis dataKey="etiqueta" tick={EJE} stroke="var(--viz-axis)" />
                    <YAxis allowDecimals={false} tick={EJE} stroke="var(--viz-axis)" width={32} />
                    <Tooltip content={<TooltipViz formato={(v) => `${numberUtils.numero(v)} solicitudes`} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                    <Bar dataKey="solicitudes" name="Solicitudes" fill="var(--viz-2)" radius={[4, 4, 0, 0]} maxBarSize={48} label={{ position: "top", fontSize: 11, fill: "var(--viz-text)" }} />
                  </BarChart>
                </ResponsiveContainer>
              </GraficoCard>
            </div>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {etapaFiltro ? ETAPAS_APROBACION_SOLICITUD_LABELS[etapaFiltro] : "Todas las solicitudes sin orden de pago"}
                  <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">
                    {filas.length} solicitud(es){filas.length > MAX_FILAS_TABLA ? ` · se muestran ${MAX_FILAS_TABLA}, el Excel trae todas` : ""}
                  </span>
                </span>
                {etapaFiltro && (
                  <Button type="button" variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => setEtapaFiltro(null)}>
                    Quitar filtro
                  </Button>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {filas.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">No hay solicitudes en esta etapa.</p>
              ) : (
                <div className="max-h-[480px] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Etapa</TableHead>
                        <TableHead className="text-xs">Debe actuar</TableHead>
                        <TableHead className="text-xs">Empresa</TableHead>
                        <TableHead className="text-xs">RUC</TableHead>
                        <TableHead className="text-xs">Stand(s)</TableHead>
                        <TableHead className="text-right text-xs">Monto</TableHead>
                        <TableHead className="text-right text-xs">Días sin mov.</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filas.slice(0, MAX_FILAS_TABLA).map((f) => (
                        <TableRow key={f.solicitudId}>
                          <TableCell className="text-xs">
                            <Badge variant={f.etapa === ETAPAS_APROBACION_SOLICITUD.RECHAZADA ? "destructive" : "outline"} className="whitespace-nowrap text-[10px]">
                              {ETAPAS_APROBACION_SOLICITUD_LABELS[f.etapa]}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">{f.responsable ? RESPONSABLES_ETAPA_LABELS[f.responsable] : "—"}</TableCell>
                          <TableCell className="max-w-[220px] truncate text-xs" title={f.observacion ?? f.empresa ?? ""}>{f.empresa ?? "—"}</TableCell>
                          <TableCell className="text-xs tabular-nums">{f.ruc ?? "—"}</TableCell>
                          <TableCell className="max-w-[140px] truncate text-xs" title={f.standCodes}>{f.standCodes || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap text-right text-xs tabular-nums">{numberUtils.monto(f.monto, f.moneda, { decimales: 2 })}</TableCell>
                          <TableCell className="text-right text-xs tabular-nums">{f.diasSinMovimiento}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
