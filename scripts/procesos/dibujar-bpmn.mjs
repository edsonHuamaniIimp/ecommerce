/**
 * Valida un .bpmn y lo dibuja a SVG y PNG con bpmn-js (el motor de bpmn.io).
 * Uso: node scripts/procesos/dibujar-bpmn.mjs docs/09-procesos/<proceso>.bpmn
 * bpmn-js no es dependencia del proyecto: instalalo en cualquier carpeta y pasala en BPMN_JS_DIR.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const entrada = process.argv[2];
const base = entrada.replace(/\.bpmn$/, "");
const dirJs = path.resolve(process.env.BPMN_JS_DIR ?? ".");
const requerir = createRequire(path.join(dirJs, "index.js"));

(async () => {
  const xml = fs.readFileSync(entrada, "utf8");
  const { BpmnModdle, default: porDefecto } = await import(pathToFileURL(requerir.resolve("bpmn-moddle")).href);
  const Moddle = BpmnModdle ?? porDefecto;
  const { warnings } = await new Moddle().fromXML(xml);
  console.log("moddle avisos:", warnings.length, warnings.slice(0, 5).map((w) => w.message).join(" | "));
  const navegador = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
  try {
    const pagina = await navegador.newPage({ viewport: { width: 1900, height: 1150 }, deviceScaleFactor: 2 });
    await pagina.setContent('<div id="c" style="width:1900px;height:1150px"></div>');
    await pagina.addScriptTag({ path: path.join(dirJs, "node_modules/bpmn-js/dist/bpmn-viewer.development.js") });
    const r = await pagina.evaluate(async (x) => {
      const v = new window.BpmnJS({ container: "#c" });
      const { warnings } = await v.importXML(x);
      const { svg } = await v.saveSVG();
      return { avisos: warnings.map((w) => w.message), svg };
    }, xml);
    console.log("visor avisos:", r.avisos.length, r.avisos.slice(0, 5).join(" | "));
    fs.writeFileSync(`${base}.svg`, r.svg, "utf8");
    const [, w, h] = /<svg[^>]*width="([\d.]+)"[^>]*height="([\d.]+)"/.exec(r.svg) ?? [null, 1760, 1050];
    const p2 = await navegador.newPage({ viewport: { width: Math.ceil(+w), height: Math.ceil(+h) }, deviceScaleFactor: 2 });
    await p2.setContent(`<body style="margin:0;background:#fff">${r.svg.replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/g, "")}</body>`);
    await p2.screenshot({ path: `${base}.png` });
    console.log("imagen", w, h);
  } finally { await navegador.close(); }
})().catch((e) => { console.error("FALLO", e.message); process.exit(1); });
