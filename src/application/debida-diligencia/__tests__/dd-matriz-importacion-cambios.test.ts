import { describe, expect, it } from "vitest";
import {
  cambiosImportacion,
  historialImportacion,
  sinCambios,
} from "../dd-matriz-importacion-cambios";
import { planificarImportacion } from "../dd-matriz-importacion-plan";
import {
  DD_ACTIVIDADES_ECONOMICAS,
  DD_DOCUMENTOS,
  DD_ESTADOS,
  DD_MATRIZ_IMPORT_COINCIDENCIAS,
  DD_MATRIZ_IMPORT_LARGOS,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_MATRIZ_TIPOS_VINCULO,
  DD_ORIGENES,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_TIPOS_VINCULO_PERSONA,
  DD_VINCULOS,
} from "@/lib/shared/constants";
import type {
  DdMatrizImportContexto,
  DdMatrizImportEmpresaPlan,
  DdMatrizImportExpedienteActual,
  DdMatrizImportRespuesta,
} from "@/domain/models/dd-matriz-importacion";

/* Datos ficticios. */
const RUC = "20100023456";
const ACTIVIDAD = DD_ACTIVIDADES_ECONOMICAS[0] as string;

const respuesta = (cambios: Partial<DdMatrizImportRespuesta> = {}): DdMatrizImportRespuesta => ({
  fila: 2,
  fecha: new Date("2026-10-01T22:00:00.000Z"),
  documentoEmpresa: RUC,
  razonSocial: "MINERA ANDINA S.A.C.",
  aceptaDatos: true,
  aceptaVerificacion: true,
  tiposRelacion: [DD_VINCULOS.OTRO],
  tipoRelacionOtro: "Patrocinio académico",
  pais: "CL",
  paisTexto: "Chile",
  actividadEconomica: ACTIVIDAD,
  actividadEconomicaOtro: null,
  representante: {
    nombre: "JUAN PEREZ GOMEZ",
    documento: "07300026",
    tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI,
    nacionalidad: "Peruana",
  },
  beneficiarios: [
    {
      nombre: "ANA TORRES RIOS",
      documento: "41234567",
      tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI,
      nacionalidad: null,
      porcentaje: null,
      rol: DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
    },
    {
      nombre: "INVERSIONES SUR S.A.",
      documento: "20500011122",
      tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.RUC,
      nacionalidad: "Perú",
      porcentaje: 40,
      rol: DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA,
    },
  ],
  beneficiariosNoLeidos: [],
  documentos: [
    { tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha" },
    { tipo: DD_DOCUMENTOS.PODERES, url: "https://drive.google.com/open?id=poderes" },
  ],
  email: "contacto@minera.test",
  avisos: [],
  ...cambios,
});

const expediente = (cambios: Partial<DdMatrizImportExpedienteActual> = {}): DdMatrizImportExpedienteActual => ({
  id: "dd-1",
  codigo: "DD-2026-0007",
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
  ...cambios,
});

function plan(fila: DdMatrizImportRespuesta, actual: DdMatrizImportExpedienteActual | null = null): DdMatrizImportEmpresaPlan {
  const contexto: DdMatrizImportContexto = {
    documento: fila.documentoEmpresa,
    empresa: actual ? { id: "emp-1", razonSocial: fila.razonSocial, pais: "PE" } : null,
    coincidencia: actual ? DD_MATRIZ_IMPORT_COINCIDENCIAS.EXACTA : null,
    candidatos: [],
    expediente: actual,
    otrasDd: [],
  };
  const [resultado] = planificarImportacion([fila], new Map([[fila.documentoEmpresa, contexto]]));
  if (!resultado) throw new Error("sin plan");
  return resultado;
}

describe("cambiosImportacion", () => {
  it("DD nueva: todos los datos de la respuesta, representante, beneficiarios y documentos", () => {
    const cambios = cambiosImportacion(plan(respuesta()));
    expect(cambios.expediente).toEqual({
      /* Con RUC peruano el pais de constitucion es Peru, aunque el formulario diga otro. */
      paisConstitucion: "PE",
      actividadEconomica: ACTIVIDAD,
      actividadEconomicaOtro: null,
      tipoRelacionComercial: [DD_VINCULOS.OTRO],
      tipoRelacionComercialOtro: "Patrocinio académico",
      emailRepresentante: "contacto@minera.test",
      aceptaDatos: true,
      aceptaVerificacion: true,
      representanteNombre: "JUAN PEREZ GOMEZ",
      representanteDocumento: "07300026",
      representanteTipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI,
      representanteNacionalidad: "Peruana",
    });
    expect(cambios.beneficiarios).toEqual([
      {
        nombre: "ANA TORRES RIOS",
        documento: "41234567",
        tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI,
        /* Las columnas no admiten null: sin dato quedan vacia y en 0. */
        nacionalidad: "",
        porcentaje: 0,
        tipoVinculoPersona: DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
      },
      {
        nombre: "INVERSIONES SUR S.A.",
        documento: "20500011122",
        tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.RUC,
        nacionalidad: "Perú",
        porcentaje: 40,
        tipoVinculoPersona: DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA,
      },
    ]);
    expect(cambios.documentos).toEqual([
      { tipo: DD_DOCUMENTOS.FICHA_RUC, nombre: "Ficha RUC o identificación fiscal", url: "https://drive.google.com/open?id=ficha" },
      {
        tipo: DD_DOCUMENTOS.PODERES,
        nombre: "Vigencia de poderes del representante legal",
        url: "https://drive.google.com/open?id=poderes",
      },
    ]);
    /* Pais, actividad, relacion, correo y los dos consentimientos. */
    expect(cambios.resumen).toEqual({ datos: 6, vinculos: 3, documentos: 2 });
    expect(sinCambios(cambios)).toBe(false);
  });

  it("una empresa extranjera guarda el ISO del pais del formulario", () => {
    const cambios = cambiosImportacion(plan(respuesta({ documentoEmpresa: "76123456K" })));
    expect(cambios.expediente.paisConstitucion).toBe("CL");
  });

  it("DD existente: solo lo vacio; las diferencias y lo ya cargado no se graban", () => {
    const actual = expediente({
      paisConstitucion: "PE",
      tiposRelacion: [DD_VINCULOS.EXHIBIDOR],
      email: "otro@minera.test",
      aceptaDatos: true,
      representante: { nombre: "Juan Perez Gomez", documento: null, tipoDocumento: null, nacionalidad: "Perú" },
      vinculos: [{ id: "v-1", tipo: DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO, nombre: "ANA TORRES RIOS", documento: "41234567" }],
      documentos: [DD_DOCUMENTOS.FICHA_RUC],
    });
    const cambios = cambiosImportacion(plan(respuesta(), actual));
    expect(cambios.expediente).toEqual({
      actividadEconomica: ACTIVIDAD,
      actividadEconomicaOtro: null,
      aceptaVerificacion: true,
      representanteDocumento: "07300026",
      representanteTipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI,
    });
    expect(cambios.beneficiarios.map((beneficiario) => beneficiario.documento)).toEqual(["20500011122"]);
    expect(cambios.documentos.map((documento) => documento.tipo)).toEqual([DD_DOCUMENTOS.PODERES]);
    /* Actividad, consentimiento y documento del representante. */
    expect(cambios.resumen).toEqual({ datos: 3, vinculos: 1, documentos: 1 });
  });

  it("no repite un beneficiario con el mismo documento ni guarda links demasiado largos", () => {
    const fila = respuesta();
    const repetido = { ...fila.beneficiarios[0]!, nombre: "ANA TORRES" };
    const cambios = cambiosImportacion(
      plan({
        ...fila,
        beneficiarios: [...fila.beneficiarios, repetido],
        documentos: [{ tipo: DD_DOCUMENTOS.FICHA_RUC, url: `https://drive.google.com/open?id=${"x".repeat(DD_MATRIZ_IMPORT_LARGOS.URL)}` }],
      }),
    );
    expect(cambios.beneficiarios.map((beneficiario) => beneficiario.documento)).toEqual(["41234567", "20500011122"]);
    expect(cambios.documentos).toEqual([]);
  });

  it("nunca recorta: lo que no cabe en su columna no se graba", () => {
    const fila = respuesta();
    const cambios = cambiosImportacion(
      plan({
        ...fila,
        representante: { nombre: "N".repeat(DD_MATRIZ_IMPORT_LARGOS.NOMBRE + 1), documento: "07300026", tipoDocumento: null, nacionalidad: null },
        beneficiarios: [{ ...fila.beneficiarios[0]!, documento: "9".repeat(DD_MATRIZ_IMPORT_LARGOS.DOCUMENTO_BENEFICIARIO + 1) }],
        email: `${"c".repeat(DD_MATRIZ_IMPORT_LARGOS.EMAIL)}@minera.test`,
      }),
    );
    expect(cambios.expediente).not.toHaveProperty("representanteNombre");
    expect(cambios.expediente).not.toHaveProperty("representanteDocumento");
    expect(cambios.expediente).not.toHaveProperty("emailRepresentante");
    expect(cambios.beneficiarios).toEqual([]);
  });

  it("el porcentaje se graba con 2 decimales, como su columna Decimal(5,2)", () => {
    const fila = respuesta();
    const cambios = cambiosImportacion(
      plan({
        ...fila,
        beneficiarios: [
          { ...fila.beneficiarios[0]!, porcentaje: 99.998 },
          { ...fila.beneficiarios[1]!, porcentaje: 33.333 },
        ],
      }),
    );
    expect(cambios.beneficiarios.map((beneficiario) => beneficiario.porcentaje)).toEqual([100, 33.33]);
  });

  it("sin nada nuevo no hay cambios", () => {
    const fila = respuesta({ beneficiarios: [], documentos: [], representante: null, email: null });
    const actual = expediente({
      paisConstitucion: "PE",
      actividadEconomica: ACTIVIDAD,
      tiposRelacion: [DD_VINCULOS.OTRO],
      tipoRelacionOtro: "Patrocinio académico",
      aceptaDatos: true,
      aceptaVerificacion: true,
    });
    expect(sinCambios(cambiosImportacion(plan(fila, actual)))).toBe(true);
  });
});

describe("historialImportacion", () => {
  it("resume archivo, filas y lo agregado, con el lote en metadata", () => {
    const empresa = plan(respuesta());
    const historial = historialImportacion(empresa, cambiosImportacion(empresa), { id: "lote-1", archivo: "respuestas.xlsx" });
    expect(historial).toEqual({
      titulo: DD_MATRIZ_IMPORT_MENSAJES.HISTORIAL_TITULO,
      detalle: "Archivo «respuestas.xlsx» (fila 2): 3 vínculo(s), 2 documento(s) y 6 dato(s).",
      metadata: {
        loteId: "lote-1",
        archivo: "respuestas.xlsx",
        filas: [2],
        vinculos: 3,
        documentos: 2,
        datos: 6,
        decisiones: {},
        desmarcados: [],
      },
    });
  });
});
