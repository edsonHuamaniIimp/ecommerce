import {
  DD_FORMULARIO,
  DD_FORMULARIO_LECTURA,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_TIPOS_VINCULO_PERSONA,
  REGEX_DNI,
  REGEX_RUC,
} from "@/lib/shared/constants";
import type { DdMatrizImportBeneficiario } from "@/domain/models/dd-matriz-importacion";
import { tipoDocumentoEmpresaVinculada } from "@/lib/shared/utils/debida-diligencia-v2";
import { normalizarTexto } from "@/lib/shared/utils/normalizar-texto";
import { paisDeTexto } from "@/lib/shared/utils/pais";

/**
 * Lectura del texto libre del formulario de debida diligencia (Google Forms): documentos
 * de identidad y la lista de beneficiarios con 10% o mas. Solo se toma lo que se entiende
 * sin adivinar; el resto se devuelve para cargarlo a mano.
 */

/** Clave de una palabra: normalizada y sin espacios ("D.N.I." -> "DNI"). */
const clavePalabra = (palabra: string): string => normalizarTexto(palabra).replace(/ /g, "");

const ETIQUETAS = new Set<string>(DD_FORMULARIO_LECTURA.ETIQUETAS);
const CONECTORES_FINALES = new Set<string>(DD_FORMULARIO_LECTURA.CONECTORES_FINALES);
const PREFIJO_DOCUMENTO = new RegExp(`^(?:${DD_FORMULARIO_LECTURA.PREFIJOS_DOCUMENTO.join("|")})[.:\\-]?(?=\\d)`, "i");
const VALORES_VACIOS = new Set<string>(DD_FORMULARIO.VALORES_VACIOS);

/** Texto que significa "no hay" ("No aplica", "-", "Ninguno", "1"...). */
export function esValorVacio(texto: string | null | undefined): boolean {
  const normalizado = normalizarTexto(texto);
  return !normalizado || VALORES_VACIOS.has(normalizado);
}

interface Coincidencia {
  inicio: number;
  fin: number;
}

interface DocumentoEncontrado extends Coincidencia {
  documento: string;
}

/**
 * Numeros de documento del texto: letras, digitos, puntos y guiones con suficientes digitos.
 * Los ceros a la izquierda no cuentan, asi un relleno como "00000000001" no pasa por documento.
 */
function buscarDocumentos(texto: string): DocumentoEncontrado[] {
  const encontrados: DocumentoEncontrado[] = [];
  for (const coincidencia of texto.matchAll(/[A-Za-z0-9][A-Za-z0-9.\-]*/g)) {
    const crudo = coincidencia[0].replace(/[.\-]+$/, "");
    if (crudo.replace(/\D/g, "").replace(/^0+/, "").length < DD_FORMULARIO.MIN_DIGITOS_DOCUMENTO) continue;
    const inicio = coincidencia.index ?? 0;
    encontrados.push({ documento: crudo.replace(PREFIJO_DOCUMENTO, ""), inicio, fin: inicio + coincidencia[0].length });
  }
  return encontrados;
}

/** Tipo de documento de una persona o empresa vinculada segun la forma del numero. */
export function tipoDocumentoVinculo(documento: string, esEmpresa: boolean, nacionalidad: string | null): string | null {
  if (esEmpresa) return tipoDocumentoEmpresaVinculada(nacionalidad);
  const limpio = documento.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (REGEX_DNI.test(limpio)) return DD_TIPOS_DOCUMENTO_VINCULO.DNI;
  if (REGEX_RUC.test(limpio)) return DD_TIPOS_DOCUMENTO_VINCULO.RUC;
  /* El carnet de extranjeria peruano tiene 9 digitos y empieza con 0. */
  if (/^0\d{8}$/.test(limpio)) return DD_TIPOS_DOCUMENTO_VINCULO.CARNE_EXTRANJERIA;
  if (/[A-Z]/.test(limpio)) return DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE;
  return null;
}

/** Documento de una persona escrito en una celda: solo si hay exactamente uno. */
export function leerDocumentoPersona(texto: string | null | undefined): { documento: string | null; claro: boolean } {
  const limpio = texto?.trim() ?? "";
  if (!limpio) return { documento: null, claro: true };
  const documentos = buscarDocumentos(limpio);
  return documentos.length === 1 ? { documento: documentos[0]?.documento ?? null, claro: true } : { documento: null, claro: false };
}

/** El nombre corresponde a una persona juridica (S.A.C., LIMITED, HOLDINGS...) o el documento es RUC de empresa. */
export function esPersonaJuridica(nombre: string, documento: string | null): boolean {
  const palabras = ` ${normalizarTexto(nombre)} `;
  if (DD_FORMULARIO_LECTURA.MARCAS_EMPRESA.some((marca) => palabras.includes(` ${marca} `))) return true;
  const limpio = documento?.replace(/\D/g, "") ?? "";
  return REGEX_RUC.test(limpio) && limpio.startsWith(DD_FORMULARIO_LECTURA.PREFIJO_RUC_EMPRESA);
}

/**
 * Quita las etiquetas ("DNI:", "con", "nacionalidad"...) de los bordes de un fragmento. Al inicio
 * tambien quita un conector seguido de etiqueta ("de participacion"), sin tocar apellidos ("De la Cruz").
 */
function quitarEtiquetas(fragmento: string): string {
  const palabras = fragmento.split(/\s+/).filter((palabra) => clavePalabra(palabra) !== "");
  const esEtiqueta = (indice: number) => ETIQUETAS.has(clavePalabra(palabras[indice] ?? ""));
  while (palabras.length > 0) {
    if (esEtiqueta(0)) palabras.shift();
    else if (CONECTORES_FINALES.has(clavePalabra(palabras[0] ?? "")) && esEtiqueta(1)) palabras.splice(0, 2);
    else break;
  }
  while (palabras.length > 0) {
    const ultima = clavePalabra(palabras[palabras.length - 1] ?? "");
    if (!ETIQUETAS.has(ultima) && !CONECTORES_FINALES.has(ultima)) break;
    palabras.pop();
  }
  return palabras.join(" ").replace(/^[\s:.,\-]+|[\s:,\-]+$/g, "");
}

type Pieza =
  | { tipo: "nombre"; valor: string; inicio: number }
  | { tipo: "documento"; valor: string; inicio: number }
  | { tipo: "porcentaje"; valor: number | null; inicio: number }
  | { tipo: "nacionalidad"; valor: string; inicio: number };

const conEspacios = (texto: string, { inicio, fin }: Coincidencia): string =>
  texto.slice(0, inicio) + " ".repeat(fin - inicio) + texto.slice(fin);

/** Piezas de un fragmento, en el orden en que aparecen: nombre, documento, nacionalidad y %. */
function piezasDeFragmento(fragmento: string): Pieza[] {
  let texto = fragmento
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    /* "14,999,999 acciones" o "1 accion" no son documentos. */
    .replace(/\d[\d.]*\s*acci[oó]n(?:es)?/gi, (coincidencia) => " ".repeat(coincidencia.length));
  const piezas: Pieza[] = [];

  if (/^\s*\d{1,3}(?:\.\d+)?\s*$/.test(texto)) {
    const valor = Number.parseFloat(texto);
    return [{ tipo: "porcentaje", valor: valor <= 100 ? valor : null, inicio: 0 }];
  }

  for (const coincidencia of [...texto.matchAll(/(\d{1,5}(?:\.\d+)?)\s*%/g)]) {
    const inicio = coincidencia.index ?? 0;
    const valor = Number.parseFloat(coincidencia[1] ?? "");
    piezas.push({ tipo: "porcentaje", valor: valor <= 100 ? valor : null, inicio });
    texto = conEspacios(texto, { inicio, fin: inicio + coincidencia[0].length });
  }
  for (const documento of buscarDocumentos(texto)) {
    piezas.push({ tipo: "documento", valor: documento.documento, inicio: documento.inicio });
    texto = conEspacios(texto, documento);
  }

  /* Lo que queda entre datos es nombre o nacionalidad. */
  for (const coincidencia of texto.matchAll(/[^\s](?:.*?[^\s])?(?=\s{2,}|$)/g)) {
    const limpio = quitarEtiquetas(coincidencia[0]);
    if (!/[A-Za-zÁÉÍÓÚÑÜáéíóúñü]{2,}/.test(limpio)) continue;
    const inicio = coincidencia.index ?? 0;
    const palabras = limpio.split(/\s+/).length;
    if (palabras <= 3 && paisDeTexto(limpio)) piezas.push({ tipo: "nacionalidad", valor: limpio.replace(/\.+$/, ""), inicio });
    else if (/[A-Za-zÁÉÍÓÚÑÜáéíóúñü]{3,}/.test(limpio)) piezas.push({ tipo: "nombre", valor: limpio, inicio });
  }
  return piezas.sort((a, b) => a.inicio - b.inicio);
}

/** Linea de presentacion ("Los accionistas con 10% o mas son:"); una etiqueta suelta ("DNI:") no lo es. */
function esLineaDeEncabezado(linea: string): boolean {
  const recortada = linea.trim();
  if (!recortada.endsWith(":")) return false;
  const ultima = recortada.slice(0, -1).trim().split(/\s+/).pop() ?? "";
  return !ETIQUETAS.has(clavePalabra(ultima));
}

/** Fragmentos del texto: lineas, items numerados y separadores "/", ",", ";", "|" y " - ". */
function fragmentos(texto: string): string[] {
  return texto
    /* Coma decimal: "76,95%" -> "76.95%". */
    .replace(/(\d),(\d)/g, "$1.$2")
    .split(/\r?\n/)
    .filter((linea) => !esLineaDeEncabezado(linea))
    .map((linea) => linea.replace(/^\s*(?:\d{1,2}\s*[.)]+\s*-?(?=\s*[A-Za-zÁÉÍÓÚÑáéíóúñ])|[-•*·]+)\s*/, ""))
    .flatMap((linea) => linea.split(/\s*[/|;,]\s*|\s+[-–—]+\s+/))
    .map((parte) => parte.replace(/^[\s\-–—]+/, "").trim())
    .filter(Boolean);
}

interface Entrada {
  nombre: string | null;
  documento: string | null;
  nacionalidad: string | null;
  porcentaje: number | null;
  tienePorcentaje: boolean;
  partes: string[];
}

const nuevaEntrada = (): Entrada => ({
  nombre: null,
  documento: null,
  nacionalidad: null,
  porcentaje: null,
  tienePorcentaje: false,
  partes: [],
});

const tieneDatos = (entrada: Entrada): boolean =>
  entrada.documento !== null || entrada.nacionalidad !== null || entrada.tienePorcentaje;

export interface DdBeneficiariosLeidos {
  beneficiarios: DdMatrizImportBeneficiario[];
  /** Partes que no tienen nombre y documento claros. */
  noLeidos: string[];
}

/**
 * Lee la respuesta de beneficiarios (10% o mas). Cada persona necesita nombre y documento;
 * nacionalidad y porcentaje se toman si vienen. Repetidos (mismo documento) se cuentan una vez.
 */
export function leerBeneficiarios(texto: string | null | undefined): DdBeneficiariosLeidos {
  const original = texto?.trim() ?? "";
  if (esValorVacio(original)) return { beneficiarios: [], noLeidos: [] };

  const entradas: Entrada[] = [];
  let actual = nuevaEntrada();
  const cerrar = () => {
    if (actual.partes.length > 0) entradas.push(actual);
    actual = nuevaEntrada();
  };

  for (const fragmento of fragmentos(original)) {
    const piezas = piezasDeFragmento(fragmento);
    let fragmentoAnotado = false;
    for (const pieza of piezas) {
      switch (pieza.tipo) {
        case "nombre":
          if (actual.nombre && tieneDatos(actual)) cerrar();
          actual.nombre = actual.nombre ? `${actual.nombre}, ${pieza.valor}` : pieza.valor;
          break;
        case "documento":
          if (actual.documento) cerrar();
          actual.documento = pieza.valor;
          break;
        case "porcentaje":
          if (actual.tienePorcentaje) cerrar();
          actual.tienePorcentaje = true;
          actual.porcentaje = pieza.valor;
          break;
        case "nacionalidad":
          actual.nacionalidad ??= pieza.valor;
          break;
      }
      if (!fragmentoAnotado || actual.partes.length === 0) {
        actual.partes.push(fragmento);
        fragmentoAnotado = true;
      }
    }
  }
  cerrar();

  const beneficiarios: DdMatrizImportBeneficiario[] = [];
  const noLeidos: string[] = [];
  const vistos = new Set<string>();
  for (const entrada of entradas) {
    if (!entrada.nombre || !entrada.documento) {
      const parte = entrada.partes.join(" / ");
      if (!noLeidos.includes(parte)) noLeidos.push(parte);
      continue;
    }
    const clave = entrada.documento.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const esEmpresa = esPersonaJuridica(entrada.nombre, entrada.documento);
    beneficiarios.push({
      nombre: entrada.nombre,
      documento: entrada.documento,
      tipoDocumento: tipoDocumentoVinculo(entrada.documento, esEmpresa, entrada.nacionalidad),
      nacionalidad: entrada.nacionalidad,
      porcentaje: entrada.porcentaje,
      rol: esEmpresa ? DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA : DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
    });
  }
  if (beneficiarios.length === 0 && noLeidos.length === 0) noLeidos.push(original);
  return { beneficiarios, noLeidos };
}
