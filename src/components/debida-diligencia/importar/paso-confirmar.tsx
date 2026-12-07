"use client";

import { Alert, AlertDescription } from "@nrivera-iimp/ui-kit-iimp";
import { Info } from "lucide-react";
import { DD_MATRIZ_IMPORT_ACCION_LABELS, type DdMatrizImportAccion } from "@/lib/shared/constants";
import { ddImportDecisiones } from "@/lib/shared/utils/dd-matriz-importacion-decisiones";
import type { DdMatrizImportacionSimulacionResponseDTO } from "@/types/dto/debida-diligencia";
import { DatoImportacion } from "./importar-comunes";

interface Props {
  /** Simulacion con las decisiones y la seleccion: lo que graba el servidor. */
  final: DdMatrizImportacionSimulacionResponseDTO;
}

/** Paso 5: totales finales del servidor y lo que no se importa, antes de grabar. */
export function PasoConfirmar({ final }: Props) {
  const { totales } = final;
  const fuera = final.empresas.filter((empresa) => !ddImportDecisiones.graba(empresa));
  return (
    <div className="space-y-4">
      <p className="text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground">{final.archivo}</span> · {final.eventoLabel}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <DatoImportacion titulo="Se crean" valor={totales.crear} detalle="DD nuevas en Documentación recibida" tono="text-emerald-700" />
        <DatoImportacion titulo="Se completan" valor={totales.completar} detalle="DD existentes" tono="text-blue-700" />
        <DatoImportacion titulo="Vínculos nuevos" valor={totales.vinculosNuevos} />
        <DatoImportacion titulo="Documentos nuevos" valor={totales.documentosNuevos} detalle="Links de Drive" />
        <DatoImportacion titulo="Datos a completar" valor={totales.datosCompletar} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <DatoImportacion titulo="Sin cambios" valor={totales.sinCambios} />
        <DatoImportacion titulo="Se omiten" valor={totales.omitir} detalle="El cliente aún llena su DD" tono="text-amber-700" />
        <DatoImportacion titulo="No se importan" valor={totales.noImportar} detalle="Por decisión o desmarcadas" />
        <DatoImportacion
          titulo="Diferencias"
          valor={totales.diferencias}
          detalle="No se aplican"
          tono={totales.diferencias > 0 ? "text-amber-700" : undefined}
        />
        <DatoImportacion
          titulo="Respuestas con error"
          valor={totales.errores}
          detalle="No se importan"
          tono={totales.errores > 0 ? "text-destructive" : undefined}
        />
      </div>

      {fuera.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            No se graba ({fuera.length})
          </p>
          <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2 text-[11px]">
            {fuera.map((empresa) => (
              <li key={empresa.documento} className="flex flex-wrap gap-x-2">
                <span className="font-medium text-foreground">{empresa.razonSocial}</span>
                <span className="text-muted-foreground">({empresa.documento})</span>
                <span className="text-muted-foreground">
                  — {DD_MATRIZ_IMPORT_ACCION_LABELS[empresa.accion as DdMatrizImportAccion] ?? empresa.accion}
                  {empresa.motivo ? `: ${empresa.motivo}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Alert className="py-2">
        <Info className="h-3.5 w-3.5 text-primary" />
        <AlertDescription className="text-[11px]">
          Lo registrado no se pisa y no se envían correos. Tus decisiones quedan en el lote de importación y en el historial de cada DD.
        </AlertDescription>
      </Alert>
    </div>
  );
}
