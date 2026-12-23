import { redirect } from "next/navigation";
import { DOCUMENTACION_RUTA } from "@/lib/shared/constants";

/** La guia interna ya no es parte de los manuales del cliente: vive en "Manuales y diagramas" (con sesion y permiso). */
export default function ManualSubsanacionAsociadoPage() {
  redirect(DOCUMENTACION_RUTA);
}
