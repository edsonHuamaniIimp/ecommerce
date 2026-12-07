import { describe, expect, it } from "vitest";
import { leerDecisionesImportacion } from "@/validators/dd-matriz-importacion.validator";
import { DD_MATRIZ_IMPORTACION, DD_MATRIZ_IMPORT_CONFLICTOS, DD_MATRIZ_IMPORT_DECISIONES } from "@/lib/shared/constants";

/* Datos ficticios. */
const C = DD_MATRIZ_IMPORT_CONFLICTOS;

describe("leerDecisionesImportacion", () => {
  it("sin decisiones es una lista vacia", () => {
    expect(leerDecisionesImportacion(null)).toEqual([]);
    expect(leerDecisionesImportacion("")).toEqual([]);
    expect(leerDecisionesImportacion("[]")).toEqual([]);
  });

  it("completa incluir y excluir por defecto", () => {
    const valor = JSON.stringify([{ documento: " 20100023456 ", opciones: { [C.DD_CERRADA]: DD_MATRIZ_IMPORT_DECISIONES.NO_TOCAR } }]);
    expect(leerDecisionesImportacion(valor)).toEqual([
      { documento: "20100023456", opciones: { [C.DD_CERRADA]: DD_MATRIZ_IMPORT_DECISIONES.NO_TOCAR }, incluir: true, excluir: [] },
    ]);
  });

  it("rechaza JSON invalido, conflictos desconocidos y valores demasiado largos", () => {
    expect(leerDecisionesImportacion("{no es json")).toBeNull();
    expect(leerDecisionesImportacion(new File(["[]"], "x.json"))).toBeNull();
    expect(leerDecisionesImportacion(JSON.stringify([{ documento: "1", opciones: { inventado: "x" } }]))).toBeNull();
    expect(
      leerDecisionesImportacion(
        JSON.stringify([{ documento: "1", opciones: { [C.EMPRESA_PARECIDA]: "x".repeat(DD_MATRIZ_IMPORTACION.LARGO_DECISION + 1) } }]),
      ),
    ).toBeNull();
    expect(
      leerDecisionesImportacion(
        JSON.stringify([{ documento: "1", opciones: {}, excluir: Array.from({ length: DD_MATRIZ_IMPORTACION.MAX_ITEMS_EMPRESA + 1 }, (_, i) => `dato:${i}`) }]),
      ),
    ).toBeNull();
    expect(leerDecisionesImportacion(JSON.stringify([{ opciones: {} }]))).toBeNull();
  });
});
