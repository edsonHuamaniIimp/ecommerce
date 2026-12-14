import {
  ESTADOS_FIRMA_CONTRATO,
  ESTADOS_REVISION,
  ESTADOS_SOLICITUD,
  MOTIVOS_FACTURACION_ANTICIPADA,
  REVISION_AREAS,
  SGC_LIFECYCLE_STATUSES,
  type MotivoFacturacionAnticipada,
} from "@/lib/shared/constants";
import { legalDelegadaAlSgc } from "./revision-areas";
import { sgcAprobado } from "./sgc-estado";
import { estadoFirmaContrato } from "./solicitud-documentos";
import { esSolicitudAdministrativa } from "./tipo-solicitud";

/** Datos de la solicitud que deciden si sus cuotas esperan la aprobacion legal del SGC. */
export interface FacturacionAnticipadaLike {
  facturacionAnticipadaAt?: Date | string | null;
  sgcLifecycleStatus: string | null;
}

/**
 * True si la solicitud paso a Facturacion de forma anticipada y el SGC aun no aprueba el contrato:
 * la cobranza existe, pero la cuota no se factura en el SIE y la etapa sigue siendo la de revision.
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
  docsAdjuntos?: Parameters<typeof estadoFirmaContrato>[0];
}

/**
 * Motivo por el que una solicitud regular NO puede pasar a Facturacion antes de la aprobacion del SGC;
 * null si puede. Exige: activa, alquiler regular, sin Facturacion, no rechazada, revision legal delegada
 * al SGC y aun sin aprobar, Asociado aprobado, contrato firmado vigente y (si se informa) DD APTA.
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
  const asociado = s.revisiones.find((r) => r.area === REVISION_AREAS.ASOCIADO);
  if (asociado?.estado !== ESTADOS_REVISION.APROBADO) return MOTIVOS_FACTURACION_ANTICIPADA.ASOCIADO_PENDIENTE;
  if (estadoFirmaContrato(s.docsAdjuntos) !== ESTADOS_FIRMA_CONTRATO.VIGENTE) {
    return MOTIVOS_FACTURACION_ANTICIPADA.CONTRATO_SIN_FIRMA;
  }
  if (opciones.ddApto === false) return MOTIVOS_FACTURACION_ANTICIPADA.DD_NO_APTA;
  return null;
}
