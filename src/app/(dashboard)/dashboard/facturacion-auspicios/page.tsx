"use client";

import { FacturacionView } from "@/components/facturacion/facturacion-view";
import { VISTAS_FACTURACION } from "@/lib/shared/constants";

/** Facturacion de las reservas administrativas con stands y/o auspicios (reserva_empresa_auspicio). */
export default function FacturacionAuspiciosPage() {
  return <FacturacionView vista={VISTAS_FACTURACION.AUSPICIOS} />;
}
