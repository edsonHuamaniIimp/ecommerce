/* eslint-disable @typescript-eslint/no-require-imports -- script CommonJS que se ejecuta dentro del contenedor de QA (SEED_MODO=dry|crear|limpiar) */
/* Siembra 20 solicitudes `reserva_empresa_auspicio` en QA para probar el envio al SIE desde /dashboard/facturacion-auspicios.
   Marca: solicitud.created_ip = 'PRUEBA-AUS-NN'. Uso: node qa-run.js [limpiar|dry] */
const { Client } = require("pg");
const crypto = require("node:crypto");

const uuid = () => crypto.randomUUID();
const val = (v) => (v !== null && typeof v === "object" && !(v instanceof Date) ? JSON.stringify(v) : v);
async function ins(c, t, f) {
  const k = Object.keys(f);
  await c.query(`insert into public.${t} (${k.map((x) => `"${x}"`).join(",")}) values (${k.map((_, i) => `$${i + 1}`).join(",")})`, k.map((x) => val(f[x])));
}
const cent = (n) => Math.round((n + Number.EPSILON) * 100);
const eur = (c) => c / 100;
const DIA = 864e5;
const fecha = (dias) => new Date(Date.now() + dias * DIA).toISOString().slice(0, 10);
const TC = 3.5;

/* Empresas de facturacion (se clona el snapshot de las reservas de pabellones internacionales ya enviadas a QA). */
const EMP = {
  A: "20102026471", // ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura)
  B: "20100132592", // TOYOTA DEL PERU S A (factura)
  C: "20461180494", // EMBAJADA REAL DE LOS PAISES BAJOS (factura)
  D: "20605432183", // PRODIMIN S.A.C. (factura)
  E: "20614231476", // POSITIVE IMPACT S.A.C. (factura)
  F: "06422025", // GRONDEL, HUGO (boleta, DNI)
  G: "IT02416280390", // DIEMME FILTRATION SRL (boleta, extranjera)
};

/* [n, descripcion, empresa, moneda, stands, auspicios[[nombre,tipo,importe,monedaDigitada]], %cuotas, descuento, extras] */
const CASOS = [
  [1, "Solo stands USD, 1 stand, pago 100 %, sin descuento", "A", "USD", ["846"], [], [100], null],
  [2, "Solo stands USD, 2 stands, 50/50", "B", "USD", ["847", "848"], [], [50, 50], null],
  [3, "Solo stands PEN, 2 stands, 50/50, sin descuento", "C", "PEN", ["849", "850"], [], [50, 50], null],
  [4, "Solo stands USD, 2 stands, 30/30/40, descuento global 10 %", "D", "USD", ["852", "855"], [], [30, 30, 40], { tipo: "global", pct: 10 }],
  [5, "Solo stands USD, 3 stands preferenciales, descuento por stand (2 % / 5 % / 0 %), 20/80", "A", "USD", ["845", "851", "853"], [], [20, 80], { tipo: "por_stand", pcts: [2, 5, 0] }],
  [6, "Solo stands PEN, 1 stand, 100 %, descuento global 5 %", "E", "PEN", ["858"], [], [100], { tipo: "global", pct: 5 }],
  [7, "Solo stands USD, 1 stand, boleta a persona natural (DNI), 100 %", "F", "USD", ["861"], [], [100], null],
  [8, "Solo auspicios USD, 1 auspicio Oro, 50/50", "A", "USD", [], [["Auspicio Oro", "Oro", 25000, "USD"]], [50, 50], null],
  [9, "Solo auspicios PEN, 1 auspicio, 100 %", "B", "PEN", [], [["Auspicio Oro", "Oro", 80000, "PEN"]], [100], null],
  [10, "Solo auspicios USD, 2 auspicios (Plata + Cena de gala), 40/60", "C", "USD", [], [["Auspicio Plata", "Plata", 15000, "USD"], ["Cena de gala", "Evento", 8000, "USD"]], [40, 60], null],
  [11, "Solo auspicios USD, 1 auspicio, descuento global 10 %, 30/30/40", "D", "USD", [], [["Auspicio Plata", "Plata", 30000, "USD"]], [30, 30, 40], { tipo: "global", pct: 10 }],
  [12, "Solo auspicios PEN, 3 auspicios (uno digitado en USD), 50/50", "E", "PEN", [], [["Auspicio Oro", "Oro", 60000, "PEN"], ["Coffee break", "Evento", 12000, "PEN"], ["Lanyard", "Visibilidad", 5000, "USD"]], [50, 50], null],
  [13, "Solo auspicios USD, empresa extranjera (boleta, documento 0), 100 %", "G", "USD", [], [["Auspicio Plata", "Plata", 18000, "USD"]], [100], null],
  [14, "Stands y auspicios USD, 2 stands + 1 auspicio, 50/50, sin descuento", "A", "USD", ["863", "864"], [["Auspicio Oro", "Oro", 25000, "USD"]], [50, 50], null],
  [15, "Stands y auspicios PEN, 2 stands + 2 auspicios, 50/50, sin descuento", "B", "PEN", ["865", "866"], [["Auspicio Plata", "Plata", 40000, "PEN"], ["Coffee break", "Evento", 12000, "PEN"]], [50, 50], null],
  [16, "Stands y auspicios USD, 2 stands + 1 auspicio, descuento global 10 %, 20/30/50", "C", "USD", ["867", "868"], [["Auspicio Oro", "Oro", 25000, "USD"]], [20, 30, 50], { tipo: "global", pct: 10 }],
  [17, "Stands y auspicios USD, 3 stands preferenciales con descuento por stand + 2 auspicios, 50/50", "D", "USD", ["854", "856", "857"], [["Auspicio Plata", "Plata", 20000, "USD"], ["Cena de gala", "Evento", 10000, "USD"]], [50, 50], { tipo: "por_stand", pcts: [3, 0, 8] }],
  [18, "Stands y auspicios PEN, 2 stands + 1 auspicio, descuento global 8 %, 100 %", "E", "PEN", ["859", "860"], [["Auspicio Oro", "Oro", 90000, "PEN"]], [100], { tipo: "global", pct: 8 }],
  [19, "Ejemplo exhibidores = auspicios (50 % / 50 % por concepto) y cuota 2 ya habilitada (vence en 10 dias)", "A", "USD", ["826"], [["Auspicio Plata", "Plata", 7290, "USD"]], [50, 50], null, { cuota2Dias: 10 }],
  [20, "Stands y auspicios USD, 2 stands + 1 auspicio, empresa extranjera (boleta), 50/50", "G", "USD", ["828", "829"], [["Auspicio Plata", "Plata", 15000, "USD"]], [50, 50], null],
];

/* Tipos de auspicio del SIE (mismo catalogo que KBServicios) para el evento 2/19: nombre usado en los casos -> [codigo, nombre, tipo]. */
const TIPO_SIE = {
  "Auspicio Oro": [5, "EFECTIVO - ORO", "EFECTIVO"],
  "Auspicio Plata": [6, "EFECTIVO - PLATA", "EFECTIVO"],
  "Cena de gala": [9, "EFECTIVO - SOCIO ESTRATÉGICO", "EFECTIVO"],
  "Coffee break": [3, "EFECTIVO - COLABORADOR", "EFECTIVO"],
  "Lanyard": [2, "EFECTIVO - COBRE", "EFECTIVO"],
};

function armarPlan(caso, precios, codigos, ids) {
  const [, , , moneda, , auspicios, pcts, desc] = caso;
  const aPen = moneda === "PEN";
  const standsC = precios.map((p) => cent(aPen ? p * TC : p));
  const ausC = auspicios.map(([, , imp, mon]) => cent(mon === moneda ? imp : mon === "USD" && aPen ? imp * TC : imp / TC));
  const listaC = standsC.reduce((a, b) => a + b, 0) + ausC.reduce((a, b) => a + b, 0);
  let baseC = listaC, descC = 0, descuentosPorStand;
  let tipo = "porcentaje", valor = 0;
  if (desc && desc.tipo === "global") {
    descC = Math.round((listaC * desc.pct) / 100);
    baseC = listaC - descC; valor = desc.pct;
  } else if (desc && desc.tipo === "por_stand") {
    tipo = "por_stand";
    descuentosPorStand = standsC.map((pc, i) => {
      const d = Math.round((pc * desc.pcts[i]) / 100);
      return { standId: ids[i], standCode: codigos[i], precio: eur(pc), tipo: "porcentaje", valor: desc.pcts[i], porcentaje: desc.pcts[i], descuentoMonto: eur(d), neto: eur(pc - d) };
    });
    descC = descuentosPorStand.reduce((t, d) => t + cent(d.descuentoMonto), 0);
    baseC = listaC - descC;
  }
  const igvC = Math.round(baseC * 0.18);
  const totalC = baseC + igvC;
  let acum = 0;
  const cuotas = pcts.map((p, j) => {
    const m = j === pcts.length - 1 ? totalC - acum : Math.round((totalC * p) / 100);
    acum += m;
    return { numero: j + 1, monto: eur(m), porcentaje: p, fechaVencimiento: fecha(j === 0 ? 7 : j * 30 + 7) };
  });
  const plan = {
    modalidad: "personalizado", moneda, tipoCambio: aPen ? TC : 1,
    netoLista: eur(listaC), descuentoTipo: tipo, descuentoValor: valor, descuentoPorcentaje: valor,
    descuentoMonto: eur(descC), netoDescontado: eur(baseC), igv: eur(igvC), total: eur(totalC), cuotas,
    ...(descuentosPorStand ? { descuentosPorStand } : {}),
  };
  return { plan, ausC, totalC };
}

async function limpiar(c) {
  const ids = (await c.query("select id from solicitud where created_ip like 'PRUEBA-AUS-%'")).rows.map((r) => r.id);
  for (const id of ids) {
    const st = (await c.query("select gess_stand_id from solicitud_stand where solicitud_id=$1", [id])).rows.map((r) => r.gess_stand_id);
    await c.query("delete from facturacion where solicitud_id=$1", [id]);
    for (const t of ["alerta", "solicitud_stand", "solicitud_auspicio"]) await c.query(`delete from ${t} where solicitud_id=$1`, [id]).catch(() => {});
    await c.query("delete from solicitud where id=$1", [id]);
    if (st.length) await c.query("update gess_stand set estado='disponible', empresa=null where id = any($1::text[]) and empresa like 'PRUEBA-AUS%'", [st]).catch(() => {});
  }
  console.log("limpiadas", ids.length);
}

async function sembrar(c, dry) {
  const ev = (await c.query("select id from evento where tipo_evento=2 and codigo_evento=19 limit 1")).rows[0];
  if (!ev) throw new Error("Evento 2/19 no existe");
  const yaHay = (await c.query("select count(*)::int n from solicitud where created_ip like 'PRUEBA-AUS-%'")).rows[0].n;
  if (yaHay > 0) throw new Error(`Ya hay ${yaHay} casos sembrados; ejecuta 'limpiar' antes.`);
  const plantillas = {};
  for (const [k, doc] of Object.entries(EMP)) {
    const r = (await c.query("select * from solicitud where tipo='reserva_empresa' and flg_activo and datos_facturacion->>'numeroDocumento'=$1 order by created_at desc limit 1", [doc])).rows[0];
    if (!r) throw new Error(`Sin plantilla para ${k} (${doc})`);
    plantillas[k] = r;
  }
  const resumen = [];
  for (const caso of CASOS) {
    const [n, descripcion, emp, moneda, codigos, auspicios, pcts] = caso;
    const nn = String(n).padStart(2, "0");
    const g = codigos.length ? (await c.query("select g.id, g.stand_code, g.medidas, g.estado from gess_stand g where g.evento_id=$1 and g.stand_code = any($2::text[]) and g.flg_activo", [ev.id, codigos])).rows : [];
    if (g.length !== codigos.length) throw new Error(`Caso ${n}: stands no encontrados ${codigos}`);
    for (const s of g) if (s.estado !== "disponible") throw new Error(`Caso ${n}: stand ${s.stand_code} no esta disponible (${s.estado})`);
    const precios = codigos.map((cod) => Number(String(g.find((s) => s.stand_code === cod).medidas).replace(/[^0-9.]/g, "")));
    const { plan, ausC, totalC } = armarPlan(caso, precios, codigos, codigos.map((cod) => g.find((s) => s.stand_code === cod).id));
    const t = plantillas[emp];
    const id = uuid();
    const dfa = { ...t.datos_facturacion, email: "correo@correo.com" };
    const fila = {
      ...t, id, tipo: "reserva_empresa_auspicio", gess_stand_id: null, estado: null, documentos: [],
      moneda, tipo_cambio: moneda === "PEN" ? TC : 1, plan_cuotas: plan, datos_facturacion: dfa,
      iimp_contrato: null, iimp_cuenta_corriente: null, iimp_cliente_codigo: null, iimp_reserva: null, iimp_reserva_at: null,
      requisitos_facturacion: null, created_at: new Date(), updated_at: new Date(), created_ip: `PRUEBA-AUS-${nn}`,
    };
    const fid = uuid();
    resumen.push({ n, descripcion, id, empresa: dfa.razonSocial, comprobante: dfa.tipoComprobante, moneda, stands: codigos, auspicios: auspicios.map((a) => TIPO_SIE[a[0]][0] + " " + TIPO_SIE[a[0]][1] + " " + a[2] + a[3]), total: eur(totalC), cuotas: plan.cuotas.map((q) => `${q.porcentaje}%=${q.monto}`) });
    if (dry) continue;
    await c.query("begin");
    try {
      await ins(c, "solicitud", fila);
      for (const s of g) {
        await ins(c, "solicitud_stand", { id: uuid(), solicitud_id: id, gess_stand_id: s.id });
        await c.query("update gess_stand set estado='reservado', empresa=$2 where id=$1", [s.id, `PRUEBA-AUS-${nn} ${dfa.razonSocial}`.slice(0, 100)]);
      }
      for (const [j, a] of auspicios.entries()) {
        await ins(c, "solicitud_auspicio", {
          id: uuid(), solicitud_id: id, tipo_evento: 2, codigo_evento: 19, cod_auspicio: TIPO_SIE[a[0]][0], nombre: TIPO_SIE[a[0]][1], tipo: TIPO_SIE[a[0]][2],
          importe: a[2], moneda: a[3], importe_contrato: eur(ausC[j]), kbs_estado: "pendiente", updated_at: new Date(),
        });
      }
      await ins(c, "facturacion", {
        id: fid, solicitud_id: id, tipo: "manual", estado: "pendiente", monto_total: eur(totalC), moneda: moneda === "PEN" ? "S/" : "US$",
        modo_pago: pcts.length === 1 ? "completo" : "cuotas", created_by: t.created_by, flg_activo: true, created_at: new Date(), updated_at: new Date(),
      });
      for (const q of plan.cuotas) {
        const dias = caso[8] && caso[8].cuota2Dias && q.numero === 2 ? caso[8].cuota2Dias : null;
        await ins(c, "facturacion_cuota", { id: uuid(), facturacion_id: fid, numero: q.numero, monto: q.monto, fecha_vencimiento: dias ? fecha(dias) : q.fechaVencimiento, estado: "pendiente", created_at: new Date() });
      }
      await c.query("commit");
    } catch (e) {
      await c.query("rollback");
      throw new Error(`Caso ${n}: ${e.message}`);
    }
  }
  console.log(JSON.stringify(resumen, null, 1));
  console.log(dry ? "DRY RUN (no se escribio nada)" : `creados ${resumen.length}`);
}

(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const modo = process.env.SEED_MODO || "dry";
  if (modo === "limpiar") await limpiar(c);
  else await sembrar(c, modo !== "crear");
  await c.end();
})().catch((e) => { console.error("ERROR", e.message); process.exit(1); });
