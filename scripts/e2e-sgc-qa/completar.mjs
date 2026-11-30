// Prueba de TAREA COMPLETA contra QA: por escenario, el cliente e2e-rNN hace la subsanacion de
// principio a fin (sube lo observado, envia, firma el contrato corregido) y se verifica que
// "Solicitar nueva revision" quede habilitado. NO pulsa "Solicitar nueva revision" (reenvia al SGC).
// Usa la contrasena de prueba de scripts/e2e-dd-qa/ronda7.mjs (no se imprime).
// Uso: E2E_OUT=dir [SOLO=S01,S38] node completar.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const ROOT = "C:/Proyectos/IIMP/ContratosStands";
const require = createRequire(`${ROOT}/package.json`);
const { chromium } = require("playwright-core");
const DIR = fileURLToPath(new URL(".", import.meta.url));
const OUT = process.env.E2E_OUT ?? `${DIR}/capturas/completar`;
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_BASE ?? "https://qa-ecommerce.sistemasiimp.org.pe";
const EVENTO = process.env.E2E_EVENTO ?? "c0a354e0-4c79-4b38-b88d-ff824cd28964";
const PASSWORD = /const PASSWORD = "([^"]+)"/.exec(fs.readFileSync(`${ROOT}/scripts/e2e-dd-qa/ronda7.mjs`, "utf8"))[1];
const ESC = require(`${DIR}/escenarios.cjs`);
const SOLO = (process.env.SOLO ?? "").split(",").filter(Boolean);
const ETIQUETAS_SUBIDA = [/^Adjuntar$/, /^Reemplazar$/, /^Subir versión corregida$/, /^Adjuntar archivo \d+ de \d+$/, /^Agregar archivo \d+ de \d+$/];
const BOTONES_CONTRATO = ["Firmar contrato corregido", "Subsanar observación", "Firmar contrato"];

/* PDF minimo valido (una pagina en blanco con texto). */
function pdf(texto) {
  const contenido = `BT /F1 18 Tf 72 720 Td (${texto}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let s = "%PDF-1.4\n";
  const off = [];
  objs.forEach((o, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length;
  s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  s += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(s, "latin1");
}

async function botonExacto(scope, etiqueta) {
  const todos = scope.locator("button");
  const n = await todos.count();
  for (let k = 0; k < n; k += 1) {
    const b = todos.nth(k);
    if ((await b.innerText().catch(() => "")).trim() === etiqueta && (await b.isVisible().catch(() => false))) return b;
  }
  return null;
}

async function toasts(page) {
  return (await page.locator("[data-sonner-toast]").allInnerTexts().catch(() => [])).map((t) => t.trim()).filter(Boolean);
}

async function subirArchivo(page, boton, nombre) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), boton.click()]);
  await chooser.setFiles({ name: nombre, mimeType: "application/pdf", buffer: pdf(nombre) });
  await page.waitForTimeout(3500);
}

/* Botones de subida dentro de una fila observada (fila con "Área legal:" pendiente). */
async function siguienteSubidaObservada(dlg) {
  const botones = dlg.locator("button");
  const n = await botones.count();
  for (let k = 0; k < n; k += 1) {
    const b = botones.nth(k);
    const t = (await b.innerText().catch(() => "")).trim();
    if (!ETIQUETAS_SUBIDA.some((r) => r.test(t))) continue;
    if (!(await b.isVisible().catch(() => false)) || (await b.isDisabled().catch(() => true))) continue;
    const observada = await b.evaluate((el) => {
      const fila = el.closest("div.rounded-lg");
      return Boolean(fila && /Área legal:/.test(fila.innerText));
    });
    if (observada) return { boton: b, etiqueta: t };
  }
  return null;
}

async function reemplazarEnFila(dlg, texto) {
  const botones = dlg.locator("button");
  const n = await botones.count();
  for (let k = 0; k < n; k += 1) {
    const b = botones.nth(k);
    const t = (await b.innerText().catch(() => "")).trim();
    if (t !== "Reemplazar" && t !== "Adjuntar") continue;
    const ok = await b.evaluate((el, tx) => Boolean(el.closest("div.rounded-lg")?.innerText.includes(tx)), texto);
    if (ok && (await b.isEnabled())) return b;
  }
  return null;
}

async function estadoTarjeta(page) {
  const main = page.locator("main");
  const botones = [...new Set((await main.locator("button").allInnerTexts()).map((b) => b.trim()).filter(Boolean))];
  const deshabilitados = [...new Set((await main.locator("button[disabled]").allInnerTexts()).map((b) => b.trim()).filter(Boolean))];
  const texto = (await main.innerText().catch(() => "")).slice(0, 3000);
  const solicitar = await botonExacto(main, "Solicitar nueva revisión");
  return { botones, deshabilitados, texto, solicitarHabilitado: solicitar ? await solicitar.isEnabled() : null };
}

async function irAMisSolicitudes(page) {
  const espera = page.waitForResponse((res) => res.url().includes("/api/solicitudes/listar"), { timeout: 60000 });
  await page.goto(`${BASE}/dashboard/mis-solicitudes`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await espera;
  await page.waitForTimeout(2500);
  const ahoraNo = page.getByRole("button", { name: "Ahora no" });
  if (await ahoraNo.count()) { await ahoraNo.first().click(); await page.waitForTimeout(600); }
}

async function firmaPng(browser) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.setContent('<div id="f" style="display:inline-block;padding:6px 14px;font:italic 34px cursive;color:#1e3a8a;background:transparent">Firma QA</div>');
  const png = await p.locator("#f").screenshot({ omitBackground: true });
  await ctx.close();
  return png;
}

const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
const FIRMA = await firmaPng(browser);
const resultados = [];
try {
  for (let i = 0; i < ESC.length; i += 1) {
    const esc = ESC[i];
    if (SOLO.length && !SOLO.includes(esc.id)) continue;
    const email = `e2e-r${String(i + 1).padStart(2, "0")}@example.invalid`;
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: "es-PE" });
    const r = { id: esc.id, email, pasos: [], errores: [] };
    const paso = (t) => { r.pasos.push(t); };
    try {
      const login = await ctx.request.post(`${BASE}/api/auth/login`, { data: { email, password: PASSWORD } });
      if (!login.ok()) throw new Error(`login ${login.status()}`);
      await ctx.request.post(`${BASE}/api/auth/seleccionar-evento`, { data: { eventoId: EVENTO } });
      const lj = await (await ctx.request.get(`${BASE}/api/solicitudes/listar?eventoId=${EVENTO}&page=1&per_page=10`)).json().catch(() => null);
      const fila = lj?.data?.data?.[0] ?? lj?.data?.[0];
      r.solicitudId = fila?.id;
      r.antes = { estado: fila?.estadoSolicitud, sgc: fila?.sgcLifecycleStatus, obsAbiertas: (fila?.sgcObservaciones ?? []).filter((o) => o.status !== "resolved").map((o) => ({ t: o.title, cat: o.category ?? o.categoria, req: o.requiresDocumentChange, piezas: (o.pieces ?? []).length })) };
      const page = await ctx.newPage();
      page.on("pageerror", (e) => r.errores.push(`pageerror: ${e.message.slice(0, 200)}`));
      await irAMisSolicitudes(page);
      r.inicio = await estadoTarjeta(page);
      await page.screenshot({ path: `${OUT}/${esc.id}-0-inicio.png`, fullPage: true });

      /* A. Anexos: subir cada archivo observado y enviar. */
      const subir = await botonExacto(page.locator("main"), "Subir / reemplazar documentos");
      if (subir && (await subir.isEnabled())) {
        await subir.click();
        await page.waitForTimeout(3000);
        const dlg = page.locator("[role=dialog]").last();
        let n = 0;
        for (let vuelta = 0; vuelta < 15; vuelta += 1) {
          const sig = await siguienteSubidaObservada(dlg);
          if (!sig) break;
          n += 1;
          await subirArchivo(page, sig.boton, `correccion-${esc.id}-${n}.pdf`);
          paso(`subio (${sig.etiqueta})`);
        }
        /* Solo contrato observado o devolucion sin detalle: el comentario pide otra vigencia. */
        if (n === 0) {
          const b = await reemplazarEnFila(dlg, "Vigencia de Poder");
          if (b) { n += 1; await subirArchivo(page, b, `vigencia-${esc.id}.pdf`); paso("subio vigencia (Reemplazar, pedida en el comentario)"); }
          else paso("sin fila observada ni boton Reemplazar");
        }
        r.modalAntesDeEnviar = (await dlg.innerText().catch(() => "")).slice(0, 2500);
        await page.screenshot({ path: `${OUT}/${esc.id}-1-anexos.png` });
        const enviar = await botonExacto(dlg, "Enviar documentos");
        if (enviar && (await enviar.isEnabled())) {
          await enviar.click();
          await page.waitForTimeout(5000);
          paso(`enviar documentos -> ${JSON.stringify(await toasts(page))}`);
        } else {
          paso(`Enviar documentos deshabilitado (${enviar ? await enviar.getAttribute("title") : "no existe"})`);
          await page.keyboard.press("Escape");
        }
        await irAMisSolicitudes(page);
      } else {
        paso(subir ? "Subir / reemplazar documentos deshabilitado" : "sin boton Subir / reemplazar documentos");
      }

      /* B. Contrato: firmar el contrato corregido con la firma automatica. */
      let accionContrato = null;
      for (const et of BOTONES_CONTRATO) {
        const b = await botonExacto(page.locator("main"), et);
        if (b && (await b.isEnabled())) { accionContrato = { b, et }; break; }
      }
      if (accionContrato) {
        await accionContrato.b.click();
        await page.waitForTimeout(3500);
        let dlg = page.locator("[role=dialog]").last();
        for (let k = 0; k < 6 && /Preparando contrato corregido/.test(await dlg.innerText().catch(() => "")); k += 1) {
          paso("contrato en regeneracion, reintento");
          await page.keyboard.press("Escape");
          await page.waitForTimeout(10000);
          await irAMisSolicitudes(page);
          const b = await botonExacto(page.locator("main"), accionContrato.et);
          if (!b) break;
          await b.click();
          await page.waitForTimeout(3500);
          dlg = page.locator("[role=dialog]").last();
        }
        r.modalContrato = (await dlg.innerText().catch(() => "")).slice(0, 2500);
        const firmar = (await botonExacto(dlg, "Firmar contrato corregido")) ?? (await botonExacto(dlg, "Firmar contrato"));
        if (firmar && (await firmar.isEnabled())) {
          await firmar.click();
          await page.waitForTimeout(6000);
          const auto = await botonExacto(page, "Firmar automáticamente");
          if (auto) {
            await auto.click();
            await page.waitForTimeout(2000);
            const borrar = await botonExacto(page, "Borrar y continuar");
            if (borrar) { await borrar.click(); await page.waitForTimeout(1500); }
            for (let k = 0; k < 6; k += 1) {
              /* Tras subir la firma del principal la app retoma sola y pide «Firmar definitivamente». */
              if (await botonExacto(page, "Firmar definitivamente")) break;
              const dlgF = page.getByRole("dialog", { name: "Cambiar firmas de representantes" });
              const sf = (await dlgF.count()) ? await botonExacto(dlgF, "Subir firma") : null;
              if (!sf) break;
              const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 15000 }), sf.click()]);
              await chooser.setFiles({ name: "firma-qa.png", mimeType: "image/png", buffer: FIRMA });
              await page.waitForTimeout(4000);
              paso("subio firma PNG del representante");
            }
            /* Cerrar del dialogo de firmas (no el del workspace de fondo): retoma la firma automatica. */
            const dlgFirmas = page.getByRole("dialog", { name: "Cambiar firmas de representantes" });
            if (await dlgFirmas.count()) {
              await dlgFirmas.getByRole("button", { name: "Cerrar", exact: true }).last().click();
              await page.waitForTimeout(2500);
              paso("cerro dialogo de firmas");
            }
            if (!(await botonExacto(page, "Firmar definitivamente"))) {
              const otraVez = await botonExacto(page, "Firmar automáticamente");
              if (otraVez) { await otraVez.click(); await page.waitForTimeout(2500); paso("pulso de nuevo Firmar automaticamente"); }
            }
            const definitivo = await botonExacto(page, "Firmar definitivamente");
            if (definitivo) {
              await definitivo.click();
              await page.waitForTimeout(15000);
              paso(`firmo contrato -> ${JSON.stringify(await toasts(page))}`);
            } else {
              paso("no aparecio «Firmar definitivamente»");
              r.workspace = (await page.locator("[role=dialog]").last().innerText().catch(() => "")).slice(0, 2000);
            }
          } else {
            paso("sin «Firmar automáticamente» en el workspace");
            r.workspace = (await page.locator("[role=dialog]").last().innerText().catch(() => "")).slice(0, 2000);
          }
          await page.screenshot({ path: `${OUT}/${esc.id}-2-firma.png` });
        } else {
          paso(`boton de firma del modal ${firmar ? "deshabilitado: " + (await firmar.getAttribute("title")) : "no existe"}`);
        }
        await page.keyboard.press("Escape").catch(() => {});
        await irAMisSolicitudes(page);
      } else {
        paso("sin accion de contrato");
      }

      /* C. Estado final. */
      r.final = await estadoTarjeta(page);
      await page.screenshot({ path: `${OUT}/${esc.id}-3-final.png`, fullPage: true });
    } catch (e) {
      r.errores.push(e.message.slice(0, 300));
      for (const p of ctx.pages()) await p.screenshot({ path: `${OUT}/${esc.id}-error.png` }).catch(() => {});
    }
    resultados.push(r);
    console.log(`${esc.id} solicitar=${r.final?.solicitarHabilitado} pasos=${JSON.stringify(r.pasos)} err=${r.errores.length}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  fs.writeFileSync(`${OUT}/completar${SOLO.length ? "-" + SOLO.join("_") : ""}.json`, JSON.stringify(resultados, null, 1));
}
