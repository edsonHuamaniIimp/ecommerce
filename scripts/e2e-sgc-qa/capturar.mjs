// Playwright contra QA: lo que ve cada cliente e2e-rNN tras la devolucion del SGC.
// Usa la contrasena de prueba definida en scripts/e2e-dd-qa/ronda7.mjs (no se imprime).
import { createRequire } from "node:module";
import fs from "node:fs";
const ROOT = "C:/Proyectos/IIMP/ContratosStands";
const require = createRequire(`${ROOT}/package.json`);
const { chromium } = require("playwright-core");
import { fileURLToPath } from "node:url";
const DIR = fileURLToPath(new URL(".", import.meta.url));
const OUT = process.env.E2E_OUT ?? `${DIR}/capturas`;
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_BASE ?? "https://qa-ecommerce.sistemasiimp.org.pe";
const EVENTO = process.env.E2E_EVENTO ?? "c0a354e0-4c79-4b38-b88d-ff824cd28964";
/* Correos por escenario en el orden de SOLO (opcional, para local). */
const EMAILS = (process.env.OBS_EMAILS ?? "").split(",").filter(Boolean);
const PASSWORD = /const PASSWORD = "([^"]+)"/.exec(fs.readFileSync(`${ROOT}/scripts/e2e-dd-qa/ronda7.mjs`, "utf8"))[1];
const ESC = require(`${DIR}/escenarios.cjs`);
const SOLO = (process.env.SOLO ?? "").split(",").filter(Boolean);
const MOVIL = (process.env.MOVIL ?? "").split(",").filter(Boolean);
const ACCIONES = ["Subsanar observación", "Subir / reemplazar documentos", "Firmar contrato corregido", "Adjuntar documentos", "Firmar contrato"];

async function botonExacto(page, etiqueta) {
  const todos = page.locator("main button");
  const n = await todos.count();
  for (let k = 0; k < n; k += 1) {
    const b = todos.nth(k);
    if ((await b.innerText().catch(() => "")).trim() === etiqueta && (await b.isVisible())) return b;
  }
  return null;
}

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
const resultados = [];
try {
  for (let i = 0; i < ESC.length; i += 1) {
    const esc = ESC[i];
    if (SOLO.length && !SOLO.includes(esc.id)) continue;
    const email = (SOLO.length && EMAILS[SOLO.indexOf(esc.id)]) || `e2e-r${String(i + 1).padStart(2, "0")}@example.invalid`;
    const movil = MOVIL.length > 0;
    if (movil && !MOVIL.includes(esc.id)) continue;
    const ctx = await browser.newContext({ viewport: movil ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, locale: "es-PE" });
    const r = { id: esc.id, email, movil };
    const sfx = movil ? "-movil" : "";
    try {
      const login = await ctx.request.post(`${BASE}/api/auth/login`, { data: { email, password: PASSWORD } });
      if (!login.ok()) throw new Error(`login ${login.status()}`);
      await ctx.request.post(`${BASE}/api/auth/seleccionar-evento`, { data: { eventoId: EVENTO } });
      const lj = await (await ctx.request.get(`${BASE}/api/solicitudes/listar?eventoId=${EVENTO}&page=1&per_page=10`)).json().catch(() => null);
      const fila = lj?.data?.data?.[0] ?? lj?.data?.[0];
      r.api = fila ? { estadoSolicitud: fila.estadoSolicitud, sgc: fila.sgcLifecycleStatus, motivo: fila.sgcDevolucionMotivo, obs: (fila.sgcObservaciones || []).map((o) => ({ st: o.status, t: o.title, cat: o.category, piezas: (o.pieces || []).length })) } : { keys: lj && Object.keys(lj) };
      const page = await ctx.newPage();
      const esperaListado = page.waitForResponse((res) => res.url().includes("/api/solicitudes/listar"), { timeout: 60000 });
      await page.goto(`${BASE}/dashboard/mis-solicitudes`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await esperaListado;
      await page.waitForTimeout(3000);
      const ahoraNo = page.getByRole("button", { name: "Ahora no" });
      if (await ahoraNo.count()) { r.popupEmpresa = true; await ahoraNo.first().click(); await page.waitForTimeout(800); }
      await page.screenshot({ path: `${OUT}/${esc.id}${sfx}-1-tarjeta.png`, fullPage: true });
      r.textoTarjeta = (await page.locator("main").innerText().catch(() => page.innerText("body"))).slice(0, 6000);
      r.botones = [...new Set((await page.locator("main button").allInnerTexts()).map((b) => b.trim()).filter(Boolean))];
      r.deshabilitados = [...new Set((await page.locator("main button[disabled]").allInnerTexts()).map((b) => b.trim()).filter(Boolean))];
      /* Cada accion por separado (no se pulsa "Solicitar nueva revision": reenvia al SGC). */
      r.modales = {};
      for (const etiqueta of ACCIONES) {
        const b = await botonExacto(page, etiqueta);
        if (!b || (await b.isDisabled())) continue;
        r.clic ??= etiqueta;
        await b.click();
        await page.waitForTimeout(3000);
        const dlg = page.locator("[role=dialog]").last();
        const texto = (await dlg.innerText().catch(() => "")).slice(0, 7000);
        r.modales[etiqueta] = texto;
        r.modalAccion ??= texto;
        const slug = etiqueta.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
        await page.screenshot({ path: `${OUT}/${esc.id}${sfx}-2-${slug}.png`, fullPage: false });
        await page.keyboard.press("Escape");
        await page.waitForTimeout(1000);
      }
      const ver = await botonExacto(page, "Ver detalle");
      if (ver) {
        await ver.click();
        await page.waitForTimeout(3000);
        const dlg = page.locator("[role=dialog]").last();
        r.modalDetalle = (await dlg.innerText().catch(() => "")).slice(0, 9000);
        await page.screenshot({ path: `${OUT}/${esc.id}${sfx}-3-detalle.png`, fullPage: false });
        await page.keyboard.press("Escape");
      }
      const al = await ctx.request.get(`${BASE}/api/alertas/listar`);
      if (al.ok()) {
        const j = await al.json();
        r.alertas = (j.data?.alertas ?? j.alertas ?? []).slice(0, 6).map((a) => ({ titulo: a.titulo ?? a.title, mensaje: a.mensaje ?? a.message }));
      }
    } catch (e) {
      r.error = e.message;
    }
    resultados.push(r);
    console.log(`${esc.id} ${r.error ?? "ok"} clic=${r.clic ?? "-"} botones=${JSON.stringify(r.botones ?? [])}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  fs.writeFileSync(`${OUT}/resultados${SOLO.length ? "-" + SOLO.join("_") : ""}${MOVIL.length ? "-movil" : ""}.json`, JSON.stringify(resultados, null, 1));
}
