/* eslint-disable @typescript-eslint/no-require-imports -- script CommonJS que corre dentro del contenedor de QA (SEED_MODO=dry|crear|limpiar) */
/* Siembra 4 solicitudes `reserva_empresa_auspicio` (stands + auspicios) en QA para que el SGC pruebe el
   vinculo de expedientes (APIs 1 y 2). Imita a `crearAdministrativa`: estadoPago pendiente_pago, contrato
   habilitado, plantilla operador_auspicios, Facturacion con cuotas por monto y stands `reservado`.
   No genera el PDF del contrato ni envia nada al SIE/KBServicios.
   Marca: solicitud.created_ip = 'PRUEBA-SGC-VIN-N'. Los stands eran pre-reservas de la misma empresa;
   `limpiar` los devuelve a `pre_reservado`.
   Uso: node qa.mjs app con SEED_MODO definido (ver README). */
const { Client } = require("pg");
const crypto = require("node:crypto");

const uuid = () => crypto.randomUUID();
const val = (v) => (v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);
async function ins(c, t, f) {
  const k = Object.keys(f);
  await c.query(`insert into public.${t} (${k.map((x) => `"${x}"`).join(",")}) values (${k.map((_, i) => `$${i + 1}`).join(",")})`, k.map((x) => val(f[x])));
}
const cent = (n) => Math.round((n + Number.EPSILON) * 100);
const uni = (c) => c / 100;
const DIA = 864e5;
const fecha = (dias) => new Date(Date.now() + dias * DIA).toISOString().slice(0, 10);
const MARCA = "PRUEBA-SGC-VIN-";
const ACTOR = "admin@iimp.org.pe";
const EVENTO = { tipo: 2, codigo: 19 };
const IGV = 0.18;

/* Catalogo de auspicios del evento 2/19 (KBServicios / SIE): codigo -> [nombre, tipo]. */
const AUSPICIO = {
  1: ["EFECTIVO - AGRADECIMIENTO", "EFECTIVO"],
  2: ["EFECTIVO - COBRE", "EFECTIVO"],
  3: ["EFECTIVO - COLABORADOR", "EFECTIVO"],
  4: ["EFECTIVO - ESPACIOS PUBLICITARIOS", "EFECTIVO"],
  6: ["EFECTIVO - PLATA", "EFECTIVO"],
};

/* n, id fijo (el SGC lo tiene en su guia de pruebas), RUC, moneda, stands (pre-reservas de esa empresa), auspicios [codigo, importe, monedaDigitada], % de cuotas, cuotas pagadas */
const CASOS = [
  { n: 1, id: "43ce57e5-9a7d-419f-9f4f-ec0882c6679f", ruc: "20521817047", moneda: "USD", stands: ["288"], auspicios: [[2, 10000, "USD"]], pcts: [50, 50], pagadas: [] },
  { n: 2, id: "10499f28-896a-4e2d-8c6f-c0b7ef579e24", ruc: "20521817047", moneda: "PEN", stands: ["289", "290"], auspicios: [[4, 35000, "PEN"], [3, 5000, "USD"]], pcts: [100], pagadas: [] },
  { n: 3, id: "d4060e00-ed8a-4c54-b09f-b0b555915535", ruc: "20101148531", moneda: "USD", stands: ["E-06"], auspicios: [[6, 25000, "USD"]], pcts: [40, 60], pagadas: [] },
  { n: 4, id: "1ca4beb8-4306-49d6-8071-beedefd43954", ruc: "20106740004", moneda: "USD", stands: ["679"], auspicios: [[1, 8000, "USD"]], pcts: [50, 50], pagadas: [1] },
];

const limpio = (s) => (typeof s === "string" && s.trim() ? s.trim() : null);

/* Igual que construirDatosFacturacionDeEmpresa (factura a empresa con RUC). */
function datosFacturacion(e) {
  const correoContacto = limpio(e.representante_correo) ?? limpio(e.email_contacto) ?? limpio(e.email_facturacion);
  return {
    contacto: e.representante_legal_nombre ?? null,
    correoContacto,
    datos: {
      tipoComprobante: "factura",
      tipoDocumento: e.tipo_documento,
      numeroDocumento: e.ruc,
      razonSocial: e.razon_social,
      direccion: e.direccion_fiscal ?? null,
      telefono: e.telefono ?? null,
      contacto: e.representante_legal_nombre ?? null,
      email: limpio(e.responsable_pagos_email) ?? limpio(e.email_facturacion) ?? correoContacto ?? "",
      representanteTipoDocumento: e.representante_legal_tipo_documento ?? null,
    },
  };
}

/* Plan por monto (como la reserva de stands y auspicios): cada cuota con su neto (montoNeto) y el total con IGV. */
function armarPlan(caso, preciosUsd, tc) {
  const aPen = caso.moneda === "PEN";
  const standsC = preciosUsd.map((p) => cent(aPen ? p * tc : p));
  const ausC = caso.auspicios.map(([, imp, mon]) => cent(mon === caso.moneda ? imp : mon === "USD" ? imp * tc : imp / tc));
  const netoC = [...standsC, ...ausC].reduce((a, b) => a + b, 0);
  const igvC = Math.round(netoC * IGV);
  const totalC = netoC + igvC;
  let accNeto = 0;
  let accTotal = 0;
  const cuotas = caso.pcts.map((p, j) => {
    const ultima = j === caso.pcts.length - 1;
    const netoCuota = ultima ? netoC - accNeto : Math.round((netoC * p) / 100);
    const montoCuota = ultima ? totalC - accTotal : Math.round(netoCuota * (1 + IGV));
    accNeto += netoCuota;
    accTotal += montoCuota;
    return { numero: j + 1, monto: uni(montoCuota), montoNeto: uni(netoCuota), porcentaje: p, fechaVencimiento: fecha(j === 0 ? 7 : j * 60 + 7) };
  });
  const plan = {
    modalidad: "personalizado", modoCuotas: "monto", moneda: caso.moneda, tipoCambio: aPen ? tc : 1,
    netoLista: uni(netoC), descuentoTipo: "porcentaje", descuentoValor: 0, descuentoPorcentaje: 0, descuentoMonto: 0,
    netoDescontado: uni(netoC), igv: uni(igvC), total: uni(totalC), cuotas,
  };
  return { plan, ausC, totalC };
}

async function limpiar(c) {
  const marcas = CASOS.map((x) => MARCA + x.n);
  const ids = (await c.query("select id from public.solicitud where created_ip = any($1::text[])", [marcas])).rows.map((r) => r.id);
  for (const id of ids) {
    const st = (await c.query("select gess_stand_id from public.solicitud_stand where solicitud_id=$1", [id])).rows.map((r) => r.gess_stand_id);
    await c.query("begin");
    try {
      await c.query("delete from public.sgc_documento where sgc_expediente_id in (select id from public.sgc_expediente where solicitud_id=$1)", [id]);
      await c.query("delete from public.sgc_subsanacion where sgc_expediente_id in (select id from public.sgc_expediente where solicitud_id=$1)", [id]);
      for (const t of ["sgc_subsanacion_intento", "sgc_expediente", "alerta", "revision", "revision_historial", "reevaluacion", "facturacion_programada", "facturacion_solicitud_intento", "facturacion", "solicitud_stand", "solicitud_auspicio", "solicitud_documento"]) {
        await c.query(`delete from public.${t} where solicitud_id=$1`, [id]);
      }
      await c.query("delete from public.solicitud where id=$1", [id]);
      if (st.length) {
        await c.query("update public.gess_stand set estado='pre_reservado', email=null, user_id=null, updated_at=now() where id = any($1::text[]) and estado='reservado'", [st]);
      }
      await c.query("commit");
    } catch (e) {
      await c.query("rollback");
      throw e;
    }
  }
  console.log("limpiadas", ids.length);
}

async function sembrar(c, dry) {
  const ev = (await c.query("select id, tipo_cambio from public.evento where tipo_evento=$1 and codigo_evento=$2 and flg_activo limit 1", [EVENTO.tipo, EVENTO.codigo])).rows[0];
  if (!ev) throw new Error("Evento 2/19 no existe");
  const tc = Number(ev.tipo_cambio) || 3.5;
  const yaHay = (await c.query("select count(*)::int n from public.solicitud where created_ip = any($1::text[])", [CASOS.map((x) => MARCA + x.n)])).rows[0].n;
  if (yaHay > 0) throw new Error(`Ya hay ${yaHay} solicitudes de este lote; ejecuta 'limpiar' antes.`);
  const resumen = [];
  for (const caso of CASOS) {
    const e = (await c.query("select * from public.empresa where ruc=$1 and estado='activa'", [caso.ruc])).rows[0];
    if (!e) throw new Error(`Caso ${caso.n}: empresa ${caso.ruc} no existe o no esta activa`);
    const g = (await c.query("select id, stand_code, medidas, estado, hold_id, pre_reserva_ruc from public.gess_stand where evento_id=$1 and stand_code = any($2::text[]) and flg_activo", [ev.id, caso.stands])).rows;
    if (g.length !== caso.stands.length) throw new Error(`Caso ${caso.n}: stands no encontrados ${caso.stands}`);
    for (const s of g) {
      if (s.estado !== "pre_reservado" || s.pre_reserva_ruc !== caso.ruc || s.hold_id) {
        throw new Error(`Caso ${caso.n}: stand ${s.stand_code} ya no es pre-reserva libre de ${caso.ruc} (${s.estado})`);
      }
    }
    const ordenados = caso.stands.map((cod) => g.find((s) => s.stand_code === cod));
    const precios = ordenados.map((s) => Number(String(s.medidas).replace(/[^0-9.]/g, "")));
    const { plan, ausC, totalC } = armarPlan(caso, precios, tc);
    const { datos, correoContacto } = datosFacturacion(e);
    const id = caso.id;
    const fid = uuid();
    const ahora = new Date();
    resumen.push({
      caso: caso.n, solicitudId: id, codigo: id.slice(0, 8).toUpperCase(), razonSocial: e.razon_social, ruc: e.ruc, moneda: caso.moneda,
      stands: ordenados.map((s, i) => `${s.stand_code} (${precios[i]} USD lista)`),
      auspicios: caso.auspicios.map(([cod, imp, mon], j) => `${cod} ${AUSPICIO[cod][0]} ${imp} ${mon} -> ${uni(ausC[j])} ${caso.moneda}`),
      neto: plan.netoDescontado, igv: plan.igv, total: uni(totalC), cuotas: plan.cuotas.map((q) => `${q.numero}: ${q.monto} (neto ${q.montoNeto}) vence ${q.fechaVencimiento}${caso.pagadas.includes(q.numero) ? " PAGADA" : ""}`),
    });
    if (dry) continue;
    await c.query("begin");
    try {
      await ins(c, "solicitud", {
        id, gess_stand_id: null, user_id: e.representante_user_id, email: correoContacto, tipo: "reserva_empresa_auspicio", tipo_contrato: "operador_auspicios",
        documentos: [], plan_cuotas: plan, moneda: caso.moneda, tipo_cambio: caso.moneda === "PEN" ? tc : 1, datos_facturacion: datos,
        flg_activo: true, estado: null, estado_pago: "pendiente_pago", contrato_habilitado: true,
        created_by: ACTOR, updated_by: ACTOR, created_ip: MARCA + caso.n, created_at: ahora, updated_at: ahora,
      });
      for (const s of ordenados) {
        await ins(c, "solicitud_stand", { id: uuid(), solicitud_id: id, gess_stand_id: s.id });
        await c.query("update public.gess_stand set estado='reservado', email=$2, user_id=$3, hold_id=null, hold_user_id=null, hold_expires_at=null, updated_at=now() where id=$1", [s.id, correoContacto, e.representante_user_id]);
      }
      for (const [j, [cod, imp, mon]] of caso.auspicios.entries()) {
        await ins(c, "solicitud_auspicio", {
          id: uuid(), solicitud_id: id, tipo_evento: EVENTO.tipo, codigo_evento: EVENTO.codigo, cod_auspicio: cod, nombre: AUSPICIO[cod][0], tipo: AUSPICIO[cod][1],
          importe: imp, moneda: mon, importe_contrato: uni(ausC[j]), kbs_estado: "pendiente", flg_activo: true, created_at: ahora, updated_at: ahora,
        });
      }
      await ins(c, "facturacion", {
        id: fid, solicitud_id: id, tipo: "manual", estado: "pendiente", monto_total: uni(totalC), moneda: caso.moneda === "PEN" ? "S/" : "US$",
        modo_pago: caso.pcts.length === 1 ? "completo" : "cuotas", created_by: null, flg_activo: true, created_at: ahora, updated_at: ahora,
      });
      for (const q of plan.cuotas) {
        await ins(c, "facturacion_cuota", {
          id: uuid(), facturacion_id: fid, numero: q.numero, monto: q.monto, fecha_vencimiento: q.fechaVencimiento,
          estado: caso.pagadas.includes(q.numero) ? "pagado" : "pendiente", created_at: ahora,
        });
      }
      await c.query("commit");
    } catch (err) {
      await c.query("rollback");
      throw new Error(`Caso ${caso.n}: ${err.message}`);
    }
  }
  console.log(JSON.stringify(resumen, null, 1));
  console.log(dry ? "DRY RUN (no se escribio nada)" : `creadas ${resumen.length}`);
}

(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const modo = process.env.SEED_MODO || "dry";
  try {
    if (modo === "limpiar") await limpiar(c);
    else await sembrar(c, modo !== "crear");
  } finally {
    await c.end();
  }
})().catch((e) => { console.error("ERROR", e.message); process.exit(1); });
