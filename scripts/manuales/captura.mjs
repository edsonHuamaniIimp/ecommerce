/**
 * Base comun de las capturas de los manuales.
 *
 * Usa el servidor local (`npm run dev` en localhost:3001) y un usuario semilla (prisma/seed-data.ts).
 * Las respuestas indicadas en `datos` se reemplazan por datos de DEMOSTRACION: ninguna captura muestra
 * empresas reales. Toda peticion que escriba se bloquea: solo se abren ventanas y se toman capturas.
 */
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
/* Servidor de las capturas: local por defecto; CAPTURAS_BASE (p. ej. QA) usa la cuenta de CAPTURAS_EMAIL/CAPTURAS_PASSWORD. */
const BASE = process.env.CAPTURAS_BASE ?? "http://localhost:3001";
const REMOTO = !BASE.startsWith("http://localhost");
/** PERUMIN: evento con el que trabajan los manuales. */
const EVENTO = { tipoEvento: 2, codigoEvento: 19, eventoNombre: "PERUMIN 2027", eventoPadreNombre: "PERUMIN" };

function usuarioSemilla(rol) {
  const semilla = readFileSync("prisma/seed-data.ts", "utf8");
  const fila = new RegExp(`email: "([^"]+)", role: "${rol}", password: "([^"]+)"`).exec(semilla);
  if (!fila) throw new Error(`No hay usuario semilla con rol ${rol}`);
  return { email: fila[1], password: fila[2] };
}

/** Id de la peticion (?id= o ?solicitudId=). */
export function idDe(route) {
  const p = new URL(route.request().url()).searchParams;
  return p.get("id") ?? p.get("solicitudId") ?? "";
}

/** Ayudas que recibe cada captura en `pasos(c)`. */
function ayudas(page, archivo) {
  const c = {
    page,
    ruta: () => archivo,
    boton: (nombre) => page.getByRole("button", { name: nombre }).first(),
    ventana: () => page.getByRole("dialog").last(),
    fila: (s) => page.locator("tr", { hasText: s.empresa }).first(),
    resaltar: (loc, margen = 2) => loc.evaluate((el, m) => {
      el.style.transition = "none";
      el.style.outline = "3px solid #dc2626";
      el.style.outlineOffset = `${m}px`;
      el.style.borderRadius = "8px";
    }, margen),
    revisar: async (s) => {
      await c.fila(s).getByRole("button", { name: "Revisar" }).click();
      await c.ventana().getByText("Revisar solicitud").waitFor();
      await page.waitForTimeout(900);
    },
    documento: (titulo) => c.ventana().getByText(titulo).first().locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]'),
    /* Parte de un contenedor (por defecto, la ventana abierta): desde un elemento (o el inicio) hasta otro. */
    tramo: async (desde, hasta, contenedor = c.ventana()) => {
      await page.waitForTimeout(700);
      const v = await contenedor.boundingBox();
      const ini = desde ? (await desde.boundingBox()).y - 14 : v.y;
      const fin = await hasta.boundingBox();
      await page.screenshot({ path: archivo, clip: { x: v.x, y: ini, width: v.width, height: fin.y + fin.height + 14 - ini } });
    },
    pantalla: () => page.screenshot({ path: archivo }),
    /* Pantalla sin el menu lateral ni la barra superior. */
    contenido: async (alto) => {
      const barra = await page.locator("header.sticky").first().boundingBox();
      const maximo = page.viewportSize().height - barra.height;
      await page.screenshot({ path: archivo, clip: { x: barra.x, y: barra.height, width: barra.width, height: Math.min(alto ?? maximo, maximo) } });
    },
    dialogo: async () => { await page.waitForTimeout(700); await c.ventana().screenshot({ path: archivo }); },
  };
  return c;
}

/**
 * Toma las capturas pedidas (o las indicadas por linea de comandos).
 * - rol: rol del usuario semilla; sin rol = visitante sin sesion.
 * - ruta / listo(c): pagina inicial y espera; cada captura puede traer su propia `ruta`, `listo` y `vista`.
 * - datos: { "modulo/accion": (route) => datos } respuestas GET simuladas ({ __crudo: x } responde x sin envoltorio).
 */
export async function capturar({ rol, salida, ruta, listo, capturas, datos = {}, antes }) {
  const solo = process.argv.slice(2);
  mkdirSync(salida, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  let fallos = 0;
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 940 }, locale: "es-PE", timezoneId: "America/Lima", deviceScaleFactor: 1.5 });
    if (rol) {
      const { email, password } = REMOTO
        ? { email: process.env.CAPTURAS_EMAIL, password: process.env.CAPTURAS_PASSWORD }
        : usuarioSemilla(rol);
      if (!email || !password) throw new Error("Faltan CAPTURAS_EMAIL / CAPTURAS_PASSWORD");
      const tokenDe = (res) => /token=([^;]+)/.exec(res.headers()["set-cookie"] ?? "")?.[1];
      const login = await context.request.post(`${BASE}/api/auth/login`, { data: { email, password }, timeout: 60000 });
      if (!login.ok()) throw new Error(`Login fallo: ${login.status()}`);
      const evento = await context.request.post(`${BASE}/api/auth/seleccionar-evento`, { data: EVENTO, headers: { cookie: `token=${tokenDe(login)}` }, timeout: 60000 });
      if (!evento.ok()) throw new Error(`Seleccion de evento fallo: ${evento.status()} ${await evento.text()}`);
      /* En un servidor remoto la sesion ya quedo en el contexto (cookies seguras del dominio). */
      if (!REMOTO) {
        await context.clearCookies();
        await context.addCookies([{ name: "token", value: tokenDe(evento) ?? tokenDe(login), domain: "localhost", path: "/" }]);
      }
    }
    /* Seguridad: ninguna accion que escriba sale del navegador (la ultima ruta registrada tiene prioridad). */
    await context.route("**/api/**", (route) =>
      route.request().method() === "GET"
        ? route.continue()
        : route.fulfill({ status: 409, json: { success: false, error: { code: "CONFLICT", message: "Bloqueado en capturas" } } }));
    const simulados = { "alertas/listar": () => ({ alertas: [], noLeidas: 0 }), ...datos };
    for (const [api, respuesta] of Object.entries(simulados)) {
      await context.route(new RegExp(`/api/${api}(\\?|$)`), async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        /* Si el servidor local corta la conexion, falla solo esa peticion (el error trae la cookie: no se imprime). */
        try {
          const r = await respuesta(route);
          return await route.fulfill({ status: 200, json: r?.__crudo ?? { success: true, data: r } });
        } catch {
          return route.abort().catch(() => undefined);
        }
      });
    }
    if (antes) await antes(context);

    for (const captura of capturas.filter((x) => solo.length === 0 || solo.some((s) => x.id.startsWith(s)))) {
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      if (captura.vista) await page.setViewportSize(captura.vista);
      const c = ayudas(page, `${salida}/${captura.id}.png`);
      try {
        await page.goto(`${BASE}${captura.ruta ?? ruta}`, { waitUntil: "domcontentloaded", timeout: 60000 });
        await (captura.listo ?? listo)(c);
        /* Sin el indicador de desarrollo de Next.js. */
        await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
        await page.waitForTimeout(700);
        await captura.pasos(c);
        console.log("ok", captura.id);
      } catch (err) {
        fallos += 1;
        console.error("FALLO", captura.id, err.message.split("\n").slice(0, 2).join(" "));
        if (process.env.VER_FALLO) await page.screenshot({ path: `${process.env.VER_FALLO}/fallo-${captura.id}.png` }).catch(() => {});
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  process.exitCode = fallos ? 1 : 0;
}
