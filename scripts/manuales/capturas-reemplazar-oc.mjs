/**
 * Capturas de la guia "Reemplazar tu orden de compra (OC)" para el cliente (docs/08-manual/img/reemplazar-oc).
 * Ver scripts/manuales/captura.mjs: datos de DEMOSTRACION, ninguna escritura sale del navegador.
 * Caso: la solicitud de factura ya se envio, la factura aun no se emite y la OC subida tiene otro monto.
 * Uso: node scripts/manuales/capturas-reemplazar-oc.mjs [id-de-captura ...]
 */
import { capturar } from "./captura.mjs";
import * as F from "./demo-facturacion.mjs";

const PERMISOS = ["eventos:datos", "stands:plano", "mis-reservas:view", "write:reservas", "pagos:view", "pagos:manage", "dd:formulario"];
const EMPRESA = "EMPRESA DEMO S.A.C.";
const CORREO = "contacto@empresademo.pe";

/* Solicitud enviada con OC declarada y 3 cuotas (40/30/30), sin factura emitida. */
const [c1] = F.ENVIADA.cuotas;
const cuotaDe = (numero, monto, vence) => ({ ...c1, id: `oc-c${numero}`, numero, monto, fechaVencimiento: `${vence}T05:00:00.000Z` });
const CUOTAS = [cuotaDe(1, 13735.2, "2027-01-15"), cuotaDe(2, 10301.4, "2027-02-15"), cuotaDe(3, 10301.4, "2027-06-15")];
const FILA = {
  ...F.ENVIADA, id: "oc000001", standCode: "E-12, E-11", moneda: "US$", empresaFacturacion: EMPRESA, correoSolicitante: CORREO,
  cuotas: CUOTAS, montoTotal: 34338,
};

/* Documentos de la cuenta corriente: la OC con otro monto y, despues, la OC corregida. */
const OC_ANTERIOR = { item: 1, tipo: "OC", cuota: 1, link: "/demo/oc.pdf", nombre: "OC 2612-0033 (US$ 16,209.90).pdf", fecha: "2026-12-22T20:26:04" };
const OC_CORREGIDA = { item: 2, tipo: "OC", cuota: 1, link: "/demo/oc.pdf", nombre: "OC 2612-0033 corregida (US$ 13,735.20).pdf", fecha: "2026-12-23T10:15:00" };
const ARCHIVOS = { antes: [OC_ANTERIOR], ambas: [OC_ANTERIOR, OC_CORREGIDA], despues: [OC_CORREGIDA] };
const casoDe = (route) => new URL(route.request().frame().url()).searchParams.get("caso") ?? "antes";

const RUTA = "/dashboard/mis-pagos";
const listo = async (c) => {
  await c.page.locator("button:has(svg.lucide-files)").first().waitFor({ timeout: 30000 });
  /* Aviso de datos de empresa incompletos de la cuenta de prueba: se cierra para que no tape la pantalla. */
  const ahoraNo = c.page.getByRole("button", { name: "Ahora no" });
  await ahoraNo.waitFor({ timeout: 5000 }).then(() => ahoraNo.click(), () => undefined);
  await c.page.waitForTimeout(500);
};
const botonDocumentos = (c) => c.page.locator("button:has(svg.lucide-files)").first();

/** Lista "Documentos subidos" de la ventana (columna derecha). */
const listaSubidos = (c) => c.ventana().getByText(/Documentos subidos/).locator("xpath=ancestor::div[contains(@class,'space-y-2')][1]");
async function capturarLista(c) {
  const titulo = c.ventana().getByText(/Documentos subidos/);
  const grupo = titulo.locator("xpath=following-sibling::div[1]");
  await c.tramo(titulo, grupo, listaSubidos(c));
}

/** Abre "Documentos para tu factura" de la cuota 1 y espera la lista. */
async function abrir(c) {
  await botonDocumentos(c).click();
  await c.ventana().getByText("Documentos subidos").waitFor();
  await c.ventana().getByText("Cuota 1").first().waitFor();
  await c.page.waitForTimeout(900);
}

const CAPTURAS = [
  {
    id: "paso1",
    ruta: `${RUTA}?caso=antes`,
    pasos: async (c) => {
      const boton = botonDocumentos(c);
      await c.resaltar(boton, 3);
      await c.page.mouse.move(2, 2);
      const tarjeta = boton.locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
      await c.page.waitForTimeout(400);
      await tarjeta.screenshot({ path: c.ruta() });
    },
  },
  {
    id: "paso2",
    ruta: `${RUTA}?caso=antes`,
    pasos: async (c) => {
      await abrir(c);
      const v = c.ventana();
      await v.getByRole("button", { name: /Orden de compra/ }).first().click();
      await c.page.waitForTimeout(300);
      await c.resaltar(v.getByText(/Tu orden de compra de la cuota 1 debe ser por/).locator("xpath=ancestor::div[1]"), 3);
      await c.resaltar(v.getByRole("button", { name: /Orden de compra/ }).first(), 2);
      await c.resaltar(v.getByText("Arrastra tu documento").locator("xpath=ancestor::div[contains(@class,'border-dashed')][1]"), 2);
      await c.dialogo();
    },
  },
  {
    id: "paso3",
    ruta: `${RUTA}?caso=antes`,
    pasos: async (c) => {
      await abrir(c);
      const v = c.ventana();
      await v.getByRole("button", { name: /Orden de compra/ }).first().click();
      /* Elegir el archivo abre la confirmacion "Subir documento" (no se sube nada: se captura y se cierra). */
      await v.locator("input[type=file]").first().setInputFiles({ name: "OC 2612-0033 corregida.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 demo") });
      const confirmar = c.page.getByRole("dialog").filter({ hasText: "Subir documento" }).last();
      await confirmar.waitFor();
      await c.page.waitForTimeout(500);
      await c.resaltar(confirmar.getByRole("button", { name: "Subir", exact: true }), 2);
      await confirmar.screenshot({ path: c.ruta() });
    },
  },
  {
    id: "paso4",
    ruta: `${RUTA}?caso=ambas`,
    pasos: async (c) => {
      await abrir(c);
      const v = c.ventana();
      const anterior = v.getByText(OC_ANTERIOR.nombre).locator("xpath=ancestor::div[contains(@class,'p-2.5')][1]");
      await c.resaltar(anterior.getByRole("button", { name: "Quitar documento" }), 2);
      await c.resaltar(anterior, 1);
      await capturarLista(c);
    },
  },
  {
    id: "paso5",
    ruta: `${RUTA}?caso=ambas`,
    pasos: async (c) => {
      await abrir(c);
      const v = c.ventana();
      await v.getByText(OC_ANTERIOR.nombre).locator("xpath=ancestor::div[contains(@class,'p-2.5')][1]").getByRole("button", { name: "Quitar documento" }).click();
      const confirmar = c.page.getByRole("dialog").filter({ hasText: "Se quitara de la cuenta corriente" }).last();
      await confirmar.waitFor();
      await c.page.waitForTimeout(500);
      await c.resaltar(confirmar.getByRole("button", { name: "Quitar", exact: true }), 2);
      await confirmar.screenshot({ path: c.ruta() });
    },
  },
  {
    id: "paso6",
    ruta: `${RUTA}?caso=despues`,
    pasos: async (c) => {
      await abrir(c);
      await c.resaltar(c.ventana().getByText(OC_CORREGIDA.nombre).locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]"), 2);
      await capturarLista(c);
    },
  },
];

await capturar({
  rol: "asociado",
  salida: "docs/08-manual/img/reemplazar-oc",
  listo,
  capturas: CAPTURAS,
  datos: {
    "auth/session": async (route) => ({ __crudo: { ...(await (await route.fetch()).json()), email: CORREO, roles: ["cliente"], permissions: PERMISOS } }),
    "pagos/listar": () => ({ data: [FILA], total: 1, page: 1, perPage: 10, totalPages: 1 }),
    "pagos/archivos": (route) => ARCHIVOS[casoDe(route)] ?? ARCHIVOS.antes,
  },
});

/* ---------- Guia en una sola imagen (para enviar al cliente) ---------- */
const PASOS = [
  ["paso1", "Entra a <b>Facturación › Mis documentos</b>. En la <b>cuota 1</b>, haz clic en el ícono <b>Documentos para tu factura</b>."],
  ["paso2", "Revisa en el recuadro azul el monto que debe llevar tu OC. Elige <b>Orden de compra (OC)</b>, deja la <b>cuota 1</b> y arrastra el archivo de la <b>OC corregida</b> al recuadro (o haz clic en él para buscarlo)."],
  ["paso3", "Confirma con <b>Subir</b>. Tu OC queda registrada en ese momento: no hay que presionar otro botón."],
  ["paso4", "En <b>Documentos subidos</b> verás las dos OC. Haz clic en el ícono de <b>basura</b> de la OC anterior (la del monto distinto)."],
  ["paso5", "Confirma con <b>Quitar</b>."],
  ["paso6", "Listo: queda solo la <b>OC corregida</b>. El área de Facturación la revisará para emitir tu factura."],
];

async function componerGuia(carpeta) {
  const { chromium } = await import("playwright-core");
  const { existsSync, readFileSync } = await import("node:fs");
  const img = (id) => `data:image/png;base64,${readFileSync(`${carpeta}/${id}.png`).toString("base64")}`;
  if (!PASOS.every(([id]) => existsSync(`${carpeta}/${id}.png`))) return;
  const pasos = PASOS.map(([id, texto], i) => `
    <section class="paso">
      <div class="texto"><span class="num">${i + 1}</span><p>${texto}</p></div>
      <img class="${/^paso[3456]$/.test(id) ? "chica" : ""}" src="${img(id)}" />
    </section>`).join("");
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
    body{margin:0;background:#f1f5f9;font-family:Inter,"Segoe UI",Arial,sans-serif;color:#0f172a}
    .hoja{width:1100px;margin:0 auto;padding:36px 40px 40px;background:#fff}
    .marca{font-size:13px;font-weight:700;letter-spacing:.08em;color:#1e3a5f;text-transform:uppercase}
    h1{margin:6px 0 6px;font-size:28px;color:#1e3a5f}
    .sub{margin:0 0 18px;font-size:16px;color:#475569}
    .nota{border:1px solid #93c5fd;background:#eff6ff;border-radius:10px;padding:12px 16px;font-size:15px;margin-bottom:22px}
    .paso{border-top:1px solid #e2e8f0;padding:20px 0}
    .texto{display:flex;gap:12px;align-items:flex-start;margin-bottom:12px}
    .num{flex:0 0 32px;height:32px;border-radius:50%;background:#dc2626;color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;font-size:17px}
    .texto p{margin:4px 0 0;font-size:17px;line-height:1.45}
    img{display:block;max-width:100%;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 2px 8px rgba(15,23,42,.08)}
    img.chica{max-width:560px}
    .pie{margin-top:8px;font-size:13px;color:#64748b}
  </style></head><body><div class="hoja">
    <div class="marca">IIMP · Portal de exhibidores</div>
    <h1>Cómo reemplazar tu orden de compra (OC)</h1>
    <p class="sub">Si subiste una OC con un monto distinto al de tu cuota, puedes cambiarla mientras tu factura aún no se emite.</p>
    <div class="nota"><b>Importante:</b> el monto de la cuota ya incluye el IGV. Tu OC debe ser por ese total (valor de venta + IGV); no le sumes el IGV otra vez.</div>
    ${pasos}
    <p class="pie">Imágenes referenciales: en tu pantalla verás los datos y montos de tu propia solicitud.</p>
  </div></body></html>`;
  const browser = await chromium.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: true });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 1.5 })).newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.locator(".hoja").screenshot({ path: `${carpeta}/guia-reemplazar-oc.png` });
    console.log("ok guia-reemplazar-oc");
  } finally {
    await browser.close();
  }
}

await componerGuia("docs/08-manual/img/reemplazar-oc");
