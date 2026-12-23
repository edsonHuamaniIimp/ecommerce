"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { BookOpen, Download, ExternalLink, Eye, FileDown } from "lucide-react";
import { Button, Card, CardContent, Tabs, TabsContent, TabsList, TabsTrigger } from "@nrivera-iimp/ui-kit-iimp";
import { DocumentoPreviewDialog } from "@/components/shared/documento-preview-dialog";
import { DOCUMENTACION_GRUPO_LABELS, DOCUMENTACION_TIPOS } from "@/lib/shared/constants";
import { documentacionInternaUtils, type DocumentoInterno } from "@/lib/shared/documentacion-interna";

interface Props {
  documentos: DocumentoInterno[];
}

interface TarjetaProps {
  documento: DocumentoInterno;
  onVer: (documento: DocumentoInterno) => void;
}

function BotonDescargar({ archivo, texto, icono: Icono }: { archivo: string; texto: string; icono: typeof Download }) {
  return (
    <Button variant="outline" size="sm" className="text-xs" asChild>
      <a href={documentacionInternaUtils.url(archivo)} download={archivo}>
        <Icono className="mr-1.5 h-3.5 w-3.5" />
        <span>{texto}</span>
      </a>
    </Button>
  );
}

function TarjetaManual({ documento, onVer }: TarjetaProps) {
  return (
    <Card className="border-border/80 shadow-none">
      <CardContent className="flex h-full flex-col gap-4 p-4">
        <div className="flex flex-1 items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">{documento.titulo}</h3>
            <p className="text-xs text-muted-foreground">{documento.descripcion}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {documento.archivo && (
            <>
              <Button size="sm" className="text-xs" onClick={() => onVer(documento)}>
                <Eye className="mr-1.5 h-3.5 w-3.5" />
                <span>Ver</span>
              </Button>
              <BotonDescargar archivo={documento.archivo} texto="Descargar PDF" icono={Download} />
            </>
          )}
          {documento.enlace && (
            <Button size="sm" className="text-xs" asChild>
              <Link href={documento.enlace} target="_blank">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                <span>Abrir guía</span>
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function TarjetaDiagrama({ documento, onVer }: TarjetaProps) {
  return (
    <Card className="overflow-hidden border-border/80 shadow-none">
      {documento.archivo && (
        <Button
          variant="ghost"
          aria-label={`Ver diagrama: ${documento.titulo}`}
          className="block h-44 w-full rounded-none border-b border-border bg-white p-2 hover:bg-white"
          onClick={() => onVer(documento)}
        >
          <img
            src={documentacionInternaUtils.url(documento.archivo)}
            alt=""
            loading="lazy"
            className="h-full w-full object-contain"
          />
        </Button>
      )}
      <CardContent className="space-y-4 p-4">
        <div>
          <h3 className="text-sm font-semibold">{documento.titulo}</h3>
          <p className="text-xs text-muted-foreground">{documento.descripcion}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="text-xs" onClick={() => onVer(documento)}>
            <Eye className="mr-1.5 h-3.5 w-3.5" />
            <span>Ver</span>
          </Button>
          {documento.archivo && <BotonDescargar archivo={documento.archivo} texto="Imagen" icono={Download} />}
          {documento.bpmn && <BotonDescargar archivo={documento.bpmn} texto="Archivo Bizagi" icono={FileDown} />}
        </div>
      </CardContent>
    </Card>
  );
}

interface SeccionProps {
  id: string;
  titulo: string;
  documentos: DocumentoInterno[];
  tarjeta: (props: TarjetaProps) => ReactNode;
  onVer: (documento: DocumentoInterno) => void;
}

function Seccion({ id, titulo, documentos, tarjeta: Tarjeta, onVer }: SeccionProps) {
  if (documentos.length === 0) return null;
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-base font-semibold">{titulo}</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {documentos.map((d) => <Tarjeta key={d.id} documento={d} onVer={onVer} />)}
      </div>
    </section>
  );
}

/** Biblioteca interna: una pestaña por modulo, con su manual y sus diagramas, vista previa y descarga. */
export function DocumentacionInterna({ documentos }: Props) {
  const [abierto, setAbierto] = useState<DocumentoInterno | null>(null);
  const modulos = documentacionInternaUtils.porGrupo(documentos);

  return (
    <>
      <Tabs defaultValue={modulos[0]?.grupo} className="w-full">
        <TabsList className="h-auto flex-wrap justify-start">
          {modulos.map(({ grupo }) => (
            <TabsTrigger key={grupo} value={grupo} className="text-xs">
              <span>{DOCUMENTACION_GRUPO_LABELS[grupo]}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        {modulos.map(({ grupo, documentos: delModulo }) => (
          <TabsContent key={grupo} value={grupo} className="space-y-6 pt-4">
            <Seccion
              id={`doc-manuales-${grupo}`}
              titulo="Manuales"
              documentos={delModulo.filter((d) => d.tipo === DOCUMENTACION_TIPOS.MANUAL)}
              tarjeta={TarjetaManual}
              onVer={setAbierto}
            />
            <Seccion
              id={`doc-diagramas-${grupo}`}
              titulo="Diagramas"
              documentos={delModulo.filter((d) => d.tipo === DOCUMENTACION_TIPOS.DIAGRAMA)}
              tarjeta={TarjetaDiagrama}
              onVer={setAbierto}
            />
          </TabsContent>
        ))}
      </Tabs>
      <DocumentoPreviewDialog
        amplio
        documento={abierto?.archivo ? { url: documentacionInternaUtils.url(abierto.archivo), nombre: abierto.titulo } : null}
        onClose={() => setAbierto(null)}
      />
    </>
  );
}
