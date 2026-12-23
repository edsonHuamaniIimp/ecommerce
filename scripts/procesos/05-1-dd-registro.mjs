/** Subproceso P2.1 "Registrar y enviar el expediente". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "DdRegistro";
export const nombre = "P2.1 · Registrar y enviar el expediente";
export const ancho = 1220;

export const carriles = [
  ["Lane_Empresa", "Empresa", 60, 260],
  ["Lane_Portal", "Portal (automático)", 320, 160],
];

export const nodos = [
  ["startEvent", "Inicio", "Quiere participar", 260, 160, "Lane_Empresa"],
  ["userTask", "T_Abrir", "Abrir Mi debida diligencia", 370, 160, "Lane_Empresa"],
  ["exclusiveGateway", "G_Vigente", "¿Tiene una DD vigente?", 515, 160, "Lane_Empresa"],
  ["endEvent", "Fin_Usa", "Usa la vigente (P2.6)", 515, 262, "Lane_Empresa"],
  ["userTask", "T_1", "1. Aceptar los consentimientos", 660, 160, "Lane_Empresa"],
  ["userTask", "T_2", "2. Datos de la empresa y relación comercial", 815, 160, "Lane_Empresa", "Exhibidor, auspiciador, proveedor u otra. Se pueden marcar varias."],
  ["userTask", "T_3", "3. Representante y vínculos", 970, 160, "Lane_Empresa", "Hasta 20 vínculos: socios, directores, gerentes, apoderados, beneficiarios y empresas."],
  ["userTask", "T_4", "4. Adjuntar los cuatro documentos y enviar", 1125, 160, "Lane_Empresa", "Ficha RUC o identificación fiscal, vigencia de poderes, documento de identidad y declaración jurada."],
  ["serviceTask", "S_Validar", "Validar los datos", 1290, 400, "Lane_Portal"],
  ["exclusiveGateway", "G_Completo", "¿Está completo?", 1125, 400, "Lane_Portal"],
  ["serviceTask", "S_Registrar", "Registrar como DOCUMENTACIÓN RECIBIDA", 945, 400, "Lane_Portal", "Asigna el código DD-AAAA-NNNN."],
  ["serviceTask", "S_Correo", "Enviar el correo de confirmación", 770, 400, "Lane_Portal"],
  ["endEvent", "Fin", "Sigue en P2.2", 630, 400, "Lane_Portal"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Abrir.i"],
  ["F02", "T_Abrir.d", "G_Vigente.i"],
  ["F03", "G_Vigente.b", "Fin_Usa.a", "Sí"],
  ["F04", "G_Vigente.d", "T_1.i", "No"],
  ["F05", "T_1.d", "T_2.i"],
  ["F06", "T_2.d", "T_3.i"],
  ["F07", "T_3.d", "T_4.i"],
  ["F08", "T_4.d", "S_Validar.a"],
  ["F09", "S_Validar.i", "G_Completo.d"],
  ["F10", "G_Completo.a", "T_4.b", "No: corregir"],
  ["F11", "G_Completo.i", "S_Registrar.d", "Sí"],
  ["F12", "S_Registrar.i", "S_Correo.d"],
  ["F13", "S_Correo.i", "Fin.d"],
];
export const notas = [{ id: "Nota_Borrador", x: 720, y: 236, w: 230, h: 48, texto: "Puede guardar un borrador y continuar otro día." }];
export const etiquetas = { Fin_Usa: [425, 249, 68, 28] };
