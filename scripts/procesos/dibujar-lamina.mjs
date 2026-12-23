/**
 * Dibuja una lamina que no es BPMN (mapa de procesos, estados) a PNG con Chrome.
 * Uso: node scripts/procesos/dibujar-lamina.mjs scripts/procesos/<lamina>.mjs   ->  docs/09-procesos/<lamina>.png
 * La lamina exporta `ancho`, `alto` y `html` (contenido con estilos propios).
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const entrada = process.argv[2];
const { ancho, alto, html } = await import(pathToFileURL(path.resolve(entrada)).href);
const salida = `docs/09-procesos/${path.basename(entrada, ".mjs")}.png`;

const navegador = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
try {
  const pagina = await navegador.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2 });
  await pagina.setContent(`<meta charset="utf-8"><body style="margin:0;background:#fff;font-family:Calibri,'Segoe UI',Arial,sans-serif">${html}</body>`);
  const desbordes = await pagina.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== "inline").map((e) => e.textContent.trim().slice(0, 60)));
  if (desbordes.length) throw new Error(`Texto que no entra: ${desbordes.join(" | ")}`);
  await pagina.screenshot({ path: salida });
  console.log("ok ->", salida);
} finally {
  await navegador.close();
}
