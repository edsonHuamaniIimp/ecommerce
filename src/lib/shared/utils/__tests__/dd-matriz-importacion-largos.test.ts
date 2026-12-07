import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DD_MATRIZ_IMPORT_LARGOS } from "@/lib/shared/constants";

/**
 * El importador valida cada valor contra DD_MATRIZ_IMPORT_LARGOS: si una columna cambia en el
 * schema y la constante no, este test falla antes de que se grabe un dato que no cabe.
 */
const SCHEMA = fs.readFileSync(path.resolve(process.cwd(), "prisma/schema.prisma"), "utf8");

function largoColumna(modelo: string, campo: string): number | null {
  const bloque = new RegExp(`\\nmodel ${modelo} \\{([\\s\\S]*?)\\n\\}`).exec(SCHEMA)?.[1] ?? "";
  const linea = bloque.split(/\r?\n/).find((texto) => new RegExp(`^\\s+${campo}\\s`).test(texto)) ?? "";
  const largo = /@db\.VarChar\((\d+)\)/.exec(linea)?.[1];
  return largo ? Number(largo) : null;
}

const COLUMNAS: Record<keyof typeof DD_MATRIZ_IMPORT_LARGOS, [string, string][]> = {
  RAZON_SOCIAL: [["Empresa", "razonSocial"]],
  NOMBRE: [
    ["DebidaDiligencia", "representanteNombre"],
    ["DebidaDiligenciaBeneficiario", "nombre"],
  ],
  DOCUMENTO_REPRESENTANTE: [["DebidaDiligencia", "representanteDocumento"]],
  DOCUMENTO_BENEFICIARIO: [["DebidaDiligenciaBeneficiario", "documento"]],
  TIPO_DOCUMENTO: [
    ["DebidaDiligencia", "representanteTipoDocumento"],
    ["DebidaDiligenciaBeneficiario", "tipoDocumento"],
  ],
  NACIONALIDAD: [
    ["DebidaDiligencia", "representanteNacionalidad"],
    ["DebidaDiligenciaBeneficiario", "nacionalidad"],
  ],
  PAIS: [["DebidaDiligencia", "paisConstitucion"]],
  ACTIVIDAD: [["DebidaDiligencia", "actividadEconomica"]],
  OTRO: [
    ["DebidaDiligencia", "actividadEconomicaOtro"],
    ["DebidaDiligencia", "tipoRelacionComercialOtro"],
  ],
  EMAIL: [["DebidaDiligencia", "emailRepresentante"]],
  NOMBRE_DOCUMENTO: [
    ["DebidaDiligenciaDocumento", "nombre"],
    ["DebidaDiligenciaDocumentoVersion", "nombre"],
  ],
  URL: [
    ["DebidaDiligenciaDocumento", "url"],
    ["DebidaDiligenciaDocumentoVersion", "url"],
  ],
  HISTORIAL_DETALLE: [["DebidaDiligenciaHistorial", "detalle"]],
};

describe("DD_MATRIZ_IMPORT_LARGOS", () => {
  it.each(Object.entries(COLUMNAS))("%s es igual al largo de sus columnas en la BD", (clave, columnas) => {
    const largo = DD_MATRIZ_IMPORT_LARGOS[clave as keyof typeof DD_MATRIZ_IMPORT_LARGOS];
    for (const [modelo, campo] of columnas) {
      expect({ columna: `${modelo}.${campo}`, largo: largoColumna(modelo, campo) }).toEqual({
        columna: `${modelo}.${campo}`,
        largo,
      });
    }
  });
});
