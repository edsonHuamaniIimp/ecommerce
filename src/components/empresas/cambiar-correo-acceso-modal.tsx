"use client";

import { useState } from "react";
import { Button, Checkbox, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Input, Label } from "@nrivera-iimp/ui-kit-iimp";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { empresasService } from "@/lib/client/api/services/empresas-service";
import { MENSAJES_CAMBIO_CORREO_ACCESO, REGEX_EMAIL, VALIDACIONES } from "@/lib/shared/constants";
import { esEmailProvisional } from "@/lib/shared/utils/email";
import type { ResultadoCambioCorreoAccesoDTO } from "@/types/dto/empresas";

interface Props {
  empresaId: string;
  razonSocial: string;
  /** Correo de acceso vigente de la cuenta del Portal (puede ser el provisional por RUC). */
  correoActual: string;
  /** Correo del representante legal en la ficha (formulario abierto). */
  correoRepresentante: string;
  onClose: () => void;
  onCambiado: (resultado: ResultadoCambioCorreoAccesoDTO) => void;
}

/** Valida el correo nuevo en el cliente (el backend vuelve a validar). */
function errorCorreo(correo: string, actual: string): string | null {
  if (!correo) return "Ingresa el correo nuevo";
  if (correo.length > VALIDACIONES.EMAIL_MAX || !REGEX_EMAIL.test(correo)) return MENSAJES_CAMBIO_CORREO_ACCESO.CORREO_INVALIDO;
  if (esEmailProvisional(correo)) return MENSAJES_CAMBIO_CORREO_ACCESO.CORREO_PROVISIONAL;
  if (correo === actual.trim().toLowerCase()) return MENSAJES_CAMBIO_CORREO_ACCESO.MISMO_CORREO;
  return null;
}

/**
 * Cambio del correo de acceso (login) de la cuenta del Portal de la empresa.
 * No cambia la contrasena; la sesion abierta del cliente se cierra.
 */
export function CambiarCorreoAccesoModal({ empresaId, razonSocial, correoActual, correoRepresentante, onClose, onCambiado }: Props) {
  const [correo, setCorreo] = useState("");
  /* Por defecto se alinea el representante si su correo era el de acceso, estaba vacio o la cuenta era provisional. */
  const [actualizarRepresentante, setActualizarRepresentante] = useState(() => {
    const representante = correoRepresentante.trim().toLowerCase();
    return !representante || representante === correoActual.trim().toLowerCase() || esEmailProvisional(correoActual);
  });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const esProvisional = esEmailProvisional(correoActual);

  const guardar = async () => {
    const limpio = correo.trim().toLowerCase();
    const invalido = errorCorreo(limpio, correoActual);
    if (invalido) {
      setError(invalido);
      return;
    }
    setEnviando(true);
    try {
      const resultado = await empresasService.cambiarCorreoAcceso({ id: empresaId, email: limpio, actualizarRepresentante });
      toast.success(
        resultado.avisoEnviado
          ? `Correo de acceso cambiado a ${resultado.emailNuevo}. Se envio un aviso al cliente.`
          : `Correo de acceso cambiado a ${resultado.emailNuevo}. No se pudo enviar el aviso por correo.`,
      );
      onCambiado(resultado);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar el correo de acceso");
    }
    setEnviando(false);
  };

  return (
    <Dialog open onOpenChange={(v) => { if (!v && !enviando) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle className="text-base font-semibold">Cambiar correo de acceso</DialogTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            <span>Cuenta del Portal del Cliente de {razonSocial}.</span>
          </p>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Correo actual</p>
            <p className="truncate font-mono text-xs text-foreground">
              <span>{esProvisional ? `${correoActual} (usuario solo RUC/RUT)` : correoActual}</span>
            </p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="correo-acceso-nuevo" className="text-xs">
              Correo nuevo <span className="text-destructive">*</span>
            </Label>
            <Input
              id="correo-acceso-nuevo"
              type="email"
              value={correo}
              onChange={(e) => { setCorreo(e.target.value); setError(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void guardar(); } }}
              placeholder="representante@empresa.pe"
              maxLength={VALIDACIONES.EMAIL_MAX}
              autoFocus
              className={`h-9 text-sm ${error ? "border-destructive" : ""}`}
            />
            {error && <p className="text-[11px] text-destructive"><span>{error}</span></p>}
          </div>
          <div className="flex items-start gap-2">
            <Checkbox
              id="correo-acceso-representante"
              checked={actualizarRepresentante}
              onCheckedChange={(v) => setActualizarRepresentante(v === true)}
              className="mt-0.5"
            />
            <Label htmlFor="correo-acceso-representante" className="text-xs font-normal leading-snug">
              Usar tambien como correo del representante legal
            </Label>
          </div>
          <p className="text-[11px] text-muted-foreground">
            <span>
              La contrasena no cambia. Si el cliente tiene una sesion abierta, se cerrara y debera ingresar con el
              correo nuevo o con el RUC/RUT de la empresa. Se enviara un aviso al correo anterior y al nuevo.
            </span>
          </p>
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={enviando}><span>Cancelar</span></Button>
          <Button size="sm" onClick={() => { void guardar(); }} disabled={enviando}>
            {enviando && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            <span>Cambiar correo</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
