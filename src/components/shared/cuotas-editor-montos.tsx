"use client";

import { useEffect, useRef } from "react";
import { Button, Input, Label, Popover, PopoverContent, PopoverTrigger } from "@nrivera-iimp/ui-kit-iimp";
import { CircleHelp, Plus, Trash2 } from "lucide-react";
import { MAX_CUOTAS_PERSONALIZADAS } from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { calcularCuotasPorMonto, porcentajeVisible } from "@/lib/shared/utils/cuotas";
import { redondear2 } from "@/lib/shared/utils/importes";
import { etiquetaMoneda, formatearMonto } from "@/lib/shared/utils/moneda";
import type { CuotaFila } from "@/components/shared/cuotas-editor-filas";
import {
  agregarCuotaEnFilas,
  cambiarNetoEnFilas,
  filasAlAbrir,
  filasTrasCambioDeBase,
  quitarCuotaEnFilas,
} from "@/components/shared/cuotas-editor-montos-logica";

interface Props {
  filas: CuotaFila[];
  onChange: (filas: CuotaFila[]) => void;
  /** Total con IGV del contrato. */
  montoTotal: number;
  /** Neto (sin IGV) del contrato: lo que reparten las cuotas. */
  montoNeto: number;
  moneda: string;
  disabled: boolean;
  /** Texto de ayuda opcional que se muestra al pulsar el icono "?". */
  ayuda?: string;
}

const aNumero = (texto: string | undefined): number => {
  const valor = Number(texto);
  return Number.isFinite(valor) && valor > 0 ? valor : 0;
};

/**
 * Editor de cuotas por MONTO exacto (stands y auspicios): se teclea el monto sin IGV de cada cuota; el porcentaje y el
 * monto con IGV se calculan. La ultima cuota recibe lo que falta al editar las anteriores.
 */
export function CuotasEditorMontos({ filas, onChange, montoTotal, montoNeto, moneda, disabled, ayuda }: Props) {
  const hoy = dateUtils.todayLimaInputValue();
  const baseRef = useRef<{ neto: number; total: number } | null>(null);
  /** Pasa a true cuando los montos sin IGV ya se derivaron una vez con un neto valido (el plan puede cargar despues de abrir). */
  const derivadoRef = useRef(false);

  /*
   * Al abrir, los montos sin IGV se derivan de los porcentajes vigentes SOLO para mostrarlos: el porcentaje del plan
   * existente no se toca hasta que el usuario edite un monto (guardar sin cambios no mueve ni un centavo).
   * Si despues cambia el contrato con el editor abierto, todo se recalcula; luego manda el usuario.
   */
  useEffect(() => {
    const primeraVez = !derivadoRef.current;
    const cambioBase = baseRef.current?.neto !== montoNeto || baseRef.current?.total !== montoTotal;
    if (!cambioBase && filas.every((fila) => fila.neto !== undefined)) return;
    baseRef.current = { neto: montoNeto, total: montoTotal };
    if (montoNeto <= 0 || filas.length === 0) return;
    derivadoRef.current = true;
    onChange(primeraVez ? filasAlAbrir(filas, montoNeto, montoTotal) : filasTrasCambioDeBase(filas, montoNeto, montoTotal));
  }, [montoNeto, montoTotal, filas, onChange]);

  const netosActuales = filas.map((fila) => fila.neto ?? "");
  const calculo = calcularCuotasPorMonto(netosActuales.map(aNumero), montoNeto, montoTotal);
  const diferencia = redondear2(montoNeto - calculo.sumaNetos);
  const fechasCompletas = filas.every((fila) => fila.fecha.trim() !== "");
  const fechasOk = fechasCompletas && filas.every((fila, i) => (i === 0 ? fila.fecha >= hoy : fila.fecha > (filas[i - 1]?.fecha ?? "")));

  const cambiarNeto = (index: number, valor: string) => {
    onChange(cambiarNetoEnFilas(filas, index, valor, montoNeto, montoTotal));
  };

  const cambiarFecha = (index: number, fecha: string) => {
    onChange(filas.map((fila, i) => (i === index ? { ...fila, fecha } : fila)));
  };

  const agregar = () => {
    if (filas.length >= MAX_CUOTAS_PERSONALIZADAS) return;
    onChange(agregarCuotaEnFilas(filas, montoNeto, montoTotal));
  };

  const quitar = (index: number) => {
    if (filas.length <= 1) return;
    onChange(quitarCuotaEnFilas(filas, index, montoNeto, montoTotal));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Label className="text-xs">
            <span>Cuotas: <strong>{filas.length}</strong></span>
          </Label>
          {ayuda ? (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 rounded-full text-muted-foreground hover:text-foreground"
                  aria-label="Ayuda sobre el cronograma"
                  title="Ayuda sobre el cronograma"
                >
                  <CircleHelp className="h-3.5 w-3.5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" side="bottom" className="w-80 p-3 text-xs leading-relaxed">
                <p className="mb-1 font-semibold text-foreground">Ten en cuenta el flujo de firma</p>
                <p className="text-muted-foreground">{ayuda}</p>
              </PopoverContent>
            </Popover>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1.5 rounded-full text-[11px]"
          disabled={disabled || filas.length >= MAX_CUOTAS_PERSONALIZADAS}
          onClick={agregar}
        >
          <Plus className="h-3 w-3" />
          <span>Agregar cuota</span>
        </Button>
      </div>

      <div className="space-y-2">
        {filas.map((fila, index) => (
          <div key={index} className="flex items-start gap-2 rounded-lg border border-border bg-secondary/30 p-2.5">
            <span className="mt-5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-card text-[11px] font-bold text-foreground">
              {index + 1}
            </span>
            <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor={`cuota-fecha-${index}`} className="text-[10px] text-muted-foreground">
                  <span>Fecha de vencimiento</span>
                </Label>
                <Input
                  id={`cuota-fecha-${index}`}
                  type="date"
                  min={index === 0 ? hoy : (filas[index - 1]?.fecha || hoy)}
                  value={fila.fecha}
                  onChange={(event) => cambiarFecha(index, event.target.value)}
                  className="h-8 text-xs"
                  disabled={disabled}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`cuota-neto-${index}`} className="text-[10px] text-muted-foreground">
                  <span>Monto sin IGV ({etiquetaMoneda(moneda)})</span>
                </Label>
                <Input
                  id={`cuota-neto-${index}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={fila.neto ?? ""}
                  onChange={(event) => cambiarNeto(index, event.target.value)}
                  className="h-8 text-xs"
                  disabled={disabled}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`cuota-monto-${index}`} className="text-[10px] text-muted-foreground">
                  <span>Monto con IGV</span>
                </Label>
                <Input id={`cuota-monto-${index}`} value={fila.monto} readOnly tabIndex={-1} className="h-8 bg-muted/40 text-xs" aria-readonly />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`cuota-porcentaje-${index}`} className="text-[10px] text-muted-foreground">
                  <span>Porcentaje</span>
                </Label>
                <Input
                  id={`cuota-porcentaje-${index}`}
                  value={fila.porcentaje ? `${porcentajeVisible(Number(fila.porcentaje))} %` : ""}
                  readOnly
                  tabIndex={-1}
                  className="h-8 bg-muted/40 text-xs"
                  aria-readonly
                />
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="mt-5 h-7 w-7 shrink-0 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              title="Quitar cuota"
              disabled={disabled || filas.length <= 1}
              onClick={() => quitar(index)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
      </div>

      <div className="space-y-1 text-[11px]">
        <p className={calculo.cuadra ? "font-medium text-success" : "font-medium text-warning"}>
          <span>
            Suma sin IGV: {formatearMonto(calculo.sumaNetos, moneda, { decimales: 2 })} de {formatearMonto(montoNeto, moneda, { decimales: 2 })}
            {diferencia > 0 ? ` · faltan ${formatearMonto(diferencia, moneda, { decimales: 2 })}` : ""}
            {diferencia < 0 ? ` · te pasas ${formatearMonto(Math.abs(diferencia), moneda, { decimales: 2 })}` : ""}
          </span>
        </p>
        <p className="text-muted-foreground">
          <span>Total con IGV: {formatearMonto(montoTotal, moneda, { decimales: 2 })}. El porcentaje de cada cuota se calcula a partir de su monto; la última cuota recibe lo que falta.</span>
        </p>
        {!fechasOk ? <p className="text-warning">La primera cuota puede ser hoy; las siguientes deben ir en orden ascendente.</p> : null}
      </div>
    </div>
  );
}
