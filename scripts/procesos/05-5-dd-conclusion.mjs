/** Subproceso P2.5 "Registrar la conclusion final". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "DdConclusion";
export const nombre = "P2.5 · Registrar la conclusión final";
export const ancho = 1280;

export const carriles = [
  ["Lane_SIG", "SIG / Logística", 60, 370],
  ["Lane_Portal", "Portal (automático)", 430, 160],
];

export const nodos = [
  ["startEvent", "Inicio", "Evaluación terminada", 255, 240, "Lane_SIG"],
  ["userTask", "T_Verificar", "Verificar que la evaluación esté completa", 380, 240, "Lane_SIG", "Documentos conformes, vínculos evaluados, Comunicaciones y Legal cerrados."],
  ["exclusiveGateway", "G_Concluye", "¿Qué concluye?", 550, 240, "Lane_SIG"],
  ["endEvent", "Fin_Obs", "Vuelve a P2.2", 550, 110, "Lane_SIG"],
  ["exclusiveGateway", "G_Com", "¿Comunicaciones aceptó todos?", 730, 240, "Lane_SIG"],
  ["userTask", "T_Apto", "Registrar APTO con comentario interno", 910, 240, "Lane_SIG"],
  ["userTask", "T_Forzar", "Declarar APTO de todos modos y explicar el motivo", 910, 125, "Lane_SIG", "Queda registrado en la auditoría con el nombre de quien lo hizo."],
  ["userTask", "T_NoApto", "Registrar NO APTO con comentario interno", 550, 365, "Lane_SIG"],
  ["serviceTask", "S_Bloquear", "Bloquear a la empresa", 550, 510, "Lane_Portal"],
  ["userTask", "T_Avisar", "Avisar a la empresa", 730, 365, "Lane_SIG", "El portal no envía este correo."],
  ["endEvent", "Fin_NoApto", "NO APTO", 860, 365, "Lane_SIG"],
  ["serviceTask", "S_Aprobar", "Aprobar por 6 meses y enviar el correo", 1090, 510, "Lane_Portal"],
  ["serviceTask", "S_Habilitar", "Habilitar la revisión de sus solicitudes", 1250, 510, "Lane_Portal"],
  ["endEvent", "Fin_Apto", "APTO", 1380, 510, "Lane_Portal"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Verificar.i"],
  ["F02", "T_Verificar.d", "G_Concluye.i"],
  ["F03", "G_Concluye.a", "Fin_Obs.b", "Falta corregir"],
  ["F04", "G_Concluye.d", "G_Com.i", "APTO"],
  ["F05", "G_Com.d", "T_Apto.i", "Sí"],
  ["F06", "G_Com.a", "T_Forzar.i", "No"],
  ["F07", "T_Apto.d", "S_Aprobar.a"],
  ["F08", "T_Forzar.d", "S_Aprobar.a"],
  ["F09", "S_Aprobar.d", "S_Habilitar.i"],
  ["F10", "S_Habilitar.d", "Fin_Apto.i"],
  ["F11", "G_Concluye.b", "T_NoApto.a", "NO APTO"],
  ["F12", "T_NoApto.b", "S_Bloquear.a"],
  ["F13", "S_Bloquear.d", "T_Avisar.b"],
  ["F14", "T_Avisar.d", "Fin_NoApto.i"],
];
export const notas = [{ id: "Nota_Auto", x: 1140, y: 200, w: 250, h: 82, texto: "Si todos los vínculos quedan APTO y Comunicaciones los aceptó, el portal registra el APTO de la empresa." }];
export const etiquetas = { Fin_Obs: [572, 103, 84, 14], G_Com: [680, 270, 100, 28], G_Concluye: [452, 262, 76, 28] };
