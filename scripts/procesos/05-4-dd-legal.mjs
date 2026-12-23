/** Subproceso P2.4 "Revisar en Legal y Gerencia". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "DdLegal";
export const nombre = "P2.4 · Revisar en Legal y Gerencia";
export const ancho = 1560;

export const carriles = [
  ["Lane_Empresa", "Empresa", 60, 150],
  ["Lane_SIG", "SIG / Logística", 210, 150],
  ["Lane_Legal", "Legal", 360, 210],
  ["Lane_Gerencia", "Gerencia", 570, 150],
];

export const nodos = [
  ["startEvent", "Inicio", "Requiere DD reforzada", 258, 285, "Lane_SIG"],
  ["userTask", "T_Derivar", "Derivar a Legal con el motivo", 380, 285, "Lane_SIG", "Legal recibe el expediente completo."],
  ["userTask", "T_Revisar", "Revisar el expediente, las evidencias y el informe", 380, 455, "Lane_Legal"],
  ["exclusiveGateway", "G_Decide", "¿Qué decide Legal?", 550, 455, "Lane_Legal"],
  ["endEvent", "Fin_1", "Vuelve a SIG (P2.5)", 550, 275, "Lane_SIG"],
  ["userTask", "T_Pedir", "Pedir información o documentos", 780, 455, "Lane_Legal", "El mensaje llega a la empresa por correo."],
  ["userTask", "T_Responder", "Responder y adjuntar los documentos", 780, 135, "Lane_Empresa", "No tiene plazo. Puede repetirse varias veces."],
  ["userTask", "T_Evaluar", "Evaluar la respuesta", 950, 455, "Lane_Legal"],
  ["exclusiveGateway", "G_Respuesta", "¿Conforme?", 1100, 455, "Lane_Legal"],
  ["endEvent", "Fin_2", "Vuelve a SIG (P2.5)", 1100, 275, "Lane_SIG"],
  ["userTask", "T_Gerencia", "Decidir el caso observado", 1245, 645, "Lane_Gerencia", "Gerencia o Consejo Directivo. Decide fuera del portal."],
  ["userTask", "T_Registrar", "Registrar la decisión de Gerencia", 1400, 455, "Lane_Legal"],
  ["exclusiveGateway", "G_Gerencia", "¿Conforme?", 1540, 455, "Lane_Legal"],
  ["endEvent", "Fin_3", "Vuelve a SIG (P2.5)", 1540, 275, "Lane_SIG"],
  ["endEvent", "Fin_No", "NO APTO, con correo", 1655, 455, "Lane_Legal"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Derivar.i"],
  ["F02", "T_Derivar.b", "T_Revisar.a"],
  ["F03", "T_Revisar.d", "G_Decide.i"],
  ["F04", "G_Decide.a", "Fin_1.b", "No requiere DD reforzada", [], [558, 384, 90]],
  ["F05", "G_Decide.d", "T_Pedir.i", "Requiere DD reforzada"],
  ["F06", "G_Decide.b", "T_Gerencia.i", "Observado"],
  ["F07", "T_Pedir.a", "T_Responder.b"],
  ["F08", "T_Responder.d", "T_Evaluar.a"],
  ["F09", "T_Evaluar.d", "G_Respuesta.i"],
  ["F10", "G_Respuesta.a", "Fin_2.b", "Sí"],
  ["F11", "G_Respuesta.b", "T_Pedir.b", "Falta información", [[1100, 535], [780, 535]], [985, 517, 105]],
  ["F12", "G_Respuesta.d", "T_Gerencia.a", "Observado"],
  ["F13", "T_Gerencia.d", "T_Registrar.b"],
  ["F14", "T_Registrar.d", "G_Gerencia.i"],
  ["F15", "G_Gerencia.a", "Fin_3.b", "Sí"],
  ["F16", "G_Gerencia.d", "Fin_No.i", "No"],
];
export const etiquetas = { Fin_1: [570, 261, 90, 28], Fin_2: [1120, 261, 90, 28], Fin_3: [1560, 261, 90, 28], G_Decide: [462, 492, 80, 28], G_Respuesta: [1022, 422, 66, 14], G_Gerencia: [1505, 487, 70, 14] };
