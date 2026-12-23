import { describe, expect, it } from "vitest";
import { archivoUtils } from "../archivo";

describe("archivoUtils.extensionDeArchivo", () => {
  it("extrae la extension en minusculas (ignora query del nombre)", () => {
    expect(archivoUtils.extensionDeArchivo("Contrato.PDF")).toBe("pdf");
    expect(archivoUtils.extensionDeArchivo("a.b.docx")).toBe("docx");
  });

  it("devuelve vacio cuando no hay extension valida", () => {
    expect(archivoUtils.extensionDeArchivo("VP SANTIAGO")).toBe("");
    expect(archivoUtils.extensionDeArchivo("documento.")).toBe("");
    expect(archivoUtils.extensionDeArchivo(".oculto")).toBe("");
    expect(archivoUtils.extensionDeArchivo("")).toBe("");
  });
});

describe("archivoUtils.nombreConExtension", () => {
  it("agrega la extension del archivo guardado (casos reales de produccion)", () => {
    expect(
      archivoUtils.nombreConExtension(
        "Ficha RUC o identificación fiscal - Fluiconnecto Talleres Hidraulicos SAC",
        "/uploads/1792617066528_f0c96d40.pdf",
      ),
    ).toBe("Ficha RUC o identificación fiscal - Fluiconnecto Talleres Hidraulicos SAC.pdf");
    expect(archivoUtils.nombreConExtension("DNI representante", "/uploads/abc.JPG")).toBe("DNI representante.jpg");
  });

  it("no duplica el punto final", () => {
    expect(archivoUtils.nombreConExtension("Ficha RUC - EMPRESA DEMO S.A.C.", "/uploads/x.pdf")).toBe(
      "Ficha RUC - EMPRESA DEMO S.A.C.pdf",
    );
  });

  it("respeta el nombre que ya termina en la extension real", () => {
    expect(archivoUtils.nombreConExtension("ficha-ruc.pdf", "/uploads/uuid.pdf")).toBe("ficha-ruc.pdf");
    expect(archivoUtils.nombreConExtension("Contrato.PDF", "/uploads/uuid.pdf")).toBe("Contrato.PDF");
    expect(archivoUtils.nombreConExtension("declaracion.docx", "/uploads/uuid.docx?v=2")).toBe("declaracion.docx");
  });

  it("usa la extension real aunque el nombre traiga otra o un punto intermedio", () => {
    expect(archivoUtils.nombreConExtension("foto.pdf", "/uploads/uuid.png")).toBe("foto.pdf.png");
    expect(archivoUtils.nombreConExtension("EPC Andina S.A.C. filial", "/uploads/uuid.pdf")).toBe(
      "EPC Andina S.A.C. filial.pdf",
    );
  });

  it("cambia las barras de ruta por un guion", () => {
    expect(
      archivoUtils.nombreConExtension(
        "Ficha RUC - EPC Andina S.A.C.  filial en Perú /// EPC Groupe  - casa matriz",
        "/uploads/1792617054953_6dd9d573.pdf",
      ),
    ).toBe("Ficha RUC - EPC Andina S.A.C.  filial en Perú - EPC Groupe  - casa matriz.pdf");
    expect(archivoUtils.nombreConExtension("a\\b", "/uploads/x.pdf")).toBe("a - b.pdf");
  });

  it("recorta el texto y nunca la extension", () => {
    const nombre = archivoUtils.nombreConExtension("x".repeat(300), "/uploads/uuid.docx");
    expect(nombre).toHaveLength(255);
    expect(nombre.endsWith("x.docx")).toBe(true);
    expect(archivoUtils.nombreConExtension("abc. def", "/uploads/u.pdf", 8)).toBe("abc.pdf");
  });

  it("sin nombre usa el del archivo guardado; sin extension en la URL solo limpia", () => {
    expect(archivoUtils.nombreConExtension("", "/uploads/1792617066528_f0c96d40.pdf")).toBe("1792617066528_f0c96d40.pdf");
    expect(archivoUtils.nombreConExtension("Ficha / RUC", "/uploads/sin-extension")).toBe("Ficha - RUC");
  });
});

describe("archivoUtils.extensionPermitida", () => {
  it("acepta las extensiones del listado global", () => {
    expect(archivoUtils.extensionPermitida("ficha-ruc.pdf")).toBe(true);
    expect(archivoUtils.extensionPermitida("foto.PNG")).toBe(true);
    expect(archivoUtils.extensionPermitida("datos.xlsx")).toBe(true);
  });

  it("rechaza zip y nombres rotos (casos reales de produccion)", () => {
    expect(archivoUtils.extensionPermitida("1791895308462_tlqzey.zip")).toBe(false);
    expect(archivoUtils.extensionPermitida("1791901563980_lumwlg.VP SANTIAGO")).toBe(false);
    expect(archivoUtils.extensionPermitida("archivo.exe")).toBe(false);
  });

  it("respeta una lista personalizada (anexos del wizard)", () => {
    expect(archivoUtils.extensionPermitida("contrato.docx", ["pdf", "jpg", "png"])).toBe(false);
    expect(archivoUtils.extensionPermitida("contrato.docx", ["pdf", "docx"])).toBe(true);
  });
});

describe("archivoUtils.contentDisposition", () => {
  it("da un filename ASCII y el nombre original en UTF-8 (RFC 6266)", () => {
    expect(archivoUtils.contentDisposition("Contrato de separación «E-51».pdf", "inline")).toBe(
      `inline; filename="Contrato_de_separacion_E-51_.pdf"; filename*=UTF-8''${encodeURIComponent("Contrato de separación «E-51».pdf")}`,
    );
  });

  it("codifica comillas y caracteres que romperian la cabecera", () => {
    const valor = archivoUtils.contentDisposition(`O'Brien "final" (v2)*.pdf`);
    expect(valor.startsWith('attachment; filename="O_Brien_final_v2_.pdf"')).toBe(true);
    expect(valor).toContain("O%27Brien%20%22final%22%20%28v2%29%2A.pdf");
    expect(valor).not.toMatch(/filename\*=UTF-8''[^;]*['()*]/);
  });

  it("no deja barras de ruta y usa un nombre por defecto si queda vacio", () => {
    expect(archivoUtils.contentDisposition("../../etc/passwd")).not.toContain("/");
    expect(archivoUtils.contentDisposition("")).toBe(`attachment; filename="archivo"; filename*=UTF-8''archivo`);
  });
});

describe("archivoUtils.idGoogleDrive / urlVistaPrevia", () => {
  it("lee el id de los links de Drive del formulario", () => {
    expect(archivoUtils.idGoogleDrive("https://drive.google.com/open?id=1AbC_d-9")).toBe("1AbC_d-9");
    expect(archivoUtils.idGoogleDrive("https://drive.google.com/file/d/1AbC_d-9/view?usp=sharing")).toBe("1AbC_d-9");
    expect(archivoUtils.idGoogleDrive("https://docs.google.com/document/d/1XyZ/edit")).toBe("1XyZ");
  });

  it("no toma links de otros sitios ni textos sueltos", () => {
    expect(archivoUtils.idGoogleDrive("https://example.com/open?id=1AbC")).toBeNull();
    expect(archivoUtils.idGoogleDrive("/uploads/dd/ficha.pdf")).toBeNull();
    expect(archivoUtils.idGoogleDrive(null)).toBeNull();
  });

  it("muestra Drive con su visor y deja igual el resto", () => {
    expect(archivoUtils.urlVistaPrevia("https://drive.google.com/open?id=1AbC")).toBe("https://drive.google.com/file/d/1AbC/preview");
    expect(archivoUtils.urlVistaPrevia("/uploads/dd/ficha.pdf")).toBe("/uploads/dd/ficha.pdf");
  });
});

describe("archivoUtils.nombreSinRepetir", () => {
  it("deja igual un nombre que no existe", () => {
    expect(archivoUtils.nombreSinRepetir("carta.pdf", ["ficha.pdf"])).toBe("carta.pdf");
    expect(archivoUtils.nombreSinRepetir("carta.pdf", [])).toBe("carta.pdf");
  });

  it("agrega un numero si ya existe, aunque cambie la extension, la mayuscula o la tilde", () => {
    expect(archivoUtils.nombreSinRepetir("carta.pdf", ["carta.pdf"])).toBe("carta (2).pdf");
    expect(archivoUtils.nombreSinRepetir("Autorización.pdf", ["AUTORIZACION.png"])).toBe("Autorización (2).pdf");
    expect(archivoUtils.nombreSinRepetir("carta.pdf", ["carta.pdf", "carta (2).pdf"])).toBe("carta (3).pdf");
  });

  it("respeta el largo maximo sin perder la extension ni el numero", () => {
    const largo = `${"a".repeat(300)}.pdf`;
    const primero = archivoUtils.nombreSinRepetir(largo, [], 200);
    expect(primero).toHaveLength(200);
    expect(primero.endsWith(".pdf")).toBe(true);
    const segundo = archivoUtils.nombreSinRepetir(largo, [primero], 200);
    expect(segundo).toHaveLength(200);
    expect(segundo.endsWith(" (2).pdf")).toBe(true);
  });
});
