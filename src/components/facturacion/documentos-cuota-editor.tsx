"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { facturacionService } from "@/lib/client/api/services/facturacion-service";
import type { FacturaCuotaResponseDTO } from "@/types/dto/facturacion";
import {
  CONCEPTO_FACTURA_CUOTA_LABELS,
  ESTADOS_DOCUMENTO_CUOTA,
  type ConceptoFacturaCuota,
} from "@/lib/shared/constants";
import { validarFacturaCuota } from "@/lib/shared/utils/division-factura-cuota";
import { numberUtils } from "@/lib/shared/utils/number";

/** Cuota de una solicitud de stands y auspicios (monto con IGV). */
export interface CuotaDocumentos {
  id: string;
  numero: number;
  monto: number;
  estado: string;
  /** Ya tiene comprobante fiscal. */
  facturada: boolean;
  /** Monto ya pedido en la factura de la cuota (0 si aun no se solicito). */
  montoSolicitado: number;
}

/** Linea de la factura: un concepto de servicio con su parte de la cuota. */
export interface FilaDocumento {
  clave: number;
  concepto: ConceptoFacturaCuota;
  monto: string;
}

const formatoMonto = (valor: number) => numberUtils.numero(valor, { decimales: 2 });
const redondear = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100;

/**
 * Lineas -> API: solo las que llevan monto. El texto libre de la factura NO se pide aqui: es el campo "Descripcion de mi
 * factura" del modal (uno solo), que el servidor lleva a la factura de la cuota.
 */
export const documentosDeFilas = (filas: FilaDocumento[]) =>
  filas.filter((f) => Number(f.monto) > 0).map((f) => ({ concepto: f.concepto, monto: Number(f.monto), descripcion: null }));

interface Props {
  cuota: CuotaDocumentos;
  moneda: string;
  filas: FilaDocumento[];
  onFilas: (filas: FilaDocumento[]) => void;
  /** Mensaje de validacion actual (null = la factura es valida). */
  onError: (mensaje: string | null) => void;
  /** Correos que el IIMP propone por defecto en copia (CC); se avisa al cargar la cuota. */
  onCopiaPorDefecto?: (correos: string[]) => void;
}

/**
 * Factura que se pide AHORA sobre una cuota de stands y auspicios: un solo documento con una linea por concepto de
 * servicio (exhibicion, auspicio...). Cada linea lleva el % que el concepto tiene en el contrato, de modo que cada cuota
 * reparte su monto entre los conceptos en la misma proporcion. El reparto NO se ajusta: el SIE rechaza (400) cualquier
 * reparto que no sea proporcional.
 */
export function DocumentosCuotaEditor({ cuota, moneda, filas, onFilas, onError, onCopiaPorDefecto }: Props) {
  const [factura, setFactura] = useState<FacturaCuotaResponseDTO | null>(null);

  const cuotaId = cuota.id;
  useEffect(() => {
    let activo = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de la factura al elegir la cuota
    setFactura(null);
    facturacionService
      .divisionesCuota(cuotaId)
      .then((respuesta) => {
        if (!activo) return;
        setFactura(respuesta);
        onFilas(respuesta.sugerida.map((s, indice) => ({ clave: indice + 1, concepto: s.concepto, monto: String(s.monto) })));
        onCopiaPorDefecto?.(respuesta.copiaPorDefecto ?? []);
      })
      .catch((error) => { if (activo) toast.error(error instanceof Error ? error.message : "No se pudo cargar la factura de la cuota"); });
    return () => { activo = false; };
    // Solo al cambiar de cuota: onFilas/onCopiaPorDefecto se leen en ese momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cuotaId]);

  const yaSolicitada = (factura?.solicitada.length ?? 0) > 0;
  const documentos = useMemo(() => documentosDeFilas(filas), [filas]);
  const error = !factura
    ? "Cargando…"
    : yaSolicitada
      ? "La factura de esta cuota ya fue solicitada."
      : factura.sugerida.length === 0
        ? "No se pudo calcular el reparto por concepto: revisa el plan de pagos y los auspicios de la solicitud."
        : validarFacturaCuota(cuota.monto, documentos);
  const total = redondear(documentos.reduce((suma, d) => suma + d.monto, 0));

  useEffect(() => { onError(error); }, [error, onError]);

  if (!factura) {
    return <div className="flex justify-center rounded-lg border border-border py-6"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>;
  }

  const mensaje = error
    ? { tono: "error" as const, texto: error }
    : { tono: "ok" as const, texto: `La factura cubre la cuota completa: ${moneda} ${formatoMonto(total)}.` };
  const IconoMensaje = mensaje.tono === "error" ? AlertCircle : CheckCircle2;
  const claseMensaje = mensaje.tono === "error" ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success";

  return (
    <section className="space-y-3 rounded-lg border border-border p-4" aria-label={`Factura de la cuota ${cuota.numero}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-semibold text-foreground">Factura de la cuota {cuota.numero}</p>
        <p className="text-xs text-muted-foreground">
          Monto de la cuota <strong className="tabular-nums text-foreground">{moneda} {formatoMonto(cuota.monto)}</strong>
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        Una sola factura por cuota, con una línea por concepto de servicio. Cada línea lleva el porcentaje que el concepto tiene en el contrato.
      </p>

      {yaSolicitada ? (
        <ul className="space-y-0.5 rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {factura.solicitada.map((d) => (
            <li key={d.id}>
              {CONCEPTO_FACTURA_CUOTA_LABELS[d.concepto] ?? d.concepto} · {formatoMonto(d.monto)} {moneda}
              {d.estado === ESTADOS_DOCUMENTO_CUOTA.ENVIADO ? " · enviada al SIE" : " · pendiente de envío al SIE"}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border border-border">
            <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,9.5rem)] gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              <span>Concepto de servicio</span>
              <span className="text-right">% cuota</span>
              <span className="text-right">Monto con IGV</span>
            </div>
            <ul className="divide-y divide-border">
              {filas.map((fila) => {
                const porcentaje = cuota.monto > 0 ? ((Number(fila.monto) || 0) * 100) / cuota.monto : 0;
                return (
                  <li key={fila.clave} className="grid grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,9.5rem)] items-center gap-2 px-3 py-2">
                    <span className="text-sm font-medium text-foreground">{CONCEPTO_FACTURA_CUOTA_LABELS[fila.concepto] ?? fila.concepto}</span>
                    <span className="text-right text-xs tabular-nums text-muted-foreground">{formatoMonto(porcentaje)} %</span>
                    <span className="text-right text-sm tabular-nums text-foreground">{moneda} {formatoMonto(Number(fila.monto) || 0)}</span>
                  </li>
                );
              })}
            </ul>
            <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,9.5rem)] items-center gap-2 border-t border-border bg-muted/30 px-3 py-2 text-sm font-semibold">
              <span>Total de la factura</span>
              <span className="text-right text-xs tabular-nums text-muted-foreground">{formatoMonto(cuota.monto > 0 ? (total * 100) / cuota.monto : 0)} %</span>
              <span className="text-right tabular-nums text-primary">{moneda} {formatoMonto(total)}</span>
            </div>
          </div>
        </>
      )}

      <p className={`flex items-start gap-2 rounded-md px-3 py-2 text-xs font-medium ${claseMensaje}`} role="status">
        <IconoMensaje className="mt-px h-4 w-4 shrink-0" />
        <span>{mensaje.texto}</span>
      </p>
    </section>
  );
}
