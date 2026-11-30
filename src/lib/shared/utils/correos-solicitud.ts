import { esSolicitudAdministrativa } from "./tipo-solicitud";

/** Las solicitudes administrativas no envian correos (se conservan las alertas in-app). */
export function permiteCorreosSolicitud(tipoSolicitud: string | null | undefined): boolean {
  return !esSolicitudAdministrativa(tipoSolicitud);
}
