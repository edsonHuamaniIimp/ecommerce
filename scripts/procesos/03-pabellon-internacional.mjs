/** Proceso "Reserva de pabellon internacional". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "PabellonInternacional";
export const nombre = "Reserva de pabellón internacional";
export const ancho = 1420;

export const carriles = [
  ["Lane_Admin", "Administrador", 60, 170],
  ["Lane_Firmas", "Cliente y Gerencia", 230, 160],
  ["Lane_Asociado", "Asociado (IIMP)", 390, 170],
  ["Lane_Portal", "Portal (automático)", 560, 170],
  ["Lane_Facturacion", "Facturación (IIMP)", 730, 150],
];

export const nodos = [
  ["startEvent", "Inicio", "Acuerdo con la empresa", 262, 145, "Lane_Admin"],
  ["userTask", "T_Pre", "Pre-reservar los stands (opcional)", 400, 145, "Lane_Admin", "Separa los stands sin crear una solicitud. Se hace en Gestión de Stands > Pre-reservas."],
  ["userTask", "T_Crear", "Crear la reserva: empresa, stands, descuento y cuotas", 570, 145, "Lane_Admin", "Reservas > Reservar para empresa."],
  ["serviceTask", "S_Generar", "Generar el contrato y la orden de pago", 740, 645, "Lane_Portal"],
  ["parallelGateway", "G_Par", "", 890, 645, "Lane_Portal"],
  ["userTask", "T_Descargar", "Descargar el contrato y enviarlo a firmar", 890, 475, "Lane_Asociado"],
  ["userTask", "T_Firmar", "Firmar el contrato", 1050, 310, "Lane_Firmas"],
  ["userTask", "T_Subir", "Subir el PDF y marcar las dos firmas", 1210, 475, "Lane_Asociado", "Solicitudes PI > Revisar > Subir contrato firmado por el cliente. Marcar Firmado por el cliente y Firmado por Gerencia."],
  ["serviceTask", "S_Aprobar", "Aprobar la solicitud sin enviarla al SGC", 1210, 645, "Lane_Portal"],
  ["endEvent", "Fin_Aprobada", "Solicitud aprobada", 1370, 645, "Lane_Portal"],
  ["subProcess", "P_Cobro", "Facturar y cobrar las cuotas", 890, 805, "Lane_Facturacion", "Proceso aparte: Facturación y pagos. No espera la firma del contrato."],
  ["endEvent", "Fin_Pagado", "Stands pagados", 1050, 805, "Lane_Facturacion"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Pre.i"],
  ["F02", "T_Pre.d", "T_Crear.i"],
  ["F03", "T_Crear.d", "S_Generar.a", "", [[740, 145]]],
  ["F04", "S_Generar.d", "G_Par.i"],
  ["F05", "G_Par.a", "T_Descargar.b"],
  ["F06", "T_Descargar.d", "T_Firmar.b", "", [[1050, 475]]],
  ["F07", "T_Firmar.d", "T_Subir.a", "", [[1210, 310]]],
  ["F08", "T_Subir.b", "S_Aprobar.a"],
  ["F09", "S_Aprobar.d", "Fin_Aprobada.i"],
  ["F10", "G_Par.b", "P_Cobro.a"],
  ["F11", "P_Cobro.d", "Fin_Pagado.i"],
];

export const notas = [
  { id: "Nota_SGC", x: 1330, y: 430, w: 210, h: 92, texto: "El contrato de pabellones no va al SGC. Por eso el PDF se sube siempre con las dos firmas." },
];

export const etiquetas = {};
