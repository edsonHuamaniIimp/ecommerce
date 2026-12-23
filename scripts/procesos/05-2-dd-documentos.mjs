/** Subproceso P2.2 "Revisar los documentos". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "DdDocumentos";
export const nombre = "P2.2 · Revisar los documentos y pedir correcciones";
export const ancho = 1220;

export const carriles = [
  ["Lane_Empresa", "Empresa", 60, 160],
  ["Lane_SIG", "SIG / Logística", 220, 260],
  ["Lane_Portal", "Portal (automático)", 480, 160],
];

export const nodos = [
  ["startEvent", "Inicio", "Documentación recibida", 258, 295, "Lane_SIG"],
  ["userTask", "T_Revisar", "Revisar datos, documentos y vínculos declarados", 380, 295, "Lane_SIG", "Compara los socios de la Ficha RUC con los vínculos declarados."],
  ["exclusiveGateway", "G_Conforme", "¿Todo conforme?", 550, 295, "Lane_SIG"],
  ["userTask", "T_Completos", "Declarar que los vínculos están completos", 720, 295, "Lane_SIG", "Habilita la derivación a Comunicaciones."],
  ["endEvent", "Fin", "Sigue en P2.3", 860, 295, "Lane_SIG"],
  ["userTask", "T_Observar", "Registrar DOCUMENTACIÓN OBSERVADA", 550, 415, "Lane_SIG", "Se observan documentos, representante, vínculos o la falta de un vínculo."],
  ["serviceTask", "S_Avisar", "Enviar el correo y empezar a contar el plazo", 550, 560, "Lane_Portal"],
  ["userTask", "T_Corregir", "Corregir lo observado y reenviar", 1000, 140, "Lane_Empresa", "Solo reemplaza los documentos observados."],
  ["boundaryEvent", "E_Plazo", "Vence el plazo", 1045, 187, "Lane_Empresa", "", { sobre: "T_Corregir", reloj: true }],
  ["serviceTask", "S_Cerrar", "Cerrar como SIN RESPUESTA", 1190, 560, "Lane_Portal"],
  ["endEvent", "Fin_SR", "Debe iniciar otra DD", 1320, 560, "Lane_Portal"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Revisar.i"],
  ["F02", "T_Revisar.d", "G_Conforme.i"],
  ["F03", "G_Conforme.d", "T_Completos.i", "Sí"],
  ["F04", "T_Completos.d", "Fin.i"],
  ["F05", "G_Conforme.b", "T_Observar.a", "No"],
  ["F06", "T_Observar.b", "S_Avisar.a"],
  ["F07", "S_Avisar.d", "T_Corregir.b"],
  ["F08", "T_Corregir.i", "T_Revisar.a", "El portal avisa a SIG", [[380, 140]], [760, 122, 130]],
  ["F09", "E_Plazo.b", "S_Cerrar.i"],
  ["F10", "S_Cerrar.d", "Fin_SR.i"],
];
export const notas = [{ id: "Nota_Plazo", x: 1090, y: 330, w: 250, h: 82, texto: "Plazo en días hábiles, de lunes a viernes. Los feriados también cuentan. Se define en Administración DD. El portal lo revisa cada día a las 6:00 a. m." }];
export const etiquetas = { E_Plazo: [1068, 196, 84, 14] };
