/**
 * Convierte un manual en Markdown a Word (.docx) con el formato IIMP.
 * Uso: node scripts/manuales/manual-a-word.mjs docs/08-manual/<manual>.md   (deja el .docx al lado)
 * Luego: scripts/manuales/word-a-pdf.ps1 actualiza el indice y exporta el PDF con Word.
 *
 * Reglas del Markdown: el primer `#` y la cita que le sigue (Tema, Sistema, Version...) forman la portada;
 * una imagen seguida de un parrafo en *cursiva* es figura + pie; una cita que empieza con
 * **Importante:**, **Nota:** o **Consejo:** es un recuadro; un diagrama de `09-procesos` va en hoja horizontal.
 */
import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";
import * as D from "docx";

const entrada = process.argv[2];
if (!entrada) throw new Error("Falta la ruta del manual en Markdown");
const salida = entrada.replace(/\.md$/, ".docx");
const logo = "public/iimp-logo.png";
const base = path.dirname(entrada);
const AZUL = "0F2D52", AZUL_2 = "1E3A5F", DORADO = "C9A227", GRIS = "475569", BORDE = "CBD5E1", TEXTO = "1F2937";
const FUENTE = "Calibri";
const CM = 567;
const A4 = { width: 11906, height: 16838 };
const MARGEN = 2 * CM;
const ANCHO = A4.width - 2 * MARGEN;

const decodificar = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function runs(tokens, estilo = {}) {
  return (tokens ?? []).flatMap((t) => {
    if (t.type === "strong") return runs(t.tokens, { ...estilo, bold: true });
    if (t.type === "em") return runs(t.tokens, { ...estilo, italics: true });
    if (t.type === "codespan") return [new D.TextRun({ ...estilo, text: decodificar(t.text), font: "Consolas", size: 20 })];
    if (t.tokens?.length) return runs(t.tokens, estilo);
    return [new D.TextRun({ ...estilo, text: decodificar(t.text ?? "").replace(/\n/g, " ") })];
  });
}

function medidas(archivo) {
  const b = fs.readFileSync(archivo);
  return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20), datos: b };
}

/** Tamano en cm: proporcional al real (las capturas estan a 1.5x), con tope de ancho y alto. */
function figura(archivo, alt, { maxAncho = 17, maxAlto = 15.5, porPixel = 0.011 } = {}) {
  const { ancho, alto, datos } = medidas(archivo);
  const escala = Math.min(porPixel, maxAncho / ancho, maxAlto / alto);
  const px = (cm) => Math.round((cm / 2.54) * 96);
  return new D.ImageRun({
    type: "png", data: datos,
    transformation: { width: px(ancho * escala), height: px(alto * escala) },
    altText: { title: alt, description: alt, name: alt },
    outline: { type: "solidFill", solidFillType: "rgb", value: BORDE, width: 6350 },
  });
}

const COLUMNAS = {
  Paso: [9, 22, 69], Etapa: [40, 20, 40], "Versión": [20, 17, 63], Necesitas: [58, 42], Tarjeta: [32, 68],
  "Botón": [32, 68], "Firmado por": [28, 72], "Término": [24, 76], Ficha: [24, 76],
};
const borde = { style: D.BorderStyle.SINGLE, size: 4, color: BORDE };
const BORDES = { top: borde, bottom: borde, left: borde, right: borde };

/** Ancho (%) de cada columna segun su contenido: entra la palabra mas larga y el resto se reparte por cantidad de texto. */
function anchosPorContenido(t) {
  const columnas = t.header.map((h, i) => [h.text, ...t.rows.map((f) => f[i].text)].map((x) => x.replace(/[*`]/g, "")));
  const minimos = columnas.map((textos) => Math.max(...textos.flatMap((x) => x.split(/\s+/)).map((p) => p.length)) * 1.45 + 4);
  const texto = columnas.map((textos) => Math.min(90, Math.max(...textos.map((x) => x.length))));
  const libre = Math.max(0, 100 - minimos.reduce((a, b) => a + b, 0));
  const pesos = minimos.map((m, i) => m + (libre * texto[i]) / texto.reduce((a, b) => a + b, 0));
  const total = pesos.reduce((a, b) => a + b, 0);
  return pesos.map((p) => (p * 100) / total);
}

function tabla(t) {
  const fijos = COLUMNAS[t.header[0].text];
  const pesos = fijos?.length === t.header.length ? fijos : anchosPorContenido(t);
  const anchos = pesos.map((p) => Math.round((ANCHO * p) / 100));
  anchos[anchos.length - 1] += ANCHO - anchos.reduce((a, b) => a + b, 0);
  /* Una tabla corta no se parte entre paginas. */
  const junta = t.rows.length <= 10;
  const celda = (c, i, cabecera, par, ultima) => new D.TableCell({
    width: { size: anchos[i], type: D.WidthType.DXA }, borders: BORDES, verticalAlign: D.VerticalAlign.CENTER,
    margins: { top: 70, bottom: 70, left: 110, right: 110 },
    shading: { type: D.ShadingType.CLEAR, color: "auto", fill: cabecera ? AZUL : par ? "F8FAFC" : "FFFFFF" },
    children: [new D.Paragraph({ spacing: { before: 0, after: 0, line: 252 }, keepNext: cabecera || (junta && !ultima), children: runs(c.tokens, cabecera ? { bold: true, color: "FFFFFF", size: 21 } : { size: 21 }) })],
  });
  return new D.Table({
    width: { size: ANCHO, type: D.WidthType.DXA }, columnWidths: anchos, layout: D.TableLayoutType.FIXED,
    rows: [
      new D.TableRow({ tableHeader: true, cantSplit: true, children: t.header.map((c, i) => celda(c, i, true)) }),
      ...t.rows.map((f, n) => new D.TableRow({ cantSplit: true, children: f.map((c, i) => celda(c, i, false, n % 2 === 1, n === t.rows.length - 1)) })),
    ],
  });
}

function recuadro(t) {
  const alerta = /^\s*\*\*Importante/.test(t.text);
  const [color, fondo] = alerta ? [DORADO, "FDF6E3"] : [AZUL_2, "EFF4FA"];
  const lado = { style: D.BorderStyle.SINGLE, size: 2, color: fondo, space: 6 };
  return t.tokens.filter((p) => p.type === "paragraph").map((p) => new D.Paragraph({
    spacing: { before: 160, after: 200 }, keepLines: true, indent: { left: 200, right: 160 },
    shading: { type: D.ShadingType.CLEAR, color: "auto", fill: fondo },
    border: { left: { style: D.BorderStyle.SINGLE, size: 24, color, space: 8 }, top: lado, bottom: lado, right: lado },
    children: runs(p.tokens),
  }));
}

/* ---------- Lectura del Markdown ---------- */
const tokens = marked.lexer(fs.readFileSync(entrada, "utf8")).filter((t) => t.type !== "space");
const titulo = tokens.shift().text;
const ficha = tokens.shift().tokens[0].text.split("\n").map((l) => /\*\*(.+?):\*\*\s*(.+)/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]);
const dato = (k) => ficha.find(([c]) => c === k)?.[1] ?? "";

const listas = [];
const secciones = [{ horizontal: false, hijos: [] }];
const agregar = (...x) => secciones[secciones.length - 1].hijos.push(...x);
const esImagen = (t) => t?.type === "paragraph" && t.tokens.length === 1 && t.tokens[0].type === "image";
const esDiagrama = (t) => esImagen(t) && t.tokens[0].href.includes("09-procesos");
const esTexto = (t) => (t?.type === "paragraph" && !esImagen(t) && !esPie(t)) || t?.type === "blockquote";
/** Pagina horizontal: el titulo y la frase que presentan al diagrama van con el, no solos en la pagina anterior. */
const presentaDiagrama = (i) => tokens[i]?.type === "heading" && (esDiagrama(tokens[i + 1]) || (esTexto(tokens[i + 1]) && esDiagrama(tokens[i + 2])));
const esPie = (t) => t?.type === "paragraph" && t.tokens.length === 1 && t.tokens[0].type === "em";

/* Alto (cm) que ya ocupan el titulo y la frase en la pagina horizontal del diagrama. */
let previos = 0;
for (let i = 0; i < tokens.length; i += 1) {
  const t = tokens[i];
  if (t.type === "heading") {
    if (presentaDiagrama(i)) { secciones.push({ horizontal: true, hijos: [] }); previos = esDiagrama(tokens[i + 1]) ? 1.6 : 2.6; }
    const nivel = t.depth === 2 ? D.HeadingLevel.HEADING_1 : D.HeadingLevel.HEADING_2;
    agregar(new D.Paragraph({ heading: nivel, children: runs(t.tokens) }));
  } else if (esImagen(t)) {
    const img = t.tokens[0];
    const archivo = path.resolve(base, img.href);
    const horizontal = esDiagrama(t);
    const pie = esPie(tokens[i + 1]) ? tokens[++i] : null;
    if (horizontal && !previos) secciones.push({ horizontal: true, hijos: [] });
    /* Una frase suelta entre dos diagramas se queda bajo el primero: sola ocuparia una pagina. */
    const cierra = horizontal && esTexto(tokens[i + 1]) && presentaDiagrama(i + 2);
    agregar(new D.Paragraph({
      alignment: D.AlignmentType.CENTER, spacing: { before: horizontal ? 0 : 140, after: 60 }, keepNext: Boolean(pie),
      children: [figura(archivo, img.text, horizontal ? { maxAncho: 25.4, maxAlto: 14.7 - previos - (cierra ? 1.4 : 0), porPixel: 1 } : {})],
    }));
    if (pie) agregar(new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { before: 0, after: 220 }, children: runs(pie.tokens[0].tokens, { color: GRIS, size: 19, italics: true }) }));
    if (cierra) { const texto = tokens[++i]; agregar(...(texto.type === "blockquote" ? recuadro(texto) : [new D.Paragraph({ children: runs(texto.tokens) })])); }
    if (horizontal) { secciones.push({ horizontal: false, hijos: [] }); previos = 0; }
  } else if (t.type === "paragraph") {
    const siguiente = tokens[i + 1];
    agregar(new D.Paragraph({ keepNext: ["list", "table"].includes(siguiente?.type), children: runs(t.tokens) }));
  } else if (t.type === "list") {
    const referencia = `lista-${listas.length}`;
    listas.push({ referencia, ordenada: t.ordered, inicio: Number(t.start) || 1 });
    t.items.forEach((item, n) => agregar(new D.Paragraph({
      numbering: { reference: referencia, level: 0 }, spacing: { before: 0, after: n === t.items.length - 1 ? 160 : 60 }, keepLines: true,
      children: runs(item.tokens.filter((x) => x.type !== "space")),
    })));
  } else if (t.type === "table") {
    agregar(tabla(t), new D.Paragraph({ spacing: { before: 0, after: 120 }, children: [] }));
  } else if (t.type === "blockquote") {
    agregar(...recuadro(t));
  } else {
    throw new Error(`Bloque no soportado: ${t.type}`);
  }
}

/* ---------- Portada ---------- */
const logoPx = medidas(logo);
const portada = [
  new D.Paragraph({ spacing: { before: 600, after: 2600 }, children: [new D.ImageRun({ type: "png", data: logoPx.datos, transformation: { width: 202, height: 65 }, altText: { title: "IIMP", description: "Instituto de Ingenieros de Minas del Perú", name: "IIMP" } })] }),
  new D.Paragraph({ spacing: { before: 0, after: 60 }, children: [new D.TextRun({ text: (dato("Tipo") || "Manual de usuario").toUpperCase(), bold: true, color: DORADO, size: 24, characterSpacing: 60 })] }),
  new D.Paragraph({ style: "Title", children: [new D.TextRun(titulo)] }),
  new D.Paragraph({ spacing: { before: 0, after: 900 }, border: { bottom: { style: D.BorderStyle.SINGLE, size: 18, color: DORADO, space: 14 } }, children: [new D.TextRun({ text: dato("Tema"), size: 32, color: AZUL_2 })] }),
  ...ficha.filter(([c]) => !["Tema", "Tipo"].includes(c)).map(([c, v]) => new D.Paragraph({
    spacing: { before: 0, after: 90 }, tabStops: [{ type: D.TabStopType.LEFT, position: 4 * CM }],
    children: [new D.TextRun({ text: c, bold: true, color: AZUL }), new D.TextRun({ text: `\t${v}` })],
  })),
];
const indice = [
  new D.Paragraph({ pageBreakBefore: true, spacing: { before: 0, after: 200 }, children: [new D.TextRun({ text: "Contenido", bold: true, color: AZUL, size: 32 })] }),
  new D.TableOfContents("Contenido", { hyperlink: true, headingStyleRange: "1-2" }),
];

const encabezado = (ancho) => new D.Header({ children: [new D.Paragraph({
  spacing: { before: 0, after: 0 }, tabStops: [{ type: D.TabStopType.RIGHT, position: ancho }],
  border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: DORADO, space: 4 } },
  children: [new D.TextRun({ text: titulo, bold: true, color: AZUL, size: 18 }), new D.TextRun({ text: `\t${dato("Tema")}`, color: GRIS, size: 18 })],
})] });
const pieDePagina = (ancho) => new D.Footer({ children: [new D.Paragraph({
  spacing: { before: 0, after: 0 }, tabStops: [{ type: D.TabStopType.RIGHT, position: ancho }],
  children: [
    new D.TextRun({ text: `IIMP · Versión ${dato("Versión")}`, color: GRIS, size: 18 }),
    new D.TextRun({ color: GRIS, size: 18, children: ["\tPágina ", D.PageNumber.CURRENT, " de ", D.PageNumber.TOTAL_PAGES] }),
  ],
})] });

const pagina = (horizontal) => ({
  size: { ...A4, orientation: horizontal ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT },
  margin: { top: 2.3 * CM, bottom: 2 * CM, left: MARGEN, right: MARGEN, header: Math.round(1.1 * CM), footer: Math.round(1 * CM) },
});
const titular = (size, color, before, after) => ({ run: { font: FUENTE, size, bold: true, color }, paragraph: { spacing: { before, after }, keepNext: true, keepLines: true } });

const documento = new D.Document({
  creator: "IIMP", lastModifiedBy: "IIMP", title: `${titulo} — ${dato("Tema")}`, description: `Versión ${dato("Versión")}`,
  styles: {
    default: {
      document: { run: { font: FUENTE, size: 22, color: TEXTO, language: { value: "es-PE" } }, paragraph: { spacing: { before: 0, after: 140, line: 276 } } },
      title: { run: { font: FUENTE, size: 64, bold: true, color: AZUL }, paragraph: { spacing: { before: 0, after: 60 }, keepNext: true } },
      heading1: titular(34, AZUL, 420, 140),
      heading2: titular(26, AZUL_2, 280, 100),
    },
  },
  numbering: { config: listas.map((l) => ({
    reference: l.referencia,
    levels: [{
      level: 0, format: l.ordenada ? D.LevelFormat.DECIMAL : D.LevelFormat.BULLET, text: l.ordenada ? "%1." : "•", start: l.inicio, alignment: D.AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 500, hanging: 320 } }, run: l.ordenada ? { bold: true, color: AZUL } : { color: DORADO } },
    }],
  })) },
  sections: [
    { properties: { page: pagina(false) }, children: [...portada, ...indice] },
    ...secciones.filter((s) => s.hijos.length).map((s) => {
      const ancho = s.horizontal ? A4.height - 2 * MARGEN : ANCHO;
      return { properties: { type: D.SectionType.NEXT_PAGE, page: pagina(s.horizontal) }, headers: { default: encabezado(ancho) }, footers: { default: pieDePagina(ancho) }, children: s.hijos };
    }),
  ],
});
D.Packer.toBuffer(documento).then((b) => { fs.writeFileSync(salida, b); console.log("docx", b.length, "secciones", secciones.length, "listas", listas.length); });
