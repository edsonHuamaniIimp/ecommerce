/**
 * Capturas de la guia de Debida Diligencia del cliente (docs/08-manual/img, es publica). Ver scripts/manuales/captura.mjs.
 * El servidor solo abre estas rutas a clientes y admin: se entra como admin y se simula al cliente.
 * Uso: node scripts/manuales/capturas-dd-cliente.mjs [id-de-captura ...]
 */
import { capturar } from "./captura.mjs";
import * as D from "./demo-dd.mjs";

const RUTA = "/dashboard/debida-diligencia";
const CLIENTE = "contacto@empresademo.pe";
const PERMISOS = ["eventos:datos", "stands:plano", "mis-reservas:view", "write:reservas", "pagos:view", "pagos:manage", "dd:formulario"];
const conNombre = (e) => { const d = D.detalleExpediente({ ...e, razonSocial: "EMPRESA DEMO S.A.C.", ruc: "20999999991" }); return d; };
const BORRADOR = { ...conNombre(D.RECIBIDA), estado: "borrador", fechaEnvio: null, fechaRevision: null, revisadoPor: null, declaraVerdad: false };
const estado = (expediente, resultado) => ({
  expediente, empresa: expediente.empresa, estadoExterno: { resultado, estadoEvaluacion: resultado === "apto" ? "vigente" : null, vigente: resultado === "apto", aptoParaContratar: resultado === "apto", fechaVencimiento: expediente.fechaVencimiento, origen: "flujo_regular" },
  esOtroEvento: false, requiereDeclaracionVigencia: false, puedeRegularizarDeclaracionVigencia: false, declaracionVigenciaEstado: null, cerradaSinRespuesta: false,
});
const APTA = estado(conNombre(D.APTA), "apto");
const OBSERVADA = estado(conNombre(D.OBSERVADA), "pendiente");
const EN_BORRADOR = estado(BORRADOR, "pendiente");
const IMPORTADA = { ...estado({ ...conNombre(D.APTA), origen: "importado", requiereRevalidacion: true }, "apto"), esOtroEvento: true, requiereDeclaracionVigencia: true, puedeRegularizarDeclaracionVigencia: true };
let actual = APTA;

const inicio = (datos) => ({ ruta: RUTA, vista: { width: 1440, height: 800 }, listo: async (c) => { actual = datos; await c.page.reload(); await c.page.getByText("Estado de la evaluación").first().waitFor({ timeout: 30000 }); await c.page.waitForTimeout(900); } });
const formulario = (alto) => ({ ruta: `${RUTA}/formulario`, vista: { width: 1280, height: alto }, listo: async (c) => { actual = EN_BORRADOR; await c.page.reload(); await c.page.getByText("Fase preliminar").first().waitFor({ timeout: 30000 }); await c.page.waitForTimeout(900); } });
const avanzar = async (c, pasos) => { for (let i = 0; i < pasos; i += 1) { await c.boton("Continuar").click(); await c.page.waitForTimeout(1200); } };

await capturar({
  rol: "admin",
  salida: "docs/08-manual/img",
  /* Guardar borrador se responde en el navegador: nada llega al servidor. */
  antes: (context) => context.route("**/api/debida-diligencia/guardar", (route) => route.fulfill({ status: 200, json: { success: true, data: BORRADOR } })),
  capturas: [
    { id: "dd-06-mi-dd", ...inicio(APTA), pasos: (c) => c.pantalla() },
    { id: "dd-07-formulario", ...formulario(1000), pasos: async (c) => { await c.contenido(); } },
    { id: "dd-08-declaracion", ruta: `${RUTA}/declaracion-vigencia?expedienteId=exp-3`, vista: { width: 1280, height: 640 }, listo: async (c) => { actual = IMPORTADA; await c.page.reload(); await c.page.getByText("Subir declaración de vigencia").first().waitFor({ timeout: 30000 }); await c.page.waitForTimeout(900); }, pasos: (c) => c.contenido() },
    { id: "dd-09-empresa", ...formulario(1300), pasos: async (c) => { await avanzar(c, 1); await c.contenido(); } },
    { id: "dd-10-vinculos", ...formulario(1300), pasos: async (c) => { await avanzar(c, 2); await c.contenido(); } },
    { id: "dd-11-documentos", ...formulario(1500), pasos: async (c) => { await avanzar(c, 3); await c.contenido(); } },
    { id: "dd-12-observada", ...inicio(OBSERVADA), pasos: (c) => c.contenido() },
  ],
  datos: {
    "auth/session": async (route) => ({ __crudo: { ...(await (await route.fetch()).json()), email: CLIENTE, roles: ["cliente"], permissions: PERMISOS } }),
    "debida-diligencia/mi-expediente": () => actual,
    "debida-diligencia/detalle": () => actual.expediente,
    "debida-diligencia/historial": () => ({ items: [] }),
  },
});
