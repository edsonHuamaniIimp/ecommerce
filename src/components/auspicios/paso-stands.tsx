"use client";

import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Badge, Button, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton } from "@nrivera-iimp/ui-kit-iimp";
import { MultiSelectBuscable } from "@/components/shared/multi-select-buscable";
import { ESTADOS_STAND, MAX_RESERVA_ADMIN_STANDS, UI_SENTINEL } from "@/lib/shared/constants";
import { normalizarTexto } from "@/lib/shared/utils/normalizar-texto";
import { formatearMonto, MONEDAS_CONTRATO } from "@/lib/shared/utils/moneda";
import { normalizarPabellon } from "@/lib/shared/utils/pabellon";
import { resolverPrecioStand } from "@/lib/shared/utils/precio-stand";
import { normalizarTipoStand } from "@/lib/shared/utils/tipo-stand";
import type { GessStandDTO } from "@/types/dto/gess";

interface Props {
  stands: GessStandDTO[];
  cargando: boolean;
  seleccionados: Set<string>;
  onToggle: (stand: GessStandDTO) => void;
  onQuitar: (standId: string) => void;
}

const STANDS_POR_PAGINA = 10;

/** Etiqueta con la que se muestra la pre-reserva (razon social, titulo o empresa). */
const etiquetaPreReserva = (stand: GessStandDTO): string | null =>
  (stand.preReservaRazonSocial ?? stand.preReservaTitulo ?? stand.empresa ?? "").trim() || null;

const ESTADOS_FILTRO = [
  { valor: ESTADOS_STAND.PRE_RESERVADO, etiqueta: "Pre-reservados" },
  { valor: ESTADOS_STAND.DISPONIBLE, etiqueta: "Disponibles" },
] as const;

const esSeleccionable = (stand: GessStandDTO) =>
  stand.estado === ESTADOS_STAND.DISPONIBLE || stand.estado === ESTADOS_STAND.PRE_RESERVADO;

export function PasoStands({ stands, cargando, seleccionados, onToggle, onQuitar }: Props) {
  const [busqueda, setBusqueda] = useState("");
  const [pabellon, setPabellon] = useState<string>(UI_SENTINEL.TODOS);
  const [tipo, setTipo] = useState<string>(UI_SENTINEL.TODOS);
  const [estado, setEstado] = useState<string>(ESTADOS_STAND.PRE_RESERVADO);
  const [empresasSel, setEmpresasSel] = useState<string[]>([]);
  const [pagina, setPagina] = useState(1);

  const pabellones = useMemo(
    () => Array.from(new Set(stands.map((s) => normalizarPabellon(s.pabellon)).filter((v): v is string => Boolean(v)))).sort(),
    [stands],
  );
  const tipos = useMemo(
    () => Array.from(new Set(stands.map((s) => normalizarTipoStand(s.tipoStand)).filter((v): v is string => Boolean(v)))).sort(),
    [stands],
  );
  const empresasPreReserva = useMemo(() => {
    const etiquetas = new Map<string, string>();
    for (const stand of stands) {
      if (stand.estado !== ESTADOS_STAND.PRE_RESERVADO) continue;
      if (pabellon !== UI_SENTINEL.TODOS && normalizarPabellon(stand.pabellon) !== pabellon) continue;
      const etiqueta = etiquetaPreReserva(stand);
      if (etiqueta && !etiquetas.has(normalizarTexto(etiqueta))) etiquetas.set(normalizarTexto(etiqueta), etiqueta);
    }
    return Array.from(etiquetas.values()).sort((a, b) => a.localeCompare(b, "es"));
  }, [stands, pabellon]);
  const empresasActivas = useMemo(
    () => empresasSel.filter((item) => empresasPreReserva.includes(item)),
    [empresasSel, empresasPreReserva],
  );
  const filtrados = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    const empresasFiltro = new Set(empresasActivas.map((item) => normalizarTexto(item)));
    return stands.filter((stand) => {
      if (!esSeleccionable(stand)) return false;
      if (estado !== UI_SENTINEL.TODOS && stand.estado !== estado) return false;
      if (pabellon !== UI_SENTINEL.TODOS && normalizarPabellon(stand.pabellon) !== pabellon) return false;
      if (tipo !== UI_SENTINEL.TODOS && normalizarTipoStand(stand.tipoStand) !== tipo) return false;
      if (empresasFiltro.size > 0) {
        const etiqueta = etiquetaPreReserva(stand);
        if (stand.estado !== ESTADOS_STAND.PRE_RESERVADO || !etiqueta || !empresasFiltro.has(normalizarTexto(etiqueta))) return false;
      }
      if (!termino) return true;
      return [stand.standCode, normalizarTipoStand(stand.tipoStand), normalizarPabellon(stand.pabellon)]
        .filter(Boolean)
        .some((valor) => String(valor).toLowerCase().includes(termino));
    });
  }, [stands, busqueda, pabellon, tipo, estado, empresasActivas]);
  const hayFiltros =
    busqueda.trim() !== "" || pabellon !== UI_SENTINEL.TODOS || tipo !== UI_SENTINEL.TODOS ||
    estado !== ESTADOS_STAND.PRE_RESERVADO || empresasActivas.length > 0;
  const limpiar = () => {
    setBusqueda(""); setPabellon(UI_SENTINEL.TODOS); setTipo(UI_SENTINEL.TODOS);
    setEstado(ESTADOS_STAND.PRE_RESERVADO); setEmpresasSel([]); setPagina(1);
  };

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / STANDS_POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = filtrados.slice((paginaActual - 1) * STANDS_POR_PAGINA, paginaActual * STANDS_POR_PAGINA);
  const elegidos = stands.filter((s) => seleccionados.has(s.id));

  if (cargando) {
    return (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {elegidos.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Elegidos ({elegidos.length}/{MAX_RESERVA_ADMIN_STANDS}):</span>
          {elegidos.map((stand) => (
            <Badge key={stand.id} variant="secondary" className="gap-1 pr-1">
              <span>{stand.standCode}</span>
              <button type="button" aria-label={`Quitar ${stand.standCode}`} onClick={() => onQuitar(stand.id)}>
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Buscar por código, tipo o pabellón"
            value={busqueda}
            onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto]">
          <MultiSelectBuscable
            opciones={empresasPreReserva}
            value={empresasActivas}
            onChange={(valor) => { setEmpresasSel(valor); setPagina(1); }}
            disabled={empresasPreReserva.length === 0}
            placeholderTodos="Empresa / título (pre-reserva)"
            placeholderVacio="Sin pre-reservas"
            placeholderBusqueda="Buscar empresa o título..."
            ariaLabel="Empresa / título"
          />
          <Select value={pabellon} onValueChange={(valor) => { setPabellon(valor); setPagina(1); }}>
            <SelectTrigger aria-label="Pabellón"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={UI_SENTINEL.TODOS}><span>Todos los pabellones</span></SelectItem>
              {pabellones.map((p) => <SelectItem key={p} value={p}><span>{p}</span></SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={tipo} onValueChange={(valor) => { setTipo(valor); setPagina(1); }}>
            <SelectTrigger aria-label="Tipo"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={UI_SENTINEL.TODOS}><span>Todos los tipos</span></SelectItem>
              {tipos.map((t) => <SelectItem key={t} value={t}><span>{t}</span></SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={estado} onValueChange={(valor) => { setEstado(valor); setPagina(1); }}>
            <SelectTrigger aria-label="Estado"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={UI_SENTINEL.TODOS}><span>Todos los estados</span></SelectItem>
              {ESTADOS_FILTRO.map((e) => <SelectItem key={e.valor} value={e.valor}><span>{e.etiqueta}</span></SelectItem>)}
            </SelectContent>
          </Select>
          <Button type="button" variant="ghost" size="sm" onClick={limpiar} disabled={!hayFiltros}><span>Limpiar</span></Button>
        </div>
      </div>

      {visibles.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay stands disponibles con ese filtro.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {visibles.map((stand) => {
            const activo = seleccionados.has(stand.id);
            return (
              <li key={stand.id}>
                <button
                  type="button"
                  onClick={() => onToggle(stand)}
                  aria-pressed={activo}
                  className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-secondary/50 ${activo ? "bg-primary/5" : ""}`}
                >
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${activo ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                    {activo ? <Check className="h-3.5 w-3.5" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{stand.standCode}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {[normalizarTipoStand(stand.tipoStand), normalizarPabellon(stand.pabellon)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {stand.estado === ESTADOS_STAND.PRE_RESERVADO ? (
                    <Badge variant="outline" className="max-w-[180px] truncate text-[10px]" title={etiquetaPreReserva(stand) ?? undefined}><span>{etiquetaPreReserva(stand) ?? "Pre-reservado"}</span></Badge>
                  ) : null}
                  <span className="shrink-0 text-xs font-medium tabular-nums">
                    {formatearMonto(resolverPrecioStand(stand), MONEDAS_CONTRATO.USD)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {totalPaginas > 1 ? (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{filtrados.length} stands</span>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={paginaActual <= 1} onClick={() => setPagina(paginaActual - 1)} aria-label="Página anterior">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span>{paginaActual} / {totalPaginas}</span>
            <Button type="button" size="sm" variant="outline" disabled={paginaActual >= totalPaginas} onClick={() => setPagina(paginaActual + 1)} aria-label="Página siguiente">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
