/* eslint-disable @typescript-eslint/no-require-imports -- script CommonJS de siembra local */
// Siembra data FICTICIA en la BD LOCAL para probar:
//   - /dashboard/solicitudes/reportes  -> pestana "Pendientes de aprobacion" (todas las etapas)
//   - /dashboard/facturacion y /dashboard/facturacion-pi -> Estadisticas y "Exportar pendientes"
// No borra ni modifica solicitudes existentes. Usa stands DISPONIBLES sin empresa del evento con mas stands
// y los marca con la empresa demo; `limpiar` los devuelve a disponible.
// Todo queda marcado con "DEMO-RPT" (razon social, empresa del stand y correo @demo-rpt.test).
// Uso: node scripts/seed-reportes-demo-local.cjs            -> siembra (falla si ya hay demo)
//      node scripts/seed-reportes-demo-local.cjs limpiar    -> borra solo lo demo
//      node scripts/seed-reportes-demo-local.cjs reset      -> limpiar + sembrar
require("dotenv").config();
const { Client } = require("pg");
const crypto = require("node:crypto");

const MARCA = "DEMO-RPT";
const DOMINIO = "demo-rpt.test";
const uuid = () => crypto.randomUUID();
const DIA = 864e5;
const hoy = new Date();
const haceDias = (d) => new Date(hoy.getTime() - d * DIA);
const enDias = (d) => new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + d));
const val = (v) => (v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);
async function ins(c, t, f) {
  const k = Object.keys(f);
  await c.query(`insert into public.${t} (${k.map((x) => `"${x}"`).join(",")}) values (${k.map((_, i) => `$${i + 1}`).join(",")})`, k.map((x) => val(f[x])));
}

const EMPRESAS = [
  "Minera Andina", "Perforaciones del Sur", "Equipos Pesados Lima", "Geotecnia Integral", "Seguridad Minera Total",
  "Transportes Altiplano", "Ingenieria Cobre", "Servicios Relaves", "Maquinarias Pacifico", "Laboratorio Mineral",
  "Ventilacion Subterranea", "Explosivos Andes", "Topografia Digital", "Energia Solar Mina", "Lubricantes Industriales",
  "Consultora Ambiental", "Aceros Especiales", "Bombas y Fluidos", "Neumaticos Mineros", "Software Minero",
  "Grúas del Centro", "Chancado Primario", "Tuberias HDPE", "Uniformes Mineros", "Drones Mineria",
  "Hidrometalurgia SAC", "Filtros Industriales", "Cables y Conectores", "Agua Industrial", "Capacitacion Minera",
  "Logistica Andina", "Señalizacion Vial", "Mantenimiento Predictivo", "Robotica Minera", "Inspecciones Tecnicas",
  "Combustibles Sierra", "Comunicaciones Mina", "Iluminacion LED Mina", "Molinos y Bolas", "Valvulas Andinas",
];

/*
 * Escenarios. pre = antes de Facturacion (etapa del reporte); fact = con orden de pago y cuotas.
 * cuotas: [diasHastaVencimiento, estado] con estado p = por facturar, f = facturada sin pagar, $ = pagada.
 */
const PRE = [
  { etapa: "revision_asociado", n: 4, dias: [1, 9, 22, 45] },
  { etapa: "observada_revision", n: 3, dias: [3, 12, 38] },
  { etapa: "contrato_por_firmar", n: 3, dias: [2, 17, 33] },
  { etapa: "por_enviar_sgc", n: 3, dias: [4, 8, 26] },
  { etapa: "en_sgc", n: 4, dias: [1, 6, 14, 40] },
  { etapa: "observada_sgc", n: 3, dias: [5, 19, 52] },
  { etapa: "aprobada_sin_orden", n: 2, dias: [2, 11] },
  { etapa: "rechazada", n: 2, dias: [7, 30] },
];
const FACT = [
  { tipo: null, moneda: "USD", cuotas: [[-20, "$"]] },
  { tipo: null, moneda: "USD", cuotas: [[3, "p"]] },
  { tipo: null, moneda: "USD", cuotas: [[-35, "p"]] },
  { tipo: null, moneda: "USD", cuotas: [[-40, "$"], [5, "f"]] },
  { tipo: null, moneda: "USD", cuotas: [[-15, "$"], [12, "p"]] },
  { tipo: null, moneda: "USD", cuotas: [[-10, "f"], [25, "p"]] },
  { tipo: null, moneda: "USD", cuotas: [[-50, "$"], [-5, "$"]] },
  { tipo: null, moneda: "USD", cuotas: [[-45, "$"], [2, "f"], [40, "p"]] },
  { tipo: null, moneda: "USD", cuotas: [[-30, "$"], [-2, "p"], [28, "p"]] },
  { tipo: null, moneda: "USD", cuotas: [[-60, "$"], [-25, "$"], [9, "f"]] },
  { tipo: null, moneda: "USD", cuotas: [[6, "p"], [36, "p"], [66, "p"]] },
  { tipo: null, moneda: "PEN", cuotas: [[-12, "$"], [14, "p"]] },
  { tipo: null, moneda: "PEN", cuotas: [[1, "f"], [31, "p"], [61, "p"]] },
  { tipo: "reserva_empresa", moneda: "USD", cuotas: [[-8, "$"], [20, "p"]] },
  { tipo: "reserva_empresa", moneda: "USD", cuotas: [[4, "p"], [34, "p"], [64, "p"]] },
  { tipo: "reserva_empresa", moneda: "USD", cuotas: [[-3, "f"]] },
];

async function limpiar(c) {
  const ids = (await c.query(`select id from solicitud where email like $1`, [`%@${DOMINIO}`])).rows.map((r) => r.id);
  /* Tablas hijas: las que tienen solicitud_id o facturacion_id (lo que la app haya creado al probar). */
  const hijas = (
    await c.query(
      `select table_name, column_name from information_schema.columns
        where table_schema='public' and column_name in ('solicitud_id','facturacion_id') and table_name <> 'solicitud'`,
    )
  ).rows;
  const facturaciones = ids.length
    ? (await c.query(`select id from facturacion where solicitud_id = any($1)`, [ids])).rows.map((r) => r.id)
    : [];
  await c.query("begin");
  try {
    /* Varias pasadas: el orden de las FK no se conoce de antemano; cada intento va en su savepoint. */
    let pendientes = hijas;
    for (let pasada = 0; pasada < 6 && pendientes.length > 0; pasada++) {
      const fallidas = [];
      for (const h of pendientes) {
        const valores = h.column_name === "solicitud_id" ? ids : facturaciones;
        if (valores.length === 0) continue;
        await c.query("savepoint sp");
        try {
          await c.query(`delete from public."${h.table_name}" where "${h.column_name}" = any($1)`, [valores]);
          await c.query("release savepoint sp");
        } catch {
          await c.query("rollback to savepoint sp");
          fallidas.push(h);
        }
      }
      pendientes = fallidas;
    }
    if (pendientes.length > 0) throw new Error(`No se pudo limpiar: ${pendientes.map((h) => h.table_name).join(", ")}`);
    if (ids.length) await c.query("delete from solicitud where id = any($1)", [ids]);
    const st = await c.query(`update gess_stand set estado='disponible', empresa=null where empresa like $1`, [`${MARCA} %`]);
    await c.query("commit");
    console.log(`limpiadas ${ids.length} solicitudes demo; ${st.rowCount} stands devueltos a disponible`);
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}

function plan(total, moneda, cuotasDef) {
  const n = cuotasDef.length;
  let acum = 0;
  return cuotasDef.map(([dias], j) => {
    const monto = j === n - 1 ? Math.round((total - acum) * 100) / 100 : Math.round((total / n) * 100) / 100;
    acum += monto;
    return { numero: j + 1, porcentaje: Math.round(100 / n), monto, fechaVencimiento: enDias(dias).toISOString().slice(0, 10) };
  });
}

async function sembrar(c) {
  const ya = await c.query(`select count(*)::int n from solicitud where email like $1`, [`%@${DOMINIO}`]);
  if (ya.rows[0].n > 0) throw new Error(`Ya hay ${ya.rows[0].n} solicitudes demo. Usa "reset" o "limpiar".`);

  const evento = (await c.query(`select evento_id, count(*) from gess_stand where flg_activo group by 1 order by 2 desc limit 1`)).rows[0];
  if (!evento) throw new Error("No hay stands en la BD local.");
  const stands = (
    await c.query(
      `select id, stand_code from gess_stand where evento_id=$1 and flg_activo and estado='disponible' and empresa is null
         and pre_reserva_at is null and pre_reserva_titulo is null and pre_reserva_razon_social is null order by stand_code limit 80`,
      [evento.evento_id],
    )
  ).rows;
  const necesarios = PRE.reduce((t, p) => t + p.n, 0) + FACT.length;
  if (stands.length < necesarios) throw new Error(`Faltan stands disponibles (${stands.length}/${necesarios}).`);

  let k = 0;
  const siguiente = () => {
    const i = k++;
    const nombre = `${MARCA} ${EMPRESAS[i % EMPRESAS.length]} S.A.C.`;
    return {
      i,
      nombre,
      ruc: `209${String(90000000 + i).padStart(8, "0")}`,
      email: `cliente-${String(i + 1).padStart(2, "0")}@${DOMINIO}`,
      stand: stands[i],
      monto: 4500 + ((i * 1370) % 14000),
    };
  };

  async function solicitud(d, extra) {
    const id = uuid();
    await ins(c, "solicitud", {
      id,
      gess_stand_id: d.stand.id,
      user_id: null,
      email: d.email,
      documentos: [],
      flg_activo: true,
      estado: null,
      contrato_habilitado: false,
      moneda: "USD",
      tipo_cambio: 3.75,
      tipo: null,
      datos_facturacion: {
        razonSocial: d.nombre, tipoDocumento: "6", numeroDocumento: d.ruc, tipoComprobante: "factura",
        email: d.email, contacto: "Contacto Demo", telefono: "999000000", direccion: "Av. Demo 123, Lima",
      },
      created_by: "seed-demo",
      ...extra,
    });
    return id;
  }
  const revision = (solicitudId, area, estado, comentario, fecha) =>
    ins(c, "revision", { id: uuid(), solicitud_id: solicitudId, area, estado, comentario, created_by: "seed-demo", updated_by: "seed-demo", created_at: fecha, updated_at: fecha });
  const sgc = (solicitudId, i, lifecycle, extra = {}) =>
    ins(c, "sgc_expediente", {
      id: uuid(), solicitud_id: solicitudId, code: `${MARCA}-${String(i + 1).padStart(3, "0")}-${solicitudId.slice(0, 6)}`,
      area_code: "EVENTOS", contract_type_code: "STAND", estado_envio: "creado", lifecycle_status: lifecycle,
      created_at: new Date(), updated_at: new Date(), ...extra,
    });

  await c.query("begin");
  try {
    let pre = 0;
    for (const escenario of PRE) {
      for (let j = 0; j < escenario.n; j++) {
        const d = siguiente();
        const actualizada = haceDias(escenario.dias[j]);
        const creada = haceDias(escenario.dias[j] + 5 + j * 3);
        const conPlan = j % 2 === 0;
        const cuotas = conPlan ? plan(Math.round(d.monto * 1.18 * 100) / 100, "USD", [[30], [60]].slice(0, 1 + (j % 2 === 0 ? 1 : 0))) : null;
        const id = await solicitud(d, {
          created_at: creada,
          updated_at: actualizada,
          contrato_habilitado: escenario.etapa === "contrato_por_firmar",
          plan_cuotas: cuotas ? { modalidad: "cuotas", moneda: "USD", tipoCambio: 3.75, cuotas } : null,
        });
        await c.query(`update gess_stand set estado='en_evaluacion', empresa=$2 where id=$1`, [d.stand.id, d.nombre]);

        const ok = (area = "asociado") => revision(id, area, "aprobado", null, actualizada);
        switch (escenario.etapa) {
          case "revision_asociado":
            await revision(id, "asociado", "pendiente", null, actualizada);
            break;
          case "observada_revision":
            await revision(id, "asociado", "observado", ["Falta la declaración de vigencia de poder", "El RUC no coincide con la ficha", "Adjuntar carta de presentación firmada"][j], actualizada);
            break;
          case "contrato_por_firmar":
            await revision(id, "asociado", "pendiente", null, actualizada);
            break;
          case "por_enviar_sgc":
            await ok();
            break;
          case "en_sgc":
            await ok();
            await sgc(id, d.i, ["draft", "legal-review", "management-review", "legal-review"][j], { stage: "internal-review" });
            break;
          case "observada_sgc":
            await ok();
            await sgc(id, d.i, "observed", {
              devolucion_requiere_cambio: true,
              devolucion_motivo: ["Legal observó la cláusula de penalidad", "Falta el poder del representante legal", "El contrato no coincide con la propuesta"][j],
            });
            break;
          case "aprobada_sin_orden":
            await ok();
            await sgc(id, d.i, "active");
            break;
          case "rechazada":
            await revision(id, "asociado", "rechazado", ["Empresa no habilitada para exponer", "Solicitud duplicada"][j], actualizada);
            break;
        }
        pre++;
      }
    }

    let fact = 0;
    for (const [j, f] of FACT.entries()) {
      const d = siguiente();
      const total = Math.round(d.monto * 1.18 * (f.moneda === "PEN" ? 3.75 : 1) * 100) / 100;
      const cuotas = plan(total, f.moneda, f.cuotas);
      const pagadaTodo = f.cuotas.every(([, e]) => e === "$");
      const creada = haceDias(70 - j * 2);
      const id = await solicitud(d, {
        tipo: f.tipo,
        moneda: f.moneda,
        estado: pagadaTodo ? "pagado" : "pendiente_pago",
        estado_pago: pagadaTodo ? "pagado" : "pendiente_pago",
        created_at: creada,
        updated_at: haceDias(3),
        iimp_contrato: j % 3 === 0 ? null : `CT-${MARCA}-${String(j + 1).padStart(3, "0")}`,
        plan_cuotas: { modalidad: "cuotas", moneda: f.moneda, tipoCambio: 3.75, cuotas },
      });
      await c.query(`update gess_stand set estado='reservado', empresa=$2 where id=$1`, [d.stand.id, d.nombre]);
      await revision(id, "asociado", "aprobado", null, creada);
      await sgc(id, d.i, "active");

      const fid = uuid();
      await ins(c, "facturacion", {
        id: fid, solicitud_id: id, tipo: "manual", estado: pagadaTodo ? "pagado" : "pendiente", monto_total: total,
        moneda: f.moneda === "PEN" ? "S/" : "US$", modo_pago: "cuotas", flg_activo: true, created_at: creada, updated_at: new Date(),
      });
      for (const [n, q] of cuotas.entries()) {
        const estado = f.cuotas[n][1];
        const facturada = estado === "f" || estado === "$";
        await ins(c, "facturacion_cuota", {
          id: uuid(), facturacion_id: fid, numero: q.numero, monto: q.monto, fecha_vencimiento: q.fechaVencimiento,
          estado: estado === "$" ? "pagado" : "pendiente",
          comprobante_fiscal: facturada ? `https://${DOMINIO}/comprobantes/F001-${9000 + j * 10 + n}.pdf` : null,
          comprobante_fiscal_tipo: facturada ? "factura" : null,
          comprobante_fiscal_numero: facturada ? `F001-${9000 + j * 10 + n}` : null,
          comprobante_fiscal_at: facturada ? haceDias(10) : null,
          comprobante_fiscal_by: facturada ? "seed-demo" : null,
          created_at: creada,
        });
      }
      fact++;
    }
    await c.query("commit");
    console.log(`evento ${evento.evento_id}: ${pre} solicitudes antes de Facturacion + ${fact} con facturacion (${MARCA})`);
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}

(async () => {
  const url = process.env.DATABASE_URL ?? "";
  /*
   * Triple candado para que la data ficticia NUNCA llegue a QA ni a prod:
   * 1) QA y prod corren con NODE_ENV=production (docker-compose.prod / ECS) -> se rechaza.
   * 2) La BD debe estar en localhost (QA puede tener Postgres local en el EC2, por eso no basta solo).
   * 3) Debe ser el puerto del docker de desarrollo (5433), no el 5432 de un servidor.
   */
  if (process.env.NODE_ENV === "production") throw new Error("Bloqueado: NODE_ENV=production (QA/prod). Este seed es solo para desarrollo local.");
  if (!/@(localhost|127\.0\.0\.1):5433\//.test(url)) {
    throw new Error("Bloqueado: DATABASE_URL debe ser la BD de desarrollo local (localhost:5433).");
  }
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    const modo = process.argv[2];
    if (modo === "limpiar" || modo === "reset") await limpiar(c);
    if (modo !== "limpiar") await sembrar(c);
  } finally {
    await c.end();
  }
})().catch((e) => {
  console.error("ERROR:", e.message);
  process.exit(1);
});
