import {
  EMPRESA_DOCUMENTO_MENSAJES,
  EMPRESA_PAIS_MENSAJES,
  PAIS_DEFAULT,
  REGEX_RUC,
  REGEX_DOCUMENTO_EMPRESA,
  RUC_PERUANO_PREFIJOS,
  TIPOS_DOCUMENTO_EMPRESA,
  TIPOS_DOCUMENTO_EMPRESA_LABELS,
  type TipoDocumentoEmpresa,
} from "@/lib/shared/constants";
import { paisDeTexto } from "./pais";

/**
 * Normaliza el documento de una empresa (RUC o RUT/no domiciliado): sin espacios,
 * puntos ni guiones; en mayusculas (la fuente exige alfanumerico hasta 20).
 */
export function normalizarDocumentoEmpresa(documento: string | null | undefined): string {
  return String(documento ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Resuelve el tipo de documento de empresa (codigo de servicio-persona):
 * - valor explicito del archivo/UI: RUC/6 o RUT/0 (aliases de no domiciliado);
 * - sin valor: autodetecta (11 digitos = RUC; el resto, RUT/no domiciliado).
 * Devuelve null solo si el valor explicito no se reconoce.
 */
export function resolverTipoDocumentoEmpresa(valor: string | null | undefined, documento: string): TipoDocumentoEmpresa | null {
  const v = String(valor ?? "").trim().toUpperCase();
  if (!v) {
    return REGEX_RUC.test(normalizarDocumentoEmpresa(documento))
      ? TIPOS_DOCUMENTO_EMPRESA.RUC
      : TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO;
  }
  if (v === "RUC" || v === TIPOS_DOCUMENTO_EMPRESA.RUC) return TIPOS_DOCUMENTO_EMPRESA.RUC;
  if (
    v === "RUT" ||
    v === "DNI" ||
    v === "EXTRANJERO" ||
    v === "EXTRANJERA" ||
    v === "OTRO" ||
    v === "NO DOMICILIADO" ||
    v === "NO_DOMICILIADO" ||
    v === TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO
  ) {
    return TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO;
  }
  return null;
}

/** Valida el documento segun su tipo; devuelve el error o null si es valido. */
export function validarDocumentoEmpresa(tipo: TipoDocumentoEmpresa, documento: string): string | null {
  const doc = normalizarDocumentoEmpresa(documento);
  if (!doc) return "Documento obligatorio";
  if (tipo === TIPOS_DOCUMENTO_EMPRESA.RUC) {
    return REGEX_RUC.test(doc) ? null : "RUC invalido (11 digitos)";
  }
  return REGEX_DOCUMENTO_EMPRESA.test(doc) ? null : "RUT/Documento invalido (alfanumerico, maximo 20)";
}

/** Etiqueta visible del tipo de documento de empresa (RUC o RUT/ID). */
export function etiquetaTipoDocumentoEmpresa(
  tipo: string | null | undefined,
  documento?: string | null,
): string {
  if (tipo === TIPOS_DOCUMENTO_EMPRESA.RUC) return "RUC";
  const normalizado = normalizarDocumentoEmpresa(documento);
  if (!tipo && /^\d{11}$/.test(normalizado)) return "RUC";
  if (/^\d{8}$/.test(normalizado)) return "DNI";
  return "RUT/ID";
}

/**
 * Nombre del tipo de documento de la empresa tal como se elige en el portal ("RUC" o
 * "No domiciliado"), segun el tipo guardado o, si falta, el numero.
 */
export function nombreTipoDocumentoEmpresa(
  tipo: string | null | undefined,
  documento: string | null | undefined,
): string {
  const resuelto = resolverTipoDocumentoEmpresa(tipo, documento ?? "");
  return resuelto ? TIPOS_DOCUMENTO_EMPRESA_LABELS[resuelto] ?? resuelto : etiquetaTipoDocumentoEmpresa(tipo, documento);
}

/**
 * true cuando el documento es un RUC peruano: 11 digitos con prefijo de contribuyente
 * (RUC_PERUANO_PREFIJOS). No depende del tipo de documento guardado: hay empresas peruanas
 * registradas como no domiciliadas y documentos extranjeros de 11 digitos registrados como RUC.
 */
export function esRucPeruano(documento: string | null | undefined): boolean {
  const ruc = normalizarDocumentoEmpresa(documento);
  return REGEX_RUC.test(ruc) && (RUC_PERUANO_PREFIJOS as readonly string[]).includes(ruc.slice(0, 2));
}

/**
 * Error del registro de empresa (alta, edicion, portal y carga masiva) cuando un RUC peruano
 * se declara RUT/no domiciliado: la empresa quedaria extranjera y se le impondria boleta.
 * Los registros extranjeros de 11 digitos sin prefijo de RUC peruano siguen permitidos.
 */
export function errorRucPeruanoComoRut(tipo: string | null | undefined, documento: string | null | undefined): string | null {
  return tipo === TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO && esRucPeruano(documento)
    ? EMPRESA_DOCUMENTO_MENSAJES.RUC_PERUANO_COMO_RUT
    : null;
}

/**
 * Valida el documento al registrar o editar la ficha de la empresa: formato segun su tipo y,
 * ademas, que un RUC peruano no se registre como RUT. Solo para el registro: la facturacion
 * y el login siguen con `validarDocumentoEmpresa` (formato).
 */
export function validarRegistroDocumentoEmpresa(tipo: TipoDocumentoEmpresa, documento: string): string | null {
  return validarDocumentoEmpresa(tipo, documento) ?? errorRucPeruanoComoRut(tipo, documento);
}

/** Pais que impone el documento: Peru con RUC peruano; null cuando el pais se elige. */
export function paisFijadoPorDocumento(documento: string | null | undefined): string | null {
  return esRucPeruano(documento) ? PAIS_DEFAULT : null;
}

/**
 * Valida el pais de constitucion de la empresa contra su documento.
 * - Con RUC peruano el pais es Peru: no hay error (se fija a Peru al guardar).
 * - Sin RUC peruano es obligatorio y no puede ser Peru.
 * Acepta codigo ISO o nombre del pais.
 */
export function errorPaisEmpresa(documento: string | null | undefined, pais: string | null | undefined): string | null {
  if (esRucPeruano(documento)) return null;
  const iso = paisDeTexto(pais);
  if (!iso) return EMPRESA_PAIS_MENSAJES.OBLIGATORIO;
  if (iso === PAIS_DEFAULT) return EMPRESA_PAIS_MENSAJES.NO_DOMICILIADA_PERU;
  return null;
}
