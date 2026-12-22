/** Proceso "Solicitud de stands y auspicios". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "StandsAuspicios";
export const nombre = "Solicitud de stands y auspicios";
export const ancho = 1380;

export const carriles = [
  ["Lane_Admin", "Administrador", 60, 170],
  ["Lane_SGC", "Área legal (SGC)", 230, 170],
  ["Lane_Portal", "Portal (automático)", 400, 170],
  ["Lane_Facturacion", "Facturación (IIMP)", 570, 170],
];

export const nodos = [
  ["startEvent", "Inicio", "Acuerdo con la empresa", 262, 145, "Lane_Admin"],
  ["userTask", "T_Crear", "Crear la solicitud con stands y auspicios", 410, 145, "Lane_Admin", "Auspicios > Stands y auspicios. Puede tener solo stands, solo auspicios o ambos."],
  ["serviceTask", "S_Generar", "Generar el contrato y la orden de pago", 580, 485, "Lane_Portal"],
  ["parallelGateway", "G_Par", "", 730, 485, "Lane_Portal"],
  ["userTask", "T_Contrato", "Trabajar y firmar el contrato en el SGC", 870, 315, "Lane_SGC"],
  ["userTask", "T_Vincular", "Vincular el expediente con la solicitud", 1060, 315, "Lane_SGC", "El RUC del expediente debe ser el mismo de la solicitud."],
  ["serviceTask", "S_Aprobar", "Aprobar la solicitud", 1220, 485, "Lane_Portal"],
  ["endEvent", "Fin_Aprobada", "Solicitud aprobada", 1370, 485, "Lane_Portal"],
  ["userTask", "T_Factura", "Solicitar la factura de la cuota", 870, 655, "Lane_Facturacion"],
  ["userTask", "T_Seguir", "Hacer seguimiento al pago", 1060, 655, "Lane_Facturacion", "El SIE informa el pago. No se confirma en el portal."],
  ["exclusiveGateway", "G_Quedan", "¿Quedan cuotas?", 1220, 655, "Lane_Facturacion"],
  ["endEvent", "Fin_Pagado", "Solicitud pagada", 1370, 655, "Lane_Facturacion"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Crear.i"],
  ["F02", "T_Crear.d", "S_Generar.a", "", [[580, 145]]],
  ["F03", "S_Generar.d", "G_Par.i"],
  ["F04", "G_Par.a", "T_Contrato.i", "", [[730, 315]]],
  ["F05", "T_Contrato.d", "T_Vincular.i"],
  ["F06", "T_Vincular.d", "S_Aprobar.a", "", [[1220, 315]]],
  ["F07", "S_Aprobar.d", "Fin_Aprobada.i"],
  ["F08", "G_Par.b", "T_Factura.i", "", [[730, 655]]],
  ["F09", "T_Factura.d", "T_Seguir.i"],
  ["F10", "T_Seguir.d", "G_Quedan.i"],
  ["F11", "G_Quedan.b", "T_Factura.b", "Sí", [[1220, 725], [870, 725]], [1228, 688, 14]],
  ["F12", "G_Quedan.d", "Fin_Pagado.i", "No", [], [1262, 636, 16]],
];

export const notas = [];
export const etiquetas = { G_Quedan: [1170, 605, 100, 14] };
