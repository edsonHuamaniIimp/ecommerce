import { describe, expect, it } from "vitest";
import {
  claveDocumentoPersona,
  fechaHoraFormulario,
  leerActividad,
  leerRelacion,
  leerRespuestasFormulario,
  urlCelda,
  type DdMatrizFilaHoja,
} from "../dd-matriz-importacion";
import {
  DD_ACTIVIDAD_OTRO,
  DD_DOCUMENTOS,
  DD_FORMULARIO_COLUMNAS,
  DD_FORMULARIO_COLUMNAS_DEF,
  DD_MATRIZ_IMPORT_LARGOS,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_TIPOS_VINCULO_PERSONA,
  DD_VINCULOS,
  type DdFormularioColumna,
} from "@/lib/shared/constants";
import type { DdMatrizImportLectura } from "@/domain/models/dd-matriz-importacion";

/* Datos ficticios. */
type Respuesta = Partial<Record<DdFormularioColumna, unknown>>;

const ENCABEZADOS = DD_FORMULARIO_COLUMNAS_DEF.map((definicion) => definicion.encabezado);

const C = DD_FORMULARIO_COLUMNAS;

const RESPUESTA: Respuesta = {
  [C.FECHA]: new Date(Date.UTC(2026, 9, 1, 17, 2, 51)),
  [C.ACEPTA_DATOS]: "Sí, acepto",
  [C.ACEPTA_VERIFICACION]: "Sí, acepto",
  [C.RELACION]: "Auspiciador, Exhibidor",
  [C.RAZON_SOCIAL]: "MINERA ANDINA S.A.C.",
  [C.DOCUMENTO]: "20100023456",
  [C.PAIS]: "Perú",
  [C.ACTIVIDAD]: "Servicios de consultoría",
  [C.REPRESENTANTE_NOMBRE]: "ANA TORRES RIOS",
  [C.REPRESENTANTE_DOCUMENTO]: "41234567",
  [C.REPRESENTANTE_NACIONALIDAD]: "Peruana",
  [C.BENEFICIARIOS]: "ANA TORRES RIOS / 41234567 / PERUANA / 60%\nHOLDING SUR S.A.C. / 20100099991 / PERÚ / 40%",
  [C.DOC_FICHA_RUC]: "https://drive.google.com/open?id=ficha-1",
  [C.DOC_PODERES]: "https://drive.google.com/open?id=poderes-1",
  [C.EMAIL]: "contacto@andina.test",
};

/** Hoja con los encabezados del formulario en la fila 1 y una respuesta por fila. */
function hoja(respuestas: Respuesta[], encabezados: string[] = ENCABEZADOS): DdMatrizFilaHoja[] {
  const columnas = DD_FORMULARIO_COLUMNAS_DEF.map((definicion) => encabezados.indexOf(definicion.encabezado));
  return [
    { numero: 1, celdas: encabezados },
    ...respuestas.map((respuesta, i) => {
      const celdas: unknown[] = encabezados.map(() => null);
      DD_FORMULARIO_COLUMNAS_DEF.forEach((definicion, j) => {
        const indice = columnas[j] ?? -1;
        if (indice >= 0 && definicion.columna in respuesta) celdas[indice] = respuesta[definicion.columna];
      });
      return { numero: i + 2, celdas };
    }),
  ];
}

function leer(filas: DdMatrizFilaHoja[]): DdMatrizImportLectura {
  const resultado = leerRespuestasFormulario(filas);
  if (!resultado.ok) throw new Error(resultado.mensaje);
  return resultado.lectura;
}

describe("leerRespuestasFormulario", () => {
  it("lee una respuesta completa del formulario", () => {
    const { filas, errores, columnasFaltantes } = leer(hoja([RESPUESTA]));
    expect(errores).toEqual([]);
    expect(columnasFaltantes).toEqual([]);
    const [respuesta] = filas;
    expect(respuesta).toMatchObject({
      fila: 2,
      documentoEmpresa: "20100023456",
      razonSocial: "MINERA ANDINA S.A.C.",
      aceptaDatos: true,
      aceptaVerificacion: true,
      tiposRelacion: [DD_VINCULOS.AUSPICIADOR, DD_VINCULOS.EXHIBIDOR],
      tipoRelacionOtro: null,
      pais: "PE",
      paisTexto: "Perú",
      actividadEconomica: "Servicios de consultoría",
      actividadEconomicaOtro: null,
      email: "contacto@andina.test",
      avisos: [],
      beneficiariosNoLeidos: [],
    });
    /* 17:02:51 en Lima son las 22:02:51 UTC. */
    expect(respuesta?.fecha?.toISOString()).toBe("2026-10-01T22:02:51.000Z");
    expect(respuesta?.representante).toEqual({
      nombre: "ANA TORRES RIOS",
      documento: "41234567",
      tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI,
      nacionalidad: "Peruana",
    });
    expect(respuesta?.beneficiarios.map((b) => [b.nombre, b.documento, b.porcentaje, b.rol])).toEqual([
      ["ANA TORRES RIOS", "41234567", 60, DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL],
      ["HOLDING SUR S.A.C.", "20100099991", 40, DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA],
    ]);
    expect(respuesta?.documentos).toEqual([
      { tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha-1" },
      { tipo: DD_DOCUMENTOS.PODERES, url: "https://drive.google.com/open?id=poderes-1" },
    ]);
  });

  it("ubica las columnas aunque cambien de orden y avisa las preguntas que faltan", () => {
    const sinCorreoNiDeclaracion = ENCABEZADOS.filter(
      (_, i) =>
        DD_FORMULARIO_COLUMNAS_DEF[i]?.columna !== C.EMAIL && DD_FORMULARIO_COLUMNAS_DEF[i]?.columna !== C.DOC_DECLARACION,
    ).reverse();
    const { filas, columnasFaltantes } = leer(hoja([RESPUESTA], sinCorreoNiDeclaracion));
    expect(filas[0]?.documentoEmpresa).toBe("20100023456");
    expect(filas[0]?.email).toBeNull();
    expect(columnasFaltantes).toEqual(["Declaración jurada de compromiso", "Correo electrónico"]);
  });

  it("sin las columnas obligatorias o sin respuestas no hay lectura", () => {
    const sinRuc = ENCABEZADOS.filter((_, i) => DD_FORMULARIO_COLUMNAS_DEF[i]?.columna !== C.DOCUMENTO);
    expect(leerRespuestasFormulario(hoja([RESPUESTA], sinRuc))).toEqual({
      ok: false,
      mensaje: DD_MATRIZ_IMPORT_MENSAJES.SIN_ENCABEZADOS,
    });
    expect(leerRespuestasFormulario(hoja([]))).toEqual({ ok: false, mensaje: DD_MATRIZ_IMPORT_MENSAJES.SIN_FILAS });
  });

  it("rechaza identificadores fiscales sin numeros o RUC peruanos incompletos", () => {
    const { filas, errores } = leer(
      hoja([
        { ...RESPUESTA, [C.DOCUMENTO]: "MINERA ANDINA SAC" },
        { ...RESPUESTA, [C.DOCUMENTO]: "2010002345" },
        { ...RESPUESTA, [C.DOCUMENTO]: "" },
        { ...RESPUESTA, [C.RAZON_SOCIAL]: "" },
      ]),
    );
    expect(filas).toEqual([]);
    expect(errores).toEqual([
      {
        fila: 2,
        documento: "MINERA ANDINA SAC",
        mensaje: `${DD_MATRIZ_IMPORT_MENSAJES.FILA_DOCUMENTO_INVALIDO}: ${DD_MATRIZ_IMPORT_MENSAJES.DOCUMENTO_SIN_NUMEROS}`,
      },
      {
        fila: 3,
        documento: "2010002345",
        mensaje: `${DD_MATRIZ_IMPORT_MENSAJES.FILA_DOCUMENTO_INVALIDO}: ${DD_MATRIZ_IMPORT_MENSAJES.RUC_PERUANO_INVALIDO}`,
      },
      { fila: 4, documento: "", mensaje: DD_MATRIZ_IMPORT_MENSAJES.FILA_SIN_DOCUMENTO },
      { fila: 5, documento: "20100023456", mensaje: DD_MATRIZ_IMPORT_MENSAJES.FILA_SIN_RAZON_SOCIAL },
    ]);
  });

  it("toma el RUC escrito dentro de una frase y acepta identificadores extranjeros", () => {
    const { filas, errores } = leer(
      hoja([
        { ...RESPUESTA, [C.DOCUMENTO]: "Número de RUC: 20100023456" },
        { ...RESPUESTA, [C.DOCUMENTO]: "77.025.800-1", [C.PAIS]: "Chile" },
      ]),
    );
    expect(errores).toEqual([]);
    expect(filas.map((fila) => [fila.documentoEmpresa, fila.pais])).toEqual([
      ["20100023456", "PE"],
      ["770258001", "CL"],
    ]);
  });

  it("avisa lo que no reconoce sin perder la respuesta", () => {
    const { filas } = leer(
      hoja([
        {
          ...RESPUESTA,
          [C.ACEPTA_VERIFICACION]: "",
          [C.RELACION]: "Exhibidor, Comprador",
          [C.ACTIVIDAD]: "Minería artesanal",
          [C.REPRESENTANTE_DOCUMENTO]: "Dato reservado",
          [C.BENEFICIARIOS]: "Ana Torres Rios",
          [C.DOC_PODERES]: "pendiente de envío",
          [C.EMAIL]: "sin correo",
        },
      ]),
    );
    const [respuesta] = filas;
    expect(respuesta).toMatchObject({
      aceptaVerificacion: false,
      tiposRelacion: [DD_VINCULOS.EXHIBIDOR, DD_VINCULOS.OTRO],
      tipoRelacionOtro: "Comprador",
      actividadEconomica: DD_ACTIVIDAD_OTRO,
      actividadEconomicaOtro: "Minería artesanal",
      beneficiarios: [],
      beneficiariosNoLeidos: ["Ana Torres Rios"],
      email: null,
    });
    expect(respuesta?.representante).toMatchObject({ nombre: "ANA TORRES RIOS", documento: null, tipoDocumento: null });
    expect(respuesta?.documentos.map((documento) => documento.tipo)).toEqual([DD_DOCUMENTOS.FICHA_RUC]);
    expect(respuesta?.avisos).toEqual([
      `${DD_MATRIZ_IMPORT_MENSAJES.RELACION_NO_RECONOCIDA}: Comprador`,
      `${DD_MATRIZ_IMPORT_MENSAJES.ACTIVIDAD_NO_RECONOCIDA}: Minería artesanal`,
      `${DD_MATRIZ_IMPORT_MENSAJES.REPRESENTANTE_DOCUMENTO_NO_LEIDO}: Dato reservado`,
      `${DD_MATRIZ_IMPORT_MENSAJES.LINK_INVALIDO} (Vigencia de poderes)`,
    ]);
  });

  it("el carnet de extranjeria y el pasaporte del representante se reconocen", () => {
    const { filas } = leer(
      hoja([
        { ...RESPUESTA, [C.REPRESENTANTE_DOCUMENTO]: "002900022" },
        { ...RESPUESTA, [C.REPRESENTANTE_DOCUMENTO]: "Pasaporte YB6900019" },
      ]),
    );
    expect(filas.map((fila) => fila.representante?.tipoDocumento)).toEqual([
      DD_TIPOS_DOCUMENTO_VINCULO.CARNE_EXTRANJERIA,
      DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE,
    ]);
  });

  it("una razon social que no cabe en la empresa es error de fila (no se recorta)", () => {
    const larga = `MINERA ${"MUY LARGA ".repeat(25)}S.A.C.`;
    const { filas, errores } = leer(hoja([{ ...RESPUESTA, [C.RAZON_SOCIAL]: larga }]));
    expect(larga.length).toBeGreaterThan(DD_MATRIZ_IMPORT_LARGOS.RAZON_SOCIAL);
    expect(filas).toEqual([]);
    expect(errores).toEqual([{ fila: 2, documento: "20100023456", mensaje: DD_MATRIZ_IMPORT_MENSAJES.RAZON_SOCIAL_LARGA }]);
  });

  it("lo que no cabe en su columna de la BD no se importa y queda como aviso", () => {
    const largo = (n: number) => "X".repeat(n + 1);
    const { filas } = leer(
      hoja([
        {
          ...RESPUESTA,
          [C.RELACION]: `Exhibidor, ${largo(DD_MATRIZ_IMPORT_LARGOS.OTRO)}`,
          [C.ACTIVIDAD]: "Otro",
          [C.ACTIVIDAD_OTRO]: largo(DD_MATRIZ_IMPORT_LARGOS.OTRO),
          [C.REPRESENTANTE_DOCUMENTO]: `AB${"1".repeat(DD_MATRIZ_IMPORT_LARGOS.DOCUMENTO_REPRESENTANTE)}`,
          [C.REPRESENTANTE_NACIONALIDAD]: largo(DD_MATRIZ_IMPORT_LARGOS.NACIONALIDAD),
          [C.BENEFICIARIOS]: `ANA TORRES RIOS / 41234567 / PERUANA / 60%\nLUIS PAZ / ${"7".repeat(DD_MATRIZ_IMPORT_LARGOS.DOCUMENTO_BENEFICIARIO + 1)} / PERUANA / 40%`,
          [C.DOC_PODERES]: `https://drive.google.com/open?id=${largo(DD_MATRIZ_IMPORT_LARGOS.URL)}`,
        },
        { ...RESPUESTA, [C.REPRESENTANTE_NOMBRE]: largo(DD_MATRIZ_IMPORT_LARGOS.NOMBRE) },
      ]),
    );
    const [respuesta, sinRepresentante] = filas;
    expect(respuesta).toMatchObject({
      /* «Otro» sin su detalle no se importa: queda el tipo del catalogo. */
      tiposRelacion: [DD_VINCULOS.EXHIBIDOR],
      tipoRelacionOtro: null,
      actividadEconomica: null,
      actividadEconomicaOtro: null,
    });
    expect(respuesta?.representante).toMatchObject({ nombre: "ANA TORRES RIOS", documento: null, tipoDocumento: null, nacionalidad: null });
    expect(respuesta?.beneficiarios.map((beneficiario) => beneficiario.documento)).toEqual(["41234567"]);
    expect(respuesta?.documentos.map((documento) => documento.tipo)).toEqual([DD_DOCUMENTOS.FICHA_RUC]);
    const noCaben = respuesta?.avisos.filter((aviso) => aviso.startsWith(DD_MATRIZ_IMPORT_MENSAJES.NO_CABE)) ?? [];
    expect(noCaben).toHaveLength(6);
    expect(noCaben).toContain(
      `${DD_MATRIZ_IMPORT_MENSAJES.NO_CABE} (Detalle de la actividad (Otro): ${DD_MATRIZ_IMPORT_LARGOS.OTRO + 1} de ${DD_MATRIZ_IMPORT_LARGOS.OTRO} caracteres)`,
    );
    expect(sinRepresentante?.representante).toBeNull();
    expect(sinRepresentante?.avisos).toEqual([
      `${DD_MATRIZ_IMPORT_MENSAJES.NO_CABE} (Representante legal: ${DD_MATRIZ_IMPORT_LARGOS.NOMBRE + 1} de ${DD_MATRIZ_IMPORT_LARGOS.NOMBRE} caracteres)`,
    ]);
  });

  it("un correo con arroba pero mal escrito no se importa y se avisa; sin arroba no hay correo", () => {
    const { filas } = leer(hoja([{ ...RESPUESTA, [C.EMAIL]: "contacto@andina" }, { ...RESPUESTA, [C.EMAIL]: "-" }]));
    expect(filas.map((fila) => fila.email)).toEqual([null, null]);
    expect(filas[0]?.avisos).toEqual([DD_MATRIZ_IMPORT_MENSAJES.EMAIL_INVALIDO]);
    expect(filas[1]?.avisos).toEqual([]);
  });

  it("lee las celdas como las exporta Google: numeros e hipervinculos", () => {
    const { filas } = leer(
      hoja([
        {
          ...RESPUESTA,
          [C.DOCUMENTO]: 20100023456,
          [C.REPRESENTANTE_DOCUMENTO]: 41234567,
          [C.DOC_FICHA_RUC]: { text: "https://drive.google.com/open?id=ficha-1", hyperlink: "https://drive.google.com/open?id=ficha-1" },
        },
      ]),
    );
    expect(filas[0]).toMatchObject({ documentoEmpresa: "20100023456", representante: { documento: "41234567" } });
    expect(filas[0]?.documentos[0]).toEqual({ tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha-1" });
  });

  it("quita la etiqueta de SUNAT del documento tributario de un no domiciliado", () => {
    const { filas } = leer(
      hoja([{ ...RESPUESTA, [C.BENEFICIARIOS]: "HOLDING NORTE LIMITED / DOC.TRIB.NO.DOM.SIN.RUC-7654321-8-01 / CHILE / 100%" }]),
    );
    expect(filas[0]?.beneficiarios.map((beneficiario) => beneficiario.documento)).toEqual(["7654321-8-01"]);
  });
});

describe("utilidades de celdas del formulario", () => {
  it("la marca temporal de Lima pasa a UTC (fecha de Excel o numero serial)", () => {
    expect(fechaHoraFormulario(new Date(Date.UTC(2026, 9, 1, 23, 30)))?.toISOString()).toBe("2026-10-02T04:30:00.000Z");
    /* 46296.5 = 01/10/2026 12:00 en el sistema de fechas de Excel. */
    expect(fechaHoraFormulario(46296.5)?.toISOString()).toBe("2026-10-01T17:00:00.000Z");
    expect(fechaHoraFormulario("01/10/2026")?.toISOString()).toBe("2026-10-01T05:00:00.000Z");
    /* Escrita como texto en la plantilla, con hora de Lima. */
    expect(fechaHoraFormulario("01/10/2026 17:02:51")?.toISOString()).toBe("2026-10-01T22:02:51.000Z");
    expect(fechaHoraFormulario("1/10/2026 7:05")?.toISOString()).toBe("2026-10-01T12:05:00.000Z");
    expect(fechaHoraFormulario("01/10/2026 25:00")).toBeNull();
    expect(fechaHoraFormulario("")).toBeNull();
  });

  it("el link sale del hipervinculo o de la primera URL del texto", () => {
    expect(urlCelda({ text: "ficha.pdf", hyperlink: "https://drive.google.com/file/d/abc/view" })).toBe(
      "https://drive.google.com/file/d/abc/view",
    );
    expect(urlCelda("https://drive.google.com/open?id=1, https://drive.google.com/open?id=2")).toBe(
      "https://drive.google.com/open?id=1",
    );
    expect(urlCelda("sin link")).toBeNull();
  });

  it("relacion y actividad del catalogo; lo demas va como Otro", () => {
    expect(leerRelacion("Media Partner, Proveedor")).toEqual({
      tipos: [DD_VINCULOS.MEDIA_PARTNER, DD_VINCULOS.PROVEEDOR],
      otro: null,
      desconocidos: [],
    });
    expect(leerActividad("PRODUCCIÓN DE ENERGÍA Y PRODUCTOS DE SERVICIOS PÚBLICOS", null)).toEqual({
      actividad: "Producción de energía y servicios públicos",
      otro: null,
      fueraDeCatalogo: false,
    });
    expect(leerActividad(DD_ACTIVIDAD_OTRO, "Seguridad privada")).toEqual({
      actividad: DD_ACTIVIDAD_OTRO,
      otro: "Seguridad privada",
      fueraDeCatalogo: false,
    });
  });

  it("la clave de documento ignora puntos, guiones y mayusculas", () => {
    expect(claveDocumentoPersona("77.025.800-1")).toBe("770258001");
    expect(claveDocumentoPersona(" yb69 ")).toBe("YB69");
  });

  it("la clave de documento ignora los ceros a la izquierda que Excel suele quitar", () => {
    expect(claveDocumentoPersona("045982810")).toBe(claveDocumentoPersona("45982810"));
    expect(claveDocumentoPersona("000")).toBe("");
  });
});
