"use client";

import { useRef } from "react";
import { Button } from "@nrivera-iimp/ui-kit-iimp";
import { Download, Info, Loader2, Upload } from "lucide-react";
import { DD_MATRIZ_IMPORTACION } from "@/lib/shared/constants";
import { DdEventoSelect } from "../dd-evento-select";

interface Props {
  evento: string;
  file: File | null;
  descargandoFormato: boolean;
  onEvento: (valor: string) => void;
  onArchivo: (archivo: File | null) => void;
  onDescargarFormato: () => void;
}

/** Paso 1: evento destino y Excel de respuestas del formulario. */
export function PasoSubir({ evento, file, descargandoFormato, onEvento, onArchivo, onDescargarFormato }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Evento destino *</p>
        <DdEventoSelect value={evento} onChange={onEvento} />
      </div>
      <div className="space-y-1.5">
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Excel a importar *</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => inputRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" />
            <span>{file ? "Cambiar archivo" : "Seleccionar Excel"}</span>
          </Button>
          {file ? <span className="min-w-0 truncate text-[11px] text-foreground">{file.name}</span> : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto h-8 gap-1.5 text-xs text-primary"
            onClick={onDescargarFormato}
            disabled={descargandoFormato}
          >
            {descargandoFormato ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>Descargar formato</span>
          </Button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={DD_MATRIZ_IMPORTACION.ACCEPT}
          className="hidden"
          onChange={(e) => {
            const seleccionado = e.target.files?.[0] ?? null;
            e.target.value = "";
            onArchivo(seleccionado);
          }}
        />
      </div>
      <div className="flex gap-2 rounded-lg border border-border bg-secondary/30 p-3 text-[11px] text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
        <div className="space-y-1">
          <p>
            Sube el Excel de respuestas del formulario de debida diligencia (en Google Sheets: Archivo › Descargar › Microsoft Excel). Una fila por respuesta.
          </p>
          <p>
            Después validas el archivo, decides qué hacer con las empresas dudosas (RUC repetido, posible duplicada, DD del portal en curso, cerrada o en otro evento) y eliges qué se importa. Nada se graba hasta confirmar.
          </p>
          <p>
            Si la DD ya existe solo se completa lo que está vacío; lo distinto se muestra y no se aplica. Los documentos quedan como links de Google Drive. No se envían correos.
          </p>
        </div>
      </div>
    </div>
  );
}
