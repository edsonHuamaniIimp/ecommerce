"use client";

import { FacturacionPagina } from "@/components/facturacion/facturacion-pagina";
import { VISTAS_FACTURACION } from "@/lib/shared/constants";

/** Facturacion de las reservas administrativas con stands y/o auspicios (reserva_empresa_auspicio). */
export default function FacturacionAuspiciosPage() {
  return <FacturacionPagina vista={VISTAS_FACTURACION.AUSPICIOS} />;
}
