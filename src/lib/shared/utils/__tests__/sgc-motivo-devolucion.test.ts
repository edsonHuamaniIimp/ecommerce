import { describe, it, expect } from "vitest";
import {
  comentarioDevolucionSgc,
  documentosAvisoDevolucionSgc,
  esMensajeAutomaticoSgc,
  motivoDevolucionVigente,
  recortarTextoSgc,
  titulosPiezasObservacionSgc,
} from "@/lib/shared/utils/sgc";

describe("recortarTextoSgc", () => {
  it("no toca un texto dentro del maximo", () => {
    expect(recortarTextoSgc("Revisar la vigencia.", 50)).toBe("Revisar la vigencia.");
  });
  it("corta por palabra y marca con «…»", () => {
    const r = recortarTextoSgc("Revisar la vigencia de poder del apoderado", 30);
    expect(r.length).toBeLessThanOrEqual(30);
    expect(r).toBe("Revisar la vigencia de poder…");
  });
  it("sin espacios cercanos corta en el maximo", () => {
    expect(recortarTextoSgc("a".repeat(40), 10)).toBe(`${"a".repeat(9)}…`);
  });
});

describe("motivoDevolucionVigente", () => {
  const history = [{ source: "observation", title: "Observación", detail: "Adjuntos a corregir: X. Comentario: Actualizar la fi", occurredAt: "2026-11-25T20:11:51Z" }];
  it("prioriza el reason completo de lastReturn abierto", () => {
    expect(motivoDevolucionVigente({ lastReturn: { reason: "  Comentario: Actualizar la ficha RUC.  ", resolvedAt: null }, history })).toBe(
      "Comentario: Actualizar la ficha RUC.",
    );
  });
  it("cae al historial si lastReturn esta resuelto o no viene", () => {
    expect(motivoDevolucionVigente({ lastReturn: { reason: "Viejo", resolvedAt: "2026-11-20T00:00:00Z" }, history })).toBe(
      "Adjuntos a corregir: X. Comentario: Actualizar la fi…",
    );
    expect(motivoDevolucionVigente({ history })).toBe("Adjuntos a corregir: X. Comentario: Actualizar la fi…");
    expect(motivoDevolucionVigente({ lastReturn: null, history: [] })).toBeNull();
  });
});

describe("esMensajeAutomaticoSgc / comentarioDevolucionSgc (Falta enviar)", () => {
  it("los textos automaticos por observacion siguen siendo automaticos", () => {
    expect(esMensajeAutomaticoSgc("Corrige el adjunto «Vigencia» y vuelve a enviarlo.")).toBe(true);
    expect(esMensajeAutomaticoSgc("Falta enviar «Ficha RUC».")).toBe(true);
    expect(esMensajeAutomaticoSgc("Falta adjuntar: Se solicita documentos.")).toBe(true);
    expect(esMensajeAutomaticoSgc("Falta completar los adjuntos de «Se solicita documentos».")).toBe(true);
  });
  it("la lista «Falta enviar: X; Y» que escribe el revisor no se oculta", () => {
    const motivo = "Falta enviar: Vigencia de Poder de Juan Pérez; DNI de Carlos Ramos.";
    expect(esMensajeAutomaticoSgc(motivo)).toBe(false);
    expect(comentarioDevolucionSgc(motivo)).toBe(motivo);
  });
  it("con «Comentario:» sigue mostrando solo el comentario", () => {
    expect(comentarioDevolucionSgc("Falta enviar: DNI. Comentario: Subir el DNI en PDF.")).toBe("Subir el DNI en PDF.");
  });
});

describe("titulosPiezasObservacionSgc", () => {
  it("lista las piezas pendientes de un grupo v11", () => {
    expect(
      titulosPiezasObservacionSgc({
        pieces: [
          { title: "Vigencia de poder", acceptedDocumentId: null },
          { title: "DNI", acceptedDocumentId: "doc-ok" },
          { title: "Ficha RUC" },
        ],
      }),
    ).toEqual(["Vigencia de poder", "Ficha RUC"]);
  });
  it("sin piezas usa expectedDocumentTitles y, sin grupo, devuelve []", () => {
    expect(titulosPiezasObservacionSgc({ expectedDocumentTitles: ["A", " "] })).toEqual(["A"]);
    expect(titulosPiezasObservacionSgc({})).toEqual([]);
  });
});

describe("documentosAvisoDevolucionSgc", () => {
  it("omite resueltas, expande grupos y usa el titulo en observaciones simples", () => {
    expect(
      documentosAvisoDevolucionSgc([
        { status: "resolved", title: "Contrato", message: "Corrige el contrato" },
        { status: "open", title: "Vigencia de Poder", message: "Corrige el adjunto «Vigencia de Poder»" },
        { status: "open", title: "Se solicita documentos", message: "Falta adjuntar: Se solicita documentos.", pieces: [{ title: "DNI del apoderado" }] },
        { status: "open", title: "Sin mensaje", message: "  " },
      ]),
    ).toEqual(["Vigencia de Poder", "DNI del apoderado"]);
  });
});
