/** Proceso "Facturacion y pagos". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "Facturacion";
export const nombre = "Facturación y pagos";
export const ancho = 1650;

export const carriles = [
  ["Lane_Cliente", "Cliente", 60, 170],
  ["Lane_Facturacion", "Facturación (IIMP)", 230, 190],
  ["Lane_Portal", "Portal (automático)", 420, 190],
  ["Lane_SIE", "SIE (sistema del IIMP)", 610, 210],
];

export const nodos = [
  ["startEvent", "Inicio", "Nueva orden de pago", 262, 515, "Lane_Portal"],
  ["exclusiveGateway", "G_Quien", "¿Quién pide la factura?", 350, 325, "Lane_Facturacion"],
  ["userTask", "T_Cliente", "Solicitar la factura y adjuntar los requisitos", 350, 145, "Lane_Cliente", "Desde Mis documentos. La cuota 1 en cualquier momento; las demás desde 30 días antes de su fecha."],
  ["userTask", "T_Solicitar", "Solicitar la factura en nombre del cliente", 510, 325, "Lane_Facturacion", "En pabellones internacionales se puede programar la fecha de envío. En stands y auspicios se solicita una factura por cuota."],
  ["serviceTask", "S_Registrar", "Registrar la solicitud en el SIE", 670, 515, "Lane_Portal"],
  ["exclusiveGateway", "G_Acepta", "¿El SIE la aceptó?", 820, 515, "Lane_Portal"],
  ["userTask", "T_Error", "Revisar en Errores SIE y resolver", 820, 325, "Lane_Facturacion", "Si el mensaje dice que el SIE registró pero falló el guardado en el portal, avisar a Sistemas antes de reintentar."],
  ["serviceTask", "S_Emitir", "Emitir la factura de la cuota", 980, 690, "Lane_SIE"],
  ["serviceTask", "S_Publicar", "Publicar la factura y avisar al cliente", 1140, 515, "Lane_Portal"],
  ["userTask", "T_Pagar", "Pagar la cuota y adjuntar la constancia", 1140, 145, "Lane_Cliente", "La constancia es referencial: no cambia el estado de la cuota."],
  ["serviceTask", "S_Pago", "Registrar el pago", 1300, 690, "Lane_SIE"],
  ["serviceTask", "S_Marcar", "Marcar la cuota como pagada", 1460, 515, "Lane_Portal"],
  ["exclusiveGateway", "G_Quedan", "¿Quedan cuotas?", 1610, 515, "Lane_Portal"],
  ["endEvent", "Fin", "Completado", 1730, 515, "Lane_Portal"],
];

export const flujos = [
  ["F01", "Inicio.d", "G_Quien.b", "", [[350, 515]]],
  ["F02", "G_Quien.a", "T_Cliente.b", "El cliente", [], [358, 240, 56]],
  ["F03", "G_Quien.d", "T_Solicitar.i", "Facturación", [], [380, 304, 62]],
  ["F04", "T_Cliente.d", "S_Registrar.a", "", [[670, 145]]],
  ["F05", "T_Solicitar.b", "S_Registrar.i", "", [[510, 515]]],
  ["F06", "S_Registrar.d", "G_Acepta.i"],
  ["F07", "G_Acepta.a", "T_Error.b", "No", [], [828, 440, 16]],
  ["F08", "T_Error.i", "T_Solicitar.d"],
  ["F09", "G_Acepta.d", "S_Emitir.a", "Sí", [[980, 515]], [860, 496, 14]],
  ["F10", "S_Emitir.d", "S_Publicar.b", "", [[1140, 690]]],
  ["F11", "S_Publicar.a", "T_Pagar.b"],
  ["F12", "T_Pagar.d", "S_Pago.a", "", [[1300, 145]]],
  ["F13", "S_Pago.d", "S_Marcar.b", "", [[1460, 690]]],
  ["F14", "S_Marcar.d", "G_Quedan.i"],
  ["F15", "G_Quedan.b", "S_Emitir.b", "Sí: siguiente cuota", [[1610, 785], [980, 785]], [1618, 572, 100]],
  ["F16", "G_Quedan.d", "Fin.i", "No", [], [1650, 496, 16]],
];

export const notas = [
  { id: "Nota_Auspicios", x: 1350, y: 262, w: 220, h: 78, texto: "En stands y auspicios, la factura se solicita de nuevo por cada cuota." },
  { id: "Nota_Anulada", x: 1600, y: 262, w: 200, h: 78, texto: "Si el SIE anula una factura, aparece en la tarjeta «Facturas anuladas»." },
];

export const etiquetas = { G_Quien: [262, 285, 76, 27], G_Acepta: [785, 545, 74, 27], G_Quedan: [1560, 455, 100, 14] };
