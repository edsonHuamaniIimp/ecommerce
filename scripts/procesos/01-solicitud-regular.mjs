/** Proceso "Solicitud regular de stand". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "SolicitudRegular";
export const nombre = "Solicitud regular de stand";
export const ancho = 1700;

export const carriles = [
  ["Lane_Cliente", "Cliente", 60, 170],
  ["Lane_Asociado", "Asociado (IIMP)", 230, 270],
  ["Lane_SGC", "Legal y Gerencia (SGC)", 500, 180],
  ["Lane_Portal", "Portal (automático)", 680, 220],
  ["Lane_Facturacion", "Facturación (IIMP)", 900, 140],
];

/* tipo, id, nombre, centroX, centroY, carril, [documentacion] */
export const nodos = [
  ["startEvent", "Inicio", "Quiere un stand", 235, 145, "Lane_Cliente"],
  ["userTask", "T_Reservar", "Reservar: stand, datos, cuotas y 3 documentos", 350, 145, "Lane_Cliente", "Asistente de reserva: Tus datos, Cuotas, Documentos y Confirmar. Documentos: Ficha RUC, Vigencia de Poder y DNI o Pasaporte del representante legal."],
  ["userTask", "T_Corregir", "Corregir los documentos observados y reenviar", 690, 145, "Lane_Cliente", "Desde Mis reservas. Debe reemplazar todos los documentos observados antes de reenviar."],
  ["userTask", "T_Firmar", "Firmar el contrato en Mis reservas", 1010, 145, "Lane_Cliente", "Firma digital. Si el cliente entrega el PDF firmado, el Asociado puede subirlo en su nombre."],
  ["userTask", "T_Subsanar", "Corregir lo observado y pedir nueva revisión", 1470, 145, "Lane_Cliente", "Sube documentos corregidos o vuelve a firmar el contrato corregido."],

  ["exclusiveGateway", "G_DD", "¿Empresa DD APTA?", 350, 315, "Lane_Asociado"],
  ["userTask", "T_DD", "Coordinar con Debida Diligencia", 350, 440, "Lane_Asociado", "Sin DD APTA el Asociado no puede revisar ni enviar el contrato."],
  ["userTask", "T_Revisar", "Revisar los documentos del cliente", 530, 315, "Lane_Asociado"],
  ["exclusiveGateway", "G_Decision", "¿Qué decide?", 690, 315, "Lane_Asociado"],
  ["endEvent", "Fin_Rechazo", "Solicitud rechazada", 690, 440, "Lane_Asociado", "El cliente puede pedir una re-evaluación, que atiende el administrador."],
  ["userTask", "T_Enviar", "Enviar el contrato para la firma", 850, 315, "Lane_Asociado", "Botón Enviar contrato: genera el PDF y habilita la firma del cliente."],
  ["exclusiveGateway", "G_Firma", "¿Dónde se firma?", 1010, 315, "Lane_Asociado"],
  ["userTask", "T_Subir", "Subir el contrato firmado por cliente y Gerencia", 1010, 440, "Lane_Asociado", "Exige DD APTA. Queda aprobado sin enviarse al SGC."],
  ["userTask", "T_Aprobar", "Verificar la firma y aprobar", 1165, 315, "Lane_Asociado"],

  ["userTask", "T_Legal", "Legal revisa el contrato y los anexos", 1325, 590, "Lane_SGC"],
  ["exclusiveGateway", "G_Legal", "¿Conforme?", 1470, 590, "Lane_SGC"],
  ["userTask", "T_Gerencia", "Gerencia aprueba el contrato", 1625, 590, "Lane_SGC"],

  ["serviceTask", "S_Expediente", "Crear el expediente y enviarlo al SGC", 1165, 745, "Lane_Portal"],
  ["serviceTask", "S_Orden", "Aprobar la solicitud y generar la orden de pago", 1625, 840, "Lane_Portal"],

  ["subProcess", "P_Cobro", "Facturar y cobrar las cuotas", 1625, 970, "Lane_Facturacion", "Proceso aparte: Facturación y pagos."],
  ["endEvent", "Fin_Pagado", "Stand pagado", 1770, 970, "Lane_Facturacion"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Reservar.i"],
  ["F02", "T_Reservar.b", "G_DD.a"],
  ["F03", "G_DD.b", "T_DD.a", "No", [], [358, 355, 16]],
  ["F04", "T_DD.i", "G_DD.i", "", [[245, 440], [245, 315]]],
  ["F05", "G_DD.d", "T_Revisar.i", "Sí", [], [410, 296, 12]],
  ["F06", "T_Revisar.d", "G_Decision.i"],
  ["F07", "G_Decision.a", "T_Corregir.b", "Observa", [], [700, 240, 56]],
  ["F08", "T_Corregir.i", "T_Revisar.a", "", [[530, 145]]],
  ["F09", "G_Decision.b", "Fin_Rechazo.a", "Rechaza", [], [700, 362, 56]],
  ["F10", "G_Decision.d", "T_Enviar.i", "Conforme", [], [722, 296, 60]],
  ["F11", "T_Enviar.d", "G_Firma.i"],
  ["F12", "G_Firma.a", "T_Firmar.b", "En el portal", [], [1018, 245, 62]],
  ["F13", "T_Firmar.d", "T_Aprobar.a", "", [[1165, 145]]],
  ["F14", "G_Firma.b", "T_Subir.a", "Fuera del sistema", [], [1018, 362, 88]],
  ["F15", "T_Aprobar.b", "S_Expediente.a", "Aprueba", [], [1175, 455, 56]],
  ["F16", "S_Expediente.d", "T_Legal.b", "", [[1325, 745]]],
  ["F17", "T_Legal.d", "G_Legal.i"],
  ["F18", "G_Legal.a", "T_Subsanar.b", "No: devuelve", [], [1478, 455, 68]],
  ["F19", "T_Subsanar.i", "T_Legal.a", "", [[1325, 145]]],
  ["F20", "G_Legal.d", "T_Gerencia.i", "Sí", [], [1523, 571, 12]],
  ["F21", "T_Gerencia.b", "S_Orden.a"],
  ["F22", "T_Subir.b", "S_Orden.i", "", [[1010, 840]]],
  ["F23", "S_Orden.b", "P_Cobro.a"],
  ["F24", "P_Cobro.d", "Fin_Pagado.i"],
];

export const notas = [{ id: "Nota_Cierre", x: 1560, y: 262, w: 200, h: 92, texto: "Si el contrato se firma fuera cuando ya está en el SGC, el Asociado usa «Cerrar con contrato firmado» y pasa directo a la orden de pago." }];

/** Etiquetas de las decisiones: [x, y, ancho, alto]. */
export const etiquetas = { G_DD: [268, 285, 66, 27], G_Decision: [610, 270, 74, 14], G_Firma: [926, 266, 74, 27], G_Legal: [1484, 620, 62, 14] };
