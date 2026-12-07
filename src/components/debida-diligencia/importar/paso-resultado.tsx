"use client";

import { Alert, AlertDescription } from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { DdMatrizImportacionResultadoResponseDTO } from "@/types/dto/debida-diligencia";
import { DatoImportacion } from "./importar-comunes";

/** Paso 6: lo que se grabo. */
export function PasoResultado({ resultado }: { resultado: DdMatrizImportacionResultadoResponseDTO }) {
  const fallidas = resultado.fallidas.length;
  return (
    <div className="space-y-3">
      <Alert className={fallidas > 0 ? "border-warning/40 bg-warning/5" : "border-emerald-300 bg-emerald-50"}>
        {fallidas > 0 ? <AlertTriangle className="h-4 w-4 text-warning" /> : <CheckCircle2 className="h-4 w-4 text-emerald-700" />}
        <AlertDescription className="text-xs">
          {fallidas > 0
            ? `Importación grabada con ${fallidas} empresa(s) sin grabar. Corrígelas en el Excel y vuelve a importarlo: lo ya grabado no se duplica.`
            : "Importación grabada. Las DD nuevas quedaron en Documentación recibida y sus vínculos ya están en la matriz."}
        </AlertDescription>
      </Alert>
      <p className="text-[11px] text-muted-foreground">
        <span className="font-medium text-foreground">{resultado.archivo}</span> · {resultado.eventoLabel} · No se enviaron correos.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <DatoImportacion titulo="Creadas" valor={resultado.creadas} detalle="DD nuevas en Documentación recibida" tono="text-emerald-700" />
        <DatoImportacion titulo="Completadas" valor={resultado.completadas} detalle="DD existentes" tono="text-blue-700" />
        <DatoImportacion titulo="Sin cambios" valor={resultado.sinCambios} />
        <DatoImportacion titulo="Omitidas" valor={resultado.omitidas} detalle="El cliente aún llena su DD" tono="text-amber-700" />
        <DatoImportacion titulo="No importadas" valor={resultado.noImportadas} detalle="Por decisión o desmarcadas" />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <DatoImportacion titulo="Vínculos nuevos" valor={resultado.vinculosNuevos} />
        <DatoImportacion titulo="Documentos nuevos" valor={resultado.documentosNuevos} detalle="Links de Drive" />
        <DatoImportacion titulo="Datos completados" valor={resultado.datosCompletados} />
        <DatoImportacion
          titulo="Respuestas con error"
          valor={resultado.errores.length}
          detalle="No se importaron"
          tono={resultado.errores.length > 0 ? "text-destructive" : undefined}
        />
      </div>
      {fallidas > 0 ? (
        <Alert variant="destructive" className="py-2">
          <AlertCircle className="h-3.5 w-3.5" />
          <AlertDescription>
            <p className="text-[11px] font-medium">{fallidas} empresa(s) no se grabaron:</p>
            <ul className="mt-1 max-h-28 list-disc space-y-0.5 overflow-y-auto pl-4 text-[11px]">
              {resultado.fallidas.map((fallida) => (
                <li key={fallida.documento}>
                  Fila {fallida.fila}: {fallida.razonSocial} ({fallida.documento}) — {fallida.mensaje}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
