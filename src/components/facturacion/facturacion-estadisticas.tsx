"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Banknote, CheckCircle2, CreditCard, FileText, Loader2, Receipt, Wallet } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@nrivera-iimp/ui-kit-iimp";
import { StatsCard } from "@/components/dashboard/stats-card";
import { internalApi } from "@/lib/client/api/services/internal-api";
import { authService } from "@/lib/client/api/services/auth-service";
import { numberUtils } from "@/lib/shared/utils/number";
import { dateUtils } from "@/lib/shared/utils/date";
import { REQUERIMIENTOS_FACTURACION, TRAMOS_CUOTAS_PROXIMAS, VISTAS_FACTURACION, type VistaFacturacion } from "@/lib/shared/constants";
import type { FacturacionEstadisticasDTO, FacturacionEstadisticasMontosDTO, TramoVencidaFacturacion } from "@/types/dto/facturacion";

/*
 * Colores de los graficos (paleta categorica validada con el validador de dataviz en claro y oscuro):
 * serie 1 azul, serie 2 naranja. El resto de la interfaz usa los tokens del tema.
 */
export const ESTILO_VIZ = `
.fact-viz {
  --viz-1: #2a78d6; --viz-2: #eb6834;
  --viz-text: #52514e; --viz-muted: #898781; --viz-grid: #e1e0d9; --viz-axis: #c3c2b7; --viz-surface: #fcfcfb;
}
@media (prefers-color-scheme: dark) {
  :root:where(:not([data-theme="light"])) .fact-viz {
    --viz-1: #3987e5; --viz-2: #d95926;
    --viz-text: #c3c2b7; --viz-muted: #898781; --viz-grid: #2c2c2a; --viz-axis: #383835; --viz-surface: #1a1a19;
  }
}
:root[data-theme="dark"] .fact-viz {
  --viz-1: #3987e5; --viz-2: #d95926;
  --viz-text: #c3c2b7; --viz-muted: #898781; --viz-grid: #2c2c2a; --viz-axis: #383835; --viz-surface: #1a1a19;
}
`;

const TRAMOS: Array<{ tramo: TramoVencidaFacturacion; etiqueta: string }> = [
  { tramo: "1-30", etiqueta: "1 a 30 días" },
  { tramo: "31-60", etiqueta: "31 a 60 días" },
  { tramo: "61+", etiqueta: "Más de 60 días" },
];

const ETIQUETAS_TIPO_PAGO: Record<string, string> = { manual: "Manual", niubizz: "Niubizz" };

const TITULOS_VISTA: Record<VistaFacturacion, string> = {
  [VISTAS_FACTURACION.REGULAR]: "alquiler regular",
  [VISTAS_FACTURACION.PABELLONES_INTERNACIONALES]: "pabellones internacionales",
  [VISTAS_FACTURACION.AUSPICIOS]: "reservas con auspicios",
};

interface FacturacionEstadisticasProps {
  vista: VistaFacturacion;
  /** Lleva a la bandeja filtrada por requerimiento (clic en el embudo). */
  onVerBandeja?: (requerimiento: string | null) => void;
}

/** Tooltip con swatch de color y valores formateados. */
export function TooltipViz({
  active,
  payload,
  label,
  formato,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; payload?: Record<string, unknown> }>;
  label?: string | number;
  formato: (valor: number, nombre?: string) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-md">
      {label !== undefined && <p className="mb-1 font-semibold text-foreground">{label}</p>}
      {payload.map((p) => (
        <p key={String(p.name)} className="flex items-center gap-2 text-muted-foreground">
          <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: p.color }} />
          <span>{p.name}:</span>
          <span className="font-medium text-foreground">{formato(Number(p.value ?? 0), p.name)}</span>
        </p>
      ))}
    </div>
  );
}

/** Tarjeta de grafico con alternativa en tabla (accesibilidad y lectura exacta). */
export function GraficoCard({
  titulo,
  descripcion,
  cabeceras,
  filas,
  children,
  vacio,
}: {
  titulo: string;
  descripcion?: string;
  cabeceras: string[];
  filas: Array<Array<string | number>>;
  children: ReactNode;
  vacio?: boolean;
}) {
  const [tabla, setTabla] = useState(false);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-start justify-between gap-2">
          <span className="text-sm">
            {titulo}
            {descripcion && <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">{descripcion}</span>}
          </span>
          {!vacio && (
            <span className="flex gap-1">
              <Button type="button" size="sm" variant={tabla ? "outline" : "default"} className="h-7 px-2 text-[11px]" onClick={() => setTabla(false)}>
                Gráfico
              </Button>
              <Button type="button" size="sm" variant={tabla ? "default" : "outline"} className="h-7 px-2 text-[11px]" onClick={() => setTabla(true)}>
                Tabla
              </Button>
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {vacio ? (
          <p className="py-10 text-center text-xs text-muted-foreground">Sin datos para mostrar.</p>
        ) : tabla ? (
          <div className="max-h-72 overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {cabeceras.map((c) => (
                    <TableHead key={c} className="text-xs">{c}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filas.map((fila, i) => (
                  <TableRow key={i}>
                    {fila.map((celda, j) => (
                      <TableCell key={j} className="text-xs">{celda}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

export const EJE = { fontSize: 11, fill: "var(--viz-text)" } as const;

/** Montos en una sola linea, con tipografia de cifras tabulares y tamano que escala con el ancho de la tarjeta. */
const VALOR_KPI = "whitespace-nowrap text-xl tabular-nums sm:text-2xl";

export function FacturacionEstadisticas({ vista, onVerBandeja }: FacturacionEstadisticasProps) {
  const [resultado, setResultado] = useState<{ clave: string; datos: FacturacionEstadisticasDTO | null; error: string | null } | null>(null);
  const [eventoId, setEventoId] = useState<string | null | undefined>(undefined);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [monedaElegida, setMonedaElegida] = useState<string | null>(null);

  useEffect(() => {
    authService.getSession().then((s) => setEventoId(s.eventoId ?? null)).catch(() => setEventoId(null));
  }, []);

  /* Clave de la consulta vigente: mientras no llegue su respuesta se sigue mostrando la anterior y se indica que carga. */
  const clave = eventoId === undefined ? null : JSON.stringify([vista, eventoId, desde, hasta]);

  useEffect(() => {
    if (clave === null) return;
    let vigente = true;
    const qs = new URLSearchParams({ vista });
    if (eventoId) qs.set("eventoId", eventoId);
    if (desde) qs.set("desde", desde);
    if (hasta) qs.set("hasta", hasta);
    internalApi
      .get<FacturacionEstadisticasDTO>(`/api/facturacion/estadisticas?${qs.toString()}`)
      .then((datos) => {
        if (vigente) setResultado({ clave, datos, error: null });
      })
      .catch((e: unknown) => {
        if (vigente) setResultado({ clave, datos: null, error: e instanceof Error ? e.message : "No se pudieron cargar las estadísticas" });
      });
    return () => {
      vigente = false;
    };
  }, [clave, vista, eventoId, desde, hasta]);

  const cargando = clave !== null && resultado?.clave !== clave;
  const datos = resultado?.datos ?? null;
  const error = resultado && resultado.clave === clave ? resultado.error : null;

  const monedas = useMemo(() => datos?.montos.map((m) => m.moneda) ?? [], [datos]);
  const moneda = monedaElegida && monedas.includes(monedaElegida) ? monedaElegida : (monedas[0] ?? "");
  const montos: FacturacionEstadisticasMontosDTO | undefined = datos?.montos.find((m) => m.moneda === moneda);
  const dinero = (valor: number) => numberUtils.monto(valor, moneda, { decimales: 2 });
  const entero = (valor: number) => numberUtils.numero(valor);

  const embudo = datos
    ? [
        { clave: REQUERIMIENTOS_FACTURACION.SIN_SOLICITUD, etiqueta: "Sin solicitud al SIE", valor: datos.solicitudes.sinSolicitud },
        { clave: REQUERIMIENTOS_FACTURACION.CON_SOLICITUD_SIN_FACTURA, etiqueta: "Enviada, sin factura", valor: datos.solicitudes.conSolicitudSinFactura },
        { clave: REQUERIMIENTOS_FACTURACION.CON_FACTURA, etiqueta: "Con factura", valor: datos.solicitudes.conFactura },
        { clave: REQUERIMIENTOS_FACTURACION.ANULADA, etiqueta: "Factura anulada", valor: datos.solicitudes.anuladas },
      ]
    : [];
  const calendario = (datos?.calendario ?? []).filter((c) => c.moneda === moneda);
  const vencidas = TRAMOS.map(({ tramo, etiqueta }) => {
    const fila = datos?.vencidasSinFactura.find((v) => v.tramo === tramo && v.moneda === moneda);
    return { etiqueta, monto: fila?.monto ?? 0, cuotas: fila?.cuotas ?? 0 };
  });
  const top = (datos?.topEmpresas ?? []).filter((t) => t.moneda === moneda);
  const semanas = datos?.solicitudesPorSemana ?? [];
  const tiposPago = datos?.tiposPago ?? [];
  /* Avance en % (suma 100) de pagado / facturado sin pagar / por facturar. */
  const repartir = (pagado: number, facturado: number, total: number) => {
    const pPagado = numberUtils.porcentaje(pagado, total);
    const pFacturado = numberUtils.porcentaje(facturado, total);
    return { pPagado, pFacturado, pPorFacturar: total > 0 ? Math.max(0, Math.round((100 - pPagado - pFacturado) * 10) / 10) : 0 };
  };
  const planes = (datos?.avancePorPlan ?? [])
    .filter((p) => p.moneda === moneda)
    .map((p) => ({
      ...p,
      etiqueta: p.cuotasPlan === 1 ? "1 cuota" : `${p.cuotasPlan} cuotas`,
      ...repartir(p.pagado, p.facturadoSinPagar, p.contratado),
    }));
  const numerosCuota = (datos?.avancePorNumeroCuota ?? [])
    .filter((n) => n.moneda === moneda)
    .map((n) => ({
      ...n,
      etiqueta: `Cuota ${n.numero}`,
      ...repartir(n.pagadas, n.facturadasSinPagar, n.cuotas),
    }));
  const proximasTramos = TRAMOS_CUOTAS_PROXIMAS.map(({ tramo, etiqueta }) => {
    const fila = datos?.proximasVencer.tramos.find((t) => t.tramo === tramo && t.moneda === moneda);
    return { etiqueta, cuotas: fila?.cuotas ?? 0, monto: fila?.monto ?? 0 };
  });
  const proximasDetalle = (datos?.proximasVencer.detalle ?? []).filter((p) => p.moneda === moneda);
  const formatoPorcentaje = (v: number) => `${v}%`;
  const porcentajeFacturado = montos ? numberUtils.porcentaje(montos.facturado, montos.contratado) : 0;
  const porcentajeCobrado = montos ? numberUtils.porcentaje(montos.cobrado, montos.contratado) : 0;

  return (
    <div className="fact-viz space-y-4">
      <style>{ESTILO_VIZ}</style>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="est-desde" className="text-[11px]"><span>Solicitudes desde</span></Label>
          <Input id="est-desde" type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className="h-9 w-40 text-xs" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="est-hasta" className="text-[11px]"><span>hasta</span></Label>
          <Input id="est-hasta" type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className="h-9 w-40 text-xs" />
        </div>
        {(desde || hasta) && (
          <Button type="button" variant="outline" size="sm" className="h-9 text-xs" onClick={() => { setDesde(""); setHasta(""); }}>
            Limpiar fechas
          </Button>
        )}
        {monedas.length > 1 && (
          <div className="ml-auto flex items-center gap-1" role="group" aria-label="Moneda de los montos">
            {monedas.map((m) => (
              <Button key={m} type="button" size="sm" variant={m === moneda ? "default" : "outline"} className="h-9 text-xs" onClick={() => setMonedaElegida(m)}>
                {m}
              </Button>
            ))}
          </div>
        )}
      </div>

      {error && <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">{error}</p>}

      {cargando && datos && <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /><span>Actualizando…</span></p>}

      {cargando && !datos ? (
        <div className="flex items-center justify-center gap-2 py-20 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Calculando estadísticas…</span>
        </div>
      ) : datos && datos.solicitudes.total === 0 ? (
        <Card>
          <CardContent className="py-16 text-center text-sm text-muted-foreground">
            No hay solicitudes de {TITULOS_VISTA[vista]} {desde || hasta ? "en el rango de fechas elegido" : "en este evento"}.
          </CardContent>
        </Card>
      ) : datos && montos ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <StatsCard title="Solicitudes" value={entero(datos.solicitudes.total)} icon={<CreditCard className="h-4 w-4" />} footer={{ texto: "en esta moneda", destacado: entero(montos.solicitudes) }} valueClassName={VALOR_KPI} />
            <StatsCard title="Contratado" value={dinero(montos.contratado)} icon={<Banknote className="h-4 w-4" />} valueClassName={VALOR_KPI} />
            <StatsCard title="Facturado" value={dinero(montos.facturado)} icon={<Receipt className="h-4 w-4" />} chip={{ texto: `${porcentajeFacturado}% del contratado`, variante: "primary" }} valueClassName={VALOR_KPI} />
            <StatsCard title="Por facturar" value={dinero(montos.porFacturar)} icon={<FileText className="h-4 w-4" />} valueClassName={VALOR_KPI} />
            <StatsCard title="Cobrado" value={dinero(montos.cobrado)} icon={<CheckCircle2 className="h-4 w-4" />} chip={{ texto: `${porcentajeCobrado}% del contratado`, variante: "primary" }} valueClassName={VALOR_KPI} />
            <StatsCard title="Pendiente de cobro" value={dinero(montos.pendienteCobro)} icon={<Wallet className="h-4 w-4" />} valueClassName={VALOR_KPI} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <GraficoCard
              titulo={`Avance por plan de cuotas (${moneda})`}
              descripcion="% del monto contratado de las solicitudes con 1, 2, 3... cuotas"
              cabeceras={["Plan", "Solicitudes", "Contratado", "% pagado", "% facturado sin pagar", "% por facturar"]}
              filas={planes.map((p) => [p.etiqueta, p.solicitudes, dinero(p.contratado), `${p.pPagado}%`, `${p.pFacturado}%`, `${p.pPorFacturar}%`])}
              vacio={planes.length === 0}
            >
              <ResponsiveContainer width="100%" height={Math.max(180, planes.length * 44 + 70)}>
                <BarChart data={planes} layout="vertical" margin={{ left: 8, right: 24 }} accessibilityLayer>
                  <CartesianGrid horizontal={false} stroke="var(--viz-grid)" />
                  <XAxis type="number" domain={[0, 100]} tickFormatter={formatoPorcentaje} tick={EJE} stroke="var(--viz-axis)" />
                  <YAxis type="category" dataKey="etiqueta" width={70} tick={EJE} stroke="var(--viz-axis)" />
                  <Tooltip content={<TooltipViz formato={formatoPorcentaje} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                  <Legend wrapperStyle={{ fontSize: 11, color: "var(--viz-text)" }} />
                  <Bar dataKey="pPagado" name="Pagado" stackId="p" fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} maxBarSize={28} label={{ position: "insideLeft", fontSize: 11, fill: "#fff", formatter: (v: unknown) => (Number(v) >= 8 ? `${Number(v)}%` : "") }} />
                  <Bar dataKey="pFacturado" name="Facturado sin pagar" stackId="p" fill="var(--viz-1)" fillOpacity={0.45} stroke="var(--viz-surface)" strokeWidth={2} maxBarSize={28} />
                  <Bar dataKey="pPorFacturar" name="Por facturar" stackId="p" fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={2} radius={[0, 4, 4, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </GraficoCard>

            <GraficoCard
              titulo="Avance por número de cuota"
              descripcion="% de cuotas pagadas: 1ra, 2da, 3ra... de todas las solicitudes"
              cabeceras={["Cuota", "Cuotas", "Pagadas", "% pagadas", "% facturadas sin pagar", "% por facturar", "Monto pagado"]}
              filas={numerosCuota.map((n) => [n.etiqueta, n.cuotas, n.pagadas, `${n.pPagado}%`, `${n.pFacturado}%`, `${n.pPorFacturar}%`, `${dinero(n.montoPagado)} de ${dinero(n.monto)}`])}
              vacio={numerosCuota.length === 0}
            >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={numerosCuota} margin={{ left: 0, right: 8 }} accessibilityLayer>
                  <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                  <XAxis dataKey="etiqueta" tick={EJE} stroke="var(--viz-axis)" />
                  <YAxis domain={[0, 100]} tickFormatter={formatoPorcentaje} tick={EJE} stroke="var(--viz-axis)" width={40} />
                  <Tooltip content={<TooltipViz formato={formatoPorcentaje} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                  <Legend wrapperStyle={{ fontSize: 11, color: "var(--viz-text)" }} />
                  <Bar dataKey="pPagado" name="Pagadas" stackId="n" fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} maxBarSize={48} label={{ position: "insideTop", fontSize: 11, fill: "#fff", formatter: (v: unknown) => (Number(v) >= 8 ? `${Number(v)}%` : "") }} />
                  <Bar dataKey="pFacturado" name="Facturadas sin pagar" stackId="n" fill="var(--viz-1)" fillOpacity={0.45} stroke="var(--viz-surface)" strokeWidth={2} maxBarSize={48} />
                  <Bar dataKey="pPorFacturar" name="Por facturar" stackId="n" fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={2} radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </GraficoCard>

            <GraficoCard
              titulo={`Cuotas próximas a vencer sin pagar (${moneda})`}
              descripcion="Vencen en los próximos 30 días (hora de Perú)"
              cabeceras={["Vence", "Cuotas", "Monto"]}
              filas={proximasTramos.map((t) => [t.etiqueta, t.cuotas, dinero(t.monto)])}
              vacio={proximasTramos.every((t) => t.cuotas === 0)}
            >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={proximasTramos} margin={{ left: 0, right: 8, top: 16 }} accessibilityLayer>
                  <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                  <XAxis dataKey="etiqueta" tick={EJE} stroke="var(--viz-axis)" />
                  <YAxis tickFormatter={(v: number) => numberUtils.compacto(v)} tick={EJE} stroke="var(--viz-axis)" width={48} />
                  <Tooltip content={<TooltipViz formato={(v) => dinero(v)} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                  <Bar dataKey="monto" name="Monto por vencer" fill="var(--viz-2)" radius={[4, 4, 0, 0]} maxBarSize={56} label={{ position: "top", fontSize: 11, fill: "var(--viz-text)", formatter: (v: unknown) => numberUtils.compacto(Number(v)) }} />
                </BarChart>
              </ResponsiveContainer>
            </GraficoCard>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  Próximas a vencer: detalle
                  <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">
                    {proximasDetalle.length > 0 ? `${proximasDetalle.length} cuota(s) sin pagar, de la más próxima a la más lejana` : "Sin cuotas por vencer en 30 días"}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {proximasDetalle.length > 0 && (
                  <div className="max-h-72 overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="text-xs">Empresa</TableHead>
                          <TableHead className="text-xs">RUC</TableHead>
                          <TableHead className="text-xs">Cuota</TableHead>
                          <TableHead className="text-right text-xs">Monto</TableHead>
                          <TableHead className="text-xs">Vence</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {proximasDetalle.map((p) => (
                          <TableRow key={`${p.facturacionId}-${p.numero}`}>
                            <TableCell className="max-w-[180px] truncate text-xs" title={`${p.empresa} · Stand ${p.standCode}`}>{p.empresa}</TableCell>
                            <TableCell className="text-xs tabular-nums">{p.ruc ?? "—"}</TableCell>
                            <TableCell className="text-xs">{p.numero} de {p.totalCuotas}{p.facturada ? " · facturada" : ""}</TableCell>
                            <TableCell className="text-right text-xs tabular-nums">{dinero(p.monto)}</TableCell>
                            <TableCell className="whitespace-nowrap text-xs">
                              {dateUtils.format(p.fechaVencimiento)}
                              <span className="text-muted-foreground"> · {p.dias === 0 ? "hoy" : `en ${p.dias} d`}</span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>

            <GraficoCard
              titulo="Embudo de la solicitud de factura"
              descripcion={onVerBandeja ? "Clic en una barra para verla en la bandeja" : undefined}
              cabeceras={["Etapa", "Solicitudes"]}
              filas={embudo.map((e) => [e.etiqueta, e.valor])}
            >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={embudo} layout="vertical" margin={{ left: 8, right: 24 }} accessibilityLayer>
                  <CartesianGrid horizontal={false} stroke="var(--viz-grid)" />
                  <XAxis type="number" allowDecimals={false} tick={EJE} stroke="var(--viz-axis)" />
                  <YAxis type="category" dataKey="etiqueta" width={140} tick={EJE} stroke="var(--viz-axis)" />
                  <Tooltip content={<TooltipViz formato={(v) => `${entero(v)} solicitudes`} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                  <Bar
                    dataKey="valor"
                    name="Solicitudes"
                    fill="var(--viz-1)"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={28}
                    label={{ position: "right", fontSize: 11, fill: "var(--viz-text)" }}
                    cursor={onVerBandeja ? "pointer" : "default"}
                    onClick={(item) => {
                      const fila = item as unknown as { clave?: string; payload?: { clave?: string } };
                      onVerBandeja?.(fila.payload?.clave ?? fila.clave ?? null);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </GraficoCard>

            <GraficoCard
              titulo={`Cuotas por mes de vencimiento (${moneda})`}
              descripcion="Qué toca facturar y qué ya está facturado"
              cabeceras={["Mes", "Facturado", "Por facturar"]}
              filas={calendario.map((c) => [c.mes, dinero(c.facturado), dinero(c.porFacturar)])}
              vacio={calendario.length === 0}
            >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={calendario} margin={{ left: 0, right: 8 }} accessibilityLayer>
                  <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                  <XAxis dataKey="mes" tick={EJE} stroke="var(--viz-axis)" />
                  <YAxis tickFormatter={(v: number) => numberUtils.compacto(v)} tick={EJE} stroke="var(--viz-axis)" width={48} />
                  <Tooltip content={<TooltipViz formato={(v) => dinero(v)} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                  <Legend wrapperStyle={{ fontSize: 11, color: "var(--viz-text)" }} />
                  <Bar dataKey="facturado" name="Facturado" stackId="a" fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} maxBarSize={36} />
                  <Bar dataKey="porFacturar" name="Por facturar" stackId="a" fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={2} radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </GraficoCard>

            <GraficoCard
              titulo={`Cuotas vencidas sin factura (${moneda})`}
              descripcion="Por antigüedad desde el vencimiento"
              cabeceras={["Antigüedad", "Cuotas", "Monto"]}
              filas={vencidas.map((v) => [v.etiqueta, v.cuotas, dinero(v.monto)])}
              vacio={vencidas.every((v) => v.cuotas === 0)}
            >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={vencidas} margin={{ left: 0, right: 8 }} accessibilityLayer>
                  <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                  <XAxis dataKey="etiqueta" tick={EJE} stroke="var(--viz-axis)" />
                  <YAxis tickFormatter={(v: number) => numberUtils.compacto(v)} tick={EJE} stroke="var(--viz-axis)" width={48} />
                  <Tooltip content={<TooltipViz formato={(v) => dinero(v)} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                  <Bar dataKey="monto" name="Monto vencido" fill="var(--viz-1)" radius={[4, 4, 0, 0]} maxBarSize={56} label={{ position: "top", fontSize: 11, fill: "var(--viz-text)", formatter: (v: unknown) => numberUtils.compacto(Number(v)) }} />
                </BarChart>
              </ResponsiveContainer>
            </GraficoCard>

            <GraficoCard
              titulo={`Top ${top.length} empresas por monto (${moneda})`}
              cabeceras={["Empresa", "Solicitudes", "Monto"]}
              filas={top.map((t) => [t.empresa, t.solicitudes, dinero(t.monto)])}
              vacio={top.length === 0}
            >
              <ResponsiveContainer width="100%" height={Math.max(200, top.length * 30 + 40)}>
                <BarChart data={top} layout="vertical" margin={{ left: 8, right: 24 }} accessibilityLayer>
                  <CartesianGrid horizontal={false} stroke="var(--viz-grid)" />
                  <XAxis type="number" tickFormatter={(v: number) => numberUtils.compacto(v)} tick={EJE} stroke="var(--viz-axis)" />
                  <YAxis type="category" dataKey="empresa" width={150} tick={EJE} stroke="var(--viz-axis)" tickFormatter={(v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v)} />
                  <Tooltip content={<TooltipViz formato={(v) => dinero(v)} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                  <Bar dataKey="monto" name="Monto contratado" fill="var(--viz-1)" radius={[0, 4, 4, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </GraficoCard>

            <GraficoCard
              titulo="Solicitudes nuevas por semana"
              descripcion="Semanas que empiezan el lunes (hora de Perú)"
              cabeceras={["Semana", "Solicitudes"]}
              filas={semanas.map((s) => [s.semana, s.solicitudes])}
              vacio={semanas.length === 0}
            >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={semanas} margin={{ left: 0, right: 8 }} accessibilityLayer>
                  <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                  <XAxis dataKey="semana" tick={EJE} stroke="var(--viz-axis)" tickFormatter={(v: string) => v.slice(5)} />
                  <YAxis allowDecimals={false} tick={EJE} stroke="var(--viz-axis)" width={32} />
                  <Tooltip content={<TooltipViz formato={(v) => `${entero(v)} solicitudes`} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                  <Bar dataKey="solicitudes" name="Solicitudes" fill="var(--viz-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </GraficoCard>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Detalle de la vista</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div>
                  <p className="mb-1.5 font-semibold text-foreground">Tipo de pago</p>
                  <ul className="space-y-1">
                    {tiposPago.map((t) => (
                      <li key={t.tipo} className="flex items-center justify-between text-muted-foreground">
                        <span>{ETIQUETAS_TIPO_PAGO[t.tipo] ?? t.tipo}</span>
                        <span className="font-medium text-foreground">{entero(t.solicitudes)} solicitudes · {numberUtils.porcentaje(t.solicitudes, datos.solicitudes.total)}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {datos.pabellones && (
                  <div>
                    <p className="mb-1.5 font-semibold text-foreground">Pabellones internacionales</p>
                    <ul className="space-y-1 text-muted-foreground">
                      <li className="flex justify-between"><span>Facturas pedidas</span><span className="font-medium text-foreground">{entero(datos.pabellones.comprobantes.factura)}</span></li>
                      <li className="flex justify-between"><span>Boletas pedidas</span><span className="font-medium text-foreground">{entero(datos.pabellones.comprobantes.boleta)}</span></li>
                      {datos.pabellones.comprobantes.sinDato > 0 && (
                        <li className="flex justify-between"><span>Sin dato de comprobante</span><span className="font-medium text-foreground">{entero(datos.pabellones.comprobantes.sinDato)}</span></li>
                      )}
                      <li className="flex justify-between"><span>Empresas extranjeras</span><span className="font-medium text-foreground">{entero(datos.pabellones.empresasExtranjeras)}</span></li>
                      <li className="flex justify-between"><span>Programadas pendientes de envío</span><span className="font-medium text-foreground">{entero(datos.pabellones.programadas.pendientes)}</span></li>
                      <li className="flex justify-between"><span>Programadas con error</span><span className="font-medium text-foreground">{entero(datos.pabellones.programadas.conError)}</span></li>
                    </ul>
                  </div>
                )}
                <p className="text-[11px] text-muted-foreground">Actualizado: {new Date(datos.generadoEn).toLocaleString("es-PE", { timeZone: "America/Lima" })}</p>
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
