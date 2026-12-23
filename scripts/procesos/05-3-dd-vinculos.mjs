/** Subproceso P2.3 "Evaluar los vinculos". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "DdVinculos";
export const nombre = "P2.3 · Evaluar los vínculos";
export const ancho = 1390;

export const carriles = [
  ["Lane_Comunicaciones", "Comunicaciones", 60, 240],
  ["Lane_SIG", "SIG / Logística", 300, 360],
];

export const nodos = [
  ["startEvent", "Inicio", "Vínculos completos", 250, 370, "Lane_SIG"],
  ["parallelGateway", "G_Par", "", 340, 370, "Lane_SIG"],
  ["userTask", "T_Derivar", "Derivar los vínculos a Comunicaciones", 470, 370, "Lane_SIG", "Sale un solo correo por envío, con todos los vínculos."],
  ["userTask", "T_Buscar", "Buscar en prensa y fuentes abiertas", 470, 180, "Lane_Comunicaciones"],
  ["exclusiveGateway", "G_Rep", "¿Hay hallazgo?", 630, 180, "Lane_Comunicaciones"],
  ["userTask", "T_RepAcepta", "Registrar ACEPTADO", 790, 122, "Lane_Comunicaciones"],
  ["userTask", "T_RepObserva", "Registrar OBSERVADO con el enlace de la fuente", 790, 238, "Lane_Comunicaciones"],
  ["userTask", "T_Concluir", "Concluir si el hallazgo es válido", 940, 370, "Lane_SIG", "SIG puede descartarlo: noticia antigua, sin sustento o de otra persona."],
  ["exclusiveGateway", "G_M2", "", 1110, 370, "Lane_SIG"],
  ["userTask", "T_Ambito", "Confirmar el ámbito: nacional o extranjero", 470, 540, "Lane_SIG", "Define qué criterios se evalúan."],
  ["userTask", "T_Criterios", "Responder cada criterio y adjuntar evidencia", 630, 540, "Lane_SIG", "SI, NO o N.A."],
  ["exclusiveGateway", "G_Hallazgo", "¿Hay hallazgo?", 780, 540, "Lane_SIG"],
  ["userTask", "T_Acepta", "Registrar ACEPTADO", 940, 482, "Lane_SIG"],
  ["userTask", "T_Observa", "Registrar OBSERVADO con su conclusión", 940, 598, "Lane_SIG", "Sin observaciones, Informe interno SIG o Requiere DD reforzada."],
  ["exclusiveGateway", "G_M1", "", 1110, 540, "Lane_SIG"],
  ["parallelGateway", "G_Une", "", 1240, 370, "Lane_SIG"],
  ["exclusiveGateway", "G_Grave", "¿Algún vínculo requiere DD reforzada?", 1370, 370, "Lane_SIG"],
  ["endEvent", "Fin_Legal", "Sigue en P2.4", 1490, 325, "Lane_SIG"],
  ["endEvent", "Fin", "Sigue en P2.5", 1490, 435, "Lane_SIG"],
];

export const flujos = [
  ["F01", "Inicio.d", "G_Par.i"],
  ["F02", "G_Par.d", "T_Derivar.i"],
  ["F03", "T_Derivar.a", "T_Buscar.b"],
  ["F04", "T_Buscar.d", "G_Rep.i"],
  ["F05", "G_Rep.a", "T_RepAcepta.i", "No", [[630, 122]], [660, 104, 16]],
  ["F06", "G_Rep.b", "T_RepObserva.i", "Sí", [[630, 238]], [660, 242, 14]],
  ["F07", "T_RepObserva.d", "T_Concluir.a"],
  ["F08", "T_RepAcepta.d", "G_M2.a"],
  ["F09", "T_Concluir.d", "G_M2.i"],
  ["F10", "G_M2.d", "G_Une.i"],
  ["F11", "G_Par.b", "T_Ambito.i"],
  ["F12", "T_Ambito.d", "T_Criterios.i"],
  ["F13", "T_Criterios.d", "G_Hallazgo.i"],
  ["F14", "G_Hallazgo.a", "T_Acepta.i", "No", [[780, 482]], [810, 464, 16]],
  ["F15", "G_Hallazgo.b", "T_Observa.i", "Sí", [[780, 598]], [810, 602, 14]],
  ["F16", "T_Acepta.d", "G_M1.a"],
  ["F17", "T_Observa.d", "G_M1.b"],
  ["F18", "G_M1.d", "G_Une.b"],
  ["F19", "G_Une.d", "G_Grave.i"],
  ["F20", "G_Grave.a", "Fin_Legal.i", "Sí", [[1370, 325]], [1410, 307, 14]],
  ["F21", "G_Grave.b", "Fin.i", "No", [[1370, 435]], [1410, 439, 16]],
];
export const notas = [{ id: "Nota_Repite", x: 380, y: 606, w: 260, h: 48, texto: "Se repite por la empresa y por cada uno de sus vínculos." }];
export const etiquetas = { G_Rep: [660, 173, 84, 14], G_Hallazgo: [812, 533, 60, 14], G_Grave: [1290, 455, 74, 56] };
