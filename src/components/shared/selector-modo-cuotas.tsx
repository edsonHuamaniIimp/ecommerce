"use client";

import { Button, Label } from "@nrivera-iimp/ui-kit-iimp";
import { MODOS_CUOTAS, MODOS_CUOTAS_AYUDA, MODOS_CUOTAS_LABELS, type ModoCuotas } from "@/lib/shared/constants";

interface Props {
  modo: ModoCuotas;
  onChange: (modo: ModoCuotas) => void;
  disabled?: boolean;
}

const OPCIONES: ModoCuotas[] = [MODOS_CUOTAS.PORCENTAJE, MODOS_CUOTAS.MONTO];

/** "Cuotas por": porcentaje (de siempre) o monto exacto sin IGV. Solo en solicitudes de stands y auspicios. */
export function SelectorModoCuotas({ modo, onChange, disabled = false }: Props) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Label className="text-xs">
          <span>Cuotas por</span>
        </Label>
        <div className="flex gap-2" role="group" aria-label="Cuotas por">
          {OPCIONES.map((opcion) => (
            <Button
              key={opcion}
              type="button"
              size="sm"
              variant={modo === opcion ? "default" : "outline"}
              aria-pressed={modo === opcion}
              disabled={disabled}
              onClick={() => onChange(opcion)}
            >
              <span>{MODOS_CUOTAS_LABELS[opcion]}</span>
            </Button>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">{MODOS_CUOTAS_AYUDA[modo]}</p>
    </div>
  );
}
