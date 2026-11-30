/* eslint-disable @typescript-eslint/no-require-imports -- script CommonJS que corre dentro del contenedor de QA */
// Corre DENTRO de ctrst-qa-app (QA). Clona la solicitud plantilla para e2e-r01..r30, crea un
// expediente SGC con contrato ficticio y envia webhooks firmados (el secreto no sale del contenedor).
// Uso: node obs-sembrar.cjs [limpiar]
const { Client } = require("pg");
const crypto = require("node:crypto");
// Variables opcionales (para correrlo en local): OBS_ESC_PATH, OBS_TPL, OBS_EMAILS (lista por comas),
// OBS_SOLO (ids de escenario), OBS_WEBHOOK_URL.
const ESC_TODOS = require(process.env.OBS_ESC_PATH || "/tmp/obs-escenarios.cjs");
const SOLO = (process.env.OBS_SOLO || "").split(",").filter(Boolean);
const ESC = SOLO.length ? ESC_TODOS.filter((e) => SOLO.includes(e.id)) : ESC_TODOS;
const EMAILS = (process.env.OBS_EMAILS || "").split(",").filter(Boolean);
const TPL = process.env.OBS_TPL || "b0327c74-4215-4c2a-b972-343def85059d";
const WEBHOOK_URL = process.env.OBS_WEBHOOK_URL || "http://localhost:3000/api/integracion/sgc/webhook";
const MARCA = "E2E-OBS";
const SGC_TITULO = { "ficha-ruc": "Ficha RUC (o equivalente, en caso de empresa extranjera)", "vigencia-poder": "Vigencia de Poder (o equivalente, en caso de empresa extranjera)", "dni-representante": "DNI o Pasaporte del Representante Legal" };
const uuid = () => crypto.randomUUID();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const val = (v) => (v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);

async function columnas(c, tabla) {
  return (await c.query("select column_name from information_schema.columns where table_schema='public' and table_name=$1 order by ordinal_position", [tabla])).rows.map((r) => r.column_name);
}
async function insertar(c, tabla, fila) {
  const cols = Object.keys(fila);
  await c.query(`insert into public.${tabla} (${cols.map((k) => `"${k}"`).join(",")}) values (${cols.map((_, i) => `$${i + 1}`).join(",")})`, cols.map((k) => val(fila[k])));
}

async function limpiar(c) {
  const sols = (await c.query("select s.id, e.contract_id from public.solicitud s left join public.sgc_expediente e on e.solicitud_id=s.id where s.datos_facturacion->>'razonSocial' like $1", [`${MARCA}-%`])).rows;
  for (const s of sols) {
    if (s.contract_id) await c.query("delete from public.sgc_webhook_evento where resource_id=$1", [s.contract_id]).catch(() => {});
    for (const t of ["sgc_subsanacion_intento", "sgc_subsanacion", "alerta", "facturacion_programada", "facturacion_solicitud_intento", "facturacion"]) {
      await c.query(`delete from public.${t} where solicitud_id=$1`, [s.id]).catch(() => {});
    }
    await c.query("delete from public.sgc_subsanacion where sgc_expediente_id in (select id from public.sgc_expediente where solicitud_id=$1)", [s.id]).catch(() => {});
    await c.query("delete from public.sgc_documento where sgc_expediente_id in (select id from public.sgc_expediente where solicitud_id=$1)", [s.id]).catch(() => {});
    await c.query("delete from public.sgc_expediente where solicitud_id=$1", [s.id]);
    await c.query("delete from public.revision where solicitud_id=$1", [s.id]);
    await c.query("delete from public.solicitud_documento where solicitud_id=$1", [s.id]);
    await c.query("delete from public.solicitud where id=$1", [s.id]);
  }
  console.log("LIMPIADAS", sols.length);
}

function resolver(obj, ids) {
  return JSON.parse(JSON.stringify(obj).replace(/\{([A-Z]\d?)\}/g, (_, k) => (ids[k] ??= uuid())));
}

async function webhook(contractId, code, tipo, data, createdAt) {
  const body = JSON.stringify({ apiVersion: "v1", eventId: uuid(), eventType: tipo, createdAt, resource: { type: "contract", id: contractId, code }, data });
  const t = Math.floor(Date.now() / 1000);
  const firma = crypto.createHmac("sha256", process.env.SGC_WEBHOOK_SECRET).update(`${t}.${body}`).digest("hex");
  const r = await fetch(WEBHOOK_URL, { method: "POST", headers: { "content-type": "application/json", "x-sgc-signature": `t=${t},v1=${firma}`, "x-sgc-delivery": uuid() }, body });
  return `${r.status} ${(await r.text()).slice(0, 120)}`;
}

(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  await limpiar(c);
  if (process.argv[2] === "limpiar") { await c.end(); return; }
  const colSol = await columnas(c, "solicitud");
  const sol = (await c.query("select * from public.solicitud where id=$1", [TPL])).rows[0];
  const docs = (await c.query("select * from public.solicitud_documento where solicitud_id=$1 and estado='activo' and flg_activo order by created_at", [TPL])).rows;
  const rev = (await c.query("select * from public.revision where solicitud_id=$1", [TPL])).rows;
  const exp = (await c.query("select * from public.sgc_expediente where solicitud_id=$1", [TPL])).rows[0];
  const salida = [];
  for (let i = 0; i < ESC.length; i += 1) {
    const esc = ESC[i];
    const email = EMAILS[i] || `e2e-r${String(ESC_TODOS.indexOf(esc) + 1).padStart(2, "0")}@example.invalid`;
    const u = (await c.query("select user_id from public.user_role where email=$1", [email])).rows[0];
    const ids = {};
    const solId = uuid();
    const ahora = new Date();
    const antes = new Date(ahora.getTime() - 2 * 864e5);
    const nueva = {};
    for (const k of colSol) nueva[k] = sol[k];
    Object.assign(nueva, { id: solId, user_id: u.user_id, email, initial_user_id: null, created_at: antes, updated_at: ahora, created_by: email, updated_by: email,
      datos_facturacion: { ...(sol.datos_facturacion || {}), razonSocial: `${MARCA}-${esc.id} ${esc.nombre}`.slice(0, 190) } });
    await insertar(c, "solicitud", nueva);
    for (const d of docs) {
      const cliente = d.user_id === sol.user_id;
      const clave = d.categoria === "anexo" ? { "ficha-ruc": "F", "vigencia-poder": "V", "dni-representante": "D" }[d.requisito] : d.categoria === "contrato_firmado" ? "C" : null;
      if (clave) ids[clave] ??= uuid();
      await insertar(c, "solicitud_documento", { ...d, id: uuid(), solicitud_id: solId, user_id: cliente ? u.user_id : d.user_id, uploaded_by: cliente ? email : d.uploaded_by, created_at: antes, initial_user_id: null,
        /* Prod: los anexos originales no tienen sgc_document_id; el vinculo lo da sgc_documento.
         * `vinculoOriginal` lo conserva para probar que el original observado no cuenta como correccion. */
        sgc_document_id: clave && esc.vinculoOriginal ? ids[clave] : null, sgc_title: d.categoria === "anexo" ? SGC_TITULO[d.requisito] ?? null : null, sgc_observation_id: null, sgc_piece_id: null });
    }
    for (const r of rev) await insertar(c, "revision", { ...r, id: uuid(), solicitud_id: solId, created_at: antes, updated_at: antes });
    const contractId = uuid();
    const code = `STAND-${MARCA}-${esc.id}`;
    const expId = uuid();
    await insertar(c, "sgc_expediente", { ...exp, id: expId, solicitud_id: solId, contract_id: contractId, code, lifecycle_status: "legal-review", stage: "internal-review", estado_envio: "creado",
      observaciones: [], devolucion_motivo: null, devolucion_requiere_cambio: null, devolucion_destino_step_id: null, devolucion_estrategia: null, subsanacion_motivo: null, subsanacion_modo: null,
      bypass_aprobado: false, last_error: null, contrato_regenerado_at: null, contrato_regenerado_observation_id: null, created_at: antes, updated_at: antes, last_synced_at: antes });
    /* Como en prod: el expediente ya tiene contrato y anexos enviados (sgcDocumentosEnviados = true). */
    const ENVIADOS = { C: ["contract", "Contrato de separación de stand v1"], F: ["annex", SGC_TITULO["ficha-ruc"]], V: ["annex", SGC_TITULO["vigencia-poder"]], D: ["annex", SGC_TITULO["dni-representante"]] };
    for (const [k, [category, title]] of Object.entries(ENVIADOS)) {
      if (!ids[k]) continue;
      await insertar(c, "sgc_documento", { id: uuid(), sgc_expediente_id: expId, document_id: ids[k], current_version_id: uuid(), category, title: title || k, file_name: `${k.toLowerCase()}-${esc.id}.pdf`, estado: "confirmado", created_at: antes, updated_at: antes });
    }
    const resultados = [];
    for (let k = 0; k < esc.eventos.length; k += 1) {
      const ev = resolver(esc.eventos[k], ids);
      /* createdAt propio = evento atrasado (p. ej. la cola del SGC del 25-nov). */
      const creado = ev.createdAt || new Date(Date.now() + k * 1000).toISOString();
      const observations = (ev.observations || []).map((o) => ({ observationId: o.observationId || uuid(), createdAt: creado, createdBy: { name: "Revisor QA", email: "revisor@example.invalid" }, ...o }));
      const tipo = ev.tipo || "workflow.returned";
      /* Forma real de cada evento (guia §6.2): returned trae reason/observations/strategy;
       * rejected solo reason y round; approved/started/advanced sus propios campos. */
      /* Reaviso o «Corregir lo pedido» (SGC W:415-418): forma reducida, sin strategy/step/destino. */
      const data = tipo === "workflow.returned" && ev.reaviso
        ? { observationCount: observations.length, observations, reason: ev.reason, requiresDocumentChange: true, resent: true, round: 1 }
        : tipo === "workflow.returned"
        ? { reason: ev.reason, requiresDocumentChange: ev.requiresDocumentChange !== false, strategy: "return-to-sender", observations, observationCount: observations.length, ...(ev.data || {}) }
        : tipo === "workflow.rejected"
          ? { reason: ev.reason, ...(ev.observations ? { observations } : {}), ...(ev.data || {}) }
          : { ...(ev.data || {}) };
      resultados.push(await webhook(contractId, code, tipo, data, creado));
      if (k < esc.eventos.length - 1) await sleep(1500);
    }
    const fin = (await c.query("select lifecycle_status, length(devolucion_motivo) motivo_len, jsonb_array_length(observaciones) n_obs, last_error, (select estado from public.solicitud where id=$2) estado_sol, (select count(*) from public.alerta where solicitud_id=$2) alertas from public.sgc_expediente where contract_id=$1", [contractId, solId])).rows[0];
    salida.push({ id: esc.id, email, solId, contractId, webhooks: resultados, ...fin });
    console.log("OK " + JSON.stringify(salida[salida.length - 1]));
  }
  await c.end();
})().catch((e) => { console.error("ERR", e.stack || e.message); process.exit(1); });
