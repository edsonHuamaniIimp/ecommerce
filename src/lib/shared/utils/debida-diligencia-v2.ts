import {
  DD_MATRIZ_RESULTADOS_FINALES,
  DD_PORCENTAJE_PARTICIPACION_MIN,
  DD_RUC_PREFIJO_PERSONA_JURIDICA,
  DD_TIPO_DOCUMENTO_VINCULO_LABELS,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_TIPOS_DOCUMENTO_VINCULO_PERSONA,
  DD_TIPOS_VINCULO_PERSONA,
  DD_VIGENCIA_MESES,
  DD_VINCULOS_PERSONA_ADMITEN_EMPRESA,
  DD_VINCULOS_PERSONA_CON_PORCENTAJE,
  REGEX_DNI,
  REGEX_RUC,
  type DdTipoDocumentoVinculo,
  type DdTipoVinculoPersona,
} from "@/lib/shared/constants";
import { esPaisPeru } from "./pais";

/**
 * Indica si el rol de la persona vinculada exige porcentaje de participación.
 * Solo beneficiario final y socio/accionista (10% o más) lo exigen.
 */
export function requierePorcentajeParticipacion(tipoVinculoPersona?: string | null): boolean {
  if (!tipoVinculoPersona) return false;
  return DD_VINCULOS_PERSONA_CON_PORCENTAJE.includes(tipoVinculoPersona as DdTipoVinculoPersona);
}

/**
 * Valida el porcentaje de participación según el rol:
 * - Roles con porcentaje: obligatorio y mayor o igual a DD_PORCENTAJE_PARTICIPACION_MIN.
 * - Otros roles: opcional; si viene, debe estar entre 0 y 100.
 */
export function porcentajeParticipacionValido(
  tipoVinculoPersona: string | null | undefined,
  porcentaje: number | null | undefined
): boolean {
  const requerido = requierePorcentajeParticipacion(tipoVinculoPersona);
  if (porcentaje === null || porcentaje === undefined || Number.isNaN(porcentaje)) {
    return !requerido;
  }
  if (porcentaje < 0 || porcentaje > 100) return false;
  return requerido ? porcentaje >= DD_PORCENTAJE_PARTICIPACION_MIN : true;
}

/** Una empresa vinculada peruana se identifica con RUC; una extranjera, con RUT. */
export function esEmpresaVinculada(tipoVinculoPersona?: string | null): boolean {
  return tipoVinculoPersona === DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA;
}

/** Tipo de documento que corresponde por defecto al rol declarado. */
export function tipoDocumentoPredeterminadoVinculo(
  tipoVinculoPersona?: string | null,
  nacionalidad?: string | null,
): DdTipoDocumentoVinculo {
  return esEmpresaVinculada(tipoVinculoPersona)
    ? tipoDocumentoEmpresaVinculada(nacionalidad)
    : DD_TIPOS_DOCUMENTO_VINCULO.DNI;
}

/** Empresa vinculada: RUC si es peruana (o aun sin nacionalidad); RUT si es extranjera. */
export function tipoDocumentoEmpresaVinculada(nacionalidad?: string | null): DdTipoDocumentoVinculo {
  return nacionalidad && !esPaisPeru(nacionalidad)
    ? DD_TIPOS_DOCUMENTO_VINCULO.RUT
    : DD_TIPOS_DOCUMENTO_VINCULO.RUC;
}

/** El rol puede ser persona natural o juridica (socio o accionista). */
export function vinculoAdmiteEmpresa(tipoVinculoPersona?: string | null): boolean {
  return DD_VINCULOS_PERSONA_ADMITEN_EMPRESA.includes(tipoVinculoPersona as DdTipoVinculoPersona);
}

/** RUC de persona juridica (empieza con 20); el de persona natural empieza con 10, 15 o 17. */
export function esRucPersonaJuridica(documento?: string | null): boolean {
  const valor = (documento ?? "").trim();
  return REGEX_RUC.test(valor) && valor.startsWith(DD_RUC_PREFIJO_PERSONA_JURIDICA);
}

/** Sin nacionalidad se asume peruana (igual que la empresa vinculada). */
function vinculoPeruano(nacionalidad?: string | null): boolean {
  return !nacionalidad || esPaisPeru(nacionalidad);
}

/**
 * Tipos de documento que puede elegir el vinculo segun su rol y nacionalidad:
 * - Empresa vinculada: solo RUC (peruana) o RUT / No domiciliado (extranjera).
 * - Persona: DNI, carnet de extranjeria o pasaporte; si es peruana, tambien RUC.
 * - Socio o accionista extranjero: ademas RUT / No domiciliado (empresa extranjera).
 */
export function tiposDocumentoVinculo(
  tipoVinculoPersona?: string | null,
  nacionalidad?: string | null,
): DdTipoDocumentoVinculo[] {
  if (esEmpresaVinculada(tipoVinculoPersona)) return [tipoDocumentoEmpresaVinculada(nacionalidad)];
  const tipos: DdTipoDocumentoVinculo[] = [...DD_TIPOS_DOCUMENTO_VINCULO_PERSONA];
  if (vinculoPeruano(nacionalidad)) tipos.push(DD_TIPOS_DOCUMENTO_VINCULO.RUC);
  else if (vinculoAdmiteEmpresa(tipoVinculoPersona)) tipos.push(DD_TIPOS_DOCUMENTO_VINCULO.RUT);
  return tipos;
}

/** Texto visible del tipo de documento ("RUT / No domiciliado" para RUT). */
export function etiquetaTipoDocumentoVinculo(tipoDocumento?: string | null): string {
  if (!tipoDocumento) return "";
  return DD_TIPO_DOCUMENTO_VINCULO_LABELS[tipoDocumento as DdTipoDocumentoVinculo] ?? tipoDocumento;
}

/**
 * Normaliza el tipo de documento del vínculo: empresa vinculada siempre RUC/RUT segun su
 * nacionalidad; RUC se conserva; RUT solo en un socio o accionista; personas con DNI,
 * carnet de extranjería o pasaporte.
 */
export function normalizarTipoDocumentoVinculo(
  tipoVinculoPersona: string | null | undefined,
  tipoDocumento: string | null | undefined,
  nacionalidad?: string | null,
): DdTipoDocumentoVinculo {
  if (esEmpresaVinculada(tipoVinculoPersona)) return tipoDocumentoEmpresaVinculada(nacionalidad);
  if (tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.RUC) return DD_TIPOS_DOCUMENTO_VINCULO.RUC;
  if (tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.RUT && vinculoAdmiteEmpresa(tipoVinculoPersona)) {
    return DD_TIPOS_DOCUMENTO_VINCULO.RUT;
  }
  if (tipoDocumento && (DD_TIPOS_DOCUMENTO_VINCULO_PERSONA as readonly string[]).includes(tipoDocumento)) {
    return tipoDocumento as DdTipoDocumentoVinculo;
  }
  return nacionalidad && !esPaisPeru(nacionalidad)
    ? DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE
    : DD_TIPOS_DOCUMENTO_VINCULO.DNI;
}

/** Solo DNI y RUC admiten consulta RENIEC/SUNAT. */
export function tipoDocumentoVinculoConConsulta(
  tipoVinculoPersona: string | null | undefined,
  tipoDocumento: string | null | undefined,
): "DNI" | "RUC" | null {
  const tipo = normalizarTipoDocumentoVinculo(tipoVinculoPersona, tipoDocumento);
  if (tipo === DD_TIPOS_DOCUMENTO_VINCULO.DNI) return "DNI";
  if (tipo === DD_TIPOS_DOCUMENTO_VINCULO.RUC) return "RUC";
  return null;
}

/**
 * El vinculo declarado es una empresa (en la matriz va como "Empresa vinculada" y se
 * evalua con las listas de empresa): la empresa vinculada, o un socio o accionista con
 * RUC 20 o RUT / No domiciliado. Un socio con RUC 10 es persona natural.
 */
export function esVinculoDeclaradoEmpresa(datos: {
  tipoVinculoPersona?: string | null;
  tipoDocumento?: string | null;
  documento?: string | null;
}): boolean {
  if (esEmpresaVinculada(datos.tipoVinculoPersona)) return true;
  if (!vinculoAdmiteEmpresa(datos.tipoVinculoPersona)) return false;
  if (datos.tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.RUT) return true;
  return datos.tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.RUC && esRucPersonaJuridica(datos.documento);
}

/**
 * Valida el tipo y el numero de documento del vinculo. Devuelve el mensaje de error o null.
 * La usan el formulario (paso 3) y el backend al guardar.
 */
export function validarDocumentoVinculo(datos: {
  tipoVinculoPersona?: string | null;
  tipoDocumento?: string | null;
  documento: string;
  nacionalidad?: string | null;
}): string | null {
  const documento = datos.documento.trim();
  const tipo = datos.tipoDocumento?.trim() || null;
  if (esEmpresaVinculada(datos.tipoVinculoPersona)) {
    const esperado = tipoDocumentoEmpresaVinculada(datos.nacionalidad);
    if (tipo && tipo !== esperado) {
      return `La empresa vinculada debe identificarse con ${etiquetaTipoDocumentoVinculo(esperado)}.`;
    }
  } else if (tipo === DD_TIPOS_DOCUMENTO_VINCULO.RUC && !vinculoPeruano(datos.nacionalidad)) {
    return "El RUC solo aplica a un vínculo de nacionalidad peruana.";
  } else if (tipo === DD_TIPOS_DOCUMENTO_VINCULO.RUT && !vinculoAdmiteEmpresa(datos.tipoVinculoPersona)) {
    return "RUT / No domiciliado solo aplica a una empresa extranjera declarada como socio o accionista o como empresa vinculada.";
  } else if (tipo === DD_TIPOS_DOCUMENTO_VINCULO.RUT && vinculoPeruano(datos.nacionalidad)) {
    return "Una empresa peruana se identifica con RUC; RUT / No domiciliado es para empresas extranjeras.";
  }
  if (tipo === DD_TIPOS_DOCUMENTO_VINCULO.RUC && !REGEX_RUC.test(documento)) {
    return "El RUC debe tener 11 dígitos.";
  }
  if (
    tipo === DD_TIPOS_DOCUMENTO_VINCULO.RUC &&
    esRucPersonaJuridica(documento) &&
    !esEmpresaVinculada(datos.tipoVinculoPersona) &&
    !vinculoAdmiteEmpresa(datos.tipoVinculoPersona)
  ) {
    return "Un RUC que empieza con 20 es de una empresa: declárela como socio o accionista o como empresa vinculada.";
  }
  if (tipo === DD_TIPOS_DOCUMENTO_VINCULO.DNI && !REGEX_DNI.test(documento)) {
    return "El DNI debe tener 8 dígitos.";
  }
  return null;
}

/**
 * Calcula la fecha de vigencia de una DD desde la decisión final de la relación
 * comercial (6 meses por defecto según el alcance V2).
 * Opera en UTC y ajusta el día al último del mes destino (ej. 31/01 + 1 mes = 28/02).
 */
export function calcularVigenciaHasta(
  fechaDecision: Date,
  meses: number = DD_VIGENCIA_MESES
): Date {
  const fecha = new Date(fechaDecision.getTime());
  const dia = fecha.getUTCDate();

  fecha.setUTCDate(1);
  fecha.setUTCMonth(fecha.getUTCMonth() + meses);

  const ultimoDiaMes = new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth() + 1, 0)
  ).getUTCDate();

  fecha.setUTCDate(Math.min(dia, ultimoDiaMes));
  return fecha;
}

/**
 * Una empresa queda bloqueada si alguna de sus relaciones comerciales terminó
 * como NO APTO (regla de bloqueo global del alcance V2).
 */
export function empresaBloqueadaPorRelaciones(
  resultados: ReadonlyArray<string | null | undefined>
): boolean {
  return resultados.some((resultado) => resultado === DD_MATRIZ_RESULTADOS_FINALES.NO_APTO);
}

/**
 * Resultado consolidado de la empresa a partir de sus relaciones comerciales.
 * Prioridad: NO APTO > EN REVISIÓN > DOCUMENTACIÓN OBSERVADA >
 * APTO CON OBSERVACIONES > APTO. Sin resultados devuelve null.
 */
export function calcularResultadoEmpresa(
  resultados: ReadonlyArray<string | null | undefined>
): string | null {
  const valores = resultados.filter((resultado): resultado is string => Boolean(resultado));
  if (valores.length === 0) return null;

  const prioridad = [
    DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
    DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
    DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
    DD_MATRIZ_RESULTADOS_FINALES.APTO_CON_OBSERVACIONES,
    DD_MATRIZ_RESULTADOS_FINALES.APTO,
  ];

  for (const estado of prioridad) {
    if (valores.includes(estado)) return estado;
  }
  return null;
}
