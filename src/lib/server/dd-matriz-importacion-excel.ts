import "server-only";

import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import { DomainError } from "@/domain/errors/domain-error";
import { API_ERROR_CODES, DD_MATRIZ_IMPORT_MENSAJES } from "@/lib/shared/constants";
import type { DdMatrizImportLectura } from "@/domain/models/dd-matriz-importacion";
import { leerRespuestasFormulario, type DdMatrizFilaHoja } from "@/lib/shared/utils/dd-matriz-importacion";

export interface DdMatrizExcelLeido {
  lectura: DdMatrizImportLectura;
  /** SHA-256 del archivo: identifica el lote y avisa si ya se importo. */
  hash: string;
}

const invalido = (mensaje: string): DomainError => new DomainError(mensaje, API_ERROR_CODES.VALIDATION, 400);

function filasDeHoja(hoja: ExcelJS.Worksheet): DdMatrizFilaHoja[] {
  const filas: DdMatrizFilaHoja[] = [];
  const columnas = hoja.columnCount;
  hoja.eachRow({ includeEmpty: false }, (row, numero) => {
    const celdas: unknown[] = [];
    for (let columna = 1; columna <= columnas; columna += 1) celdas.push(row.getCell(columna).value);
    filas.push({ numero, celdas });
  });
  return filas;
}

/**
 * Lee el Excel de respuestas del formulario (.xlsx). Usa la primera hoja que tenga las columnas del
 * formulario; si ninguna las tiene, devuelve el error de la primera.
 */
export async function leerExcelMatrizImportacion(buffer: Buffer): Promise<DdMatrizExcelLeido> {
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    throw invalido(DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_ILEGIBLE);
  }
  if (libro.worksheets.length === 0) throw invalido(DD_MATRIZ_IMPORT_MENSAJES.SIN_HOJAS);

  let primerError: string | null = null;
  for (const hoja of libro.worksheets) {
    const resultado = leerRespuestasFormulario(filasDeHoja(hoja));
    if (resultado.ok) {
      return { lectura: resultado.lectura, hash: createHash("sha256").update(buffer).digest("hex") };
    }
    primerError ??= resultado.mensaje;
  }
  throw invalido(primerError ?? DD_MATRIZ_IMPORT_MENSAJES.SIN_ENCABEZADOS);
}
