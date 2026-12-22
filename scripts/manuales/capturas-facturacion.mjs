/**
 * Capturas del manual de Facturacion (docs/08-manual/img-facturacion). Ver scripts/manuales/captura.mjs.
 * Uso: node scripts/manuales/capturas-facturacion.mjs [id-de-captura ...]
 */
import { capturar, idDe } from "./captura.mjs";
import * as F from "./demo-facturacion.mjs";

const TODAS = [...F.REGULARES, ...F.INTERNACIONALES, ...F.AUSPICIOS];
const POR_VISTA = { regular: F.REGULARES, pabellones_internacionales: F.INTERNACIONALES, auspicios: F.AUSPICIOS };
const persona = { nombre: "Ana Demo Rojas", tipoDocumento: "DNI", documento: "00000000", telefono: "999888777", email: "pagos@empresademo.pe" };

const EXPEDIENTE = (r) => ({
  solicitudId: r.solicitudId, empresaNombre: r.empresaFacturacion, email: r.correoSolicitante, estadoSolicitud: "pendiente_pago", contrato: r.iimpContrato,
  cuentaCorriente: r.iimpCuentaCorriente, reservaAt: "2026-12-10T15:00:00.000Z", planCuotas: null, requisitos: r.requisitos, moneda: r.moneda, auspicios: [], contratoFirmadoSgc: null,
  facturacion: { tipoComprobante: "factura", tipoDocumento: "RUC", numeroDocumento: r.rucFacturacion, razonSocial: r.empresaFacturacion, direccion: "Av. Ejemplo 123, San Isidro, Lima", telefono: "999888777", contacto: "Ana Demo Rojas", email: "facturacion@empresademo.pe" },
  empresa: {
    ruc: r.rucFacturacion, tipoDocumento: "RUC", pais: "PE", razonSocial: r.empresaFacturacion, nombreComercial: null, nombreFriso: null, direccionFiscal: "Av. Ejemplo 123, San Isidro, Lima", inicioOperaciones: null,
    telefono: "999888777", emailContacto: r.correoSolicitante, emailFacturacion: "facturacion@empresademo.pe", sitioWeb: null, partidaElectronica: null, actividadEconomica: null, estadoContribuyente: "ACTIVO", facturarANombre: null, tipoComprobante: "factura",
    representanteLegal: { nombre: "Ana Demo Rojas", tipoDocumento: "DNI", documento: "00000000", correo: r.correoSolicitante, celular: "999888777", direccion: null },
    responsables: { extemin: persona, pagos: persona },
  },
  documentos: [{ id: "d1", categoria: "anexo", requisito: "ficha-ruc", nombre: "ficha-ruc.pdf", url: "/demo/ficha.pdf", estado: "activo", createdAt: r.createdAt }],
  cuotas: r.cuotas.map((c) => ({
    id: c.id, numero: c.numero, estado: c.estado, monto: c.monto, fechaVencimiento: c.fechaVencimiento, voucher: null, comprobanteFiscal: c.comprobanteFiscal, documentoSie: c.documentoSie, documentoSieAnulado: false,
    documentoSieFechaEmision: c.documentoSieFechaEmision, iimpDocumento: null, divisiones: [],
    archivos: c.numero === 1 && r.requisitos ? [{ item: 1, tipo: "OC", cuota: 1, link: "/demo/oc.pdf", nombre: "orden-de-compra.pdf", fecha: "2026-12-10T15:00:00.000Z" }] : [],
  })),
});
const EDICION = (r) => ({
  facturacionId: r.id, solicitudId: r.solicitudId, moneda: r.moneda, total: r.montoTotal, versionVigente: 1, editable: true, motivoNoEditable: null, porcentajeEntero: true, versiones: [],
  cuotas: r.cuotas.map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: c.fechaVencimiento.slice(0, 10), estado: c.estado, bloqueo: null })),
});
const candidato = (r, faltantes) => ({ facturacionId: r.id, solicitudId: r.solicitudId, tipoSolicitud: r.tipoSolicitud, empresa: r.empresaFacturacion, email: r.correoSolicitante, standCode: r.standCode, moneda: r.moneda, cuotasPendientes: r.cuotas.length, montoPendiente: r.montoTotal, faltantes });
const fallo = (r, tipo, estado, mensaje, httpStatus) => ({
  cuotaId: `${r.id}-c1`, solicitudId: r.solicitudId, cuotaNumero: 1, empresa: r.empresaFacturacion, documento: r.rucFacturacion, stands: r.standCode, moneda: r.moneda, operacion: "solicitar_factura",
  primerFallo: "2026-12-18T15:00:00.000Z", ultimoFallo: "2026-12-18T16:10:00.000Z", intentos: 2, origen: "staff", actor: "facturacion@iimp.org.pe", tipo, httpStatus, mensaje, identificadorSie: null, estado,
});
const FALLOS = [
  fallo(F.SIN_SOLICITUD, "sin_conexion", "pendiente", "No se pudo conectar con el SIE.", null),
  fallo(F.ENVIADA, "sin_tipo_cambio", "resuelto", "No hay tipo de cambio registrado para la fecha.", 500),
];
const m = (o) => ({ moneda: "USD", ...o });
const ESTADISTICAS = {
  vista: "regular", generadoEn: "2026-12-22T15:00:00.000Z",
  solicitudes: { total: 48, sinSolicitud: 20, conSolicitudSinFactura: 13, conFactura: 14, anuladas: 1 },
  montos: [m({ solicitudes: 48, contratado: 421400, facturado: 118500, porFacturar: 302900, cobrado: 74600, pendienteCobro: 43900 })],
  calendario: [m({ mes: "2026-12", facturado: 74600, porFacturar: 0 }), m({ mes: "2027-01", facturado: 43900, porFacturar: 96200 }), m({ mes: "2027-03", facturado: 0, porFacturar: 61500 }), m({ mes: "2027-06", facturado: 0, porFacturar: 145200 })],
  vencidasSinFactura: [], topEmpresas: F.REGULARES.map((r, i) => ({ empresa: r.empresaFacturacion, moneda: "USD", monto: 52000 - i * 6500, solicitudes: 3 - Math.floor(i / 2) })),
  solicitudesPorSemana: [{ semana: "2026-11-30", solicitudes: 9 }, { semana: "2026-12-07", solicitudes: 16 }, { semana: "2026-12-14", solicitudes: 23 }], tiposPago: [{ tipo: "manual", solicitudes: 48 }],
  avancePorPlan: [m({ cuotasPlan: 1, solicitudes: 18, contratado: 158000, pagado: 41000, facturadoSinPagar: 21000, porFacturar: 96000 }), m({ cuotasPlan: 2, solicitudes: 30, contratado: 263400, pagado: 33600, facturadoSinPagar: 22900, porFacturar: 206900 })],
  avancePorNumeroCuota: [m({ numero: 1, cuotas: 48, pagadas: 9, facturadasSinPagar: 5, monto: 289700, montoPagado: 74600 }), m({ numero: 2, cuotas: 30, pagadas: 0, facturadasSinPagar: 0, monto: 131700, montoPagado: 0 })],
  proximasVencer: { tramos: [m({ tramo: "0-7", cuotas: 0, monto: 0 }), m({ tramo: "8-15", cuotas: 0, monto: 0 }), m({ tramo: "16-30", cuotas: 12, monto: 58200 })], detalle: [] },
};
const DIVISION = { cuotaMonto: 23600, solicitada: [], copiaPorDefecto: [], sugerida: [{ concepto: "exhibicion", monto: 14160, porcentaje: 60 }, { concepto: "auspicio", monto: 9440, porcentaje: 40 }] };

const vista = (ruta, filaVisible, alto = 900) => ({ ruta, vista: { width: 1440, height: alto }, listo: async (c) => { await c.fila({ empresa: filaVisible.empresaFacturacion }).waitFor({ timeout: 30000 }); await c.page.waitForTimeout(800); } });
const REGULAR = vista("/dashboard/facturacion", F.SIN_SOLICITUD);
const PI = vista("/dashboard/facturacion-pi", F.PI_NUEVA);
const AUS = vista("/dashboard/facturacion-auspicios", F.AUS_NUEVA);
const de = (r) => ({ empresa: r.empresaFacturacion });
const enFila = (c, r, titulo) => c.fila(de(r)).locator(`button[title="${titulo}"], button:has-text("${titulo}")`).first();

const CAPTURAS = [
  { id: "01-bandeja", ...REGULAR, pasos: (c) => c.pantalla() },
  { id: "02-filtros", ...REGULAR, pasos: async (c) => { await c.resaltar(c.page.getByPlaceholder(/Buscar stand/)); await c.contenido(620); } },
  { id: "03-botones-fila", ...REGULAR, pasos: async (c) => { const f = c.fila(de(F.SIN_SOLICITUD)); await f.scrollIntoViewIfNeeded(); await f.screenshot({ path: c.ruta() }); } },
  { id: "04-solicitar-factura", ...REGULAR, vista: { width: 1280, height: 1250 }, pasos: async (c) => { await enFila(c, F.SIN_SOLICITUD, "Solicitar factura").click(); await c.dialogo(); } },
  { id: "05-ver-detalle", ...REGULAR, vista: { width: 1280, height: 1100 }, pasos: async (c) => { await enFila(c, F.EMITIDA, "Ver detalle").click(); await c.dialogo(); } },
  { id: "06-editar-cuotas", ...REGULAR, vista: { width: 1280, height: 900 }, pasos: async (c) => { await enFila(c, F.SIN_SOLICITUD, "Editar cuotas").click(); await c.ventana().getByText(/adenda/i).first().waitFor(); await c.dialogo(); } },
  { id: "07-notificar", ...REGULAR, vista: { width: 1280, height: 950 }, pasos: async (c) => { await c.boton("Notificar").click(); await c.ventana().getByText("MINERA ANDINA").first().waitFor(); await c.dialogo(); } },
  { id: "08-errores-sie", ...REGULAR, pasos: async (c) => { await c.boton("Errores SIE").click(); await c.page.getByText("Cuotas con fallos").first().waitFor(); await c.page.waitForTimeout(900); await c.contenido(); } },
  { id: "09-estadisticas", ...REGULAR, vista: { width: 1440, height: 1000 }, pasos: async (c) => { await c.boton("Estadísticas").click(); await c.page.getByText("Contratado").first().waitFor(); await c.page.waitForTimeout(1800); await c.contenido(); } },
  { id: "10-facturacion-pi", ...PI, vista: { width: 1440, height: 760 }, pasos: (c) => c.contenido() },
  { id: "11-programar", ...PI, vista: { width: 1280, height: 1300 }, pasos: async (c) => { await enFila(c, F.PI_NUEVA, "Solicitar factura").click(); await c.page.waitForTimeout(600); await c.resaltar(c.ventana().getByText(/Configurar fecha/).first()); await c.dialogo(); } },
  { id: "12-facturacion-auspicios", ...AUS, vista: { width: 1440, height: 700 }, pasos: (c) => c.contenido() },
  { id: "13-factura-auspicio", ...AUS, vista: { width: 1280, height: 1300 }, pasos: async (c) => { await enFila(c, F.AUS_NUEVA, "Solicitar factura").click(); await c.page.waitForTimeout(1200); await c.dialogo(); } },
];

await capturar({
  rol: "admin",
  salida: "docs/08-manual/img-facturacion",
  capturas: CAPTURAS,
  datos: {
    /* Vista de una persona de Facturacion: su menu y sus permisos. */
    "auth/session": async (route) => ({ __crudo: { ...(await (await route.fetch()).json()), email: "facturacion@iimp.org.pe", roles: ["contabilidad"], permissions: ["dashboard:view", "eventos:datos", "facturacion:view", "facturacion:solicitar"] } }),
    "facturacion/listar": (route) => F.listar(POR_VISTA[new URL(route.request().url()).searchParams.get("vista")] ?? F.REGULARES, route.request().url()),
    "facturacion/detalle": (route) => TODAS.find((r) => r.id === idDe(route)),
    "facturacion/expediente": (route) => EXPEDIENTE(TODAS.find((r) => r.solicitudId === idDe(route)) ?? F.EMITIDA),
    "facturacion/editar-cuotas": (route) => EDICION(TODAS.find((r) => r.id === new URL(route.request().url()).searchParams.get("facturacionId")) ?? F.SIN_SOLICITUD),
    "facturacion/recordatorios": () => ({ sinSolicitud: [candidato(F.SIN_SOLICITUD, []), candidato(F.ANTICIPADA, [])], documentosPendientes: [candidato(F.REQUISITOS_PENDIENTES, ["Requisitos sin declarar"])], noVerificados: 0 }),
    "facturacion/errores-sie": () => ({ data: FALLOS, total: 2, resumen: { cuotas: 2, pendientes: 1, resueltos: 1, intentos: 4, porTipo: [{ tipo: "sin_conexion", cuotas: 1 }, { tipo: "sin_tipo_cambio", cuotas: 1 }] }, desde: "2026-11-22", hasta: "2026-12-22" }),
    "facturacion/estadisticas": () => ESTADISTICAS,
    "facturacion/divisiones": () => DIVISION,
  },
});
