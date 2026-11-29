"use client";

import { FacturacionView } from "@/components/facturacion/facturacion-view";
import { VISTAS_FACTURACION } from "@/lib/shared/constants";

/** Facturacion de las solicitudes de pabellones internacionales (/dashboard/reservar-empresa). */
export default function FacturacionPiPage() {
  return <FacturacionView vista={VISTAS_FACTURACION.PABELLONES_INTERNACIONALES} />;
}
