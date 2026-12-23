import {
  ESTADOS_DOCUMENTO_SOLICITUD,
  MOTIVOS_EMPRESAS_CONTRATO,
  PERMISSIONS,
  ROLES_EMPRESA_CONTRATO,
  TIPOS_COMPROBANTE,
  TIPOS_DOCUMENTO_EMPRESA,
  TIPOS_DOCUMENTO_SOLICITUD,
  type MotivoEmpresasContrato,
  type RolEmpresaContrato,
  type TipoComprobante,
} from "@/lib/shared/constants";
import { dateUtils } from "./date";
import { esPabellonInternacional } from "./tipo-solicitud";

interface DocumentoContratoLike {
  categoria?: string | null;
  userId?: string | null;
  estado?: string | null;
  createdAt?: Date | string | null;
}

/** Datos de la solicitud que deciden si se pueden cambiar sus empresas. */
export interface SolicitudEmpresasContratoLike {
  tipo?: string | null;
  flgActivo: boolean;
  iimpContrato?: string | null;
  /** true = Facturacion ya cargo el comprobante de alguna cuota. */
  tieneComprobanteCuota?: boolean;
  docsAdjuntos?: DocumentoContratoLike[] | null;
}

/** Solo los pabellones internacionales eligen por separado la empresa del contrato y la que factura. */
export function admiteEmpresasContrato(tipo: string | null | undefined): boolean {
  return esPabellonInternacional(tipo);
}

/** Quien puede ver y cambiar las empresas de un pabellon desde Solicitudes PI: el administrador. */
export function puedeCambiarEmpresasContrato(permisos: readonly string[]): boolean {
  return permisos.includes(PERMISSIONS.ADMIN_FULL) || permisos.includes(PERMISSIONS.SOLICITUDES_UPLOAD);
}

/** Desde Facturacion PI: todo el que entra a esa pantalla. */
export function puedeCambiarEmpresasEnFacturacion(permisos: readonly string[]): boolean {
  return permisos.includes(PERMISSIONS.ADMIN_FULL) || permisos.includes(PERMISSIONS.FACTURACION_VIEW);
}

const vigente = (d: DocumentoContratoLike): boolean => !d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO;
const masReciente = (docs: DocumentoContratoLike[]): number | null =>
  docs.reduce<number | null>((max, d) => {
    const fecha = dateUtils.toMs(d.createdAt ?? null) ?? 0;
    return max === null || fecha > max ? fecha : max;
  }, null);

/**
 * True si el contrato vigente ya esta firmado. No mira de quien es el documento: en un pabellon la empresa suele no
 * tener cuenta y el firmado lo carga el Asociado sin usuario.
 */
export function contratoPabellonFirmado(docs: DocumentoContratoLike[] | null | undefined): boolean {
  const vigentes = (docs ?? []).filter(vigente);
  const firmado = masReciente(vigentes.filter((d) => d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO));
  if (firmado === null) return false;
  const contrato = masReciente(
    vigentes.filter((d) => d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO && (d.userId === null || d.userId === undefined)),
  );
  return contrato === null || firmado >= contrato;
}

/** Por que no se pueden corregir los datos de las empresas de la solicitud; null = se puede. */
export function motivoNoModificarEmpresas(s: SolicitudEmpresasContratoLike): MotivoEmpresasContrato | null {
  if (!admiteEmpresasContrato(s.tipo)) return MOTIVOS_EMPRESAS_CONTRATO.NO_ES_PABELLON;
  if (!s.flgActivo) return MOTIVOS_EMPRESAS_CONTRATO.DADA_DE_BAJA;
  return null;
}

/**
 * Por que no se puede cambiar la empresa del contrato o la que factura; null = se puede. Ambas figuran en el
 * contrato, asi que con la firma vigente no cambian; la que factura tampoco si la reserva ya esta en el SIE o si una
 * cuota ya tiene comprobante.
 */
export function motivoNoCambiarEmpresa(s: SolicitudEmpresasContratoLike, rol: RolEmpresaContrato): MotivoEmpresasContrato | null {
  const general = motivoNoModificarEmpresas(s);
  if (general) return general;
  if (rol === ROLES_EMPRESA_CONTRATO.FACTURACION && s.iimpContrato?.trim()) return MOTIVOS_EMPRESAS_CONTRATO.REGISTRADA_EN_SIE;
  if (rol === ROLES_EMPRESA_CONTRATO.FACTURACION && s.tieneComprobanteCuota) return MOTIVOS_EMPRESAS_CONTRATO.COMPROBANTE_CARGADO;
  if (contratoPabellonFirmado(s.docsAdjuntos)) return MOTIVOS_EMPRESAS_CONTRATO.CONTRATO_FIRMADO;
  return null;
}

/** Comprobante que corresponde a la empresa que factura: con RUC, factura; extranjera, boleta a la empresa. */
export function comprobanteDeEmpresa(tipoDocumento: string | null | undefined): TipoComprobante {
  return tipoDocumento === TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO ? TIPOS_COMPROBANTE.BOLETA : TIPOS_COMPROBANTE.FACTURA;
}
