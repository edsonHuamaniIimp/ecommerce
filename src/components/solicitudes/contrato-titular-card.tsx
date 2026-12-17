"use client";

import { useEffect, useState } from "react";
import { Alert, AlertDescription, Badge, Button, RadioGroup, RadioGroupItem } from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, FileSignature, Info, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { DdRadioIndicator } from "@/components/debida-diligencia/dd-radio-indicator";
import { useConfirm } from "@/hooks/use-confirm";
import { solicitudesService } from "@/lib/client/api/services/solicitudes-service";
import {
  BADGE_STYLES,
  CAMPOS_EMPRESA_TITULAR_LABELS,
  CONTRATO_TITULARES,
  CONTRATO_TITULARES_VALORES,
  CONTRATO_TITULAR_LABELS,
  CONTRATO_TITULAR_TEXTOS,
  MOTIVOS_CONTRATO_TITULAR_MENSAJES,
  type ContratoTitular,
} from "@/lib/shared/constants";
import type { ContratoTitularDTO, EmpresaContratoTitularDTO } from "@/types/dto/solicitudes/contrato-titular.dto";

interface Props {
  solicitudId: string;
  /** Titular guardado en la fila: al cambiar, se vuelve a consultar. */
  titularFila: string | null | undefined;
  /** Refresca la fila tras regenerar el contrato. */
  onChanged: () => void;
  /** true = se muestra siempre (pestana Contrato del detalle), con el motivo cuando no aplica. */
  siempreVisible?: boolean;
}

/** Empresa (razon social y RUC) de una opcion. */
function EmpresaLinea({ empresa }: { empresa: EmpresaContratoTitularDTO | null }) {
  if (!empresa) return <span className="block text-xs text-muted-foreground">—</span>;
  return (
    <span className="block text-xs text-muted-foreground">
      <span className="font-medium text-foreground">{empresa.razonSocial}</span>
      <span className="font-mono"> · RUC {empresa.ruc}</span>
    </span>
  );
}

/**
 * Titular del contrato (solo administrador; casos especiales aprobados por Legal). Por defecto la empresa de
 * facturacion; la empresa solicitante usa sus datos de Perfil > Empresa y representante y la de facturacion
 * queda como tercero pagador. Fuera de la pestana Contrato solo se muestra si hay dos empresas distintas o si ya
 * se eligio la solicitante.
 */
export function ContratoTitularCard({ solicitudId, titularFila, onChanged, siempreVisible = false }: Props) {
  /* Resultado de la consulta por clave (solicitud + titular de la fila): si la clave cambia, se vuelve a cargar. */
  const clave = `${solicitudId}:${titularFila ?? ""}`;
  const [carga, setCarga] = useState<{ clave: string; info: ContratoTitularDTO | null; error: string | null } | null>(null);
  const cargando = carga?.clave !== clave;
  const info = cargando ? null : carga.info;
  const errorCarga = cargando ? null : carga.error;
  const setInfo = (data: ContratoTitularDTO) => setCarga({ clave, info: data, error: null });
  const [seleccion, setSeleccion] = useState<ContratoTitular>(CONTRATO_TITULARES.FACTURACION);
  const [guardando, setGuardando] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  useEffect(() => {
    let activo = true;
    solicitudesService
      .contratoTitular(solicitudId)
      .then((data) => {
        if (!activo) return;
        setCarga({ clave, info: data, error: null });
        setSeleccion(data.titular);
      })
      .catch((e: unknown) => {
        if (!activo) return;
        setCarga({ clave, info: null, error: e instanceof Error ? e.message : CONTRATO_TITULAR_TEXTOS.ERROR_CARGA });
      });
    return () => { activo = false; };
  }, [clave, solicitudId]);

  if (!info) {
    if (!siempreVisible) return null;
    return cargando ? (
      <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{CONTRATO_TITULAR_TEXTOS.CARGANDO}</span>
      </div>
    ) : (
      <p className="py-6 text-xs text-destructive">{errorCarga ?? CONTRATO_TITULAR_TEXTOS.ERROR_CARGA}</p>
    );
  }
  const esSolicitante = info.titular === CONTRATO_TITULARES.SOLICITANTE;
  const aplica = !info.motivoNoEditable && !info.motivoNoSolicitante;
  if (!siempreVisible && !esSolicitante && !aplica) return null;
  /* Sin una segunda empresa elegible, la opcion de la empresa solicitante queda deshabilitada (salvo que ya sea la titular). */
  const solicitanteDeshabilitada = Boolean(info.motivoNoSolicitante) && !esSolicitante;

  const faltantes = info.solicitante?.faltantes ?? [];
  const eligeSolicitante = seleccion === CONTRATO_TITULARES.SOLICITANTE;
  const bloqueoSeleccion = eligeSolicitante && (Boolean(info.motivoNoSolicitante) || faltantes.length > 0);
  const puedeAplicar = !guardando && !info.motivoNoEditable && seleccion !== info.titular && !bloqueoSeleccion;

  const aplicar = async () => {
    const ok = await confirm({
      title: CONTRATO_TITULAR_TEXTOS.CONFIRMAR_TITULO,
      description: `${CONTRATO_TITULAR_LABELS[seleccion]}. ${CONTRATO_TITULAR_TEXTOS.CONFIRMAR_DESCRIPCION}`,
      confirmLabel: CONTRATO_TITULAR_TEXTOS.ACCION,
    });
    if (!ok) return;
    setGuardando(true);
    try {
      const resultado = await solicitudesService.cambiarContratoTitular({ solicitudId, titular: seleccion });
      setInfo(resultado);
      setSeleccion(resultado.titular);
      toast.success(CONTRATO_TITULAR_TEXTOS.EXITO);
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : CONTRATO_TITULAR_TEXTOS.ERROR);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <FileSignature className="h-4 w-4 text-primary" />
          <span className="text-[11px] font-bold tracking-widest text-muted-foreground uppercase">{CONTRATO_TITULAR_TEXTOS.TITULO}</span>
        </span>
        <Badge className={`pointer-events-none text-[10px] ${esSolicitante ? BADGE_STYLES.WARNING : BADGE_STYLES.NEUTRAL}`}>
          <span>{CONTRATO_TITULAR_LABELS[info.titular]}</span>
        </Badge>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">{CONTRATO_TITULAR_TEXTOS.DESCRIPCION}</p>

      <RadioGroup
        value={seleccion}
        onValueChange={(valor) => setSeleccion(valor as ContratoTitular)}
        className="space-y-2"
        disabled={guardando || Boolean(info.motivoNoEditable)}
      >
        {CONTRATO_TITULARES_VALORES.map((valor) => {
          const elegido = seleccion === valor;
          const empresa = valor === CONTRATO_TITULARES.SOLICITANTE ? info.solicitante : info.facturacion;
          return (
            <label
              key={valor}
              className={`flex items-start gap-3 rounded-lg border bg-card p-3 transition-colors ${
                valor === CONTRATO_TITULARES.SOLICITANTE && solicitanteDeshabilitada
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer hover:bg-secondary/40"
              } ${elegido ? "border-primary ring-1 ring-primary" : "border-border"}`}
            >
              <RadioGroupItem
                value={valor}
                className="sr-only"
                disabled={valor === CONTRATO_TITULARES.SOLICITANTE && solicitanteDeshabilitada}
              />
              <span className="mt-0.5"><DdRadioIndicator selected={elegido} /></span>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block text-xs font-semibold text-foreground">{CONTRATO_TITULAR_LABELS[valor]}</span>
                <EmpresaLinea empresa={empresa} />
                {valor === CONTRATO_TITULARES.SOLICITANTE && elegido && info.facturacion && (
                  <span className="block text-[11px] text-muted-foreground">
                    <span>{CONTRATO_TITULAR_TEXTOS.PAGADOR}: </span>
                    <span className="font-medium text-foreground">{info.facturacion.razonSocial}</span>
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </RadioGroup>

      {eligeSolicitante && faltantes.length > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <span className="block text-xs">{CONTRATO_TITULAR_TEXTOS.FALTAN_DATOS}</span>
            <span className="mt-1 block text-xs font-semibold">
              {faltantes.map((campo) => CAMPOS_EMPRESA_TITULAR_LABELS[campo]).join(", ")}
            </span>
          </AlertDescription>
        </Alert>
      )}
      {info.motivoNoSolicitante && (
        <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>{MOTIVOS_CONTRATO_TITULAR_MENSAJES[info.motivoNoSolicitante]}</span>
        </p>
      )}
      {info.motivoNoEditable && (
        <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>{MOTIVOS_CONTRATO_TITULAR_MENSAJES[info.motivoNoEditable]}</span>
        </p>
      )}

      {!info.motivoNoEditable && (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 border-primary/40 text-xs font-medium text-primary hover:bg-primary/10"
            disabled={!puedeAplicar}
            onClick={() => { void aplicar(); }}
          >
            {guardando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span>{CONTRATO_TITULAR_TEXTOS.ACCION}</span>
          </Button>
        </div>
      )}

      {confirmDialog}
    </div>
  );
}
