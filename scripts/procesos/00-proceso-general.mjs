/** Proceso general del portal, de la cuenta al pago (nivel 1). Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "ProcesoGeneral";
export const nombre = "Contratar stands en un evento del IIMP";
export const ancho = 1600;

export const carriles = [
  ["Lane_Cliente", "Cliente", 60, 150],
  ["Lane_DD", "Debida Diligencia", 210, 150],
  ["Lane_Asociado", "Asociado (IIMP)", 360, 150],
  ["Lane_SGC", "Legal y Gerencia (SGC)", 510, 150],
  ["Lane_Facturacion", "Facturación (IIMP)", 660, 150],
  ["Lane_Admin", "Administrador", 810, 200],
];

export const nodos = [
  ["startEvent", "Inicio", "Quiere participar", 245, 135, "Lane_Cliente"],
  ["subProcess", "P1", "P1 · Registrar la cuenta y la empresa", 380, 135, "Lane_Cliente", "El cliente pide su cuenta y un administrador la aprueba, o el administrador la crea."],
  ["parallelGateway", "G_Par", "", 520, 135, "Lane_Cliente"],
  ["subProcess", "P31", "P3.1 · Reservar y entregar documentos", 670, 135, "Lane_Cliente", "Ver el proceso Solicitud regular."],
  ["subProcess", "P2", "P2 · Evaluar la debida diligencia", 520, 285, "Lane_DD", "Ver el proceso Debida diligencia y sus cinco subprocesos."],
  ["exclusiveGateway", "G_DD", "¿Empresa APTA?", 700, 285, "Lane_DD"],
  ["endEvent", "Fin_NoApta", "No puede contratar", 850, 285, "Lane_DD"],
  ["parallelGateway", "G_Une", "", 990, 435, "Lane_Asociado"],
  ["subProcess", "P31b", "P3.1 · Revisar y hacer firmar el contrato", 1130, 435, "Lane_Asociado", "Ver el proceso Solicitud regular."],
  ["subProcess", "P4", "P4 · Aprobar el contrato en el SGC", 1290, 585, "Lane_SGC", "Legal revisa y Gerencia aprueba. Si observan, el Asociado y el cliente corrigen."],
  ["exclusiveGateway", "G_Orden", "", 1430, 735, "Lane_Facturacion"],
  ["subProcess", "P5", "P5 · Facturar y cobrar las cuotas", 1570, 735, "Lane_Facturacion", "Ver el proceso Facturación."],
  ["endEvent", "Fin", "Stand pagado", 1710, 735, "Lane_Facturacion"],
  ["startEvent", "Inicio2", "Hay un acuerdo", 245, 910, "Lane_Admin"],
  ["exclusiveGateway", "G_Tipo", "¿Qué se acordó?", 380, 910, "Lane_Admin"],
  ["subProcess", "P32", "P3.2 · Contratar pabellón", 620, 860, "Lane_Admin", "Ver el proceso Pabellón internacional. El contrato no se envía al SGC."],
  ["subProcess", "P33", "P3.3 · Entregar stands por auspicio", 620, 960, "Lane_Admin", "Ver el proceso Stands y auspicios."],
];

export const flujos = [
  ["F01", "Inicio.d", "P1.i"],
  ["F02", "P1.d", "G_Par.i"],
  ["F03", "G_Par.d", "P31.i"],
  ["F04", "G_Par.b", "P2.a"],
  ["F05", "P2.d", "G_DD.i"],
  ["F06", "G_DD.d", "Fin_NoApta.i", "No"],
  ["F07", "G_DD.b", "G_Une.i", "Sí"],
  ["F08", "P31.d", "G_Une.a"],
  ["F09", "G_Une.d", "P31b.i"],
  ["F10", "P31b.d", "P4.a"],
  ["F11", "P4.d", "G_Orden.a"],
  ["F12", "G_Orden.d", "P5.i"],
  ["F13", "P5.d", "Fin.i"],
  ["F14", "Inicio2.d", "G_Tipo.i"],
  ["F15", "G_Tipo.a", "P32.i", "Pabellón"],
  ["F16", "G_Tipo.b", "P33.i", "Auspicio"],
  ["F17", "P32.d", "G_Orden.b"],
  ["F18", "P33.d", "G_Orden.b"],
];

export const notas = [
  { id: "Nota_DD", x: 760, y: 378, w: 200, h: 48, texto: "Se puede reservar durante la DD, pero no aprobar." },
];
export const etiquetas = { G_Tipo: [300, 868, 60, 28] };
