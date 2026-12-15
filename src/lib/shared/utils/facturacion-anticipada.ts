import {
  ESTADOS_SOLICITUD,
  MOTIVOS_FACTURACION_ANTICIPADA,
  SGC_LIFECYCLE_STATUSES,
  type MotivoFacturacionAnticipada,
} from "@/lib/shared/constants";
import { legalDelegadaAlSgc } from "./revision-areas";
import { sgcAprobado } from "./sgc-estado";
import { esSolicitudAdministrativa } from "./tipo-solicitud";

/** Datos de la solicitud que deciden si sus cuotas esperan la aprobacion legal del SGC. */
export interface FacturacionAnticipadaLike {
  facturacionAnticipadaAt?: Date | string | null;
  sgcLifecycleStatus: string | null;
}

/**
 * True si la solicitud paso a Facturacion de forma anticipada y el SGC aun no aprueba el contrato.
 * Solo informativo (marca y etapa de revision): la cuota se factura en el SIE igual que cualquier otra.
 */
export function pendienteAprobacionLegal(s: FacturacionAnticipadaLike): boolean {
  return Boolean(s.facturacionAnticipadaAt) && !sgcAprobado(s.sgcLifecycleStatus);
}

/** Datos minimos para validar el paso anticipado a Facturacion (fila de dominio o DTO de la bandeja). */
export interface SolicitudFacturacionAnticipadaLike {
  tipo?: string | null;
  flgActivo: boolean;
  tieneFacturacion: boolean;
  estadoSolicitud: string;
  sgcEnabled: boolean;
  sgcLifecycleStatus: string | null;
  sgcDevolucionRequiereCambio?: boolean | null;
  revisiones: Array<{ area: string; estado: string }>;
}

/**
 * Motivo por el que una solicitud regular NO puede pasar a Facturacion antes de la aprobacion del SGC;
 * null si puede. Exige: activa, alquiler regular, sin Facturacion, no rechazada, revision legal delegada
 * al SGC y aun sin aprobar y (si se informa) DD APTA. No exige la aprobacion del Asociado ni el contrato
 * firmado: el unico filtro de negocio es la DD APTA (la firma se resuelve en la etapa del SGC).
 */
export function motivoNoFacturacionAnticipada(
  s: SolicitudFacturacionAnticipadaLike,
  opciones: { ddApto?: boolean } = {},
): MotivoFacturacionAnticipada | null {
  if (!s.flgActivo) return MOTIVOS_FACTURACION_ANTICIPADA.DADA_DE_BAJA;
  if (esSolicitudAdministrativa(s.tipo)) return MOTIVOS_FACTURACION_ANTICIPADA.NO_REGULAR;
  if (s.tieneFacturacion) return MOTIVOS_FACTURACION_ANTICIPADA.YA_EN_FACTURACION;
  const rechazoDefinitivo =
    s.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED && s.sgcDevolucionRequiereCambio === false;
  if (s.estadoSolicitud === ESTADOS_SOLICITUD.RECHAZADO || rechazoDefinitivo) {
    return MOTIVOS_FACTURACION_ANTICIPADA.RECHAZADA;
  }
  if (!s.sgcEnabled || !legalDelegadaAlSgc(s.revisiones)) return MOTIVOS_FACTURACION_ANTICIPADA.SIN_SGC;
  if (sgcAprobado(s.sgcLifecycleStatus)) return MOTIVOS_FACTURACION_ANTICIPADA.SGC_APROBADO;
  if (opciones.ddApto === false) return MOTIVOS_FACTURACION_ANTICIPADA.DD_NO_APTA;
  return null;
}
