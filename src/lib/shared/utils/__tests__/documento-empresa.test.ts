import { describe, expect, it } from "vitest";
import { EMPRESA_DOCUMENTO_MENSAJES, EMPRESA_PAIS_MENSAJES, TIPOS_DOCUMENTO_EMPRESA } from "@/lib/shared/constants";
import {
  errorPaisEmpresa,
  errorRucPeruanoComoRut,
  esRucPeruano,
  etiquetaTipoDocumentoEmpresa,
  nombreTipoDocumentoEmpresa,
  normalizarDocumentoEmpresa,
  paisFijadoPorDocumento,
  resolverTipoDocumentoEmpresa,
  validarDocumentoEmpresa,
  validarRegistroDocumentoEmpresa,
} from "../documento-empresa";

describe("normalizarDocumentoEmpresa", () => {
  it("quita separadores y pasa a mayusculas", () => {
    expect(normalizarDocumentoEmpresa(" 20.601.234-567 ")).toBe("20601234567");
    expect(normalizarDocumentoEmpresa("fr48305461063")).toBe("FR48305461063");
  });
});

describe("resolverTipoDocumentoEmpresa", () => {
  it("autodetecta RUC por 11 digitos y RUT por el resto", () => {
    expect(resolverTipoDocumentoEmpresa("", "20601234567")).toBe(TIPOS_DOCUMENTO_EMPRESA.RUC);
    expect(resolverTipoDocumentoEmpresa("", "FR48305461063")).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
    expect(resolverTipoDocumentoEmpresa("", "903200006")).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
  });

  it("acepta el tipo explicito con alias", () => {
    expect(resolverTipoDocumentoEmpresa("RUC", "FR48305461063")).toBe(TIPOS_DOCUMENTO_EMPRESA.RUC);
    expect(resolverTipoDocumentoEmpresa("RUT", "20601234567")).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
    expect(resolverTipoDocumentoEmpresa("DNI", "12345678")).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
    expect(resolverTipoDocumentoEmpresa("EXTRANJERO", "91370285069054066K")).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
    expect(resolverTipoDocumentoEmpresa("OTRO", "SIC.71122")).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
    expect(resolverTipoDocumentoEmpresa("no domiciliado", "x")).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
    expect(resolverTipoDocumentoEmpresa("6", "20601234567")).toBe(TIPOS_DOCUMENTO_EMPRESA.RUC);
    expect(resolverTipoDocumentoEmpresa("0", "X")).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
  });

  it("devuelve null con un tipo explicito desconocido", () => {
    expect(resolverTipoDocumentoEmpresa("PAS", "123")).toBeNull();
  });
});

describe("validarDocumentoEmpresa", () => {
  it("valida RUC de 11 digitos", () => {
    expect(validarDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.RUC, "20601234567")).toBeNull();
    expect(validarDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.RUC, "20-60")).toContain("RUC invalido");
  });

  it("valida RUT alfanumerico hasta 20", () => {
    expect(validarDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, "FR48305461063")).toBeNull();
    expect(validarDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, "903200006")).toBeNull();
    expect(validarDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, "X".repeat(21))).toContain("RUT/Documento invalido");
    expect(validarDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, "")).toBe("Documento obligatorio");
  });
});

describe("errorRucPeruanoComoRut / validarRegistroDocumentoEmpresa (registro de empresa)", () => {
  const RUT = TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO;
  const RUC = TIPOS_DOCUMENTO_EMPRESA.RUC;

  it("rechaza un RUC peruano declarado RUT (quedaria extranjera y con boleta)", () => {
    expect(errorRucPeruanoComoRut(RUT, "20545481333")).toBe(EMPRESA_DOCUMENTO_MENSAJES.RUC_PERUANO_COMO_RUT);
    expect(errorRucPeruanoComoRut(RUT, "20604904995")).toBe(EMPRESA_DOCUMENTO_MENSAJES.RUC_PERUANO_COMO_RUT);
    expect(errorRucPeruanoComoRut(RUT, "10401234565")).toBe(EMPRESA_DOCUMENTO_MENSAJES.RUC_PERUANO_COMO_RUT);
    expect(validarRegistroDocumentoEmpresa(RUT, "20-545481333")).toBe(EMPRESA_DOCUMENTO_MENSAJES.RUC_PERUANO_COMO_RUT);
  });

  it("acepta registros extranjeros de 11 digitos sin prefijo de RUC peruano y otros RUT", () => {
    expect(validarRegistroDocumentoEmpresa(RUT, "30712345678")).toBeNull(); // CUIT argentino de empresa
    expect(validarRegistroDocumentoEmpresa(RUT, "00743110157")).toBeNull(); // partida IVA italiana
    expect(validarRegistroDocumentoEmpresa(RUT, "FR48305461063")).toBeNull();
    expect(validarRegistroDocumentoEmpresa(RUT, "903200006")).toBeNull();
  });

  it("con tipo RUC solo valida el formato", () => {
    expect(validarRegistroDocumentoEmpresa(RUC, "20545481333")).toBeNull();
    expect(validarRegistroDocumentoEmpresa(RUC, "2054548133")).toContain("RUC invalido");
    expect(errorRucPeruanoComoRut(RUC, "20545481333")).toBeNull();
    expect(errorRucPeruanoComoRut(null, "20545481333")).toBeNull();
  });

  it("el error de formato tiene prioridad", () => {
    expect(validarRegistroDocumentoEmpresa(RUT, "")).toBe("Documento obligatorio");
  });
});

describe("etiquetaTipoDocumentoEmpresa", () => {
  it("distingue RUC, DNI y RUT/ID", () => {
    expect(etiquetaTipoDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.RUC)).toBe("RUC");
    expect(etiquetaTipoDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO)).toBe("RUT/ID");
    expect(etiquetaTipoDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, "12345678")).toBe("DNI");
    expect(etiquetaTipoDocumentoEmpresa(undefined, "20601234567")).toBe("RUC");
  });
});

describe("nombreTipoDocumentoEmpresa", () => {
  it("usa el tipo guardado y, si falta, lo deduce del numero", () => {
    expect(nombreTipoDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.RUC, "20330822661")).toBe("RUC");
    expect(nombreTipoDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, "2099998002032432")).toBe("No domiciliado");
    /* Extranjera de 11 digitos registrada como no domiciliada: manda el tipo guardado. */
    expect(nombreTipoDocumentoEmpresa(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, "33585510489")).toBe("No domiciliado");
    expect(nombreTipoDocumentoEmpresa(null, "20330822661")).toBe("RUC");
    expect(nombreTipoDocumentoEmpresa(null, "G50807345")).toBe("No domiciliado");
  });
});

describe("esRucPeruano (pais de la empresa segun su documento)", () => {
  it("reconoce RUC peruanos por prefijo de contribuyente y 11 digitos", () => {
    expect(esRucPeruano("20330822661")).toBe(true); // HENKEL PERUANA S.A.
    expect(esRucPeruano("20545481333")).toBe(true); // registrada como no domiciliada, pero es RUC peruano
    expect(esRucPeruano("10401234565")).toBe(true); // persona natural con negocio
    expect(esRucPeruano(" 20.330.822-661 ")).toBe(true);
  });

  it("rechaza documentos extranjeros aunque tengan 11 digitos", () => {
    expect(esRucPeruano("33585510489")).toBe(false); // CUIT argentino
    expect(esRucPeruano("00745780155")).toBe(false); // partida IVA italiana
    expect(esRucPeruano("04080107172")).toBe(false); // registro sudafricano
    expect(esRucPeruano("2033082266")).toBe(false);
    expect(esRucPeruano("FR48305461063")).toBe(false);
    expect(esRucPeruano(null)).toBe(false);
  });

  it("solo el RUC peruano fija el pais en Peru", () => {
    expect(paisFijadoPorDocumento("20330822661")).toBe("PE");
    expect(paisFijadoPorDocumento("33585510489")).toBeNull();
  });
});

describe("errorPaisEmpresa", () => {
  it("con RUC peruano no hay error: el pais se fija a Peru aunque venga otro", () => {
    expect(errorPaisEmpresa("20330822661", "DE")).toBeNull();
    expect(errorPaisEmpresa("20330822661", "")).toBeNull();
  });

  it("sin RUC peruano el pais es obligatorio y no puede ser Peru", () => {
    expect(errorPaisEmpresa("63114951000", "")).toBe(EMPRESA_PAIS_MENSAJES.OBLIGATORIO);
    expect(errorPaisEmpresa("63114951000", "PE")).toBe(EMPRESA_PAIS_MENSAJES.NO_DOMICILIADA_PERU);
    expect(errorPaisEmpresa("63114951000", "Perú")).toBe(EMPRESA_PAIS_MENSAJES.NO_DOMICILIADA_PERU);
    expect(errorPaisEmpresa("63114951000", "US")).toBeNull();
    expect(errorPaisEmpresa("FR48305461063", "Francia")).toBeNull();
  });
});
