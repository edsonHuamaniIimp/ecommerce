"use client";

import { FacturacionPagina } from "@/components/facturacion/facturacion-pagina";
import { VISTAS_FACTURACION } from "@/lib/shared/constants";

/** Facturacion del alquiler regular: no incluye pabellones internacionales ni otras reservas administrativas. */
export default function FacturacionPage() {
  return <FacturacionPagina vista={VISTAS_FACTURACION.REGULAR} />;
}
