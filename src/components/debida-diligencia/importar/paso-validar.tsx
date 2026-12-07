"use client";

import { Alert, AlertDescription, Button } from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, CheckCircle2, Download, Info, Loader2 } from "lucide-react";
import type { DdMatrizImportacionSimulacionResponseDTO } from "@/types/dto/debida-diligencia";
import { DatoImportacion } from "./importar-comunes";

interface Props {
  simulacion: DdMatrizImportacionSimulacionResponseDTO;
  descargando: boolean;
  onDescargar: () => void;
}

/** Paso 2: que se leyo del Excel, que no se puede importar y cuantas empresas piden una decision. */
export function PasoValidar({ simulacion, descargando, onDescargar }: Props) {
  const { totales } = simulacion;
  const conAvisos = simulacion.empresas.filter((empresa) => empresa.advertencias.length > 0).length;
  return (
    <div className="space-y-4">
      <p className="text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground">{simulacion.archivo}</span> · {simulacion.eventoLabel}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <DatoImportacion titulo="Respuestas" valor={totales.filas} detalle="Filas del Excel" />
        <DatoImportacion titulo="Empresas" valor={totales.empresas} detalle="Agrupadas por identificador fiscal" />
        <DatoImportacion
          titulo="Con error"
          valor={totales.errores}
          detalle="No se importan"
          tono={totales.errores > 0 ? "text-destructive" : undefined}
        />
        <DatoImportacion
          titulo="Requieren decisión"
          valor={totales.conflictos}
          detalle="Se deciden en el paso 3"
          tono={totales.conflictos > 0 ? "text-amber-700" : undefined}
        />
        <DatoImportacion titulo="Con avisos" valor={conAvisos} detalle="Se revisan en el paso 4" />
      </div>

      {simulacion.errores.length > 0 ? (
        <Alert variant="destructive" className="py-2">
          <AlertCircle className="h-3.5 w-3.5" />
          <AlertDescription>
            <p className="text-[11px] font-medium">{simulacion.errores.length} respuesta(s) no se importan:</p>
            <ul className="mt-1 max-h-40 list-disc space-y-0.5 overflow-y-auto pl-4 text-[11px]">
              {simulacion.errores.map((fila) => (
                <li key={`${fila.fila}-${fila.documento}`}>
                  Fila {fila.fila}: {fila.mensaje}
                  {fila.documento ? ` (${fila.documento})` : ""}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : (
        <Alert className="border-emerald-300 bg-emerald-50 py-2">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
          <AlertDescription className="text-[11px]">Todas las respuestas se pudieron leer.</AlertDescription>
        </Alert>
      )}

      {simulacion.columnasFaltantes.length > 0 ? (
        <p className="text-[11px] text-muted-foreground">
          El Excel no trae estas preguntas ({simulacion.columnasFaltantes.length}): {simulacion.columnasFaltantes.join(" · ")}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-secondary/30 p-3 text-[11px] text-muted-foreground">
        <Info className="h-3.5 w-3.5 shrink-0 text-primary" />
        <p className="min-w-0 flex-1">
          Validar no graba nada. Descarga las observaciones para corregir el Excel o sigue: las respuestas con error no se importan.
        </p>
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-[11px]" onClick={onDescargar} disabled={descargando}>
          {descargando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          <span>Descargar observaciones</span>
        </Button>
      </div>
    </div>
  );
}
