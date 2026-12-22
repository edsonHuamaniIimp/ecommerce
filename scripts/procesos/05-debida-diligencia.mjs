/** Proceso "Debida diligencia de una empresa". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "DebidaDiligencia";
export const nombre = "Debida diligencia de una empresa";
export const ancho = 1580;

export const carriles = [
  ["Lane_Comunicaciones", "Comunicaciones", 60, 150],
  ["Lane_SIG", "SIG / Logística", 210, 190],
  ["Lane_Empresa", "Empresa", 400, 160],
  ["Lane_Legal", "Legal", 560, 170],
  ["Lane_Gerencia", "Gerencia", 730, 150],
];

export const nodos = [
  ["startEvent", "Inicio", "La empresa quiere participar", 262, 480, "Lane_Empresa"],
  ["userTask", "T_Form", "Completar o corregir el formulario y enviarlo", 400, 480, "Lane_Empresa", "Debida Diligencia > Mi debida diligencia."],
  ["userTask", "T_Rev", "Revisar los documentos", 400, 305, "Lane_SIG", "Matriz DD > Revisar expediente."],
  ["exclusiveGateway", "G_Doc", "¿Documentos conformes?", 560, 305, "Lane_SIG"],
  ["userTask", "T_Deriv", "Confirmar los vínculos y enviarlos a Comunicaciones", 710, 305, "Lane_SIG"],
  ["userTask", "T_Rep", "Revisar la reputación de cada vínculo", 710, 135, "Lane_Comunicaciones", "Resultado por vínculo: ACEPTADO u OBSERVADO."],
  ["userTask", "T_Eval", "Evaluar cada vínculo", 880, 305, "Lane_SIG", "Criterios SI, NO o N.A. con su evidencia."],
  ["exclusiveGateway", "G_Legal", "¿Pide opinión legal?", 1040, 305, "Lane_SIG"],
  ["userTask", "T_Legal", "Revisar y dictaminar", 1040, 645, "Lane_Legal", "Debida Diligencia > Revisión legal."],
  ["exclusiveGateway", "G_Dic", "¿Qué decide Legal?", 1210, 645, "Lane_Legal"],
  ["userTask", "T_Resp", "Responder a Legal y adjuntar documentos", 1210, 480, "Lane_Empresa"],
  ["userTask", "T_Ger", "Decidir el caso observado", 1210, 805, "Lane_Gerencia"],
  ["exclusiveGateway", "G_Ger", "¿Conforme?", 1410, 805, "Lane_Gerencia"],
  ["endEvent", "Fin_NoAptoGer", "NO APTO", 1560, 805, "Lane_Gerencia"],
  ["userTask", "T_Final", "Registrar la conclusión final", 1410, 305, "Lane_SIG"],
  ["exclusiveGateway", "G_Apto", "¿APTO?", 1560, 305, "Lane_SIG"],
  ["endEvent", "Fin_Apto", "APTO por 6 meses", 1690, 250, "Lane_SIG"],
  ["endEvent", "Fin_NoApto", "NO APTO", 1690, 350, "Lane_SIG"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Form.i"],
  ["F02", "T_Form.a", "T_Rev.b"],
  ["F03", "T_Rev.d", "G_Doc.i"],
  ["F04", "G_Doc.b", "T_Form.d", "No", [[560, 480]], [566, 345, 16]],
  ["F05", "G_Doc.d", "T_Deriv.i", "Sí", [], [606, 286, 14]],
  ["F06", "T_Deriv.a", "T_Rep.b"],
  ["F07", "T_Rep.d", "T_Eval.a", "", [[880, 135]]],
  ["F08", "T_Eval.d", "G_Legal.i"],
  ["F09", "G_Legal.b", "T_Legal.a", "Sí", [], [1048, 345, 14]],
  ["F10", "G_Legal.d", "T_Final.i", "No", [], [1080, 286, 16]],
  ["F11", "T_Legal.d", "G_Dic.i"],
  ["F12", "G_Dic.a", "T_Resp.b", "Requiere DD reforzada", [], [1216, 566, 124]],
  ["F13", "T_Resp.i", "T_Legal.a", "", [[1040, 480]]],
  ["F14", "G_Dic.d", "T_Final.b", "No requiere DD reforzada", [[1410, 645]], [1250, 624, 148]],
  ["F15", "G_Dic.b", "T_Ger.a", "Observado", [], [1216, 690, 60]],
  ["F16", "T_Ger.d", "G_Ger.i"],
  ["F17", "G_Ger.a", "T_Final.b", "Sí", [], [1418, 750, 14]],
  ["F18", "G_Ger.d", "Fin_NoAptoGer.i", "No", [], [1450, 786, 16]],
  ["F19", "T_Final.d", "G_Apto.i"],
  ["F20", "G_Apto.a", "Fin_Apto.i", "Sí", [[1560, 250]], [1600, 232, 14]],
  ["F21", "G_Apto.b", "Fin_NoApto.i", "No", [[1560, 350]], [1600, 354, 16]],
];

export const notas = [
  { id: "Nota_Plazo", x: 620, y: 432, w: 250, h: 82, texto: "Si la empresa no corrige en 3 días hábiles, el portal cierra la evaluación como SIN RESPUESTA y debe empezar otra." },
];

export const etiquetas = { G_Doc: [512, 250, 96, 28], G_Legal: [992, 250, 96, 28], G_Dic: [1114, 674, 76, 28], G_Ger: [1376, 834, 70, 14], G_Apto: [1500, 334, 50, 14] };
