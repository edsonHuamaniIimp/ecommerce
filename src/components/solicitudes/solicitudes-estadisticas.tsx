"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, ClipboardList, Loader2, Receipt, XCircle } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@nrivera-iimp/ui-kit-iimp";
import { StatsCard } from "@/components/dashboard/stats-card";
import { EJE, ESTILO_VIZ, GraficoCard, TooltipViz } from "@/components/facturacion/facturacion-estadisticas";
import { solicitudesService } from "@/lib/client/api/services/solicitudes-service";
import { numberUtils } from "@/lib/shared/utils/number";
import {
  ETAPAS_SEGUIMIENTO_SOLICITUD,
  ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS,
  MONEDAS_SOLICITUD,
  MONEDAS_SOLICITUD_LABELS,
  RESPONSABLE_SEGUIMIENTO_LABELS,
  type EtapaSeguimientoSolicitud,
  type SolicitudesFiltroTipo,
} from "@/lib/shared/constants";
import type { SolicitudesEstadisticasDTO } from "@/types/dto/solicitudes/solicitudes-estadisticas.dto";

/** Valor del selector para no filtrar por moneda. */
const TODAS_LAS_MONEDAS = "todas";
const SIN_RESPONSABLE = "Sin acción pendiente";
/** Alto de cada barra del embudo (px) para que las etiquetas largas no se encimen. */
const ALTO_FILA_EMBUDO = 34;
/** En celular las etiquetas ocupan menos ancho (y mas lineas) para dejar espacio a las barras. */
const ALTO_FILA_EMBUDO_ANGOSTO = 44;
const ANCHO_ETIQUETAS_EMBUDO = 210;
const ANCHO_ETIQUETAS_EMBUDO_ANGOSTO = 120;
const CONSULTA_PANTALLA_ANGOSTA = "(max-width: 639px)";

function suscribirPantalla(aviso: () => void) {
  const consulta = window.matchMedia(CONSULTA_PANTALLA_ANGOSTA);
  consulta.addEventListener("change", aviso);
  return () => consulta.removeEventListener("change", aviso);
}

function usePantallaAngosta(): boolean {
  return useSyncExternalStore(suscribirPantalla, () => window.matchMedia(CONSULTA_PANTALLA_ANGOSTA).matches, () => false);
}

const ETAPAS_COBRANZA: readonly EtapaSeguimientoSolicitud[] = [ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION, ETAPAS_SEGUIMIENTO_SOLICITUD.PAGADA];

interface SolicitudesEstadisticasProps {
  eventoId: string;
  tipo: SolicitudesFiltroTipo;
  /** Lleva a la bandeja filtrada por la etapa elegida. */
  onVerBandeja: (etapa: EtapaSeguimientoSolicitud) => void;
}

function esEtapa(valor: string): valor is EtapaSeguimientoSolicitud {
  return (Object.values(ETAPAS_SEGUIMIENTO_SOLICITUD) as string[]).includes(valor);
}

/** Vista Estadisticas de la bandeja de solicitudes: embudo por etapa y quien debe actuar. */
export function SolicitudesEstadisticas({ eventoId, tipo, onVerBandeja }: SolicitudesEstadisticasProps) {
  const [moneda, setMoneda] = useState<string>(TODAS_LAS_MONEDAS);
  const angosta = usePantallaAngosta();
  const [resultado, setResultado] = useState<{ clave: string; datos: SolicitudesEstadisticasDTO | null; error: string | null } | null>(null);

  const clave = JSON.stringify([eventoId, tipo, moneda]);

  useEffect(() => {
    if (!eventoId) return;
    let vigente = true;
    solicitudesService
      .estadisticas(eventoId, tipo, moneda === TODAS_LAS_MONEDAS ? undefined : moneda)
      .then((datos) => {
        if (vigente) setResultado({ clave, datos, error: null });
      })
      .catch((e: unknown) => {
        if (vigente) setResultado({ clave, datos: null, error: e instanceof Error ? e.message : "No se pudieron cargar las estadísticas" });
      });
    return () => {
      vigente = false;
    };
  }, [clave, eventoId, tipo, moneda]);

  const cargando = resultado?.clave !== clave;
  const datos = resultado?.datos ?? null;
  const error = resultado?.clave === clave ? resultado.error : null;

  const etapas = (datos?.etapas ?? [])
    .filter((fila): fila is { etapa: EtapaSeguimientoSolicitud; total: number } => esEtapa(fila.etapa))
    .map((fila) => ({
      ...fila,
      etiqueta: ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS[fila.etapa],
      responsable: RESPONSABLE_SEGUIMIENTO_LABELS[fila.etapa] || SIN_RESPONSABLE,
    }));
  const total = datos?.total ?? 0;
  const contar = (filtro: (etapa: EtapaSeguimientoSolicitud) => boolean) => etapas.filter((e) => filtro(e.etapa)).reduce((suma, e) => suma + e.total, 0);
  const rechazadas = contar((e) => e === ETAPAS_SEGUIMIENTO_SOLICITUD.RECHAZADA);
  const enCobranza = contar((e) => ETAPAS_COBRANZA.includes(e));
  const enAprobacion = total - rechazadas - enCobranza;

  const porResponsable = Array.from(
    etapas.reduce((mapa, e) => mapa.set(e.responsable, (mapa.get(e.responsable) ?? 0) + e.total), new Map<string, number>()),
  )
    .map(([responsable, cantidad]) => ({ responsable, cantidad }))
    .filter((fila) => fila.cantidad > 0)
    .sort((a, b) => b.cantidad - a.cantidad);

  return (
    <div className="fact-viz space-y-4">
      <style>{ESTILO_VIZ}</style>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <span className="text-[11px] font-medium text-muted-foreground">Moneda del contrato</span>
          <Select value={moneda} onValueChange={setMoneda}>
            <SelectTrigger className="h-9 w-48 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS_LAS_MONEDAS}><span>Soles y dólares</span></SelectItem>
              {Object.values(MONEDAS_SOLICITUD).map((m) => (
                <SelectItem key={m} value={m}><span>{MONEDAS_SOLICITUD_LABELS[m]}</span></SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {cargando && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Calculando...</span>
          </span>
        )}
      </div>

      {error ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-destructive">{error}</CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatsCard title="Solicitudes activas" value={numberUtils.numero(total)} icon={<ClipboardList className="h-4 w-4" />} chip={{ texto: "En la bandeja", variante: "muted" }} />
            <StatsCard title="En aprobación" value={numberUtils.numero(enAprobacion)} icon={<CheckCircle2 className="h-4 w-4" />} chip={{ texto: "Revisión, firma o SGC", variante: "primary" }} />
            <StatsCard
              title="En cobranza o pagadas"
              value={numberUtils.numero(enCobranza)}
              icon={<Receipt className="h-4 w-4" />}
              chip={{ texto: "Ya en Facturación", variante: "primary" }}
              onClick={() => onVerBandeja(ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION)}
            />
            <StatsCard
              title="Rechazadas"
              value={numberUtils.numero(rechazadas)}
              icon={<XCircle className="h-4 w-4" />}
              chip={{ texto: "Sin dar de baja", variante: "gold" }}
              onClick={() => onVerBandeja(ETAPAS_SEGUIMIENTO_SOLICITUD.RECHAZADA)}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <GraficoCard
                titulo="Solicitudes por etapa"
                descripcion="Clic en una barra para ver esas solicitudes en la bandeja"
                cabeceras={["Etapa", "Solicitudes", "Quién debe actuar"]}
                filas={etapas.map((e) => [e.etiqueta, e.total, e.responsable])}
                vacio={total === 0}
              >
                <ResponsiveContainer width="100%" height={Math.max(200, etapas.length * (angosta ? ALTO_FILA_EMBUDO_ANGOSTO : ALTO_FILA_EMBUDO))}>
                  <BarChart data={etapas} layout="vertical" margin={{ left: angosta ? 0 : 8, right: 32 }} accessibilityLayer>
                    <CartesianGrid horizontal={false} stroke="var(--viz-grid)" />
                    <XAxis type="number" allowDecimals={false} tick={EJE} stroke="var(--viz-axis)" />
                    <YAxis type="category" dataKey="etiqueta" width={angosta ? ANCHO_ETIQUETAS_EMBUDO_ANGOSTO : ANCHO_ETIQUETAS_EMBUDO} tick={EJE} stroke="var(--viz-axis)" interval={0} />
                    <Tooltip content={<TooltipViz formato={(v) => `${numberUtils.numero(v)} solicitudes`} />} cursor={{ fill: "var(--viz-grid)", opacity: 0.4 }} />
                    <Bar
                      dataKey="total"
                      name="Solicitudes"
                      fill="var(--viz-1)"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={24}
                      label={{ position: "right", fontSize: 11, fill: "var(--viz-text)" }}
                      cursor="pointer"
                      onClick={(item) => {
                        const fila = item as unknown as { etapa?: string; payload?: { etapa?: string } };
                        const etapa = fila.payload?.etapa ?? fila.etapa;
                        if (etapa && esEtapa(etapa)) onVerBandeja(etapa);
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </GraficoCard>
            </div>

            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  <span>Quién debe actuar</span>
                  <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">Solicitudes activas según el responsable de su etapa</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {porResponsable.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">Sin datos para mostrar.</p>
                ) : (
                  porResponsable.map((fila) => (
                    <div key={fila.responsable} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="text-foreground">{fila.responsable}</span>
                        <span className="font-semibold tabular-nums text-foreground">
                          {numberUtils.numero(fila.cantidad)}
                          <span className="ml-1 font-normal text-muted-foreground">({numberUtils.porcentaje(fila.cantidad, total)}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${numberUtils.porcentaje(fila.cantidad, total)}%` }} />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm"><span>Detalle por etapa</span></CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ul className="divide-y divide-border">
                {etapas.map((e) => (
                  <li key={e.etapa} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-foreground">{e.etiqueta}</p>
                      <p className="text-[11px] text-muted-foreground">{e.responsable}</p>
                    </div>
                    <span className="w-12 text-right text-sm font-semibold tabular-nums text-foreground">{numberUtils.numero(e.total)}</span>
                    <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" disabled={e.total === 0} onClick={() => onVerBandeja(e.etapa)}>
                      <span>Ver en bandeja</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
