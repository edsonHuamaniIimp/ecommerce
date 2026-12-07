import {
  DD_FORMULARIO_LECTURA,
  DD_MATRIZ_IMPORTACION,
  DD_MATRIZ_IMPORT_COINCIDENCIAS,
  REGEX_DNI,
} from "@/lib/shared/constants";
import type { DdMatrizImportCandidato } from "@/domain/models/dd-matriz-importacion";
import { esRucPeruano, normalizarDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import { normalizarTexto } from "@/lib/shared/utils/normalizar-texto";

const FORMAS_SOCIETARIAS = Object.entries(DD_FORMULARIO_LECTURA.FORMAS_SOCIETARIAS);

/** Largo del documento extranjero desde el que se prueba con y sin digito verificador. */
const MIN_LARGO_DOCUMENTO_EXTRANJERO = 6;

/** Razon social comparable: sin espacios ni puntuacion y con la forma societaria en sigla. */
export function claveRazonSocial(razonSocial: string): string {
  let texto = ` ${normalizarTexto(razonSocial)} `;
  for (const [completa, sigla] of FORMAS_SOCIETARIAS) texto = texto.replace(` ${completa} `, ` ${sigla} `);
  return texto.replace(/ /g, "");
}

/**
 * Misma razon social salvo formato: "S.A.C." = "SAC" = "SOCIEDAD ANONIMA CERRADA", y la registrada
 * puede traer el nombre comercial ("EMPRESA S.A.C. - MARCA"). Tambien vale si una empieza con la otra.
 */
export function mismaRazonSocial(registrada: string, excel: string): boolean {
  const claveExcel = claveRazonSocial(excel);
  const partes = [registrada, ...registrada.split(DD_FORMULARIO_LECTURA.SEPARADOR_NOMBRE_COMERCIAL)];
  return partes.some((parte) => {
    const clave = claveRazonSocial(parte);
    if (!clave || !claveExcel) return false;
    const [corta, larga] = clave.length <= claveExcel.length ? [clave, claveExcel] : [claveExcel, clave];
    return corta === larga || (corta.length >= DD_FORMULARIO_LECTURA.MIN_LARGO_RAZON_SOCIAL && larga.startsWith(corta));
  });
}

/**
 * true cuando dos identificadores fiscales distintos pueden ser de la misma empresa:
 * DNI y RUC 10 de la misma persona, el mismo documento con o sin ceros a la izquierda, o un
 * identificador extranjero con y sin su digito verificador final (RUT 76999002 / 76999002K).
 */
export function mismoDocumentoEmpresa(registrado: string, excel: string): boolean {
  const a = normalizarDocumentoEmpresa(registrado);
  const b = normalizarDocumentoEmpresa(excel);
  if (!a || !b || a === b) return false;
  if (a.replace(/^0+/, "") === b.replace(/^0+/, "")) return true;
  const dniDe = (documento: string): string | null => {
    if (REGEX_DNI.test(documento)) return documento;
    return /^10\d{9}$/.test(documento) ? documento.slice(2, 10) : null;
  };
  const dniA = dniDe(a);
  if (dniA && dniA === dniDe(b)) return true;
  /* La base del identificador extranjero puede tener 8 digitos (como un DNI); el completo no es DNI ni RUC. */
  if (esRucPeruano(a) || esRucPeruano(b)) return false;
  const [corto, largo] = a.length <= b.length ? [a, b] : [b, a];
  return (
    corto.length >= MIN_LARGO_DOCUMENTO_EXTRANJERO &&
    !REGEX_DNI.test(largo) &&
    largo.length === corto.length + 1 &&
    largo.startsWith(corto)
  );
}

/**
 * Empresas registradas que podrian ser la del Excel cuando su identificador no existe:
 * primero las de un documento equivalente y luego las de la misma razon social.
 */
export function candidatosEmpresa(
  documento: string,
  razonSocial: string,
  registradas: readonly { id: string; ruc: string; razonSocial: string; pais: string }[],
  max: number = DD_MATRIZ_IMPORTACION.MAX_CANDIDATOS,
): DdMatrizImportCandidato[] {
  const porDocumento: DdMatrizImportCandidato[] = [];
  const porNombre: DdMatrizImportCandidato[] = [];
  for (const empresa of registradas) {
    const base = { id: empresa.id, documento: empresa.ruc, razonSocial: empresa.razonSocial, pais: empresa.pais };
    if (mismoDocumentoEmpresa(empresa.ruc, documento)) {
      porDocumento.push({ ...base, coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO });
    } else if (razonSocial && mismaRazonSocial(empresa.razonSocial, razonSocial)) {
      porNombre.push({ ...base, coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.RAZON_SOCIAL });
    }
  }
  return [...porDocumento, ...porNombre].slice(0, max);
}
