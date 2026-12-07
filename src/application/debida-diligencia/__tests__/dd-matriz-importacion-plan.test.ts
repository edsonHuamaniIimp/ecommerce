import { describe, expect, it } from "vitest";
import { combinarRespuestas, planificarImportacion } from "../dd-matriz-importacion-plan";
import {
  DD_DOCUMENTOS,
  DD_ESTADOS,
  DD_MATRIZ_IMPORT_COINCIDENCIAS,
  DD_MATRIZ_IMPORT_CONFLICTOS,
  DD_MATRIZ_IMPORT_DECISIONES,
  DD_MATRIZ_IMPORT_ACCIONES,
  DD_MATRIZ_IMPORT_CAMPOS,
  DD_MATRIZ_IMPORT_DATO_ACCIONES,
  DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_MATRIZ_IMPORT_VINCULO_ACCIONES,
  DD_MATRIZ_TIPOS_VINCULO,
  DD_ORIGENES,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_TIPOS_VINCULO_PERSONA,
  DD_VINCULOS,
} from "@/lib/shared/constants";
import type {
  DdMatrizImportBeneficiario,
  DdMatrizImportContexto,
  DdMatrizImportExpedienteActual,
  DdMatrizImportRespuesta,
} from "@/domain/models/dd-matriz-importacion";

/* Datos ficticios. */
const RUC = "20100023456";

const BENEFICIARIO: DdMatrizImportBeneficiario = {
  nombre: "ANA TORRES RIOS",
  documento: "41234567",
  tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI,
  nacionalidad: "PERUANA",
  porcentaje: 60,
  rol: DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
};

const EMPRESA_VINCULADA: DdMatrizImportBeneficiario = {
  nombre: "HOLDING SUR S.A.C.",
  documento: "20100099991",
  tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.RUC,
  nacionalidad: "PERÚ",
  porcentaje: 40,
  rol: DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA,
};

function respuesta(parcial: Partial<DdMatrizImportRespuesta> = {}): DdMatrizImportRespuesta {
  return {
    fila: 2,
    fecha: new Date("2026-10-01T22:00:00.000Z"),
    documentoEmpresa: RUC,
    razonSocial: "MINERA ANDINA S.A.C.",
    aceptaDatos: true,
    aceptaVerificacion: true,
    tiposRelacion: [DD_VINCULOS.EXHIBIDOR],
    tipoRelacionOtro: null,
    pais: "PE",
    paisTexto: "Perú",
    actividadEconomica: "Servicios de consultoría",
    actividadEconomicaOtro: null,
    representante: { nombre: "JUAN PEREZ GOMEZ", documento: "07300026", tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI, nacionalidad: "Peruana" },
    beneficiarios: [BENEFICIARIO, EMPRESA_VINCULADA],
    beneficiariosNoLeidos: [],
    documentos: [
      { tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha" },
      { tipo: DD_DOCUMENTOS.PODERES, url: "https://drive.google.com/open?id=poderes" },
    ],
    email: "contacto@andina.test",
    avisos: [],
    ...parcial,
  };
}

function expediente(parcial: Partial<DdMatrizImportExpedienteActual> = {}): DdMatrizImportExpedienteActual {
  return {
    id: "exp-1",
    codigo: "DD-2026-0107",
    estado: DD_ESTADOS.APROBADA,
    origen: DD_ORIGENES.IMPORTADO,
    paisConstitucion: null,
    actividadEconomica: null,
    actividadEconomicaOtro: null,
    tiposRelacion: [],
    tipoRelacionOtro: null,
    email: null,
    aceptaDatos: false,
    aceptaVerificacion: false,
    representante: null,
    vinculos: [],
    documentos: [],
    ...parcial,
  };
}

function contexto(exp: DdMatrizImportExpedienteActual | null, razonSocial = "MINERA ANDINA S.A.C."): Map<string, DdMatrizImportContexto> {
  return new Map([
    [
      RUC,
      {
        documento: RUC,
        empresa: { id: "emp-1", razonSocial, pais: "PE" },
        coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.EXACTA,
        candidatos: [],
        expediente: exp,
        otrasDd: [],
      },
    ],
  ]);
}

const NUEVO = DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO;
const COMPLETAR = DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR;

describe("planificarImportacion: empresa sin DD en el evento", () => {
  it("crea la DD con todos sus datos, el representante, los beneficiarios y los links", () => {
    const [plan] = planificarImportacion([respuesta()], new Map());
    expect(plan).toMatchObject({ documento: RUC, accion: DD_MATRIZ_IMPORT_ACCIONES.CREAR, empresaId: null, filas: [2] });
    expect(plan?.datos.map((dato) => [dato.campo, dato.accion])).toEqual([
      [DD_MATRIZ_IMPORT_CAMPOS.PAIS, COMPLETAR],
      [DD_MATRIZ_IMPORT_CAMPOS.ACTIVIDAD, COMPLETAR],
      [DD_MATRIZ_IMPORT_CAMPOS.RELACION, COMPLETAR],
      [DD_MATRIZ_IMPORT_CAMPOS.EMAIL, COMPLETAR],
      [DD_MATRIZ_IMPORT_CAMPOS.ACEPTA_DATOS, COMPLETAR],
      [DD_MATRIZ_IMPORT_CAMPOS.ACEPTA_VERIFICACION, COMPLETAR],
    ]);
    expect(plan?.vinculos.map((vinculo) => [vinculo.tipo, vinculo.persona.nombre, vinculo.rol, vinculo.accion])).toEqual([
      [DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE, "JUAN PEREZ GOMEZ", null, NUEVO],
      [DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO, "ANA TORRES RIOS", DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL, NUEVO],
      [DD_MATRIZ_TIPOS_VINCULO.VINCULADO, "HOLDING SUR S.A.C.", DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA, NUEVO],
    ]);
    expect(plan?.documentos.map((documento) => documento.accion)).toEqual([
      DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO,
      DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO,
    ]);
  });
});

describe("planificarImportacion: DD existente (completar sin pisar)", () => {
  it("completa lo vacio, informa diferencias y no repite documentos ya cargados", () => {
    const exp = expediente({
      paisConstitucion: "Perú",
      actividadEconomica: "6202 - CONSULTORÍA INFORMÁTICA",
      tiposRelacion: [DD_VINCULOS.AUSPICIADOR],
      email: "otro@andina.test",
      aceptaDatos: true,
      documentos: [DD_DOCUMENTOS.FICHA_RUC],
    });
    const [plan] = planificarImportacion([respuesta()], contexto(exp));
    expect(plan?.accion).toBe(DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR);
    expect(plan?.expedienteCodigo).toBe("DD-2026-0107");
    /* Pais igual (ISO y nombre), actividad SUNAT no comparable, correo solo completa. */
    expect(plan?.datos).toMatchObject([
      { campo: DD_MATRIZ_IMPORT_CAMPOS.RELACION, actual: "Auspiciador", excel: "Exhibidor", accion: DD_MATRIZ_IMPORT_DATO_ACCIONES.DIFERENCIA },
      { campo: DD_MATRIZ_IMPORT_CAMPOS.ACEPTA_VERIFICACION, actual: null, excel: "Sí", accion: COMPLETAR },
    ]);
    expect(plan?.documentos.map((documento) => [documento.tipo, documento.accion])).toEqual([
      [DD_DOCUMENTOS.FICHA_RUC, DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.YA_CARGADO],
      [DD_DOCUMENTOS.PODERES, DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO],
    ]);
  });

  it("la actividad del catalogo del formulario si se compara", () => {
    const [plan] = planificarImportacion(
      [respuesta()],
      contexto(expediente({ actividadEconomica: "Servicios de construcción" })),
    );
    expect(plan?.datos.find((dato) => dato.campo === DD_MATRIZ_IMPORT_CAMPOS.ACTIVIDAD)).toMatchObject({
      campo: DD_MATRIZ_IMPORT_CAMPOS.ACTIVIDAD,
      actual: "Servicios de construcción",
      excel: "Servicios de consultoría",
      accion: DD_MATRIZ_IMPORT_DATO_ACCIONES.DIFERENCIA,
    });
  });

  it("mismo representante: completa su documento; otro representante: solo se advierte", () => {
    const sinDocumento = expediente({
      representante: { nombre: "Juan Pérez Gómez", documento: null, tipoDocumento: null, nacionalidad: "PE" },
    });
    const [mismo] = planificarImportacion([respuesta()], contexto(sinDocumento));
    const representante = mismo?.vinculos.find((vinculo) => vinculo.tipo === DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE);
    expect(representante?.accion).toBe(DD_MATRIZ_IMPORT_VINCULO_ACCIONES.COMPLETAR);
    expect(representante?.datos).toMatchObject([
      { campo: DD_MATRIZ_IMPORT_CAMPOS.DOCUMENTO, actual: null, excel: "07300026", accion: COMPLETAR },
    ]);

    const otro = expediente({
      representante: { nombre: "LUIS MORA VIDAL", documento: "25600005", tipoDocumento: "DNI", nacionalidad: null },
    });
    const [distinto] = planificarImportacion([respuesta()], contexto(otro));
    expect(distinto?.vinculos.some((vinculo) => vinculo.tipo === DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE)).toBe(false);
    expect(distinto?.advertencias).toContain(
      `${DD_MATRIZ_IMPORT_MENSAJES.REPRESENTANTE_DISTINTO} (LUIS MORA VIDAL → JUAN PEREZ GOMEZ)`,
    );
  });

  it("beneficiarios ya registrados en la matriz (por documento o nombre) no se repiten", () => {
    const exp = expediente({
      paisConstitucion: "PE",
      actividadEconomica: "Servicios de consultoría",
      tiposRelacion: [DD_VINCULOS.EXHIBIDOR],
      email: "contacto@andina.test",
      aceptaDatos: true,
      aceptaVerificacion: true,
      representante: { nombre: "JUAN PEREZ GOMEZ", documento: "07300026", tipoDocumento: "DNI", nacionalidad: "PERÚ" },
      vinculos: [
        { id: "v1", tipo: DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO, nombre: "Ana Torres", documento: "41.234.567" },
        { id: "v2", tipo: DD_MATRIZ_TIPOS_VINCULO.VINCULADO, nombre: "Holding Sur S.A.C.", documento: null },
      ],
      documentos: [DD_DOCUMENTOS.FICHA_RUC, DD_DOCUMENTOS.PODERES],
    });
    const [plan] = planificarImportacion([respuesta()], contexto(exp));
    expect(plan?.vinculos.map((vinculo) => vinculo.accion)).toEqual([
      DD_MATRIZ_IMPORT_VINCULO_ACCIONES.SIN_CAMBIOS,
      DD_MATRIZ_IMPORT_VINCULO_ACCIONES.SIN_CAMBIOS,
      DD_MATRIZ_IMPORT_VINCULO_ACCIONES.SIN_CAMBIOS,
    ]);
    expect(plan?.datos).toEqual([]);
    expect(plan?.accion).toBe(DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS);
  });

  it("la DD del portal que el cliente aun llena se omite hasta que el usuario decida", () => {
    for (const estado of [DD_ESTADOS.BORRADOR, DD_ESTADOS.PENDIENTE]) {
      const [plan] = planificarImportacion(
        [respuesta()],
        contexto(expediente({ origen: DD_ORIGENES.FLUJO_REGULAR, estado })),
      );
      expect(plan).toMatchObject({
        accion: DD_MATRIZ_IMPORT_ACCIONES.OMITIR,
        motivo: DD_MATRIZ_IMPORT_MENSAJES.PORTAL_EN_CURSO,
        pendiente: true,
        conflictos: [
          {
            tipo: DD_MATRIZ_IMPORT_CONFLICTOS.PORTAL_EN_CURSO,
            recomendada: DD_MATRIZ_IMPORT_DECISIONES.OMITIR,
            elegida: null,
          },
        ],
      });
    }
    const [enRevision] = planificarImportacion(
      [respuesta()],
      contexto(expediente({ origen: DD_ORIGENES.FLUJO_REGULAR, estado: DD_ESTADOS.EN_REVISION })),
    );
    expect(enRevision?.accion).toBe(DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR);
  });

  it("advierte razon social distinta, pais no reconocido y beneficiarios no leidos", () => {
    const [plan] = planificarImportacion(
      [
        respuesta({
          pais: null,
          paisTexto: "Wakanda",
          beneficiariosNoLeidos: ["Ana Torres Rios"],
          avisos: [`${DD_MATRIZ_IMPORT_MENSAJES.LINK_INVALIDO} (Vigencia de poderes)`],
        }),
      ],
      contexto(null, "MINERA COSTA S.A.C."),
    );
    expect(plan?.razonSocial).toBe("MINERA COSTA S.A.C.");
    expect(plan?.advertencias).toEqual([
      `${DD_MATRIZ_IMPORT_MENSAJES.LINK_INVALIDO} (Vigencia de poderes)`,
      `${DD_MATRIZ_IMPORT_MENSAJES.PAIS_NO_RECONOCIDO}: Wakanda`,
      `${DD_MATRIZ_IMPORT_MENSAJES.BENEFICIARIO_NO_LEIDO}: Ana Torres Rios`,
      `${DD_MATRIZ_IMPORT_MENSAJES.RAZON_SOCIAL_DISTINTA} (MINERA COSTA S.A.C.)`,
    ]);
  });

  it("la razon social con otro formato o con nombre comercial no es distinta", () => {
    for (const registrada of [
      "MINERA ANDINA SOCIEDAD ANONIMA CERRADA",
      "MINERA ANDINA SAC",
      "MINERA ANDINA SOCIEDAD ANONIMA CERRADA - ANDINA S.A.C.",
      "Minera Andina S.A.C. - filial en Perú",
    ]) {
      const [plan] = planificarImportacion([respuesta()], contexto(null, registrada));
      expect(plan?.advertencias.some((texto) => texto.startsWith(DD_MATRIZ_IMPORT_MENSAJES.RAZON_SOCIAL_DISTINTA))).toBe(false);
    }
  });

  it("el representante con el nombre en otro orden o el documento sin el cero inicial es el mismo", () => {
    for (const registrado of [
      { nombre: "GOMEZ JUAN PEREZ", documento: null },
      { nombre: "PEREZ GOMEZ JUAN CARLOS", documento: "11111111" },
      { nombre: "J. PEREZ", documento: "7300026" },
    ]) {
      const [plan] = planificarImportacion(
        [respuesta()],
        contexto(expediente({ representante: { ...registrado, tipoDocumento: null, nacionalidad: null } })),
      );
      expect(plan?.advertencias).toEqual([]);
      expect(plan?.vinculos[0]?.tipo).toBe(DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE);
    }
    const [conOtroDocumento] = planificarImportacion(
      [respuesta()],
      contexto(expediente({ representante: { nombre: "JUAN PEREZ GOMEZ", documento: "11111111", tipoDocumento: null, nacionalidad: null } })),
    );
    expect(conOtroDocumento?.vinculos[0]?.datos).toContainEqual(
      expect.objectContaining({
        campo: DD_MATRIZ_IMPORT_CAMPOS.DOCUMENTO,
        actual: "11111111",
        excel: "07300026",
        accion: DD_MATRIZ_IMPORT_DATO_ACCIONES.DIFERENCIA,
      }),
    );
  });
});

describe("respuestas repetidas de un mismo RUC", () => {
  it("manda la mas reciente y las anteriores solo completan lo que falta", () => {
    const antigua = respuesta({
      fila: 3,
      fecha: new Date("2026-09-01T15:00:00.000Z"),
      tiposRelacion: [DD_VINCULOS.PROVEEDOR],
      documentos: [
        { tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha-vieja" },
        { tipo: DD_DOCUMENTOS.DECLARACION_JURADA, url: "https://drive.google.com/open?id=dj" },
      ],
      aceptaVerificacion: true,
    });
    const reciente = respuesta({
      fila: 9,
      fecha: new Date("2026-10-15T15:00:00.000Z"),
      documentos: [{ tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha-nueva" }],
      aceptaVerificacion: false,
      email: null,
    });
    const combinada = combinarRespuestas([antigua, reciente]);
    expect(combinada.fila).toBe(9);
    expect(combinada.tiposRelacion).toEqual([DD_VINCULOS.EXHIBIDOR]);
    expect(combinada.aceptaVerificacion).toBe(true);
    expect(combinada.email).toBe("contacto@andina.test");
    expect(combinada.documentos).toEqual([
      { tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha-nueva" },
      { tipo: DD_DOCUMENTOS.DECLARACION_JURADA, url: "https://drive.google.com/open?id=dj" },
    ]);

    const planes = planificarImportacion([reciente, antigua], new Map());
    expect(planes).toHaveLength(1);
    expect(planes[0]?.filas).toEqual([3, 9]);
    expect(planes[0]?.fecha?.toISOString()).toBe("2026-10-15T15:00:00.000Z");
    expect(planes[0]?.conflictos[0]).toMatchObject({
      tipo: DD_MATRIZ_IMPORT_CONFLICTOS.RESPUESTA_REPETIDA,
      mensaje: `${DD_MATRIZ_IMPORT_MENSAJES.RESPUESTA_REPETIDA} (filas 3, 9)`,
      recomendada: DD_MATRIZ_IMPORT_DECISIONES.COMBINAR,
      elegida: null,
    });
    expect(planes[0]?.conflictos[0]?.opciones.map((opcion) => opcion.valor)).toEqual([
      DD_MATRIZ_IMPORT_DECISIONES.COMBINAR,
      "usar_fila:9",
      "usar_fila:3",
    ]);
    expect(planes[0]?.pendiente).toBe(true);
  });
});
