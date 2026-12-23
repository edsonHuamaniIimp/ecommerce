/** Proceso "Evaluar la debida diligencia" (P2, nivel 1). Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "DebidaDiligencia";
export const nombre = "Evaluar la debida diligencia";
export const ancho = 1480;

export const carriles = [
  ["Lane_Empresa", "Empresa", 60, 140],
  ["Lane_SIG", "SIG / Logística", 200, 180],
  ["Lane_Comunicaciones", "Comunicaciones", 380, 130],
  ["Lane_Legal", "Legal y Gerencia", 510, 160],
];

export const nodos = [
  ["startEvent", "Inicio", "Quiere participar", 260, 130, "Lane_Empresa"],
  ["subProcess", "P21", "P2.1 · Registrar y enviar el expediente", 380, 130, "Lane_Empresa"],
  ["subProcess", "P22", "P2.2 · Revisar los documentos", 380, 290, "Lane_SIG", "Incluye las correcciones de la empresa."],
  ["exclusiveGateway", "G_Resp", "¿Conforme?", 540, 290, "Lane_SIG"],
  ["endEvent", "Fin_SR", "Cerrada: SIN RESPUESTA", 540, 120, "Lane_Empresa"],
  ["parallelGateway", "G_Par", "", 680, 290, "Lane_SIG"],
  ["subProcess", "P23", "P2.3 · Evaluar cada vínculo", 830, 290, "Lane_SIG"],
  ["subProcess", "P23b", "P2.3 · Revisar la reputación", 830, 445, "Lane_Comunicaciones"],
  ["parallelGateway", "G_Une", "", 980, 290, "Lane_SIG"],
  ["exclusiveGateway", "G_Legal", "¿Requiere DD reforzada?", 1110, 290, "Lane_SIG"],
  ["subProcess", "P24", "P2.4 · Revisar en Legal y Gerencia", 1110, 595, "Lane_Legal"],
  ["exclusiveGateway", "G_Ger", "¿Conforme?", 1290, 595, "Lane_Legal"],
  ["endEvent", "Fin_NoAptoG", "NO APTO", 1440, 595, "Lane_Legal"],
  ["subProcess", "P25", "P2.5 · Registrar la conclusión final", 1290, 290, "Lane_SIG"],
  ["exclusiveGateway", "G_Apto", "¿APTO?", 1440, 290, "Lane_SIG"],
  ["endEvent", "Fin_Apto", "APTO por 6 meses", 1570, 235, "Lane_SIG"],
  ["endEvent", "Fin_NoApto", "NO APTO", 1570, 335, "Lane_SIG"],
];

export const flujos = [
  ["F01", "Inicio.d", "P21.i"],
  ["F02", "P21.b", "P22.a"],
  ["F03", "P22.d", "G_Resp.i"],
  ["F04", "G_Resp.a", "Fin_SR.b", "No respondió", [], [547, 236, 80]],
  ["F05", "G_Resp.d", "G_Par.i", "Sí"],
  ["F06", "G_Par.d", "P23.i"],
  ["F07", "G_Par.b", "P23b.i"],
  ["F08", "P23.d", "G_Une.i"],
  ["F09", "P23b.d", "G_Une.b"],
  ["F10", "G_Une.d", "G_Legal.i"],
  ["F11", "G_Legal.d", "P25.i", "No"],
  ["F12", "G_Legal.b", "P24.a", "Sí"],
  ["F13", "P24.d", "G_Ger.i"],
  ["F14", "G_Ger.a", "P25.b", "Sí"],
  ["F15", "G_Ger.d", "Fin_NoAptoG.i", "No"],
  ["F16", "P25.d", "G_Apto.i"],
  ["F17", "G_Apto.a", "Fin_Apto.i", "Sí", [[1440, 235]], [1480, 218, 14]],
  ["F18", "G_Apto.b", "Fin_NoApto.i", "No", [[1440, 335]], [1480, 339, 16]],
];
export const etiquetas = { Fin_SR: [563, 106, 100, 28], G_Resp: [505, 322, 70, 14], G_Apto: [1470, 283, 50, 14] };
