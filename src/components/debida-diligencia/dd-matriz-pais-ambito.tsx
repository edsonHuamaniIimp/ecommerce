"use client";

import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@nrivera-iimp/ui-kit-iimp";
import { Globe2, RefreshCw } from "lucide-react";
import { PaisSelect } from "@/components/shared/pais-select";
import { DD_MATRIZ_AMBITO_LABELS } from "@/lib/shared/constants";
import { nombrePais } from "@/lib/shared/utils/pais";
import type { DdMatrizEvaluacionDetalleDTO } from "@/types/dto/debida-diligencia";

/** Cambio de identidad que SIG aplica sobre el vinculo. `pais: ""` vuelve al valor automatico. */
export type DdMatrizCambioPaisAmbito = { pais: string } | { ambito: string };

interface Props {
  detalle: DdMatrizEvaluacionDetalleDTO;
  guardando: boolean;
  onCambiar: (cambio: DdMatrizCambioPaisAmbito) => void;
}

/**
 * País y ámbito del vínculo. El ámbito decide qué listas restrictivas aplican; SIG puede
 * corregirlo cuando el dato automático (documento / país de constitución) no es el correcto.
 */
export function DdMatrizPaisAmbito({ detalle, guardando, onCambiar }: Props) {
  const editable = detalle.permisos.editarIdentidad && !guardando;
  const corregido = detalle.paisEditado || detalle.ambitoEditado;
  const origen = corregido
    ? "Corregido manualmente por SIG"
    : detalle.pais
      ? `Automático (${nombrePais(detalle.pais)})`
      : "Automático (sin país conocido)";

  return (
    <Card>
      <CardHeader className="rounded-t-xl border-b border-border bg-secondary/30 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-bold">
          <Globe2 className="h-4 w-4 text-primary" />
          País y ámbito
        </CardTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          El ámbito define qué listas restrictivas aplican. Origen del dato: {origen}.
        </p>
      </CardHeader>
      <CardContent className="grid gap-3 pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="space-y-1">
          <Label htmlFor="dd-vinculo-pais" className="text-[10px] font-medium uppercase text-muted-foreground">
            <span>País</span>
          </Label>
          <PaisSelect
            id="dd-vinculo-pais"
            value={detalle.pais ?? ""}
            disabled={!editable}
            onChange={(codigo) => {
              if (codigo && codigo !== detalle.pais) onCambiar({ pais: codigo });
            }}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="dd-vinculo-ambito" className="text-[10px] font-medium uppercase text-muted-foreground">
            <span>Ámbito del vínculo</span>
          </Label>
          <Select
            value={detalle.ambito}
            disabled={!editable}
            onValueChange={(ambito) => {
              if (ambito && ambito !== detalle.ambito) onCambiar({ ambito });
            }}
          >
            <SelectTrigger id="dd-vinculo-ambito" className="h-9 border-border text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(DD_MATRIZ_AMBITO_LABELS).map(([codigo, label]) => (
                <SelectItem key={codigo} value={codigo}>
                  <span>{label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {detalle.permisos.editarIdentidad && corregido ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs"
            disabled={guardando}
            onClick={() => onCambiar({ pais: "" })}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Restablecer automático</span>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
