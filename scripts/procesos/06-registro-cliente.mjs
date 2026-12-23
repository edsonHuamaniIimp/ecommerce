/** Proceso "Registrar al cliente" (P1). Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "RegistroCliente";
export const nombre = "Registrar al cliente";
export const ancho = 1110;

export const carriles = [
  ["Lane_Cliente", "Cliente", 60, 160],
  ["Lane_Admin", "Administrador", 220, 240],
  ["Lane_Portal", "Portal (automático)", 460, 150],
];

export const nodos = [
  ["startEvent", "Inicio", "Necesita una cuenta", 245, 140, "Lane_Cliente"],
  ["userTask", "T_Pedir", "Pedir la cuenta con los datos de la empresa", 380, 140, "Lane_Cliente"],
  ["userTask", "T_Rev", "Revisar la empresa y el correo", 380, 285, "Lane_Admin", "Administración > Roles y Permisos > Solicitudes de cuenta."],
  ["exclusiveGateway", "G_Aprueba", "¿Aprueba?", 550, 285, "Lane_Admin"],
  ["endEvent", "Fin_Rechazo", "Rechazada, con el motivo por correo", 550, 130, "Lane_Cliente"],
  ["startEvent", "Inicio2", "La empresa no tiene cuenta", 245, 395, "Lane_Admin"],
  ["userTask", "T_Registrar", "Registrar la empresa y su representante", 380, 395, "Lane_Admin", "Empresas > Nueva empresa, o Carga masiva para muchas empresas."],
  ["serviceTask", "S_Crear", "Crear la cuenta y entregar el acceso", 730, 535, "Lane_Portal", "Si el cliente la pidió, recibe un enlace que vence en 60 minutos. Si la crea el administrador, entrega la contraseña o la envía por correo."],
  ["userTask", "T_Entrar", "Entrar y crear su contraseña", 890, 140, "Lane_Cliente"],
  ["userTask", "T_Perfil", "Completar los datos de la empresa y del representante", 1060, 140, "Lane_Cliente", "Estos datos salen en el contrato y en la factura."],
  ["endEvent", "Fin", "Cuenta lista", 1200, 140, "Lane_Cliente"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Pedir.i"],
  ["F02", "T_Pedir.b", "T_Rev.a"],
  ["F03", "T_Rev.d", "G_Aprueba.i"],
  ["F04", "G_Aprueba.a", "Fin_Rechazo.b", "No", [], [558, 232, 16]],
  ["F05", "G_Aprueba.d", "S_Crear.a", "Sí"],
  ["F06", "Inicio2.d", "T_Registrar.i"],
  ["F07", "T_Registrar.b", "S_Crear.i"],
  ["F08", "S_Crear.d", "T_Entrar.b"],
  ["F09", "T_Entrar.d", "T_Perfil.i"],
  ["F10", "T_Perfil.d", "Fin.i"],
];
export const etiquetas = { Fin_Rechazo: [575, 116, 110, 28], G_Aprueba: [515, 316, 70, 14] };
