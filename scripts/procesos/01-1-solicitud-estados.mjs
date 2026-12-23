/** Estados de una solicitud regular, con el nombre que muestra el portal. Se dibuja con scripts/procesos/dibujar-lamina.mjs. */
import { caja, flecha, lamina } from "./estados.mjs";

export const ancho = 1660;
export const alto = 1170;

const W = 290, H = 104;
const C1 = 50, C2 = 480, C3 = 910, C4 = 1340;
/* [x, y, nombre (ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS), quien actua, color] */
const ETAPAS = [
  [C1, 140, "Contrato por firmar", "Actúa el cliente", "ambar"],
  [C1, 660, ["Observada: el cliente debe", "corregir documentos"], "Actúa el cliente", "ambar"],
  [C2, 400, ["En revisión por el", "área de asociado"], "Actúa el Asociado", "azul"],
  [C2, 880, "Rechazada", "Terminada", "rojo"],
  [C3, 140, ["Lista para enviar a", "revisión legal (SGC)"], "Actúa el Asociado", "azul"],
  [C3, 400, "En revisión legal (SGC)", "Actúan Legal y Gerencia", "azul"],
  [C3, 660, ["Observada por legal (SGC):", "por subsanar"], "Actúan el Asociado y el cliente", "ambar"],
  [C4, 140, ["Aprobada: falta generar", "la orden de pago"], "Actúa el administrador", "ambar"],
  [C4, 400, ["Aprobada: en Facturación", "(cobranza)"], "Actúan Facturación y el cliente", "verde"],
  [C4, 660, "Pagada", "Terminada", "verde"],
];

const FLECHAS = [
  `<circle cx="625" cy="268" r="13" fill="#fff" stroke="#334155" stroke-width="2.5"/>`,
  flecha([[625, 281], [625, 396]], [625, 226, "El cliente", "reserva"]),
  flecha([[C2, 428], [250, 428], [250, 248]], [362, 418, "Envía el contrato"]),
  flecha([[340, 192], [540, 192], [540, 396]], [438, 180, "El cliente firma"]),
  flecha([[C2, 476], [250, 476], [250, 656]], [362, 498, "Observa documentos"]),
  flecha([[340, 712], [540, 712], [540, 508]], [438, 682, "El cliente corrige", "y reenvía"]),
  flecha([[640, 504], [640, 876]], [630, 800, "Rechaza"], { ancla: "end" }),
  flecha([[720, 880], [720, 508]], [732, 800, "Se acepta la", "reevaluación"], { ancla: "start" }),
  flecha([[770, 452], [906, 452]], [838, 422, "El Asociado", "aprueba"]),
  flecha([[710, 400], [710, 192], [906, 192]], [806, 161, "Aprueba, pero no se", "crea el expediente"]),
  flecha([[1055, 244], [1055, 396]], [1067, 316, "El Asociado lo", "envía al SGC"], { ancla: "start" }),
  flecha([[990, 504], [990, 656]], [980, 576, "Legal", "devuelve"], { ancla: "end" }),
  flecha([[1110, 660], [1110, 508]], [1122, 576, "El cliente pide", "nueva revisión"], { ancla: "start" }),
  flecha([[1200, 452], [1336, 452]], [1270, 474, "Gerencia", "aprueba"]),
  flecha([[1200, 424], [1262, 424], [1262, 192], [1336, 192]], [1274, 290, "Aprueba, pero no se", "genera la orden"], { ancla: "start" }),
  flecha([[1500, 244], [1500, 396]], [1512, 316, "Se genera", "la orden"], { ancla: "start" }),
  flecha([[1485, 504], [1485, 656]], [1497, 576, "Se pagan todas", "las cuotas"], { ancla: "start" }),
];

export const html = lamina({
  ancho, alto, titulo: "Estados de la solicitud regular", flechas: FLECHAS,
  cajas: ETAPAS.map((e) => caja(e, { ancho: W, alto: H, letra: 19 })),
  yNotas: 1010,
  notas: [
    ["Firmaron el cliente y Gerencia:", "al subir ese contrato, la solicitud pasa directo a «Aprobada: en Facturación», aunque esté en el SGC."],
    ["Cambio de cuotas:", "si el contrato ya se había enviado, vuelve a «Contrato por firmar»."],
    ["Facturación anticipada:", "la orden de pago existe, pero la etapa sigue en revisión hasta que Legal y Gerencia aprueben."],
    ["Rechazada:", "el stand queda libre. El cliente puede pedir una reevaluación, o el administrador puede dar de baja la solicitud."],
  ],
});
