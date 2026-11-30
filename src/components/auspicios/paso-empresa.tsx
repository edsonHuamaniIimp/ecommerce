"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@nrivera-iimp/ui-kit-iimp";
import { EmpresaPicker } from "@/components/shared/empresa-picker";
import { MONEDAS, TIPOS_COMPROBANTE, TIPOS_DOCUMENTO_EMPRESA, TIPO_COMPROBANTE_LABELS } from "@/lib/shared/constants";
import type { EmpresaAccesoDTO } from "@/types/dto/usuarios/usuario.dto";

interface Props {
  empresa: EmpresaAccesoDTO | null;
  onEmpresa: (empresa: EmpresaAccesoDTO | null) => void;
  tipoComprobante: string;
  onTipoComprobante: (valor: string) => void;
  moneda: string;
  onMoneda: (valor: string) => void;
  puedePagarEnSoles: boolean;
  faltantes: string[];
}

const COMPROBANTES = [TIPOS_COMPROBANTE.FACTURA, TIPOS_COMPROBANTE.BOLETA] as const;
const MONEDAS_PAGO = [
  { valor: MONEDAS.USD, etiqueta: "Dólares (USD)" },
  { valor: MONEDAS.PEN, etiqueta: "Soles (PEN)" },
] as const;

/** Comprobante que impone el documento de la empresa: RUC -> factura; RUT/ID extranjero -> boleta. */
export function comprobanteObligado(empresa: EmpresaAccesoDTO | null): string | null {
  if (empresa?.tipoDocumentoEmpresa === TIPOS_DOCUMENTO_EMPRESA.RUC) return TIPOS_COMPROBANTE.FACTURA;
  if (empresa?.tipoDocumentoEmpresa === TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO) return TIPOS_COMPROBANTE.BOLETA;
  return null;
}

function Opciones({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-foreground">{titulo}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function PasoEmpresa({
  empresa,
  onEmpresa,
  tipoComprobante,
  onTipoComprobante,
  moneda,
  onMoneda,
  puedePagarEnSoles,
  faltantes,
}: Props) {
  const obligado = comprobanteObligado(empresa);
  return (
    <div className="space-y-5">
      <EmpresaPicker seleccion={empresa} onSeleccion={onEmpresa} fuentes={["local"]} permitirSinSie label="Empresa" />

      {empresa ? (
        faltantes.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-success">
            <CheckCircle2 className="h-4 w-4" />
            <span>{empresa.nombreEmpresa} tiene todos los datos necesarios.</span>
          </p>
        ) : (
          <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 text-warning" />
              <span>Completa estos datos de la empresa antes de seguir</span>
            </p>
            <ul className="mt-2 list-disc space-y-0.5 pl-6 text-muted-foreground">
              {faltantes.map((faltante) => <li key={faltante}>{faltante}</li>)}
            </ul>
          </div>
        )
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Opciones titulo="Tipo de facturación">
          {COMPROBANTES.map((valor) => (
            <Button
              key={valor}
              type="button"
              size="sm"
              variant={tipoComprobante === valor ? "default" : "outline"}
              disabled={obligado !== null && obligado !== valor}
              onClick={() => onTipoComprobante(valor)}
            >
              <span>{TIPO_COMPROBANTE_LABELS[valor] ?? valor}</span>
            </Button>
          ))}
          {obligado ? (
            <p className="w-full text-[11px] text-muted-foreground">
              {obligado === TIPOS_COMPROBANTE.FACTURA ? "La empresa tiene RUC: se factura con factura." : "La empresa es extranjera (RUT/ID): se factura con boleta."}
            </p>
          ) : null}
        </Opciones>
        <Opciones titulo="Moneda de la solicitud">
          {MONEDAS_PAGO.map(({ valor, etiqueta }) => (
            <Button
              key={valor}
              type="button"
              size="sm"
              variant={moneda === valor ? "default" : "outline"}
              disabled={valor === MONEDAS.PEN && !puedePagarEnSoles}
              onClick={() => onMoneda(valor)}
            >
              <span>{etiqueta}</span>
            </Button>
          ))}
          {!puedePagarEnSoles ? (
            <p className="w-full text-[11px] text-muted-foreground">Soles no disponible: el evento no tiene tipo de cambio.</p>
          ) : null}
        </Opciones>
      </div>
    </div>
  );
}
