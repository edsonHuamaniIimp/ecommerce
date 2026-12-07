import {
  DD_DOCUMENTOS_REQUERIDOS,
  DD_MATRIZ_IMPORT_CAMPOS,
  DD_MATRIZ_IMPORT_DATO_ACCIONES,
  DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES,
  DD_MATRIZ_IMPORT_LARGOS,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_MATRIZ_IMPORT_VINCULO_ACCIONES,
  DD_MATRIZ_TIPOS_VINCULO,
  type DdMatrizImportCampo,
} from "@/lib/shared/constants";
import type {
  DdMatrizImportBeneficiarioNuevo,
  DdMatrizImportCambios,
  DdMatrizImportCamposExpediente,
  DdMatrizImportDocumentoNuevo,
  DdMatrizImportEmpresaPlan,
  DdMatrizImportHistorial,
} from "@/domain/models/dd-matriz-importacion";
import { claveDocumentoPersona } from "@/lib/shared/utils/dd-matriz-importacion";
import { ddUtils } from "@/lib/shared/utils/debida-diligencia";
import { redondear2 } from "@/lib/shared/utils/importes";

/**
 * Texto limpio si cabe en su columna; null si queda vacio o no cabe. Nunca se recorta: un dato
 * recortado es otro dato (el lector del Excel ya avisa de lo que no cabe).
 */
export function valorColumna(texto: string | null | undefined, largo: number): string | null {
  const limpio = texto?.trim() ?? "";
  return limpio && limpio.length <= largo ? limpio : null;
}

const tituloDocumento = (tipo: string): string =>
  DD_DOCUMENTOS_REQUERIDOS.find((documento) => documento.tipo === tipo)?.titulo ?? tipo;

/** Campos de la DD que el plan marca para completar, con el valor de la respuesta. */
function camposDeDatos(plan: DdMatrizImportEmpresaPlan): Partial<DdMatrizImportCamposExpediente> {
  const { respuesta } = plan;
  const completa = (campo: DdMatrizImportCampo) =>
    plan.datos.some(
      (dato) => dato.campo === campo && dato.accion === DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR && !dato.excluido,
    );
  const campos: Partial<DdMatrizImportCamposExpediente> = {};
  if (completa(DD_MATRIZ_IMPORT_CAMPOS.PAIS)) {
    /* Mismo criterio que el formulario: con RUC peruano el pais es Peru; si no, el ISO del pais. */
    campos.paisConstitucion = valorColumna(
      ddUtils.paisConstitucionGuardado(plan.documento, respuesta.pais ?? respuesta.paisTexto),
      DD_MATRIZ_IMPORT_LARGOS.PAIS,
    );
  }
  const actividad = valorColumna(respuesta.actividadEconomica, DD_MATRIZ_IMPORT_LARGOS.ACTIVIDAD);
  if (completa(DD_MATRIZ_IMPORT_CAMPOS.ACTIVIDAD) && actividad) {
    campos.actividadEconomica = actividad;
    campos.actividadEconomicaOtro = valorColumna(respuesta.actividadEconomicaOtro, DD_MATRIZ_IMPORT_LARGOS.OTRO);
  }
  if (completa(DD_MATRIZ_IMPORT_CAMPOS.RELACION) && respuesta.tiposRelacion.length > 0) {
    campos.tipoRelacionComercial = [...respuesta.tiposRelacion];
    campos.tipoRelacionComercialOtro = valorColumna(respuesta.tipoRelacionOtro, DD_MATRIZ_IMPORT_LARGOS.OTRO);
  }
  const email = valorColumna(respuesta.email, DD_MATRIZ_IMPORT_LARGOS.EMAIL);
  if (completa(DD_MATRIZ_IMPORT_CAMPOS.EMAIL) && email) campos.emailRepresentante = email;
  if (completa(DD_MATRIZ_IMPORT_CAMPOS.ACEPTA_DATOS)) campos.aceptaDatos = true;
  if (completa(DD_MATRIZ_IMPORT_CAMPOS.ACEPTA_VERIFICACION)) campos.aceptaVerificacion = true;
  return campos;
}

/** Representante legal: nuevo (todos sus datos) o completado (solo lo que faltaba). */
function camposDeRepresentante(plan: DdMatrizImportEmpresaPlan): {
  campos: Partial<DdMatrizImportCamposExpediente>;
  nuevo: boolean;
  datos: number;
} {
  const representante = plan.vinculos.find((vinculo) => vinculo.tipo === DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE);
  const campos: Partial<DdMatrizImportCamposExpediente> = {};
  if (!representante || representante.excluido) return { campos, nuevo: false, datos: 0 };
  const { persona } = representante;
  const nombre = valorColumna(persona.nombre, DD_MATRIZ_IMPORT_LARGOS.NOMBRE);
  const documento = valorColumna(persona.documento, DD_MATRIZ_IMPORT_LARGOS.DOCUMENTO_REPRESENTANTE);
  const tipoDocumento = valorColumna(persona.tipoDocumento, DD_MATRIZ_IMPORT_LARGOS.TIPO_DOCUMENTO);
  const nacionalidad = valorColumna(persona.nacionalidad, DD_MATRIZ_IMPORT_LARGOS.NACIONALIDAD);

  if (representante.accion === DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO && nombre) {
    campos.representanteNombre = nombre;
    if (documento) {
      campos.representanteDocumento = documento;
      if (tipoDocumento) campos.representanteTipoDocumento = tipoDocumento;
    }
    if (nacionalidad) campos.representanteNacionalidad = nacionalidad;
    return { campos, nuevo: true, datos: 0 };
  }
  if (representante.accion !== DD_MATRIZ_IMPORT_VINCULO_ACCIONES.COMPLETAR) return { campos, nuevo: false, datos: 0 };

  let datos = 0;
  for (const dato of representante.datos) {
    if (dato.accion !== DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR) continue;
    if (dato.campo === DD_MATRIZ_IMPORT_CAMPOS.DOCUMENTO && documento) {
      campos.representanteDocumento = documento;
      if (tipoDocumento) campos.representanteTipoDocumento = tipoDocumento;
      datos += 1;
    } else if (dato.campo === DD_MATRIZ_IMPORT_CAMPOS.NACIONALIDAD && nacionalidad) {
      campos.representanteNacionalidad = nacionalidad;
      datos += 1;
    } else if (dato.campo === DD_MATRIZ_IMPORT_CAMPOS.NOMBRE && nombre) {
      campos.representanteNombre = nombre;
      datos += 1;
    }
  }
  return { campos, nuevo: false, datos };
}

/** Beneficiarios y empresas vinculadas nuevos, sin repetir documento dentro de la respuesta. */
function beneficiariosNuevos(plan: DdMatrizImportEmpresaPlan): DdMatrizImportBeneficiarioNuevo[] {
  const vistos = new Set<string>();
  const nuevos: DdMatrizImportBeneficiarioNuevo[] = [];
  for (const vinculo of plan.vinculos) {
    if (vinculo.tipo === DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE) continue;
    if (vinculo.accion !== DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO || !vinculo.rol || vinculo.excluido) continue;
    const nombre = valorColumna(vinculo.persona.nombre, DD_MATRIZ_IMPORT_LARGOS.NOMBRE);
    const documento = valorColumna(vinculo.persona.documento, DD_MATRIZ_IMPORT_LARGOS.DOCUMENTO_BENEFICIARIO);
    if (!nombre || !documento) continue;
    const clave = claveDocumentoPersona(documento);
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    nuevos.push({
      nombre,
      documento,
      tipoDocumento: valorColumna(vinculo.persona.tipoDocumento, DD_MATRIZ_IMPORT_LARGOS.TIPO_DOCUMENTO),
      nacionalidad: valorColumna(vinculo.persona.nacionalidad, DD_MATRIZ_IMPORT_LARGOS.NACIONALIDAD) ?? "",
      /* La columna es Decimal(5,2): se redondea aqui y no en la BD. */
      porcentaje: redondear2(vinculo.porcentaje ?? 0),
      tipoVinculoPersona: vinculo.rol,
    });
  }
  return nuevos;
}

/** Links de Drive de los documentos que la DD aun no tiene. */
function documentosNuevos(plan: DdMatrizImportEmpresaPlan): DdMatrizImportDocumentoNuevo[] {
  return plan.documentos
    .filter(
      (documento) =>
        documento.accion === DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO &&
        !documento.excluido &&
        documento.url.length <= DD_MATRIZ_IMPORT_LARGOS.URL,
    )
    .map((documento) => ({
      tipo: documento.tipo,
      nombre: tituloDocumento(documento.tipo).slice(0, DD_MATRIZ_IMPORT_LARGOS.NOMBRE_DOCUMENTO),
      url: documento.url,
    }));
}

/**
 * Lo que se graba para una empresa del plan: los datos vacios que trae el formulario, el
 * representante, los beneficiarios y los documentos nuevos. Lo distinto (diferencias) no se aplica.
 */
export function cambiosImportacion(plan: DdMatrizImportEmpresaPlan): DdMatrizImportCambios {
  const datos = camposDeDatos(plan);
  const representante = camposDeRepresentante(plan);
  const beneficiarios = beneficiariosNuevos(plan);
  const documentos = documentosNuevos(plan);
  return {
    expediente: { ...datos, ...representante.campos },
    beneficiarios,
    documentos,
    resumen: {
      datos: Object.keys(datos).filter((campo) => !campo.endsWith("Otro")).length + representante.datos,
      vinculos: beneficiarios.length + (representante.nuevo ? 1 : 0),
      documentos: documentos.length,
    },
  };
}

/** true cuando no hay nada que grabar. */
export const sinCambios = (cambios: DdMatrizImportCambios): boolean =>
  Object.keys(cambios.expediente).length === 0 && cambios.beneficiarios.length === 0 && cambios.documentos.length === 0;

/** Entrada del historial de la DD: archivo, filas y que se agrego. */
export function historialImportacion(
  plan: DdMatrizImportEmpresaPlan,
  cambios: DdMatrizImportCambios,
  lote: { id: string; archivo: string },
): DdMatrizImportHistorial {
  const { datos, vinculos, documentos } = cambios.resumen;
  const filas = plan.filas.length > 1 ? `filas ${plan.filas.join(", ")}` : `fila ${plan.filas[0] ?? "-"}`;
  const detalle = `Archivo «${lote.archivo}» (${filas}): ${vinculos} vínculo(s), ${documentos} documento(s) y ${datos} dato(s).`;
  return {
    titulo: DD_MATRIZ_IMPORT_MENSAJES.HISTORIAL_TITULO,
    detalle: detalle.slice(0, DD_MATRIZ_IMPORT_LARGOS.HISTORIAL_DETALLE),
    metadata: {
      loteId: lote.id,
      archivo: lote.archivo,
      filas: plan.filas,
      vinculos,
      documentos,
      datos,
      /* Lo que decidio el usuario en esta empresa (conflictos e items desmarcados). */
      decisiones: Object.fromEntries(plan.conflictos.map((conflicto) => [conflicto.tipo, conflicto.elegida])),
      desmarcados: [...plan.datos, ...plan.vinculos, ...plan.documentos]
        .filter((item) => item.excluido && item.clave)
        .map((item) => item.clave),
    },
  };
}
