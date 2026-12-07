import { describe, expect, it } from "vitest";
import { candidatosEmpresa, mismoDocumentoEmpresa } from "../dd-matriz-importacion-empresas";
import { DD_MATRIZ_IMPORT_COINCIDENCIAS } from "@/lib/shared/constants";

/* Datos ficticios. */
describe("mismoDocumentoEmpresa", () => {
  it("DNI y RUC 10 de la misma persona", () => {
    expect(mismoDocumentoEmpresa("10412345671", "41234567")).toBe(true);
    expect(mismoDocumentoEmpresa("41234567", "10412345671")).toBe(true);
    expect(mismoDocumentoEmpresa("10412345671", "41234568")).toBe(false);
  });

  it("el mismo documento con ceros a la izquierda", () => {
    expect(mismoDocumentoEmpresa("0020100023456", "20100023456")).toBe(true);
  });

  it("identificador extranjero con y sin digito verificador", () => {
    expect(mismoDocumentoEmpresa("76999002", "76999002K")).toBe(true);
    expect(mismoDocumentoEmpresa("76999002K", "76999002")).toBe(true);
    expect(mismoDocumentoEmpresa("76999002", "76999003K")).toBe(false);
  });

  it("no confunde RUC peruanos distintos ni el mismo identificador", () => {
    expect(mismoDocumentoEmpresa("20100023456", "20100023457")).toBe(false);
    expect(mismoDocumentoEmpresa("20100023456", "201000234567")).toBe(false);
    expect(mismoDocumentoEmpresa("20100023456", "20100023456")).toBe(false);
    expect(mismoDocumentoEmpresa("", "20100023456")).toBe(false);
  });
});

describe("candidatosEmpresa", () => {
  const registradas = [
    { id: "a", ruc: "20999888777", razonSocial: "MINERA ANDINA SOCIEDAD ANONIMA CERRADA", pais: "PE" },
    { id: "b", ruc: "10412345671", razonSocial: "ANA TORRES RIOS", pais: "PE" },
    { id: "c", ruc: "20555444333", razonSocial: "OTRA EMPRESA S.A.", pais: "PE" },
    { id: "d", ruc: "20555444334", razonSocial: "Minera Andina S.A.C. - Andina", pais: "PE" },
  ];

  it("primero las de documento equivalente y luego las de la misma razon social", () => {
    const candidatos = candidatosEmpresa("41234567", "MINERA ANDINA S.A.C.", registradas);
    expect(candidatos.map((c) => [c.id, c.coincidencia])).toEqual([
      ["b", DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO],
      ["a", DD_MATRIZ_IMPORT_COINCIDENCIAS.RAZON_SOCIAL],
      ["d", DD_MATRIZ_IMPORT_COINCIDENCIAS.RAZON_SOCIAL],
    ]);
    expect(candidatos[0]).toMatchObject({ documento: "10412345671", razonSocial: "ANA TORRES RIOS", pais: "PE" });
  });

  it("respeta el maximo y no devuelve nada sin parecidas", () => {
    expect(candidatosEmpresa("41234567", "MINERA ANDINA S.A.C.", registradas, 1).map((c) => c.id)).toEqual(["b"]);
    expect(candidatosEmpresa("20777666555", "EMPRESA SIN PAR S.A.", registradas)).toEqual([]);
  });
});
