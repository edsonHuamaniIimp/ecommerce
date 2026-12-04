import type { EmpresaEntity } from "@/domain/models/empresa";
import type { DatosFacturacionSolicitud } from "@/domain/models/entities";
import { TIPOS_COMPROBANTE, TIPOS_DOCUMENTO_EMPRESA, TIPOS_DOCUMENTO_PERSONA } from "@/lib/shared/constants";
import { normalizarDocumentoPersona, normalizarTipoDocumentoPersona } from "@/lib/shared/utils/documento-persona";

type EmpresaParaFacturar = Pick<
  EmpresaEntity,
  | "razonSocial"
  | "ruc"
  | "tipoDocumento"
  | "direccionFiscal"
  | "telefono"
  | "emailContacto"
  | "emailFacturacion"
  | "representanteCorreo"
  | "responsablePagosEmail"
  | "representanteLegalNombre"
  | "representanteLegalTipoDocumento"
  | "representanteLegalDni"
>;

const limpiar = (valor: string | null | undefined): string | undefined => valor?.trim() || undefined;

/**
 * Correo de contacto de la solicitud (identifica a quien la recibe: notificaciones y vinculo con la cuenta):
 * representante legal, contacto general o, a falta de ambos, el de facturacion.
 */
export function correoContactoEmpresa(empresa: Pick<EmpresaEntity, "representanteCorreo" | "emailContacto" | "emailFacturacion">): string | undefined {
  return limpiar(empresa.representanteCorreo) ?? limpiar(empresa.emailContacto) ?? limpiar(empresa.emailFacturacion);
}

/**
 * Correo de facturacion de la empresa: responsable de pagos, correo de facturacion (Tributos) y, si faltan,
 * el de contacto. Es el mismo orden con el que el SIE recibe el correo del cliente.
 */
export function correoFacturacionEmpresa(
  empresa: Pick<EmpresaEntity, "responsablePagosEmail" | "emailFacturacion" | "representanteCorreo" | "emailContacto">,
): string | undefined {
  return limpiar(empresa.responsablePagosEmail) ?? limpiar(empresa.emailFacturacion) ?? correoContactoEmpresa(empresa);
}

/**
 * Datos de facturacion de una solicitud construidos desde la ficha de la empresa (reserva interna).
 * Empresa extranjera (RUT/ID): el comprobante va a la EMPRESA aunque sea boleta. Boleta a persona nacional:
 * el titular es el representante legal (DNI, carne o pasaporte).
 */
export function construirDatosFacturacionDeEmpresa(empresa: EmpresaParaFacturar, tipoComprobante: string): DatosFacturacionSolicitud {
  const esEmpresaExtranjera = empresa.tipoDocumento === TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO;
  const esBoleta = tipoComprobante === TIPOS_COMPROBANTE.BOLETA && !esEmpresaExtranjera;
  const tipoDocumentoBoleta = normalizarTipoDocumentoPersona(empresa.representanteLegalTipoDocumento || TIPOS_DOCUMENTO_PERSONA.DNI);
  const representanteDni = normalizarDocumentoPersona(tipoDocumentoBoleta, empresa.representanteLegalDni);
  return {
    tipoComprobante,
    tipoDocumento: esBoleta ? tipoDocumentoBoleta : empresa.tipoDocumento,
    numeroDocumento: esBoleta ? representanteDni : empresa.ruc,
    razonSocial: esBoleta ? (empresa.representanteLegalNombre ?? empresa.razonSocial) : empresa.razonSocial,
    direccion: empresa.direccionFiscal ?? null,
    telefono: empresa.telefono ?? null,
    contacto: empresa.representanteLegalNombre ?? null,
    email: correoFacturacionEmpresa(empresa) ?? "",
    representanteTipoDocumento: empresa.representanteLegalTipoDocumento ?? null,
  };
}
