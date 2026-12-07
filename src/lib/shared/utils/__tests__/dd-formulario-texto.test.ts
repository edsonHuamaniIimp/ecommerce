import { describe, expect, it } from "vitest";
import {
  esPersonaJuridica,
  esValorVacio,
  leerBeneficiarios,
  leerDocumentoPersona,
  tipoDocumentoVinculo,
} from "../dd-formulario-texto";
import { DD_TIPOS_DOCUMENTO_VINCULO, DD_TIPOS_VINCULO_PERSONA } from "@/lib/shared/constants";

/** Resumen comparable: nombre | documento | nacionalidad | porcentaje | rol. */
const resumen = (texto: string) =>
  leerBeneficiarios(texto).beneficiarios.map(
    (b) => `${b.nombre} | ${b.documento} | ${b.nacionalidad ?? "-"} | ${b.porcentaje ?? "-"} | ${b.rol}`,
  );

const PERSONA = DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL;
const EMPRESA = DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA;

describe("leerBeneficiarios", () => {
  it("no hay beneficiarios cuando la respuesta es vacia o 'no aplica'", () => {
    for (const texto of ["", "-", "..", "No aplica", "NO", "N/A", "Ninguna", "0", "1"]) {
      expect(leerBeneficiarios(texto)).toEqual({ beneficiarios: [], noLeidos: [] });
    }
  });

  it("lee el formato pedido: nombre / documento / nacionalidad / %", () => {
    expect(resumen("ANA TORRES RIOS / 41234567 / PERUANA / 60%")).toEqual([
      `ANA TORRES RIOS | 41234567 | PERUANA | 60 | ${PERSONA}`,
    ]);
  });

  it("separa varias personas en una linea, con guion o con comas", () => {
    expect(resumen("Rosa Diaz Vega / 29700001 / 90%  -  Mario Luna Paz / 40900002 / 10%")).toEqual([
      `Rosa Diaz Vega | 29700001 | - | 90 | ${PERSONA}`,
      `Mario Luna Paz | 40900002 | - | 10 | ${PERSONA}`,
    ]);
    expect(resumen("CARLOS RUIZ SOTO, 25700003, PERUANA, 65%, PAOLA RUIZ LARA, 25700004, PERUANA, 35%")).toEqual([
      `CARLOS RUIZ SOTO | 25700003 | PERUANA | 65 | ${PERSONA}`,
      `PAOLA RUIZ LARA | 25700004 | PERUANA | 35 | ${PERSONA}`,
    ]);
  });

  it("lee una persona por linea, con etiquetas y numeracion", () => {
    const texto = [
      "1.-Luis Mora Vidal / NACIONALIDAD: Peruana/ Participación: 50% / DNI: 25600005",
      "2.- Juan Mora Vidal / NACIONALIDAD: Peruana/ Participación: 50% / DNI:  07200006",
    ].join("\n");
    expect(resumen(texto)).toEqual([
      `Luis Mora Vidal | 25600005 | Peruana | 50 | ${PERSONA}`,
      `Juan Mora Vidal | 07200006 | Peruana | 50 | ${PERSONA}`,
    ]);
  });

  it("lee 'NOMBRE CON DNI ..., NACIONALIDAD ... CON 20% DE PARTICIPACION'", () => {
    const texto = "MIGUEL SOTO PAZ CON DNI  09900007, NACIONALIDAD  PERUANA   CON 20% DE PARTICIPACION";
    expect(resumen(texto)).toEqual([`MIGUEL SOTO PAZ | 09900007 | PERUANA | 20 | ${PERSONA}`]);
  });

  it("documento antes del nombre y apellidos separados por coma", () => {
    expect(resumen("Dni:10700008, Ivan Estrada Lagos")).toEqual([`Ivan Estrada Lagos | 10700008 | - | - | ${PERSONA}`]);
    expect(resumen("Siguenza Barrera, Walter Felipe/18000009/Peruana/100%")).toEqual([
      `Siguenza Barrera, Walter Felipe | 18000009 | Peruana | 100 | ${PERSONA}`,
    ]);
  });

  it("reconoce empresas vinculadas extranjeras con su identificador fiscal", () => {
    expect(resumen("ANDES FINANCE BV / DOC. TRIB. NO. DOM. SIN. RUC-821400010 / PAÍSES BAJOS / 98.72%")).toEqual([
      `ANDES FINANCE BV | 821400010 | PAÍSES BAJOS | 98.72 | ${EMPRESA}`,
    ]);
    expect(resumen("Inmobiliaria Sur SpA/77.025.800-1/76,95%  Dos Rios SpA/77.525.000-2/ 14,74%")).toEqual([
      `Inmobiliaria Sur SpA | 77.025.800-1 | - | 76.95 | ${EMPRESA}`,
      `Dos Rios SpA | 77.525.000-2 | - | 14.74 | ${EMPRESA}`,
    ]);
    expect(resumen("SOUTHERN OPERATIONS PTY LIMITED/ACN108700011/99.9999%")).toEqual([
      `SOUTHERN OPERATIONS PTY LIMITED | 108700011 | - | 99.9999 | ${EMPRESA}`,
    ]);
  });

  it("un porcentaje sin % al final de la fila tambien cuenta", () => {
    expect(resumen("FERNANDEZ ROJAS IVONNE / 40100012 / PERUANA / 63.64")).toEqual([
      `FERNANDEZ ROJAS IVONNE | 40100012 | PERUANA | 63.64 | ${PERSONA}`,
    ]);
  });

  it("un porcentaje imposible no se toma", () => {
    expect(resumen("Dante Vera Rios / Participación: 2963% / DNI: 25600013")).toEqual([
      `Dante Vera Rios | 25600013 | - | - | ${PERSONA}`,
    ]);
  });

  it("lo que no tiene nombre y documento claros queda para cargarlo a mano", () => {
    expect(leerBeneficiarios("Walter Gallardo Garcia")).toEqual({ beneficiarios: [], noLeidos: ["Walter Gallardo Garcia"] });
    expect(leerBeneficiarios("45900014 80%").noLeidos).toEqual(["45900014 80%"]);
    const acciones = leerBeneficiarios("99.9999% 14,999,999 acciones Grupo Uno S.A.\n0.00001% 1 acción Grupo Dos S.A.");
    expect(acciones.beneficiarios).toEqual([]);
    expect(acciones.noLeidos).toHaveLength(2);
    const plantilla = leerBeneficiarios(
      "Vicsa Comercial Limitada / Identificación fiscal: [completar número] / Participación directa: 12.56 %.",
    );
    expect(plantilla.beneficiarios).toEqual([]);
    expect(plantilla.noLeidos).toHaveLength(1);
  });

  it("lee a las personas claras aunque otra parte no se entienda", () => {
    const lectura = leerBeneficiarios(
      "Isidro Isla Conde, DNI: 06100015, peruano, Fajas S.A., 15% DE ACCIONES / - Celia Ramos Diaz , DNI: 06100016, PERUANA",
    );
    expect(lectura.beneficiarios.map((b) => b.documento)).toEqual(["06100015", "06100016"]);
    expect(lectura.noLeidos).toEqual(["Fajas S.A. / 15% DE ACCIONES"]);
  });

  it("ignora la linea de presentacion y lee la frase con puntos", () => {
    const texto = [
      "Las personas naturales que poseen el 10% o más de participación directa en Lomas S.R.L. son:",
      "Pedro Lomas de Ita / DNI 46700024 / peruana / 50%",
    ].join("\n");
    expect(resumen(texto)).toEqual([`Pedro Lomas de Ita | 46700024 | peruana | 50 | ${PERSONA}`]);
    expect(leerBeneficiarios(texto).noLeidos).toEqual([]);
    const frase = leerBeneficiarios("Norte Mining Corp. RUC 20500025001. 99.99 % de participación. Nacionalidad canadiense.");
    expect(frase.beneficiarios.map((b) => [b.nombre, b.documento, b.nacionalidad, b.porcentaje, b.rol])).toEqual([
      ["Norte Mining Corp.", "20500025001", "canadiense", 99.99, EMPRESA],
    ]);
    expect(frase.noLeidos).toEqual([]);
  });

  it("un numero de relleno no es documento", () => {
    const lectura = leerBeneficiarios("ACME WATER GLOBAL / 00000000001 / SUECIA / 23.82%");
    expect(lectura.beneficiarios).toEqual([]);
    expect(lectura.noLeidos).toHaveLength(1);
  });

  it("no repite a la misma persona", () => {
    expect(resumen("Ana Paz Rios / 41200017 / 50%\nAna Paz Rios / 41200017 / 50%")).toHaveLength(1);
  });
});

describe("documentos y tipos", () => {
  it("lee el documento del representante solo si es uno", () => {
    expect(leerDocumentoPersona("18100018")).toEqual({ documento: "18100018", claro: true });
    expect(leerDocumentoPersona("DNI 18100018")).toEqual({ documento: "18100018", claro: true });
    expect(leerDocumentoPersona("YB6900019")).toEqual({ documento: "YB6900019", claro: true });
    expect(leerDocumentoPersona("Dato reservado")).toEqual({ documento: null, claro: false });
    expect(leerDocumentoPersona("07800020 - 41200021")).toEqual({ documento: null, claro: false });
    expect(leerDocumentoPersona("")).toEqual({ documento: null, claro: true });
  });

  it("deduce el tipo de documento", () => {
    expect(tipoDocumentoVinculo("18100018", false, null)).toBe(DD_TIPOS_DOCUMENTO_VINCULO.DNI);
    expect(tipoDocumentoVinculo("002900022", false, null)).toBe(DD_TIPOS_DOCUMENTO_VINCULO.CARNE_EXTRANJERIA);
    expect(tipoDocumentoVinculo("YB6900019", false, null)).toBe(DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE);
    expect(tipoDocumentoVinculo("20100023456", true, "Perú")).toBe(DD_TIPOS_DOCUMENTO_VINCULO.RUC);
    expect(tipoDocumentoVinculo("77.025.800-1", true, "Chile")).toBe(DD_TIPOS_DOCUMENTO_VINCULO.RUT);
  });

  it("reconoce personas juridicas por el nombre o el RUC", () => {
    expect(esPersonaJuridica("MINERA ANDINA S.A.C.", null)).toBe(true);
    expect(esPersonaJuridica("Holding Uno Limited", null)).toBe(true);
    expect(esPersonaJuridica("Ana Paz Rios", "20100023456")).toBe(true);
    expect(esPersonaJuridica("Ana Paz Rios", "41200017")).toBe(false);
  });

  it("reconoce respuestas vacias", () => {
    expect(esValorVacio("No aplica")).toBe(true);
    expect(esValorVacio("Ana")).toBe(false);
  });
});
