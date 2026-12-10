"use client";

import { useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Label,
  RadioGroup,
  RadioGroupItem,
  Textarea,
} from "@nrivera-iimp/ui-kit-iimp";
import { CheckCircle2, Landmark, Loader2, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { DdRadioIndicator } from "./dd-radio-indicator";
import { useConfirm } from "@/hooks/use-confirm";
import { debidaDiligenciaService } from "@/lib/client/api/services/debida-diligencia-service";
import {
  DD_DECISIONES_GERENCIA,
  DD_DECISION_GERENCIA_LABELS,
  type DdAccionLegal,
} from "@/lib/shared/constants";
import type { DdInformeLegalUploadResponseDTO } from "@/types/dto/debida-diligencia";

interface Props {
  expedienteId: string;
  codigo: string;
  /** Motivo de Observado: se propone como motivo de NO APTO. */
  motivoObservado: string | null;
  onClose: () => void;
  onDone: () => void;
}

/**
 * Decision de Gerencia sobre un expediente Observado por Legal. La registra Legal:
 * Conforme (vuelve a Logistica) o NO APTO (cierra la debida diligencia).
 */
export function DdLegalGerenciaDialog({ expedienteId, codigo, motivoObservado, onClose, onDone }: Props) {
  const { confirm, confirmDialog } = useConfirm();
  const [decision, setDecision] = useState<DdAccionLegal>(DD_DECISIONES_GERENCIA.CONFORME);
  const [motivo, setMotivo] = useState("");
  const [comentarioInterno, setComentarioInterno] = useState("");
  const [informe, setInforme] = useState<DdInformeLegalUploadResponseDTO | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const noApto = decision === DD_DECISIONES_GERENCIA.NO_APTO;
  const puedeGuardar = (!noApto || motivo.trim().length > 0) && !guardando && !subiendo;

  const elegir = (valor: DdAccionLegal) => {
    setDecision(valor);
    setError(null);
    if (valor === DD_DECISIONES_GERENCIA.NO_APTO && !motivo.trim() && motivoObservado) setMotivo(motivoObservado);
    /* El motivo del Observado solo se propone para NO APTO: en Conforme el cliente lo veria como comentario. */
    if (valor === DD_DECISIONES_GERENCIA.CONFORME && motivoObservado && motivo.trim() === motivoObservado.trim()) {
      setMotivo("");
    }
  };

  const subirInforme = async (file: File) => {
    setSubiendo(true);
    setError(null);
    try {
      setInforme(await debidaDiligenciaService.subirInformeLegal(file));
      toast.success("Informe legal cargado");
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : "No se pudo cargar el informe legal";
      setError(mensaje);
      toast.error(mensaje);
    } finally {
      setSubiendo(false);
    }
  };

  const guardar = async () => {
    if (noApto && !motivo.trim()) {
      setError("El motivo de NO APTO es obligatorio.");
      return;
    }
    const ok = await confirm({
      title: noApto ? "Gerencia: NO APTO" : "Gerencia: Conforme",
      description: noApto
        ? "La debida diligencia se cerrará como NO APTO y se notificará al cliente. No se puede deshacer."
        : "El expediente volverá a Logística como Conforme para la decisión final.",
      confirmLabel: noApto ? "Declarar NO APTO" : "Registrar Conforme",
      destructive: noApto,
    });
    if (!ok) return;
    setGuardando(true);
    setError(null);
    try {
      await debidaDiligenciaService.resolverLegal({
        expedienteId,
        decision,
        gerencia: true,
        motivo: motivo.trim() || null,
        comentarioInterno: comentarioInterno.trim() || null,
        documentosObservados: [],
        informeLegalNombre: informe?.nombre ?? null,
        informeLegalUrl: informe?.url ?? null,
      });
      toast.success(
        noApto
          ? "Gerencia declaró NO APTO la debida diligencia"
          : "Conforme por decisión de Gerencia; el expediente volvió a Logística",
      );
      onDone();
      onClose();
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : "No se pudo registrar la decisión de Gerencia";
      setError(mensaje);
      toast.error(mensaje);
    } finally {
      setGuardando(false);
    }
  };

  const opciones = [
    {
      value: DD_DECISIONES_GERENCIA.CONFORME,
      ayuda: "El expediente vuelve a Logística para la decisión final.",
      icon: <CheckCircle2 className="h-4 w-4 text-success" />,
    },
    {
      value: DD_DECISIONES_GERENCIA.NO_APTO,
      ayuda: "Cierra la debida diligencia como NO APTO y notifica al cliente.",
      icon: <XCircle className="h-4 w-4 text-destructive" />,
    },
  ];

  return (
    <Dialog open onOpenChange={(abierto) => { if (!abierto && !guardando) onClose(); }}>
      <DialogContent className="w-[calc(100vw-2rem)] space-y-4 sm:max-w-lg">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Landmark className="h-5 w-5 text-primary" />
            <span>Decisión de Gerencia</span>
          </DialogTitle>
          <p className="text-xs text-muted-foreground">
            Expediente {codigo} Observado por Legal. Registra lo que decidió Gerencia.
          </p>
        </DialogHeader>

        <RadioGroup value={decision} onValueChange={(valor) => elegir(valor as DdAccionLegal)} className="space-y-2">
          {opciones.map((opcion) => (
            <label
              key={opcion.value}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-secondary/40 ${decision === opcion.value ? "border-primary ring-1 ring-primary" : "border-border"}`}
            >
              <RadioGroupItem value={opcion.value} className="sr-only" />
              <span className="mt-0.5"><DdRadioIndicator selected={decision === opcion.value} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  {opcion.icon}
                  <span>{DD_DECISION_GERENCIA_LABELS[opcion.value]}</span>
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{opcion.ayuda}</span>
              </span>
            </label>
          ))}
        </RadioGroup>

        <div className="space-y-1.5">
          <Label className="text-sm">
            {noApto ? "Motivo de NO APTO" : "Comentario de Legal"}{" "}
            {noApto ? <span className="text-destructive">*</span> : <span className="text-xs font-normal text-muted-foreground">(opcional)</span>}
          </Label>
          <Textarea
            value={motivo}
            onChange={(e) => { setMotivo(e.target.value); setError(null); }}
            placeholder={noApto ? "Se envía al cliente en el correo de cierre (obligatorio)" : "Comentario de la decisión"}
            className="min-h-24 text-sm"
            maxLength={2000}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-sm">
            Comentario interno <span className="text-xs font-normal text-muted-foreground">(solo Legal y Logística)</span>
          </Label>
          <Textarea
            value={comentarioInterno}
            onChange={(e) => setComentarioInterno(e.target.value)}
            placeholder="No lo ve el cliente"
            className="min-h-20 text-sm"
            maxLength={2000}
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-sm font-medium">
            Informe legal <span className="text-xs font-normal text-muted-foreground">(opcional · PDF, máx. 10 MB)</span>
          </p>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void subirInforme(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full gap-1.5 text-xs"
            disabled={subiendo || guardando}
            onClick={() => inputRef.current?.click()}
          >
            {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            <span>{informe ? "Reemplazar informe" : "Adjuntar informe PDF"}</span>
          </Button>
          {informe ? <p className="break-all text-xs text-success">{informe.nombre}</p> : null}
        </div>

        {error ? <p className="text-xs text-destructive">{error}</p> : null}
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1 text-sm" onClick={onClose} disabled={guardando}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant={noApto ? "destructive" : "default"}
            className="flex-[2] gap-1.5 text-sm"
            disabled={!puedeGuardar}
            onClick={() => void guardar()}
          >
            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Landmark className="h-4 w-4" />}
            <span>{noApto ? "Declarar NO APTO" : "Registrar Conforme"}</span>
          </Button>
        </div>
        {confirmDialog}
      </DialogContent>
    </Dialog>
  );
}
