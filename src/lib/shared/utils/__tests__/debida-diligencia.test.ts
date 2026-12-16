import { describe, expect, it } from "vitest";
import {
  EMPRESA_PAIS_MENSAJES,
  DD_ACCION_LEGAL_LABELS,
  DD_ACCIONES_LEGAL,
  DD_DOCUMENTO_ESTADOS,
  DD_DOCUMENTOS,
  DD_DOCUMENTOS_REQUERIDOS,
  DD_ESTADOS,
  DD_ESTADOS_EVALUACION,
  DD_LEGAL_NO_APTO_LABEL,
  DD_MENSAJES,
  DD_MATRIZ_COMPLIANCE_CONFORME_LABEL,
  DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS,
  DD_MATRIZ_CONCLUSIONES_COMPLIANCE,
  DD_MATRIZ_RESULTADOS_FINALES,
  DD_OBSERVACION_AREAS,
  DD_OBSERVACION_ESTADOS,
  DD_OBSERVACION_VINCULO_TIPOS,
  DD_PASO,
  DD_REPUTACION_ESTADOS,
  DD_REPUTACION_RESULTADOS,
  DD_REPUTACION_SIN_RESULTADO_LABEL,
  DD_REPUTACION_TIPOS,
  DD_RESULTADOS,
  DD_VINCULOS,
  PERMISSIONS,
  ROLES,
  SOLICITUDES_DD_APTITUD,
} from "@/lib/shared/constants";
import { DD_VIGENCIAS, ddUtils } from "@/lib/shared/utils/debida-diligencia";

const EXPEDIENTE_COMPLETO = {
  aceptaDatos: true,
  aceptaVerificacion: true,
  declaraVerdad: true,
  tipoRelacionComercial: ["exhibidor"],
  actividadEconomica: "Servicios",
  actividadEconomicaOtro: null,
  paisConstitucion: "Perú",
  sitioWeb: "https://empresa.pe",
  emailRepresentante: "contacto@empresa.pe",
  representanteNombre: "María Torres",
  representanteTipoDocumento: "DNI",
  representanteDocumento: "09876543",
  representanteNacionalidad: "Perú",
  documentos: Object.values(DD_DOCUMENTOS).map((tipo) => ({
    tipo,
    estado: DD_DOCUMENTO_ESTADOS.CARGADO,
  })),
};

describe("ddSumarMeses", () => {
  it("suma la vigencia de 6 meses conservando el dia", () => {
    const resultado = ddUtils.sumarMeses(new Date(2026, 0, 31), 6);
    expect(resultado.getFullYear()).toBe(2026);
    expect(resultado.getMonth()).toBe(6);
    expect(resultado.getDate()).toBe(31);
  });

  it("ajusta al ultimo dia del mes cuando el dia no existe", () => {
    const resultado = ddUtils.sumarMeses(new Date(2026, 7, 31), 6);
    expect(resultado.getMonth()).toBe(1);
    expect(resultado.getDate()).toBe(28);
  });
});

describe("ddEstadoVigencia", () => {
  const ahora = new Date(2026, 4, 12);

  it("marca sin vigencia los expedientes no aprobados", () => {
    expect(ddUtils.estadoVigencia(DD_ESTADOS.EN_REVISION, null, ahora)).toBe(DD_VIGENCIAS.SIN_VIGENCIA);
  });

  it("marca vencida una aprobacion sin fecha de cese ni de aprobacion", () => {
    expect(ddUtils.estadoVigencia(DD_ESTADOS.APROBADA, null, ahora)).toBe(DD_VIGENCIAS.VENCIDA);
  });

  it("calcula la vigencia desde la fecha de aprobacion", () => {
    expect(
      ddUtils.estadoVigencia(DD_ESTADOS.APROBADA, null, ahora, new Date(2026, 0, 1)),
    ).toBe(DD_VIGENCIAS.VIGENTE);
    expect(
      ddUtils.estadoVigencia(DD_ESTADOS.APROBADA, null, ahora, new Date(2025, 0, 1)),
    ).toBe(DD_VIGENCIAS.VENCIDA);
  });

  it("marca por vencer dentro de los 30 dias", () => {
    const vence = new Date(2026, 5, 1);
    expect(ddUtils.estadoVigencia(DD_ESTADOS.APROBADA, vence, ahora)).toBe(DD_VIGENCIAS.POR_VENCER);
  });

  it("marca vencida cuando la fecha ya paso", () => {
    expect(ddUtils.estadoVigencia(DD_ESTADOS.APROBADA, new Date(2026, 3, 1), ahora)).toBe(DD_VIGENCIAS.VENCIDA);
  });
});

describe("roles de reputacion", () => {
  const expediente = {
    empresa: { razonSocial: "YURA S.A." },
    representanteNombre: "EDSON JORDAN HUAMANI ÑAHUIN",
    beneficiarios: [{ nombre: "ANA BENEFICIARIA" }],
  };

  it("identifica empresa, representante y beneficiario", () => {
    expect(ddUtils.rolesNombreARevisar(expediente, "YURA S.A.")).toEqual([
      DD_REPUTACION_TIPOS.EMPRESA,
    ]);
    expect(ddUtils.rolesNombreARevisar(expediente, "EDSON JORDAN HUAMANI ÑAHUIN")).toEqual([
      DD_REPUTACION_TIPOS.REPRESENTANTE,
    ]);
    expect(ddUtils.rolesNombreARevisar(expediente, "ANA BENEFICIARIA")).toEqual([
      DD_REPUTACION_TIPOS.BENEFICIARIO,
    ]);
  });

  it("marca nombre derivado cuando no coincide con un rol conocido", () => {
    expect(ddUtils.rolesNombreARevisar(expediente, "OTRO NOMBRE")).toEqual([
      DD_REPUTACION_TIPOS.NOMBRE,
    ]);
  });
});

describe("resultado y vigencia institucional", () => {
  const ahora = new Date(2026, 4, 12);

  it("marca APTO una evaluacion aprobada sin observaciones", () => {
    expect(ddUtils.resultadoEvaluacion(DD_ESTADOS.APROBADA)).toBe(DD_RESULTADOS.APTO);
    expect(ddUtils.estadoEvaluacion(DD_ESTADOS.APROBADA, new Date(2026, 8, 1), ahora)).toBe(
      DD_ESTADOS_EVALUACION.VIGENTE,
    );
  });

  it("marca APTO CON OBSERVACIONES si la aprobacion conserva observaciones abiertas", () => {
    expect(ddUtils.resultadoEvaluacion(DD_ESTADOS.APROBADA, 1)).toBe(
      DD_RESULTADOS.APTO_CON_OBSERVACIONES,
    );
    expect(ddUtils.alcanceResultado(DD_RESULTADOS.APTO_CON_OBSERVACIONES)).toBe(
      "vinculo_especifico",
    );
  });

  it("marca NO APTO y PENDIENTE segun el estado del workflow", () => {
    expect(ddUtils.resultadoEvaluacion(DD_ESTADOS.RECHAZADA)).toBe(DD_RESULTADOS.NO_APTO);
    expect(ddUtils.resultadoEvaluacion(DD_ESTADOS.OBSERVADA)).toBe(DD_RESULTADOS.PENDIENTE);
    expect(ddUtils.resultadoEvaluacion(DD_ESTADOS.EN_REVISION)).toBe(DD_RESULTADOS.PENDIENTE);
  });

  it("exige nueva evaluacion cuando la aprobacion vencio", () => {
    expect(ddUtils.estadoEvaluacion(DD_ESTADOS.APROBADA, new Date(2026, 3, 1), ahora)).toBe(
      DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION,
    );
    expect(ddUtils.diasVigenciaRestantes(DD_ESTADOS.APROBADA, new Date(2026, 3, 1), ahora)).toBe(0);
  });

  it("solo permite contratar con resultado apto, vigente y declaracion firmada", () => {
    expect(
      ddUtils.aptoParaContratar(
        DD_RESULTADOS.APTO,
        DD_ESTADOS_EVALUACION.VIGENTE,
        true,
      ),
    ).toBe(true);
    expect(
      ddUtils.aptoParaContratar(
        DD_RESULTADOS.APTO,
        DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION,
        true,
      ),
    ).toBe(false);
    expect(
      ddUtils.aptoParaContratar(DD_RESULTADOS.APTO, DD_ESTADOS_EVALUACION.VIGENTE, false),
    ).toBe(false);
  });
});

describe("documentos y errores de envio", () => {
  it("detecta los documentos obligatorios faltantes", () => {
    const faltantes = ddUtils.documentosFaltantes([
      { tipo: DD_DOCUMENTOS.FICHA_RUC },
      { tipo: DD_DOCUMENTOS.PODERES },
    ]);
    expect(faltantes).toEqual([
      DD_DOCUMENTOS.IDENTIDAD_REPRESENTANTE,
      DD_DOCUMENTOS.DECLARACION_JURADA,
    ]);
  });

  it("exige la declaracion jurada aunque el resto de documentos este cargado", () => {
    expect(
      ddUtils.validarDocumentos({
        documentos: Object.values(DD_DOCUMENTOS)
          .filter((tipo) => tipo !== DD_DOCUMENTOS.DECLARACION_JURADA)
          .map((tipo) => ({
            tipo,
            url: "/uploads/documento.pdf",
            estado: DD_DOCUMENTO_ESTADOS.CARGADO,
          })),
        declaraVerdad: true,
      }),
    ).toContain("declaración jurada");
  });

  it("no devuelve errores cuando el expediente esta completo", () => {
    expect(ddUtils.erroresDeEnvio(EXPEDIENTE_COMPLETO)).toEqual([]);
  });

  it("valida el pais de constitucion contra el documento de la empresa", () => {
    /* Extranjera que dejo el "Perú" que venia por defecto: no se envia hasta elegir su pais. */
    expect(
      ddUtils.erroresDeEnvio({ ...EXPEDIENTE_COMPLETO, empresa: { ruc: "63114951000" }, paisConstitucion: "Perú" }),
    ).toContain(EMPRESA_PAIS_MENSAJES.NO_DOMICILIADA_PERU);
    expect(
      ddUtils.erroresDeEnvio({ ...EXPEDIENTE_COMPLETO, empresa: { ruc: "63114951000" }, paisConstitucion: "US" }),
    ).toEqual([]);
    /* RUC peruano: el pais es Peru aunque el expediente diga otro. */
    expect(
      ddUtils.erroresDeEnvio({ ...EXPEDIENTE_COMPLETO, empresa: { ruc: "20330822661" }, paisConstitucion: null }),
    ).toEqual([]);
    expect(ddUtils.paisConstitucionGuardado("20330822661", "Alemania")).toBe("PE");
    expect(ddUtils.paisConstitucionGuardado("63114951000", "ESTADOS UNIDOS")).toBe("US");
  });

  it("solo exige la declaracion de vigencia cuando la empresa tiene una DD importada vigente", () => {
    const documentos = DD_DOCUMENTOS_REQUERIDOS.map((requisito) => ({
      tipo: requisito.tipo,
      url: "/uploads/documento.pdf",
      estado: DD_DOCUMENTO_ESTADOS.CARGADO,
    }));

    expect(
      ddUtils.validarDocumentos({
        documentos,
        declaraVerdad: true,
      }),
    ).toBeNull();
    expect(
      ddUtils.validarDocumentos({
        documentos,
        declaraVerdad: true,
        requiereDeclaracionVigencia: true,
      }),
    ).toContain("vigencia de información");
  });

  it("exige el detalle cuando la actividad economica es Otro", () => {
    const errores = ddUtils.erroresDeEnvio({
      ...EXPEDIENTE_COMPLETO,
      actividadEconomica: "Otro",
      actividadEconomicaOtro: "",
    });
    expect(errores).toContain("Indique cuál es la actividad económica.");
  });

  it("bloquea el envio con documentos observados", () => {
    const errores = ddUtils.erroresDeEnvio({
      ...EXPEDIENTE_COMPLETO,
      documentos: EXPEDIENTE_COMPLETO.documentos.map((d) =>
        d.tipo === DD_DOCUMENTOS.PODERES
          ? { ...d, estado: DD_DOCUMENTO_ESTADOS.OBSERVADO }
          : d,
      ),
    });
    expect(errores).toContain("Reemplace los documentos observados antes de reenviar.");
  });
});

describe("ddUtils.validarDocumentos", () => {
  it("bloquea el envio si queda un documento observado", () => {
    const resultado = ddUtils.validarDocumentos({
      documentos: Object.values(DD_DOCUMENTOS).map((tipo) => ({
        tipo,
        url: "/uploads/documento.pdf",
        estado: tipo === DD_DOCUMENTOS.FICHA_RUC
          ? DD_DOCUMENTO_ESTADOS.OBSERVADO
          : DD_DOCUMENTO_ESTADOS.CARGADO,
      })),
      declaraVerdad: true,
    });
    expect(resultado).toContain("nueva versión");
  });
});

describe("ddUtils.cerradaSinRespuesta", () => {
  it("solo si el expediente esta cerrado y la matriz concluyo SIN RESPUESTA", () => {
    expect(ddUtils.cerradaSinRespuesta(DD_ESTADOS.RECHAZADA, DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA)).toBe(true);
    expect(ddUtils.cerradaSinRespuesta(DD_ESTADOS.RECHAZADA, DD_MATRIZ_RESULTADOS_FINALES.NO_APTO)).toBe(false);
    expect(ddUtils.cerradaSinRespuesta(DD_ESTADOS.RECHAZADA, null)).toBe(false);
    expect(ddUtils.cerradaSinRespuesta(DD_ESTADOS.OBSERVADA, DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA)).toBe(false);
  });
});

describe("ddUtils.cerradaSinRespuestaPorMotivo", () => {
  it("reconoce el cierre SIN RESPUESTA por el motivo de rechazo, no un NO APTO", () => {
    expect(ddUtils.cerradaSinRespuestaPorMotivo(DD_ESTADOS.RECHAZADA, DD_MENSAJES.CIERRE_SIN_RESPUESTA)).toBe(true);
    expect(ddUtils.cerradaSinRespuestaPorMotivo(DD_ESTADOS.RECHAZADA, DD_MENSAJES.CIERRE_PLAZO_VENCIDO)).toBe(false);
    expect(ddUtils.cerradaSinRespuestaPorMotivo(DD_ESTADOS.RECHAZADA, null)).toBe(false);
    expect(ddUtils.cerradaSinRespuestaPorMotivo(DD_ESTADOS.EN_REVISION, DD_MENSAJES.CIERRE_SIN_RESPUESTA)).toBe(false);
  });
});

describe("ddUtils.puedeObservarse", () => {
  it("solo con una cuenta activa confirmada de la empresa", () => {
    expect(ddUtils.puedeObservarse({ cuentaActiva: true })).toBe(true);
    expect(ddUtils.puedeObservarse({ cuentaActiva: false })).toBe(false);
    expect(ddUtils.puedeObservarse({})).toBe(false);
    expect(ddUtils.puedeObservarse(null)).toBe(false);
  });
});

describe("ddUtils.agruparObservacionesPorComentario", () => {
  it("muestra una sola vez un comentario compartido y conserva sus documentos", () => {
    const grupos = ddUtils.agruparObservacionesPorComentario([
      {
        id: "o-1",
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        texto: "Los documentos adjuntos son falsos.",
        createdAt: "2026-11-19T10:00:00.000Z",
        documentoTipo: DD_DOCUMENTOS.FICHA_RUC,
      },
      {
        id: "o-2",
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        texto: "Los documentos adjuntos son falsos.",
        createdAt: "2026-11-19T10:00:00.000Z",
        documentoTipo: DD_DOCUMENTOS.PODERES,
      },
      {
        id: "o-3",
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        texto: "Los documentos adjuntos son falsos.",
        createdAt: "2026-11-19T10:00:00.000Z",
        documentoTipo: DD_DOCUMENTOS.IDENTIDAD_REPRESENTANTE,
      },
    ]);

    expect(grupos).toHaveLength(1);
    expect(grupos[0]?.texto).toBe("Los documentos adjuntos son falsos.");
    expect(grupos[0]?.documentos).toEqual([
      DD_DOCUMENTOS.FICHA_RUC,
      DD_DOCUMENTOS.PODERES,
      DD_DOCUMENTOS.IDENTIDAD_REPRESENTANTE,
    ]);
  });

  it("separa comentarios distintos o de distinta área", () => {
    const grupos = ddUtils.agruparObservacionesPorComentario([
      {
        id: "o-1",
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        texto: "Corregir ficha.",
        createdAt: "2026-11-19T10:00:00.000Z",
        documentoTipo: DD_DOCUMENTOS.FICHA_RUC,
      },
      {
        id: "o-2",
        area: DD_OBSERVACION_AREAS.LEGAL,
        texto: "Corregir ficha.",
        createdAt: "2026-11-19T10:00:00.000Z",
        documentoTipo: DD_DOCUMENTOS.FICHA_RUC,
      },
    ]);

    expect(grupos).toHaveLength(2);
  });
});

describe("ddNombresARevisar", () => {
  it("incluye empresa, representante y beneficiarios sin duplicados", () => {
    const nombres = ddUtils.nombresARevisar({
      empresa: { razonSocial: "Minera Andina S.A.C." },
      representanteNombre: "María Torres",
      beneficiarios: [{ nombre: "María Torres" }, { nombre: "Inversiones Sur S.A.C." }],
    });
    expect(nombres).toEqual(["Minera Andina S.A.C.", "María Torres", "Inversiones Sur S.A.C."]);
  });
});

describe("validaciones por paso", () => {
  it("exige ambos consentimientos en el paso 1", () => {
    expect(ddUtils.validarConsentimientos({ aceptaDatos: false, aceptaVerificacion: true })).toContain(
      "tratamiento de datos personales",
    );
    expect(ddUtils.validarConsentimientos({ aceptaDatos: true, aceptaVerificacion: false })).toContain(
      "debida diligencia reforzada",
    );
    expect(ddUtils.validarConsentimientos({ aceptaDatos: true, aceptaVerificacion: true })).toBeNull();
  });

  it("acepta varios vinculos comerciales y exige al menos uno", () => {
    const empresa = {
      documentoEmpresa: "20330822661",
      tipoRelacionComercial: ["exhibidor", "proveedor"],
      actividadEconomica: "Servicios",
      actividadEconomicaOtro: "",
      paisConstitucion: "Perú",
      sitioWeb: "https://empresa.pe",
      emailRepresentante: "contacto@empresa.pe",
    };
    expect(ddUtils.validarEmpresa(empresa)).toBeNull();
    expect(
      ddUtils.validarEmpresa({ ...empresa, tipoRelacionComercial: [] }),
    ).toContain("al menos un tipo");
    expect(
      ddUtils.validarEmpresa({
        ...empresa,
        tipoRelacionComercial: [DD_VINCULOS.OTRO],
        tipoRelacionComercialOtro: "",
      }),
    ).toContain("detalle del vínculo comercial Otro");
    expect(
      ddUtils.validarEmpresa({
        ...empresa,
        tipoRelacionComercial: [DD_VINCULOS.OTRO],
        tipoRelacionComercialOtro: "Convenio de cooperación",
      }),
    ).toBeNull();
  });

  it("pais de constitucion segun el documento de la empresa (caso Henkel Peruana)", () => {
    const empresa = {
      documentoEmpresa: "20330822661",
      tipoRelacionComercial: ["exhibidor"],
      actividadEconomica: "Servicios",
      actividadEconomicaOtro: "",
      paisConstitucion: "",
      sitioWeb: "https://empresa.pe",
      emailRepresentante: "contacto@empresa.pe",
    };
    /* RUC peruano: el pais es Peru aunque el campo venga vacio u otro. */
    expect(ddUtils.validarEmpresa(empresa)).toBeNull();
    expect(ddUtils.validarEmpresa({ ...empresa, paisConstitucion: "DE" })).toBeNull();
    /* Sin RUC peruano: obligatorio y no puede ser Peru. */
    const extranjera = { ...empresa, documentoEmpresa: "63114951000" };
    expect(ddUtils.validarEmpresa(extranjera)).toBe(EMPRESA_PAIS_MENSAJES.OBLIGATORIO);
    expect(ddUtils.validarEmpresa({ ...extranjera, paisConstitucion: "Perú" })).toBe(EMPRESA_PAIS_MENSAJES.NO_DOMICILIADA_PERU);
    expect(ddUtils.validarEmpresa({ ...extranjera, paisConstitucion: "US" })).toBeNull();
  });

  it("abre el formulario con el pais de constitucion que corresponde", () => {
    const inicial = ddUtils.paisConstitucionInicial;
    expect(inicial({ documentoEmpresa: "20330822661", paisConstitucion: null })).toBe("PE");
    expect(inicial({ documentoEmpresa: "20330822661", paisConstitucion: "Alemania" })).toBe("PE");
    expect(inicial({ documentoEmpresa: "11111111", paisConstitucion: "ESTADOS UNIDOS" })).toBe("US");
    /* Extranjera que dejo el "Perú" por defecto o nunca lo lleno: debe elegirlo (no se usa el pais de origen). */
    expect(inicial({ documentoEmpresa: "63114951000", paisConstitucion: "Perú" })).toBe("");
    expect(inicial({ documentoEmpresa: "63114951000", paisConstitucion: null })).toBe("");
  });

  it("acepta participación 0 o vacía y rechaza porcentajes fuera de rango", () => {
    const datos = {
      representanteNombre: "María Torres",
      representanteDocumento: "09876543",
      representanteNacionalidad: "Perú",
      beneficiarios: [
        {
          nombre: "María Torres",
          documento: "12345678",
          tipoDocumento: "DNI",
          nacionalidad: "Perú",
          porcentaje: "0",
          tipoVinculoPersona: "beneficiario_final",
        },
      ],
    };
    expect(ddUtils.validarRepresentante(datos)).toBeNull();
    expect(
      ddUtils.validarRepresentante({
        ...datos,
        beneficiarios: [{ ...datos.beneficiarios[0]!, porcentaje: "" }],
      }),
    ).toBeNull();
    expect(
      ddUtils.validarRepresentante({
        ...datos,
        beneficiarios: [{ ...datos.beneficiarios[0]!, porcentaje: "101" }],
      }),
    ).toContain("entre 0% y 100%");
    expect(
      ddUtils.validarRepresentante({
        ...datos,
        beneficiarios: [{ ...datos.beneficiarios[0]!, tipoVinculoPersona: "" }],
      }),
    ).toContain("Seleccione el tipo de vínculo");
  });

  it("exige RUC para empresa vinculada y controla el RUC de las personas", () => {
    const base = {
      representanteNombre: "María Torres",
      representanteDocumento: "09876543",
      representanteNacionalidad: "Perú",
      beneficiarios: [
        {
          nombre: "Inversiones Sur S.A.C.",
          documento: "20123456789",
          tipoDocumento: "RUC",
          nacionalidad: "Perú",
          porcentaje: "0",
          tipoVinculoPersona: "empresa_vinculada",
        },
      ],
    };
    expect(ddUtils.validarRepresentante(base)).toBeNull();
    expect(
      ddUtils.validarRepresentante({
        ...base,
        beneficiarios: [{ ...base.beneficiarios[0]!, tipoDocumento: "DNI" }],
      }),
    ).toContain("debe identificarse con RUC");
    const persona = {
      ...base.beneficiarios[0]!,
      nombre: "María Torres",
      documento: "10123456789",
      tipoDocumento: "RUC",
      tipoVinculoPersona: "beneficiario_final",
    };
    /* Persona natural peruana con RUC 10: valido. */
    expect(ddUtils.validarRepresentante({ ...base, beneficiarios: [persona] })).toBeNull();
    /* RUC 20 es de empresa: no en un rol solo de persona. */
    expect(
      ddUtils.validarRepresentante({ ...base, beneficiarios: [{ ...persona, documento: "20123456789" }] }),
    ).toContain("Vínculo 1: Un RUC que empieza con 20 es de una empresa");
    /* RUC solo para nacionalidad peruana. */
    expect(
      ddUtils.validarRepresentante({ ...base, beneficiarios: [{ ...persona, nacionalidad: "Chile" }] }),
    ).toContain("El RUC solo aplica a un vínculo de nacionalidad peruana");
  });

  it("acepta un socio o accionista empresa: RUC 20 (Perú) o RUT / No domiciliado (extranjera)", () => {
    const base = {
      representanteNombre: "María Torres",
      representanteDocumento: "09876543",
      representanteNacionalidad: "Perú",
      beneficiarios: [
        {
          nombre: "Holding Andino S.A.C.",
          documento: "20123456789",
          tipoDocumento: "RUC",
          nacionalidad: "Perú",
          porcentaje: "40",
          tipoVinculoPersona: "socio_10",
        },
      ],
    };
    const socio = base.beneficiarios[0]!;
    expect(ddUtils.validarRepresentante(base)).toBeNull();
    expect(
      ddUtils.validarRepresentante({
        ...base,
        beneficiarios: [{ ...socio, nombre: "Andes Holding SpA", documento: "76999002-K", tipoDocumento: "RUT", nacionalidad: "Chile" }],
      }),
    ).toBeNull();
    /* RUT / No domiciliado no aplica a una empresa peruana ni a roles solo de persona. */
    expect(
      ddUtils.validarRepresentante({ ...base, beneficiarios: [{ ...socio, documento: "76999002", tipoDocumento: "RUT" }] }),
    ).toContain("Una empresa peruana se identifica con RUC");
    expect(
      ddUtils.validarRepresentante({
        ...base,
        beneficiarios: [{ ...socio, documento: "76999002", tipoDocumento: "RUT", nacionalidad: "Chile", tipoVinculoPersona: "gerente" }],
      }),
    ).toContain("RUT / No domiciliado solo aplica");
  });

  it("valida la longitud del DNI y del RUC", () => {
    const base = {
      representanteNombre: "María Torres",
      representanteDocumento: "09876543",
      representanteNacionalidad: "Perú",
      beneficiarios: [
        {
          nombre: "María Torres",
          documento: "12345678",
          tipoDocumento: "DNI",
          nacionalidad: "Perú",
          porcentaje: "0",
          tipoVinculoPersona: "beneficiario_final",
        },
      ],
    };
    expect(
      ddUtils.validarRepresentante({
        ...base,
        beneficiarios: [{ ...base.beneficiarios[0]!, documento: "1234567" }],
      }),
    ).toContain("debe tener 8 dígitos");
    expect(
      ddUtils.validarRepresentante({
        ...base,
        beneficiarios: [{
          ...base.beneficiarios[0]!,
          tipoDocumento: "RUC",
          tipoVinculoPersona: "empresa_vinculada",
          documento: "2012345678",
        }],
      }),
    ).toContain("debe tener 11 dígitos");
    expect(
      ddUtils.validarRepresentante({
        ...base,
        beneficiarios: [{ ...base.beneficiarios[0]!, tipoDocumento: "" }],
      }),
    ).toContain("Complete los datos");
  });

  it("mapea el resultado reputacional al estado persistido", () => {
    expect(ddUtils.estadoReputacion("sin_hallazgos", false)).toBe(DD_REPUTACION_ESTADOS.SIN_HALLAZGOS);
    expect(ddUtils.estadoReputacion("con_hallazgos", false)).toBe(DD_REPUTACION_ESTADOS.CON_HALLAZGOS);
    expect(ddUtils.estadoReputacion("requiere_informacion", true)).toBe(DD_REPUTACION_ESTADOS.CERRADA);
  });
});

describe("ddPuedeEditar", () => {
  it("permite editar borradores y expedientes observados", () => {
    expect(ddUtils.puedeEditar(null)).toBe(true);
    expect(ddUtils.puedeEditar(DD_ESTADOS.BORRADOR)).toBe(true);
    expect(ddUtils.puedeEditar(DD_ESTADOS.OBSERVADA)).toBe(true);
  });

  it("bloquea la edicion en revision, aprobados y rechazados", () => {
    expect(ddUtils.puedeEditar(DD_ESTADOS.EN_REVISION)).toBe(false);
    expect(ddUtils.puedeEditar(DD_ESTADOS.APROBADA)).toBe(false);
    expect(ddUtils.puedeEditar(DD_ESTADOS.RECHAZADA)).toBe(false);
  });
});


describe("ddUtils.subsanoObservacionLegal", () => {
  it("es true cuando vuelve a revision legal tras una observacion de Legal", () => {
    expect(ddUtils.subsanoObservacionLegal(DD_ESTADOS.EN_LEGAL, DD_ACCIONES_LEGAL.OBSERVAR)).toBe(true);
  });

  it("es false si Legal aun no observo o el expediente no esta en revision legal", () => {
    expect(ddUtils.subsanoObservacionLegal(DD_ESTADOS.EN_LEGAL, null)).toBe(false);
    expect(ddUtils.subsanoObservacionLegal(DD_ESTADOS.EN_LEGAL, DD_ACCIONES_LEGAL.APROBAR)).toBe(false);
    expect(ddUtils.subsanoObservacionLegal(DD_ESTADOS.OBSERVADA, DD_ACCIONES_LEGAL.OBSERVAR)).toBe(false);
    expect(ddUtils.subsanoObservacionLegal(undefined, undefined)).toBe(false);
  });
});

describe("ddUtils.pasosNavegables", () => {
  const base = { totalPasos: 4, modoSubsanacion: false };

  it("permite volver al paso mas lejano visitado aunque su validacion falle", () => {
    expect(ddUtils.pasosNavegables({ ...base, actual: 2, completados: [1, 2], pasoMaximo: 4 })).toEqual([1, 2, 3, 4]);
  });

  it("no habilita pasos que aun no se visitaron", () => {
    expect(ddUtils.pasosNavegables({ ...base, actual: 2, completados: [1], pasoMaximo: 2 })).toEqual([1, 2]);
  });

  it("en subsanacion habilita todos los pasos", () => {
    expect(
      ddUtils.pasosNavegables({ ...base, modoSubsanacion: true, actual: 4, completados: [], pasoMaximo: 4 }),
    ).toEqual([1, 2, 3, 4]);
  });
});

describe("ddUtils.validarRepresentante - documento repetido", () => {
  const datos = (documentoVinculo: string) => ({
    representanteNombre: "JACK GEORGE ESPIRITU SOTO",
    representanteDocumento: "08423451",
    representanteNacionalidad: "Perú",
    beneficiarios: [{
      nombre: "Otra Persona",
      documento: documentoVinculo,
      tipoDocumento: "DNI",
      nacionalidad: "Perú",
      porcentaje: "0",
      tipoVinculoPersona: "director",
    }],
  });

  it("rechaza un vinculo con el mismo documento del representante", () => {
    expect(ddUtils.validarRepresentante(datos("08423451"))).toContain("representante legal principal");
  });

  it("acepta un documento distinto", () => {
    expect(ddUtils.validarRepresentante(datos("08423452"))).toBeNull();
  });
});

describe("observaciones del cliente en el formulario (caso vinculo faltante)", () => {
  const abierta = { estado: DD_OBSERVACION_ESTADOS.ABIERTA };
  const docs = [
    { tipo: DD_DOCUMENTOS.FICHA_RUC, estado: DD_DOCUMENTO_ESTADOS.CARGADO },
    { tipo: DD_DOCUMENTOS.PODERES, estado: DD_DOCUMENTO_ESTADOS.APROBADO },
  ];

  it("cuenta las de vinculos (faltante, representante, socio) y omite documentos aprobados o resueltas", () => {
    const lista = ddUtils.observacionesAbiertasCliente(
      [
        { ...abierta, id: "1", documentoTipo: null, vinculoTipo: DD_OBSERVACION_VINCULO_TIPOS.FALTANTE },
        { ...abierta, id: "2", documentoTipo: null, vinculoTipo: DD_OBSERVACION_VINCULO_TIPOS.REPRESENTANTE },
        { ...abierta, id: "3", documentoTipo: DD_DOCUMENTOS.FICHA_RUC, vinculoTipo: null },
        { ...abierta, id: "4", documentoTipo: DD_DOCUMENTOS.PODERES, vinculoTipo: null },
        { estado: DD_OBSERVACION_ESTADOS.RESUELTA, id: "5", documentoTipo: null, vinculoTipo: null },
      ],
      docs,
    );
    expect(lista.map((o) => o.id)).toEqual(["1", "2", "3"]);
  });

  it("solo vinculo faltante: el paso a corregir es Representante y vinculos y abre ahi", () => {
    const pasos = ddUtils.pasosConObservacion([{ documentoTipo: null, vinculoTipo: DD_OBSERVACION_VINCULO_TIPOS.FALTANTE }]);
    expect(pasos).toEqual([DD_PASO.VINCULOS]);
    expect(ddUtils.pasoInicialFormulario({ enSubsanacion: true, pasosConObservacion: pasos })).toBe(DD_PASO.VINCULOS);
  });

  it("documentos observados: abre en Documentos; con vinculos y documentos abre primero en vinculos", () => {
    expect(
      ddUtils.pasoInicialFormulario({
        enSubsanacion: true,
        pasosConObservacion: ddUtils.pasosConObservacion([{ documentoTipo: DD_DOCUMENTOS.FICHA_RUC }]),
      }),
    ).toBe(DD_PASO.DOCUMENTOS);
    expect(ddUtils.pasosConObservacion([], 2)).toEqual([DD_PASO.DOCUMENTOS]);
    expect(
      ddUtils.pasosConObservacion([
        { vinculoTipo: DD_OBSERVACION_VINCULO_TIPOS.BENEFICIARIO },
        { documentoTipo: DD_DOCUMENTOS.PODERES },
      ]),
    ).toEqual([DD_PASO.VINCULOS, DD_PASO.DOCUMENTOS]);
    expect(
      ddUtils.pasoInicialFormulario({ enSubsanacion: true, pasosConObservacion: [DD_PASO.VINCULOS, DD_PASO.DOCUMENTOS] }),
    ).toBe(DD_PASO.VINCULOS);
  });

  it("observacion general sin documento ni vinculo: abre en Documentos como antes; sin subsanacion en el paso 1", () => {
    expect(ddUtils.pasosConObservacion([{ documentoTipo: null, vinculoTipo: null }])).toEqual([]);
    expect(ddUtils.pasoInicialFormulario({ enSubsanacion: true, pasosConObservacion: [] })).toBe(DD_PASO.DOCUMENTOS);
    expect(ddUtils.pasoInicialFormulario({ enSubsanacion: false, pasosConObservacion: [DD_PASO.VINCULOS] })).toBe(
      DD_PASO.CONSENTIMIENTOS,
    );
  });
});

describe("observaciones del cliente: todos los tipos de SIG y Legal", () => {
  const ab = (extra: Record<string, unknown>) => ({
    estado: DD_OBSERVACION_ESTADOS.ABIERTA,
    documentoTipo: null,
    vinculoTipo: null,
    ...extra,
  });
  const SIG = DD_OBSERVACION_AREAS.LOGISTICA;
  const LEGAL = DD_OBSERVACION_AREAS.LEGAL;
  const { VINCULOS, DOCUMENTOS } = DD_PASO;
  const docs = [
    { tipo: DD_DOCUMENTOS.FICHA_RUC, estado: DD_DOCUMENTO_ESTADOS.OBSERVADO },
    { tipo: DD_DOCUMENTOS.PODERES, estado: DD_DOCUMENTO_ESTADOS.CARGADO },
    { tipo: DD_DOCUMENTOS.DECLARACION_VIGENCIA, estado: DD_DOCUMENTO_ESTADOS.OBSERVADO },
    { tipo: DD_DOCUMENTOS.ADICIONAL, estado: DD_DOCUMENTO_ESTADOS.CARGADO },
    { tipo: DD_DOCUMENTOS.IDENTIDAD_REPRESENTANTE, estado: DD_DOCUMENTO_ESTADOS.APROBADO },
  ];
  const casos: { nombre: string; obs: Record<string, unknown>[]; docsObservados: number; pasos: number[]; inicial: number }[] = [
    { nombre: "SIG comentario general (sin documento ni vinculo)", obs: [ab({ area: SIG })], docsObservados: 0, pasos: [], inicial: DOCUMENTOS },
    { nombre: "SIG documento observado", obs: [ab({ area: SIG, documentoTipo: DD_DOCUMENTOS.FICHA_RUC })], docsObservados: 1, pasos: [DOCUMENTOS], inicial: DOCUMENTOS },
    { nombre: "SIG pide documento adicional", obs: [ab({ area: SIG, documentoTipo: DD_DOCUMENTOS.ADICIONAL })], docsObservados: 0, pasos: [DOCUMENTOS], inicial: DOCUMENTOS },
    { nombre: "SIG representante", obs: [ab({ area: SIG, vinculoTipo: DD_OBSERVACION_VINCULO_TIPOS.REPRESENTANTE })], docsObservados: 0, pasos: [VINCULOS], inicial: VINCULOS },
    { nombre: "SIG socio", obs: [ab({ area: SIG, vinculoTipo: DD_OBSERVACION_VINCULO_TIPOS.BENEFICIARIO, beneficiarioId: "b1" })], docsObservados: 0, pasos: [VINCULOS], inicial: VINCULOS },
    { nombre: "SIG vinculo faltante (MOTORYSA)", obs: [ab({ area: SIG, vinculoTipo: DD_OBSERVACION_VINCULO_TIPOS.FALTANTE })], docsObservados: 0, pasos: [VINCULOS], inicial: VINCULOS },
    {
      nombre: "SIG mixto: documento + vinculo + general",
      obs: [
        ab({ area: SIG, documentoTipo: DD_DOCUMENTOS.FICHA_RUC }),
        ab({ area: SIG, vinculoTipo: DD_OBSERVACION_VINCULO_TIPOS.FALTANTE }),
        ab({ area: SIG }),
      ],
      docsObservados: 1,
      pasos: [VINCULOS, DOCUMENTOS],
      inicial: VINCULOS,
    },
    { nombre: "Legal observa documentos", obs: [ab({ area: LEGAL, documentoTipo: DD_DOCUMENTOS.PODERES })], docsObservados: 1, pasos: [DOCUMENTOS], inicial: DOCUMENTOS },
    { nombre: "Legal observacion general", obs: [ab({ area: LEGAL })], docsObservados: 0, pasos: [], inicial: DOCUMENTOS },
    { nombre: "Declaracion de vigencia observada", obs: [ab({ area: SIG, documentoTipo: DD_DOCUMENTOS.DECLARACION_VIGENCIA })], docsObservados: 1, pasos: [DOCUMENTOS], inicial: DOCUMENTOS },
  ];
  for (const c of casos) {
    it(c.nombre, () => {
      const abiertas = ddUtils.observacionesAbiertasCliente(c.obs as { estado: string; documentoTipo?: string | null }[], docs);
      expect(abiertas).toHaveLength(c.obs.length);
      const pasos = ddUtils.pasosConObservacion(abiertas as { documentoTipo?: string | null; vinculoTipo?: string | null }[], c.docsObservados);
      expect(pasos).toEqual(c.pasos);
      expect(ddUtils.pasoInicialFormulario({ enSubsanacion: true, pasosConObservacion: pasos })).toBe(c.inicial);
    });
  }

  it("documento ya aprobado y observaciones resueltas no cuentan (igual que antes)", () => {
    const abiertas = ddUtils.observacionesAbiertasCliente(
      [
        ab({ area: SIG, documentoTipo: DD_DOCUMENTOS.IDENTIDAD_REPRESENTANTE }),
        { estado: DD_OBSERVACION_ESTADOS.RESUELTA, documentoTipo: null },
      ],
      docs,
    );
    expect(abiertas).toHaveLength(0);
  });
});

describe("ddUtils.aptitudSolicitud - bandeja de solicitudes", () => {
  it("APTO solo cuando la empresa puede contratar", () => {
    expect(ddUtils.aptitudSolicitud({ aptoParaContratar: true })).toBe(SOLICITUDES_DD_APTITUD.APTO);
  });

  it("NO APTO si no puede contratar (en proceso, vencida, sin declaracion, rechazada)", () => {
    expect(ddUtils.aptitudSolicitud({ aptoParaContratar: false })).toBe(SOLICITUDES_DD_APTITUD.NO_APTO);
  });

  it("NO APTO sin evaluacion (sin DD o error al consultar)", () => {
    expect(ddUtils.aptitudSolicitud(null)).toBe(SOLICITUDES_DD_APTITUD.NO_APTO);
    expect(ddUtils.aptitudSolicitud(undefined)).toBe(SOLICITUDES_DD_APTITUD.NO_APTO);
    expect(ddUtils.aptitudSolicitud({})).toBe(SOLICITUDES_DD_APTITUD.NO_APTO);
  });
});

describe("decision de Legal: titulos, Gerencia y Conforme", () => {
  it("los titulos cambian, los valores no", () => {
    expect(DD_ACCION_LEGAL_LABELS[DD_ACCIONES_LEGAL.APROBAR]).toBe("No requiere DD reforzada");
    expect(DD_ACCION_LEGAL_LABELS[DD_ACCIONES_LEGAL.OBSERVAR]).toBe("Requiere DD reforzada");
    expect(DD_ACCION_LEGAL_LABELS[DD_ACCIONES_LEGAL.RECHAZAR]).toBe("Observado");
    expect(DD_ACCION_LEGAL_LABELS[DD_ACCIONES_LEGAL.CONFORME]).toBe("Conforme");
    expect(DD_ACCIONES_LEGAL.APROBAR).toBe("aprobar");
    expect(DD_ACCIONES_LEGAL.OBSERVAR).toBe("observar");
    expect(DD_ACCIONES_LEGAL.RECHAZAR).toBe("rechazar");
  });

  it("legalSinObjecion: No requiere DD reforzada y Conforme vuelven a Logistica", () => {
    expect(ddUtils.legalSinObjecion(DD_ACCIONES_LEGAL.APROBAR)).toBe(true);
    expect(ddUtils.legalSinObjecion(DD_ACCIONES_LEGAL.CONFORME)).toBe(true);
    expect(ddUtils.legalSinObjecion(DD_ACCIONES_LEGAL.OBSERVAR)).toBe(false);
    expect(ddUtils.legalSinObjecion(DD_ACCIONES_LEGAL.RECHAZAR)).toBe(false);
    expect(ddUtils.legalSinObjecion(null)).toBe(false);
  });

  it("legalPendiente: en Legal o esperando la respuesta del cliente a Requiere DD reforzada", () => {
    expect(ddUtils.legalPendiente(DD_ESTADOS.EN_LEGAL, null)).toBe(true);
    expect(ddUtils.legalPendiente(DD_ESTADOS.EN_LEGAL, DD_ACCIONES_LEGAL.RECHAZAR)).toBe(true);
    expect(ddUtils.legalPendiente(DD_ESTADOS.OBSERVADA, DD_ACCIONES_LEGAL.OBSERVAR)).toBe(true);
    /* Observacion de SIG o Legal ya devolvio a Logistica: no hay nada pendiente en Legal. */
    expect(ddUtils.legalPendiente(DD_ESTADOS.OBSERVADA, null)).toBe(false);
    expect(ddUtils.legalPendiente(DD_ESTADOS.OBSERVADA, DD_ACCIONES_LEGAL.CONFORME)).toBe(false);
    expect(ddUtils.legalPendiente(DD_ESTADOS.EN_REVISION, DD_ACCIONES_LEGAL.CONFORME)).toBe(false);
    expect(ddUtils.legalPendiente(DD_ESTADOS.EN_REVISION, DD_ACCIONES_LEGAL.OBSERVAR)).toBe(false);
  });

  it("motivoAptoBloqueado: Legal sin cerrar y estados sin aprobacion", () => {
    expect(ddUtils.motivoAptoBloqueado(DD_ESTADOS.EN_LEGAL, DD_ACCIONES_LEGAL.RECHAZAR)).toBe(DD_MENSAJES.APTO_LEGAL_PENDIENTE);
    expect(ddUtils.motivoAptoBloqueado(DD_ESTADOS.OBSERVADA, DD_ACCIONES_LEGAL.OBSERVAR)).toBe(DD_MENSAJES.APTO_LEGAL_PENDIENTE);
    expect(ddUtils.motivoAptoBloqueado(DD_ESTADOS.DOCUMENTACION_RECIBIDA, null)).toBe(DD_MENSAJES.REVISION_NO_INICIADA);
    expect(ddUtils.motivoAptoBloqueado(DD_ESTADOS.RECHAZADA, DD_ACCIONES_LEGAL.CONFORME)).toBe(DD_MENSAJES.APTO_ESTADO_NO_PERMITIDO);
    expect(ddUtils.motivoAptoBloqueado(null, null)).toBe(DD_MENSAJES.APTO_ESTADO_NO_PERMITIDO);
    expect(ddUtils.motivoAptoBloqueado(DD_ESTADOS.EN_REVISION, DD_ACCIONES_LEGAL.CONFORME)).toBeNull();
    expect(ddUtils.motivoAptoBloqueado(DD_ESTADOS.EN_REVISION, null)).toBeNull();
    expect(ddUtils.motivoAptoBloqueado(DD_ESTADOS.OBSERVADA, null)).toBeNull();
    expect(ddUtils.motivoAptoBloqueado(DD_ESTADOS.APROBADA, DD_ACCIONES_LEGAL.APROBAR)).toBeNull();
  });

  it("pendienteGerencia: solo Observado mientras sigue en Legal", () => {
    expect(ddUtils.pendienteGerencia(DD_ESTADOS.EN_LEGAL, DD_ACCIONES_LEGAL.RECHAZAR)).toBe(true);
    expect(ddUtils.pendienteGerencia(DD_ESTADOS.RECHAZADA, DD_ACCIONES_LEGAL.RECHAZAR)).toBe(false);
    expect(ddUtils.pendienteGerencia(DD_ESTADOS.EN_LEGAL, DD_ACCIONES_LEGAL.OBSERVAR)).toBe(false);
    expect(ddUtils.pendienteGerencia(DD_ESTADOS.EN_LEGAL, null)).toBe(false);
  });

  it("decisionesLegalDisponibles segun la etapa", () => {
    expect(ddUtils.decisionesLegalDisponibles(DD_ESTADOS.EN_LEGAL, null)).toEqual([
      DD_ACCIONES_LEGAL.APROBAR,
      DD_ACCIONES_LEGAL.OBSERVAR,
      DD_ACCIONES_LEGAL.RECHAZAR,
    ]);
    expect(ddUtils.decisionesLegalDisponibles(DD_ESTADOS.EN_LEGAL, DD_ACCIONES_LEGAL.OBSERVAR)).toEqual([
      DD_ACCIONES_LEGAL.CONFORME,
      DD_ACCIONES_LEGAL.OBSERVAR,
      DD_ACCIONES_LEGAL.RECHAZAR,
    ]);
    expect(ddUtils.decisionesLegalDisponibles(DD_ESTADOS.EN_LEGAL, DD_ACCIONES_LEGAL.RECHAZAR)).toEqual([
      DD_ACCIONES_LEGAL.CONFORME,
      DD_ACCIONES_LEGAL.RECHAZAR,
    ]);
    expect(ddUtils.decisionesLegalDisponibles(DD_ESTADOS.OBSERVADA, DD_ACCIONES_LEGAL.OBSERVAR)).toEqual([]);
  });

  it("etiquetaDecisionLegal: Observado cerrado por Gerencia se titula NO APTO", () => {
    expect(ddUtils.etiquetaDecisionLegal(DD_ACCIONES_LEGAL.RECHAZAR, DD_ESTADOS.EN_LEGAL)).toBe("Observado");
    expect(ddUtils.etiquetaDecisionLegal(DD_ACCIONES_LEGAL.RECHAZAR, DD_ESTADOS.RECHAZADA)).toBe(DD_LEGAL_NO_APTO_LABEL);
    expect(ddUtils.etiquetaDecisionLegal(DD_ACCIONES_LEGAL.CONFORME, DD_ESTADOS.EN_REVISION)).toBe("Conforme");
    expect(ddUtils.etiquetaDecisionLegal(null, DD_ESTADOS.EN_LEGAL)).toBeNull();
  });

  it("etiquetasComplianceMatriz: ACEPTADO se titula CONFORME solo con Conforme", () => {
    const conforme = ddUtils.etiquetasComplianceMatriz(DD_ACCIONES_LEGAL.CONFORME);
    expect(conforme[DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO]).toBe(DD_MATRIZ_COMPLIANCE_CONFORME_LABEL);
    expect(conforme[DD_MATRIZ_CONCLUSIONES_COMPLIANCE.RECHAZADO]).toBe(
      DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS[DD_MATRIZ_CONCLUSIONES_COMPLIANCE.RECHAZADO],
    );
    expect(ddUtils.etiquetasComplianceMatriz(DD_ACCIONES_LEGAL.APROBAR)).toBe(DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS);
    expect(ddUtils.etiquetasComplianceMatriz(null)).toBe(DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS);
  });

  it("veComentarioInternoLegal: Legal, Logistica y admin; el cliente no", () => {
    expect(ddUtils.veComentarioInternoLegal([], [PERMISSIONS.DD_LEGAL])).toBe(true);
    expect(ddUtils.veComentarioInternoLegal([], [PERMISSIONS.DD_REVISION])).toBe(true);
    expect(ddUtils.veComentarioInternoLegal([ROLES.ADMIN], [])).toBe(true);
    expect(ddUtils.veComentarioInternoLegal([], [PERMISSIONS.DD_FORMULARIO])).toBe(false);
    expect(ddUtils.veComentarioInternoLegal([], [PERMISSIONS.DD_VER])).toBe(false);
  });

  it("mensajeDerivacionComunicaciones: un expediente o varios (con tope de códigos)", () => {
    const expediente = (codigo: string, vinculos = 1) => ({
      codigo,
      razonSocial: `Empresa ${codigo}`,
      vinculos: Array.from({ length: vinculos }, () => ({})),
    });
    expect(ddUtils.mensajeDerivacionComunicaciones([expediente("DD-2026-0001", 3)])).toBe(
      "Empresa DD-2026-0001 (DD-2026-0001): 3 vínculo(s) por revisar.",
    );
    expect(ddUtils.mensajeDerivacionComunicaciones([expediente("DD-2026-0001", 2), expediente("DD-2026-0002")])).toBe(
      "3 vínculo(s) de 2 debidas diligencias por revisar: DD-2026-0001, DD-2026-0002.",
    );
    const muchos = Array.from({ length: 12 }, (_, i) => expediente(`DD-2026-${String(i + 1).padStart(4, "0")}`));
    const mensaje = ddUtils.mensajeDerivacionComunicaciones(muchos);
    expect(mensaje).toContain("12 vínculo(s) de 12 debidas diligencias");
    expect(mensaje).toContain("DD-2026-0010 y 2 más.");
    expect(mensaje).not.toContain("DD-2026-0011");
  });
});

describe("ddUtils - avisos a SIG", () => {
  it("reputacionPendiente: solo Por revisar y En análisis siguen en Comunicaciones", () => {
    expect(ddUtils.reputacionPendiente(DD_REPUTACION_ESTADOS.POR_REVISAR)).toBe(true);
    expect(ddUtils.reputacionPendiente(DD_REPUTACION_ESTADOS.EN_ANALISIS)).toBe(true);
    expect(ddUtils.reputacionPendiente(DD_REPUTACION_ESTADOS.CERRADA)).toBe(false);
    expect(ddUtils.reputacionPendiente(DD_REPUTACION_ESTADOS.SIN_HALLAZGOS)).toBe(false);
  });

  it("rutaMatriz enlaza la fila de la DD o la matriz general", () => {
    expect(ddUtils.rutaMatriz("fila-1")).toBe("/dashboard/debida-diligencia/matriz/fila-1");
    expect(ddUtils.rutaMatriz(null)).toBe("/dashboard/debida-diligencia/matriz");
  });

  it("etiquetaResultadoReputacion usa las etiquetas de Comunicaciones", () => {
    expect(ddUtils.etiquetaResultadoReputacion(DD_REPUTACION_RESULTADOS.ACEPTADO)).toBe("ACEPTADO");
    expect(ddUtils.etiquetaResultadoReputacion(null)).toBe(DD_REPUTACION_SIN_RESULTADO_LABEL);
  });

  it("mensajes de campana a SIG", () => {
    expect(ddUtils.mensajeReputacionCompleta({ codigo: "DD-1", razonSocial: "YURA", vinculos: [1, 2] })).toContain(
      "Comunicaciones cerró la revisión de 2 vínculo(s)",
    );
    const base = { codigo: "DD-1", razonSocial: "YURA", decision: "Conforme", gerencia: true, noApto: false };
    expect(ddUtils.mensajeLegalResuelto(base)).toContain("Gerencia registró Conforme y la devolvió a SIG");
    expect(ddUtils.mensajeLegalResuelto({ ...base, noApto: true })).toContain("NO APTO");
  });
});
