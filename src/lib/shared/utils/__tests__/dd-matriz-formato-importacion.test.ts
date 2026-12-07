import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { armarFormatoImportacion } from "../dd-matriz-excel";
import { leerExcelMatrizImportacion } from "@/lib/server/dd-matriz-importacion-excel";
import {
  DD_DOCUMENTOS,
  DD_FORMULARIO,
  DD_FORMULARIO_COLUMNAS,
  DD_FORMULARIO_COLUMNAS_DEF,
  DD_MATRIZ_IMPORT_MENSAJES,
  type DdFormularioColumna,
} from "@/lib/shared/constants";

async function cargarFormato(): Promise<ExcelJS.Workbook> {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load((await armarFormatoImportacion()) as unknown as ExcelJS.Buffer);
  return libro;
}

/** Columna (base 1) de una pregunta del formulario en el formato. */
const columnaDe = (columna: DdFormularioColumna): number =>
  DD_FORMULARIO_COLUMNAS_DEF.findIndex((definicion) => definicion.columna === columna) + 1;

const C = DD_FORMULARIO_COLUMNAS;

describe("formato de importacion (respuestas del formulario)", () => {
  it("trae en la fila 1 las preguntas del formulario y una hoja de instrucciones", async () => {
    const [datos, instrucciones] = (await cargarFormato()).worksheets;
    expect(datos?.name).toBe(DD_FORMULARIO.FORMATO_HOJA_DATOS);
    expect(instrucciones?.name).toBe(DD_FORMULARIO.FORMATO_HOJA_INSTRUCCIONES);
    const encabezados = DD_FORMULARIO_COLUMNAS_DEF.map((_, i) => datos?.getRow(1).getCell(i + 1).value);
    expect(encabezados).toEqual(DD_FORMULARIO_COLUMNAS_DEF.map((definicion) => definicion.encabezado));
  });

  it("deja documentos como texto, la marca temporal con hora y el consentimiento como lista", async () => {
    const datos = (await cargarFormato()).worksheets[0];
    expect(datos?.getCell(2, columnaDe(C.DOCUMENTO)).numFmt).toBe("@");
    expect(datos?.getCell(2, columnaDe(C.REPRESENTANTE_DOCUMENTO)).numFmt).toBe("@");
    expect(datos?.getCell(2, columnaDe(C.FECHA)).numFmt).toBe("dd/mm/yyyy hh:mm:ss");
    const lista = datos?.getCell(2, columnaDe(C.ACEPTA_DATOS)).dataValidation;
    expect(lista?.type).toBe("list");
    expect(lista?.formulae).toEqual(['"Sí, acepto"']);
  });

  it("vacio no tiene respuestas y la hoja de instrucciones no se lee como datos", async () => {
    await expect(leerExcelMatrizImportacion(Buffer.from(await armarFormatoImportacion()))).rejects.toMatchObject({
      message: DD_MATRIZ_IMPORT_MENSAJES.SIN_FILAS,
    });
  });

  it("llenado se importa completo", async () => {
    const libro = await cargarFormato();
    const datos = libro.worksheets[0];
    if (!datos) throw new Error("sin hoja de datos");
    const valores: Partial<Record<DdFormularioColumna, ExcelJS.CellValue>> = {
      [C.FECHA]: new Date(Date.UTC(2026, 9, 1, 9, 15)),
      [C.ACEPTA_DATOS]: "Sí, acepto",
      [C.RELACION]: "Proveedor",
      [C.RAZON_SOCIAL]: "MINERA ANDINA S.A.C.",
      [C.DOCUMENTO]: "20100023456",
      [C.PAIS]: "PERÚ",
      [C.REPRESENTANTE_NOMBRE]: "JUAN PEREZ GOMEZ",
      [C.REPRESENTANTE_DOCUMENTO]: "07300026",
      [C.BENEFICIARIOS]: "JUAN PEREZ GOMEZ / 07300026 / PERUANA / 100%",
      [C.DOC_DECLARACION]: { text: "dj.pdf", hyperlink: "https://drive.google.com/open?id=dj-1" },
    };
    for (const [columna, valor] of Object.entries(valores)) {
      datos.getCell(2, columnaDe(columna as DdFormularioColumna)).value = valor ?? null;
    }

    const { lectura } = await leerExcelMatrizImportacion(Buffer.from((await libro.xlsx.writeBuffer()) as ArrayBuffer));

    expect(lectura.errores).toEqual([]);
    expect(lectura.columnasFaltantes).toEqual([]);
    const [respuesta] = lectura.filas;
    expect(respuesta).toMatchObject({ fila: 2, documentoEmpresa: "20100023456", pais: "PE", aceptaDatos: true });
    expect(respuesta?.fecha?.toISOString()).toBe("2026-10-01T14:15:00.000Z");
    expect(respuesta?.representante?.documento).toBe("07300026");
    expect(respuesta?.beneficiarios.map((b) => b.documento)).toEqual(["07300026"]);
    expect(respuesta?.documentos).toEqual([
      { tipo: DD_DOCUMENTOS.DECLARACION_JURADA, url: "https://drive.google.com/open?id=dj-1" },
    ]);
  });
});
