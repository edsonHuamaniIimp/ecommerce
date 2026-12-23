/** Subproceso P2.6 "Reutilizar o renovar". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "DdVigencia";
export const nombre = "P2.6 · Reutilizar o renovar la debida diligencia";
export const ancho = 1180;

export const carriles = [
  ["Lane_Empresa", "Empresa", 60, 160],
  ["Lane_Portal", "Portal (automático)", 220, 150],
  ["Lane_SIG", "SIG / Logística", 370, 160],
];

export const nodos = [
  ["startEvent", "Inicio", "Tuvo una DD antes", 255, 150, "Lane_Empresa"],
  ["userTask", "T_Abrir", "Abrir Mi debida diligencia", 370, 150, "Lane_Empresa"],
  ["serviceTask", "S_Buscar", "Buscar la última DD de la empresa", 370, 295, "Lane_Portal"],
  ["exclusiveGateway", "G_Estado", "¿Sigue vigente?", 530, 295, "Lane_Portal"],
  ["userTask", "T_Nueva", "Iniciar una nueva DD", 530, 150, "Lane_Empresa", "El formulario empieza vacío."],
  ["endEvent", "Fin_Nueva", "Sigue en P2.1", 650, 150, "Lane_Empresa"],
  ["exclusiveGateway", "G_Importada", "¿Importada y de otro evento?", 770, 295, "Lane_Portal"],
  ["endEvent", "Fin_Apta", "Puede contratar", 890, 295, "Lane_Portal"],
  ["userTask", "T_Declarar", "Subir la declaración jurada de vigencia", 900, 150, "Lane_Empresa"],
  ["userTask", "T_Revisar", "Revisar la declaración", 1060, 450, "Lane_SIG"],
  ["exclusiveGateway", "G_Conforme", "¿Conforme?", 1200, 450, "Lane_SIG"],
  ["endEvent", "Fin_Apta2", "Puede contratar", 1200, 285, "Lane_Portal"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Abrir.i"],
  ["F02", "T_Abrir.b", "S_Buscar.a"],
  ["F03", "S_Buscar.d", "G_Estado.i"],
  ["F04", "G_Estado.a", "T_Nueva.b", "No: venció o se cerró", [], [537, 246, 126]],
  ["F05", "T_Nueva.d", "Fin_Nueva.i"],
  ["F06", "G_Estado.d", "G_Importada.i", "Sí"],
  ["F07", "G_Importada.d", "Fin_Apta.i", "No"],
  ["F08", "G_Importada.a", "T_Declarar.i", "Sí", [[770, 150]], [777, 246, 14]],
  ["F09", "T_Declarar.d", "T_Revisar.a"],
  ["F10", "T_Revisar.d", "G_Conforme.i"],
  ["F11", "G_Conforme.a", "Fin_Apta2.b", "Sí"],
  ["F12", "G_Conforme.d", "T_Declarar.a", "No", [[1300, 450], [1300, 82], [900, 82]]],
];
export const etiquetas = { Fin_Apta2: [1110, 246, 90, 14] };
export const notas = [{ id: "Nota_Fechas", x: 1080, y: 130, w: 190, h: 62, texto: "La declaración no cambia la fecha de vencimiento." }];
