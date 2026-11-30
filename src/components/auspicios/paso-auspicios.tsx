"use client";

import { Check, Gem, RefreshCw } from "lucide-react";
import { Badge, Button, Input, Skeleton } from "@nrivera-iimp/ui-kit-iimp";
import { AUSPICIO_IMPORTE_MAX, MAX_AUSPICIOS_SOLICITUD } from "@/lib/shared/constants";
import { etiquetaMoneda, monedaContratoDesdeSimbolo } from "@/lib/shared/utils/moneda";
import type { AuspicioCatalogo, AuspicioElegido } from "./tipos";

interface Props {
  catalogo: AuspicioCatalogo[];
  cargando: boolean;
  elegidos: AuspicioElegido[];
  onToggle: (auspicio: AuspicioCatalogo) => void;
  onImporte: (codAuspicio: number, importe: string) => void;
  onReintentar: () => void;
}

export function PasoAuspicios({ catalogo, cargando, elegidos, onToggle, onImporte, onReintentar }: Props) {
  if (cargando) {
    return (
      <div className="grid gap-3 sm:grid-cols-2" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 w-full" />)}
      </div>
    );
  }

  if (catalogo.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-sm text-muted-foreground">
        <Gem className="h-8 w-8" />
        <p>No hay auspicios disponibles para este evento.</p>
        <Button type="button" variant="outline" size="sm" onClick={onReintentar}>
          <RefreshCw className="mr-1 h-3.5 w-3.5" />
          <span>Reintentar</span>
        </Button>
      </div>
    );
  }

  const limiteAlcanzado = elegidos.length >= MAX_AUSPICIOS_SOLICITUD;

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Toca un auspicio para agregarlo y escribe el importe pactado (sin IGV).
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {catalogo.map((auspicio) => {
          const elegido = elegidos.find((e) => e.codAuspicio === auspicio.codigo);
          const bloqueado = !elegido && limiteAlcanzado;
          const moneda = monedaContratoDesdeSimbolo(auspicio.moneda);
          return (
            <div
              key={auspicio.codigo}
              className={`rounded-lg border p-3 transition-colors ${elegido ? "border-primary bg-primary/5" : "bg-card"} ${bloqueado ? "opacity-50" : ""}`}
            >
              <button
                type="button"
                disabled={bloqueado}
                aria-pressed={Boolean(elegido)}
                onClick={() => onToggle(auspicio)}
                className="flex w-full items-start gap-3 text-left"
              >
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${elegido ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                  {elegido ? <Check className="h-3.5 w-3.5" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{auspicio.nombre}</span>
                  <span className="block text-xs text-muted-foreground">{auspicio.tipo}</span>
                </span>
                <Badge variant="secondary" className="shrink-0 text-[10px]"><span>{etiquetaMoneda(moneda)}</span></Badge>
              </button>
              {elegido ? (
                <div className="mt-3 flex items-center gap-2 pl-8">
                  <label htmlFor={`importe-${auspicio.codigo}`} className="text-xs text-muted-foreground">Importe</label>
                  <Input
                    id={`importe-${auspicio.codigo}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={AUSPICIO_IMPORTE_MAX}
                    step="0.01"
                    className="h-8 w-36"
                    value={elegido.importe}
                    onChange={(e) => onImporte(auspicio.codigo, e.target.value)}
                    placeholder="0.00"
                    autoFocus
                  />
                  <span className="text-xs text-muted-foreground">{etiquetaMoneda(elegido.moneda)}</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {limiteAlcanzado ? (
        <p className="text-xs text-warning">Máximo {MAX_AUSPICIOS_SOLICITUD} auspicios por solicitud.</p>
      ) : null}
    </div>
  );
}
