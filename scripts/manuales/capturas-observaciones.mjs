/**
 * Capturas para corregir observaciones. Ver scripts/manuales/captura.mjs.
 * - Cliente: guia /manual/subsanacion (docs/08-manual/img) y manual por caso de la tarjeta (public/manual/casos).
 * - Interno: guia de subsanacion SGC (docs/08-manual/img-subsanacion). Esta carpeta nunca va a public/.
 * Uso: node scripts/manuales/capturas-observaciones.mjs [id-de-captura ...]
 */
import { copyFileSync, existsSync } from "node:fs";
import { capturar } from "./captura.mjs";
import { CONTRATO_ADMIN, CONTRATO_FIRMADO, ANEXOS, EXPEDIENTE, HISTORIAL, doc, solicitud } from "./demo-solicitudes.mjs";
import { contratoDemo, FIRMA_DEMO } from "./demo-contrato.mjs";

const OBSERVADO = "2026-12-18T15:30:00.000Z";
const CORREGIDO = "2026-12-19T14:10:00.000Z";
const RUTA = "/dashboard/mis-solicitudes";
const FIRMA = "/manual-demo/firma.svg";
const PERMISOS = ["eventos:datos", "stands:plano", "mis-reservas:view", "write:reservas", "pagos:view", "pagos:manage", "dd:formulario"];

/* ---------- Observaciones de ejemplo ---------- */
const TITULO_VIGENCIA = "Vigencia de Poder (o equivalente, en caso de empresa extranjera)";
const abierta = { status: "open", requiresDocumentChange: true, createdAt: OBSERVADO };
const OBS_VIGENCIA = { ...abierta, observationId: "obs-vig", documentId: "doc-vig", category: "annex", requisito: "vigencia-poder", title: TITULO_VIGENCIA, message: `Corrige el adjunto «${TITULO_VIGENCIA}» y vuelve a enviarlo.` };
const OBS_CONTRATO = { ...abierta, observationId: "obs-con", documentId: "doc-con", category: "contract", title: "Contrato de separación de stand", message: "Corrige el contrato «Contrato de separación de stand» y vuelve a enviarlo." };
const PIEZAS = [
  { id: "p1", title: "Vigencia de Poder actualizada del apoderado", acceptedDocumentId: null },
  { id: "p2", title: "DNI (en PDF) del apoderado", acceptedDocumentId: null },
  { id: "p3", title: "Ficha RUC actualizada de la empresa", acceptedDocumentId: null },
];
const OBS_GRUPO = { ...abierta, observationId: "obs-grupo", documentId: null, category: "annex", title: "Documentos del apoderado", message: "Falta adjuntar: Documentos del apoderado.", requiresNewDocument: true, expectedDocuments: 3, pieces: PIEZAS };
const OBS_SIN_DETALLE = { ...abierta, observationId: "devolucion-sin-obs-v5", documentId: "doc-con", category: "contract", title: "Contrato de separación de stand", message: "El área legal devolvió el trámite sin marcar documentos: adjunta los documentos que te solicitó el área legal y firma nuevamente el contrato." };
const MOTIVO_VIGENCIA = "La vigencia de poder está vencida. Adjunta una actualizada.";
const MOTIVO_CONTRATO = "Los datos del representante no coinciden con la vigencia de poder.";

const [RUC, VIGENCIA, DNI] = ANEXOS;
const CONTRATO_NUEVO = { ...CONTRATO_ADMIN, id: "contrato-corregido", createdAt: CORREGIDO };
const BASE = [...ANEXOS, CONTRATO_ADMIN, CONTRATO_FIRMADO];
const COMUN = { empresa: "EMPRESA DEMO S.A.C.", stand: "E-90", contratoHabilitado: true, tipoStand: "ESTÁNDAR", medidas: "9MT2" };
const fila = (cambios) => solicitud("d2000001", { ...COMUN, docs: BASE, ...cambios });
const deAsociado = (comentario, docs) => fila({ asociado: "observado", estadoSolicitud: "observado", comentario, docs });
const deLegal = (cambios) => fila({
  asociado: "aprobado", estadoSolicitud: "observado", sgcEstadoEnvio: "creado", sgcLifecycleStatus: "observed",
  sgcStage: "drafting", sgcDocumentosEnviados: true, ...cambios,
});
const corregida = { ...VIGENCIA, id: "vigencia-corregida", nombre: "vigencia-corregida.pdf", sgcObservationId: "obs-vig", sgcDocumentId: "doc-vig", sgcTitle: TITULO_VIGENCIA, createdAt: CORREGIDO };

const CASOS = {
  porFirmar: fila({ docs: [...ANEXOS, CONTRATO_ADMIN] }),
  asociado: deAsociado("La vigencia de poder adjunta está vencida. Sube una vigencia actualizada.", [RUC, { ...VIGENCIA, estado: "observado", motivoObservacion: "Vigencia vencida" }, DNI, CONTRATO_ADMIN, CONTRATO_FIRMADO]),
  asociadoListo: deAsociado("La vigencia de poder adjunta está vencida. Sube una vigencia actualizada.", [RUC, { ...VIGENCIA, estado: "observado", motivoObservacion: "Vigencia vencida" }, { ...VIGENCIA, id: "vigencia-nueva", createdAt: CORREGIDO }, DNI, CONTRATO_ADMIN, CONTRATO_FIRMADO]),
  asociadoContrato: deAsociado("Falta la firma del segundo representante.", [...ANEXOS, CONTRATO_ADMIN, { ...CONTRATO_FIRMADO, estado: "observado", motivoObservacion: "Falta una firma" }]),
  legal: deLegal({ sgcObservaciones: [OBS_VIGENCIA], sgcDevolucionMotivo: MOTIVO_VIGENCIA }),
  legalListo: deLegal({ sgcObservaciones: [OBS_VIGENCIA], docs: [...BASE, corregida] }),
  legalEnviado: deLegal({ sgcObservaciones: [OBS_VIGENCIA], docs: [...BASE, corregida], sgcSubsanacionReenviadaAt: "2026-12-19T15:00:00.000Z" }),
  grupo: deLegal({ sgcObservaciones: [OBS_GRUPO], docs: [...BASE, doc("vigencia-apoderado", { sgcObservationId: "obs-grupo", sgcPieceId: "p1", sgcTitle: PIEZAS[0].title, createdAt: CORREGIDO })] }),
  contrato: deLegal({ sgcObservaciones: [OBS_CONTRATO], sgcDevolucionMotivo: MOTIVO_CONTRATO }),
  contratoListo: deLegal({ sgcObservaciones: [OBS_CONTRATO], sgcDevolucionMotivo: MOTIVO_CONTRATO, docs: [...ANEXOS, CONTRATO_NUEVO, CONTRATO_FIRMADO] }),
  contratoFirmado: deLegal({ sgcObservaciones: [OBS_CONTRATO], sgcDevolucionMotivo: MOTIVO_CONTRATO, docs: [...ANEXOS, CONTRATO_NUEVO, { ...CONTRATO_FIRMADO, createdAt: "2026-12-19T16:20:00.000Z" }] }),
  sinDetalle: deLegal({ sgcObservaciones: [OBS_SIN_DETALLE], docs: [...ANEXOS, CONTRATO_NUEVO, CONTRATO_FIRMADO] }),
  enRevision: fila({ asociado: "aprobado", estadoSolicitud: "en_proceso", sgcEstadoEnvio: "creado", sgcLifecycleStatus: "legal-review", sgcStage: "internal-review", sgcDocumentosEnviados: true }),
  pago: fila({ asociado: "aprobado", estadoSolicitud: "pendiente_pago", estadoPago: "pendiente_pago", sgcEstadoEnvio: "creado", sgcLifecycleStatus: "active", sgcStage: "validity", tieneFacturacion: true, facturacionId: "fact-demo" }),
};
/* El caso va en la direccion de la pagina: ?caso=legal. */
const casoDe = (route) => CASOS[new URL(route.request().frame().url()).searchParams.get("caso")] ?? CASOS.legal;

/* ---------- Pasos ---------- */
const tarjeta = (objetivo) => async (c) => {
  if (objetivo) await c.resaltar(objetivo(c), 3);
  await c.page.mouse.move(2, 2);
  await c.page.waitForTimeout(300);
  await c.page.locator("article").first().screenshot({ path: c.ruta() });
};
const ventana = (abrir, objetivo) => async (c) => {
  await c.boton(abrir).click();
  await c.ventana().waitFor();
  await c.page.waitForTimeout(900);
  if (objetivo) await c.resaltar(objetivo(c.ventana()), 3);
  await c.dialogo();
};
const SUBIR = "Subir / reemplazar documentos";
const FIRMAR = "Firmar contrato corregido";
const caso = (id, nombre, pasos, vista) => ({ id, ruta: `${RUTA}?caso=${nombre}`, pasos, ...(vista && { vista }) });

/** Abre la vista de firma con el contrato de ejemplo. */
const abrirFirma = async (c) => {
  await c.boton(FIRMAR).click();
  await c.ventana().getByRole("button", { name: FIRMAR }).click();
  await c.page.getByText("Paso 1: elige el tipo de firmado").waitFor({ timeout: 40000 });
  await c.page.waitForTimeout(2500);
};
const VISTA_FIRMA = { width: 1440, height: 860 };

const DE_CASOS = [
  caso("firmar-contrato-1", "porFirmar", tarjeta((c) => c.boton("Firmar contrato"))),
  caso("firmar-contrato-2", "porFirmar", ventana("Firmar contrato", (v) => v.getByRole("button", { name: "Firmar contrato" }).first())),
  caso("asociado-documentos-1", "asociado", tarjeta((c) => c.boton(SUBIR))),
  caso("asociado-documentos-2", "asociado", ventana(SUBIR, (v) => v.getByRole("button", { name: "Adjuntar" }).first())),
  caso("asociado-documentos-3", "asociadoListo", tarjeta((c) => c.boton("Reenviar a revisión"))),
  caso("asociado-contrato-1", "asociadoContrato", tarjeta((c) => c.boton("Esperando contrato corregido"))),
  caso("sgc-documentos-1", "legal", tarjeta((c) => c.boton(SUBIR))),
  caso("sgc-documentos-2", "legal", ventana(SUBIR, (v) => v.getByRole("button", { name: "Reemplazar" }).first())),
  caso("sgc-grupo-1", "grupo", ventana(SUBIR, (v) => v.getByRole("button", { name: "Adjuntar" }).first())),
  caso("sgc-contrato-1", "contrato", tarjeta((c) => c.boton("Subsanar observación"))),
  caso("sgc-contrato-2", "contrato", ventana("Subsanar observación", (v) => v.getByText("Preparando contrato corregido").first().locator("xpath=ancestor::div[2]"))),
  caso("sgc-contrato-3", "contratoListo", tarjeta((c) => c.boton(FIRMAR))),
  caso("sgc-sin-detalle-1", "sinDetalle", tarjeta((c) => c.page.getByText("sin marcar documentos").first())),
  caso("sgc-sin-detalle-2", "sinDetalle", ventana(SUBIR, (v) => v.getByText("sin marcar documentos").first())),
  caso("sgc-reenviar-1", "legalListo", tarjeta((c) => c.boton("Solicitar nueva revisión"))),
  caso("sgc-reenviar-2", "legalListo", ventana("Solicitar nueva revisión", (v) => v.getByRole("button", { name: "Reenviar" }))),
  caso("en-revision-1", "enRevision", tarjeta((c) => c.page.getByText(/[AÁ]rea legal/).first())),
  caso("pago-1", "pago", tarjeta((c) => c.page.getByText(/pago/i).first())),
];

const DE_GUIA = [
  caso("obs-01-mis-reservas", "legal", async (c) => {
    await c.resaltar(c.page.locator(`a[href="${RUTA}"]`).first(), -3);
    await c.resaltar(c.page.getByText("Acción requerida:").first().locator("xpath=ancestor::div[1]"), 2);
    await c.pantalla();
  }, { width: 1440, height: 820 }),
  caso("obs-05-listo-para-enviar", "legal", async (c) => {
    await c.boton(SUBIR).click();
    await c.ventana().getByRole("button", { name: "Reemplazar" }).first().click();
    await c.ventana().locator('input[type="file"]').last().setInputFiles({ name: "vigencia-corregida.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 demo") });
    await c.ventana().getByText("Listo para enviar").first().waitFor();
    await c.resaltar(c.ventana().getByRole("button", { name: "Enviar documentos" }), 3);
    await c.dialogo();
  }),
  caso("obs-09-contrato-corregido", "contratoListo", ventana(FIRMAR, (v) => v.getByRole("button", { name: FIRMAR }))),
  caso("obs-10-elegir-firma", "contratoListo", async (c) => {
    await abrirFirma(c);
    await c.page.getByText("Paso 1: elige el tipo de firmado").locator("xpath=..").screenshot({ path: c.ruta() });
  }, VISTA_FIRMA),
  caso("obs-11-firma-cursor", "contratoListo", async (c) => {
    await abrirFirma(c);
    await c.boton("Con cursor").click();
    const lienzo = await c.ventana().locator("aside canvas").first().boundingBox();
    const m = c.page.mouse;
    const punto = (x, y) => [lienzo.x + lienzo.width * x, lienzo.y + lienzo.height * y];
    await m.move(...punto(0.14, 0.7)); await m.down();
    for (const [x, y] of [[0.24, 0.25], [0.3, 0.6], [0.38, 0.72], [0.46, 0.35], [0.54, 0.66], [0.64, 0.4], [0.72, 0.62], [0.88, 0.42]]) await m.move(...punto(x, y), { steps: 8 });
    await m.up();
    await c.page.waitForTimeout(600);
    await c.resaltar(c.ventana().getByRole("button", { name: /^Usar esta firma/ }), 3);
    await c.pantalla();
  }, VISTA_FIRMA),
  caso("obs-12-firma-digital", "contratoListo", async (c) => {
    await abrirFirma(c);
    await c.boton("Firma digital").click();
    await c.page.waitForTimeout(600);
    await c.pantalla();
  }, VISTA_FIRMA),
  caso("obs-15-revision-solicitada", "legalEnviado", tarjeta((c) => c.boton("Revisión solicitada"))),
];

/* ---------- Bandeja interna (Asociado) ---------- */
const RUTA_INTERNA = "/dashboard/solicitudes";
const interno = (id, nombre, pasos, vista) => ({ ...caso(id, nombre, pasos, vista), ruta: `${RUTA_INTERNA}?caso=${nombre}` });
const revisar = async (c) => {
  await c.fila(CASOS.contrato).getByRole("button", { name: "Revisar" }).click();
  await c.ventana().getByText("Revisar solicitud").waitFor();
  await c.page.waitForTimeout(1200);
};
const DE_INTERNA = [
  interno("01-observadas-por-legal", "contrato", async (c) => {
    await c.resaltar(c.page.getByText("Observadas por Legal").first().locator('xpath=ancestor::*[contains(@class,"rounded")][1]'), 2);
    await c.resaltar(c.fila(CASOS.contrato).getByRole("button", { name: "Revisar" }), 2);
    await c.pantalla();
  }, { width: 1440, height: 900 }),
  interno("02-contrato-observado", "contrato", async (c) => {
    await revisar(c);
    const boton = c.ventana().getByRole("button", { name: "Regenerar y enviar contrato" });
    await c.resaltar(boton, 3);
    await c.dialogo();
  }, { width: 1440, height: 900 }),
  interno("03-esperando-firma", "contratoListo", async (c) => {
    await revisar(c);
    const aviso = c.ventana().getByText("Enviado, esperando firma").locator("xpath=ancestor::div[2]");
    await c.resaltar(aviso, 3);
    await c.dialogo();
  }, { width: 1440, height: 900 }),
  interno("04-reenviar-sgc", "contratoFirmado", async (c) => {
    await revisar(c);
    await c.ventana().getByRole("button", { name: "Siguiente" }).click();
    const titulo = c.ventana().getByText("Revision Legal (SGC)");
    await titulo.waitFor();
    await c.page.waitForTimeout(1200);
    await c.resaltar(c.ventana().getByRole("button", { name: "Reenviar al SGC" }), 3);
    await c.tramo(titulo, c.ventana().getByText("Cambiar la indicación"));
  }, { width: 1440, height: 1700 }),
];

/* La guia reutiliza capturas de los casos; las 16 a 19 son de la guia de reserva. */
const COPIAS = {
  "asociado-documentos-1": ["17-documento-observado"],
  "sgc-documentos-1": ["obs-03-observado-legal"],
  "sgc-documentos-2": ["obs-04-reemplazar"],
  "sgc-grupo-1": ["obs-06-varios-documentos"],
  "sgc-contrato-2": ["obs-07-preparando-contrato"],
  "sgc-contrato-3": ["obs-08-contrato-listo"],
  "sgc-reenviar-1": ["obs-13-solicitar-revision"],
  "sgc-reenviar-2": ["obs-14-confirmar-envio"],
  "firmar-contrato-2": ["16-firmar-contrato"],
  "asociado-documentos-2": ["18-subir-documento"],
  "asociado-documentos-3": ["19-reenviar"],
};

/* ---------- Ejecucion ---------- */
const CONTRATO = await contratoDemo();
const EMPRESA = {
  ruc: "20999999991", pais: "PE", razonSocial: "EMPRESA DEMO S.A.C.", representanteLegalNombre: "Ana Demo Rojas",
  representantesAdicionales: [{ id: "rep-2", nombre: "Luis Demo Paz", tipoDocumento: "DNI", documento: "00000000", correo: "luis@empresademo.pe", firmaUrl: FIRMA }],
};
const opciones = {
  rol: "admin", /* El servidor solo abre esta ruta a clientes y admin: se simula la sesion de un cliente. */
  ruta: RUTA,
  listo: async (c) => { await c.page.locator("article").first().waitFor({ timeout: 30000 }); await c.page.waitForTimeout(500); },
  datos: {
    "auth/perfil": () => ({ email: "contacto@empresademo.pe", nombre: "Ana", apellidos: "Demo Rojas", idEmpresa: "demo", nombreEmpresa: EMPRESA.razonSocial, representanteNombre: "Ana Demo Rojas", firmaUrl: FIRMA, logoUrl: null, idioma: "es", empresa: EMPRESA }),
    "auth/session": async (route) => ({ __crudo: { ...(await (await route.fetch()).json()), email: "contacto@empresademo.pe", roles: ["cliente"], permissions: PERMISOS } }),
    "solicitudes/listar": (route) => ({ data: [casoDe(route)], total: 1, page: 1, perPage: 10, totalPages: 1 }),
    "solicitudes/detalle": (route) => casoDe(route),
    "solicitudes/historial": () => [],
  },
  antes: async (context) => {
    await context.addInitScript(() => sessionStorage.setItem("iimp-modal-info-visto:2-19", "1"));
    await context.route("**/api/upload", (route) => route.fulfill({ status: 200, json: { success: true, data: { url: "/uploads/demo/vigencia-corregida.pdf", filename: "vigencia-corregida.pdf", originalName: "vigencia-corregida.pdf" } } }));
    await context.route("**/uploads/demo/contrato-*.pdf", (route) => route.fulfill({ status: 200, contentType: "application/pdf", body: CONTRATO }));
    await context.route(`**${FIRMA}`, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: FIRMA_DEMO }));
  },
};
const vista = (capturas) => capturas.map((x) => ({ vista: { width: 1280, height: 1000 }, ...x }));

await capturar({ ...opciones, salida: "public/manual/casos", capturas: vista(DE_CASOS) });
const fallos = process.exitCode;
await capturar({ ...opciones, salida: "docs/08-manual/img", capturas: vista(DE_GUIA) });
const fallosGuia = process.exitCode;
await capturar({
  rol: "asociado",
  salida: "docs/08-manual/img-subsanacion",
  ruta: RUTA_INTERNA,
  listo: (c) => c.fila(CASOS.contrato).waitFor({ timeout: 45000 }),
  capturas: DE_INTERNA,
  datos: {
    "solicitudes/listar": (route) => ({ data: [casoDe(route)], total: 1, page: 1, perPage: 10, totalPages: 1 }),
    "solicitudes/detalle": (route) => casoDe(route),
    "solicitudes/dd-estado": (route) => casoDe(route).ddEstado,
    "solicitudes/historial": () => HISTORIAL,
    "solicitudes/paises": () => [{ pais: "PE", solicitudes: 1 }],
    "sgc/detalle": () => ({ ...EXPEDIENTE, name: "Contrato de separación de stand E-90", code: "STAND-E-90-D2000001", counterpartyName: COMUN.empresa, lifecycleStatus: "observed", stage: "drafting", steps: [], history: [] }),
  },
});
process.exitCode = fallos || fallosGuia || process.exitCode;
for (const [origen, destinos] of Object.entries(COPIAS)) {
  const archivo = `public/manual/casos/${origen}.png`;
  if (existsSync(archivo)) for (const destino of destinos) copyFileSync(archivo, `docs/08-manual/img/${destino}.png`);
}
