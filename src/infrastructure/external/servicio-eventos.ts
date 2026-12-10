import { EVENTOS_API_URL_DEFAULT } from "@/lib/shared/constants";

/**
 * Base de la API publica de servicio-eventos (SIE 2.0): `EVENTOS_API_URL`, o la misma
 * del liststand (`LISTSTAND_API_URL`), o Pruebas. Sin barra final.
 */
export function servicioEventosBaseUrl(): string {
  return (process.env.EVENTOS_API_URL || process.env.LISTSTAND_API_URL || EVENTOS_API_URL_DEFAULT).replace(/\/+$/, "");
}
