"use client";

import { Badge } from "@nrivera-iimp/ui-kit-iimp";
import {
  BADGE_STYLES,
  DD_MATRIZ_IMPORT_ACCION_ESTILOS,
  DD_MATRIZ_IMPORT_ACCION_LABELS,
  DD_MATRIZ_IMPORT_COINCIDENCIAS,
  DD_MATRIZ_IMPORT_PASO_LABELS,
  type DdMatrizImportAccion,
  type DdMatrizImportPaso,
} from "@/lib/shared/constants";
import type { DdMatrizImportacionEmpresaDTO } from "@/types/dto/debida-diligencia";

const PASOS = Object.entries(DD_MATRIZ_IMPORT_PASO_LABELS).map(([numero, etiqueta]) => ({
  numero: Number(numero) as DdMatrizImportPaso,
  etiqueta,
}));

/** Stepper del asistente de importacion. */
export function PasosImportacion({ actual }: { actual: DdMatrizImportPaso }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-[11px]" aria-label="Pasos de la importación">
      {PASOS.map(({ numero, etiqueta }, indice) => {
        const activo = numero === actual;
        const hecho = numero < actual;
        return (
          <li key={numero} className="flex items-center gap-2">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-semibold ${
                activo
                  ? "border-primary bg-primary text-primary-foreground"
                  : hecho
                    ? "border-primary text-primary"
                    : "border-border text-muted-foreground"
              }`}
              aria-current={activo ? "step" : undefined}
            >
              {numero}
            </span>
            <span className={activo ? "font-semibold text-foreground" : "text-muted-foreground"}>{etiqueta}</span>
            {indice < PASOS.length - 1 ? <span className="text-muted-foreground">›</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

/** Indicador numerico (tarjeta de totales). */
export function DatoImportacion({ titulo, valor, detalle, tono }: { titulo: string; valor: number; detalle?: string; tono?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</p>
      <p className={`mt-0.5 text-lg font-bold tracking-tight ${tono ?? "text-foreground"}`}>{valor}</p>
      {detalle ? <p className="text-[10px] leading-tight text-muted-foreground">{detalle}</p> : null}
    </div>
  );
}

export function BadgeAccion({ accion }: { accion: string }) {
  return (
    <Badge
      variant="outline"
      className={`pointer-events-none text-[10px] ${DD_MATRIZ_IMPORT_ACCION_ESTILOS[accion as DdMatrizImportAccion] ?? BADGE_STYLES.NEUTRAL}`}
    >
      {DD_MATRIZ_IMPORT_ACCION_LABELS[accion as DdMatrizImportAccion] ?? accion}
    </Badge>
  );
}

/** Que es la empresa del Excel respecto de lo registrado. */
export function referenciaEmpresa(empresa: DdMatrizImportacionEmpresaDTO): string {
  if (empresa.expedienteCodigo) return empresa.expedienteCodigo;
  if (empresa.coincidencia === DD_MATRIZ_IMPORT_COINCIDENCIAS.ELEGIDA) return "Empresa registrada (elegida)";
  return empresa.empresaExiste ? "Empresa registrada" : "Empresa nueva";
}

/** Nombre, identificador y filas de la empresa del Excel. */
export function EncabezadoEmpresa({ empresa }: { empresa: DdMatrizImportacionEmpresaDTO }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <span className="min-w-0 max-w-[320px] truncate text-xs font-semibold text-foreground" title={empresa.razonSocial}>
        {empresa.razonSocial}
      </span>
      <span className="text-[11px] text-muted-foreground">{empresa.documento}</span>
      <span className="text-[11px] text-muted-foreground">{referenciaEmpresa(empresa)}</span>
      <span className="text-[10px] text-muted-foreground">
        {empresa.filas.length > 1 ? `Filas ${empresa.filas.join(", ")}` : `Fila ${empresa.filas[0] ?? "-"}`}
      </span>
    </div>
  );
}
