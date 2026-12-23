"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { Badge, Button, Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, Tabs, TabsContent, TabsList, TabsTrigger } from "@nrivera-iimp/ui-kit-iimp";
import { Building2, CalendarDays, Eye, FileSignature, FileText, FolderOpen, History, Layers, LayoutList, ShieldCheck, UserRound, Wallet, type LucideIcon } from "lucide-react";
import {
  BADGE_STYLES,
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_REEVALUACION,
  MONEDAS_SOLICITUD,
  MONEDAS_SOLICITUD_LABELS,
  RESPONSABLE_SEGUIMIENTO_LABELS,
  RESULTADOS_APROBACION,
  RESULTADOS_APROBACION_LABELS,
  REVISION_AREA_LABELS,
  REVISION_AREA_SGC_LABEL,
  TIPOS_DOCUMENTO_SOLICITUD,
  type MonedaSolicitud,
} from "@/lib/shared/constants";
import { codigoSolicitud } from "@/lib/shared/utils/codigo-solicitud";
import { empresasContratoSolicitudes } from "@/lib/client/api/services/empresas-contrato-service";
import { admiteEmpresasContrato } from "@/lib/shared/utils/empresas-contrato";
import { numeroSolicitudIImp } from "@/lib/shared/utils/numero-solicitud";
import { etapaSeguimientoSolicitud } from "@/lib/shared/utils/etapa-solicitud";
import { formatearPrecioSolicitud } from "@/lib/shared/utils/moneda";
import { resumenTiposStand } from "@/lib/shared/utils/tipo-stand";
import { areasRevisionLocal, legalDelegadaAlSgc } from "@/lib/shared/utils/revision-areas";
import { anexosBloqueantesFaltantes } from "@/lib/shared/utils/solicitud-documentos";
import { dateUtils } from "@/lib/shared/utils/date";
import { nombrePais } from "@/lib/shared/utils/pais";
import { DdPaisBandera } from "@/components/debida-diligencia/dd-pais-bandera";
import { SgcExpedientePanel } from "@/components/sgc/sgc-expediente-panel";
import { EtapaSolicitudBadge } from "./etapa-solicitud-badge";
import { HistorialModal } from "./historial-modal";
import { ContratoTitularCard } from "./contrato-titular-card";
import { EmpresasContratoCard } from "./empresas-contrato-card";
import type { SolicitudDTO } from "@/types/dto/solicitudes/solicitudes-response.dto";

type DocumentoAdjunto = SolicitudDTO["docsAdjuntos"][number];

const PESTANAS = { RESUMEN: "resumen", DOCUMENTOS: "documentos", REVISION: "revision", CONTRATO: "contrato", HISTORIAL: "historial" } as const;
type Pestana = (typeof PESTANAS)[keyof typeof PESTANAS];

/** Etiqueta completa (desde sm) y corta (celular) de cada pestana del panel. */
const PESTANAS_CONFIG: ReadonlyArray<{ valor: Pestana; etiqueta: string; corta: string; icono: LucideIcon }> = [
  { valor: PESTANAS.RESUMEN, etiqueta: "Resumen", corta: "Resumen", icono: LayoutList },
  { valor: PESTANAS.DOCUMENTOS, etiqueta: "Documentos", corta: "Docs", icono: FolderOpen },
  { valor: PESTANAS.REVISION, etiqueta: "Revisión y SGC", corta: "Revisión", icono: ShieldCheck },
  { valor: PESTANAS.CONTRATO, etiqueta: "Contrato", corta: "Contrato", icono: FileSignature },
  { valor: PESTANAS.HISTORIAL, etiqueta: "Historial", corta: "Historial", icono: History },
];

/** Pestana con subrayado: icono arriba en celular y al costado desde sm. */
const CLASE_PESTANA =
  "group relative flex h-auto min-w-0 flex-col items-center justify-center gap-1 rounded-none border-b-2 border-transparent bg-transparent px-1.5 pt-2.5 pb-2 text-[11px] font-medium text-muted-foreground shadow-none transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 data-[state=active]:border-primary data-[state=active]:bg-primary/5 data-[state=active]:text-primary data-[state=active]:shadow-none sm:flex-row sm:gap-1.5 sm:text-xs";
const CLASE_CONTADOR =
  "inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-secondary px-1 text-[10px] font-semibold tabular-nums leading-none text-foreground ring-1 ring-border group-data-[state=active]:bg-primary group-data-[state=active]:text-primary-foreground group-data-[state=active]:ring-primary";

/** Imagenes visibles en el resumen antes del indicador "+N". */
const MAX_MINIATURAS = 6;

const ESTILO_RESULTADO_REVISION: Record<string, string> = {
  [RESULTADOS_APROBACION.APROBADO]: BADGE_STYLES.SUCCESS,
  [RESULTADOS_APROBACION.RECHAZADO]: BADGE_STYLES.DESTRUCTIVE,
  [RESULTADOS_APROBACION.OBSERVADO]: BADGE_STYLES.WARNING,
  [RESULTADOS_APROBACION.PENDIENTE]: BADGE_STYLES.NEUTRAL,
};

const ESTILO_REEVALUACION: Record<string, { tarjeta: string; badge: string; texto: string }> = {
  [ESTADOS_REEVALUACION.APROBADO]: { tarjeta: "border-success/30 bg-success/10", badge: BADGE_STYLES.SUCCESS, texto: "Aprobada" },
  [ESTADOS_REEVALUACION.RECHAZADO]: { tarjeta: "border-destructive/30 bg-destructive/10", badge: BADGE_STYLES.DESTRUCTIVE, texto: "Rechazada" },
  [ESTADOS_REEVALUACION.PENDIENTE]: { tarjeta: "border-warning/30 bg-warning/10", badge: BADGE_STYLES.WARNING, texto: "Pendiente" },
};

export interface SolicitudDetallePanelProps {
  row: SolicitudDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Etiquetas de la maestra para los estados de documento. */
  documentoEstadoLabels: Record<string, string>;
  /** Etiquetas de la maestra para el estado interno de la solicitud. */
  estadoLabels: Record<string, string>;
  onVerImagenes: (imagenes: string[], indice: number) => void;
  /** null si el usuario no puede pasar a la revision desde el detalle. */
  onIrARevision: (() => void) | null;
  /** true = muestra la pestana Contrato (quien firma y quien factura; solo administrador). */
  puedeElegirTitularContrato?: boolean;
  /** true = el usuario puede corregir la ficha de las empresas (pabellones). */
  puedeModificarEmpresas?: boolean;
  /** Refresca la bandeja tras regenerar el contrato con otro titular. */
  onContratoActualizado?: () => void;
}

function Dato({ etiqueta, children, ancho = false }: { etiqueta: string; children: ReactNode; ancho?: boolean }) {
  return (
    <div className={`min-w-0 space-y-0.5 ${ancho ? "sm:col-span-2" : ""}`}>
      <dt className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{etiqueta}</dt>
      <dd className="break-words text-xs text-foreground">{children}</dd>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{titulo}</h4>
      {children}
    </section>
  );
}

function ListaDocumentos({ titulo, documentos, tono, etiquetas }: { titulo: string; documentos: DocumentoAdjunto[]; tono: string; etiquetas: Record<string, string> }) {
  if (documentos.length === 0) return null;
  return (
    <Seccion titulo={`${titulo} (${documentos.length})`}>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
        {documentos.map((doc) => (
          <li key={doc.id} className="flex items-start gap-2.5 px-3 py-2">
            <FileText className={`mt-0.5 h-4 w-4 shrink-0 ${tono}`} />
            <div className="min-w-0 flex-1">
              <a href={doc.url} target="_blank" rel="noreferrer" className="block truncate text-xs font-medium text-foreground hover:text-primary hover:underline" title={doc.nombre}>
                {doc.nombre}
              </a>
              <span className="text-[10px] text-muted-foreground">{dateUtils.formatDateTime(doc.createdAt)}</span>
              {doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO && doc.motivoObservacion && (
                <p className="mt-1 text-[11px] leading-snug text-warning">{doc.motivoObservacion}</p>
              )}
            </div>
            {doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO && (
              <Badge className={`pointer-events-none shrink-0 text-[9px] ${BADGE_STYLES.WARNING}`}><span>{etiquetas[ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO]}</span></Badge>
            )}
            {doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO && (
              <Badge className={`pointer-events-none shrink-0 text-[9px] ${BADGE_STYLES.NEUTRAL}`}><span>{etiquetas[ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO]}</span></Badge>
            )}
            <Button asChild variant="ghost" size="sm" className="h-7 w-7 shrink-0 p-0">
              <a href={doc.url} target="_blank" rel="noreferrer" aria-label={`Abrir ${doc.nombre}`}>
                <Eye className="h-3.5 w-3.5" />
              </a>
            </Button>
          </li>
        ))}
      </ul>
    </Seccion>
  );
}

/** Detalle de una solicitud en un panel lateral con pestanas (en celular ocupa toda la pantalla). */
export function SolicitudDetallePanel({ row, open, onOpenChange, documentoEstadoLabels, estadoLabels, onVerImagenes, onIrARevision, puedeElegirTitularContrato = false, puedeModificarEmpresas = false, onContratoActualizado }: SolicitudDetallePanelProps) {
  const etapa = row ? etapaSeguimientoSolicitud(row) : null;
  const responsable = etapa ? RESPONSABLE_SEGUIMIENTO_LABELS[etapa] : "";
  const documentosLegacy = (row?.documentos as string[] | undefined) ?? [];
  const adjuntos = row?.docsAdjuntos ?? [];
  const docsAdmin = adjuntos.filter((doc) => doc.userId !== row?.userId);
  const docsCliente = adjuntos.filter((doc) => doc.userId === row?.userId);
  const totalDocumentos = (row?.docsAdjuntosCount ?? 0) + documentosLegacy.length;
  const imagenes = (row?.imagenes as string[] | undefined) ?? [];
  const reevaluaciones = row?.reevaluaciones ?? [];
  const esSoles = row?.moneda === MONEDAS_SOLICITUD.PEN;
  const docsObservados = adjuntos.filter((doc) => doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO).length;
  const contadores: Partial<Record<Pestana, number>> = { [PESTANAS.DOCUMENTOS]: totalDocumentos };
  const alertas: Partial<Record<Pestana, string>> = docsObservados > 0 ? { [PESTANAS.DOCUMENTOS]: `${docsObservados} documento(s) observado(s)` } : {};
  /* La pestana Contrato solo la ve el administrador (titular del contrato en casos especiales). */
  const pestanas = PESTANAS_CONFIG.filter(({ valor }) => valor !== PESTANAS.CONTRATO || puedeElegirTitularContrato);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-xl lg:max-w-2xl">
        {row && etapa && (
          <>
            <SheetHeader className="shrink-0 space-y-2 border-b border-border px-5 pt-5 pb-4 pr-12 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-primary">#{codigoSolicitud(row.id)}</span>
                <EtapaSolicitudBadge etapa={etapa} />
              </div>
              <SheetTitle className="text-base leading-snug"><span>{row.empresa ?? "Sin empresa"}</span></SheetTitle>
              <SheetDescription className="text-xs">
                <span>{responsable ? `Quién debe actuar: ${responsable}` : "Sin acciones pendientes"}</span>
              </SheetDescription>
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                <div className="flex items-center gap-1.5 text-xs text-foreground">
                  <Layers className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate font-mono">{row.standCodes?.length > 1 ? `${row.standCodes.length} stands` : row.standCode}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Wallet className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{formatearPrecioSolicitud(row.precio, row.moneda, row.tipoCambio)}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-foreground">
                  <DdPaisBandera pais={row.pais ?? null} />
                  <span className="truncate">{row.pais ? nombrePais(row.pais) : "Sin país"}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{dateUtils.format(row.createdAt)}</span>
                </div>
              </div>
            </SheetHeader>

            <Tabs defaultValue={PESTANAS.RESUMEN} className="flex min-h-0 flex-1 flex-col">
              <div className="shrink-0 border-b border-border bg-background px-2 sm:px-3">
                <TabsList className={`grid h-auto w-full gap-0 rounded-none bg-transparent p-0 ${pestanas.length > 4 ? "grid-cols-5" : "grid-cols-4"}`}>
                  {pestanas.map(({ valor, etiqueta, corta, icono: Icono }) => {
                    const contador = contadores[valor];
                    const alerta = alertas[valor];
                    return (
                      <TabsTrigger key={valor} value={valor} className={CLASE_PESTANA} title={alerta ?? etiqueta}>
                        <span className="relative">
                          <Icono className="h-4 w-4" />
                          {alerta && <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-warning ring-2 ring-background" aria-label={alerta} />}
                        </span>
                        <span className="flex min-w-0 items-center gap-1">
                          <span className="truncate sm:hidden">{corta}</span>
                          <span className="hidden truncate sm:inline">{etiqueta}</span>
                          {contador !== undefined && <span className={CLASE_CONTADOR}>{contador}</span>}
                        </span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                <TabsContent value={PESTANAS.RESUMEN} className="mt-0 space-y-5">
                  <Seccion titulo="Stands">
                    <div className="flex flex-wrap gap-1.5">
                      {(row.standCodes?.length ? row.standCodes : [row.standCode]).map((codigo) => (
                        <span key={codigo} className="rounded border border-primary/20 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">{codigo}</span>
                      ))}
                    </div>
                    <dl className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                      <Dato etiqueta="Bloque">{row.bloqueId ?? "—"}</Dato>
                      <Dato etiqueta="Tipo de stand">{resumenTiposStand(row) ?? "—"}</Dato>
                    </dl>
                  </Seccion>

                  <Seccion titulo="Importe">
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <Dato etiqueta="Precio">{formatearPrecioSolicitud(row.precio, row.moneda, row.tipoCambio)}</Dato>
                      <Dato etiqueta="Moneda">{MONEDAS_SOLICITUD_LABELS[row.moneda as MonedaSolicitud] ?? row.moneda}</Dato>
                      <Dato etiqueta="Tipo de cambio">{esSoles && row.tipoCambio ? `S/ ${row.tipoCambio} por US$` : "—"}</Dato>
                    </dl>
                  </Seccion>

                  <Seccion titulo="Empresa y contacto">
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Dato etiqueta="Empresa" ancho>
                        <span className="inline-flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span>{row.empresa ?? "—"}</span></span>
                      </Dato>
                      <Dato etiqueta="RUC">{row.ruc ?? "—"}</Dato>
                      <Dato etiqueta="País">{row.pais ? nombrePais(row.pais) : "—"}</Dato>
                      <Dato etiqueta="Usuario">
                        <span className="inline-flex items-center gap-1.5"><UserRound className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span>{row.nombreUsuario ?? "—"}</span></span>
                      </Dato>
                      <Dato etiqueta="Correo">{row.email ?? "—"}</Dato>
                    </dl>
                  </Seccion>

                  <Seccion titulo="Registro">
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Dato etiqueta="Código de solicitud"><span className="select-all font-mono">{numeroSolicitudIImp(row.id)}</span></Dato>
                      <Dato etiqueta="Estado interno">{estadoLabels[row.estadoSolicitud] ?? row.estadoSolicitud}</Dato>
                      <Dato etiqueta="Creada">{dateUtils.formatDateTime(row.createdAt)}</Dato>
                      <Dato etiqueta="Última actualización">{dateUtils.formatDateTime(row.updatedAt)}</Dato>
                    </dl>
                  </Seccion>

                  {imagenes.length > 0 && (
                    <Seccion titulo={`Imágenes (${imagenes.length})`}>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                        {imagenes.slice(0, MAX_MINIATURAS).map((url, i) => (
                          <Button key={url} type="button" variant="ghost" className="relative aspect-square h-auto w-full overflow-hidden rounded-md border border-border p-0 hover:opacity-80" onClick={() => onVerImagenes(imagenes, i)}>
                            <Image fill sizes="96px" src={url} alt={`Imagen ${i + 1}`} className="object-cover" />
                            {i === MAX_MINIATURAS - 1 && imagenes.length > MAX_MINIATURAS && (
                              <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-xs font-semibold text-white">+{imagenes.length - MAX_MINIATURAS}</span>
                            )}
                          </Button>
                        ))}
                      </div>
                    </Seccion>
                  )}
                </TabsContent>

                <TabsContent value={PESTANAS.DOCUMENTOS} className="mt-0 space-y-5">
                  {totalDocumentos === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">La solicitud aún no tiene documentos.</p>
                  ) : (
                    <>
                      <ListaDocumentos titulo="Subidos por el cliente" documentos={docsCliente} tono="text-success" etiquetas={documentoEstadoLabels} />
                      <ListaDocumentos titulo="Generados o subidos por IIMP" documentos={docsAdmin} tono="text-info" etiquetas={documentoEstadoLabels} />
                      {documentosLegacy.length > 0 && (
                        <Seccion titulo={`Documentos anteriores (${documentosLegacy.length})`}>
                          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                            {documentosLegacy.map((url) => (
                              <li key={url} className="flex items-center gap-2.5 px-3 py-2">
                                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                                <a href={url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-xs text-foreground hover:text-primary hover:underline">{url.split("/").pop() ?? url}</a>
                              </li>
                            ))}
                          </ul>
                        </Seccion>
                      )}
                    </>
                  )}
                </TabsContent>

                <TabsContent value={PESTANAS.REVISION} className="mt-0 space-y-5">
                  <Seccion titulo="Revisión por área">
                    <ul className="space-y-2">
                      {areasRevisionLocal(row.revisiones, { sgcEnabled: row.sgcEnabled }).map((area) => {
                        const revision = row.revisiones.find((r) => r.area === area);
                        const estado = revision?.estado ?? RESULTADOS_APROBACION.PENDIENTE;
                        return (
                          <li key={area} className="rounded-lg border border-border px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-foreground">{REVISION_AREA_LABELS[area]}</span>
                              <Badge className={`pointer-events-none text-[10px] ${ESTILO_RESULTADO_REVISION[estado] ?? BADGE_STYLES.NEUTRAL}`}>
                                <span>{RESULTADOS_APROBACION_LABELS[estado as keyof typeof RESULTADOS_APROBACION_LABELS] ?? estado}</span>
                              </Badge>
                            </div>
                            {revision?.comentario && <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{revision.comentario}</p>}
                            {revision?.updatedBy && (
                              <p className="mt-1 text-[10px] text-muted-foreground">{revision.updatedBy} · {dateUtils.formatDateTime(revision.updatedAt)}</p>
                            )}
                          </li>
                        );
                      })}
                      {row.sgcEnabled && legalDelegadaAlSgc(row.revisiones) && (
                        <li className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                          <span className="text-xs font-medium text-foreground">{REVISION_AREA_SGC_LABEL}</span>
                          <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.INFO}`}><span>Delegado al SGC</span></Badge>
                        </li>
                      )}
                    </ul>
                  </Seccion>

                  {reevaluaciones.length > 0 && (
                    <Seccion titulo={`Re-evaluaciones (${reevaluaciones.length})`}>
                      <ul className="space-y-2">
                        {reevaluaciones.map((reev) => {
                          const estilo = ESTILO_REEVALUACION[reev.estado] ?? ESTILO_REEVALUACION[ESTADOS_REEVALUACION.PENDIENTE];
                          const docs = (reev.documentos as string[] | undefined) ?? [];
                          return (
                            <li key={reev.id} className={`rounded-lg border px-3 py-2 text-xs ${estilo?.tarjeta ?? ""}`}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium">Solicitud de re-evaluación</span>
                                <Badge className={`pointer-events-none text-[10px] ${estilo?.badge ?? ""}`}><span>{estilo?.texto ?? reev.estado}</span></Badge>
                              </div>
                              {reev.motivo && <p className="mt-1 text-[11px] italic text-muted-foreground">&quot;{reev.motivo}&quot;</p>}
                              {docs.map((url) => (
                                <a key={url} href={url} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1.5 text-[11px] text-primary hover:underline">
                                  <FileText className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{url.split("/").pop() ?? url}</span>
                                </a>
                              ))}
                              <p className="mt-1 text-[10px] text-muted-foreground">{dateUtils.formatDateTime(reev.createdAt)}{reev.createdBy ? ` · ${reev.createdBy}` : ""}</p>
                            </li>
                          );
                        })}
                      </ul>
                    </Seccion>
                  )}

                  <Seccion titulo="Expediente SGC">
                    <SgcExpedientePanel
                      solicitudId={row.id}
                      tieneContratoAdmin={adjuntos.some((d) => d.userId === null)}
                      tieneContratoFirmado={adjuntos.some((d) => d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO && d.estado !== ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO)}
                      tieneAnexos={adjuntos.some((d) => d.userId !== null && d.categoria !== TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO) || documentosLegacy.length > 0}
                      requisitosFaltantes={anexosBloqueantesFaltantes(adjuntos)}
                      motivo={row.sgcSubsanacionMotivo}
                    />
                  </Seccion>
                </TabsContent>

                {puedeElegirTitularContrato && (
                  <TabsContent value={PESTANAS.CONTRATO} className="mt-0 space-y-5">
                    {admiteEmpresasContrato(row.tipo) ? (
                      <EmpresasContratoCard
                        servicio={empresasContratoSolicitudes}
                        solicitudId={row.id}
                        puedeModificar={puedeModificarEmpresas}
                        onChanged={() => onContratoActualizado?.()}
                      />
                    ) : (
                      <ContratoTitularCard
                        solicitudId={row.id}
                        titularFila={row.contratoTitular}
                        siempreVisible
                        onChanged={() => onContratoActualizado?.()}
                      />
                    )}
                  </TabsContent>
                )}

                <TabsContent value={PESTANAS.HISTORIAL} className="mt-0">
                  <HistorialModal solicitudId={row.id} />
                </TabsContent>
              </div>
            </Tabs>

            {onIrARevision && (
              <div className="flex shrink-0 justify-end border-t border-border px-5 py-3">
                <Button size="sm" className="text-xs font-semibold" onClick={onIrARevision}>
                  <span>Ir a revisión</span>
                </Button>
              </div>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
