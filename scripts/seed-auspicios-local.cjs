/* eslint-disable @typescript-eslint/no-require-imports -- script CommonJS de siembra local */
// Siembra 20 solicitudes de prueba `reserva_empresa_auspicio` en la BD LOCAL (clona reservas administrativas
// existentes y les agrega auspicios, facturacion y cuotas). Marcadas con "PRUEBA-AUS-xx" en la razon social.
// Uso: node scripts/seed-auspicios-local.cjs [limpiar]
require("dotenv").config();
const { Client } = require("pg");
const crypto = require("node:crypto");

const uuid = () => crypto.randomUUID();
const val = (v) => (v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);
async function ins(c, t, f) {
  const k = Object.keys(f);
  await c.query(`insert into public.${t} (${k.map((x) => `"${x}"`).join(",")}) values (${k.map((_, i) => `$${i + 1}`).join(",")})`, k.map((x) => val(f[x])));
}

const AUS = [["Auspicio Oro", "Oro", 50000], ["Auspicio Plata", "Plata", 30000], ["Cena de gala", "Evento", 20000], ["Coffee break", "Evento", 8000], ["Lanyard", "Visibilidad", 12000]];
const PLANES = [[100], [50, 50], [40, 30, 30], [60, 40]];

async function limpiar(c) {
  const ids = (await c.query("select id from solicitud where datos_facturacion->>'razonSocial' like 'PRUEBA-AUS-%'")).rows.map((r) => r.id);
  for (const id of ids) {
    await c.query("delete from facturacion where solicitud_id=$1", [id]);
    for (const t of ["alerta", "solicitud_stand", "solicitud_auspicio"]) await c.query(`delete from ${t} where solicitud_id=$1`, [id]);
    await c.query("delete from solicitud where id=$1", [id]);
  }
  console.log("limpiadas", ids.length);
}

async function sembrar(c) {
  const tpls = (await c.query("select s.id from solicitud s join facturacion f on f.solicitud_id=s.id where s.tipo='reserva_empresa' and s.flg_activo")).rows.map((r) => r.id);
  if (!tpls.length) throw new Error("No hay reservas administrativas que clonar.");
  let ok = 0;
  for (let i = 1; i <= 20; i++) {
    const s = (await c.query("select * from solicitud where id=$1", [tpls[(i - 1) % tpls.length]])).rows[0];
    const id = uuid();
    const nn = String(i).padStart(2, "0");
    const soloAuspicios = i % 4 === 0;
    const nAus = soloAuspicios ? Math.max(1, i % 5) : i % 3 === 0 ? 0 : (i % 5) + 1;
    const aus = AUS.slice(0, nAus);
    const stands = soloAuspicios ? [] : (await c.query("select * from solicitud_stand where solicitud_id=$1", [s.id])).rows;
    const netoAus = aus.reduce((t, a) => t + a[2], 0);
    const cuotaBase = Number(s.plan_cuotas.cuotas.reduce((t, q) => t + Number(q.monto), 0));
    const netoSt = stands.length ? Math.round((cuotaBase / 1.18) * 100) / 100 : 0;
    const total = Math.round((netoAus + netoSt) * 1.18 * 100) / 100;
    const pct = PLANES[i % PLANES.length];
    let acum = 0;
    const cuotas = pct.map((p, j) => {
      const m = j === pct.length - 1 ? Math.round((total - acum) * 100) / 100 : Math.round(total * p) / 100;
      acum += m;
      return { numero: j + 1, monto: m, porcentaje: p, fechaVencimiento: new Date(Date.now() + (j + 1) * 30 * 864e5).toISOString().slice(0, 10) };
    });
    const moneda = s.moneda || "PEN";
    const fila = {
      ...s, id, tipo: "reserva_empresa_auspicio", gess_stand_id: null, created_at: new Date(), updated_at: new Date(),
      plan_cuotas: { cuotas, moneda, modalidad: "personalizado", tipoCambio: s.tipo_cambio || 3.5 },
      datos_facturacion: { ...s.datos_facturacion, razonSocial: `PRUEBA-AUS-${nn} ${String(s.datos_facturacion.razonSocial).slice(0, 40)}` },
    };
    try {
      await c.query("begin");
      await ins(c, "solicitud", fila);
      for (const st of stands) {
        await c.query("savepoint sp");
        try { await ins(c, "solicitud_stand", { ...st, id: uuid(), solicitud_id: id }); await c.query("release sp"); } catch { await c.query("rollback to sp"); }
      }
      for (const [j, a] of aus.entries()) {
        await ins(c, "solicitud_auspicio", { id: uuid(), solicitud_id: id, tipo_evento: 2, codigo_evento: 19, cod_auspicio: 9000 + i * 10 + j, nombre: a[0], tipo: a[1], importe: a[2], moneda: moneda === "USD" ? "USD" : "PEN", importe_contrato: a[2], kbs_estado: "pendiente", updated_at: new Date() });
      }
      const fid = uuid();
      await ins(c, "facturacion", { id: fid, solicitud_id: id, tipo: "manual", estado: "pendiente", monto_total: total, moneda: moneda === "USD" ? "$" : "S/", created_at: new Date(), updated_at: new Date(), flg_activo: true, modo_pago: "cuotas" });
      for (const q of cuotas) {
        await ins(c, "facturacion_cuota", { id: uuid(), facturacion_id: fid, numero: q.numero, monto: q.monto, fecha_vencimiento: q.fechaVencimiento, estado: i % 6 === 0 && q.numero === 1 ? "pagado" : "pendiente", created_at: new Date() });
      }
      await c.query("commit");
      ok++;
    } catch (e) {
      await c.query("rollback");
      console.log("fallo", i, e.message);
    }
  }
  console.log("creadas", ok);
}

(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL || "")) throw new Error("Solo BD local.");
  await (process.argv[2] === "limpiar" ? limpiar(c) : sembrar(c));
  await c.end();
})().catch((e) => { console.error(e); process.exit(1); });
