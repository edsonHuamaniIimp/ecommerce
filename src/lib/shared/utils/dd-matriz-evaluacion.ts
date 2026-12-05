import {
  DD_MATRIZ_CRITERIOS_OBSERVACION_EXTENDIDA,
  DD_MATRIZ_LISTA_OBSERVACION_EXTENDIDA_MAX,
  DD_MATRIZ_LISTA_OBSERVACION_MAX,
  DD_ESTADOS,
  DD_MATRIZ_AMBITOS,
  DD_MATRIZ_AREAS,
  DD_MATRIZ_CONCLUSION_ALIAS,
  DD_MATRIZ_CONCLUSION_COMPLIANCE_ALIAS,
  DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS,
  DD_MATRIZ_CONCLUSION_LABELS,
  DD_MATRIZ_CONCLUSIONES,
  DD_MATRIZ_CONCLUSIONES_COMPLIANCE,
  DD_MATRIZ_GRUPOS_LISTA,
  DD_MATRIZ_LISTA_URLS,
  DD_MATRIZ_LISTAS,
  DD_MATRIZ_RESULTADO_ALIAS,
  DD_MATRIZ_RESULTADO_FINAL_ALIAS,
  DD_MATRIZ_RESULTADO_FINAL_LABELS,
  DD_MATRIZ_RESULTADO_LABELS,
  DD_MATRIZ_RESULTADOS,
  DD_MATRIZ_RESULTADOS_FINALES,
  DD_MATRIZ_RESULTADOS_FINALES_SIN_COMENTARIO_INTERNO,
  DD_MATRIZ_RESULTADOS_FINALES_SIN_REVISION,
  DD_MATRIZ_EXCEL_CELDA_MAX,
  DD_MATRIZ_SI_NO_NA,
  DD_MATRIZ_SI_NO_NA_ALIAS,
  DD_MATRIZ_SI_NO_NA_LABELS,
  DD_MATRIZ_TIPOS_VINCULO,
  DD_MENSAJES,
  DD_REPUTACION_RESULTADO_LABELS,
  DD_REPUTACION_RESULTADOS,
  type DdMatrizAmbito,
  type DdMatrizArea,
  type DdMatrizConclusion,
  type DdMatrizConclusionCompliance,
  type DdMatrizListaDef,
  type DdMatrizResultado,
  type DdMatrizResultadoFinal,
  type DdMatrizSiNoNa,
  type DdMatrizTipoVinculo,
} from "@/lib/shared/constants";
import { normalizarTexto } from "@/lib/shared/utils/normalizar-texto";
import { esPaisNacional, paisDeTexto } from "@/lib/shared/utils/pais";
import { paisFijadoPorDocumento } from "@/lib/shared/utils/documento-empresa";

/** Normaliza un texto para comparar (ver `normalizarTexto`). */
export const normalizarTextoMatriz = normalizarTexto;

/**
 * Mapper de valores del catalogo: acepta la etiqueta de negocio ("EN REVISIÓN"), el
 * codigo de desarrollo ("en_revision") y los alias historicos del Excel. Devuelve el
 * codigo canonico o `null` si el valor esta vacio o no se reconoce.
 */
export function normalizarValorMatriz<T extends string>(
  valor: unknown,
  etiquetas: Record<T, string>,
  alias: Record<string, T> = {},
): T | null {
  const normalizado = normalizarTextoMatriz(valor);
  if (!normalizado) return null;

  for (const codigo of Object.keys(etiquetas) as T[]) {
    if (normalizarTextoMatriz(codigo) === normalizado) return codigo;
    if (normalizarTextoMatriz(etiquetas[codigo]) === normalizado) return codigo;
  }
  for (const [clave, codigo] of Object.entries(alias)) {
    if (normalizarTextoMatriz(clave) === normalizado) return codigo;
  }
  return null;
}

export const normalizarSiNoNa = (valor: unknown): DdMatrizSiNoNa | null =>
  normalizarValorMatriz(valor, DD_MATRIZ_SI_NO_NA_LABELS, DD_MATRIZ_SI_NO_NA_ALIAS);

export const normalizarResultado = (valor: unknown): DdMatrizResultado | null =>
  normalizarValorMatriz(valor, DD_MATRIZ_RESULTADO_LABELS, DD_MATRIZ_RESULTADO_ALIAS);

const REPUTACIONAL_RESULTADO_ALIAS: Record<string, string> = {
  ACEPTADO: DD_REPUTACION_RESULTADOS.SIN_OBSERVACIONES,
  "SIN OBSERVACIONES": DD_REPUTACION_RESULTADOS.SIN_OBSERVACIONES,
  "REQUIERE DEBIDA DILIGENCIA": DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA,
  /* La pantalla de SIG ofrece la conclusion reputacional con el valor de la matriz (requiere_dd_reforzada). */
  "REQUIERE DD REFORZADA": DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA,
  "REQUIERE DEBIDA DILIGENCIA REFORZADA": DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA,
  OBSERVADO: DD_REPUTACION_RESULTADOS.OBSERVADO,
  "EN REVISION": DD_REPUTACION_RESULTADOS.EN_REVISION,
};

export const normalizarResultadoReputacional = (valor: unknown): string | null =>
  normalizarValorMatriz(valor, DD_REPUTACION_RESULTADO_LABELS, REPUTACIONAL_RESULTADO_ALIAS);

export const normalizarConclusion = (valor: unknown): DdMatrizConclusion | null =>
  normalizarValorMatriz(valor, DD_MATRIZ_CONCLUSION_LABELS, DD_MATRIZ_CONCLUSION_ALIAS);

export const normalizarConclusionCompliance = (valor: unknown): DdMatrizConclusionCompliance | null =>
  normalizarValorMatriz(valor, DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS, DD_MATRIZ_CONCLUSION_COMPLIANCE_ALIAS);

export const normalizarResultadoFinal = (valor: unknown): DdMatrizResultadoFinal | null =>
  normalizarValorMatriz(valor, DD_MATRIZ_RESULTADO_FINAL_LABELS, DD_MATRIZ_RESULTADO_FINAL_ALIAS);

/**
 * Resultado final visible para expedientes legacy que aun no tienen backfill en
 * `dd_matriz_vinculo.resultado_final`. No persiste ni modifica el estado.
 */
export function resultadoFinalEfectivo(
  resultadoFinal: string | null | undefined,
  estadoExpediente: string | null | undefined,
): DdMatrizResultadoFinal | null {
  const guardado = normalizarResultadoFinal(resultadoFinal);
  if (guardado) return guardado;

  const estado = normalizarTextoMatriz(estadoExpediente);
  /* Documentacion recibida: el cliente envio y SIG aun no inicia la revision (no se registra a mano). */
  if (estado === normalizarTextoMatriz(DD_ESTADOS.DOCUMENTACION_RECIBIDA)) {
    return DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_RECIBIDA;
  }
  if (estado === normalizarTextoMatriz(DD_ESTADOS.APROBADA)) return DD_MATRIZ_RESULTADOS_FINALES.APTO;
  if (estado === normalizarTextoMatriz(DD_ESTADOS.OBSERVADA)) {
    return DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA;
  }
  if (estado === normalizarTextoMatriz(DD_ESTADOS.RECHAZADA)) return DD_MATRIZ_RESULTADOS_FINALES.NO_APTO;
  if (
    estado === normalizarTextoMatriz(DD_ESTADOS.EN_LEGAL) ||
    estado === normalizarTextoMatriz(DD_ESTADOS.EN_REVISION)
  ) {
    return DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION;
  }
  return null;
}

/**
 * Solo se puede registrar o corregir la conclusion final mientras el proceso siga
 * abierto. APTO, APTO CON OBSERVACIONES, NO APTO y SIN RESPUESTA son resultados
 * cerrados; DOCUMENTACION RECIBIDA, EN REVISION y DOCUMENTACION OBSERVADA permiten
 * continuar el flujo. Con DOCUMENTACION RECIBIDA solo se admiten las conclusiones
 * que inician la revision (`resultadoFinalPermitidoSinRevision`).
 */
export function resultadoFinalEditable(
  resultadoFinal: string | null | undefined,
  estadoExpediente: string | null | undefined,
): boolean {
  const efectivo = resultadoFinalEfectivo(resultadoFinal, estadoExpediente);
  return (
    efectivo === null ||
    efectivo === DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_RECIBIDA ||
    efectivo === DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION ||
    efectivo === DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA
  );
}

/**
 * Conclusion que SIG puede registrar con la DD en Documentacion recibida (EN REVISION o
 * DOCUMENTACION OBSERVADA): al registrarla, la DD pasa a En revision.
 */
export function resultadoFinalPermitidoSinRevision(resultadoFinal: string | null | undefined): boolean {
  const final = normalizarResultadoFinal(resultadoFinal);
  return final !== null && DD_MATRIZ_RESULTADOS_FINALES_SIN_REVISION.includes(final);
}

/** Las conclusiones que cierran la DD exigen comentario interno; EN REVISION y DOCUMENTACION OBSERVADA no. */
export function resultadoFinalRequiereComentarioInterno(resultadoFinal: string | null | undefined): boolean {
  const final = normalizarResultadoFinal(resultadoFinal);
  return final !== null && !DD_MATRIZ_RESULTADOS_FINALES_SIN_COMENTARIO_INTERNO.includes(final);
}

/** Estados legacy que representan un resultado final cuando la matriz no lo tiene. */
export function estadoExpedienteDeResultadoFinal(
  resultadoFinal: string | null | undefined,
): string | null {
  switch (normalizarResultadoFinal(resultadoFinal)) {
    case DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_RECIBIDA:
      return DD_ESTADOS.DOCUMENTACION_RECIBIDA;
    case DD_MATRIZ_RESULTADOS_FINALES.APTO:
      return DD_ESTADOS.APROBADA;
    case DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA:
      return DD_ESTADOS.OBSERVADA;
    case DD_MATRIZ_RESULTADOS_FINALES.NO_APTO:
      return DD_ESTADOS.RECHAZADA;
    default:
      return null;
  }
}

/**
 * Tipos de documento que implican persona extranjera: texto del expediente DD
 * ("Carnet de extranjería") y codigos de TIPOS_DOCUMENTO_PERSONA (4 = CE, 7 = pasaporte).
 */
const DOCUMENTOS_EXTRANJEROS = new Set(["CE", "PASAPORTE", "PTP", "CARNET DE EXTRANJERIA", "4", "7"]);
/** DNI y RUC (texto) o codigos 1 = DNI y 6 = RUC. */
const DOCUMENTOS_NACIONALES = new Set(["DNI", "RUC", "1", "6"]);

export interface DatosAmbito {
  /** Pais ISO alpha-2 ya conocido (p. ej. `Empresa.pais`). */
  paisIso?: string | null;
  /** Pais de constitucion en texto libre. */
  pais?: string | null;
  /** Nacionalidad en texto libre ("Peruana"). */
  nacionalidad?: string | null;
  tipoDocumento?: string | null;
}

/** Pais ISO del vinculo: el codigo conocido o el reconocido desde pais/nacionalidad. */
export function resolverPais(datos: DatosAmbito): string | null {
  return paisDeTexto(datos.paisIso) ?? paisDeTexto(datos.pais) ?? paisDeTexto(datos.nacionalidad);
}

/**
 * Deriva si el vinculo es nacional o extranjero mientras la nacionalidad definitiva
 * no exista en todos los registros. Prioridad: pais (PE nacional, otro extranjero),
 * luego tipo de documento; sin datos se asume nacional. SIG puede corregirlo a mano.
 */
export function derivarAmbito(datos: DatosAmbito): DdMatrizAmbito {
  const pais = resolverPais(datos);
  if (pais) return esPaisNacional(pais) ? DD_MATRIZ_AMBITOS.NACIONAL : DD_MATRIZ_AMBITOS.EXTRANJERO;
  const documento = normalizarTexto(datos.tipoDocumento);
  if (DOCUMENTOS_EXTRANJEROS.has(documento)) return DD_MATRIZ_AMBITOS.EXTRANJERO;
  if (DOCUMENTOS_NACIONALES.has(documento)) return DD_MATRIZ_AMBITOS.NACIONAL;
  return DD_MATRIZ_AMBITOS.NACIONAL;
}

/**
 * Pais y ambito de la fila "Empresa" de la matriz (decide que listas restrictivas aplican):
 * 1. RUC peruano: Peru y nacional, aunque la ficha o la DD digan otro pais (caso Henkel
 *    Peruana, que registro Alemania como "pais de origen").
 * 2. Sin RUC peruano la empresa es extranjera: el pais de constitucion declarado en la DD y,
 *    si falta o dice Peru (antes venia por defecto), el de la ficha. Extranjera aunque no se
 *    conozca el pais.
 */
export function paisAmbitoEmpresa(datos: {
  documento: string | null | undefined;
  paisConstitucion: string | null | undefined;
  paisEmpresa: string | null | undefined;
}): { pais: string | null; ambito: DdMatrizAmbito } {
  const fijo = paisFijadoPorDocumento(datos.documento);
  if (fijo) return { pais: fijo, ambito: DD_MATRIZ_AMBITOS.NACIONAL };
  const extranjero = (valor: string | null | undefined) => {
    const iso = paisDeTexto(valor);
    return iso && !esPaisNacional(iso) ? iso : null;
  };
  return {
    pais: extranjero(datos.paisConstitucion) ?? extranjero(datos.paisEmpresa),
    ambito: DD_MATRIZ_AMBITOS.EXTRANJERO,
  };
}

/** Etiqueta de cantidad de vinculos con plural correcto. */
export function etiquetaCantidadVinculos(total: number): string {
  return `${total} ${total === 1 ? "vínculo" : "vínculos"}`;
}

/** URL oficial del criterio, con busqueda directa cuando el portal lo permite. */
/**
 * Maximo de caracteres de la observacion de un criterio: 2000 en general y 20000 para
 * OEFA, OSCE, INDECOPI, corrupcion/lavado y Otros.
 */
export function limiteObservacionLista(codigo: string): number {
  return DD_MATRIZ_CRITERIOS_OBSERVACION_EXTENDIDA.includes(codigo)
    ? DD_MATRIZ_LISTA_OBSERVACION_EXTENDIDA_MAX
    : DD_MATRIZ_LISTA_OBSERVACION_MAX;
}

export function fuenteAutomatizable(codigo: string): boolean {
  return DD_MATRIZ_LISTA_URLS[codigo]?.automatizable !== false;
}

export function urlFuenteLista(
  codigo: string,
  nombre?: string | null,
  documento?: string | null,
): string | null {
  const fuente = DD_MATRIZ_LISTA_URLS[codigo];
  if (!fuente) return null;
  if (!fuente.consultaParam) return fuente.url;
  const termino = (nombre ?? "").trim() || (documento ?? "").trim();
  return termino
    ? `${fuente.url}${fuente.consultaParam}${encodeURIComponent(termino)}`
    : fuente.url;
}

/** Listas restrictivas que aplican a un vinculo segun su tipo y ambito. */
export function listasAplicables(
  tipo: DdMatrizTipoVinculo,
  ambito: DdMatrizAmbito,
  tipoDocumento?: string | null,
): DdMatrizListaDef[] {
  const esEmpresa =
    tipo === DD_MATRIZ_TIPOS_VINCULO.EMPRESA ||
    (tipo === DD_MATRIZ_TIPOS_VINCULO.VINCULADO &&
      normalizarTexto(tipoDocumento) === normalizarTexto("RUC"));
  const adicionales = DD_MATRIZ_LISTAS.filter((l) => l.grupo === DD_MATRIZ_GRUPOS_LISTA.ADICIONAL);
  if (ambito === DD_MATRIZ_AMBITOS.EXTRANJERO) {
    return [
      ...DD_MATRIZ_LISTAS.filter(
        (l) =>
          l.grupo === DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA ||
          (!esEmpresa && l.codigo === "conflicto_interes"),
      ),
      ...adicionales,
    ];
  }
  const grupo = esEmpresa ? DD_MATRIZ_GRUPOS_LISTA.EMPRESA_NACIONAL : DD_MATRIZ_GRUPOS_LISTA.PERSONA_VINCULADA;
  return [...DD_MATRIZ_LISTAS.filter((l) => l.grupo === grupo), ...adicionales];
}

export interface BloqueAreaEntrada {
  resultado?: unknown;
  observaciones?: string | null;
  conclusion?: unknown;
  /**
   * Solo SIG: los criterios sustentan un resultado OBSERVADO sin el texto del vinculo (oculto en el
   * editor). Ver `sustentoSigCriterios`.
   */
  sustentoCriterios?: boolean;
  /** Solo SIG: regla «Exigir observación en criterios con hallazgo» (define el mensaje del error). */
  observacionCriterioObligatoria?: boolean;
}

export interface BloqueAreaValor {
  resultado: string | null;
  observaciones: string | null;
  conclusion: string | null;
}

export interface BloqueAreaEvaluado {
  valor: BloqueAreaValor;
  errores: string[];
}

/**
 * Reglas del proceso para el bloque de un area (SIG, Reputacional o Compliance):
 * - ACEPTADO completa por defecto la conclusion (SIN OBSERVACIONES / ACEPTADO).
 * - OBSERVADO obliga a escribir observacion y a elegir una conclusion definitiva
 *   (en SIG/Reputacional: SIN OBSERVACIONES o REQUIERE DEBIDA DILIGENCIA REFORZADA).
 * - EN REVISION es solo informativo y no exige resultado.
 * Normaliza los valores con el mapper (negocio o desarrollo).
 */
export function evaluarBloqueArea(area: DdMatrizArea, entrada: BloqueAreaEntrada): BloqueAreaEvaluado {
  const errores: string[] = [];
  const esCompliance = area === DD_MATRIZ_AREAS.COMPLIANCE;
  const esReputacional = area === DD_MATRIZ_AREAS.REPUTACIONAL;
  const observaciones = entrada.observaciones?.trim() || null;

  const resultadoVacio = normalizarTextoMatriz(entrada.resultado) === "";
  const resultado = resultadoVacio
    ? null
    : esReputacional
      ? normalizarResultadoReputacional(entrada.resultado)
      : normalizarResultado(entrada.resultado);
  if (!resultadoVacio && !resultado) errores.push("Resultado de la evaluación no reconocido");

  const conclusionVacia = normalizarTextoMatriz(entrada.conclusion) === "";
  const conclusion: string | null = conclusionVacia
    ? null
    : esCompliance
      ? normalizarConclusionCompliance(entrada.conclusion)
      : esReputacional
        ? normalizarResultadoReputacional(entrada.conclusion)
        : normalizarConclusion(entrada.conclusion);
  if (!conclusionVacia && !conclusion) errores.push("Conclusión no reconocida");

  let conclusionFinal = conclusion;

  if (esReputacional) {
    if (resultado && !conclusionFinal) conclusionFinal = resultado;
    if (
      (resultado === DD_REPUTACION_RESULTADOS.OBSERVADO ||
        resultado === DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA) &&
      !observaciones
    ) {
      errores.push("El resultado reputacional seleccionado exige registrar la observación");
    }
    return { valor: { resultado, observaciones, conclusion: conclusionFinal }, errores };
  }

  if (resultado === DD_MATRIZ_RESULTADOS.ACEPTADO && !conclusionFinal) {
    conclusionFinal = esCompliance
      ? DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO
      : DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES;
  }

  if (resultado === DD_MATRIZ_RESULTADOS.OBSERVADO) {
    if (area === DD_MATRIZ_AREAS.SIG) {
      /* SIG sustenta con los criterios con hallazgo; el texto anterior del vinculo tambien vale. */
      if (!observaciones && !entrada.sustentoCriterios) {
        errores.push(
          entrada.observacionCriterioObligatoria === false
            ? DD_MENSAJES.MATRIZ_OBSERVADO_SIN_HALLAZGO
            : DD_MENSAJES.MATRIZ_OBSERVADO_SIN_CRITERIO,
        );
      }
    } else if (!observaciones) {
      errores.push("Una evaluación OBSERVADA exige registrar la observación");
    }
    if (!conclusionFinal) {
      errores.push("Una evaluación OBSERVADA exige elegir la conclusión");
    } else if (!esCompliance && conclusionFinal === DD_MATRIZ_CONCLUSIONES.EN_REVISION) {
      errores.push("Una evaluación OBSERVADA debe concluir en SIN OBSERVACIONES o REQUIERE DEBIDA DILIGENCIA REFORZADA");
    }
  }

  return { valor: { resultado, observaciones, conclusion: conclusionFinal }, errores };
}

const conTexto = (valor: string | null | undefined): boolean => Boolean(valor?.trim());

const HALLAZGO_POR_CRITERIO = new Map<string, DdMatrizSiNoNa>(
  DD_MATRIZ_LISTAS.map((lista) => [lista.codigo, lista.hallazgoEn ?? DD_MATRIZ_SI_NO_NA.SI]),
);

/** Respuesta que es un hallazgo en el criterio: SI por defecto; NO en las preguntas en positivo. */
export function valorHallazgo(codigo: string): DdMatrizSiNoNa {
  return HALLAZGO_POR_CRITERIO.get(codigo) ?? DD_MATRIZ_SI_NO_NA.SI;
}

/** La respuesta del criterio es un hallazgo (riesgo encontrado). N.A. y sin respuesta nunca lo son. */
export function esHallazgo(codigo: string, valor: string | null | undefined): boolean {
  return Boolean(valor) && valor !== DD_MATRIZ_SI_NO_NA.NA && valor === valorHallazgo(codigo);
}

/** La respuesta del criterio es la esperada (sin riesgo): SI o NO opuesto a su hallazgo. */
export function esRespuestaFavorable(codigo: string, valor: string | null | undefined): boolean {
  return (valor === DD_MATRIZ_SI_NO_NA.SI || valor === DD_MATRIZ_SI_NO_NA.NO) && !esHallazgo(codigo, valor);
}

/** Hay al menos un criterio con hallazgo. */
export function tieneHallazgo(listas: Record<string, string | null>): boolean {
  return Object.entries(listas).some(([codigo, valor]) => esHallazgo(codigo, valor));
}

/** Hay al menos un criterio con hallazgo y su observacion. */
export function tieneSustentoCriterios(
  listas: Record<string, string | null>,
  observaciones: Record<string, string | null>,
): boolean {
  return Object.entries(listas).some(([codigo, valor]) => esHallazgo(codigo, valor) && conTexto(observaciones[codigo]));
}

/**
 * Los criterios sustentan un SIG OBSERVADO: con la regla «Exigir observación en criterios con
 * hallazgo» hace falta un hallazgo con su observacion; sin la regla, basta un hallazgo.
 */
export function sustentoSigCriterios(
  listas: Record<string, string | null>,
  observaciones: Record<string, string | null>,
  observacionObligatoria: boolean,
): boolean {
  return observacionObligatoria ? tieneSustentoCriterios(listas, observaciones) : tieneHallazgo(listas);
}

/** De `codigos`, los que tienen hallazgo sin observacion (cada hallazgo se sustenta en su criterio). */
export function criteriosHallazgoSinObservacion(
  codigos: readonly string[],
  listas: Record<string, string | null>,
  observaciones: Record<string, string | null>,
): string[] {
  return codigos.filter((codigo) => esHallazgo(codigo, listas[codigo]) && !conTexto(observaciones[codigo]));
}

/**
 * Columna OBSERVACIONES DE SIG del Excel: la observacion anterior del vinculo (si existe) y la de
 * cada criterio con hallazgo, en el orden de la matriz oficial («Criterio: texto», una por linea).
 */
export function observacionesSigExportables(
  anterior: string | null | undefined,
  listas: Record<string, string>,
  observaciones: Record<string, string>,
): string | null {
  const vistos = new Set<string>();
  const criterios = DD_MATRIZ_LISTAS.filter((lista) => {
    if (vistos.has(lista.codigo) || !esHallazgo(lista.codigo, listas[lista.codigo]) || !conTexto(observaciones[lista.codigo])) {
      return false;
    }
    vistos.add(lista.codigo);
    return true;
  }).map((lista) => `${lista.label}: ${observaciones[lista.codigo]!.trim()}`);
  const partes = [anterior?.trim() ?? "", ...criterios].filter(Boolean);
  return partes.length > 0 ? partes.join("\n").slice(0, DD_MATRIZ_EXCEL_CELDA_MAX) : null;
}

/**
 * Regla 5: solo pasan a Compliance (Legal) los vinculos que SIG marca como
 * REQUIERE DEBIDA DILIGENCIA REFORZADA y siempre que exista informe/sustento adjunto.
 */
export function complianceDesbloqueado(conclusionSig: string | null | undefined, informesSig: number): boolean {
  return conclusionSig === DD_MATRIZ_CONCLUSIONES.REQUIERE_DD_REFORZADA && informesSig > 0;
}

/** Vinculo que impide declarar APTO porque Comunicaciones no cerro sin hallazgos. */
export interface ComunicacionesPendiente {
  nombre: string;
  tipo: string;
  /** Que falta, en lenguaje de negocio. */
  motivo: string;
  /** Que debe hacerse para resolverlo. */
  accion: string;
}

/**
 * Por que un vinculo no tiene el veredicto de Comunicaciones sin hallazgos (null = ya lo tiene).
 * Es la misma regla de `comunicacionesAprobadas`, con el motivo para mostrarlo al usuario.
 */
export function motivoComunicacionesPendiente(
  resultado: string | null | undefined,
  conclusion: string | null | undefined,
): { motivo: string; accion: string } | null {
  if (comunicacionesAprobadas(resultado, conclusion)) return null;
  if (!resultado) {
    return {
      motivo: "Comunicaciones aún no registró su resultado",
      accion: "Comunicaciones debe evaluar este vínculo en su bandeja reputacional.",
    };
  }
  if (resultado === DD_MATRIZ_RESULTADOS.ACEPTADO || resultado === DD_REPUTACION_RESULTADOS.SIN_OBSERVACIONES) {
    return {
      motivo: "Comunicaciones lo aceptó, pero falta la conclusión reputacional de SIG",
      accion: "SIG debe elegir la conclusión reputacional «Sin observaciones» en el detalle del vínculo.",
    };
  }
  return {
    motivo: "Comunicaciones registró hallazgos u observaciones",
    accion: "Revisa el hallazgo; si SIG lo da por resuelto, define la conclusión reputacional en el detalle del vínculo.",
  };
}

/** Vinculos de un expediente sin veredicto de Comunicaciones sin hallazgos. */
export function pendientesComunicaciones(
  vinculos: { nombre: string; tipo: string; resultado: string | null | undefined; conclusion: string | null | undefined }[],
): ComunicacionesPendiente[] {
  return vinculos.flatMap((vinculo) => {
    const pendiente = motivoComunicacionesPendiente(vinculo.resultado, vinculo.conclusion);
    return pendiente ? [{ nombre: vinculo.nombre, tipo: vinculo.tipo, ...pendiente }] : [];
  });
}

/** Comunicaciones aprobo el vinculo sin hallazgos. */
export function comunicacionesAprobadas(
  resultado: string | null | undefined,
  conclusion: string | null | undefined,
): boolean {
  return (
    (resultado === DD_MATRIZ_RESULTADOS.ACEPTADO ||
      resultado === DD_REPUTACION_RESULTADOS.SIN_OBSERVACIONES) &&
    conclusion === DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES
  );
}
