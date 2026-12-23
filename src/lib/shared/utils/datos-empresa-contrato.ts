import {
  EMPRESAS_CONTRATO_TEXTOS,
  REGEX_EMAIL,
  ROLES_EMPRESA_CONTRATO,
  TIPOS_COMPROBANTE,
  TIPOS_DOCUMENTO_EMPRESA,
  TIPOS_DOCUMENTO_PERSONA,
  type RolEmpresaContrato,
} from "@/lib/shared/constants";
import type { ActualizarEmpresaRequestDTO } from "@/types/dto/empresas";
import type { EmpresaContratoDTO, FichaEmpresaContratoDTO } from "@/types/dto/solicitudes/empresas-contrato.dto";
import { errorPaisEmpresa, esRucPeruano, paisFijadoPorDocumento } from "./documento-empresa";
import { normalizarDocumentoPersona, normalizarTipoDocumentoPersona, validarDocumentoPersona } from "./documento-persona";

/** Datos de la ficha que usa cada empresa de la solicitud (pabellones). */
export interface DatosEmpresaContratoForm {
  razonSocial: string;
  pais: string;
  direccionFiscal: string;
  telefono: string;
  /** Contacto si firma el contrato; correo de facturacion si factura. */
  correo: string;
  representanteNombre: string;
  representanteTipoDocumento: string;
  representanteDocumento: string;
  partidaElectronica: string;
  /** Responsable de pagos: en pabellones no hay cuenta del cliente que lo registre. */
  pagosNombre: string;
  pagosTelefono: string;
}

export type CampoDatosEmpresaContrato = keyof DatosEmpresaContratoForm;

/** Texto con contenido real: las fichas importadas traen "--" o "." cuando no hay dato. null = no hay. */
export function textoReal(valor: string | null | undefined): string | null {
  const limpio = valor?.trim() ?? "";
  return /[\p{L}\p{N}]/u.test(limpio) ? limpio : null;
}

/** Campos que se pueden dejar vacios. */
export const CAMPOS_EMPRESA_OPCIONALES: CampoDatosEmpresaContrato[] = ["telefono", "partidaElectronica", "pagosNombre", "pagosTelefono"];

const REPRESENTANTE: CampoDatosEmpresaContrato[] = ["representanteNombre", "representanteTipoDocumento", "representanteDocumento"];

/** La boleta de una empresa peruana sale a nombre de su representante legal; la de una extranjera, a la empresa. */
export function facturaAlRepresentante(tipoComprobante: string | null | undefined, tipoDocumento: string | null | undefined): boolean {
  return tipoComprobante === TIPOS_COMPROBANTE.BOLETA && tipoDocumento !== TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO;
}

/**
 * Campos que se corrigen segun lo que hace la empresa: solo los que salen en el contrato o usa Facturacion. El pais
 * de la que factura solo importa si es extranjera (el SIE lo exige).
 */
export function camposDatosEmpresa(rol: RolEmpresaContrato, documento: string, alRepresentante = false): CampoDatosEmpresaContrato[] {
  if (rol === ROLES_EMPRESA_CONTRATO.CONTRATO) {
    return ["razonSocial", "direccionFiscal", "pais", "correo", ...REPRESENTANTE, "partidaElectronica"];
  }
  return [
    "razonSocial",
    "direccionFiscal",
    ...(esRucPeruano(documento) ? [] : ["pais" as const]),
    "telefono",
    "correo",
    "pagosNombre",
    "pagosTelefono",
    ...(alRepresentante ? REPRESENTANTE : []),
  ];
}

type CampoCorreo = "representanteCorreo" | "emailContacto" | "responsablePagosEmail" | "emailFacturacion";

/** Campo de la ficha del que sale hoy el correo; vacio, se guarda en el general de cada uso. */
function campoCorreo(empresa: FichaEmpresaContratoDTO, rol: RolEmpresaContrato): CampoCorreo {
  if (rol === ROLES_EMPRESA_CONTRATO.CONTRATO) return empresa.representanteCorreo?.trim() ? "representanteCorreo" : "emailContacto";
  return empresa.responsablePagosEmail?.trim() ? "responsablePagosEmail" : "emailFacturacion";
}

/** Correo que hoy se usa: si falta el propio, el que toma el sistema en su lugar. */
function correoVigente(empresa: FichaEmpresaContratoDTO, rol: RolEmpresaContrato): string {
  const contacto = [empresa.representanteCorreo, empresa.emailContacto];
  const orden = rol === ROLES_EMPRESA_CONTRATO.CONTRATO
    ? [...contacto, empresa.emailFacturacion]
    : [empresa.responsablePagosEmail, empresa.emailFacturacion, ...contacto];
  return orden.map((correo) => correo?.trim()).find(Boolean) ?? "";
}

export function formularioDatosEmpresa(empresa: FichaEmpresaContratoDTO, rol: RolEmpresaContrato): DatosEmpresaContratoForm {
  return {
    razonSocial: empresa.razonSocial ?? "",
    pais: paisFijadoPorDocumento(empresa.ruc) ?? empresa.pais ?? "",
    direccionFiscal: empresa.direccionFiscal ?? "",
    telefono: empresa.telefono ?? "",
    correo: correoVigente(empresa, rol),
    representanteNombre: empresa.representanteLegalNombre ?? "",
    representanteTipoDocumento: normalizarTipoDocumentoPersona(empresa.representanteLegalTipoDocumento ?? TIPOS_DOCUMENTO_PERSONA.DNI),
    representanteDocumento: empresa.representanteLegalDni ?? "",
    partidaElectronica: empresa.partidaElectronica ?? "",
    pagosNombre: empresa.responsablePagosNombre ?? "",
    pagosTelefono: empresa.responsablePagosTelefono ?? "",
  };
}

/**
 * Datos que la solicitud tiene distintos a los de la ficha (la ficha se corrigio despues de crearla). Al guardar
 * quedan los de la ficha: se avisa en cada campo para que el cambio no pase inadvertido.
 */
export function datosDistintosEnSolicitud(
  empresa: FichaEmpresaContratoDTO,
  rol: RolEmpresaContrato,
  vigente: EmpresaContratoDTO | null,
): Partial<Record<CampoDatosEmpresaContrato, string>> {
  if (!vigente) return {};
  const ficha = formularioDatosEmpresa(empresa, rol);
  const enSolicitud: Partial<Record<CampoDatosEmpresaContrato, string | null>> = {
    razonSocial: vigente.razonSocial,
    direccionFiscal: vigente.direccion,
    telefono: vigente.telefono,
    correo: vigente.correo,
  };
  const distintos: Partial<Record<CampoDatosEmpresaContrato, string>> = {};
  for (const campo of Object.keys(enSolicitud) as CampoDatosEmpresaContrato[]) {
    const valor = enSolicitud[campo]?.trim();
    if (valor && valor !== ficha[campo].trim()) distintos[campo] = valor;
  }
  return distintos;
}

export function erroresDatosEmpresa(
  form: DatosEmpresaContratoForm,
  campos: CampoDatosEmpresaContrato[],
  documentoEmpresa: string,
): Partial<Record<CampoDatosEmpresaContrato, string>> {
  const errores: Partial<Record<CampoDatosEmpresaContrato, string>> = {};
  for (const campo of campos) {
    if (!CAMPOS_EMPRESA_OPCIONALES.includes(campo) && !textoReal(form[campo])) errores[campo] = EMPRESAS_CONTRATO_TEXTOS.OBLIGATORIO;
  }
  const errorPais = campos.includes("pais") ? errorPaisEmpresa(documentoEmpresa, form.pais) : null;
  if (errorPais) errores.pais = errorPais;
  if (!errores.correo && campos.includes("correo") && !REGEX_EMAIL.test(form.correo.trim())) errores.correo = EMPRESAS_CONTRATO_TEXTOS.CORREO_INVALIDO;
  if (!errores.representanteDocumento && campos.includes("representanteDocumento")) {
    const error = validarDocumentoPersona(
      form.representanteTipoDocumento,
      normalizarDocumentoPersona(form.representanteTipoDocumento, form.representanteDocumento),
    );
    if (error) errores.representanteDocumento = error;
  }
  return errores;
}

/** Campos del formulario que se corrigieron, para que el servidor arme el cambio de la ficha. */
export function camposCorregidos(
  empresa: FichaEmpresaContratoDTO,
  rol: RolEmpresaContrato,
  form: DatosEmpresaContratoForm,
  campos: CampoDatosEmpresaContrato[],
): Partial<DatosEmpresaContratoForm> {
  const antes = formularioDatosEmpresa(empresa, rol);
  return Object.fromEntries(campos.filter((campo) => form[campo].trim() !== antes[campo].trim()).map((campo) => [campo, form[campo].trim()]));
}

/** Cambios para la ficha: solo lo que se corrigio. null = nada cambio. */
export function cambiosDatosEmpresa(
  empresa: FichaEmpresaContratoDTO,
  rol: RolEmpresaContrato,
  form: DatosEmpresaContratoForm,
  campos: CampoDatosEmpresaContrato[],
): ActualizarEmpresaRequestDTO | null {
  const antes = { ...formularioDatosEmpresa(empresa, rol), pais: empresa.pais ?? "" };
  const cambio = (campo: CampoDatosEmpresaContrato) => campos.includes(campo) && form[campo].trim() !== antes[campo].trim();
  const cambios: Omit<ActualizarEmpresaRequestDTO, "id"> = {
    ...(cambio("razonSocial") ? { razonSocial: form.razonSocial.trim() } : {}),
    ...(cambio("pais") ? { pais: form.pais.trim() } : {}),
    ...(cambio("direccionFiscal") ? { direccionFiscal: form.direccionFiscal.trim() } : {}),
    ...(cambio("telefono") ? { telefono: form.telefono.trim() || null } : {}),
    ...(cambio("correo") ? { [campoCorreo(empresa, rol)]: form.correo.trim() } : {}),
    ...(cambio("partidaElectronica") ? { partidaElectronica: form.partidaElectronica.trim() || null } : {}),
    ...(cambio("pagosNombre") ? { responsablePagosNombre: form.pagosNombre.trim() || null } : {}),
    ...(cambio("pagosTelefono") ? { responsablePagosTelefono: form.pagosTelefono.trim() || null } : {}),
    /* El documento se valida segun su tipo: los tres van juntos. */
    ...(REPRESENTANTE.some(cambio)
      ? {
          representanteLegalNombre: form.representanteNombre.trim(),
          representanteLegalTipoDocumento: form.representanteTipoDocumento,
          representanteLegalDni: normalizarDocumentoPersona(form.representanteTipoDocumento, form.representanteDocumento),
        }
      : {}),
  };
  return Object.keys(cambios).length > 0 ? { id: empresa.id, ...cambios } : null;
}
