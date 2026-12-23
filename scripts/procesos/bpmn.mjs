/**
 * Genera el BPMN 2.0 (modelo + diagrama) de un proceso para Bizagi, bpmn.io o Camunda.
 * Uso: node scripts/procesos/bpmn.mjs scripts/procesos/<proceso>.mjs   (escribe docs/09-procesos/<proceso>.bpmn)
 *
 * Cada proceso exporta:
 *  - carriles: [id, nombre, y, alto]
 *  - nodos:    [tipo, id, nombre, centroX, centroY, carril, documentacion?, opciones?]
 *              opciones: { reloj: true } o { mensaje: true } en eventos; { sobre: "Tarea" } en boundaryEvent
 *  - flujos:   [id, "Origen.lado", "Destino.lado", nombre?, puntosIntermedios?, [x, y, ancho] de la etiqueta?]  (lados: i, d, a, b)
 *              sin puntos ni etiqueta, el generador los calcula
 *  - externos: [id, nombre, y, alto]  otros participantes, sin detalle por dentro
 *  - mensajes: [id, "Origen.lado", "Destino.lado", nombre?, x?]  entre un nodo y un externo (el externo se escribe solo con su id)
 *  - notas:    [{ id, x, y, w, h, texto }]   - etiquetas: { idDecision: [x, y, ancho, alto] }
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const definicion = process.argv[2];
if (!definicion) throw new Error("Falta la ruta del proceso");
const P = await import(pathToFileURL(path.resolve(definicion)).href);
const { carriles, nodos, flujos, notas = [], etiquetas = {}, externos = [], mensajes = [] } = P;
const salida = `docs/09-procesos/${path.basename(definicion, ".mjs")}.bpmn`;
const X0 = 160;
const ANCHO = P.ancho;

const TAM = { startEvent: [36, 36], endEvent: [36, 36], boundaryEvent: [36, 36], intermediateCatchEvent: [36, 36], exclusiveGateway: [50, 50], parallelGateway: [50, 50], userTask: [130, 94], serviceTask: [130, 94], subProcess: [130, 80] };
const N = Object.fromEntries(nodos.map((n) => [n[1], n]));
const caja = (id) => { const n = N[id]; const [w, h] = TAM[n[0]]; return { x: n[3] - w / 2, y: n[4] - h / 2, w, h, cx: n[3], cy: n[4] }; };
const lado = (id, l) => { const c = caja(id); return { i: [c.x, c.cy], d: [c.x + c.w, c.cy], a: [c.cx, c.y], b: [c.cx, c.y + c.h] }[l]; };

/** Puntos de un flujo: los indicados o, si no hay, una ruta en angulo recto segun los lados. */
const puntos = (f) => {
  const [o, lo] = f[1].split("."), [t, lt] = f[2].split(".");
  const p = lado(o, lo), q = lado(t, lt);
  if (f[4]?.length || p[0] === q[0] || p[1] === q[1]) return [p, ...(f[4] ?? []), q];
  const h = (l) => l === "i" || l === "d";
  if (h(lo) && !h(lt)) return [p, [q[0], p[1]], q];
  if (!h(lo) && h(lt)) return [p, [p[0], q[1]], q];
  if (h(lo)) { const x = lo === lt ? (lo === "d" ? Math.max(p[0], q[0]) + 22 : Math.min(p[0], q[0]) - 22) : Math.round((p[0] + q[0]) / 2); return [p, [x, p[1]], [x, q[1]], q]; }
  const y = lo === lt ? (lo === "b" ? Math.max(p[1], q[1]) + 22 : Math.min(p[1], q[1]) - 22) : Math.round((p[1] + q[1]) / 2);
  return [p, [p[0], y], [q[0], y], q];
};
/** Etiqueta de un flujo, junto a su salida. */
const letrero = (f) => {
  if (f[5]) return f[5];
  const [p, q] = puntos(f), w = Math.max(16, f[3].length * (f[3] === f[3].toUpperCase() ? 9 : 6.2));
  if (p[1] === q[1]) return q[0] > p[0] ? [p[0] + 6, p[1] - 18, w] : [p[0] - 6 - w, p[1] - 18, w];
  return [p[0] + 7, q[1] > p[1] ? p[1] + 6 : p[1] - 20, w];
};
/** Pregunta de una decision: arriba o abajo, donde no haya flujos. */
const pregunta = (id) => {
  if (etiquetas[id]) return etiquetas[id];
  const c = caja(id), usa = (l) => flujos.some((f) => f[1] === `${id}.${l}` || f[2] === `${id}.${l}`);
  if (!usa("a")) return [c.cx - 55, c.y - 32, 110, 28];
  if (!usa("b")) return [c.cx - 55, c.y + c.h + 5, 110, 28];
  return [c.cx - 112, c.y - 22, 100, 28];
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const alto = carriles.reduce((t, c) => t + c[3], 0);
const de = (f) => f[1].split("."), a = (f) => f[2].split(".");
const L = [];
L.push('<?xml version="1.0" encoding="UTF-8"?>');
L.push(`<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="Definiciones_${P.id}" targetNamespace="https://iimp.org.pe/procesos/contratos-stands">`);
L.push('  <bpmn:collaboration id="Colaboracion_1">');
L.push(`    <bpmn:participant id="Participante_1" name="${esc(P.nombre)}" processRef="Proceso_${P.id}" />`);
for (const [id, nombre] of externos) L.push(`    <bpmn:participant id="${id}" name="${esc(nombre)}" />`);
for (const m of mensajes) L.push(`    <bpmn:messageFlow id="${m[0]}"${m[3] ? ` name="${esc(m[3])}"` : ""} sourceRef="${m[1].split(".")[0]}" targetRef="${m[2].split(".")[0]}" />`);
L.push('  </bpmn:collaboration>');
L.push(`  <bpmn:process id="Proceso_${P.id}" name="${esc(P.nombre)}" isExecutable="false">`);
L.push('    <bpmn:laneSet id="Carriles_1">');
for (const [id, nombre] of carriles) {
  L.push(`      <bpmn:lane id="${id}" name="${esc(nombre)}">`);
  for (const n of nodos.filter((x) => x[5] === id)) L.push(`        <bpmn:flowNodeRef>${n[1]}</bpmn:flowNodeRef>`);
  L.push("      </bpmn:lane>");
}
L.push("    </bpmn:laneSet>");
for (const [tipo, id, nombre, , , , doc, op = {}] of nodos) {
  L.push(`    <bpmn:${tipo} id="${id}" name="${esc(nombre)}"${op.sobre ? ` attachedToRef="${op.sobre}"` : ""}>`);
  if (doc) L.push(`      <bpmn:documentation>${esc(doc)}</bpmn:documentation>`);
  for (const f of flujos.filter((x) => a(x)[0] === id)) L.push(`      <bpmn:incoming>${f[0]}</bpmn:incoming>`);
  for (const f of flujos.filter((x) => de(x)[0] === id)) L.push(`      <bpmn:outgoing>${f[0]}</bpmn:outgoing>`);
  if (op.reloj) L.push(`      <bpmn:timerEventDefinition id="${id}_reloj" />`);
  if (op.mensaje) L.push(`      <bpmn:messageEventDefinition id="${id}_mensaje" />`);
  L.push(`    </bpmn:${tipo}>`);
}
for (const f of flujos) L.push(`    <bpmn:sequenceFlow id="${f[0]}"${f[3] ? ` name="${esc(f[3])}"` : ""} sourceRef="${de(f)[0]}" targetRef="${a(f)[0]}" />`);
for (const n of notas) L.push(`    <bpmn:textAnnotation id="${n.id}"><bpmn:text>${esc(n.texto)}</bpmn:text></bpmn:textAnnotation>`);
L.push("  </bpmn:process>");
L.push(`  <bpmndi:BPMNDiagram id="Diagrama_1" name="${esc(P.nombre)}">`);
L.push('    <bpmndi:BPMNPlane id="Plano_1" bpmnElement="Colaboracion_1">');
const forma = (id, x, y, w, h, extra = "", dentro = "") => L.push(`      <bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}"${extra}><dc:Bounds x="${x}" y="${y}" width="${w}" height="${h}" />${dentro}</bpmndi:BPMNShape>`);
const etiqueta = (x, y, w, h = 14) => `<bpmndi:BPMNLabel><dc:Bounds x="${x}" y="${y}" width="${w}" height="${h}" /></bpmndi:BPMNLabel>`;
forma("Participante_1", X0, carriles[0][2], ANCHO, alto, ' isHorizontal="true"');
for (const [id, , y, h] of carriles) forma(id, X0 + 30, y, ANCHO - 30, h, ' isHorizontal="true"');
for (const [tipo, id] of nodos) {
  const c = caja(id);
  let extra = "", dentro = "";
  if (tipo === "exclusiveGateway") {
    extra = ' isMarkerVisible="true"';
    dentro = etiqueta(...pregunta(id));
  }
  if (tipo === "startEvent" || tipo === "endEvent" || tipo === "intermediateCatchEvent") dentro = etiqueta(...(etiquetas[id] ?? [c.cx - 45, c.y + c.h + 5, 90, 27]));
  if (tipo === "boundaryEvent") dentro = etiqueta(...(etiquetas[id] ?? [c.x + c.w + 3, c.y + 16, 80, 27]));
  if (tipo === "subProcess") extra = ' isExpanded="false"';
  forma(id, c.x, c.y, c.w, c.h, extra, dentro);
}
for (const n of notas) forma(n.id, n.x, n.y, n.w, n.h);
for (const [id, , y, h] of externos) forma(id, X0, y, ANCHO, h, ' isHorizontal="true"');
const linea = (id, p, l) => L.push(`      <bpmndi:BPMNEdge id="${id}_di" bpmnElement="${id}">${p.map(([x, y]) => `<di:waypoint x="${x}" y="${y}" />`).join("")}${l ?? ""}</bpmndi:BPMNEdge>`);
const EXT = Object.fromEntries(externos.map((e) => [e[0], e]));
for (const [id, o, t, nombre, x] of mensajes) {
  const extremo = (e, otro) => { const [n, l] = e.split("."); if (!EXT[n]) return x ? [x, lado(n, l)[1]] : lado(n, l); const [m, k] = otro.split("."), q = lado(m, k); return [x ?? q[0], EXT[n][2] > q[1] ? EXT[n][2] : EXT[n][2] + EXT[n][3]]; };
  const p = [extremo(o, t), extremo(t, o)];
  linea(id, p, nombre ? etiqueta(p[0][0] + 6, Math.round((p[0][1] + p[1][1]) / 2) - 8, Math.min(120, nombre.length * 6.2), nombre.length > 19 ? 28 : 14) : "");
}
for (const f of flujos) {
  linea(f[0], puntos(f), f[3] ? etiqueta(...letrero(f)) : "");
}
L.push("    </bpmndi:BPMNPlane>");
L.push("  </bpmndi:BPMNDiagram>");
L.push("</bpmn:definitions>");
fs.writeFileSync(salida, L.join("\n") + "\n", "utf8");

/* Autocontrol: todo nodo conectado y ningun tramo diagonal. */
const problemas = [];
for (const [tipo, id] of nodos) {
  if (tipo !== "startEvent" && tipo !== "boundaryEvent" && !flujos.some((f) => a(f)[0] === id)) problemas.push(`${id} sin entrada`);
  if (tipo !== "endEvent" && !flujos.some((f) => de(f)[0] === id)) problemas.push(`${id} sin salida`);
  const c = caja(id), l = carriles.find((x) => x[0] === N[id][5]);
  if (!l) { problemas.push(`${id} sin carril`); continue; }
  if (c.y < l[2] || c.y + c.h > l[2] + l[3]) problemas.push(`${id} se sale de su carril`);
}
for (const f of flujos) {
  const p = puntos(f);
  for (let i = 1; i < p.length; i++) if (p[i][0] !== p[i - 1][0] && p[i][1] !== p[i - 1][1]) problemas.push(`${f[0]} tiene un tramo diagonal`);
}
/* Ningun flujo pasa por encima de otro elemento. */
for (const f of flujos) {
  const p = puntos(f);
  for (const [, idNodo] of nodos) {
    if (idNodo === de(f)[0] || idNodo === a(f)[0] || N[de(f)[0]][7]?.sobre === idNodo) continue;
    const c = caja(idNodo);
    for (let i = 1; i < p.length; i++) {
      const [x1, x2] = [p[i - 1][0], p[i][0]].sort((x, y) => x - y), [y1, y2] = [p[i - 1][1], p[i][1]].sort((x, y) => x - y);
      if (x1 < c.x + c.w && x2 > c.x && y1 < c.y + c.h && y2 > c.y) problemas.push(`${f[0]} pasa por encima de ${idNodo}`);
    }
  }
}
if (problemas.length) throw new Error(problemas.join("\n"));
console.log(`ok: ${nodos.length} elementos, ${flujos.length} flujos -> ${salida}`);
