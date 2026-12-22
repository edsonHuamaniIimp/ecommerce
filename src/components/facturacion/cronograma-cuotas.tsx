"use client";

import type { Dispatch, ReactNode, SetStateAction } from "react";
import { Button, Input, Label } from "@nrivera-iimp/ui-kit-iimp";
import { Equal, FileText, History, Lock, Plus, Trash2 } from "lucide-react";
import {
  BLOQUEOS_CUOTA_EDICION_LABELS,
  CUOTAS_PORCENTAJE_PASO,
  CUOTAS_PORCENTAJE_TOTAL,
  ESTADO_CUOTA_LABELS,
  MAX_CUOTAS_PERSONALIZADAS,
  TIPOS_DOCUMENTO_EDICION_CUOTAS,
  TIPOS_DOCUMENTO_EDICION_CUOTAS_LABELS,
} from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import type { CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";
import { redondear2 } from "@/lib/shared/utils/importes";
import { etiquetaMoneda, type MonedaContrato } from "@/lib/shared/utils/moneda";
import {
  agregarCuota,
  cambiarFecha,
  cambiarMonto,
  cambiarPorcentaje,
  fechaMinima,
  quitarCuota,
  repartirIgual,
  resumenFilas,
  type FilaCronograma,
} from "@/components/facturacion/editar-cuotas-logica";
import type { CuotaVersionDTO, VersionCuotasDTO } from "@/types/dto/facturacion";

/*
 * Piezas del editor de cuotas que comparten el lapiz de Facturacion (con adenda) y el de Solicitudes (sin adenda):
 * filas del cronograma, tarjetas del historial y comparacion de versiones.
 */

/* Mismo estilo de pestanas que el panel de detalle de solicitudes. */
export const CLASE_PESTANA =
  "group relative flex h-auto min-w-0 items-center justify-center gap-1.5 rounded-none border-b-2 border-transparent bg-transparent px-1.5 pt-2.5 pb-2 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:text-primary data-[state=active]:shadow-none";
export const CLASE_CONTADOR =
  "inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-semibold tabular-nums leading-none text-foreground ring-1 ring-border group-data-[state=active]:bg-primary group-data-[state=active]:text-primary-foreground group-data-[state=active]:ring-primary";

export const ETIQUETA_ADENDA = TIPOS_DOCUMENTO_EDICION_CUOTAS_LABELS[TIPOS_DOCUMENTO_EDICION_CUOTAS.ADENDA];

/** Cronograma (numero, monto, fecha) de las filas del editor. */
export function aCronograma(filas: FilaCronograma[]): CuotaCronograma[] {
  return filas.map((f, i) => ({ numero: i + 1, monto: redondear2(Number(f.monto)), fechaVencimiento: f.fecha || null }));
}

/** Seccion del panel lateral: titulo, acciones y contenido. */
export function SeccionPanel({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) {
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

interface CronogramaEditorProps {
  filas: FilaCronograma[];
  onCambiar: Dispatch<SetStateAction<FilaCronograma[]>>;
  total: number;
  moneda: MonedaContrato;
  editable: boolean;
  /** Porcentajes enteros (stands regulares: el SIE no acepta decimales). */
  entero: boolean;
  /** AAAA-MM-DD (Lima). */
  hoy: string;
  /** Error del cronograma nuevo en lenguaje de usuario. */
  error: string | null;
  /** Prefijo de los id de los campos (dos editores no comparten id). */
  idPrefijo: string;
  monto: (valor: number) => string;
}

/** Filas del cronograma con fecha, porcentaje y monto: agregar, quitar, repartir y totales. */
export function CronogramaEditor({ filas, onCambiar, total, moneda, editable, entero, hoy, error, idPrefijo, monto }: CronogramaEditorProps) {
  const resumen = resumenFilas(filas, total);
  const cuadra = Math.abs(resumen.diferencia) < 0.005;
  /* Una cuota se puede quitar si no esta fija y ninguna fija va despues (quitarla renumeraria a la fija). */
  const ultimaFija = filas.reduce((ultima, f, i) => (f.bloqueo ? i : ultima), -1);

  return (
    <SeccionPanel
      titulo={`Cronograma · ${filas.length} ${filas.length === 1 ? "cuota" : "cuotas"}`}
      extra={editable ? (
        <div className="flex gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 rounded-full text-[11px]"
            onClick={() => onCambiar((actuales) => repartirIgual(actuales, total, entero))}
            title="Reparte lo que no está fijo en partes iguales entre las cuotas editables"
          >
            <Equal className="h-3 w-3" />
            <span>Repartir igual</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 rounded-full text-[11px]"
            onClick={() => onCambiar((actuales) => agregarCuota(actuales, total, hoy, entero))}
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
                  <Label htmlFor={`${idPrefijo}-fecha-${f.clave}`} className="text-[10px] text-muted-foreground">
                    <span>Fecha de vencimiento</span>
                  </Label>
                  <Input
                    id={`${idPrefijo}-fecha-${f.clave}`}
                    type="date"
                    min={fija ? undefined : fechaMinima(filas, i, hoy)}
                    className="h-8 text-xs"
                    value={f.fecha}
                    disabled={fija}
                    onChange={(e) => onCambiar((actuales) => cambiarFecha(actuales, i, e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${idPrefijo}-porcentaje-${f.clave}`} className="text-[10px] text-muted-foreground">
                    <span>Porcentaje</span>
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id={`${idPrefijo}-porcentaje-${f.clave}`}
                      type="number"
                      min={entero ? 1 : CUOTAS_PORCENTAJE_PASO}
                      max={CUOTAS_PORCENTAJE_TOTAL}
                      step={entero ? 1 : CUOTAS_PORCENTAJE_PASO}
                      inputMode={entero ? "numeric" : "decimal"}
                      className="h-8 text-xs"
                      value={f.porcentaje}
                      disabled={fija}
                      onChange={(e) => onCambiar((actuales) => cambiarPorcentaje(actuales, i, e.target.value, total, entero))}
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${idPrefijo}-monto-${f.clave}`} className="text-[10px] text-muted-foreground">
                    <span>Monto ({etiquetaMoneda(moneda)})</span>
                  </Label>
                  <Input
                    id={`${idPrefijo}-monto-${f.clave}`}
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    className="h-8 text-xs"
                    value={f.monto}
                    disabled={fija}
                    readOnly={entero}
                    title={entero ? "Se calcula del porcentaje" : undefined}
                    onChange={(e) => onCambiar((actuales) => cambiarMonto(actuales, i, e.target.value, total))}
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
                onClick={() => onCambiar((actuales) => quitarCuota(actuales, i, total))}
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
          Suma de montos: {monto(resumen.sumaMontos)} de {monto(total)}
          {!cuadra && <> · {resumen.diferencia > 0 ? "falta" : "sobra"} {monto(Math.abs(resumen.diferencia))}</>}
        </div>
      </div>
      {error && cuadra && (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">{error}</p>
      )}
    </SeccionPanel>
  );
}

/** Un cambio del historial: versiones, motivo, adendas y cronogramas antes/despues. */
export function TarjetaVersion({ version: v, monto }: { version: VersionCuotasDTO; monto: (valor: number) => string }) {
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
export function ListaAdendas({ documentos }: { documentos: Array<{ nombre: string; url: string }> }) {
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
export function CronogramaVersion({ titulo, cuotas, monto }: { titulo: string; cuotas: CuotaVersionDTO[]; monto: (valor: number) => string }) {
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
