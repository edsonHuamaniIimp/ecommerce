import {
  CAMPOS_EMPRESA_TITULAR_LABELS,
  CONTRATO_TITULARES,
  CONTRATO_TITULARES_VALORES,
  CONTRATO_TITULAR_TEXTOS,
  ESTADOS_FIRMA_CONTRATO,
  MOTIVOS_CONTRATO_TITULAR,
  SGC_LIFECYCLE_STATUSES,
  TIPOS_CONTRATO,
  type CampoEmpresaTitular,
  type ContratoTitular,
  type MotivoContratoTitular,
} from "@/lib/shared/constants";
import { estadoFirmaContrato } from "./solicitud-documentos";
import { resolverTipoContrato } from "./tipo-contrato";

/** Indica si un valor persistido es un titular de contrato conocido. */
export function esContratoTitular(valor: unknown): valor is ContratoTitular {
  return typeof valor === "string" && (CONTRATO_TITULARES_VALORES as string[]).includes(valor);
}

/** True si el contrato sale a nombre de la empresa de la cuenta (la de facturacion solo paga). */
export function titularEsSolicitante(s: { contratoTitular?: string | null }): boolean {
  return s.contratoTitular === CONTRATO_TITULARES.SOLICITANTE;
}

/** Titular efectivo: lo persistido o, por defecto, la empresa de facturacion. */
export function titularEfectivo(s: { contratoTitular?: string | null }): ContratoTitular {
  return titularEsSolicitante(s) ? CONTRATO_TITULARES.SOLICITANTE : CONTRATO_TITULARES.FACTURACION;
}

/**
 * RUC de la contraparte del contrato: el de la empresa de la cuenta cuando es titular
 * (caso especial) y, por defecto, el de la solicitud (datos de facturacion).
 */
export function rucTitularContrato(s: { contratoTitular?: string | null; ruc?: string | null; rucCuenta?: string | null }): string | null {
  if (titularEsSolicitante(s)) return s.rucCuenta?.trim() || null;
  return s.ruc?.trim() || null;
}

/** Datos de la empresa que el contrato necesita para salir a su nombre. */
export type EmpresaTitularLike = {
  [K in CampoEmpresaTitular]?: string | null;
};

/** Campos que faltan para que el contrato salga a nombre de la empresa (Perfil > Empresa y representante). */
export function camposFaltantesEmpresaTitular(empresa: EmpresaTitularLike): CampoEmpresaTitular[] {
  return (Object.keys(CAMPOS_EMPRESA_TITULAR_LABELS) as CampoEmpresaTitular[]).filter((campo) => !empresa[campo]?.trim());
}

/** Mensaje con los datos que el cliente debe completar en Perfil > Empresa y representante. */
export function mensajeFaltantesEmpresaTitular(faltantes: CampoEmpresaTitular[]): string {
  return `${CONTRATO_TITULAR_TEXTOS.FALTAN_DATOS} ${faltantes.map((campo) => CAMPOS_EMPRESA_TITULAR_LABELS[campo]).join(", ")}.`;
}

/** Datos de la solicitud que deciden si se puede cambiar el titular del contrato. */
export interface SolicitudContratoTitularLike {
  tipo?: string | null;
  tipoContrato?: string | null;
  flgActivo: boolean;
  sgcDocumentosEnviados?: boolean;
  sgcLifecycleStatus: string | null;
  docsAdjuntos?: Array<{ categoria?: string | null; userId?: string | null; estado?: string | null; createdAt?: Date | string | null }> | null;
}

/**
 * Motivo por el que no se puede cambiar el titular del contrato; null si se puede.
 * Solo el contrato estandar lleva el parrafo del tercero pagador. No se cambia si el
 * cliente ya firmo la version vigente ni con el contrato en el SGC (salvo que lo observe
 * o rechace), igual que el reemplazo del contrato del administrador.
 */
export function motivoNoCambiarTitular(s: SolicitudContratoTitularLike): MotivoContratoTitular | null {
  if (!s.flgActivo) return MOTIVOS_CONTRATO_TITULAR.DADA_DE_BAJA;
  if (resolverTipoContrato(s.tipoContrato, s.tipo) !== TIPOS_CONTRATO.ESTANDAR) {
    return MOTIVOS_CONTRATO_TITULAR.PLANTILLA_NO_ESTANDAR;
  }
  if (estadoFirmaContrato(s.docsAdjuntos) === ESTADOS_FIRMA_CONTRATO.VIGENTE) {
    return MOTIVOS_CONTRATO_TITULAR.CONTRATO_FIRMADO;
  }
  const sgcSubsanable =
    s.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED || s.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED;
  if (s.sgcDocumentosEnviados && !sgcSubsanable) return MOTIVOS_CONTRATO_TITULAR.CONTRATO_EN_SGC;
  return null;
}
