"use client";

import { Button, Checkbox, Input, Label } from "@nrivera-iimp/ui-kit-iimp";
import { CuotasEditor, type CuotaFila } from "@/components/shared/cuotas-editor";
import { SelectorModoCuotas } from "@/components/shared/selector-modo-cuotas";
import {
  DESCUENTO_PORCENTAJE_MAX,
  DESCUENTO_PORCENTAJE_MIN,
  DESCUENTO_PORCENTAJE_PASO,
  TIPOS_DESCUENTO,
  type ModoCuotas,
  type TipoDescuentoGlobal,
} from "@/lib/shared/constants";

interface Props {
  aplicarDescuento: boolean;
  onAplicarDescuento: (valor: boolean) => void;
  tipoDescuento: TipoDescuentoGlobal;
  onTipoDescuento: (valor: TipoDescuentoGlobal) => void;
  valorDescuento: string;
  onValorDescuento: (valor: string) => void;
  descuentoValido: boolean;
  filasCuotas: CuotaFila[];
  onFilasCuotas: (filas: CuotaFila[]) => void;
  modoCuotas: ModoCuotas;
  onModoCuotas: (modo: ModoCuotas) => void;
  total: number;
  /** Neto (sin IGV) de la solicitud: solo con cuotas por monto exacto. */
  montoNeto?: number;
  moneda: string;
  disabled: boolean;
  ayudaCronograma: string;
}

const OPCIONES_TIPO: Array<{ valor: TipoDescuentoGlobal; etiqueta: string }> = [
  { valor: TIPOS_DESCUENTO.PORCENTAJE, etiqueta: "Porcentaje" },
  { valor: TIPOS_DESCUENTO.MONTO, etiqueta: "Monto fijo" },
];

export function PasoCondiciones({
  aplicarDescuento,
  onAplicarDescuento,
  tipoDescuento,
  onTipoDescuento,
  valorDescuento,
  onValorDescuento,
  descuentoValido,
  filasCuotas,
  onFilasCuotas,
  modoCuotas,
  onModoCuotas,
  total,
  montoNeto,
  moneda,
  disabled,
  ayudaCronograma,
}: Props) {
  const esPorcentaje = tipoDescuento === TIPOS_DESCUENTO.PORCENTAJE;
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id="aplicar-descuento"
            checked={aplicarDescuento}
            onCheckedChange={(valor) => onAplicarDescuento(valor === true)}
            disabled={disabled}
          />
          <Label htmlFor="aplicar-descuento" className="text-sm">Aplicar un descuento a toda la solicitud</Label>
        </div>
        {aplicarDescuento ? (
          <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-secondary/30 p-3">
            <div className="flex gap-2">
              {OPCIONES_TIPO.map(({ valor, etiqueta }) => (
                <Button
                  key={valor}
                  type="button"
                  size="sm"
                  variant={tipoDescuento === valor ? "default" : "outline"}
                  disabled={disabled}
                  onClick={() => onTipoDescuento(valor)}
                >
                  <span>{etiqueta}</span>
                </Button>
              ))}
            </div>
            <div className="space-y-1">
              <Label htmlFor="valor-descuento" className="text-xs">{esPorcentaje ? "Porcentaje (%)" : "Monto"}</Label>
              <Input
                id="valor-descuento"
                type="number"
                inputMode="decimal"
                className="h-8 w-32"
                min={esPorcentaje ? DESCUENTO_PORCENTAJE_MIN : 0}
                max={esPorcentaje ? DESCUENTO_PORCENTAJE_MAX : undefined}
                step={esPorcentaje ? DESCUENTO_PORCENTAJE_PASO : "0.01"}
                value={valorDescuento}
                disabled={disabled}
                onChange={(e) => onValorDescuento(e.target.value)}
                aria-invalid={!descuentoValido}
              />
            </div>
            {!descuentoValido ? (
              <p className="w-full text-xs text-destructive">
                {esPorcentaje ? "El porcentaje debe estar entre 0 y 100 (máximo 2 decimales)." : "El monto no puede superar el total sin descuento."}
              </p>
            ) : (
              <p className="w-full text-[11px] text-muted-foreground">Alcanza a los stands y a los auspicios.</p>
            )}
          </div>
        ) : null}
      </section>

      <section className="space-y-3">
        <SelectorModoCuotas modo={modoCuotas} onChange={onModoCuotas} disabled={disabled} />
        <CuotasEditor
          filas={filasCuotas}
          onChange={onFilasCuotas}
          montoTotal={total}
          montoNeto={montoNeto}
          moneda={moneda}
          disabled={disabled}
          ayuda={ayudaCronograma}
        />
      </section>
    </div>
  );
}
