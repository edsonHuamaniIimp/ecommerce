/**
 * Capturas del manual de Pabellones internacionales y auspicios (docs/08-manual/img-pi-auspicios).
 * Uso: node scripts/manuales/capturas-pi-auspicios.mjs [id-de-captura ...]
 */
import { capturar, idDe } from "./captura.mjs";
import { ANEXOS, CONTRATO_ADMIN, CONTRATO_FIRMADO, filtrarSolicitudes, solicitud } from "./demo-solicitudes.mjs";

/* Datos ficticios */
const EMPRESA = {
  id: "empresa-pi-demo", ruc: "DE999000111", tipoDocumento: "0", pais: "DE", paisOrigen: "manual", sieCode: "900001", razonSocial: "PABELLÓN PAÍS DEMO GMBH", logoUrl: null, nombreComercial: null,
  direccionFiscal: "Musterstrasse 1, Berlin", inicioOperaciones: null, telefono: "999888777", emailContacto: "contacto@pabellondemo.de", emailFacturacion: "pagos@pabellondemo.de",
  representanteLegalNombre: "Ana Demo Rojas", representanteLegalTipoDocumento: "PASAPORTE", representanteLegalDni: "X0000000", representanteCorreo: "contacto@pabellondemo.de", representanteCelular: "999888777", representanteDireccion: null,
  nombreFriso: null, actividadEconomica: null, estadoContribuyente: null, facturarANombre: null, responsableExteminNombre: null, responsableExteminTelefono: null, responsableExteminTipoDocumento: "DNI", responsableExteminDni: null, responsableExteminEmail: null,
  responsablePagosNombre: null, responsablePagosTelefono: null, responsablePagosTipoDocumento: "DNI", responsablePagosDni: null, responsablePagosEmail: null, partidaElectronica: null, representanteSieCode: null, representanteUserId: null,
  representantesAdicionales: [], configCuotas: null, tipoComprobante: "boleta", sitioWeb: null, estado: "activo", cuentaCreada: false, cuentaEmail: null, notificationEmail: null, flgActivo: true, createdAt: "2026-11-02T15:00:00.000Z", updatedAt: "2026-11-02T15:00:00.000Z",
};
const EMPRESA_AUSPICIO = { ...EMPRESA, id: "empresa-aus-demo", ruc: "20999999991", tipoDocumento: "6", pais: "PE", razonSocial: "BANCO DEMO S.A.", direccionFiscal: "Av. Ejemplo 123, San Isidro, Lima", tipoComprobante: "factura", representanteLegalTipoDocumento: "DNI", representanteLegalDni: "00000000", representanteCorreo: "contacto@bancodemo.pe" };
const EMPRESAS = [EMPRESA, EMPRESA_AUSPICIO];
const AUSPICIOS = ["Auspicio Diamante", "Auspicio Oro", "Coffee break", "Cena de clausura", "Bolsos del evento", "Señalética"].map((nombre, i) => ({ codigo: 900 + i, nombre: `${nombre} (demo)`, tipo: i < 2 ? "Categoría" : "Actividad", moneda: "US$" }));

const PI = { tipo: "reserva_empresa", sgcEnabled: true, contratoHabilitado: true, email: "contacto@pabellondemo.de", pais: "DE", tieneFacturacion: true, facturacionId: "fact-demo", estadoPago: "pendiente_pago" };
const PI_POR_FIRMAR = solicitud("b1000001", { ...PI, empresa: "PABELLÓN PAÍS DEMO GMBH", stand: "P-01", standCodes: ["P-01", "P-02", "P-03"], docs: [CONTRATO_ADMIN] });
const PI_FIRMADA = solicitud("b1000002", { ...PI, pais: "SE", empresa: "PABELLÓN NÓRDICO DEMO AB", stand: "P-10", standCodes: ["P-10", "P-11"], docs: [...ANEXOS, CONTRATO_ADMIN, CONTRATO_FIRMADO] });
const PI_APROBADA = solicitud("b1000003", { ...PI, pais: "AU", empresa: "PABELLÓN AUSTRAL DEMO PTY", stand: "P-20", asociado: "aprobado", estadoSolicitud: "pendiente_pago", sgcEstadoEnvio: "creado", sgcLifecycleStatus: "active", sgcStage: "validity", docs: [CONTRATO_ADMIN, CONTRATO_FIRMADO] });
const FILAS_PI = [PI_POR_FIRMAR, PI_FIRMADA, PI_APROBADA];
const AUS = { ...PI, tipo: "reserva_empresa_auspicio", pais: "PE", email: "contacto@bancodemo.pe" };
const AUS_NUEVA = solicitud("c1000001", { ...AUS, empresa: "BANCO DEMO S.A.", stand: "G-14", docs: [CONTRATO_ADMIN] });
const FILAS_AUS = [AUS_NUEVA];
const FILAS = [...FILAS_PI, ...FILAS_AUS];

const DUENOS = ["PABELLÓN PAÍS DEMO GMBH", "PABELLÓN NÓRDICO DEMO AB", "RESERVADO PARA AUSPICIOS"];
/** Stands reales del plano con ocupantes ficticios: los pre-reservados quedan repartidos entre las empresas demo. */
function standDemo(s, i) {
  const pre = s.estado === "pre_reservado";
  const dueno = DUENOS[Math.floor(i / 6) % DUENOS.length];
  const titulo = dueno === DUENOS[2];
  return {
    ...s, email: null, userId: null, holdId: null, empresaLogo: null, preReservaLogoUrl: null, solicitudCodigos: [], solicitudEtapas: [], empresa: pre ? dueno : s.empresa ? "OTRA EMPRESA DEMO S.A." : null,
    preReservaRazonSocial: pre && !titulo ? dueno : null, preReservaTitulo: pre && titulo ? dueno : null, preReservaRuc: null, preReservaSie: null, preReservaNota: pre ? "Acuerdo comercial" : null, preReservaPor: pre ? "admin@iimp.org.pe" : null,
  };
}

const RESERVAR = { ruta: "/dashboard/reservar-empresa", vista: { width: 1440, height: 900 }, listo: async (c) => { await c.page.getByText("Stands del evento").waitFor({ timeout: 20000 }); await c.page.locator("tbody tr").nth(3).waitFor({ timeout: 20000 }); await c.page.waitForTimeout(900); } };
const elegirStands = async (c) => { for (const i of [0, 1, 2]) await c.page.locator("tbody tr").nth(i).getByRole("checkbox").click(); };
const elegirEmpresa = async (c, zona, nombre) => {
  await zona.getByPlaceholder(/Raz[oó]n social o RUC/i).fill(nombre);
  await zona.getByRole("button", { name: "Buscar" }).first().click();
  await zona.getByRole("button", { name: "Seleccionar" }).first().click();
  await c.page.waitForTimeout(500);
};
const abrirReserva = async (c) => {
  await elegirStands(c);
  await c.page.getByRole("button", { name: /3 stand\(s\)/ }).click();
  await c.boton("Continuar con la reserva").click();
  await c.ventana().getByText("Reserva administrativa").waitFor();
  await elegirEmpresa(c, c.ventana(), EMPRESA.razonSocial);
  await c.ventana().locator("#reserva-moneda").click();
  await c.page.getByRole("option", { name: "Dólares (USD)" }).click();
};
const avanzar = async (c, n) => { for (let i = 0; i < n; i += 1) { await c.page.getByRole("button", { name: "Siguiente" }).last().click(); await c.page.waitForTimeout(500); } };
const AUSPICIO = { ruta: "/dashboard/solicitud-auspicios", vista: { width: 1440, height: 900 }, listo: (c) => c.page.getByPlaceholder(/Raz[oó]n social o RUC/i).waitFor({ timeout: 20000 }) };
const bandeja = (ruta, fila) => ({ ruta, vista: { width: 1440, height: 860 }, listo: async (c) => { await c.fila(fila).waitFor({ timeout: 20000 }); await c.page.waitForTimeout(700); } });

const CAPTURAS = [
  { id: "01-pre-reservas", ruta: "/dashboard/pre-reservas", vista: { width: 1440, height: 760 }, listo: async (c) => { await c.page.locator("tbody tr").nth(3).waitFor({ timeout: 20000 }); await c.page.waitForTimeout(900); }, pasos: (c) => c.pantalla() },
  { id: "02-elegir-stands", ...RESERVAR, pasos: async (c) => { await elegirStands(c); await c.page.getByRole("button", { name: /3 stand\(s\)/ }).click(); await c.page.waitForTimeout(400); await c.resaltar(c.boton("Continuar con la reserva")); await c.pantalla(); } },
  { id: "03-configuracion", ...RESERVAR, pasos: async (c) => { await abrirReserva(c); await c.dialogo(); } },
  { id: "04-descuento", ...RESERVAR, pasos: async (c) => { await abrirReserva(c); await avanzar(c, 1); await c.ventana().locator("#reserva-aplicar-descuento").click(); await c.page.waitForTimeout(500); await c.dialogo(); } },
  { id: "05-cuotas", ...RESERVAR, pasos: async (c) => { await abrirReserva(c); await avanzar(c, 2); await c.dialogo(); } },
  { id: "06-bandeja-pi", ...bandeja("/dashboard/solicitudes-pi", PI_POR_FIRMAR), pasos: (c) => c.pantalla() },
  { id: "07-subir-contrato", ...bandeja("/dashboard/solicitudes-pi", PI_POR_FIRMAR), pasos: async (c) => { await c.revisar(PI_POR_FIRMAR); await c.resaltar(c.ventana().getByRole("button", { name: "Subir contrato firmado por el cliente" })); await c.dialogo(); } },
  { id: "08-quien-firmo", ...bandeja("/dashboard/solicitudes-pi", PI_POR_FIRMAR), pasos: async (c) => { await c.revisar(PI_POR_FIRMAR); await c.ventana().getByRole("button", { name: "Subir contrato firmado por el cliente" }).click(); await c.page.getByLabel("Firmado por el cliente").click(); await c.page.getByLabel("Firmado por Gerencia").click(); await c.dialogo(); } },
  { id: "09-auspicio-empresa", ...AUSPICIO, pasos: async (c) => { await elegirEmpresa(c, c.page, EMPRESA_AUSPICIO.razonSocial); await c.contenido(600); } },
  { id: "10-auspicio-importe", ...AUSPICIO, pasos: async (c) => { await elegirEmpresa(c, c.page, EMPRESA_AUSPICIO.razonSocial); await avanzar(c, 2); await c.page.getByText("Auspicio Oro").click(); await c.page.locator("#importe-901").fill("8000"); await c.page.waitForTimeout(400); await c.contenido(680); } },
  { id: "11-auspicio-condiciones", ...AUSPICIO, pasos: async (c) => { await elegirEmpresa(c, c.page, EMPRESA_AUSPICIO.razonSocial); await avanzar(c, 2); await c.page.getByText("Auspicio Oro").click(); await c.page.locator("#importe-901").fill("8000"); await avanzar(c, 1); await c.contenido(620); } },
  { id: "12-bandeja-auspicios", ...bandeja("/dashboard/solicitudes-auspicios", AUS_NUEVA), pasos: (c) => c.contenido(520) },
  { id: "13-empresas-contrato", ...bandeja("/dashboard/solicitudes-pi", PI_POR_FIRMAR), vista: { width: 1440, height: 760 }, pasos: async (c) => { await c.fila(PI_POR_FIRMAR).getByRole("button", { name: "Ver detalle" }).click(); await c.ventana().getByRole("tab", { name: /Contrato/ }).click(); await c.ventana().getByText("Empresas distintas").waitFor(); await c.dialogo(); } },
];

/** Una empresa firma el contrato y otra recibe la factura. */
const EMPRESAS_CONTRATO = {
  solicitudId: PI_POR_FIRMAR.id, mismaEmpresa: false, tipoComprobante: "factura", contratoFirmado: false, registradaEnSie: false, motivoNoModificar: null,
  contrato: { id: EMPRESA.id, razonSocial: EMPRESA.razonSocial, documento: EMPRESA.ruc, tipoDocumento: "0", pais: "DE", direccion: EMPRESA.direccionFiscal, telefono: EMPRESA.telefono, correo: EMPRESA.emailContacto, representante: EMPRESA.representanteLegalNombre, representanteDocumento: EMPRESA.representanteLegalDni, responsablePagos: null, faltantes: [], motivoNoCambiar: null },
  facturacion: { id: "empresa-pago-demo", razonSocial: "SERVICIOS DE PAGO DEMO S.A.C.", documento: "20999999991", tipoDocumento: "6", pais: "PE", direccion: "Av. Ejemplo 123, San Isidro, Lima", telefono: "999777666", correo: "facturas@pagosdemo.pe", representante: "Luis Demo Paz", representanteDocumento: "00000000", responsablePagos: "Rosa Demo Paz", faltantes: [], motivoNoCambiar: null },
};

const pagina = (data) => ({ data, total: data.length, page: 1, perPage: 10, totalPages: 1 });

await capturar({
  rol: "admin",
  salida: "docs/08-manual/img-pi-auspicios",
  capturas: CAPTURAS,
  datos: {
    "auth/session": async (route) => ({ __crudo: { ...(await (await route.fetch()).json()), email: "admin@iimp.org.pe" } }),
    "gess/listar": async (route) => {
      const json = await (await route.fetch()).json();
      if (Array.isArray(json.data)) return { __crudo: { ...json, data: json.data.map(standDemo) } };
      return { __crudo: { ...json, data: { ...json.data, data: json.data.data.map(standDemo) } } };
    },
    "empresas/listar": (route) => pagina(EMPRESAS.filter((e) => e.razonSocial.includes(new URL(route.request().url()).searchParams.get("search") ?? ""))),
    "empresas/detalle": (route) => EMPRESAS.find((e) => e.id === idDe(route)) ?? EMPRESA,
    "solicitudes/listar": (route) => { const url = route.request().url(); return pagina(filtrarSolicitudes(url.includes("auspicio") ? FILAS_AUS : FILAS_PI, url)); },
    "solicitudes/detalle": (route) => FILAS.find((f) => f.id === idDe(route)) ?? PI_POR_FIRMAR,
    "solicitudes/dd-estado": () => null,
    "solicitudes/empresas-contrato": () => EMPRESAS_CONTRATO,
    "solicitudes/historial": () => [],
    "solicitudes/paises": () => [{ pais: "DE", solicitudes: 1 }],
    "solicitudes/sgc-vinculo": () => null,
    "sgc/detalle": () => null,
  },
  antes: (context) => context.route("**/api/auspicios/listar", (route) => route.fulfill({ status: 200, json: { success: true, data: { auspicios: AUSPICIOS } } })),
});
