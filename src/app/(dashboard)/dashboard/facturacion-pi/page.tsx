"use client";

import { FacturacionPagina } from "@/components/facturacion/facturacion-pagina";
import { VISTAS_FACTURACION } from "@/lib/shared/constants";

/** Facturacion de las solicitudes de pabellones internacionales (/dashboard/reservar-empresa). */
export default function FacturacionPiPage() {
  return <FacturacionPagina vista={VISTAS_FACTURACION.PABELLONES_INTERNACIONALES} />;
}
