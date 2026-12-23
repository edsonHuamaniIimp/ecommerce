/** Contrato y firma de EJEMPLO (sin datos reales) para las capturas de la vista de firma. */
import { PDFDocument, StandardFonts, concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState, rgb } from "pdf-lib";

/* PNG transparente: marca en el PDF el espacio de cada firma, igual que la plantilla real. */
const VACIO = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=";
const PARRAFO = "Este documento es solo un ejemplo para el manual. No es un contrato, no tiene valor legal y no usa datos de ninguna empresa.";

export async function contratoDemo() {
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const imagen = await pdf.embedPng(VACIO);
  const tinta = rgb(0.15, 0.19, 0.27);

  const pagina = (titulo) => {
    const p = pdf.addPage([595, 842]);
    p.drawText(titulo, { x: 76, y: 770, size: 13, font: negrita, color: tinta });
    return p;
  };
  const parrafos = (p, desde, cuantos) => {
    for (let i = 0; i < cuantos; i += 1) {
      p.drawText(PARRAFO, { x: 76, y: desde - i * 62, size: 10, font: normal, color: tinta, maxWidth: 443, lineHeight: 15 });
    }
  };
  const espacioFirma = (p, x, y, nombre) => {
    const clave = p.node.newXObject("Firma", imagen.ref);
    p.pushOperators(pushGraphicsState(), concatTransformationMatrix(150, 0, 0, 52, x, y), drawObject(clave), popGraphicsState());
    p.drawLine({ start: { x, y: y - 4 }, end: { x: x + 150, y: y - 4 }, thickness: 0.8, color: tinta });
    p.drawText(nombre, { x, y: y - 18, size: 9, font: normal, color: tinta });
  };

  parrafos(pagina("CONTRATO DE EXHIBICIÓN (EJEMPLO)"), 735, 9);
  const firmas = pagina("FIRMAS");
  parrafos(firmas, 735, 2);
  firmas.drawText("Lima, 19 de diciembre de 2026", { x: 76, y: 590, size: 10, font: normal, color: tinta });
  firmas.drawText("IIMP", { x: 76, y: 440, size: 9, font: normal, color: tinta });
  espacioFirma(firmas, 226, 458, "Ana Demo Rojas");
  espacioFirma(firmas, 390, 458, "Luis Demo Paz");
  const declaracion = pagina("DECLARACIÓN DE CUMPLIMIENTO (EJEMPLO)");
  parrafos(declaracion, 735, 3);
  espacioFirma(declaracion, 76, 440, "Nombre y cargo: Ana Demo Rojas");
  espacioFirma(declaracion, 330, 440, "Nombre y cargo: Luis Demo Paz");
  return Buffer.from(await pdf.save());
}

/** Firma dibujada de ejemplo. */
export const FIRMA_DEMO = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80" viewBox="0 0 240 80"><path d="M12 56C30 10 44 12 42 42S62 66 74 34s18 26 30 14 12-30 22-12 10 24 24 8 20-22 30-4 18 10 46-10" fill="none" stroke="#1e3a8a" stroke-width="4" stroke-linecap="round"/></svg>',
);
