import {
  DD_ACTIVIDADES_ECONOMICAS,
  DD_ACTIVIDAD_OTRO,
  DD_FORMULARIO,
  DD_FORMULARIO_COLUMNAS,
  DD_FORMULARIO_COLUMNAS_DEF,
  DD_MATRIZ_IMPORTACION,
  DD_MATRIZ_IMPORT_LARGOS,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_VINCULOS,
  DD_VINCULO_LABELS,
  REGEX_DNI,
  REGEX_EMAIL,
  REGEX_RUC,
  type DdFormularioColumna,
} from "@/lib/shared/constants";
import type {
  DdMatrizImportBeneficiario,
  DdMatrizImportDocumentoLink,
  DdMatrizImportErrorFila,
  DdMatrizImportLectura,
  DdMatrizImportPersona,
  DdMatrizImportRespuesta,
} from "@/domain/models/dd-matriz-importacion";
import {
  esValorVacio,
  leerBeneficiarios,
  leerDocumentoPersona,
  tipoDocumentoVinculo,
} from "@/lib/shared/utils/dd-formulario-texto";
import {
  normalizarDocumentoEmpresa,
  resolverTipoDocumentoEmpresa,
  validarDocumentoEmpresa,
} from "@/lib/shared/utils/documento-empresa";
import { isValidHttpUrl } from "@/lib/shared/utils/form-validator";
import { normalizarTexto } from "@/lib/shared/utils/normalizar-texto";
import { esPaisPeru, paisDeTexto } from "@/lib/shared/utils/pais";

/** Una fila de la hoja: su numero en Excel (base 1) y sus celdas desde la columna A. */
export interface DdMatrizFilaHoja {
  numero: number;
  celdas: unknown[];
}

export type DdMatrizLecturaResultado =
  | { ok: true; lectura: DdMatrizImportLectura }
  | { ok: false; mensaje: string };

const MS_POR_DIA = 86_400_000;
const MS_POR_HORA = 3_600_000;
/** Dia 0 de las fechas seriales de Excel (sistema 1900). */
const EPOCA_EXCEL = Date.UTC(1899, 11, 30);

/** Texto plano de una celda de ExcelJS (texto, numero, fecha, formula, hipervinculo o texto enriquecido). */
export function textoCelda(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? "" : valor.toISOString().slice(0, 10);
  if (typeof valor === "object") {
    const celda = valor as { text?: unknown; result?: unknown; richText?: { text: string }[] };
    if (Array.isArray(celda.richText)) return celda.richText.map((parte) => parte.text).join("").trim();
    if (typeof celda.text === "string") return celda.text.trim();
    if (celda.result !== undefined) return textoCelda(celda.result);
    return "";
  }
  return String(valor).trim();
}

/** Fecha de una celda: fecha de Excel, serial, DD/MM/AAAA o AAAA-MM-DD (siempre a medianoche UTC). */
export function fechaCelda(valor: unknown): Date | null {
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) return null;
    return new Date(Date.UTC(valor.getUTCFullYear(), valor.getUTCMonth(), valor.getUTCDate()));
  }
  if (typeof valor === "number" && Number.isFinite(valor) && valor > 0) {
    return new Date(EPOCA_EXCEL + Math.floor(valor) * MS_POR_DIA);
  }
  if (valor && typeof valor === "object" && "result" in valor) {
    return fechaCelda((valor as { result: unknown }).result);
  }
  const texto = textoCelda(valor);
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto);
  if (dmy) return fechaValida(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) return fechaValida(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  return null;
}

function fechaValida(anio: number, mes: number, dia: number): Date | null {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia
    ? fecha
    : null;
}

/**
 * Marca temporal del formulario. Google Sheets la guarda en hora de Lima sin zona: ExcelJS la
 * entrega como si fuera UTC, asi que se corre al instante real.
 */
export function fechaHoraFormulario(valor: unknown): Date | null {
  const desfase = -DD_FORMULARIO.UTC_OFFSET_HORAS * MS_POR_HORA;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : new Date(valor.getTime() + desfase);
  if (typeof valor === "number" && Number.isFinite(valor) && valor > 0) {
    return new Date(EPOCA_EXCEL + Math.round(valor * MS_POR_DIA) + desfase);
  }
  if (valor && typeof valor === "object" && "result" in valor) {
    return fechaHoraFormulario((valor as { result: unknown }).result);
  }
  /* Escrita como texto en la plantilla: "01/10/2026 17:02:51" (hora de Lima). */
  const conHora = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(textoCelda(valor));
  if (conHora) {
    const [, dia = "", mes = "", anio = "", hora = "", minuto = "", segundo = "0"] = conHora;
    const base = fechaValida(Number(anio), Number(mes), Number(dia));
    const [h, m, s] = [Number(hora), Number(minuto), Number(segundo)];
    if (!base || h > 23 || m > 59 || s > 59) return null;
    return new Date(base.getTime() + ((h * 60 + m) * 60 + s) * 1000 + desfase);
  }
  const fecha = fechaCelda(valor);
  return fecha ? new Date(fecha.getTime() + desfase) : null;
}

/**
 * Clave para comparar documentos de personas: solo letras y numeros, en mayusculas y sin
 * ceros a la izquierda (Excel suele quitarlos: 045982810 y 45982810 son el mismo documento).
 */
export function claveDocumentoPersona(documento: string | null | undefined): string {
  return String(documento ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^0+/, "");
}

const textoONull = (valor: unknown): string | null => textoCelda(valor) || null;

/** Link de una celda: el hipervinculo o la primera URL del texto. */
export function urlCelda(valor: unknown): string | null {
  if (valor && typeof valor === "object" && typeof (valor as { hyperlink?: unknown }).hyperlink === "string") {
    return ((valor as { hyperlink: string }).hyperlink).trim() || null;
  }
  return /https?:\/\/[^\s,;]+/i.exec(textoCelda(valor))?.[0] ?? null;
}

type IndicesColumnas = Partial<Record<DdFormularioColumna, number>>;

/**
 * Ubica las columnas del formulario por el texto de la pregunta (sin su numero). Manda la
 * columna que empieza con la frase clave; si ninguna, la primera que la contiene. Un texto
 * repetido en la fila (celdas combinadas, como una nota de instrucciones) cuenta una sola vez.
 */
function indicesColumnas(celdas: unknown[]): IndicesColumnas {
  const textos = celdas
    .map((celda) => normalizarTexto(textoCelda(celda)).replace(/^\d+\s+/, ""))
    .map((texto, indice, todos) => (todos.indexOf(texto) === indice ? texto : ""));
  const usados = new Set<number>();
  const indices: IndicesColumnas = {};
  for (const definicion of DD_FORMULARIO_COLUMNAS_DEF) {
    let mejor = -1;
    let puntaje = 0;
    textos.forEach((texto, indice) => {
      if (!texto || usados.has(indice)) return;
      const valor = texto.startsWith(definicion.clave) ? 2 : texto.includes(definicion.clave) ? 1 : 0;
      if (valor > puntaje) {
        puntaje = valor;
        mejor = indice;
      }
    });
    if (mejor >= 0) {
      indices[definicion.columna] = mejor;
      usados.add(mejor);
    }
  }
  return indices;
}

const OBLIGATORIAS = DD_FORMULARIO_COLUMNAS_DEF.filter((definicion) => definicion.obligatoria);

/** Fila de encabezados: la primera que trae las columnas obligatorias (Google Sheets la deja en la 1). */
function filaEncabezados(filas: DdMatrizFilaHoja[]): { indice: number; columnas: IndicesColumnas } | null {
  const candidatas = filas.slice(0, DD_MATRIZ_IMPORTACION.FILAS_BUSQUEDA_ENCABEZADO);
  for (const [indice, fila] of candidatas.entries()) {
    const columnas = indicesColumnas(fila.celdas);
    if (OBLIGATORIAS.every((definicion) => columnas[definicion.columna] !== undefined)) return { indice, columnas };
  }
  return null;
}

/** Identificador fiscal de la celda; si viene dentro de una frase ("Número de RUC: 2050..."), el unico numero que trae. */
function documentoEmpresaDeTexto(texto: string): string {
  if (/\s/.test(texto.trim())) {
    const { documento } = leerDocumentoPersona(texto);
    if (documento) return normalizarDocumentoEmpresa(documento);
  }
  return normalizarDocumentoEmpresa(texto);
}

/** Un identificador fiscal peruano es RUC (o DNI si es persona natural); uno sin numeros no se importa. */
function errorDocumentoEmpresa(documento: string, pais: string | null): string | null {
  if (!/\d/.test(documento)) return DD_MATRIZ_IMPORT_MENSAJES.DOCUMENTO_SIN_NUMEROS;
  if (esPaisPeru(pais) && /^\d+$/.test(documento) && !REGEX_RUC.test(documento) && !REGEX_DNI.test(documento)) {
    return DD_MATRIZ_IMPORT_MENSAJES.RUC_PERUANO_INVALIDO;
  }
  const tipo = resolverTipoDocumentoEmpresa(null, documento);
  return tipo ? validarDocumentoEmpresa(tipo, documento) : DD_MATRIZ_IMPORT_MENSAJES.FILA_DOCUMENTO_INVALIDO;
}

const VINCULO_POR_TEXTO = new Map(
  Object.entries(DD_VINCULO_LABELS).map(([codigo, etiqueta]) => [normalizarTexto(etiqueta), codigo]),
);

/** Tipos de relacion comercial ("Auspiciador, Exhibidor"); lo que no esta en el catalogo va como "Otro". */
export function leerRelacion(texto: string | null): { tipos: string[]; otro: string | null; desconocidos: string[] } {
  const tipos = new Set<string>();
  const desconocidos: string[] = [];
  for (const parte of (texto ?? "").split(",").map((valor) => valor.trim())) {
    if (esValorVacio(parte)) continue;
    const codigo = VINCULO_POR_TEXTO.get(normalizarTexto(parte));
    if (codigo) tipos.add(codigo);
    else desconocidos.push(parte);
  }
  if (desconocidos.length > 0) tipos.add(DD_VINCULOS.OTRO);
  return { tipos: [...tipos], otro: desconocidos.length > 0 ? desconocidos.join(", ") : null, desconocidos };
}

const ACTIVIDAD_POR_TEXTO = new Map<string, string>([
  ...DD_ACTIVIDADES_ECONOMICAS.map((actividad): [string, string] => [normalizarTexto(actividad), actividad]),
  ...Object.entries(DD_FORMULARIO.ACTIVIDAD_ALIAS),
]);

/** Actividad del catalogo del formulario; fuera del catalogo va como "Otro" con su texto. */
export function leerActividad(
  texto: string | null,
  otro: string | null,
): { actividad: string | null; otro: string | null; fueraDeCatalogo: boolean } {
  if (!texto) return { actividad: null, otro: null, fueraDeCatalogo: false };
  const actividad = ACTIVIDAD_POR_TEXTO.get(normalizarTexto(texto));
  if (actividad === DD_ACTIVIDAD_OTRO) return { actividad, otro, fueraDeCatalogo: false };
  if (actividad) return { actividad, otro: null, fueraDeCatalogo: false };
  return { actividad: DD_ACTIVIDAD_OTRO, otro: [texto, otro].filter(Boolean).join(" - "), fueraDeCatalogo: true };
}

const acepta = (valor: unknown): boolean => normalizarTexto(textoCelda(valor)).startsWith(DD_FORMULARIO.ACEPTA);

const LARGOS = DD_MATRIZ_IMPORT_LARGOS;
const ETIQUETA_COLUMNA = new Map<DdFormularioColumna, string>(
  DD_FORMULARIO_COLUMNAS_DEF.map((definicion) => [definicion.columna, definicion.etiqueta]),
);

/**
 * El valor si cabe en su columna de la BD; si no, null y un aviso. No se recorta: un documento,
 * nombre o detalle recortado seria otro dato.
 */
function siCabe(valor: string | null, maximo: number, columna: DdFormularioColumna, avisos: string[]): string | null {
  if (!valor || valor.length <= maximo) return valor;
  avisos.push(`${DD_MATRIZ_IMPORT_MENSAJES.NO_CABE} (${ETIQUETA_COLUMNA.get(columna) ?? columna}: ${valor.length} de ${maximo} caracteres)`);
  return null;
}

/** Beneficiarios que caben en sus columnas; el que no, queda fuera con su aviso (se carga a mano). */
function beneficiariosQueCaben(beneficiarios: DdMatrizImportBeneficiario[], avisos: string[]): DdMatrizImportBeneficiario[] {
  const columna = DD_FORMULARIO_COLUMNAS.BENEFICIARIOS;
  return beneficiarios.flatMap((beneficiario) => {
    const nombre = siCabe(beneficiario.nombre, LARGOS.NOMBRE, columna, avisos);
    const documento = siCabe(beneficiario.documento, LARGOS.DOCUMENTO_BENEFICIARIO, columna, avisos);
    if (!nombre || !documento) return [];
    return [{ ...beneficiario, nacionalidad: siCabe(beneficiario.nacionalidad, LARGOS.NACIONALIDAD, columna, avisos) }];
  });
}

/** Correo del formulario: solo si tiene formato de correo y cabe en su columna. */
function emailValido(email: string | null, avisos: string[]): string | null {
  /* Sin arroba no es un correo ("sin correo", "-"): no hay dato, no hace falta avisar. */
  if (!email?.includes("@")) return null;
  if (!REGEX_EMAIL.test(email)) {
    avisos.push(DD_MATRIZ_IMPORT_MENSAJES.EMAIL_INVALIDO);
    return null;
  }
  return siCabe(email, LARGOS.EMAIL, DD_FORMULARIO_COLUMNAS.EMAIL, avisos);
}

/**
 * Lee el Excel de respuestas del formulario de debida diligencia (Google Forms): una
 * respuesta por fila. No toca la base de datos.
 */
export function leerRespuestasFormulario(filas: DdMatrizFilaHoja[]): DdMatrizLecturaResultado {
  const encabezado = filaEncabezados(filas);
  if (!encabezado) return { ok: false, mensaje: DD_MATRIZ_IMPORT_MENSAJES.SIN_ENCABEZADOS };
  const { columnas } = encabezado;
  const celda = (fila: DdMatrizFilaHoja, columna: DdFormularioColumna): unknown => {
    const indice = columnas[columna];
    return indice === undefined ? undefined : fila.celdas[indice];
  };

  const datos = filas
    .slice(encabezado.indice + 1)
    .filter((fila) => fila.celdas.some((valor) => textoCelda(valor) !== ""));
  if (datos.length === 0) return { ok: false, mensaje: DD_MATRIZ_IMPORT_MENSAJES.SIN_FILAS };
  if (datos.length > DD_MATRIZ_IMPORTACION.MAX_FILAS) {
    return { ok: false, mensaje: DD_MATRIZ_IMPORT_MENSAJES.DEMASIADAS_FILAS };
  }

  /* Cada valor que se importa respeta el tipo y el largo de su columna en la BD (DD_MATRIZ_IMPORT_LARGOS). */
  const respuestas: DdMatrizImportRespuesta[] = [];
  const errores: DdMatrizImportErrorFila[] = [];
  const documentosDef = DD_FORMULARIO_COLUMNAS_DEF.filter((definicion) => definicion.documento);

  for (const fila of datos) {
    const documento = documentoEmpresaDeTexto(textoCelda(celda(fila, DD_FORMULARIO_COLUMNAS.DOCUMENTO)));
    const razonSocial = textoCelda(celda(fila, DD_FORMULARIO_COLUMNAS.RAZON_SOCIAL));
    if (!documento) {
      errores.push({ fila: fila.numero, documento: "", mensaje: DD_MATRIZ_IMPORT_MENSAJES.FILA_SIN_DOCUMENTO });
      continue;
    }
    if (!razonSocial) {
      errores.push({ fila: fila.numero, documento, mensaje: DD_MATRIZ_IMPORT_MENSAJES.FILA_SIN_RAZON_SOCIAL });
      continue;
    }
    const textoPais = textoONull(celda(fila, DD_FORMULARIO_COLUMNAS.PAIS));
    const pais = paisDeTexto(textoPais);
    const errorDocumento = errorDocumentoEmpresa(documento, pais);
    if (errorDocumento) {
      errores.push({
        fila: fila.numero,
        documento: textoCelda(celda(fila, DD_FORMULARIO_COLUMNAS.DOCUMENTO)),
        mensaje: `${DD_MATRIZ_IMPORT_MENSAJES.FILA_DOCUMENTO_INVALIDO}: ${errorDocumento}`,
      });
      continue;
    }
    /* La empresa nueva se crea con esta razon social: si no cabe, la fila no se importa. */
    if (razonSocial.length > LARGOS.RAZON_SOCIAL) {
      errores.push({ fila: fila.numero, documento, mensaje: DD_MATRIZ_IMPORT_MENSAJES.RAZON_SOCIAL_LARGA });
      continue;
    }

    const avisos: string[] = [];
    /* Un pais no reconocido se guarda con su texto: solo si cabe. */
    const paisTexto = pais ? textoPais : siCabe(textoPais, LARGOS.PAIS, DD_FORMULARIO_COLUMNAS.PAIS, avisos);
    const relacion = leerRelacion(textoONull(celda(fila, DD_FORMULARIO_COLUMNAS.RELACION)));
    if (relacion.desconocidos.length > 0) {
      avisos.push(`${DD_MATRIZ_IMPORT_MENSAJES.RELACION_NO_RECONOCIDA}: ${relacion.desconocidos.join(", ")}`);
    }
    /* «Otro» sin su detalle no se importa: quedan solo los tipos del catalogo. */
    const relacionOtro = siCabe(relacion.otro, LARGOS.OTRO, DD_FORMULARIO_COLUMNAS.RELACION, avisos);
    const tiposRelacion =
      relacion.otro && !relacionOtro ? relacion.tipos.filter((tipo) => tipo !== DD_VINCULOS.OTRO) : relacion.tipos;
    const leida = leerActividad(
      textoONull(celda(fila, DD_FORMULARIO_COLUMNAS.ACTIVIDAD)),
      textoONull(celda(fila, DD_FORMULARIO_COLUMNAS.ACTIVIDAD_OTRO)),
    );
    if (leida.fueraDeCatalogo) avisos.push(`${DD_MATRIZ_IMPORT_MENSAJES.ACTIVIDAD_NO_RECONOCIDA}: ${leida.otro}`);
    /* La actividad «Otro» va con su detalle: si el detalle no cabe, la actividad no se importa. */
    const actividadOtro = siCabe(leida.otro, LARGOS.OTRO, DD_FORMULARIO_COLUMNAS.ACTIVIDAD_OTRO, avisos);
    const actividad =
      leida.otro && !actividadOtro ? { actividad: null, otro: null } : { actividad: leida.actividad, otro: actividadOtro };

    let representante: DdMatrizImportPersona | null = null;
    const textoNombre = textoCelda(celda(fila, DD_FORMULARIO_COLUMNAS.REPRESENTANTE_NOMBRE));
    const nombreRepresentante = esValorVacio(textoNombre)
      ? null
      : siCabe(textoNombre, LARGOS.NOMBRE, DD_FORMULARIO_COLUMNAS.REPRESENTANTE_NOMBRE, avisos);
    if (nombreRepresentante) {
      const textoDocumento = textoCelda(celda(fila, DD_FORMULARIO_COLUMNAS.REPRESENTANTE_DOCUMENTO));
      const leido = leerDocumentoPersona(textoDocumento);
      if (!leido.claro) avisos.push(`${DD_MATRIZ_IMPORT_MENSAJES.REPRESENTANTE_DOCUMENTO_NO_LEIDO}: ${textoDocumento}`);
      const documentoRepresentante = siCabe(
        leido.documento,
        LARGOS.DOCUMENTO_REPRESENTANTE,
        DD_FORMULARIO_COLUMNAS.REPRESENTANTE_DOCUMENTO,
        avisos,
      );
      const nacionalidad = siCabe(
        textoONull(celda(fila, DD_FORMULARIO_COLUMNAS.REPRESENTANTE_NACIONALIDAD)),
        LARGOS.NACIONALIDAD,
        DD_FORMULARIO_COLUMNAS.REPRESENTANTE_NACIONALIDAD,
        avisos,
      );
      representante = {
        nombre: nombreRepresentante,
        documento: documentoRepresentante,
        tipoDocumento: documentoRepresentante ? tipoDocumentoVinculo(documentoRepresentante, false, nacionalidad) : null,
        nacionalidad,
      };
    }

    const beneficiarios = leerBeneficiarios(textoCelda(celda(fila, DD_FORMULARIO_COLUMNAS.BENEFICIARIOS)));

    const documentos: DdMatrizImportDocumentoLink[] = [];
    for (const definicion of documentosDef) {
      const valor = celda(fila, definicion.columna);
      const url = siCabe(urlCelda(valor), LARGOS.URL, definicion.columna, avisos);
      if (!url) {
        if (textoCelda(valor)) avisos.push(`${DD_MATRIZ_IMPORT_MENSAJES.LINK_INVALIDO} (${definicion.etiqueta})`);
        continue;
      }
      if (!isValidHttpUrl(url) || !definicion.documento) {
        avisos.push(`${DD_MATRIZ_IMPORT_MENSAJES.LINK_INVALIDO} (${definicion.etiqueta})`);
        continue;
      }
      documentos.push({ tipo: definicion.documento, url });
    }

    respuestas.push({
      fila: fila.numero,
      fecha: fechaHoraFormulario(celda(fila, DD_FORMULARIO_COLUMNAS.FECHA)),
      documentoEmpresa: documento,
      razonSocial,
      aceptaDatos: acepta(celda(fila, DD_FORMULARIO_COLUMNAS.ACEPTA_DATOS)),
      aceptaVerificacion: acepta(celda(fila, DD_FORMULARIO_COLUMNAS.ACEPTA_VERIFICACION)),
      tiposRelacion,
      tipoRelacionOtro: relacionOtro,
      pais,
      paisTexto,
      actividadEconomica: actividad.actividad,
      actividadEconomicaOtro: actividad.otro,
      representante,
      beneficiarios: beneficiariosQueCaben(beneficiarios.beneficiarios, avisos),
      beneficiariosNoLeidos: beneficiarios.noLeidos,
      documentos,
      email: emailValido(textoONull(celda(fila, DD_FORMULARIO_COLUMNAS.EMAIL)), avisos),
      avisos,
    });
  }

  const columnasFaltantes = DD_FORMULARIO_COLUMNAS_DEF.filter(
    (definicion) => !definicion.obligatoria && columnas[definicion.columna] === undefined,
  ).map((definicion) => definicion.etiqueta);

  return { ok: true, lectura: { filas: respuestas, errores, columnasFaltantes } };
}
