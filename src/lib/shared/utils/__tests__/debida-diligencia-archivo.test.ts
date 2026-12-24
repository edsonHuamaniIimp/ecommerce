import { describe, expect, it } from "vitest";
import { BYTES_POR_MB, DD_DOCUMENTO_MAX_BYTES, DD_MATRIZ_ADJUNTO_MAX_BYTES } from "@/lib/shared/constants";
import { ddArchivoUtils } from "@/lib/shared/utils/debida-diligencia-archivo";

const PDF = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const DOCX = Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]);

describe("ddArchivoUtils.validar", () => {
  it("acepta PDF, JPG y PNG con firma binaria correcta", () => {
    expect(ddArchivoUtils.validar({ nombre: "ficha.pdf", size: PDF.length, bytes: PDF })).toBeNull();
    expect(ddArchivoUtils.validar({ nombre: "poderes.jpg", size: JPG.length, bytes: JPG })).toBeNull();
    expect(ddArchivoUtils.validar({ nombre: "dni.png", size: PNG.length, bytes: PNG })).toBeNull();
  });

  it("acepta DOCX cuando el tipo de documento lo permite", () => {
    expect(
      ddArchivoUtils.validar(
        { nombre: "declaracion.docx", size: DOCX.length, bytes: DOCX },
        { permitirDocx: true },
      ),
    ).toBeNull();
  });

  it("solo acepta PDF cuando la declaracion de vigencia lo exige", () => {
    expect(
      ddArchivoUtils.validar(
        { nombre: "vigencia.pdf", size: PDF.length, bytes: PDF },
        { soloPdf: true },
      ),
    ).toBeNull();
    expect(
      ddArchivoUtils.validar(
        { nombre: "vigencia.jpg", size: JPG.length, bytes: JPG },
        { soloPdf: true },
      ),
    ).toContain("Formato no permitido");
    expect(
      ddArchivoUtils.validar(
        { nombre: "vigencia.docx", size: DOCX.length, bytes: DOCX },
        { soloPdf: true },
      ),
    ).toContain("Formato no permitido");
  });

  it("rechaza DOCX por defecto y extensiones no admitidas", () => {
    expect(
      ddArchivoUtils.validar({ nombre: "declaracion.docx", size: DOCX.length, bytes: DOCX }),
    ).toContain("Formato no permitido");
    expect(ddArchivoUtils.validar({ nombre: "documento.docx", size: PDF.length, bytes: PDF })).toContain(
      "Formato no permitido",
    );
  });

  it("rechaza archivos cuya extension no coincide con el contenido", () => {
    expect(ddArchivoUtils.validar({ nombre: "ficha.pdf", size: JPG.length, bytes: JPG })).toContain(
      "no coincide",
    );
  });

  it("rechaza contenido que no es PDF, JPG ni PNG", () => {
    const texto = new TextEncoder().encode("esto no es un documento");
    expect(ddArchivoUtils.validar({ nombre: "ficha.pdf", size: texto.length, bytes: texto })).toContain(
      "no es un PDF",
    );
  });

  it("rechaza archivos mayores a 10 MB", () => {
    expect(
      ddArchivoUtils.validar({
        nombre: "ficha.pdf",
        size: DD_DOCUMENTO_MAX_BYTES + 1,
        bytes: PDF,
      }),
    ).toContain("supera el máximo de 10 MB");
  });

  it("la matriz admite archivos de 20 MB y rechaza los de mas de 25 MB", () => {
    const opciones = { permitirDocx: true, maxBytes: DD_MATRIZ_ADJUNTO_MAX_BYTES };
    const validar = (size: number) => ddArchivoUtils.validar({ nombre: "resolucion.pdf", size, bytes: PDF }, opciones);
    expect(validar(20 * BYTES_POR_MB)).toBeNull();
    expect(validar(DD_MATRIZ_ADJUNTO_MAX_BYTES)).toBeNull();
    expect(validar(DD_MATRIZ_ADJUNTO_MAX_BYTES + 1)).toContain("supera el máximo de 25 MB");
  });
});

describe("ddArchivoUtils.validarPeso", () => {
  it("usa 10 MB por defecto y dice cuanto pesa el archivo", () => {
    expect(ddArchivoUtils.validarPeso(DD_DOCUMENTO_MAX_BYTES)).toBeNull();
    expect(ddArchivoUtils.validarPeso(12.34 * BYTES_POR_MB)).toBe("El archivo pesa 12.4 MB y supera el máximo de 10 MB.");
  });

  it("no muestra el mismo numero que el maximo cuando se pasa por poco", () => {
    expect(ddArchivoUtils.validarPeso(DD_MATRIZ_ADJUNTO_MAX_BYTES + 1, DD_MATRIZ_ADJUNTO_MAX_BYTES)).toBe(
      "El archivo pesa 25.1 MB y supera el máximo de 25 MB.",
    );
  });
});

describe("ddArchivoUtils.nombreDesdeUrl", () => {
  it("acepta solo URLs internas de /uploads", () => {
    expect(ddArchivoUtils.nombreDesdeUrl("/uploads/abc-123.pdf")).toBe("abc-123.pdf");
    expect(ddArchivoUtils.nombreDesdeUrl("https://externo.com/archivo.pdf")).toBeNull();
    expect(ddArchivoUtils.nombreDesdeUrl("/uploads/../secreto.pdf")).toBeNull();
  });
});
