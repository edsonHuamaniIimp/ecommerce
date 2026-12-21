"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Download, Info, Loader2, RefreshCw, Search, ServerCrash, X } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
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
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@nrivera-iimp/ui-kit-iimp";
import { StatsCard } from "@/components/dashboard/stats-card";
import { Pagination } from "@/components/shared/pagination";
import { authService } from "@/lib/client/api/services/auth-service";
import { facturacionService, type FiltrosErroresSie } from "@/lib/client/api/services/facturacion-service";
import { archivoUtils } from "@/lib/shared/utils/archivo";
import { dateUtils } from "@/lib/shared/utils/date";
import {
  ERRORES_SIE_DIAS_POR_DEFECTO,
  ERRORES_SIE_PER_PAGE_DEFAULT,
  ESTADOS_FALLO_SIE,
  ESTADOS_FALLO_SIE_ESTILOS,
  ESTADOS_FALLO_SIE_LABELS,
  OPERACIONES_INTENTO_FACTURA_LABELS,
  ORIGENES_INTENTO_FACTURA_LABELS,
  TIPOS_FALLO_SIE,
  TIPOS_FALLO_SIE_ACCION,
  TIPOS_FALLO_SIE_ESTILOS,
  TIPOS_FALLO_SIE_LABELS,
  type EstadoFalloSie,
  type TipoFalloSie,
  type VistaFacturacion,
} from "@/lib/shared/constants";
import type { ErroresSieResponseDTO } from "@/types/dto/facturacion";

const TODOS = "todos";
/** Espera antes de buscar mientras se escribe. */
const ESPERA_BUSQUEDA_MS = 400;

/** Rango por defecto: los ultimos N dias de Peru hasta hoy (el mismo que aplica el servidor). */
function rangoPorDefecto(): { desde: string; hasta: string } {
  const hasta = dateUtils.todayLimaInputValue();
  const desde = dateUtils.addDays(new Date(`${hasta}T12:00:00Z`), -(ERRORES_SIE_DIAS_POR_DEFECTO - 1)).toISOString().slice(0, 10);
  return { desde, hasta };
}

/**
 * Pestaña "Errores SIE" de Facturacion: cuotas cuya solicitud de factura fallo contra el SIE (cliente,
 * Facturacion o tarea programada), con el tipo de error, que revisar y si despues se resolvio.
 */
export function ErroresSiePanel({ vista }: { vista: VistaFacturacion }) {
  const [eventoId, setEventoId] = useState<string | null | undefined>(undefined);
  const [desde, setDesde] = useState(() => rangoPorDefecto().desde);
  const [hasta, setHasta] = useState(() => rangoPorDefecto().hasta);
  const [tipo, setTipo] = useState<TipoFalloSie | null>(null);
  const [estado, setEstado] = useState<EstadoFalloSie | null>(null);
  const [search, setSearch] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [page, setPage] = useState(1);
  const [datos, setDatos] = useState<ErroresSieResponseDTO | null>(null);
  const [cargando, setCargando] = useState(true);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    authService.getSession().then((s) => setEventoId(s.eventoId ?? null)).catch(() => setEventoId(null));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { setBusqueda(search); setPage(1); }, ESPERA_BUSQUEDA_MS);
    return () => clearTimeout(t);
  }, [search]);

  const filtros = useCallback((): FiltrosErroresSie => ({
    vista,
    eventoId,
    desde: desde || undefined,
    hasta: hasta || undefined,
    tipo,
    estado,
    search: busqueda,
  }), [vista, eventoId, desde, hasta, tipo, estado, busqueda]);

  const cargar = useCallback(async () => {
    if (eventoId === undefined) return;
    setCargando(true);
    try {
      setDatos(await facturacionService.erroresSie(filtros(), page, ERRORES_SIE_PER_PAGE_DEFAULT));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudieron cargar los errores del SIE");
    } finally {
      setCargando(false);
    }
  }, [eventoId, filtros, page]);

  useEffect(() => {
    void (async () => { await cargar(); })();
  }, [cargar]);

  const exportar = async () => {
    setExportando(true);
    try {
      const response = await fetch(facturacionService.urlExcelErroresSie(filtros()), { credentials: "include" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message ?? `No se pudo generar el Excel (${response.status})`);
      }
      const blob = await response.blob();
      const nombre = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "errores-sie.xlsx";
      archivoUtils.descargarBlob(blob, nombre);
      toast.success("Excel de errores del SIE generado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo descargar el Excel");
    } finally {
      setExportando(false);
    }
  };

  const limpiar = () => { setSearch(""); setTipo(null); setEstado(null); setPage(1); };
  const resumen = datos?.resumen;
  const filas = datos?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((datos?.total ?? 0) / ERRORES_SIE_PER_PAGE_DEFAULT));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatsCard
          title="Cuotas con fallos"
          value={resumen?.cuotas ?? 0}
          icon={<ServerCrash className="h-4 w-4" />}
          onClick={() => { setEstado(null); setPage(1); }}
          active={estado === null}
        />
        <StatsCard
          title="Pendientes"
          value={resumen?.pendientes ?? 0}
          icon={<AlertTriangle className="h-4 w-4" />}
          onClick={() => { setEstado(ESTADOS_FALLO_SIE.PENDIENTE); setPage(1); }}
          active={estado === ESTADOS_FALLO_SIE.PENDIENTE}
        />
        <StatsCard
          title="Resueltos después"
          value={resumen?.resueltos ?? 0}
          icon={<CheckCircle2 className="h-4 w-4" />}
          onClick={() => { setEstado(ESTADOS_FALLO_SIE.RESUELTO); setPage(1); }}
          active={estado === ESTADOS_FALLO_SIE.RESUELTO}
        />
        <StatsCard title="Intentos fallidos" value={resumen?.intentos ?? 0} icon={<RefreshCw className="h-4 w-4" />} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <ServerCrash className="h-5 w-5" />
              <span>Errores del SIE</span>
              <Badge variant="secondary" className="ml-2 text-[10px]">{datos?.total ?? 0} cuotas</Badge>
            </span>
            <span className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 gap-1.5" disabled={cargando} onClick={() => { void cargar(); }}>
                <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} />
                <span>Actualizar</span>
              </Button>
              <Button variant="outline" size="sm" className="h-8 gap-1.5" disabled={exportando} onClick={() => { void exportar(); }}>
                <Download className={`h-3.5 w-3.5 ${exportando ? "animate-pulse" : ""}`} />
                <span>{exportando ? "Generando..." : "Exportar Excel"}</span>
              </Button>
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex items-start gap-2 rounded-md border border-info/30 bg-info/10 px-3 py-2 text-[11px] text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info" />
            <span>
              Cada fallo del SIE al solicitar la factura o al completar requisitos queda registrado aquí. El cliente solo ve
              un mensaje para reintentar más tarde; el detalle técnico está en esta pestaña. <strong>Resuelto</strong> significa
              que después la solicitud sí quedó registrada en el SIE.
            </span>
          </div>

          {resumen && resumen.porTipo.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {resumen.porTipo.map((t) => (
                <Button
                  key={t.tipo}
                  type="button"
                  variant={tipo === t.tipo ? "default" : "outline"}
                  size="sm"
                  className="h-7 gap-1.5 text-[11px]"
                  onClick={() => { setTipo(tipo === t.tipo ? null : t.tipo); setPage(1); }}
                >
                  <span>{TIPOS_FALLO_SIE_LABELS[t.tipo]}</span>
                  <span className="font-semibold">{t.cuotas}</span>
                </Button>
              ))}
            </div>
          )}

          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="relative w-full sm:min-w-[220px] sm:flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="h-9 pl-8 text-xs"
                placeholder="Buscar empresa, RUC, stand, usuario, mensaje o identificador"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <div className="space-y-1">
                <Label htmlFor="errores-sie-desde" className="text-[10px] uppercase text-muted-foreground">Desde</Label>
                <Input id="errores-sie-desde" type="date" className="h-9 w-[150px] text-xs" value={desde} max={hasta || undefined} onChange={(e) => { setDesde(e.target.value); setPage(1); }} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="errores-sie-hasta" className="text-[10px] uppercase text-muted-foreground">Hasta</Label>
                <Input id="errores-sie-hasta" type="date" className="h-9 w-[150px] text-xs" value={hasta} min={desde || undefined} onChange={(e) => { setHasta(e.target.value); setPage(1); }} />
              </div>
            </div>
            <Select value={tipo ?? TODOS} onValueChange={(v) => { setTipo(v === TODOS ? null : (v as TipoFalloSie)); setPage(1); }}>
              <SelectTrigger className="h-9 w-full text-xs sm:w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}><span>Todos los tipos de error</span></SelectItem>
                {Object.values(TIPOS_FALLO_SIE).map((t) => (
                  <SelectItem key={t} value={t}><span>{TIPOS_FALLO_SIE_LABELS[t]}</span></SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={estado ?? TODOS} onValueChange={(v) => { setEstado(v === TODOS ? null : (v as EstadoFalloSie)); setPage(1); }}>
              <SelectTrigger className="h-9 w-full text-xs sm:w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}><span>Todos los estados</span></SelectItem>
                {Object.values(ESTADOS_FALLO_SIE).map((e) => (
                  <SelectItem key={e} value={e}><span>{ESTADOS_FALLO_SIE_LABELS[e]}</span></SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(search || tipo || estado) && (
              <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={limpiar}>
                <X className="h-3.5 w-3.5" />
                <span>Limpiar</span>
              </Button>
            )}
          </div>

          {cargando && !datos ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : filas.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No hay errores del SIE en el rango y filtros elegidos.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-[10px] uppercase">Último fallo</TableHead>
                    <TableHead className="text-[10px] uppercase">Estado</TableHead>
                    <TableHead className="text-[10px] uppercase">Empresa</TableHead>
                    <TableHead className="hidden text-[10px] uppercase md:table-cell">Cuota</TableHead>
                    <TableHead className="text-[10px] uppercase">Tipo de error</TableHead>
                    <TableHead className="hidden text-[10px] uppercase sm:table-cell">Intentos</TableHead>
                    <TableHead className="hidden text-[10px] uppercase lg:table-cell">Origen</TableHead>
                    <TableHead className="hidden text-[10px] uppercase lg:table-cell">Mensaje técnico</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filas.map((f) => (
                    <TableRow key={`${f.cuotaId}-${f.operacion}`}>
                      <TableCell className="whitespace-nowrap text-xs">
                        <span className="block">{dateUtils.formatDateTimeShort(f.ultimoFallo)}</span>
                        {f.intentos > 1 && (
                          <span className="block text-[10px] text-muted-foreground">desde {dateUtils.formatDateTimeShort(f.primerFallo)}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`pointer-events-none text-[10px] ${ESTADOS_FALLO_SIE_ESTILOS[f.estado]}`}>
                          {ESTADOS_FALLO_SIE_LABELS[f.estado]}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[240px] text-xs">
                        <span className="block truncate font-medium">{f.empresa ?? "—"}</span>
                        <span className="block truncate text-[10px] text-muted-foreground">
                          {[f.documento, f.stands !== "—" ? `Stand ${f.stands}` : null, `#${f.solicitudId.slice(0, 8).toUpperCase()}`].filter(Boolean).join(" · ")}
                        </span>
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-xs md:table-cell">
                        <span className="block">{f.cuotaNumero !== null ? `Cuota ${f.cuotaNumero}` : "—"}</span>
                        <span className="block text-[10px] text-muted-foreground">{OPERACIONES_INTENTO_FACTURA_LABELS[f.operacion]}</span>
                      </TableCell>
                      <TableCell className="text-xs">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Badge variant="outline" className={`cursor-help text-[10px] ${TIPOS_FALLO_SIE_ESTILOS[f.tipo]}`}>
                              {TIPOS_FALLO_SIE_LABELS[f.tipo]}
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-xs">
                            <span>{TIPOS_FALLO_SIE_ACCION[f.tipo]}</span>
                          </TooltipContent>
                        </Tooltip>
                        {f.identificadorSie && (
                          <span className="mt-0.5 block text-[10px] text-muted-foreground">Id SIE: {f.identificadorSie}</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-xs sm:table-cell">{f.intentos}</TableCell>
                      <TableCell className="hidden max-w-[180px] text-xs lg:table-cell">
                        <span className="block">{ORIGENES_INTENTO_FACTURA_LABELS[f.origen]}</span>
                        <span className="block truncate text-[10px] text-muted-foreground">{f.actor ?? ""}</span>
                      </TableCell>
                      <TableCell className="hidden max-w-[360px] text-[11px] text-muted-foreground lg:table-cell">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="line-clamp-2 cursor-help break-words">
                              {f.httpStatus !== null ? `HTTP ${f.httpStatus} · ` : ""}{f.mensaje ?? "—"}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-md">
                            <span className="break-words">{f.mensaje ?? "—"}</span>
                          </TooltipContent>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex justify-center pt-3">
              <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
