/** Subproceso P2.7 "Importar expedientes desde Excel". Formato explicado en scripts/procesos/bpmn.mjs. */
export const id = "DdImportacion";
export const nombre = "P2.7 · Importar expedientes desde Excel";
export const ancho = 1200;

export const carriles = [
  ["Lane_SIG", "SIG / Logística", 60, 180],
  ["Lane_Portal", "Portal (automático)", 240, 170],
];

export const nodos = [
  ["startEvent", "Inicio", "Excel del formulario de Google", 262, 145, "Lane_SIG"],
  ["userTask", "T_Subir", "Subir el archivo Excel", 390, 145, "Lane_SIG", "Matriz DD > Importar. Formato .xlsx."],
  ["serviceTask", "S_Validar", "Validar las filas y buscar empresas repetidas", 390, 320, "Lane_Portal"],
  ["exclusiveGateway", "G_Errores", "¿Corrige las filas con error?", 560, 320, "Lane_Portal"],
  ["userTask", "T_Corregir", "Corregir el archivo", 560, 145, "Lane_SIG"],
  ["userTask", "T_Decidir", "Decidir qué hacer con las empresas repetidas", 760, 145, "Lane_SIG", "RUC repetido, nombre parecido, DD en curso, cerrada o de otro evento."],
  ["userTask", "T_Confirmar", "Revisar el resumen y confirmar", 930, 145, "Lane_SIG"],
  ["serviceTask", "S_Crear", "Crear los expedientes y completar los vacíos", 930, 320, "Lane_Portal", "En las DD existentes no reemplaza datos: solo llena lo que falta."],
  ["userTask", "T_Resultado", "Revisar el resultado y las diferencias", 1120, 145, "Lane_SIG"],
  ["endEvent", "Fin", "Sigue en P2.2", 1260, 145, "Lane_SIG"],
];

export const flujos = [
  ["F01", "Inicio.d", "T_Subir.i"],
  ["F02", "T_Subir.b", "S_Validar.a"],
  ["F03", "S_Validar.d", "G_Errores.i"],
  ["F04", "G_Errores.a", "T_Corregir.b", "Sí"],
  ["F05", "T_Corregir.i", "T_Subir.d"],
  ["F06", "G_Errores.d", "T_Decidir.b", "No"],
  ["F07", "T_Decidir.d", "T_Confirmar.i"],
  ["F08", "T_Confirmar.b", "S_Crear.a"],
  ["F09", "S_Crear.d", "T_Resultado.b"],
  ["F10", "T_Resultado.d", "Fin.i"],
];
export const notas = [{ id: "Nota_Importa", x: 1040, y: 330, w: 290, h: 66, texto: "Las filas con error no se importan. Tampoco se importan conclusiones ni se envían correos." }];
