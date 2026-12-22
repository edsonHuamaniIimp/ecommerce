/**
 * Capturas del manual del Administrador (docs/08-manual/img-admin). Ver scripts/manuales/captura.mjs.
 * Uso: node scripts/manuales/capturas-admin.mjs [id-de-captura ...]
 */
import { capturar, idDe } from "./captura.mjs";
import * as A from "./demo-admin.mjs";
import { FILAS, FIRMADA, HISTORIAL, filtrarSolicitudes, porId } from "./demo-solicitudes.mjs";

const espera = (texto) => async (c) => { await c.page.getByText(texto).first().waitFor({ timeout: 22000 }); await c.page.waitForTimeout(1000); };
const SIN_EMPRESA = new Set(["empresa", "preReservaRazonSocial", "preReservaTitulo", "preReservaRuc", "preReservaSie", "preReservaNota", "preReservaPor", "preReservaLogoUrl", "email"]);
const esPersona = /EMPRESA DEMO/;

const CAPTURAS = [
  { id: "01-panel", ruta: "/dashboard", listo: espera(/Panel de control/i), pasos: (c) => c.pantalla() },
  { id: "02-usuarios", ruta: "/dashboard/usuarios", listo: espera("facturacion@iimp.org.pe"), pasos: (c) => c.contenido(700) },
  { id: "03-nuevo-usuario", ruta: "/dashboard/usuarios", vista: { width: 1280, height: 900 }, listo: espera("facturacion@iimp.org.pe"), pasos: async (c) => { await c.boton("Nuevo usuario").click(); await c.dialogo(); } },
  { id: "04-solicitudes-cuenta", ruta: "/dashboard/roles", vista: { width: 1440, height: 700 }, listo: espera("Solicitudes de cuenta"), pasos: (c) => c.contenido(355) },
  { id: "05-roles", ruta: "/dashboard/roles", vista: { width: 1440, height: 1500 }, listo: espera("Solicitudes de cuenta"), pasos: async (c) => { await c.page.getByText("Area de Asociados").click(); await c.page.waitForTimeout(700); await c.contenido(); } },
  { id: "06-empresas", ruta: "/dashboard/empresas", listo: espera(esPersona), pasos: (c) => c.contenido() },
  { id: "07-nueva-empresa", ruta: "/dashboard/empresas", vista: { width: 1280, height: 950 }, listo: espera(esPersona), pasos: async (c) => { await c.boton("Nueva empresa").click(); await c.dialogo(); } },
  { id: "08-evento", ruta: "/dashboard/eventos", vista: { width: 1280, height: 1000 }, listo: espera(/PERUMIN/), pasos: async (c) => { await c.page.locator("main").getByText("PERUMIN", { exact: true }).first().click(); await c.page.waitForTimeout(800); await c.page.locator('button[title="Editar metadata"], button[aria-label="Editar metadata"]').first().click(); await c.dialogo(); } },
  { id: "09-vinculacion", ruta: "/dashboard/vinculacion", listo: espera(/Vincular a bloques/), pasos: (c) => c.contenido(430) },
  { id: "10-stands", ruta: "/dashboard/stands", vista: { width: 1440, height: 800 }, listo: espera("Imágenes por tipo"), pasos: async (c) => { await c.page.waitForTimeout(1500); await c.contenido(); } },
  { id: "11-configuracion", ruta: "/dashboard/configuracion", vista: { width: 1440, height: 1600 }, listo: espera("Minutos de bloqueo del stand"), pasos: (c) => c.contenido(1310) },
  { id: "12-reportes", ruta: "/dashboard/solicitudes/reportes", vista: { width: 1440, height: 1000 }, listo: espera("42 empresas"), pasos: async (c) => { await c.page.waitForTimeout(1500); await c.contenido(900); } },
  { id: "13-contrato-titular", ruta: "/dashboard/solicitudes", vista: { width: 1440, height: 760 }, listo: (c) => c.fila(FIRMADA).waitFor({ timeout: 22000 }), pasos: async (c) => { await c.fila(FIRMADA).getByRole("button", { name: "Ver detalle" }).click(); await c.ventana().getByRole("tab", { name: /Contrato/ }).click(); await c.dialogo(); } },
];

await capturar({
  rol: "admin",
  salida: "docs/08-manual/img-admin",
  capturas: CAPTURAS,
  datos: {
    "usuarios/listar": () => A.listarUsuarios(),
    "roles/usuarios": () => ({ data: A.USUARIOS.map((u) => ({ id: u.id, userId: u.userId, email: u.email, roleId: u.rol, roleNombre: u.rol })), total: A.USUARIOS.length, page: 1, perPage: 10, totalPages: 1 }),
    "solicitudes-cuenta/listar": () => A.SOLICITUDES_CUENTA,
    "empresas/listar": () => A.listarEmpresas(),
    "dashboard/estadisticas": () => ({ totalStands: 967, reservados: 212, disponibles: 640, enProceso: 115, montoTotal: 1845200, moneda: "USD" }),
    "configuracion/notificaciones-solicitudes": () => ({ emails: ["asociado@iimp.org.pe", "eventos@iimp.org.pe"] }),
    "reportes/solicitudes-por-pais": () => ({ data: A.PAISES }),
    "reportes/mapa-pabellones": () => ({ pabellones: [], bloques: [] }),
    "solicitudes/listar": (route) => { const filas = filtrarSolicitudes(FILAS, route.request().url()); return { data: filas, total: filas.length, page: 1, perPage: 10, totalPages: 1 }; },
    "solicitudes/detalle": (route) => porId(idDe(route)),
    "solicitudes/dd-estado": (route) => porId(idDe(route)).ddEstado,
    "solicitudes/historial": () => HISTORIAL,
    "solicitudes/paises": () => [{ pais: "PE", solicitudes: FILAS.length }],
    "solicitudes/contrato-titular": (route) => ({ solicitudId: idDe(route), titular: "facturacion", facturacion: { razonSocial: "EMPRESA DEMO S.A.C.", ruc: "20999999991" }, solicitante: { razonSocial: "MINERA ANDINA DEMO S.A.C.", ruc: "20999999992", faltantes: [] }, motivoNoEditable: null, motivoNoSolicitante: null }),
    /* Datos de contacto de ejemplo; el resto de la configuracion es la del portal local. */
    "portal/config": async (route) => { const j = await (await route.fetch()).json(); return { ...j.data, facturacionEmails: ["facturacion@iimp.org.pe"], facturacionTelefonos: ["999888777"], mesaAyudaEmail: "ayuda@iimp.org.pe", contactoEmail: "contacto@iimp.org.pe", holdReservaMinutos: 25, maxStandsReserva: 2, mantenimientoActivo: false, bloqueoReservaActivo: false }; },
    /* Stands sin nombres de empresas reales. */
    "gess/listar": async (route) => {
      const j = await (await route.fetch()).json();
      const lista = Array.isArray(j.data) ? j.data : j.data?.data;
      for (const s of lista ?? []) for (const k of SIN_EMPRESA) if (s[k]) s[k] = k === "email" ? "contacto1@empresademo.pe" : k.endsWith("Url") ? null : "EMPRESA DEMO S.A.C.";
      return { __crudo: j };
    },
  },
});
