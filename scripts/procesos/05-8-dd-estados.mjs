/** Estados del expediente de debida diligencia. Se dibuja con scripts/procesos/dibujar-lamina.mjs. */
import { caja, flecha, lamina } from "./estados.mjs";

export const ancho = 1760;
export const alto = 960;

const W = 230, H = 96;
/* id: [x, y, nombre, quien actua, color] */
const ESTADOS = {
  borrador: [50, 390, "Borrador", "Actúa la empresa", "gris"],
  recibida: [400, 390, "Documentación recibida", "Actúa SIG", "azul"],
  revision: [780, 390, "En revisión", "Actúan SIG y Comunicaciones", "azul"],
  observada: [780, 130, "Observada por SIG", "Actúa la empresa, con plazo", "ambar"],
  legal: [780, 660, "En revisión legal", "Actúan Legal y Gerencia", "azul"],
  reforzada: [400, 660, "Observada por Legal", "Actúa la empresa, sin plazo", "ambar"],
  apto: [1190, 390, "APTO", "Vigente por 6 meses", "verde"],
  sinresp: [1190, 130, "SIN RESPUESTA", "Cerrada", "rojo"],
  noapto: [1190, 660, "NO APTO", "Cerrada", "rojo"],
  nueva: [1500, 390, "Nueva DD", "Empieza de cero", "gris"],
};
const FLECHAS = [
  flecha([[280, 438], [396, 438]], [338, 402, "La empresa", "envía"]),
  flecha([[630, 438], [776, 438]], [703, 402, "SIG empieza", "a trabajar"]),
  flecha([[515, 390], [515, 178], [776, 178]], [645, 166, "SIG observa"]),
  flecha([[850, 390], [850, 230]], [840, 306, "SIG observa"], { ancla: "end" }),
  flecha([[940, 226], [940, 386]], [952, 296, "La empresa", "corrige"], { ancla: "start" }),
  flecha([[850, 486], [850, 656]], [840, 578, "SIG deriva"], { ancla: "end" }),
  flecha([[940, 660], [940, 490]], [952, 556, "No requiere DD reforzada", "o conforme"], { ancla: "start" }),
  flecha([[780, 690], [634, 690]], [707, 680, "Pide más datos"]),
  flecha([[630, 726], [776, 726]], [703, 748, "Responde"]),
  flecha([[1010, 438], [1186, 438]], [1098, 426, "SIG concluye APTO"]),
  flecha([[1010, 178], [1186, 178]], [1098, 166, "Vence el plazo"]),
  flecha([[1010, 708], [1186, 708]], [1098, 696, "Gerencia dice que no"]),
  flecha([[1420, 438], [1496, 438]], [1458, 426, "Vence"]),
  flecha([[1420, 178], [1615, 178], [1615, 386]], [1520, 166, "La empresa inicia otra"]),
  flecha([[1420, 708], [1615, 708], [1615, 490]], [1520, 732, "La empresa inicia otra"]),
];

export const html = lamina({
  ancho, alto, titulo: "Estados del expediente de debida diligencia", flechas: FLECHAS,
  cajas: Object.values(ESTADOS).map((e) => caja(e, { ancho: W, alto: H })),
  yNotas: 808,
  notas: [
    ["NO APTO registrado por SIG:", "bloquea a la empresa, pero el expediente sigue «En revisión». Solo la decisión de Gerencia lo cambia a NO APTO."],
    ["SIN RESPUESTA", "también lo puede registrar SIG a mano desde la conclusión final."],
    ["Una DD en APTO", "se puede reabrir: SIG la observa o la deriva a Legal si aparece información nueva."],
  ],
});
