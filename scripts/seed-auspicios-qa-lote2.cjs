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
  [21, "Solo stands USD, 1 stand, 100 %, sin descuento", "A", "USD", ["830"], [], [100], null],
  [22, "Solo stands PEN, 1 stand, 50/50, sin descuento", "B", "PEN", ["831"], [], [50, 50], null],
  [23, "Solo stands USD, 2 stands, descuento global 15 %, 20/80", "C", "USD", ["832", "833"], [], [20, 80], { tipo: "global", pct: 15 }],
  [24, "Solo stands USD, 1 stand (25 m2), descuento por stand 5 %, 30/70", "D", "USD", ["E-105"], [], [30, 70], { tipo: "por_stand", pcts: [5] }],
  [25, "Solo stands PEN, 1 stand preferencial, descuento global 10 %, 100 %", "E", "PEN", ["862"], [], [100], { tipo: "global", pct: 10 }],
  [26, "Solo auspicios USD, 1 auspicio (AGRADECIMIENTO), 100 %", "A", "USD", [], [["EFECTIVO - AGRADECIMIENTO", "", 12000, "USD"]], [100], null],
  [27, "Solo auspicios PEN, 1 auspicio (ESPACIOS PUBLICITARIOS), 50/50", "B", "PEN", [], [["EFECTIVO - ESPACIOS PUBLICITARIOS", "", 30000, "PEN"]], [50, 50], null],
  [28, "Solo auspicios USD, 2 auspicios (COBRE + COLABORADOR), descuento global 5 %, 40/60", "C", "USD", [], [["EFECTIVO - COBRE", "", 9000, "USD"], ["EFECTIVO - COLABORADOR", "", 6000, "USD"]], [40, 60], { tipo: "global", pct: 5 }],
  [29, "Solo auspicios USD, 1 auspicio (AGRADECIMIENTO), 20/30/50", "D", "USD", [], [["EFECTIVO - AGRADECIMIENTO", "", 20000, "USD"]], [20, 30, 50], null],
  [30, "Solo auspicios PEN, 2 auspicios (PLATA + COBRE), descuento global 8 %, 100 %", "E", "PEN", [], [["EFECTIVO - PLATA", "", 70000, "PEN"], ["EFECTIVO - COBRE", "", 8000, "PEN"]], [100], { tipo: "global", pct: 8 }],
  [31, "Solo auspicios USD, empresa extranjera (boleta), 1 auspicio (COBRE), 100 %", "G", "USD", [], [["EFECTIVO - COBRE", "", 11000, "USD"]], [100], null],
  [32, "Solo auspicios USD, 2 auspicios (PREMIO CONCURSO ESCOLAR + PROGRAMA ACADEMICO), 50/50", "A", "USD", [], [["EFECTIVO - PREMIO CONCURSO ESCOLAR", "", 5000, "USD"], ["EFECTIVO - PROGRAMA ACADÉMICO", "", 7000, "USD"]], [50, 50], null],
  [33, "Solo auspicios USD, 2 auspicios (AGRADECIMIENTO + COBRE), 30/70", "B", "USD", [], [["EFECTIVO - AGRADECIMIENTO", "", 15000, "USD"], ["EFECTIVO - COBRE", "", 10000, "USD"]], [30, 70], null],
  [34, "Solo auspicios PEN, 1 auspicio (COLABORADOR) digitado en USD, 100 %", "D", "PEN", [], [["EFECTIVO - COLABORADOR", "", 8000, "USD"]], [100], null],
  [35, "Stands y auspicios USD, 1 stand + 1 auspicio (ESPACIOS PUBLICITARIOS), 50/50", "C", "USD", ["834"], [["EFECTIVO - ESPACIOS PUBLICITARIOS", "", 10000, "USD"]], [50, 50], null],
  [36, "Stands y auspicios PEN, 1 stand (25 m2) + 1 auspicio (COLABORADOR), descuento global 10 %, 50/50", "E", "PEN", ["E-106"], [["EFECTIVO - COLABORADOR", "", 30000, "PEN"]], [50, 50], { tipo: "global", pct: 10 }],
  [37, "Stands y auspicios USD, 2 stands con descuento por stand (4 % / 0 %) + 1 auspicio (ESPACIOS PUBLICITARIOS), 50/50", "D", "USD", ["108-A", "237-A"], [["EFECTIVO - ESPACIOS PUBLICITARIOS", "", 15000, "USD"]], [50, 50], { tipo: "por_stand", pcts: [4, 0] }],
  [38, "Stands y auspicios USD, empresa extranjera (boleta), 1 stand (25 m2) + 1 auspicio (COLABORADOR), 50/50", "G", "USD", ["E-83"], [["EFECTIVO - COLABORADOR", "", 9000, "USD"]], [50, 50], null],
  [39, "Stands y auspicios USD, 2 stands (25 m2) + 1 auspicio (SOCIO ESTRATEGICO), descuento global 12 %, 20/30/50", "B", "USD", ["E-84", "E-85"], [["EFECTIVO - SOCIO ESTRATÉGICO", "", 20000, "USD"]], [20, 30, 50], { tipo: "global", pct: 12 }],
  [40, "Stands y auspicios PEN, 1 stand (25 m2) + 1 auspicio (COBRE), 100 %", "A", "PEN", ["E-86"], [["EFECTIVO - COBRE", "", 18000, "PEN"]], [100], null],
];

/* Tipos de auspicio del SIE (mismo catalogo que KBServicios) para el evento 2/19: nombre usado en los casos -> [codigo, nombre, tipo]. */
const TIPO_SIE = {
  "EFECTIVO - AGRADECIMIENTO": [1, "EFECTIVO - AGRADECIMIENTO", "EFECTIVO"],
  "EFECTIVO - COBRE": [2, "EFECTIVO - COBRE", "EFECTIVO"],
  "EFECTIVO - COLABORADOR": [3, "EFECTIVO - COLABORADOR", "EFECTIVO"],
  "EFECTIVO - ESPACIOS PUBLICITARIOS": [4, "EFECTIVO - ESPACIOS PUBLICITARIOS", "EFECTIVO"],
  "EFECTIVO - ORO": [5, "EFECTIVO - ORO", "EFECTIVO"],
  "EFECTIVO - PLATA": [6, "EFECTIVO - PLATA", "EFECTIVO"],
  "EFECTIVO - PREMIO CONCURSO ESCOLAR": [7, "EFECTIVO - PREMIO CONCURSO ESCOLAR", "EFECTIVO"],
  "EFECTIVO - PROGRAMA ACADÉMICO": [8, "EFECTIVO - PROGRAMA ACADÉMICO", "EFECTIVO"],
  "EFECTIVO - SOCIO ESTRATÉGICO": [9, "EFECTIVO - SOCIO ESTRATÉGICO", "EFECTIVO"],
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
  const ids = (await c.query("select id from solicitud where created_ip = any($1::text[])", [CASOS.map((x) => "PRUEBA-AUS-" + String(x[0]).padStart(2, "0"))])).rows.map((r) => r.id);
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
  const nums = CASOS.map((c) => "PRUEBA-AUS-" + String(c[0]).padStart(2, "0"));
  const yaHay = (await c.query("select count(*)::int n from solicitud where created_ip = any($1::text[])", [nums])).rows[0].n;
  if (yaHay > 0) throw new Error(`Ya hay ${yaHay} casos de este lote; ejecuta 'limpiar' antes.`);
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
