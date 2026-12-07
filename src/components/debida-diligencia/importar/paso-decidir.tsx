"use client";

import { useMemo, useState } from "react";
import { Alert, AlertDescription, Badge, Button, RadioGroup, RadioGroupItem } from "@nrivera-iimp/ui-kit-iimp";
import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import {
  BADGE_STYLES,
  DD_MATRIZ_IMPORTACION,
  DD_MATRIZ_IMPORT_CONFLICTOS,
  DD_MATRIZ_IMPORT_CONFLICTO_LABELS,
} from "@/lib/shared/constants";
import { ddImportDecisiones, type DdImportElecciones } from "@/lib/shared/utils/dd-matriz-importacion-decisiones";
import type { DdMatrizImportacionConflictoDTO, DdMatrizImportacionEmpresaDTO } from "@/types/dto/debida-diligencia";
import { DdRadioIndicator } from "../dd-radio-indicator";
import { EncabezadoEmpresa } from "./importar-comunes";

interface Props {
  empresas: DdMatrizImportacionEmpresaDTO[];
  elecciones: DdImportElecciones;
  /** Aviso tras volver a simular (decisiones nuevas o invalidas). */
  aviso: string | null;
  onElegir: (documento: string, tipo: string, valor: string) => void;
  onRecomendadas: (tipo: string) => void;
}

const TIPOS = Object.values(DD_MATRIZ_IMPORT_CONFLICTOS);

function Conflicto({
  documento,
  conflicto,
  valor,
  onElegir,
}: {
  documento: string;
  conflicto: DdMatrizImportacionConflictoDTO;
  valor: string;
  onElegir: (documento: string, tipo: string, valor: string) => void;
}) {
  const valido = conflicto.opciones.some((opcion) => opcion.valor === valor);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className={`pointer-events-none text-[10px] ${BADGE_STYLES.WARNING}`}>
          {conflicto.titulo}
        </Badge>
        <span className="text-[11px] text-muted-foreground">{conflicto.mensaje}</span>
      </div>
      <RadioGroup
        value={valido ? valor : ""}
        onValueChange={(nuevo) => onElegir(documento, conflicto.tipo, nuevo)}
        className="grid gap-2 sm:grid-cols-2"
        aria-label={conflicto.titulo}
      >
        {conflicto.opciones.map((opcion) => {
          const elegida = valido && valor === opcion.valor;
          return (
            <label
              key={opcion.valor}
              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border bg-card p-2.5 transition-colors hover:bg-secondary/40 ${
                elegida ? "border-primary ring-1 ring-primary" : "border-border"
              }`}
            >
              <RadioGroupItem value={opcion.valor} className="sr-only" />
              <span className="mt-0.5">
                <DdRadioIndicator selected={elegida} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-foreground">
                  <span>{opcion.etiqueta}</span>
                  {conflicto.recomendada === opcion.valor ? (
                    <Badge variant="outline" className={`pointer-events-none text-[10px] ${BADGE_STYLES.SUCCESS}`}>
                      Recomendada
                    </Badge>
                  ) : null}
                </span>
                {opcion.detalle ? <span className="mt-0.5 block text-[11px] text-muted-foreground">{opcion.detalle}</span> : null}
              </span>
            </label>
          );
        })}
      </RadioGroup>
    </div>
  );
}

/** Paso 3: el usuario resuelve cada empresa dudosa antes de elegir que se importa. */
export function PasoDecidir({ empresas, elecciones, aviso, onElegir, onRecomendadas }: Props) {
  const [visibles, setVisibles] = useState<number>(DD_MATRIZ_IMPORTACION.PAGINA_REVISION);
  const conConflictos = useMemo(() => empresas.filter((empresa) => empresa.conflictos.length > 0), [empresas]);
  const progreso = ddImportDecisiones.progreso(conConflictos, elecciones);

  const porTipo = TIPOS.map((tipo) => {
    const delTipo = conConflictos.filter((empresa) => empresa.conflictos.some((conflicto) => conflicto.tipo === tipo));
    return {
      tipo,
      total: delTipo.length,
      conRecomendada: ddImportDecisiones.conRecomendadas(delTipo, elecciones, tipo).aplicadas,
    };
  }).filter((grupo) => grupo.total > 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs text-foreground">
          <span className="font-semibold">{progreso.resueltos}</span> de {progreso.total} decisión(es) tomada(s) en{" "}
          {conConflictos.length} empresa(s).
        </p>
        {progreso.resueltos === progreso.total ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Todo decidido
          </span>
        ) : null}
      </div>

      {aviso ? (
        <Alert className="border-warning/40 bg-warning/5 py-2">
          <AlertTriangle className="h-3.5 w-3.5 text-warning" />
          <AlertDescription className="text-[11px]">{aviso}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Aplicar la opción recomendada">
        {porTipo.map((grupo) => (
          <Button
            key={grupo.tipo}
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-[11px]"
            disabled={grupo.conRecomendada === 0}
            onClick={() => onRecomendadas(grupo.tipo)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {DD_MATRIZ_IMPORT_CONFLICTO_LABELS[grupo.tipo]}: usar la recomendada en todas ({grupo.conRecomendada})
            </span>
          </Button>
        ))}
      </div>

      <ul className="space-y-3">
        {conConflictos.slice(0, visibles).map((empresa) => {
          const resuelta = ddImportDecisiones.empresaResuelta(empresa, elecciones);
          return (
            <li
              key={empresa.documento}
              className={`space-y-3 rounded-lg border p-3 ${resuelta ? "border-border" : "border-warning/50 bg-warning/5"}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <EncabezadoEmpresa empresa={empresa} />
                {resuelta ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-label="Decidida" />
                ) : (
                  <span className="text-[10px] font-medium text-amber-700">Pendiente</span>
                )}
              </div>
              {empresa.conflictos.map((conflicto) => (
                <Conflicto
                  key={conflicto.tipo}
                  documento={empresa.documento}
                  conflicto={conflicto}
                  valor={elecciones[empresa.documento]?.[conflicto.tipo] ?? ""}
                  onElegir={onElegir}
                />
              ))}
            </li>
          );
        })}
      </ul>
      {conConflictos.length > visibles ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-[11px]"
            onClick={() => setVisibles((actual) => actual + DD_MATRIZ_IMPORTACION.PAGINA_REVISION)}
          >
            Mostrar más ({conConflictos.length - visibles} restantes)
          </Button>
        </div>
      ) : null}
    </div>
  );
}
