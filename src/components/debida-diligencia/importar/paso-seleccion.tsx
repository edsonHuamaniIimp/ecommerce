"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AlertDescription,
  Badge,
  Button,
  Checkbox,
} from "@nrivera-iimp/ui-kit-iimp";
import { AlertTriangle, ExternalLink } from "lucide-react";
import {
  BADGE_STYLES,
  DD_MATRIZ_IMPORTACION,
  DD_MATRIZ_IMPORT_ACCIONES,
  DD_MATRIZ_IMPORT_DATO_ACCIONES,
  DD_MATRIZ_IMPORT_DOCUMENTO_ACCION_ESTILOS,
  DD_MATRIZ_IMPORT_DOCUMENTO_ACCION_LABELS,
  DD_MATRIZ_IMPORT_FILTROS,
  DD_MATRIZ_IMPORT_FILTRO_LABELS,
  DD_MATRIZ_IMPORT_VINCULO_ACCIONES,
  DD_MATRIZ_IMPORT_VINCULO_ACCION_ESTILOS,
  DD_MATRIZ_IMPORT_VINCULO_ACCION_LABELS,
  type DdMatrizImportDocumentoAccion,
  type DdMatrizImportFiltro,
  type DdMatrizImportVinculoAccion,
} from "@/lib/shared/constants";
import { ddImportDecisiones, type DdImportSeleccion } from "@/lib/shared/utils/dd-matriz-importacion-decisiones";
import type { DdMatrizImportacionDatoDTO, DdMatrizImportacionEmpresaDTO } from "@/types/dto/debida-diligencia";
import { BadgeAccion, EncabezadoEmpresa } from "./importar-comunes";

interface Props {
  empresas: DdMatrizImportacionEmpresaDTO[];
  seleccion: DdImportSeleccion;
  onCambiar: (seleccion: DdImportSeleccion) => void;
}

type Marcar = (clave: string, marcado: boolean) => void;

const tieneDiferencias = (datos: DdMatrizImportacionDatoDTO[]) =>
  datos.some((dato) => dato.accion === DD_MATRIZ_IMPORT_DATO_ACCIONES.DIFERENCIA);

function coincideFiltro(empresa: DdMatrizImportacionEmpresaDTO, filtro: DdMatrizImportFiltro, excluida: boolean): boolean {
  if (filtro === DD_MATRIZ_IMPORT_FILTROS.TODAS) return true;
  if (filtro === DD_MATRIZ_IMPORT_FILTROS.AVISOS) {
    return (
      empresa.advertencias.length > 0 ||
      tieneDiferencias(empresa.datos) ||
      empresa.vinculos.some((vinculo) => tieneDiferencias(vinculo.datos))
    );
  }
  if (excluida) return filtro === DD_MATRIZ_IMPORT_FILTROS.NO_IMPORTAR;
  return empresa.accion === filtro;
}

/** Fila con casilla: deshabilitada si el item no se graba (ya cargado, sin cambios o diferencia). */
function Item({
  clave,
  marcado,
  habilitado,
  onMarcar,
  children,
}: {
  clave: string | null;
  marcado: boolean;
  habilitado: boolean;
  onMarcar: Marcar;
  children: ReactNode;
}) {
  const activo = habilitado && clave !== null;
  return (
    <li className="flex items-start gap-2">
      <Checkbox
        className="mt-0.5"
        checked={clave !== null && marcado}
        disabled={!activo}
        aria-label="Importar este ítem"
        onCheckedChange={(valor) => {
          if (clave) onMarcar(clave, valor === true);
        }}
      />
      <div className={`min-w-0 flex-1 ${clave === null ? "opacity-70" : ""}`}>{children}</div>
    </li>
  );
}

function TextoDato({ dato }: { dato: DdMatrizImportacionDatoDTO }) {
  if (dato.accion === DD_MATRIZ_IMPORT_DATO_ACCIONES.DIFERENCIA) {
    return (
      <span className="flex flex-wrap items-baseline gap-x-2 text-[11px]">
        <span className="font-medium text-foreground">{dato.etiqueta}:</span>
        <span className="text-muted-foreground">registrado «{dato.actual}», Excel «{dato.excel}»</span>
        <Badge variant="outline" className={`pointer-events-none text-[10px] ${BADGE_STYLES.WARNING}`}>
          Diferencia · no se aplica
        </Badge>
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 text-[11px]">
      <span className="font-medium text-foreground">{dato.etiqueta}:</span>
      <span className="text-foreground">{dato.excel}</span>
      <Badge variant="outline" className={`pointer-events-none text-[10px] ${BADGE_STYLES.INFO}`}>
        Se completa
      </Badge>
    </span>
  );
}

function Titulo({ children }: { children: ReactNode }) {
  return <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>;
}

function DetalleSeleccion({
  empresa,
  fuera,
  habilitado,
  onMarcar,
}: {
  empresa: DdMatrizImportacionEmpresaDTO;
  fuera: ReadonlySet<string>;
  habilitado: boolean;
  onMarcar: Marcar;
}) {
  const marcado = (clave: string | null) => clave !== null && !fuera.has(clave);
  return (
    <div className="space-y-3 text-xs">
      {empresa.motivo ? <p className="text-muted-foreground">{empresa.motivo}</p> : null}
      {empresa.advertencias.length > 0 ? (
        <Alert className="border-warning/40 bg-warning/5 py-2">
          <AlertTriangle className="h-3.5 w-3.5 text-warning" />
          <AlertDescription>
            <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
              {empresa.advertencias.map((aviso) => (
                <li key={aviso}>{aviso}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
      {empresa.datos.length > 0 ? (
        <div className="space-y-1">
          <Titulo>Datos de la DD</Titulo>
          <ul className="space-y-1">
            {empresa.datos.map((dato) => (
              <Item key={dato.campo} clave={dato.clave} marcado={marcado(dato.clave)} habilitado={habilitado} onMarcar={onMarcar}>
                <TextoDato dato={dato} />
              </Item>
            ))}
          </ul>
        </div>
      ) : null}
      {empresa.vinculos.length > 0 ? (
        <div className="space-y-1.5">
          <Titulo>Vínculos</Titulo>
          <ul className="space-y-2">
            {empresa.vinculos.map((vinculo) => (
              <Item
                key={`${vinculo.tipo}-${vinculo.documento ?? vinculo.nombre}`}
                clave={vinculo.clave}
                marcado={marcado(vinculo.clave)}
                habilitado={habilitado}
                onMarcar={onMarcar}
              >
                <div className="rounded-md border border-border p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{vinculo.nombre}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {[vinculo.documento, vinculo.tipoDocumento].filter(Boolean).join(" - ") || "Sin documento"}
                      {vinculo.nacionalidad ? ` · ${vinculo.nacionalidad}` : ""}
                    </span>
                    <Badge variant="outline" className={`pointer-events-none text-[10px] ${BADGE_STYLES.NEUTRAL}`}>
                      {vinculo.cargo}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`pointer-events-none text-[10px] ${
                        DD_MATRIZ_IMPORT_VINCULO_ACCION_ESTILOS[vinculo.accion as DdMatrizImportVinculoAccion] ?? BADGE_STYLES.NEUTRAL
                      }`}
                    >
                      {DD_MATRIZ_IMPORT_VINCULO_ACCION_LABELS[vinculo.accion as DdMatrizImportVinculoAccion] ?? vinculo.accion}
                    </Badge>
                  </div>
                  {vinculo.datos.length > 0 ? (
                    <ul className="mt-1.5 space-y-1">
                      {vinculo.datos.map((dato) => (
                        <li key={dato.campo}>
                          <TextoDato dato={dato} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </Item>
            ))}
          </ul>
        </div>
      ) : null}
      {empresa.documentos.length > 0 ? (
        <div className="space-y-1.5">
          <Titulo>Documentos (Google Drive)</Titulo>
          <ul className="space-y-1">
            {empresa.documentos.map((documento) => (
              <Item
                key={documento.tipo}
                clave={documento.clave}
                marcado={marcado(documento.clave)}
                habilitado={habilitado}
                onMarcar={onMarcar}
              >
                <span className="flex flex-wrap items-center gap-2 text-[11px]">
                  <a
                    href={documento.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>{documento.titulo}</span>
                  </a>
                  <Badge
                    variant="outline"
                    className={`pointer-events-none text-[10px] ${
                      DD_MATRIZ_IMPORT_DOCUMENTO_ACCION_ESTILOS[documento.accion as DdMatrizImportDocumentoAccion] ?? BADGE_STYLES.NEUTRAL
                    }`}
                  >
                    {DD_MATRIZ_IMPORT_DOCUMENTO_ACCION_LABELS[documento.accion as DdMatrizImportDocumentoAccion] ?? documento.accion}
                  </Badge>
                </span>
              </Item>
            ))}
          </ul>
        </div>
      ) : null}
      {empresa.datos.length === 0 && empresa.vinculos.length === 0 && empresa.documentos.length === 0 && !empresa.motivo ? (
        <p className="text-muted-foreground">El Excel no trae nada nuevo para esta empresa.</p>
      ) : null}
    </div>
  );
}

function Resumen({ empresas, seleccion }: { empresas: DdMatrizImportacionEmpresaDTO[]; seleccion: DdImportSeleccion }) {
  const resumen = ddImportDecisiones.resumen(empresas, seleccion);
  const filas: { etiqueta: string; valor: number; tono?: string }[] = [
    { etiqueta: "DD que se crean", valor: resumen.crear, tono: "text-emerald-700" },
    { etiqueta: "DD que se completan", valor: resumen.completar, tono: "text-blue-700" },
    { etiqueta: "Vínculos nuevos", valor: resumen.vinculos },
    { etiqueta: "Documentos nuevos", valor: resumen.documentos },
    { etiqueta: "Datos a completar", valor: resumen.datos },
    { etiqueta: "Sin cambios", valor: resumen.sinCambios },
    { etiqueta: "Se omiten", valor: resumen.omitir, tono: "text-amber-700" },
    { etiqueta: "No se importan", valor: resumen.noImportar },
  ];
  return (
    <aside className="rounded-lg border border-border bg-card p-3 lg:sticky lg:top-0 lg:self-start" aria-label="Resumen de la importación">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Se importará</p>
      <dl className="mt-2 space-y-1.5">
        {filas.map((fila) => (
          <div key={fila.etiqueta} className="flex items-baseline justify-between gap-2 text-[11px]">
            <dt className="text-muted-foreground">{fila.etiqueta}</dt>
            <dd className={`font-semibold ${fila.tono ?? "text-foreground"}`}>{fila.valor}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[10px] leading-snug text-muted-foreground">
        Lo registrado no se pisa: las diferencias solo se informan. El total final lo confirma el siguiente paso.
      </p>
    </aside>
  );
}

/** Paso 4: empresas e items que se importan; lo ya cargado y las diferencias se ven pero no se marcan. */
export function PasoSeleccion({ empresas, seleccion, onCambiar }: Props) {
  const [filtro, setFiltro] = useState<DdMatrizImportFiltro>(DD_MATRIZ_IMPORT_FILTROS.TODAS);
  const [visibles, setVisibles] = useState<number>(DD_MATRIZ_IMPORTACION.PAGINA_REVISION);
  const excluidas = useMemo(() => new Set(seleccion.excluidas), [seleccion.excluidas]);

  const filtradas = useMemo(
    () => empresas.filter((empresa) => coincideFiltro(empresa, filtro, excluidas.has(empresa.documento))),
    [empresas, filtro, excluidas],
  );
  const conteo = (valor: DdMatrizImportFiltro) =>
    empresas.filter((empresa) => coincideFiltro(empresa, valor, excluidas.has(empresa.documento))).length;

  const incluir = (documentos: string[], valor: boolean) => {
    const nuevas = new Set(seleccion.excluidas);
    for (const documento of documentos) {
      if (valor) nuevas.delete(documento);
      else nuevas.add(documento);
    }
    onCambiar({ ...seleccion, excluidas: [...nuevas] });
  };

  const marcarItem = (documento: string) => (clave: string, marcado: boolean) => {
    const fuera = new Set(seleccion.items[documento] ?? []);
    if (marcado) fuera.delete(clave);
    else fuera.add(clave);
    onCambiar({ ...seleccion, items: { ...seleccion.items, [documento]: [...fuera] } });
  };

  const grabables = filtradas.filter(ddImportDecisiones.graba).map((empresa) => empresa.documento);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar empresas">
          {Object.values(DD_MATRIZ_IMPORT_FILTROS).map((valor) => (
            <Button
              key={valor}
              type="button"
              size="sm"
              variant={filtro === valor ? "default" : "outline"}
              className="h-7 px-2.5 text-[11px]"
              aria-pressed={filtro === valor}
              onClick={() => {
                setFiltro(valor);
                setVisibles(DD_MATRIZ_IMPORTACION.PAGINA_REVISION);
              }}
            >
              {DD_MATRIZ_IMPORT_FILTRO_LABELS[valor]} ({conteo(valor)})
            </Button>
          ))}
        </div>
        {grabables.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <span>Empresas del filtro:</span>
            <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[11px]" onClick={() => incluir(grabables, true)}>
              Marcar todas
            </Button>
            <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[11px]" onClick={() => incluir(grabables, false)}>
              Desmarcar todas
            </Button>
          </div>
        ) : null}

        {filtradas.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
            No hay empresas en este filtro.
          </p>
        ) : (
          <Accordion type="multiple" className="rounded-lg border border-border">
            {filtradas.slice(0, visibles).map((empresa) => {
              const graba = ddImportDecisiones.graba(empresa);
              const incluida = graba && !excluidas.has(empresa.documento);
              const fuera = new Set(seleccion.items[empresa.documento] ?? []);
              const marcados = ddImportDecisiones.itemsMarcables(empresa).filter((clave) => !fuera.has(clave)).length;
              const nuevos = empresa.vinculos.filter((v) => v.accion === DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO).length;
              return (
                <AccordionItem key={empresa.documento} value={empresa.documento} className="px-3">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      checked={incluida}
                      disabled={!graba}
                      aria-label={`Importar ${empresa.razonSocial}`}
                      onCheckedChange={(valor) => incluir([empresa.documento], valor === true)}
                    />
                    <div className="min-w-0 flex-1">
                      <AccordionTrigger className="py-2.5 text-left hover:no-underline">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                          <EncabezadoEmpresa empresa={empresa} />
                          {graba && !incluida ? (
                            <Badge variant="outline" className={`pointer-events-none text-[10px] ${BADGE_STYLES.NEUTRAL}`}>
                              No se importa
                            </Badge>
                          ) : (
                            <BadgeAccion accion={empresa.accion} />
                          )}
                          {graba ? (
                            <span className="text-[10px] text-muted-foreground">
                              {marcados} ítem(s) marcados · {nuevos} vínculo(s) nuevo(s)
                            </span>
                          ) : null}
                          {empresa.advertencias.length > 0 ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-label="Con avisos" />
                          ) : null}
                        </div>
                      </AccordionTrigger>
                    </div>
                  </div>
                  <AccordionContent className="pb-3 pl-6">
                    <DetalleSeleccion
                      empresa={empresa}
                      fuera={fuera}
                      habilitado={incluida && empresa.accion !== DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS}
                      onMarcar={marcarItem(empresa.documento)}
                    />
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        )}
        {filtradas.length > visibles ? (
          <div className="flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px]"
              onClick={() => setVisibles((actual) => actual + DD_MATRIZ_IMPORTACION.PAGINA_REVISION)}
            >
              Mostrar más ({filtradas.length - visibles} restantes)
            </Button>
          </div>
        ) : null}
      </div>
      <Resumen empresas={empresas} seleccion={seleccion} />
    </div>
  );
}
