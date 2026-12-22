/**
 * Capturas del asistente de reserva y del perfil para el manual del cliente (docs/08-manual/img).
 * Ver scripts/manuales/captura.mjs. Las capturas de "Mis reservas" salen de scripts/capturas-manual-casos.mjs.
 * Uso: node scripts/manuales/capturas-cliente.mjs [id-de-captura ...]
 */
import { capturar, idDe } from "./captura.mjs";
import { ANEXOS, CONTRATO_ADMIN, CONTRATO_FIRMADO, solicitud } from "./demo-solicitudes.mjs";
import * as F from "./demo-facturacion.mjs";

/* Pabellon y stand del plano local con los que se abre el asistente. */
const PLANO_CODIGO = "pab-61835";
const STAND = "BLOQUE-08";
const PERMISOS = ["eventos:datos", "stands:plano", "mis-reservas:view", "write:reservas", "pagos:view", "pagos:manage", "dd:formulario"];
const PERFIL = {
  email: "contacto@empresademo.pe", nombre: "Ana", apellidos: "Demo Rojas", telefono: "999888777", tipoUsuarioId: null,
  idEmpresa: "demo", nombreEmpresa: "EMPRESA DEMO S.A.C.", notificationEmail: null, notificationEmailPending: null,
  emailsNotificacion: [{ email: "contacto@empresademo.pe", label: "Correo de acceso", activo: true }], notificationEmailVerifiedAt: null,
  empresa: {
    ruc: "20999999991", pais: "PE", razonSocial: "EMPRESA DEMO S.A.C.", nombreComercial: "Empresa Demo", direccionFiscal: "Av. Ejemplo 123, San Isidro, Lima",
    telefono: "999888777", emailContacto: "contacto@empresademo.pe", emailFacturacion: "facturacion@empresademo.pe", nombreFriso: null, actividadEconomica: null,
    estadoContribuyente: "ACTIVO", facturarANombre: null, responsableExteminNombre: null, responsableExteminTelefono: null, responsableExteminDni: null,
    responsableExteminEmail: null, responsablePagosNombre: null, responsablePagosTelefono: null, responsablePagosDni: null, responsablePagosEmail: null,
    tipoComprobante: "factura", sitioWeb: null, representanteLegalNombre: "Ana Demo Rojas", representanteLegalDni: "00000000",
    representanteCorreo: "contacto@empresademo.pe", representanteCelular: "999888777", representanteDireccion: "Av. Ejemplo 123, San Isidro, Lima",
    representantePartida: "11000000", representantesAdicionales: [], configCuotas: null,
  },
  representanteIncompleto: false, logoUrl: null, firmaUrl: null, idioma: "es",
};

/** Plano del pabellon con un stand libre ya en "Mi seleccion". */
const PLANO = {
  ruta: `/mapa?codigo=${PLANO_CODIGO}`,
  vista: { width: 1440, height: 1100 },
  listo: async (c) => { await c.boton(/Continuar con la Reserva/i).waitFor({ timeout: 25000 }); await c.page.waitForTimeout(2500); },
};
const abrir = async (c) => {
  await c.boton(/Continuar con la Reserva/i).click();
  await c.ventana().getByText("Persona de contacto").first().waitFor({ timeout: 20000 });
  await c.page.waitForTimeout(1200);
};
const continuar = async (c) => { await c.ventana().getByRole("button", { name: "Continuar" }).click(); await c.page.waitForTimeout(700); };
const adjuntar = async (c) => {
  for (const name of ["ficha-ruc.pdf", "vigencia-de-poder.pdf", "dni-representante.pdf"]) {
    await c.ventana().getByRole("button", { name: "Adjuntar", exact: true }).first().click();
    await c.ventana().getByText(/^Adjuntar: /).waitFor();
    await c.ventana().locator('input[type="file"]').setInputFiles({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 demo") });
    await c.ventana().getByRole("button", { name: /^(Adjuntar|Subir|Confirmar)/ }).last().click();
    await c.page.waitForTimeout(700);
  }
};

/* Reservas del cliente en tres momentos: por firmar, en revision legal y en etapa de pago. */
const RESERVA = { empresa: "EMPRESA DEMO S.A.C.", contratoHabilitado: true };
const POR_FIRMAR = solicitud("d1000001", { ...RESERVA, stand: "A-12", docs: [...ANEXOS, CONTRATO_ADMIN] });
const EN_LEGAL = solicitud("d1000002", { ...RESERVA, stand: "B-07", asociado: "aprobado", estadoSolicitud: "en_proceso", docs: [...ANEXOS, CONTRATO_ADMIN, CONTRATO_FIRMADO], sgcEstadoEnvio: "creado", sgcLifecycleStatus: "legal-review", sgcStage: "internal-review", sgcDocumentosEnviados: true });
const RESERVAS = [POR_FIRMAR, EN_LEGAL];

const ALTA = { width: 1440, height: 1560 };

const CAPTURAS = [
  { id: "02-presala", ruta: "/presala?change=1", vista: { width: 1440, height: 900 }, listo: (c) => c.page.getByText(/versi[oó]n(es)? vigentes?/i).first().waitFor({ timeout: 25000 }), pasos: async (c) => { await c.page.waitForTimeout(2500); await c.pantalla(); } },
  { id: "05-plano-3d-detalle", ...PLANO, vista: { width: 1440, height: 900 }, pasos: async (c) => c.pantalla() },
  { id: "06-wizard-paso1", ...PLANO, vista: ALTA, pasos: async (c) => { await abrir(c); await c.dialogo(); } },
  { id: "07-wizard-paso2", ...PLANO, pasos: async (c) => { await abrir(c); await continuar(c); await c.dialogo(); } },
  { id: "09-wizard-paso3-completo", ...PLANO, pasos: async (c) => { await abrir(c); await continuar(c); await continuar(c); await adjuntar(c); await c.dialogo(); } },
  { id: "10-wizard-paso4", ...PLANO, vista: ALTA, pasos: async (c) => { await abrir(c); await continuar(c); await continuar(c); await adjuntar(c); await continuar(c); await c.dialogo(); } },
  { id: "03-mi-panel", ruta: "/dashboard", vista: { width: 1440, height: 900 }, listo: (c) => c.page.getByText("Tus reservas recientes").first().waitFor({ timeout: 45000 }), pasos: async (c) => { await c.page.waitForTimeout(1500); await c.pantalla(); } },
  { id: "14-perfil", ruta: "/dashboard/perfil", vista: { width: 1280, height: 640 }, listo: (c) => c.page.getByText("Empresa y representante").first().waitFor({ timeout: 45000 }), pasos: async (c) => { await c.page.getByRole("tab", { name: "Logo y firma" }).click(); await c.page.waitForTimeout(700); await c.pantalla(); } },
];

/* El servidor solo abre estas rutas a clientes y admin: se entra como admin y se simula igual al cliente. */
const CAPTURAS_RESERVAS = [
  { id: "11-mis-reservas", ruta: "/dashboard/mis-solicitudes", vista: { width: 1440, height: 900 }, listo: (c) => c.boton("Firmar contrato").first().waitFor({ timeout: 30000 }), pasos: async (c) => { await c.page.waitForTimeout(900); await c.pantalla(); } },
  { id: "12-detalle-solicitud", ruta: "/dashboard/mis-solicitudes", vista: { width: 1280, height: 900 }, listo: (c) => c.boton("Ver detalle").first().waitFor({ timeout: 30000 }), pasos: async (c) => { await c.boton("Ver detalle").last().click(); await c.dialogo(); } },
  { id: "13-mis-pagos", ruta: "/dashboard/mis-pagos", vista: { width: 1440, height: 760 }, listo: (c) => c.page.getByText("Requisitos").or(c.page.getByText("Solicitar factura aquí")).first().waitFor({ timeout: 25000 }), pasos: async (c) => { await c.page.waitForTimeout(900); await c.pantalla(); } },
];

const COMUN = {
  salida: "docs/08-manual/img",
  datos: {
    "auth/perfil": () => PERFIL,
    "solicitudes/listar": () => ({ data: RESERVAS, total: RESERVAS.length, page: 1, perPage: 10, totalPages: 1 }),
    "solicitudes/detalle": (route) => RESERVAS.find((x) => x.id === idDe(route)) ?? POR_FIRMAR,
    "solicitudes/historial": () => [],
    "pagos/listar": () => { const data = [F.SIN_SOLICITUD, F.EMITIDA].map((x) => ({ ...x, ocultarFechasCuotas: true, empresaFacturacion: PERFIL.nombreEmpresa, correoSolicitante: PERFIL.email })); return { data, total: data.length, page: 1, perPage: 10, totalPages: 1 }; },
    "auth/session": async (route) => ({ __crudo: { ...(await (await route.fetch()).json()), email: PERFIL.email, roles: ["cliente"], permissions: PERMISOS } }),
    /* Stands: sin nombres de empresas reales y con los pre-reservados como libres. */
    "gess/listar": async (route) => {
      const json = await (await route.fetch()).json();
      const demo = (x) => ({ ...x, email: null, holdId: null, empresaLogo: null, empresa: x.empresa ? "OTRA EMPRESA DEMO S.A." : null, estado: x.estado === "pre_reservado" ? "disponible" : x.estado });
      if (Array.isArray(json.data)) return { __crudo: { ...json, data: json.data.map(demo) } };
      return { __crudo: { ...json, data: Array.isArray(json.data?.data) ? { ...json.data, data: json.data.data.map(demo) } : json.data && demo(json.data) } };
    },
  },
  antes: async (context) => {
    /* Escrituras del asistente: se responden aqui, nunca llegan al servidor. */
    await context.route("**/api/reservas/hold", (route) => route.fulfill({ status: 200, json: { success: true, data: { holdId: "demo", expiresAt: new Date(Date.now() + 25 * 60000).toISOString(), reservaEnMinutos: 25 } } }));
    let n = 0;
    await context.route("**/api/upload", (route) => { n += 1; return route.fulfill({ status: 200, json: { success: true, data: { url: `/uploads/demo-${n}.pdf`, filename: `demo-${n}.pdf`, originalName: `demo-${n}.pdf` } } }); });
    await context.addInitScript((stand) => {
      sessionStorage.setItem("iimp-modal-info-visto:2-19", "1");
      if (location.pathname !== "/mapa") return;
      const { bloque, plano } = stand;
      localStorage.setItem("iimp-plano-carrito", JSON.stringify({ version: 0, state: {
        selecciones: { [plano]: [bloque] }, macroCodigo: null, parents: {},
        items: { [bloque]: { bloqueId: bloque, standCode: "08", pabellonCodigo: plano, tipoLabel: null, precio: 7440 } },
      } }));
    }, { bloque: STAND, plano: PLANO_CODIGO });
  },
};

/* Se entra con una cuenta semilla y se simula la sesion de un cliente: no se toca ninguna cuenta. */
await capturar({ ...COMUN, rol: "asociado", capturas: CAPTURAS });
await capturar({ ...COMUN, rol: "admin", capturas: CAPTURAS_RESERVAS });
