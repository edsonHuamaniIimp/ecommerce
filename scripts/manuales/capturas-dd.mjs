/**
 * Capturas del manual interno de Debida Diligencia (docs/08-manual/img-dd). Ver scripts/manuales/captura.mjs.
 * Uso: node scripts/manuales/capturas-dd.mjs [id-de-captura ...]
 */
import { capturar, idDe } from "./captura.mjs";
import * as D from "./demo-dd.mjs";

const RUTA = "/dashboard/debida-diligencia";
const espera = (texto) => async (c) => { await c.page.getByText(texto).first().waitFor({ timeout: 30000 }); await c.page.waitForTimeout(900); };
const MATRIZ = { ruta: `${RUTA}/matriz`, listo: espera(D.EN_REVISION.razonSocial) };
const VINCULO = (v, texto) => ({ ruta: `${RUTA}/matriz/${v}`, listo: espera(texto) });

const filaEmpresa = (c, e) => c.fila({ empresa: e.razonSocial });
const abrirExpediente = async (c, e) => { await filaEmpresa(c, e).getByRole("button", { name: /Revisar/ }).first().click(); await c.page.waitForTimeout(1500); };

const CAPTURAS = [
  { id: "01-matriz-bandeja", ...MATRIZ, vista: { width: 1440, height: 1050 }, pasos: async (c) => { await filaEmpresa(c, D.EN_REVISION).locator("button").first().click(); await c.page.waitForTimeout(900); await c.pantalla(); } },
  { id: "02-revisar-expediente", ...MATRIZ, vista: { width: 1280, height: 1100 }, pasos: async (c) => { await abrirExpediente(c, D.RECIBIDA); await c.dialogo(); } },
  { id: "03-vinculo-revision", ...VINCULO(`${D.EN_REVISION.id}-empresa`, D.EN_REVISION.codigo), vista: { width: 1440, height: 1300 }, pasos: (c) => c.contenido() },
  { id: "04-vinculo-editar", ...VINCULO(`${D.EN_REVISION.id}-empresa`, D.EN_REVISION.codigo), vista: { width: 1440, height: 1300 }, pasos: async (c) => { await c.boton("Editar").click(); await c.page.waitForTimeout(1200); await c.contenido(); } },
  { id: "05-reputacional", ruta: `${RUTA}/reputacion`, listo: espera(D.EN_REVISION.razonSocial), pasos: async (c) => { await c.page.getByText(D.EN_REVISION.razonSocial).first().click(); await c.page.waitForTimeout(700); await c.page.getByText("LUIS DEMO PAZ").first().click().catch(() => {}); await c.page.waitForTimeout(900); await c.contenido(); } },
  { id: "06-legal", ruta: `${RUTA}/legal`, listo: espera(D.EN_LEGAL.razonSocial), pasos: (c) => c.contenido() },
  { id: "07-legal-dictamen", ruta: `${RUTA}/legal`, vista: { width: 1280, height: 1050 }, listo: espera(D.EN_LEGAL.razonSocial), pasos: async (c) => { await c.boton("Revisar y dictaminar").click(); await c.page.waitForTimeout(1500); await c.dialogo(); } },
  { id: "08-conclusion-final", ...MATRIZ, vista: { width: 1280, height: 1100 }, pasos: async (c) => { await abrirExpediente(c, D.LISTA); await c.ventana().getByText("APTO", { exact: true }).last().click(); await c.dialogo(); } },
  { id: "12-enviar-comunicaciones", ...MATRIZ, vista: { width: 1440, height: 1050 }, pasos: async (c) => { await filaEmpresa(c, D.EN_REVISION).locator("button").first().click(); await c.page.waitForTimeout(700); for (const nombre of ["ANA DEMO ROJAS", "LUIS DEMO PAZ"]) await c.page.locator("tr", { hasText: nombre }).getByRole("checkbox").first().click(); await c.page.waitForTimeout(900); await c.contenido(); } },
  { id: "13-informe", ruta: `${RUTA}/informes/${D.APTA.id}`, vista: { width: 1440, height: 1300 }, listo: espera(D.APTA.razonSocial), pasos: async (c) => { await c.page.waitForTimeout(1500); await c.contenido(); } },
  { id: "09-informes", ruta: `${RUTA}/informes`, listo: espera(D.APTA.razonSocial), pasos: (c) => c.contenido() },
  { id: "10-centro-documental", ruta: `${RUTA}/repositorio`, listo: espera(D.APTA.razonSocial), pasos: (c) => c.contenido() },
  { id: "11-administracion", ruta: `${RUTA}/configuracion`, vista: { width: 1440, height: 1200 }, listo: espera(/Reglas y plazos/), pasos: (c) => c.contenido() },
];

await capturar({
  rol: "admin",
  salida: "docs/08-manual/img-dd",
  capturas: CAPTURAS,
  datos: {
    "debida-diligencia/matriz-evaluacion": (route) => D.listarMatriz(route.request().url()),
    "debida-diligencia/matriz-evaluacion/resumen": () => D.RESUMEN,
    "debida-diligencia/matriz-evaluacion/detalle": (route) => D.detalleVinculo(idDe(route)),
    "debida-diligencia/matriz-evaluacion/abrir": (route) => ({ id: `${new URL(route.request().url()).searchParams.get("expedienteId")}-empresa` }),
    "debida-diligencia/detalle": (route) => D.detalleExpediente(D.expediente(idDe(route))),
    "debida-diligencia/historial": () => ({ items: [] }),
    "debida-diligencia/legal/bandeja": () => D.bandeja([D.EN_LEGAL]),
    "debida-diligencia/bandeja": () => D.bandeja(D.CASOS),
    "debida-diligencia/reputacion/listar": () => D.REPUTACION(),
    "debida-diligencia/configuracion": () => D.CONFIGURACION,
    "debida-diligencia/configuracion/auditoria": () => ({ data: [], total: 0, page: 1, perPage: 10, totalPages: 1 }),
  },
});
