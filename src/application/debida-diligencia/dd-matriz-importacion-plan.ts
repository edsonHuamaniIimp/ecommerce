import {
  DD_ACTIVIDADES_ECONOMICAS,
  DD_ACTIVIDAD_OTRO,
  DD_ESTADO_LABELS,
  DD_FORMULARIO_LECTURA,
  DD_MATRIZ_IMPORT_ACCIONES,
  DD_MATRIZ_IMPORT_CAMPOS,
  DD_MATRIZ_IMPORT_CLAVES,
  DD_MATRIZ_IMPORT_COINCIDENCIAS,
  DD_MATRIZ_IMPORT_CONFLICTOS,
  DD_MATRIZ_IMPORT_DATO_ACCIONES,
  DD_MATRIZ_IMPORT_DECISIONES,
  DD_MATRIZ_IMPORT_DECISION_SEPARADOR,
  DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES,
  DD_MATRIZ_IMPORT_ESTADOS_ACTIVOS,
  DD_MATRIZ_IMPORT_ESTADOS_CERRADOS,
  DD_MATRIZ_IMPORT_ESTADOS_EN_CURSO,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_MATRIZ_IMPORT_VINCULO_ACCIONES,
  DD_MATRIZ_TIPOS_VINCULO,
  DD_ORIGENES,
  DD_TIPOS_VINCULO_PERSONA,
  DD_VINCULOS,
  DD_VINCULO_LABELS,
  type DdMatrizImportAccion,
  type DdMatrizImportCampo,
} from "@/lib/shared/constants";
import type {
  DdMatrizImportBeneficiario,
  DdMatrizImportConflictoPlan,
  DdMatrizImportContexto,
  DdMatrizImportDato,
  DdMatrizImportDdOtroEvento,
  DdMatrizImportDecision,
  DdMatrizImportDocumentoPlan,
  DdMatrizImportEmpresaPlan,
  DdMatrizImportExpedienteActual,
  DdMatrizImportPersona,
  DdMatrizImportRespuesta,
  DdMatrizImportVinculoActual,
  DdMatrizImportVinculoPlan,
} from "@/domain/models/dd-matriz-importacion";
import { claveDocumentoPersona } from "@/lib/shared/utils/dd-matriz-importacion";
import { mismaRazonSocial } from "@/lib/shared/utils/dd-matriz-importacion-empresas";
import { normalizarTexto } from "@/lib/shared/utils/normalizar-texto";
import { nombrePais, paisDeTexto } from "@/lib/shared/utils/pais";
import { dateUtils } from "@/lib/shared/utils/date";
import { DD_VIGENCIAS, ddUtils } from "@/lib/shared/utils/debida-diligencia";

/** Valor de un campo listo para comparar y para mostrar. */
interface ValorCampo {
  clave: string;
  texto: string;
}

const valorTexto = (texto: string | null | undefined): ValorCampo | null => {
  const limpio = texto?.trim() ?? "";
  return limpio ? { clave: normalizarTexto(limpio), texto: limpio } : null;
};

/** Pais guardado como ISO ("PE") o como texto ("Perú"): se compara por su ISO. */
const valorPais = (texto: string | null | undefined): ValorCampo | null => {
  const iso = paisDeTexto(texto);
  return iso ? { clave: iso, texto: nombrePais(iso) } : valorTexto(texto);
};

/** Nacionalidad: "Peruana", "PERÚ" y "PE" son el mismo pais. */
const valorNacionalidad = (texto: string | null | undefined): ValorCampo | null => {
  const base = valorTexto(texto);
  if (!base) return null;
  const pais = paisDeTexto(texto);
  return pais ? { clave: pais, texto: base.texto } : base;
};

const valorDocumento = (documento: string | null | undefined): ValorCampo | null => {
  const clave = claveDocumentoPersona(documento);
  return clave ? { clave, texto: documento?.trim() ?? clave } : null;
};

/** Un consentimiento no dado cuenta como vacio: el formulario lo puede completar. */
const valorAcepta = (acepta: boolean): ValorCampo | null => (acepta ? { clave: "SI", texto: "Sí" } : null);

const valorEmail = (email: string | null | undefined): ValorCampo | null => {
  const limpio = email?.trim() ?? "";
  return limpio ? { clave: limpio.toLowerCase(), texto: limpio } : null;
};

const etiquetaRelacion = (tipo: string, otro: string | null): string => {
  const etiqueta = DD_VINCULO_LABELS[tipo] ?? tipo;
  return tipo === DD_VINCULOS.OTRO && otro ? `${etiqueta} (${otro})` : etiqueta;
};

const valorRelacion = (tipos: string[], otro: string | null): ValorCampo | null =>
  tipos.length > 0
    ? { clave: [...tipos].sort().join(","), texto: tipos.map((tipo) => etiquetaRelacion(tipo, otro)).join(", ") }
    : null;

const valorActividad = (actividad: string | null, otro: string | null): ValorCampo | null => {
  if (!actividad) return null;
  const esOtro = actividad === DD_ACTIVIDAD_OTRO;
  return {
    clave: normalizarTexto(esOtro ? `${actividad} ${otro ?? ""}` : actividad),
    texto: esOtro && otro ? `${actividad}: ${otro}` : actividad,
  };
};

const CATALOGO_ACTIVIDADES = new Set<string>(DD_ACTIVIDADES_ECONOMICAS);

/** Compara un campo: vacio en la BD se completa; distinto solo se informa (si corresponde). */
function compararCampo(
  campo: DdMatrizImportCampo,
  actual: ValorCampo | null,
  excel: ValorCampo | null,
  informarDiferencia = true,
): DdMatrizImportDato | null {
  if (!excel) return null;
  const base = { campo, excel: excel.texto, clave: null, excluido: false };
  if (!actual) return { ...base, actual: null, accion: DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR };
  if (actual.clave === excel.clave || !informarDiferencia) return null;
  return { ...base, actual: actual.texto, accion: DD_MATRIZ_IMPORT_DATO_ACCIONES.DIFERENCIA };
}

const esDato = (dato: DdMatrizImportDato | null): dato is DdMatrizImportDato => dato !== null;

/** Datos de la DD que trae el formulario. */
function planDatos(respuesta: DdMatrizImportRespuesta, expediente: DdMatrizImportExpedienteActual | null): DdMatrizImportDato[] {
  /* La actividad de las DD importadas suele ser la de SUNAT (CIIU): otra clasificacion, no se compara. */
  const actividadActual = expediente?.actividadEconomica ?? null;
  const actividadComparable = !actividadActual || CATALOGO_ACTIVIDADES.has(actividadActual);
  return [
    compararCampo(DD_MATRIZ_IMPORT_CAMPOS.PAIS, valorPais(expediente?.paisConstitucion), valorPais(respuesta.pais)),
    actividadComparable
      ? compararCampo(
          DD_MATRIZ_IMPORT_CAMPOS.ACTIVIDAD,
          valorActividad(actividadActual, expediente?.actividadEconomicaOtro ?? null),
          valorActividad(respuesta.actividadEconomica, respuesta.actividadEconomicaOtro),
        )
      : null,
    compararCampo(
      DD_MATRIZ_IMPORT_CAMPOS.RELACION,
      valorRelacion(expediente?.tiposRelacion ?? [], expediente?.tipoRelacionOtro ?? null),
      valorRelacion(respuesta.tiposRelacion, respuesta.tipoRelacionOtro),
    ),
    /* El correo del formulario es el de quien respondio: solo completa, no se compara. */
    compararCampo(DD_MATRIZ_IMPORT_CAMPOS.EMAIL, valorEmail(expediente?.email), valorEmail(respuesta.email), false),
    compararCampo(
      DD_MATRIZ_IMPORT_CAMPOS.ACEPTA_DATOS,
      valorAcepta(expediente?.aceptaDatos ?? false),
      valorAcepta(respuesta.aceptaDatos),
    ),
    compararCampo(
      DD_MATRIZ_IMPORT_CAMPOS.ACEPTA_VERIFICACION,
      valorAcepta(expediente?.aceptaVerificacion ?? false),
      valorAcepta(respuesta.aceptaVerificacion),
    ),
  ].filter(esDato);
}

const CONECTORES_NOMBRE = new Set<string>(DD_FORMULARIO_LECTURA.CONECTORES_FINALES);

const palabrasNombre = (nombre: string): Set<string> =>
  new Set(normalizarTexto(nombre).split(" ").filter((palabra) => palabra && !CONECTORES_NOMBRE.has(palabra)));

/**
 * Mismo nombre aunque cambie el orden o falte un nombre: "YUNFEI WANG" = "WANG YUNFEI",
 * "DONALD TEJADA LOPEZ" = "TEJADA LOPEZ DONALD EDUARDO" (al menos dos palabras en comun).
 */
function mismoNombre(a: string, b: string): boolean {
  if (normalizarTexto(a).replace(/ /g, "") === normalizarTexto(b).replace(/ /g, "")) return true;
  const palabrasA = palabrasNombre(a);
  const palabrasB = palabrasNombre(b);
  const [menor, mayor] = palabrasA.size <= palabrasB.size ? [palabrasA, palabrasB] : [palabrasB, palabrasA];
  return menor.size >= 2 && [...menor].every((palabra) => mayor.has(palabra));
}

/** Misma persona: mismo documento o mismo nombre (un documento distinto se informa como diferencia). */
function mismaPersona(a: { nombre: string; documento: string | null }, b: { nombre: string; documento: string | null }): boolean {
  const documentoA = claveDocumentoPersona(a.documento);
  if (documentoA && documentoA === claveDocumentoPersona(b.documento)) return true;
  return mismoNombre(a.nombre, b.nombre);
}

function planRepresentante(
  excel: DdMatrizImportPersona | null,
  actual: DdMatrizImportPersona | null,
  advertencias: string[],
): DdMatrizImportVinculoPlan | null {
  if (!excel) return null;
  const base = {
    tipo: DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE,
    persona: excel,
    porcentaje: null,
    rol: null,
    clave: null,
    excluido: false,
  };
  if (!actual) return { ...base, accion: DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO, datos: [] };
  if (!mismaPersona(excel, actual)) {
    advertencias.push(`${DD_MATRIZ_IMPORT_MENSAJES.REPRESENTANTE_DISTINTO} (${actual.nombre} → ${excel.nombre})`);
    return null;
  }
  const datos = [
    /* El mismo nombre en otro orden ("PEREZ GOMEZ JUAN" / "Juan Perez Gomez") no es diferencia. */
    mismoNombre(actual.nombre, excel.nombre)
      ? null
      : compararCampo(DD_MATRIZ_IMPORT_CAMPOS.NOMBRE, valorTexto(actual.nombre), valorTexto(excel.nombre)),
    compararCampo(DD_MATRIZ_IMPORT_CAMPOS.DOCUMENTO, valorDocumento(actual.documento), valorDocumento(excel.documento)),
    compararCampo(
      DD_MATRIZ_IMPORT_CAMPOS.NACIONALIDAD,
      valorNacionalidad(actual.nacionalidad),
      valorNacionalidad(excel.nacionalidad),
    ),
  ].filter(esDato);
  const completa = datos.some((dato) => dato.accion === DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR);
  return {
    ...base,
    accion: completa ? DD_MATRIZ_IMPORT_VINCULO_ACCIONES.COMPLETAR : DD_MATRIZ_IMPORT_VINCULO_ACCIONES.SIN_CAMBIOS,
    datos,
  };
}

/** Beneficiarios: el ya registrado en la matriz (por documento o nombre) no se repite. */
function planBeneficiarios(
  beneficiarios: DdMatrizImportBeneficiario[],
  registrados: DdMatrizImportVinculoActual[],
): DdMatrizImportVinculoPlan[] {
  return beneficiarios.map((beneficiario) => {
    const registrado = registrados.some((vinculo) => mismaPersona(beneficiario, vinculo));
    return {
      tipo:
        beneficiario.rol === DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA
          ? DD_MATRIZ_TIPOS_VINCULO.VINCULADO
          : DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO,
      persona: {
        nombre: beneficiario.nombre,
        documento: beneficiario.documento,
        tipoDocumento: beneficiario.tipoDocumento,
        nacionalidad: beneficiario.nacionalidad,
      },
      porcentaje: beneficiario.porcentaje,
      rol: beneficiario.rol,
      accion: registrado ? DD_MATRIZ_IMPORT_VINCULO_ACCIONES.SIN_CAMBIOS : DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO,
      datos: [],
      clave: null,
      excluido: false,
    };
  });
}

/**
 * Une las respuestas de un mismo RUC: manda la mas reciente y las anteriores solo completan
 * lo que a esa le falta (un documento, el representante, los beneficiarios...).
 */
export function combinarRespuestas(respuestas: DdMatrizImportRespuesta[]): DdMatrizImportRespuesta {
  const orden = [...respuestas].sort(
    (a, b) => (b.fecha?.getTime() ?? 0) - (a.fecha?.getTime() ?? 0) || b.fila - a.fila,
  );
  const [ultima, ...anteriores] = orden;
  if (!ultima) throw new Error("combinarRespuestas requiere al menos una respuesta");
  const combinada: DdMatrizImportRespuesta = {
    ...ultima,
    documentos: [...ultima.documentos],
    avisos: [...ultima.avisos],
  };
  for (const anterior of anteriores) {
    combinada.aceptaDatos ||= anterior.aceptaDatos;
    combinada.aceptaVerificacion ||= anterior.aceptaVerificacion;
    if (combinada.tiposRelacion.length === 0) {
      combinada.tiposRelacion = anterior.tiposRelacion;
      combinada.tipoRelacionOtro = anterior.tipoRelacionOtro;
    }
    if (!combinada.paisTexto) {
      combinada.pais = anterior.pais;
      combinada.paisTexto = anterior.paisTexto;
    }
    if (!combinada.actividadEconomica) {
      combinada.actividadEconomica = anterior.actividadEconomica;
      combinada.actividadEconomicaOtro = anterior.actividadEconomicaOtro;
    }
    combinada.representante ??= anterior.representante;
    if (combinada.beneficiarios.length === 0 && combinada.beneficiariosNoLeidos.length === 0) {
      combinada.beneficiarios = anterior.beneficiarios;
      combinada.beneficiariosNoLeidos = anterior.beneficiariosNoLeidos;
    }
    for (const documento of anterior.documentos) {
      if (!combinada.documentos.some((existente) => existente.tipo === documento.tipo)) combinada.documentos.push(documento);
    }
    combinada.email ??= anterior.email;
    for (const aviso of anterior.avisos) if (!combinada.avisos.includes(aviso)) combinada.avisos.push(aviso);
  }
  return combinada;
}

const ESTADOS_ACTIVOS = new Set<string>(DD_MATRIZ_IMPORT_ESTADOS_ACTIVOS);
const VIGENCIAS_UTILES = new Set<string>([DD_VIGENCIAS.VIGENTE, DD_VIGENCIAS.POR_VENCER]);
const SEP = DD_MATRIZ_IMPORT_DECISION_SEPARADOR;

/** Valor de una opcion con dato: "usar_empresa:<id>", "usar_fila:12". */
export const valorDecision = (opcion: string, dato: string | number): string => `${opcion}${SEP}${dato}`;

/** Dato de una decision con dato ("usar_fila:12" -> "12"); null si es otra opcion. */
export function datoDecision(valor: string | null | undefined, opcion: string): string | null {
  const prefijo = `${opcion}${SEP}`;
  return valor?.startsWith(prefijo) ? valor.slice(prefijo.length) : null;
}

const etiquetaEstado = (estado: string): string => DD_ESTADO_LABELS[estado] ?? estado;

/** Clave estable de un vinculo: representante, o tipo + documento (o nombre si no tiene). */
function claveVinculo(vinculo: DdMatrizImportVinculoPlan): string {
  if (vinculo.tipo === DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE) return `${DD_MATRIZ_IMPORT_CLAVES.VINCULO}${SEP}${vinculo.tipo}`;
  const identidad = claveDocumentoPersona(vinculo.persona.documento) || normalizarTexto(vinculo.persona.nombre).replace(/ /g, "_");
  return `${DD_MATRIZ_IMPORT_CLAVES.VINCULO}${SEP}${vinculo.tipo}${SEP}${identidad}`;
}

/** Da clave a lo que se grabaria (para poder desmarcarlo) y marca lo que el usuario desmarco. */
function marcarItems(
  datos: DdMatrizImportDato[],
  vinculos: DdMatrizImportVinculoPlan[],
  documentos: DdMatrizImportDocumentoPlan[],
  excluir: ReadonlySet<string>,
): void {
  for (const dato of datos) {
    if (dato.accion !== DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR) continue;
    dato.clave = `${DD_MATRIZ_IMPORT_CLAVES.DATO}${SEP}${dato.campo}`;
    dato.excluido = excluir.has(dato.clave);
  }
  for (const vinculo of vinculos) {
    if (vinculo.accion === DD_MATRIZ_IMPORT_VINCULO_ACCIONES.SIN_CAMBIOS) continue;
    vinculo.clave = claveVinculo(vinculo);
    vinculo.excluido = excluir.has(vinculo.clave);
  }
  for (const documento of documentos) {
    if (documento.accion !== DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO) continue;
    documento.clave = `${DD_MATRIZ_IMPORT_CLAVES.DOCUMENTO}${SEP}${documento.tipo}`;
    documento.excluido = excluir.has(documento.clave);
  }
}

/** true si queda algo marcado para grabar. */
const quedaAlgo = (datos: DdMatrizImportDato[], vinculos: DdMatrizImportVinculoPlan[], documentos: DdMatrizImportDocumentoPlan[]) =>
  [...datos, ...vinculos, ...documentos].some((item) => item.clave !== null && !item.excluido);

/** Registra un conflicto y devuelve la opcion elegida si es valida (null si esta pendiente). */
function registrarConflicto(
  conflictos: DdMatrizImportConflictoPlan[],
  decision: DdMatrizImportDecision | undefined,
  conflicto: Omit<DdMatrizImportConflictoPlan, "elegida">,
): string | null {
  const valor = decision?.opciones[conflicto.tipo];
  const elegida = valor && conflicto.opciones.some((opcion) => opcion.valor === valor) ? valor : null;
  conflictos.push({ ...conflicto, elegida });
  return elegida;
}

/** RUC repetido: combinar las respuestas (recomendado) o usar solo una fila. */
function conflictoRepetida(
  respuestas: DdMatrizImportRespuesta[],
  conflictos: DdMatrizImportConflictoPlan[],
  decision: DdMatrizImportDecision | undefined,
): DdMatrizImportRespuesta[] {
  if (respuestas.length < 2) return respuestas;
  const ordenadas = [...respuestas].sort((a, b) => (b.fecha?.getTime() ?? 0) - (a.fecha?.getTime() ?? 0) || b.fila - a.fila);
  const elegida = registrarConflicto(conflictos, decision, {
    tipo: DD_MATRIZ_IMPORT_CONFLICTOS.RESPUESTA_REPETIDA,
    mensaje: `${DD_MATRIZ_IMPORT_MENSAJES.RESPUESTA_REPETIDA} (filas ${ordenadas.map((r) => r.fila).sort((a, b) => a - b).join(", ")})`,
    opciones: [
      {
        valor: DD_MATRIZ_IMPORT_DECISIONES.COMBINAR,
        etiqueta: "Combinar las respuestas",
        detalle: "Manda la más reciente; las anteriores solo completan lo que le falte",
      },
      ...ordenadas.map((respuesta) => ({
        valor: valorDecision(DD_MATRIZ_IMPORT_DECISIONES.USAR_FILA, respuesta.fila),
        etiqueta: `Usar solo la fila ${respuesta.fila}`,
        detalle: [respuesta.fecha ? dateUtils.formatDateTime(respuesta.fecha) : null, respuesta.email].filter(Boolean).join(" · ") || null,
      })),
    ],
    recomendada: DD_MATRIZ_IMPORT_DECISIONES.COMBINAR,
  });
  const fila = Number(datoDecision(elegida, DD_MATRIZ_IMPORT_DECISIONES.USAR_FILA));
  return fila ? respuestas.filter((respuesta) => respuesta.fila === fila) : respuestas;
}

/** Empresa nueva con candidatas registradas: usar una, crear la nueva o no importar. */
function conflictoEmpresa(
  documento: string,
  contexto: DdMatrizImportContexto | undefined,
  conflictos: DdMatrizImportConflictoPlan[],
  decision: DdMatrizImportDecision | undefined,
): string | null {
  if (!contexto || contexto.coincidencia === DD_MATRIZ_IMPORT_COINCIDENCIAS.EXACTA || contexto.candidatos.length === 0) return null;
  const porDocumento = contexto.candidatos.filter((c) => c.coincidencia === DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO);
  return registrarConflicto(conflictos, decision, {
    tipo: DD_MATRIZ_IMPORT_CONFLICTOS.EMPRESA_PARECIDA,
    mensaje: DD_MATRIZ_IMPORT_MENSAJES.EMPRESA_PARECIDA,
    opciones: [
      ...contexto.candidatos.map((candidato) => ({
        valor: valorDecision(DD_MATRIZ_IMPORT_DECISIONES.USAR_EMPRESA, candidato.id),
        etiqueta: `Usar ${candidato.razonSocial}`,
        detalle: `${candidato.documento} · ${
          candidato.coincidencia === DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO
            ? "mismo identificador con otro formato"
            : "misma razón social"
        }`,
      })),
      {
        valor: DD_MATRIZ_IMPORT_DECISIONES.CREAR_EMPRESA,
        etiqueta: "Crear empresa nueva",
        detalle: `Con el identificador ${documento}`,
      },
      { valor: DD_MATRIZ_IMPORT_DECISIONES.NO_IMPORTAR, etiqueta: "No importar esta respuesta", detalle: null },
    ],
    recomendada:
      porDocumento.length === 1 && porDocumento[0]
        ? valorDecision(DD_MATRIZ_IMPORT_DECISIONES.USAR_EMPRESA, porDocumento[0].id)
        : null,
  });
}

/** DD activa o vigente de la empresa en otro evento: la mas relevante. */
function ddRelevanteOtroEvento(otras: DdMatrizImportDdOtroEvento[], ahora: Date): { dd: DdMatrizImportDdOtroEvento; vigente: boolean } | null {
  for (const dd of otras) {
    if (ESTADOS_ACTIVOS.has(dd.estado)) return { dd, vigente: false };
    if (VIGENCIAS_UTILES.has(ddUtils.estadoVigencia(dd.estado, dd.fechaVencimiento, ahora, dd.fechaAprobacion))) {
      return { dd, vigente: true };
    }
  }
  return null;
}

const describirOtraDd = (dd: DdMatrizImportDdOtroEvento): string => {
  const vence = ddUtils.fechaVencimientoEfectiva(dd.estado, dd.fechaVencimiento, dd.fechaAprobacion);
  return `${dd.codigo} · ${dd.eventoLabel} · ${etiquetaEstado(dd.estado)}${vence ? ` (vence ${dateUtils.format(vence)})` : ""}`;
};

interface Entrada {
  documento: string;
  respuestas: DdMatrizImportRespuesta[];
  contexto: DdMatrizImportContexto | undefined;
  decision: DdMatrizImportDecision | undefined;
  ahora: Date;
}

/** Plan de una empresa del archivo contra lo que ya existe en el evento y lo que decidio el usuario. */
function planEmpresa({ documento, respuestas, contexto, decision, ahora }: Entrada): DdMatrizImportEmpresaPlan {
  const conflictos: DdMatrizImportConflictoPlan[] = [];
  const usadas = conflictoRepetida(respuestas, conflictos, decision);
  const respuesta = combinarRespuestas(usadas);
  const filas = usadas.map((item) => item.fila).sort((a, b) => a - b);
  const advertencias: string[] = [];
  if (usadas.length < respuestas.length) advertencias.push(`${DD_MATRIZ_IMPORT_MENSAJES.RESPUESTA_ELEGIDA} (fila ${filas.join(", ")})`);
  advertencias.push(...respuesta.avisos);
  if (respuesta.paisTexto && !respuesta.pais) {
    advertencias.push(`${DD_MATRIZ_IMPORT_MENSAJES.PAIS_NO_RECONOCIDO}: ${respuesta.paisTexto}`);
  }
  for (const texto of respuesta.beneficiariosNoLeidos) {
    advertencias.push(`${DD_MATRIZ_IMPORT_MENSAJES.BENEFICIARIO_NO_LEIDO}: ${texto}`);
  }

  const decisionEmpresa = conflictoEmpresa(documento, contexto, conflictos, decision);
  const empresa = contexto?.empresa ?? null;
  if (empresa && !mismaRazonSocial(empresa.razonSocial, respuesta.razonSocial)) {
    advertencias.push(`${DD_MATRIZ_IMPORT_MENSAJES.RAZON_SOCIAL_DISTINTA} (${empresa.razonSocial})`);
  }
  const expediente = contexto?.expediente ?? null;

  const datos = planDatos(respuesta, expediente);
  const representante = planRepresentante(respuesta.representante, expediente?.representante ?? null, advertencias);
  const vinculos = [
    ...(representante ? [representante] : []),
    ...planBeneficiarios(respuesta.beneficiarios, expediente?.vinculos ?? []),
  ];
  const cargados = new Set(expediente?.documentos ?? []);
  const documentos: DdMatrizImportDocumentoPlan[] = respuesta.documentos.map((link) => ({
    tipo: link.tipo,
    url: link.url,
    accion: cargados.has(link.tipo)
      ? DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.YA_CARGADO
      : DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO,
    clave: null,
    excluido: false,
  }));
  marcarItems(datos, vinculos, documentos, new Set(decision?.excluir ?? []));

  let accion: DdMatrizImportAccion = DD_MATRIZ_IMPORT_ACCIONES.CREAR;
  let motivo: string | null = null;
  if (expediente) {
    const cambia =
      datos.some((dato) => dato.accion === DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR) ||
      vinculos.some((vinculo) => vinculo.accion !== DD_MATRIZ_IMPORT_VINCULO_ACCIONES.SIN_CAMBIOS) ||
      documentos.some((item) => item.accion === DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO);
    accion = cambia ? DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR : DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS;
  }

  if (decisionEmpresa === DD_MATRIZ_IMPORT_DECISIONES.NO_IMPORTAR) {
    accion = DD_MATRIZ_IMPORT_ACCIONES.NO_IMPORTAR;
    motivo = DD_MATRIZ_IMPORT_MENSAJES.NO_IMPORTAR;
  } else if (expediente && expediente.origen === DD_ORIGENES.FLUJO_REGULAR && DD_MATRIZ_IMPORT_ESTADOS_EN_CURSO.includes(expediente.estado)) {
    /* El cliente aun llena la DD en el portal: por defecto se espera; completar es decision del usuario. */
    const elegida =
      accion === DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR
        ? registrarConflicto(conflictos, decision, {
            tipo: DD_MATRIZ_IMPORT_CONFLICTOS.PORTAL_EN_CURSO,
            mensaje: `${DD_MATRIZ_IMPORT_MENSAJES.PORTAL_EN_CURSO} (${expediente.codigo} · ${etiquetaEstado(expediente.estado)})`,
            opciones: [
              { valor: DD_MATRIZ_IMPORT_DECISIONES.OMITIR, etiqueta: "Esperar al cliente", detalle: "No se toca la DD" },
              {
                valor: DD_MATRIZ_IMPORT_DECISIONES.COMPLETAR,
                etiqueta: "Completar igual",
                detalle: `Se agrega lo que falta sin cambiar su estado (${etiquetaEstado(expediente.estado)})`,
              },
            ],
            recomendada: DD_MATRIZ_IMPORT_DECISIONES.OMITIR,
          })
        : null;
    if (elegida !== DD_MATRIZ_IMPORT_DECISIONES.COMPLETAR) {
      accion = DD_MATRIZ_IMPORT_ACCIONES.OMITIR;
      motivo = DD_MATRIZ_IMPORT_MENSAJES.PORTAL_EN_CURSO;
    }
  } else if (expediente && DD_MATRIZ_IMPORT_ESTADOS_CERRADOS.includes(expediente.estado) && accion === DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR) {
    const elegida = registrarConflicto(conflictos, decision, {
      tipo: DD_MATRIZ_IMPORT_CONFLICTOS.DD_CERRADA,
      mensaje: `${DD_MATRIZ_IMPORT_MENSAJES.DD_CERRADA} (${expediente.codigo} · ${etiquetaEstado(expediente.estado)})`,
      opciones: [
        { valor: DD_MATRIZ_IMPORT_DECISIONES.NO_TOCAR, etiqueta: "No tocar la DD", detalle: "Queda como está" },
        {
          valor: DD_MATRIZ_IMPORT_DECISIONES.COMPLETAR,
          etiqueta: "Completar",
          detalle: "Se agregan los datos, vínculos y documentos que le faltan; el resultado no cambia",
        },
      ],
      recomendada: DD_MATRIZ_IMPORT_DECISIONES.NO_TOCAR,
    });
    if (elegida === DD_MATRIZ_IMPORT_DECISIONES.NO_TOCAR) {
      accion = DD_MATRIZ_IMPORT_ACCIONES.NO_IMPORTAR;
      motivo = DD_MATRIZ_IMPORT_MENSAJES.NO_TOCAR;
    }
  } else if (!expediente && empresa) {
    const relevante = ddRelevanteOtroEvento(contexto?.otrasDd ?? [], ahora);
    if (relevante) {
      const elegida = registrarConflicto(conflictos, decision, {
        tipo: DD_MATRIZ_IMPORT_CONFLICTOS.DD_OTRO_EVENTO,
        mensaje: `${DD_MATRIZ_IMPORT_MENSAJES.DD_OTRO_EVENTO}: ${describirOtraDd(relevante.dd)}`,
        opciones: [
          { valor: DD_MATRIZ_IMPORT_DECISIONES.CREAR_DD, etiqueta: "Crear DD en este evento", detalle: null },
          {
            valor: DD_MATRIZ_IMPORT_DECISIONES.NO_IMPORTAR,
            etiqueta: "No importar",
            detalle: relevante.vigente ? "Se usa la DD vigente del otro evento" : "Sigue con la DD del otro evento",
          },
        ],
        recomendada: relevante.vigente ? DD_MATRIZ_IMPORT_DECISIONES.NO_IMPORTAR : DD_MATRIZ_IMPORT_DECISIONES.CREAR_DD,
      });
      if (elegida === DD_MATRIZ_IMPORT_DECISIONES.NO_IMPORTAR) {
        accion = DD_MATRIZ_IMPORT_ACCIONES.NO_IMPORTAR;
        motivo = DD_MATRIZ_IMPORT_MENSAJES.NO_IMPORTAR;
      }
    } else {
      const ultima = contexto?.otrasDd[0];
      if (ultima) advertencias.push(`${DD_MATRIZ_IMPORT_MENSAJES.DD_OTRO_EVENTO_INFO}: ${describirOtraDd(ultima)}`);
    }
  }

  const graba = accion === DD_MATRIZ_IMPORT_ACCIONES.CREAR || accion === DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR;
  if (graba && decision && !decision.incluir) {
    accion = DD_MATRIZ_IMPORT_ACCIONES.NO_IMPORTAR;
    motivo = DD_MATRIZ_IMPORT_MENSAJES.DESMARCADA;
  } else if (accion === DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR && !quedaAlgo(datos, vinculos, documentos)) {
    accion = DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS;
    motivo = DD_MATRIZ_IMPORT_MENSAJES.NADA_MARCADO;
  }

  return {
    documento,
    razonSocial: empresa?.razonSocial ?? respuesta.razonSocial,
    filas,
    fecha: respuesta.fecha,
    empresaId: empresa?.id ?? null,
    coincidencia: contexto?.coincidencia ?? null,
    expedienteId: expediente?.id ?? null,
    expedienteCodigo: expediente?.codigo ?? null,
    expedienteEstado: expediente?.estado ?? null,
    accion,
    motivo,
    conflictos,
    pendiente: conflictos.some((conflicto) => conflicto.elegida === null),
    respuesta,
    datos,
    vinculos,
    documentos,
    advertencias,
  };
}

/**
 * Dos respuestas del Excel no pueden quedarse con la misma empresa registrada: la que la tiene
 * por identificador (o la primera que la eligio) se queda con ella; la otra vuelve a quedar pendiente.
 */
function unaRespuestaPorEmpresa(planes: DdMatrizImportEmpresaPlan[]): void {
  const tomadas = new Set(
    planes.filter((plan) => plan.coincidencia === DD_MATRIZ_IMPORT_COINCIDENCIAS.EXACTA).map((plan) => plan.empresaId),
  );
  for (const plan of planes) {
    if (plan.coincidencia !== DD_MATRIZ_IMPORT_COINCIDENCIAS.ELEGIDA || !plan.empresaId) continue;
    if (!tomadas.has(plan.empresaId)) {
      tomadas.add(plan.empresaId);
      continue;
    }
    const conflicto = plan.conflictos.find((item) => item.tipo === DD_MATRIZ_IMPORT_CONFLICTOS.EMPRESA_PARECIDA);
    if (conflicto) conflicto.elegida = null;
    plan.pendiente = true;
    plan.advertencias.push(DD_MATRIZ_IMPORT_MENSAJES.EMPRESA_YA_ELEGIDA);
  }
}

/**
 * Plan de importacion desde las respuestas del formulario: agrupa por identificador fiscal y
 * decide, sin escribir, que DD se crea, que se completa y que solo se informa, segun lo que ya
 * existe y lo que decidio el usuario en cada conflicto. La simulacion y la aplicacion usan este
 * mismo plan.
 */
export function planificarImportacion(
  respuestas: DdMatrizImportRespuesta[],
  contextos: Map<string, DdMatrizImportContexto>,
  decisiones: ReadonlyMap<string, DdMatrizImportDecision> = new Map(),
  ahora: Date = dateUtils.now(),
): DdMatrizImportEmpresaPlan[] {
  const planes = [...agruparPorDocumento(respuestas).entries()].map(([documento, grupo]) =>
    planEmpresa({ documento, respuestas: grupo, contexto: contextos.get(documento), decision: decisiones.get(documento), ahora }),
  );
  unaRespuestaPorEmpresa(planes);
  return planes;
}

/** Respuestas agrupadas por identificador fiscal, en el orden del Excel. */
export function agruparPorDocumento(respuestas: DdMatrizImportRespuesta[]): Map<string, DdMatrizImportRespuesta[]> {
  const grupos = new Map<string, DdMatrizImportRespuesta[]>();
  for (const respuesta of respuestas) {
    const grupo = grupos.get(respuesta.documentoEmpresa);
    if (grupo) grupo.push(respuesta);
    else grupos.set(respuesta.documentoEmpresa, [respuesta]);
  }
  return grupos;
}
