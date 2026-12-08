"use client";

import { useEffect, useState } from "react";
import { Alert, AlertDescription, Badge, Button } from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, Download, Link2, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { solicitudesService } from "@/lib/client/api/services/solicitudes-service";
import {
  SGC_LIFECYCLE_LABELS,
  SGC_STAGE_LABELS,
  SGC_STEP_STATUS_LABELS,
  SGC_VINCULO_UI,
} from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { formatearMonto } from "@/lib/shared/utils/moneda";
import type { SgcVinculoDTO } from "@/types/dto/sgc/sgc-vinculo.dto";
import type { ExpedienteSgcVinculadoDTO } from "@/types/dto/sgc/expediente-sgc-vinculado.dto";

interface SgcVinculoPanelProps {
  solicitudId: string;
  vinculo: SgcVinculoDTO;
}

/** Dato del expediente: etiqueta + valor (oculta los vacios). */
function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | null | undefined }) {
  if (!valor) return null;
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{etiqueta}</p>
      <p className="truncate text-sm text-foreground" title={valor}>{valor}</p>
    </div>
  );
}

/**
 * Expediente trabajado directamente en el SGC y vinculado a una solicitud de auspicios.
 * Consulta el SGC en vivo (datos basicos, pasos y documentos con descarga).
 */
export function SgcVinculoPanel({ solicitudId, vinculo }: SgcVinculoPanelProps) {
  const [expediente, setExpediente] = useState<ExpedienteSgcVinculadoDTO | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [descargando, setDescargando] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);

  /* Consulta en vivo al SGC; el padre remonta el panel (key) si cambia el expediente vinculado. */
  useEffect(() => {
    let vigente = true;
    solicitudesService
      .sgcVinculo(solicitudId)
      .then((data) => {
        if (!vigente) return;
        setExpediente(data);
        setErrorCarga(null);
      })
      .catch((e: unknown) => {
        if (vigente) setErrorCarga(e instanceof Error ? e.message : SGC_VINCULO_UI.CARGA_ERROR);
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [solicitudId, recarga]);

  const reintentar = () => {
    setCargando(true);
    setErrorCarga(null);
    setRecarga((n) => n + 1);
  };

  const descargar = async (versionId: string) => {
    setDescargando(versionId);
    try {
      const { url } = await solicitudesService.sgcVinculoDocumento(solicitudId, versionId);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : SGC_VINCULO_UI.DESCARGA_ERROR);
    } finally {
      setDescargando(null);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
          <Link2 className="h-3.5 w-3.5" />
          <span>{SGC_VINCULO_UI.TITULO}</span>
        </h4>
        <Badge variant="outline"><span>{expediente?.codigo ?? vinculo.codigo ?? vinculo.contractId}</span></Badge>
      </div>
      <p className="text-xs text-muted-foreground">{SGC_VINCULO_UI.NOTA}</p>

      {cargando && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{SGC_VINCULO_UI.CARGANDO}</span>
        </p>
      )}

      {!cargando && errorCarga && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{errorCarga}</span>
            <Button size="sm" variant="outline" onClick={reintentar}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              <span>{SGC_VINCULO_UI.REINTENTAR}</span>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!cargando && expediente && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Dato etiqueta="Nombre" valor={expediente.nombre} />
            <Dato etiqueta="Tipo" valor={expediente.tipoContrato} />
            <Dato etiqueta="Etapa" valor={SGC_STAGE_LABELS[expediente.etapa] ?? expediente.etapa} />
            <Dato etiqueta="Estado" valor={expediente.estado ? (SGC_LIFECYCLE_LABELS[expediente.estado] ?? expediente.estado) : null} />
            <Dato etiqueta="Contraparte" valor={[expediente.contraparte, expediente.ruc].filter(Boolean).join(" · ")} />
            <Dato etiqueta="Monto" valor={expediente.monto === null ? null : formatearMonto(expediente.monto, expediente.moneda)} />
            <Dato etiqueta="Inicio" valor={expediente.fechaInicio ? dateUtils.format(expediente.fechaInicio) : null} />
            <Dato etiqueta="Fin" valor={expediente.fechaFin ? dateUtils.format(expediente.fechaFin) : null} />
            <Dato
              etiqueta="Vinculado"
              valor={[expediente.vinculadoPor, expediente.vinculadoAt ? dateUtils.formatDateTime(expediente.vinculadoAt) : null].filter(Boolean).join(" · ")}
            />
          </div>

          {expediente.pasos.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {expediente.pasos.map((paso) => (
                <Badge key={paso.nombre} variant="secondary">
                  <span>{paso.nombre}: {SGC_STEP_STATUS_LABELS[paso.estado] ?? paso.estado}</span>
                </Badge>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            {expediente.documentos.length === 0 && (
              <p className="text-xs text-muted-foreground">{SGC_VINCULO_UI.SIN_DOCUMENTOS}</p>
            )}
            {expediente.documentos.map((documento) => (
              <div key={documento.documentId} className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2">
                <span className="truncate text-sm" title={documento.titulo}>{documento.titulo}</span>
                {documento.versionId && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={descargando === documento.versionId}
                    onClick={() => void descargar(documento.versionId as string)}
                  >
                    {descargando === documento.versionId
                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      : <Download className="h-3.5 w-3.5" />}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
