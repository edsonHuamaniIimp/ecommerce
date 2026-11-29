"use client";

import { FacturacionView } from "@/components/facturacion/facturacion-view";
import { VISTAS_FACTURACION } from "@/lib/shared/constants";

/** Facturacion del alquiler regular: no incluye pabellones internacionales ni otras reservas administrativas. */
export default function FacturacionPage() {
  return <FacturacionView vista={VISTAS_FACTURACION.REGULAR} />;
}
