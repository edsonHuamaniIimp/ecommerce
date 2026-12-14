import {
  DD_ACTIVIDADES_ECONOMICAS,
  DD_ACTIVIDAD_OTRO,
  DD_DIAS_POR_VENCER,
  DD_DOCUMENTO_ESTADOS,
  DD_DOCUMENTOS,
  DD_DOCUMENTOS_REQUERIDOS,
  DD_ACCIONES_LEGAL,
  DD_ACCION_LEGAL_LABELS,
  DD_LEGAL_NO_APTO_LABEL,
  DD_ESTADOS,
  DD_ESTADOS_APTO_EMPRESA,
  DD_NOTIFICACION_COMUNICACIONES,
  DD_RUTAS,
  DD_REPUTACION_ESTADOS_PENDIENTES,
  DD_ESTADOS_EVALUACION,
  DD_MATRIZ_COMPLIANCE_CONFORME_LABEL,
  DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS,
  DD_MATRIZ_CONCLUSIONES_COMPLIANCE,
  DD_MATRIZ_RESULTADOS_FINALES,
  DD_MENSAJES,
  DD_OBSERVACION_ESTADOS,
  DD_ORIGENES,
  DD_PASO,
  DD_RESULTADOS,
  DD_PORCENTAJE_MAX,
  REGEX_DNI,
  REGEX_EMAIL,
  REGEX_NACIONALIDAD,
  REGEX_RUC,
  DD_ESTADO_SIN_INICIAR_LABEL,
  DD_REPUTACION_ESTADO_LABELS,
  DD_REPUTACION_RESULTADO_LABELS,
  DD_REPUTACION_SIN_RESULTADO_LABEL,
  DD_REPUTACION_ESTADOS,
  DD_REPUTACION_TIPOS,
  DD_REPUTACION_RESULTADOS,
  DD_REPUTACION_RESULTADO_A_ESTADO,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_VIGENCIA_MESES,
  DD_VINCULO_LABELS,
  DD_VINCULOS,
  PAIS_DEFAULT,
  PERMISSIONS,
  ROLES,
  SOLICITUDES_DD_APTITUD,
  type DdAccionLegal,
  type DdDocumentoTipo,
  type DdMatrizConclusionCompliance,
  type DdEstado,
  type DdEstadoEvaluacion,
  type DdReputacionEstado,
  type DdReputacionResultado,
  type DdReputacionTipo,
  type DdResultado,
  type SolicitudDdAptitud,
} from "@/lib/shared/constants";
import {
  esEmpresaVinculada,
  tipoDocumentoEmpresaVinculada,
  normalizarTipoDocumentoVinculo,
} from "./debida-diligencia-v2";
import { dateUtils } from "./date";
import { errorPaisEmpresa, paisFijadoPorDocumento } from "./documento-empresa";
import { paisDeTexto } from "./pais";

/** Resultado de vigencia calculado (no es un estado persistido). */
export const DD_VIGENCIAS = {
  VIGENTE: "vigente",
  POR_VENCER: "por_vencer",
  VENCIDA: "vencida",
  SIN_VIGENCIA: "sin_vigencia",
} as const;

export type DdVigencia = (typeof DD_VIGENCIAS)[keyof typeof DD_VIGENCIAS];

/** Estados en los que el cliente puede editar y reenviar el formulario. */
const ESTADOS_EDITABLES: DdEstado[] = [
  DD_ESTADOS.BORRADOR,
  DD_ESTADOS.PENDIENTE,
  DD_ESTADOS.OBSERVADA,
];

/** Utilidades puras del modulo Debida Diligencia (frontend y backend). */
export const ddUtils = {
  /** Etiquetas legibles de los vinculos comerciales seleccionados. */
  etiquetaVinculos(vinculos: string[] | null | undefined): string {
    return (vinculos ?? [])
      .map((vinculo) => DD_VINCULO_LABELS[vinculo] ?? vinculo)
      .join(", ");
  },

  /**
   * true si el cliente ya respondio a "Requiere DD reforzada": el expediente volvio a
   * revision legal conservando la decision `observar` del ciclo anterior.
   */
  subsanoObservacionLegal(
    estado: string | null | undefined,
    decisionLegal: string | null | undefined,
  ): boolean {
    return estado === DD_ESTADOS.EN_LEGAL && decisionLegal === DD_ACCIONES_LEGAL.OBSERVAR;
  },

  /** "No requiere DD reforzada" o "Conforme": Legal no tiene objecion (mismo efecto en Logistica). */
  legalSinObjecion(decisionLegal: string | null | undefined): boolean {
    return decisionLegal === DD_ACCIONES_LEGAL.APROBAR || decisionLegal === DD_ACCIONES_LEGAL.CONFORME;
  },

  /**
   * true mientras Legal no devuelva el expediente a Logistica: lo revisa (incluye "Observado"
   * pendiente de Gerencia) o espera la respuesta del cliente a "Requiere DD reforzada".
   */
  legalPendiente(
    estado: string | null | undefined,
    decisionLegal: string | null | undefined,
  ): boolean {
    return (
      estado === DD_ESTADOS.EN_LEGAL ||
      (estado === DD_ESTADOS.OBSERVADA && decisionLegal === DD_ACCIONES_LEGAL.OBSERVAR)
    );
  },

  /**
   * Motivo por el que la DD no puede quedar APTO (el APTO de la empresa aprueba el expediente)
   * o null si se permite. Se valida antes de guardar para no dejar la matriz a medias.
   */
  motivoAptoBloqueado(
    estado: string | null | undefined,
    decisionLegal: string | null | undefined,
  ): string | null {
    if (ddUtils.legalPendiente(estado, decisionLegal)) return DD_MENSAJES.APTO_LEGAL_PENDIENTE;
    if (estado === DD_ESTADOS.DOCUMENTACION_RECIBIDA) return DD_MENSAJES.REVISION_NO_INICIADA;
    if (!estado || !DD_ESTADOS_APTO_EMPRESA.includes(estado)) return DD_MENSAJES.APTO_ESTADO_NO_PERMITIDO;
    return null;
  },

  /** Texto de la campana de Comunicaciones para una derivacion (uno o varios expedientes). */
  mensajeDerivacionComunicaciones(
    expedientes: readonly { codigo: string; razonSocial: string; vinculos: readonly unknown[] }[],
  ): string {
    const total = expedientes.reduce((suma, expediente) => suma + expediente.vinculos.length, 0);
    const unico = expedientes.length === 1 ? expedientes[0] : undefined;
    if (unico) return `${unico.razonSocial} (${unico.codigo}): ${total} vínculo(s) por revisar.`;
    const maximo = DD_NOTIFICACION_COMUNICACIONES.MAX_CODIGOS_ALERTA;
    const codigos = expedientes.slice(0, maximo).map((expediente) => expediente.codigo).join(", ");
    const resto = expedientes.length - maximo;
    return `${total} vínculo(s) de ${expedientes.length} debidas diligencias por revisar: ${codigos}${resto > 0 ? ` y ${resto} más` : ""}.`;
  },

  /** true si el caso reputacional sigue en la bandeja de Comunicaciones (Por revisar o En analisis). */
  reputacionPendiente(estado: string): boolean {
    return (DD_REPUTACION_ESTADOS_PENDIENTES as readonly string[]).includes(estado);
  },

  /** Etiqueta del resultado que registro Comunicaciones (ACEPTADO, OBSERVADO...). */
  etiquetaResultadoReputacion(resultado: string | null | undefined): string {
    if (!resultado) return DD_REPUTACION_SIN_RESULTADO_LABEL;
    return DD_REPUTACION_RESULTADO_LABELS[resultado] ?? resultado;
  },

  /** Ruta de la DD en la matriz (fila de empresa) o la matriz general si aun no tiene fila. */
  rutaMatriz(matrizEmpresaId: string | null | undefined): string {
    return matrizEmpresaId ? `${DD_RUTAS.MATRIZ}/${matrizEmpresaId}` : DD_RUTAS.MATRIZ;
  },

  /** Campana a SIG: Comunicaciones cerro todos los vinculos derivados de la DD. */
  mensajeReputacionCompleta(datos: { codigo: string; razonSocial: string; vinculos: readonly unknown[] }): string {
    return `${datos.razonSocial} (${datos.codigo}): Comunicaciones cerró la revisión de ${datos.vinculos.length} vínculo(s). Registra la conclusión reputacional en la matriz.`;
  },

  /** Campana a SIG: Legal devolvio la DD o Gerencia la cerro NO APTO. */
  mensajeLegalResuelto(datos: { codigo: string; razonSocial: string; decision: string; gerencia: boolean; noApto: boolean }): string {
    if (datos.noApto) {
      return `${datos.razonSocial} (${datos.codigo}): Gerencia declaró NO APTO la debida diligencia. La DD quedó cerrada.`;
    }
    return `${datos.razonSocial} (${datos.codigo}): ${datos.gerencia ? "Gerencia" : "Legal"} registró ${datos.decision} y la devolvió a SIG. Registra la decisión final en la matriz.`;
  },

  /** true si Legal marco el expediente "Observado" y espera la decision de Gerencia. */
  pendienteGerencia(
    estado: string | null | undefined,
    decisionLegal: string | null | undefined,
  ): boolean {
    return estado === DD_ESTADOS.EN_LEGAL && decisionLegal === DD_ACCIONES_LEGAL.RECHAZAR;
  },

  /**
   * Decisiones que Legal puede registrar segun la etapa del expediente:
   * - Observado (pendiente de Gerencia): Conforme o NO APTO (`rechazar` con `gerencia`).
   * - El cliente respondio a "Requiere DD reforzada": Conforme, Requiere DD reforzada u Observado.
   * - Primera revision: No requiere DD reforzada, Requiere DD reforzada u Observado.
   */
  decisionesLegalDisponibles(
    estado: string | null | undefined,
    decisionLegal: string | null | undefined,
  ): DdAccionLegal[] {
    if (estado !== DD_ESTADOS.EN_LEGAL) return [];
    if (decisionLegal === DD_ACCIONES_LEGAL.RECHAZAR) {
      return [DD_ACCIONES_LEGAL.CONFORME, DD_ACCIONES_LEGAL.RECHAZAR];
    }
    if (decisionLegal === DD_ACCIONES_LEGAL.OBSERVAR) {
      return [DD_ACCIONES_LEGAL.CONFORME, DD_ACCIONES_LEGAL.OBSERVAR, DD_ACCIONES_LEGAL.RECHAZAR];
    }
    return [DD_ACCIONES_LEGAL.APROBAR, DD_ACCIONES_LEGAL.OBSERVAR, DD_ACCIONES_LEGAL.RECHAZAR];
  },

  /**
   * Titulo de la decision de Legal: "Observado" cerrado por Gerencia se muestra NO APTO
   * (tambien el rechazo de Legal anterior a este cambio). null si Legal no decidio.
   */
  etiquetaDecisionLegal(
    decisionLegal: string | null | undefined,
    estado: string | null | undefined,
  ): string | null {
    if (!decisionLegal) return null;
    if (decisionLegal === DD_ACCIONES_LEGAL.RECHAZAR && estado === DD_ESTADOS.RECHAZADA) {
      return DD_LEGAL_NO_APTO_LABEL;
    }
    return DD_ACCION_LEGAL_LABELS[decisionLegal as DdAccionLegal] ?? decisionLegal;
  },

  /**
   * Titulos de Compliance (Legal) en la matriz. Los valores no cambian: ACEPTADO se titula
   * CONFORME cuando la decision de Legal fue "Conforme".
   */
  etiquetasComplianceMatriz(
    decisionLegal: string | null | undefined,
  ): Record<DdMatrizConclusionCompliance, string> {
    return decisionLegal === DD_ACCIONES_LEGAL.CONFORME
      ? {
          ...DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS,
          [DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO]: DD_MATRIZ_COMPLIANCE_CONFORME_LABEL,
        }
      : DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS;
  },

  /** Legal, Logistica y administradores leen el comentario interno de Legal; el cliente no. */
  veComentarioInternoLegal(roles: readonly string[], permissions: readonly string[]): boolean {
    return (
      roles.includes(ROLES.ADMIN) ||
      permissions.includes(PERMISSIONS.DD_LEGAL) ||
      permissions.includes(PERMISSIONS.DD_REVISION)
    );
  },

  /**
   * Pasos del wizard a los que el cliente puede saltar desde el stepper: el actual,
   * los completados y todos los ya visitados (para volver sin repetir "Continuar").
   * En subsanacion el expediente ya esta completo, por lo que todos son navegables.
   */
  pasosNavegables(params: {
    actual: number;
    completados: number[];
    pasoMaximo: number;
    totalPasos: number;
    modoSubsanacion: boolean;
  }): number[] {
    const visitados = Array.from({ length: params.totalPasos }, (_, indice) => indice + 1).filter(
      (numero) => params.modoSubsanacion || numero <= params.pasoMaximo,
    );
    return [...new Set([params.actual, ...params.completados, ...visitados])].sort((a, b) => a - b);
  },

  /** true si el expediente admite edicion del cliente. */
  puedeEditar(estado: string | null | undefined): boolean {
    return !estado || ESTADOS_EDITABLES.includes(estado as DdEstado);
  },

  /**
   * DD cerrada por SIN RESPUESTA (desde la matriz o por el cierre automatico): el expediente queda
   * rechazado, pero para el cliente no es un NO APTO sino un cierre por no responder a tiempo.
   */
  cerradaSinRespuesta(estado: string | null | undefined, resultadoFinalMatriz: string | null | undefined): boolean {
    return estado === DD_ESTADOS.RECHAZADA && resultadoFinalMatriz === DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA;
  },

  /**
   * Igual que `cerradaSinRespuesta`, para listados que no traen la matriz: ambos cierres SIN RESPUESTA
   * (matriz y cierre automatico) dejan como motivo de rechazo `DD_MENSAJES.CIERRE_SIN_RESPUESTA`.
   */
  cerradaSinRespuestaPorMotivo(estado: string | null | undefined, motivoRechazo: string | null | undefined): boolean {
    return estado === DD_ESTADOS.RECHAZADA && motivoRechazo === DD_MENSAJES.CIERRE_SIN_RESPUESTA;
  },

  /**
   * DOCUMENTACIÓN OBSERVADA devuelve la DD al cliente: solo se registra si la empresa tiene una
   * cuenta activa para ingresar al sistema (sin ella no ve ni subsana las observaciones).
   * Sin el dato (`cuentaActiva` undefined) no se puede confirmar la cuenta y tampoco se observa.
   */
  puedeObservarse(empresa: { cuentaActiva?: boolean } | null | undefined): boolean {
    return empresa?.cuentaActiva === true;
  },

  /** Validacion del paso 1: consentimientos obligatorios. */
  validarConsentimientos(datos: { aceptaDatos: boolean; aceptaVerificacion: boolean }): string | null {
    if (!datos.aceptaDatos) return DD_MENSAJES.CONSENT_DATOS;
    if (!datos.aceptaVerificacion) return DD_MENSAJES.CONSENT_VERIFICACION;
    return null;
  },

  /** Validacion del paso 2: datos de la empresa. */
  validarEmpresa(datos: {
    /** RUC/documento de la empresa: con RUC peruano el pais de constitucion es Peru. */
    documentoEmpresa: string;
    tipoRelacionComercial: string[];
    tipoRelacionComercialOtro?: string;
    actividadEconomica: string;
    actividadEconomicaOtro: string;
    paisConstitucion: string;
    sitioWeb: string;
    emailRepresentante: string;
  }): string | null {
    if (datos.tipoRelacionComercial.length === 0) return "Seleccione al menos un tipo de relación comercial con el IIMP.";
    if (
      datos.tipoRelacionComercial.includes(DD_VINCULOS.OTRO) &&
      !datos.tipoRelacionComercialOtro?.trim()
    ) {
      return "Indique el detalle del vínculo comercial Otro.";
    }
    if (!datos.actividadEconomica) return "Seleccione la actividad económica principal.";
    if (!DD_ACTIVIDADES_ECONOMICAS.includes(datos.actividadEconomica as never)) {
      return "Seleccione una actividad económica válida del catálogo.";
    }
    if (datos.actividadEconomica === DD_ACTIVIDAD_OTRO && !datos.actividadEconomicaOtro.trim()) {
      return DD_MENSAJES.ACTIVIDAD_OTRO;
    }
    const errorPais = errorPaisEmpresa(datos.documentoEmpresa, datos.paisConstitucion);
    if (errorPais) return errorPais;
    if (!datos.sitioWeb.trim()) return "Ingrese el sitio web de la empresa.";
    if (!REGEX_EMAIL.test(datos.emailRepresentante.trim())) {
      return "Ingrese un correo válido para el representante legal.";
    }
    return null;
  },

  /**
   * Pais de constitucion (ISO) con el que abre el formulario de DD:
   * - RUC peruano: Peru, fijo.
   * - Sin RUC peruano: el del expediente; nunca Peru (antes el campo venia con Peru por
   *   defecto y algunas extranjeras lo dejaron asi). No se toma el pais de origen de la ficha
   *   de la empresa: es otro dato.
   */
  paisConstitucionInicial(datos: {
    documentoEmpresa: string | null | undefined;
    paisConstitucion: string | null | undefined;
  }): string {
    const fijo = paisFijadoPorDocumento(datos.documentoEmpresa);
    if (fijo) return fijo;
    const iso = paisDeTexto(datos.paisConstitucion);
    return iso && iso !== PAIS_DEFAULT ? iso : "";
  },

  /**
   * Pais de constitucion que se guarda: Peru con RUC peruano; si no, el codigo ISO
   * reconocido o el texto tal cual (la validacion de envio exige un pais valido).
   */
  paisConstitucionGuardado(documentoEmpresa: string | null | undefined, valor: string | null | undefined): string | null {
    return paisFijadoPorDocumento(documentoEmpresa) ?? paisDeTexto(valor) ?? (valor?.trim() || null);
  },

  /** Compara documentos ignorando espacios, guiones y mayusculas. */
  mismoDocumento(a: string | null | undefined, b: string | null | undefined): boolean {
    const normalizar = (valor?: string | null) => (valor ?? "").replace(/[s-]/g, "").toUpperCase();
    const x = normalizar(a);
    return x.length > 0 && x === normalizar(b);
  },

  /** Validacion del paso 3: representante y beneficiarios. */
  validarRepresentante(datos: {
    representanteNombre: string;
    representanteDocumento: string;
    representanteNacionalidad: string;
    beneficiarios: {
      nombre: string;
      documento: string;
      tipoDocumento?: string;
      nacionalidad: string;
      porcentaje: string;
      tipoVinculoPersona?: string;
    }[];
  }): string | null {
    if (!datos.representanteNombre.trim()) return "Ingrese el nombre del representante legal.";
    if (!datos.representanteDocumento.trim()) return "Ingrese el documento del representante legal.";
    if (!datos.representanteNacionalidad.trim()) return "Ingrese la nacionalidad del representante legal.";
    if (!REGEX_NACIONALIDAD.test(datos.representanteNacionalidad.trim())) {
      return "Ingrese una nacionalidad válida para el representante legal.";
    }
    for (const [indice, beneficiario] of datos.beneficiarios.entries()) {
      if (!beneficiario.tipoVinculoPersona?.trim()) {
        return `Seleccione el tipo de vínculo del beneficiario ${indice + 1}.`;
      }
      if (
        !beneficiario.nombre.trim() ||
        !beneficiario.documento.trim() ||
        !beneficiario.tipoDocumento?.trim() ||
        !beneficiario.nacionalidad.trim()
      ) {
        return `Complete los datos del beneficiario ${indice + 1}.`;
      }
      if (!REGEX_NACIONALIDAD.test(beneficiario.nacionalidad.trim())) {
        return `Ingrese una nacionalidad válida para el beneficiario ${indice + 1}.`;
      }
      if (ddUtils.mismoDocumento(beneficiario.documento, datos.representanteDocumento)) {
        return `El documento del vínculo ${indice + 1} ya está mencionado como representante legal principal.`;
      }
      const tipoDocumento =
        beneficiario.tipoDocumento?.trim() ||
        normalizarTipoDocumentoVinculo(
          beneficiario.tipoVinculoPersona,
          null,
          beneficiario.nacionalidad,
        );
      const empresaVinculada = esEmpresaVinculada(beneficiario.tipoVinculoPersona);
      if (empresaVinculada) {
        const esperado = tipoDocumentoEmpresaVinculada(beneficiario.nacionalidad);
        if (tipoDocumento !== esperado) {
          return `La empresa vinculada ${indice + 1} debe identificarse con ${esperado}.`;
        }
      }
      if (!empresaVinculada && tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.RUC) {
        return `El RUC solo aplica a una empresa vinculada (${indice + 1}).`;
      }
      if (tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.DNI && !REGEX_DNI.test(beneficiario.documento.trim())) {
        return `El DNI del beneficiario ${indice + 1} debe tener 8 dígitos.`;
      }
      if (tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.RUC && !REGEX_RUC.test(beneficiario.documento.trim())) {
        return `El RUC de la empresa vinculada ${indice + 1} debe tener 11 dígitos.`;
      }
      const porcentaje = beneficiario.porcentaje.trim() ? Number(beneficiario.porcentaje) : 0;
      if (Number.isNaN(porcentaje) || porcentaje < 0 || porcentaje > DD_PORCENTAJE_MAX) {
        return `El porcentaje del beneficiario ${indice + 1} debe estar entre 0% y ${DD_PORCENTAJE_MAX}%.`;
      }
    }
    return null;
  },

  /** Validacion del paso 4: documentos obligatorios y declaracion jurada. */
  validarDocumentos(datos: {
    documentos: { tipo: string; url: string; estado?: string }[];
    declaraVerdad: boolean;
    requiereDeclaracionVigencia?: boolean;
  }): string | null {
    const faltantes = ddUtils.documentosFaltantes(datos.documentos);
    if (faltantes.includes(DD_DOCUMENTOS.DECLARACION_JURADA)) {
      return DD_MENSAJES.DECLARACION_JURADA_OBLIGATORIA;
    }
    if (faltantes.length > 0) {
      const titulos = faltantes
        .map((tipo) => DD_DOCUMENTOS_REQUERIDOS.find((documento) => documento.tipo === tipo)?.titulo ?? tipo)
        .join(", ");
      return `Faltan documentos obligatorios: ${titulos}.`;
    }
    if (
      datos.requiereDeclaracionVigencia &&
      !datos.documentos.some(
        (documento) => documento.tipo === DD_DOCUMENTOS.DECLARACION_VIGENCIA,
      )
    ) {
      return DD_MENSAJES.DECLARACION_VIGENCIA_OBLIGATORIA;
    }
    if (datos.documentos.some((documento) => documento.estado === DD_DOCUMENTO_ESTADOS.OBSERVADO)) {
      return "Sube una nueva versión de los documentos observados antes de enviar.";
    }
    if (!datos.declaraVerdad) {
      return DD_MENSAJES.DECLARACION_VERACIDAD;
    }
    return null;
  },

  /** Suma la vigencia (por defecto 6 meses) a una fecha. */
  sumarMeses(fecha: Date, meses: number = DD_VIGENCIA_MESES): Date {
    return dateUtils.addMonths(fecha, meses);
  },

  /**
   * Fecha de cese efectiva de una DD aprobada. La vigencia siempre cuenta
   * desde la aprobacion; si no hay fecha guardada se deriva de `fechaAprobacion`.
   */
  fechaVencimientoEfectiva(
    estado: string,
    fechaVencimiento: Date | string | null | undefined,
    fechaAprobacion: Date | string | null | undefined,
  ): Date | null {
    if (estado !== DD_ESTADOS.APROBADA) return null;
    if (fechaVencimiento && dateUtils.isValid(fechaVencimiento)) {
      return new Date(fechaVencimiento);
    }
    if (fechaAprobacion && dateUtils.isValid(fechaAprobacion)) {
      return ddUtils.sumarMeses(new Date(fechaAprobacion));
    }
    return null;
  },

  /** Vigencia de una DD aprobada: vigente, por vencer (30 dias) o vencida. */
  estadoVigencia(
    estado: string,
    fechaVencimiento: Date | string | null | undefined,
    ahora: Date = dateUtils.now(),
    fechaAprobacion?: Date | string | null,
  ): DdVigencia {
    if (estado !== DD_ESTADOS.APROBADA) return DD_VIGENCIAS.SIN_VIGENCIA;
    const vence = ddUtils.fechaVencimientoEfectiva(estado, fechaVencimiento, fechaAprobacion);
    if (!vence) return DD_VIGENCIAS.VENCIDA;
    if (!dateUtils.isBefore(ahora, vence)) return DD_VIGENCIAS.VENCIDA;
    const dias = dateUtils.diffInDays(ahora, vence) ?? 0;
    return dias <= DD_DIAS_POR_VENCER ? DD_VIGENCIAS.POR_VENCER : DD_VIGENCIAS.VIGENTE;
  },

  /** Resultado institucional de la evaluacion. */
  resultadoEvaluacion(estado: string, observacionesAbiertas = 0): DdResultado {
    if (estado === DD_ESTADOS.APROBADA) {
      return observacionesAbiertas > 0
        ? DD_RESULTADOS.APTO_CON_OBSERVACIONES
        : DD_RESULTADOS.APTO;
    }
    if (estado === DD_ESTADOS.RECHAZADA) return DD_RESULTADOS.NO_APTO;
    return DD_RESULTADOS.PENDIENTE;
  },

  /** Vigencia institucional de una evaluacion concluida. */
  estadoEvaluacion(
    estado: string,
    fechaVencimiento: Date | string | null | undefined,
    ahora: Date = dateUtils.now(),
    fechaAprobacion?: Date | string | null,
  ): DdEstadoEvaluacion | null {
    if (estado === DD_ESTADOS.APROBADA) {
      return ddUtils.estadoVigencia(estado, fechaVencimiento, ahora, fechaAprobacion) ===
        DD_VIGENCIAS.VENCIDA
        ? DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION
        : DD_ESTADOS_EVALUACION.VIGENTE;
    }
    if (estado === DD_ESTADOS.OBSERVADA || estado === DD_ESTADOS.RECHAZADA) {
      return DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION;
    }
    return null;
  },

  /** Vigencia de una evaluacion externa (APTO / APTO CON OBSERVACIONES). */
  estadoEvaluacionExterna(
    resultado: DdResultado,
    fechaVencimiento: Date | string | null | undefined,
    ahora: Date = dateUtils.now(),
  ): DdEstadoEvaluacion | null {
    if (
      resultado !== DD_RESULTADOS.APTO &&
      resultado !== DD_RESULTADOS.APTO_CON_OBSERVACIONES
    ) {
      return null;
    }
    if (!fechaVencimiento || !dateUtils.isValid(fechaVencimiento)) {
      return DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION;
    }
    return dateUtils.isBefore(ahora, fechaVencimiento)
      ? DD_ESTADOS_EVALUACION.VIGENTE
      : DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION;
  },

  /** Dias restantes de vigencia (0 si ya vencio; null si no esta aprobada). */
  diasVigenciaRestantes(
    estado: string,
    fechaVencimiento: Date | string | null | undefined,
    ahora: Date = dateUtils.now(),
    fechaAprobacion?: Date | string | null,
  ): number | null {
    if (estado !== DD_ESTADOS.APROBADA) return null;
    const vence = ddUtils.fechaVencimientoEfectiva(estado, fechaVencimiento, fechaAprobacion);
    if (!vence) return 0;
    return Math.max(0, dateUtils.diffInDays(ahora, vence) ?? 0);
  },

  /** Alcance habilitado segun el resultado. */
  alcanceResultado(resultado: DdResultado): string | null {
    if (resultado === DD_RESULTADOS.APTO) return "general";
    if (resultado === DD_RESULTADOS.APTO_CON_OBSERVACIONES) return "vinculo_especifico";
    return null;
  },

  /** Estado del documento de declaracion de vigencia (null si aun no existe). */
  estadoDeclaracionVigencia(
    documentos: { tipo: string; estado: string }[] | null | undefined,
  ): string | null {
    return (
      documentos?.find((documento) => documento.tipo === DD_DOCUMENTOS.DECLARACION_VIGENCIA)
        ?.estado ?? null
    );
  },

  /** La DD aprobada/vigente requiere validar su declaracion de vigencia. */
  requiereRevalidacionDeclaracion(
    expediente: {
      eventoId: string;
      estado: string;
      origen: string;
      fechaAprobacion: Date | string | null;
      fechaVencimiento: Date | string | null;
      documentos: { tipo: string; estado: string }[];
    },
    eventoActivoId?: string,
    ahora: Date = dateUtils.now(),
  ): boolean {
    if (!eventoActivoId || expediente.eventoId === eventoActivoId) return false;
    if (expediente.origen !== DD_ORIGENES.IMPORTADO) return false;
    if (expediente.estado !== DD_ESTADOS.APROBADA) return false;
    if (
      ddUtils.estadoVigencia(
        expediente.estado,
        expediente.fechaVencimiento,
        ahora,
        expediente.fechaAprobacion,
      ) === DD_VIGENCIAS.VENCIDA
    ) {
      return false;
    }
    return (
      ddUtils.estadoDeclaracionVigencia(expediente.documentos) !==
      DD_DOCUMENTO_ESTADOS.APROBADO
    );
  },

  /** El cliente puede subir la declaracion cuando falta o quedo observada. */
  puedeCargarDeclaracionVigencia(
    expediente: {
      eventoId: string;
      estado: string;
      origen: string;
      fechaAprobacion: Date | string | null;
      fechaVencimiento: Date | string | null;
      documentos: { tipo: string; estado: string }[];
    },
    eventoActivoId?: string,
  ): boolean {
    if (!ddUtils.requiereRevalidacionDeclaracion(expediente, eventoActivoId)) return false;
    const estado = ddUtils.estadoDeclaracionVigencia(expediente.documentos);
    return estado === null || estado === DD_DOCUMENTO_ESTADOS.OBSERVADO;
  },

  /** true si la evaluacion permite contratar en el evento consultado. */
  aptoParaContratar(
    resultado: DdResultado,
    estadoEvaluacion: DdEstadoEvaluacion | null,
    declaraVerdad: boolean,
    esImportado = false,
  ): boolean {
    return (
      (declaraVerdad || esImportado) &&
      estadoEvaluacion === DD_ESTADOS_EVALUACION.VIGENTE &&
      (resultado === DD_RESULTADOS.APTO ||
        resultado === DD_RESULTADOS.APTO_CON_OBSERVACIONES)
    );
  },

  /** Tipos de documento que faltan cargar. */
  documentosFaltantes(documentos: { tipo: string }[]): DdDocumentoTipo[] {
    const cargados = new Set(documentos.map((d) => d.tipo));
    return DD_DOCUMENTOS_REQUERIDOS.map((d) => d.tipo).filter((tipo) => !cargados.has(tipo));
  },

  /**
   * Agrupa observaciones que comparten área y comentario. La observación por
   * documento se conserva para la subsanación; la UI muestra el comentario una vez.
   */
  agruparObservacionesPorComentario(
    observaciones: readonly {
      id: string;
      area: string;
      texto: string;
      createdAt: Date | string;
      documentoTipo?: string | null;
      vinculoNombre?: string | null;
    }[],
  ): {
    id: string;
    area: string;
    texto: string;
    createdAt: Date | string;
    documentos: string[];
    vinculos: string[];
  }[] {
    const grupos = new Map<string, {
      id: string;
      area: string;
      texto: string;
      createdAt: Date | string;
      documentos: Set<string>;
      vinculos: Set<string>;
    }>();
    for (const observacion of observaciones) {
      const clave = `${observacion.area}::${observacion.texto.trim()}`;
      const grupo = grupos.get(clave);
      if (grupo) {
        if (observacion.documentoTipo) grupo.documentos.add(observacion.documentoTipo);
        if (observacion.vinculoNombre) grupo.vinculos.add(observacion.vinculoNombre);
        continue;
      }
      grupos.set(clave, {
        id: observacion.id,
        area: observacion.area,
        texto: observacion.texto,
        createdAt: observacion.createdAt,
        documentos: new Set(observacion.documentoTipo ? [observacion.documentoTipo] : []),
        vinculos: new Set(observacion.vinculoNombre ? [observacion.vinculoNombre] : []),
      });
    }
    return [...grupos.values()].map((grupo) => ({
      ...grupo,
      documentos: [...grupo.documentos],
      vinculos: [...grupo.vinculos],
    }));
  },

  /** Errores que impiden enviar el expediente a revision. */
  erroresDeEnvio(expediente: {
    /** Empresa del expediente: con RUC peruano el pais de constitucion es Peru. */
    empresa?: { ruc: string } | null;
    aceptaDatos: boolean;
    aceptaVerificacion: boolean;
    declaraVerdad: boolean;
    tipoRelacionComercial: string[];
    tipoRelacionComercialOtro?: string | null;
    actividadEconomica: string | null;
    actividadEconomicaOtro: string | null;
    paisConstitucion: string | null;
    sitioWeb: string | null;
    emailRepresentante: string | null;
    representanteNombre: string | null;
    representanteTipoDocumento: string | null;
    representanteDocumento: string | null;
    representanteNacionalidad: string | null;
    beneficiarios?: { nacionalidad: string }[];
    documentos: { tipo: string; estado?: string }[];
  }): string[] {
    const errores: string[] = [];
    if (!expediente.aceptaDatos) errores.push(DD_MENSAJES.CONSENT_DATOS);
    if (!expediente.aceptaVerificacion) errores.push(DD_MENSAJES.CONSENT_VERIFICACION);
    if (!expediente.declaraVerdad) errores.push(DD_MENSAJES.DECLARACION_VERACIDAD);
    if (expediente.tipoRelacionComercial.length === 0) {
      errores.push("Seleccione al menos un tipo de relación comercial con el IIMP.");
    }
    if (
      expediente.tipoRelacionComercial.includes(DD_VINCULOS.OTRO) &&
      !expediente.tipoRelacionComercialOtro?.trim()
    ) {
      errores.push("Indique el detalle del vínculo comercial Otro.");
    }
    if (!expediente.actividadEconomica) errores.push("Seleccione la actividad económica principal.");
    if (
      expediente.actividadEconomica &&
      !DD_ACTIVIDADES_ECONOMICAS.includes(expediente.actividadEconomica as never)
    ) {
      errores.push("Seleccione una actividad económica válida del catálogo.");
    }
    if (expediente.actividadEconomica === DD_ACTIVIDAD_OTRO && !expediente.actividadEconomicaOtro?.trim()) {
      errores.push(DD_MENSAJES.ACTIVIDAD_OTRO);
    }
    if (expediente.empresa) {
      const errorPais = errorPaisEmpresa(expediente.empresa.ruc, expediente.paisConstitucion);
      if (errorPais) errores.push(errorPais);
    } else if (!expediente.paisConstitucion?.trim()) {
      errores.push("Ingrese el país de constitución de la empresa.");
    }
    if (!expediente.sitioWeb?.trim()) errores.push("Ingrese el sitio web de la empresa.");
    if (!expediente.emailRepresentante?.trim() || !REGEX_EMAIL.test(expediente.emailRepresentante)) {
      errores.push("Ingrese un correo válido para el representante legal.");
    }
    if (!expediente.representanteNombre?.trim()) errores.push("Ingrese el nombre del representante legal.");
    if (!expediente.representanteTipoDocumento?.trim()) {
      errores.push("Seleccione el tipo de documento del representante legal.");
    }
    if (!expediente.representanteDocumento?.trim()) {
      errores.push("Ingrese el número de documento del representante legal.");
    }
    if (!expediente.representanteNacionalidad?.trim()) {
      errores.push("Ingrese la nacionalidad del representante legal.");
    } else if (!REGEX_NACIONALIDAD.test(expediente.representanteNacionalidad.trim())) {
      errores.push("Ingrese una nacionalidad válida para el representante legal.");
    }
    for (const [indice, beneficiario] of (expediente.beneficiarios ?? []).entries()) {
      if (!REGEX_NACIONALIDAD.test(beneficiario.nacionalidad.trim())) {
        errores.push(`Ingrese una nacionalidad válida para el beneficiario ${indice + 1}.`);
      }
    }
    const faltantes = ddUtils.documentosFaltantes(expediente.documentos);
    if (faltantes.includes(DD_DOCUMENTOS.DECLARACION_JURADA)) {
      errores.push(DD_MENSAJES.DECLARACION_JURADA_OBLIGATORIA);
    }
    const otrosFaltantes = faltantes.filter(
      (tipo) => tipo !== DD_DOCUMENTOS.DECLARACION_JURADA,
    );
    if (otrosFaltantes.length > 0) {
      const titulos = otrosFaltantes
        .map((tipo) => DD_DOCUMENTOS_REQUERIDOS.find((d) => d.tipo === tipo)?.titulo ?? tipo)
        .join(", ");
      errores.push(`Faltan documentos obligatorios: ${titulos}.`);
    }
    const observados = expediente.documentos.filter(
      (d) => d.estado === DD_DOCUMENTO_ESTADOS.OBSERVADO,
    );
    if (observados.length > 0) errores.push("Reemplace los documentos observados antes de reenviar.");
    return errores;
  },

  /** Nombres a evaluar por Comunicaciones (empresa, representante y beneficiarios). */
  nombresARevisar(expediente: {
    empresa: { razonSocial: string };
    representanteNombre: string | null;
    beneficiarios: { nombre: string }[];
  }): string[] {
    const nombres = [
      expediente.empresa.razonSocial,
      expediente.representanteNombre,
      ...expediente.beneficiarios.map((b) => b.nombre),
    ]
      .map((nombre) => nombre?.trim() ?? "")
      .filter((nombre) => nombre.length > 0);
    return [...new Set(nombres)];
  },

  /** Roles a los que pertenece un nombre derivado. */
  rolesNombreARevisar(
    expediente: {
      empresa: { razonSocial: string };
      representanteNombre: string | null;
      beneficiarios: { nombre: string }[];
    },
    nombre: string,
  ): DdReputacionTipo[] {
    const buscado = nombre.trim();
    const roles: DdReputacionTipo[] = [];
    if (buscado === expediente.empresa.razonSocial.trim()) {
      roles.push(DD_REPUTACION_TIPOS.EMPRESA);
    }
    if (expediente.representanteNombre?.trim() === buscado) {
      roles.push(DD_REPUTACION_TIPOS.REPRESENTANTE);
    }
    if (expediente.beneficiarios.some((b) => b.nombre.trim() === buscado)) {
      roles.push(DD_REPUTACION_TIPOS.BENEFICIARIO);
    }
    return roles.length > 0 ? roles : [DD_REPUTACION_TIPOS.NOMBRE];
  },

  /** Nacionalidad del representante o beneficiario detras de un nombre derivado. */
  nacionalidadNombreARevisar(
    expediente: {
      representanteNombre: string | null;
      representanteNacionalidad?: string | null;
      beneficiarios: { nombre: string; nacionalidad: string }[];
    },
    nombre: string,
  ): string | null {
    const buscado = nombre.trim();
    if (expediente.representanteNombre?.trim() === buscado) {
      return expediente.representanteNacionalidad?.trim() || null;
    }
    return (
      expediente.beneficiarios.find((beneficiario) => beneficiario.nombre.trim() === buscado)
        ?.nacionalidad.trim() || null
    );
  },

  /** Normaliza resultados legacy de Comunicaciones a los terminos de la matriz. */
  normalizarResultadoReputacion(
    resultado: string | null | undefined,
  ): DdReputacionResultado | null {
    if (!resultado) return null;
    if (
      resultado === DD_REPUTACION_RESULTADOS.SIN_HALLAZGOS ||
      resultado === DD_REPUTACION_RESULTADOS.SIN_OBSERVACIONES
    ) {
      return DD_REPUTACION_RESULTADOS.ACEPTADO;
    }
    if (
      resultado === DD_REPUTACION_RESULTADOS.CON_HALLAZGOS ||
      resultado === DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA
    ) {
      return DD_REPUTACION_RESULTADOS.OBSERVADO;
    }
    if (resultado === DD_REPUTACION_RESULTADOS.REQUIERE_INFORMACION) {
      return DD_REPUTACION_RESULTADOS.EN_REVISION;
    }
    return Object.values(DD_REPUTACION_RESULTADOS).includes(resultado as DdReputacionResultado)
      ? (resultado as DdReputacionResultado)
      : null;
  },

  /** Estado persistido de un caso reputacional segun el resultado elegido. */
  estadoReputacion(resultado: string, cerrar: boolean): DdReputacionEstado | undefined {
    return cerrar
      ? DD_REPUTACION_ESTADOS.CERRADA
      : DD_REPUTACION_RESULTADO_A_ESTADO[resultado as DdReputacionResultado];
  },

  /** Etiqueta legible de un estado de reputacion. */
  etiquetaReputacion(estado: string): string {
    return DD_REPUTACION_ESTADO_LABELS[estado] ?? estado;
  },

  /** Etiqueta para empresas sin expediente. */
  etiquetaSinIniciar(): string {
    return DD_ESTADO_SIN_INICIAR_LABEL;
  },

  /**
   * Observaciones que el cliente aun debe corregir: abiertas y, si son de un documento,
   * solo mientras ese documento no este aprobado. Incluye las de vinculos (representante,
   * socio o vinculo faltante), que no tienen documento.
   */
  observacionesAbiertasCliente<T extends { estado: string; documentoTipo?: string | null }>(
    observaciones: readonly T[],
    documentos: readonly { tipo: string; estado: string }[],
  ): T[] {
    return observaciones.filter((observacion) => {
      if (observacion.estado !== DD_OBSERVACION_ESTADOS.ABIERTA) return false;
      if (!observacion.documentoTipo) return true;
      const documento = documentos.find((item) => item.tipo === observacion.documentoTipo);
      return documento?.estado !== DD_DOCUMENTO_ESTADOS.APROBADO;
    });
  },

  /**
   * Pasos del formulario donde el cliente corrige lo observado: los vinculos en
   * "Representante y vinculos" y los documentos (o documentos marcados como observados) en
   * "Documentos". Una observacion general sin documento ni vinculo no apunta a un paso.
   */
  pasosConObservacion(
    observacionesAbiertas: readonly { documentoTipo?: string | null; vinculoTipo?: string | null }[],
    documentosObservados = 0,
  ): number[] {
    const pasos = new Set<number>();
    for (const observacion of observacionesAbiertas) {
      if (observacion.vinculoTipo) pasos.add(DD_PASO.VINCULOS);
      else if (observacion.documentoTipo) pasos.add(DD_PASO.DOCUMENTOS);
    }
    if (documentosObservados > 0) pasos.add(DD_PASO.DOCUMENTOS);
    return [...pasos].sort((a, b) => a - b);
  },

  /**
   * Paso con el que abre el formulario. En subsanacion va al primer paso con algo que corregir
   * (vinculos antes que documentos); sin pasos señalados, a Documentos como antes. Si no hay
   * subsanacion, empieza en el paso 1.
   */
  pasoInicialFormulario(params: { enSubsanacion: boolean; pasosConObservacion: readonly number[] }): number {
    if (!params.enSubsanacion) return DD_PASO.CONSENTIMIENTOS;
    return params.pasosConObservacion[0] ?? DD_PASO.DOCUMENTOS;
  },

  /**
   * Aptitud que ve la bandeja de solicitudes: APTO solo si la empresa puede contratar
   * (misma regla que desbloquea la revision). Sin evaluacion (error o sin DD) = NO APTO.
   */
  aptitudSolicitud(ddEstado: { aptoParaContratar?: boolean } | null | undefined): SolicitudDdAptitud {
    return ddEstado?.aptoParaContratar === true
      ? SOLICITUDES_DD_APTITUD.APTO
      : SOLICITUDES_DD_APTITUD.NO_APTO;
  },
};

