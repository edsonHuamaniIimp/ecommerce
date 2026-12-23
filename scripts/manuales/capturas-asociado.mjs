/**
 * Capturas del manual del Asociado (docs/08-manual/img-asociado). Ver scripts/manuales/captura.mjs.
 * Uso: node scripts/manuales/capturas-asociado.mjs [id-de-captura ...]
 */
import { capturar, idDe } from "./captura.mjs";
import { NUEVA, FIRMADA, POR_FIRMAR, NO_APTA, EN_SGC, CON_ADICIONALES, FILAS, filtrarSolicitudes, porId, EXPEDIENTE, HISTORIAL, EDICION } from "./demo-solicitudes.mjs";

/** Pagina que muestra solo la solicitud con documentos adicionales. */
const VISTA_ADICIONALES = "adicionales";

/* ---------- Capturas ---------- */
const CAPTURAS = [
  {
    id: "01-bandeja",
    pasos: async (c) => {
      await c.resaltar(c.page.locator('a[href="/dashboard/solicitudes"]').first(), -3);
      await c.pantalla();
    },
  },
  {
    id: "02-buscar-filtrar",
    pasos: async (c) => {
      await c.boton("Filtros").click();
      await c.page.waitForTimeout(500);
      await c.resaltar(c.page.getByPlaceholder("Buscar por empresa"));
      await c.resaltar(c.boton("Filtros"));
      await c.pantalla();
    },
  },
  {
    id: "03-botones-fila",
    vista: { width: 1440, height: 1200 },
    pasos: async (c) => {
      const cabecera = await c.page.locator("th", { hasText: "Debida diligencia" }).first().boundingBox();
      const fila = await c.fila(NUEVA).boundingBox();
      await c.page.screenshot({
        path: c.ruta(),
        clip: { x: cabecera.x, y: cabecera.y, width: fila.x + fila.width - cabecera.x, height: fila.y + fila.height - cabecera.y },
      });
    },
  },
  {
    id: "04-detalle",
    vista: { width: 1440, height: 760 },
    pasos: async (c) => {
      await c.fila(EN_SGC).getByRole("button", { name: "Ver detalle" }).click();
      await c.dialogo();
    },
  },
  {
    id: "05-dd-no-apta",
    pasos: async (c) => {
      await c.revisar(NO_APTA);
      await c.resaltar(c.ventana().getByRole("alert").first());
      await c.tramo(null, c.documento("Ficha RUC"));
    },
  },
  {
    id: "06-enviar-contrato",
    pasos: async (c) => {
      await c.revisar(NUEVA);
      await c.resaltar(c.ventana().getByRole("button", { name: "Enviar contrato" }));
      await c.tramo(null, c.documento("DNI o Pasaporte"));
    },
  },
  {
    id: "07-observar",
    vista: { width: 1440, height: 1480 },
    pasos: async (c) => {
      await c.revisar(NUEVA);
      const marca = c.ventana().getByText("Observar", { exact: true }).nth(1);
      await marca.click();
      await c.ventana().getByPlaceholder("Escribe tu descargo").fill("La vigencia de poder está vencida. Sube una vigencia actualizada.");
      await c.resaltar(marca.locator("xpath=.."));
      const observar = c.ventana().getByRole("button", { name: /^Observar/ });
      await c.resaltar(observar);
      await c.tramo(c.ventana().getByText("Documentos adjuntos").first(), observar);
    },
  },
  {
    id: "08-confirmar-observacion",
    pasos: async (c) => {
      await c.revisar(NUEVA);
      await c.ventana().getByText("Observar", { exact: true }).nth(1).click();
      await c.ventana().getByPlaceholder("Escribe tu descargo").fill("La vigencia de poder está vencida.");
      await c.ventana().getByRole("button", { name: /^Observar/ }).click();
      await c.dialogo();
    },
  },
  {
    id: "09-aprobar",
    pasos: async (c) => {
      await c.revisar(FIRMADA);
      await c.resaltar(c.documento("Contrato firmado (cliente)"));
      await c.tramo(null, c.documento("Ficha RUC"));
    },
  },
  {
    id: "10-subir-contrato-firmado",
    pasos: async (c) => {
      await c.revisar(POR_FIRMAR);
      const boton = c.ventana().getByRole("button", { name: "Subir contrato firmado por el cliente" });
      await boton.scrollIntoViewIfNeeded();
      await c.resaltar(boton);
      await boton.locator('xpath=ancestor::div[contains(@class,"border-primary")][1]').screenshot({ path: c.ruta() });
    },
  },
  {
    id: "11-quien-firmo",
    pasos: async (c) => {
      await c.revisar(POR_FIRMAR);
      await c.ventana().getByRole("button", { name: "Subir contrato firmado por el cliente" }).click();
      await c.page.getByLabel("Firmado por el cliente").click();
      await c.page.getByLabel("Firmado por Gerencia").click();
      await c.dialogo();
    },
  },
  {
    id: "12-area-legal",
    vista: { width: 1440, height: 1480 },
    pasos: async (c) => {
      await c.revisar(EN_SGC);
      await c.ventana().getByRole("button", { name: "Siguiente" }).click();
      const titulo = c.ventana().getByText("Revision Legal (SGC)");
      await titulo.waitFor();
      await c.page.mouse.move(2, 2);
      await c.page.waitForTimeout(800);
      const cierre = c.ventana().getByRole("button", { name: "Cerrar con contrato firmado" });
      await c.resaltar(cierre);
      await titulo.locator("xpath=..").screenshot({ path: c.ruta() });
    },
  },
  {
    id: "13-cerrar-expediente",
    pasos: async (c) => {
      await c.revisar(EN_SGC);
      await c.ventana().getByRole("button", { name: "Siguiente" }).click();
      await c.ventana().getByRole("button", { name: "Cerrar con contrato firmado" }).click();
      await c.dialogo();
    },
  },
  {
    id: "14-editar-cuotas",
    pasos: async (c) => {
      await c.fila(FIRMADA).getByRole("button", { name: "Editar cuotas" }).click();
      await c.dialogo();
    },
  },
  {
    id: "15-historial",
    pasos: async (c) => {
      await c.fila(EN_SGC).getByRole("button", { name: "Ver detalle" }).click();
      await c.ventana().getByRole("tab", { name: /Historial/ }).click();
      const ultimo = c.ventana().getByText("Portal de Stands").last();
      await ultimo.waitFor();
      await c.tramo(null, ultimo);
    },
  },
  {
    id: "16-adjuntar-documentos",
    ruta: `/dashboard/solicitudes?demo=${VISTA_ADICIONALES}`,
    listo: (c) => c.fila(CON_ADICIONALES).waitFor({ timeout: 45000 }),
    vista: { width: 1440, height: 1480 },
    pasos: async (c) => {
      await c.revisar(CON_ADICIONALES);
      const boton = c.ventana().getByRole("button", { name: "Adjuntar más documentos" });
      await c.resaltar(boton);
      await c.tramo(c.documento("Carta de autorización"), boton);
    },
  },
];

await capturar({
  rol: "asociado",
  salida: "docs/08-manual/img-asociado",
  ruta: "/dashboard/solicitudes",
  listo: (c) => c.fila(NUEVA).waitFor({ timeout: 45000 }),
  capturas: CAPTURAS,
  datos: {
    "solicitudes/listar": (route) => {
      const adicionales = route.request().frame().url().includes(`demo=${VISTA_ADICIONALES}`);
      const filas = adicionales ? [CON_ADICIONALES] : filtrarSolicitudes(FILAS, route.request().url());
      return { data: filas, total: filas.length, page: 1, perPage: 10, totalPages: 1 };
    },
    "solicitudes/detalle": (route) => porId(idDe(route)),
    "solicitudes/dd-estado": (route) => porId(idDe(route)).ddEstado,
    "solicitudes/historial": () => HISTORIAL,
    "solicitudes/paises": () => [{ pais: "PE", solicitudes: FILAS.length }],
    "solicitudes/editar-cuotas": (route) => EDICION(idDe(route)),
    "sgc/detalle": () => EXPEDIENTE,
  },
});
