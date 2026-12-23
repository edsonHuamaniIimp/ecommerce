/** Proceso "Aprobar el contrato en el SGC" (P4). Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "ContratoSgc";
export const nombre = "Aprobar el contrato en el SGC";
export const ancho = 1310;

export const carriles = [
  ["Lane_Cliente", "Cliente", 60, 160],
  ["Lane_Asociado", "Asociado (IIMP)", 220, 150],
  ["Lane_Portal", "Portal (automático)", 370, 150],
  ["Lane_SGC", "Legal y Gerencia (SGC)", 520, 160],
];

export const nodos = [
  ["startEvent", "Inicio", "Solicitud aprobada por el Asociado", 250, 445, "Lane_Portal"],
  ["serviceTask", "S_Exp", "Crear el expediente y enviarlo al SGC", 380, 445, "Lane_Portal", "Envía el contrato firmado y los anexos."],
  ["userTask", "T_Legal", "Legal revisa el contrato y los anexos", 540, 600, "Lane_SGC"],
  ["exclusiveGateway", "G_Legal", "¿Observa?", 700, 600, "Lane_SGC"],
  ["serviceTask", "S_Obs", "Registrar la observación y avisar", 700, 445, "Lane_Portal"],
  ["exclusiveGateway", "G_Que", "¿Qué observó?", 860, 445, "Lane_Portal"],
  ["userTask", "T_Doc", "Subir la versión corregida del documento", 860, 150, "Lane_Cliente", "Desde Mis reservas."],
  ["userTask", "T_Regenerar", "Regenerar y enviar el contrato", 1020, 295, "Lane_Asociado", "La firma anterior deja de valer."],
  ["userTask", "T_Firmar", "Firmar otra vez", 1020, 150, "Lane_Cliente"],
  ["userTask", "T_Nueva", "Pedir una nueva revisión", 540, 150, "Lane_Cliente"],
  ["userTask", "T_Gerencia", "Gerencia aprueba el contrato", 870, 600, "Lane_SGC"],
  ["startEvent", "Inicio2", "Contrato con las dos firmas", 1140, 295, "Lane_Asociado"],
  ["userTask", "T_Cerrar", "Cerrar con contrato firmado", 1270, 295, "Lane_Asociado", "Cierra el expediente en el SGC. Exige empresa APTA y no se puede deshacer."],
  ["serviceTask", "S_Aprobar", "Aprobar la solicitud y crear la orden de pago", 1270, 445, "Lane_Portal"],
  ["endEvent", "Fin", "Pasa a Facturación", 1410, 445, "Lane_Portal"],
];

export const flujos = [
  ["F01", "Inicio.d", "S_Exp.i"],
  ["F02", "S_Exp.b", "T_Legal.i"],
  ["F03", "T_Legal.d", "G_Legal.i"],
  ["F04", "G_Legal.a", "S_Obs.b", "Sí"],
  ["F05", "S_Obs.d", "G_Que.i"],
  ["F06", "G_Que.a", "T_Doc.b", "Un documento"],
  ["F07", "G_Que.d", "T_Regenerar.b", "El contrato"],
  ["F08", "T_Regenerar.a", "T_Firmar.b"],
  ["F09", "T_Doc.i", "T_Nueva.d"],
  ["F10", "T_Firmar.a", "T_Nueva.a", "", [[1020, 80], [540, 80]]],
  ["F11", "T_Nueva.b", "T_Legal.a"],
  ["F12", "G_Legal.d", "T_Gerencia.i", "No"],
  ["F13", "T_Gerencia.d", "S_Aprobar.b"],
  ["F14", "Inicio2.d", "T_Cerrar.i"],
  ["F15", "T_Cerrar.b", "S_Aprobar.a"],
  ["F16", "S_Aprobar.d", "Fin.i"],
];
export const etiquetas = { G_Legal: [660, 632, 80, 14], G_Que: [815, 476, 90, 14] };
