"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@nrivera-iimp/ui-kit-iimp";
import { formatearMonto } from "@/lib/shared/utils/moneda";
import type { ResumenSolicitudAuspicios } from "@/lib/shared/utils/resumen-solicitud-auspicios";

interface Props {
  empresa: string | null;
  cantidadStands: number;
  cantidadAuspicios: number;
  moneda: string;
  resumen: ResumenSolicitudAuspicios;
}

function Fila({ etiqueta, valor, fuerte = false }: { etiqueta: string; valor: string; fuerte?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-2 ${fuerte ? "border-t pt-2 text-sm font-semibold" : "text-xs"}`}>
      <span className={fuerte ? "" : "text-muted-foreground"}>{etiqueta}</span>
      <span className="tabular-nums">{valor}</span>
    </div>
  );
}

/** Resumen siempre visible: el usuario ve cuánto suma lo que va eligiendo. */
export function ResumenLateral({ empresa, cantidadStands, cantidadAuspicios, moneda, resumen }: Props) {
  const monto = (valor: number) => formatearMonto(valor, moneda, { decimales: 2 });
  return (
    <Card className="lg:sticky lg:top-4">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">Tu solicitud</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="truncate text-xs text-muted-foreground">{empresa ?? "Aún sin empresa"}</p>
        <Fila etiqueta={`Stands (${cantidadStands})`} valor={monto(resumen.netoStands)} />
        <Fila etiqueta={`Auspicios (${cantidadAuspicios})`} valor={monto(resumen.netoAuspicios)} />
        {resumen.descuentoMonto > 0 ? <Fila etiqueta="Descuento" valor={`− ${monto(resumen.descuentoMonto)}`} /> : null}
        <Fila etiqueta="Subtotal" valor={monto(resumen.neto)} />
        <Fila etiqueta="IGV (18%)" valor={monto(resumen.importes.igv)} />
        <Fila etiqueta="Total" valor={monto(resumen.importes.total)} fuerte />
      </CardContent>
    </Card>
  );
}
