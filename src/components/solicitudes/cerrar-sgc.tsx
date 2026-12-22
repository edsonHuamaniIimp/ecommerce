"use client";

import { useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
} from "@nrivera-iimp/ui-kit-iimp";
import { AlertTriangle, FileCheck2, Info, Loader2, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { CronogramaVersion } from "@/components/facturacion/cronograma-cuotas";
import { solicitudesService } from "@/lib/client/api/services/solicitudes-service";
import { CIERRE_SGC_TEXTOS, MAX_NOMBRE_DOCUMENTO, SGC_UPLOAD_MAX_BYTES } from "@/lib/shared/constants";
import { archivoUtils } from "@/lib/shared/utils/archivo";
import { sumarMontos } from "@/lib/shared/utils/importes";
import { formatearMonto } from "@/lib/shared/utils/moneda";
import type { SolicitudDTO } from "@/types/dto/solicitudes/solicitudes-response.dto";

const EXTENSION_PDF = ["pdf"] as const;

interface Props {
  solicitud: Pick<SolicitudDTO, "id" | "empresa" | "standCode" | "standCodes" | "planCuotas" | "moneda">;
  /** Por que no se puede cerrar ahora (lo informa el SGC o la Debida Diligencia); null = se puede. */
  motivoBloqueo: string | null;
  /** El expediente se cerro (o se comprobo que ya lo estaba): refrescar la solicitud. */
  onCerrado: () => void;
}

/**
 * Accion "Cerrar con contrato firmado" del paso SGC en Revisar. El dialogo es la confirmacion: muestra lo que se va a
 * cobrar para compararlo con el PDF, porque el cierre en el SGC no se puede deshacer.
 */
export function CerrarSgc({ solicitud, motivoBloqueo, onCerrado }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [firmadoCliente, setFirmadoCliente] = useState(false);
  const [firmadoGerencia, setFirmadoGerencia] = useState(false);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [cerrando, setCerrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cuotas = solicitud.planCuotas?.cuotas ?? [];
  const moneda = solicitud.planCuotas?.moneda ?? solicitud.moneda;
  const total = solicitud.planCuotas?.total ?? sumarMontos(cuotas);
  const stands = solicitud.standCodes.join(", ") || solicitud.standCode;
  const listo = firmadoCliente && firmadoGerencia && archivo !== null;
  /* Con decimales: se compara con el PDF. */
  const monto = (valor: number) => formatearMonto(valor, moneda, { decimales: 2 });

  function abrir() {
    setFirmadoCliente(false);
    setFirmadoGerencia(false);
    setArchivo(null);
    setError(null);
    setAbierto(true);
  }

  function elegir(file: File | undefined) {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    if (!archivoUtils.extensionPermitida(file.name, EXTENSION_PDF)) {
      setError(CIERRE_SGC_TEXTOS.PDF_INVALIDO);
      return;
    }
    if (file.size > SGC_UPLOAD_MAX_BYTES) {
      setError(`El archivo supera el máximo de ${SGC_UPLOAD_MAX_BYTES / 1024 / 1024} MB.`);
      return;
    }
    if (file.name.length > MAX_NOMBRE_DOCUMENTO) {
      setError(`El nombre del archivo supera los ${MAX_NOMBRE_DOCUMENTO} caracteres: acórtalo y vuelve a elegirlo.`);
      return;
    }
    setError(null);
    setArchivo(file);
  }

  async function cerrar() {
    if (!listo || !archivo) return;
    setCerrando(true);
    setError(null);
    try {
      const url = await solicitudesService.subirArchivo(archivo);
      const resultado = await solicitudesService.cerrarSgc({
        solicitudId: solicitud.id,
        url,
        nombre: archivo.name,
        firmadoCliente,
        firmadoGerencia,
      });
      if (!resultado.solicitudActualizada) toast.warning(CIERRE_SGC_TEXTOS.FALTA_COMPLETAR);
      else if (resultado.yaEstabaCerrado) toast.info(CIERRE_SGC_TEXTOS.YA_CERRADO);
      else toast.success(CIERRE_SGC_TEXTOS.EXITO);
      setAbierto(false);
      onCerrado();
    } catch (err) {
      setError(err instanceof Error ? err.message : CIERRE_SGC_TEXTOS.SGC_NO_RESPONDE);
    } finally {
      setCerrando(false);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-background p-3">
      <p className="text-[11px] leading-relaxed text-muted-foreground">{CIERRE_SGC_TEXTOS.AYUDA}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2 w-full gap-1.5"
        disabled={motivoBloqueo !== null}
        onClick={abrir}
      >
        <FileCheck2 className="h-3.5 w-3.5" />
        <span>{CIERRE_SGC_TEXTOS.ACCION}</span>
      </Button>
      {motivoBloqueo && <p className="mt-2 text-[11px] text-warning">{motivoBloqueo}</p>}

      <Dialog open={abierto} onOpenChange={(open) => { if (!cerrando) setAbierto(open); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{CIERRE_SGC_TEXTOS.TITULO}</DialogTitle>
            <DialogDescription>{CIERRE_SGC_TEXTOS.DESCRIPCION}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                <dt className="text-muted-foreground">Empresa</dt>
                <dd className="font-medium text-foreground">{solicitud.empresa ?? "—"}</dd>
                <dt className="text-muted-foreground">Stand</dt>
                <dd className="font-medium text-foreground">{stands || "—"}</dd>
                <dt className="text-muted-foreground">Monto total</dt>
                <dd className="font-mono font-medium text-foreground">{monto(total)}</dd>
              </dl>
              {cuotas.length > 0 && (
                <CronogramaVersion
                  titulo="Cuotas que cobrará Facturación"
                  cuotas={cuotas}
                  monto={monto}
                />
              )}
              <p className="flex gap-2 text-[11px] text-muted-foreground">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{CIERRE_SGC_TEXTOS.CUOTAS}</span>
              </p>
            </div>

            <div className="space-y-2">
              <input
                ref={inputRef}
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={(e) => elegir(e.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full gap-1.5"
                disabled={cerrando}
                onClick={() => inputRef.current?.click()}
              >
                <Paperclip className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{archivo ? archivo.name : "Elegir el contrato firmado (PDF)"}</span>
              </Button>
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`cierre-cliente-${solicitud.id}`}
                  checked={firmadoCliente}
                  disabled={cerrando}
                  onCheckedChange={(v) => setFirmadoCliente(v === true)}
                />
                <Label htmlFor={`cierre-cliente-${solicitud.id}`}>Firmado por el cliente</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id={`cierre-gerencia-${solicitud.id}`}
                  checked={firmadoGerencia}
                  disabled={cerrando}
                  onCheckedChange={(v) => setFirmadoGerencia(v === true)}
                />
                <Label htmlFor={`cierre-gerencia-${solicitud.id}`}>Firmado por Gerencia</Label>
              </div>
            </div>

            <div className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
              <div className="space-y-1">
                <p className="font-medium">{CIERRE_SGC_TEXTOS.SIN_DESHACER}</p>
                <p>{CIERRE_SGC_TEXTOS.CORREOS}</p>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={cerrando} onClick={() => setAbierto(false)}>
              <span>Cancelar</span>
            </Button>
            <Button type="button" disabled={!listo || cerrando} onClick={() => { void cerrar(); }}>
              {cerrando && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              <span>{cerrando ? "Cerrando..." : "Cerrar expediente"}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
