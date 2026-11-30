// Verifica en la BD de QA que lo que subio el cliente en completar.mjs cubre cada observacion
// abierta del SGC (lo que el reenvio enviaria). Solo lectura.
// Uso: E2E_OUT=dir node verificar-bd.mjs
import fs from "node:fs";
import { sql } from "./qa.mjs";
const OUT = process.env.E2E_OUT ?? "capturas/completar";
const consulta = (pref) => `select coalesce(json_agg(t), '[]') from (
  select substring(s.datos_facturacion->>'razonSocial' from 'E2E-OBS-S[0-9]+') razon, e.lifecycle_status,
    (select coalesce(json_agg(json_build_object('observationId', o->>'observationId', 'title', left(o->>'title', 40), 'category', o->>'category', 'status', o->>'status', 'requiresDocumentChange', (o->>'requiresDocumentChange')::boolean,
       'pieces', (select json_agg(json_build_object('id', p->>'id', 'title', left(p->>'title', 30), 'acceptedDocumentId', p->>'acceptedDocumentId')) from jsonb_array_elements(coalesce(o->'pieces','[]'::jsonb)) p))), '[]')
     from jsonb_array_elements(coalesce(e.observaciones,'[]'::jsonb)) o) observaciones,
    (select coalesce(json_agg(json_build_object('cat', d.categoria, 'req', d.requisito, 'obs', d.sgc_observation_id, 'pieza', d.sgc_piece_id,
       'estado', d.estado, 'cliente', d.user_id = s.user_id) order by d.created_at), '[]')
     from public.solicitud_documento d where d.solicitud_id = s.id and d.created_at > s.updated_at - interval '1 day' and d.created_at > now() - interval '6 hours') docs
  from public.solicitud s join public.sgc_expediente e on e.solicitud_id = s.id
  where s.datos_facturacion->>'razonSocial' like 'E2E-OBS-${pref}%' and s.datos_facturacion->>'razonSocial' ~ '^E2E-OBS-${pref}[0-9] ') t;`;
const filas = [];
for (const pref of ["S0", "S1", "S2", "S3", "S4"]) filas.push(...JSON.parse((await sql(consulta(pref))).trim()));
const salida = [];
for (const f of filas) {
  const id = /E2E-OBS-(S\d+)/.exec(f.razon)?.[1];
  const abiertas = (f.observaciones ?? []).filter((o) => o.status !== "resolved" && o.requiresDocumentChange !== false);
  const nuevos = f.docs.filter((d) => d.cliente && d.estado === "activo");
  const cobertura = abiertas.map((o) => {
    const esContrato = o.category === "contract";
    if (esContrato) return { obs: o.title, tipo: "contrato", cubierta: nuevos.some((d) => d.cat === "contrato_firmado") };
    if (o.pieces?.length) {
      const faltan = o.pieces.filter((p) => !p.acceptedDocumentId && !nuevos.some((d) => d.pieza === p.id));
      return { obs: o.title, tipo: `grupo ${o.pieces.length}`, cubierta: faltan.length === 0, faltan: faltan.map((p) => p.title) };
    }
    return { obs: o.title, tipo: "anexo", cubierta: nuevos.some((d) => d.cat === "anexo" && d.obs === o.observationId) };
  });
  salida.push({ id, sgc: f.lifecycle_status, abiertas: abiertas.length, nuevos: nuevos.map((d) => `${d.cat}${d.req ? ":" + d.req : ""}${d.obs ? " obs" : ""}${d.pieza ? " pieza" : ""}`), cobertura });
}
salida.sort((a, b) => a.id.localeCompare(b.id, "es", { numeric: true }));
fs.writeFileSync(`${OUT}/verificar-bd.json`, JSON.stringify(salida, null, 1));
for (const s of salida) {
  const sin = s.cobertura.filter((c) => !c.cubierta);
  console.log(`${s.id} sgc=${s.sgc} abiertas=${s.abiertas} nuevos=[${s.nuevos.join(", ")}] ${sin.length ? "SIN CUBRIR: " + JSON.stringify(sin) : "ok"}`);
}
