/**
 * Datos de DEMOSTRACION de Debida Diligencia para las capturas de los manuales. Empresas y personas inventadas.
 * Los criterios de la matriz se leen de src/lib/shared/constants.ts para que siempre coincidan con el portal.
 */
import { readFileSync } from "node:fs";

const CRITERIOS = [...readFileSync("src/lib/shared/constants.ts", "utf8").matchAll(
  /\{ codigo: ("[a-z_]+"|DD_MATRIZ_LISTA_\w+), label: "([^"]+)", grupo: DD_MATRIZ_GRUPOS_LISTA\.(\w+), color: DD_MATRIZ_COLORES\.(\w+)/g,
)].map(([, codigo, label, grupo, color]) => ({
  codigo: codigo.startsWith('"') ? codigo.slice(1, -1) : codigo.replace("DD_MATRIZ_LISTA_", "").toLowerCase(), label, grupo, color: color.toLowerCase(),
}));

const EVENTO = { id: "ev-demo", nombre: "PERUMIN 2027", anio: "2027" };
const DIA = (n, hora = "15:00") => `2026-12-${String(n).padStart(2, "0")}T${hora}:00.000Z`;

/** Una empresa con sus vinculos. `etapa` define hasta donde avanzo la evaluacion. */
const caso = (n, razonSocial, ruc, estado, extra = {}) => ({
  id: `exp-${n}`, codigo: `DD-2026-90${String(n).padStart(2, "0")}`, razonSocial, ruc, estado, dia: 8 + n, pais: "Perú", ambito: "nacional", completos: true, sig: null, rep: null, legal: null, final: null, observaciones: [], ...extra,
});
export const RECIBIDA = caso(8, "MINERA ANDINA DEMO S.A.C.", "20999999991", "doc_recibida", { completos: false });
export const EN_REVISION = caso(7, "TECNOLOGÍA MINERA DEMO S.A.", "20999999992", "en_revision", { sig: ["aceptado", "sin_observaciones"] });
export const LISTA = caso(6, "EQUIPOS DEL SUR DEMO S.A.C.", "20999999993", "en_revision", { sig: ["aceptado", "sin_observaciones"], rep: ["aceptado", "sin_observaciones"] });
export const EN_LEGAL = caso(5, "PABELLÓN PAÍS DEMO GMBH", "DE999999999", "en_legal", { pais: "Alemania", ambito: "extranjero", sig: ["observado", "requiere_dd_reforzada"], rep: ["observado", "observado"], legal: "pendiente" });
export const OBSERVADA = caso(4, "CONSTRUCTORA DEMO S.A.C.", "20999999994", "observada", { final: "documentacion_observada" });
export const APTA = caso(3, "SERVICIOS DEMO E.I.R.L.", "20999999995", "aprobada", { sig: ["aceptado", "sin_observaciones"], rep: ["aceptado", "sin_observaciones"], final: "apto" });
/** Observada por Legal: espera la decision de Gerencia (solo para la captura de esa ventana). */
export const EN_GERENCIA = { ...EN_LEGAL, id: "exp-55", codigo: "DD-2026-9055", decisionLegal: "rechazar" };
export const CASOS = [RECIBIDA, EN_REVISION, LISTA, EN_LEGAL, OBSERVADA, APTA];

const SUJETOS = [
  { tipo: "empresa" },
  { tipo: "representante", nombre: "ANA DEMO ROJAS", doc: "00000001", cargo: "Gerencia general" },
  { tipo: "beneficiario", nombre: "LUIS DEMO PAZ", doc: "00000002", cargo: "Socio" },
];
export const VINCULOS = CASOS.flatMap((e) => SUJETOS.map((s) => ({
  id: `${e.id}-${s.tipo}`, e, tipo: s.tipo, nombre: s.nombre ?? e.razonSocial, tipoDocumento: s.nombre ? "DNI" : e.ambito === "nacional" ? "RUC" : "RUT", documento: s.doc ?? e.ruc, cargo: s.cargo ?? null,
})));
export const vinculo = (id) => VINCULOS.find((v) => v.id === id) ?? VINCULOS[0];
export const expediente = (id) => [...CASOS, EN_GERENCIA].find((e) => e.id === id) ?? EN_REVISION;

export const fila = (v) => ({
  id: v.id, expedienteId: v.e.id, eventoId: EVENTO.id, eventoLabel: EVENTO.nombre, codigo: v.e.codigo, expedienteEstado: v.e.estado, empresaRazonSocial: v.e.razonSocial, empresaRuc: v.e.ruc,
  empresaTipoDocumento: v.e.ambito === "nacional" ? "RUC" : "RUT", motivo: "exhibidor", eventoProyecto: null, fechaIngreso: DIA(v.e.dia), expedienteDecisionLegal: v.e.legal === "pendiente" ? null : v.e.legal,
  tipo: v.tipo, origen: "automatico", nombre: v.nombre, tipoDocumento: v.tipoDocumento, documento: v.documento, cargo: v.cargo, ambito: v.e.ambito, pais: v.e.pais,
  sigResultado: v.e.sig?.[0] ?? null, sigConclusion: v.e.sig?.[1] ?? null, sigFecha: v.e.sig ? DIA(v.e.dia + 1) : null, repResultado: v.e.rep?.[0] ?? null, repConclusion: v.e.rep?.[1] ?? null, repFecha: v.e.rep ? DIA(v.e.dia + 2) : null,
  cmpResultado: null, cmpConclusion: null, cmpFecha: null, resultadoFinal: v.tipo === "empresa" ? v.e.final : v.e.final === "apto" ? "apto" : null, finalFecha: v.e.final ? DIA(v.e.dia + 3) : null,
  reputacionCasos: v.e.rep ? 1 : 0, reputacionPendientes: 0, reputacionEnAnalisis: 0, reputacionConHallazgos: v.e.rep?.[0] === "observado" ? 1 : 0, updatedAt: DIA(v.e.dia + 3),
});

/** GET matriz-evaluacion: filtra por empresa, expediente y texto. */
export function listarMatriz(url) {
  const q = new URL(url).searchParams;
  const texto = (q.get("search") ?? q.get("q") ?? "").toLowerCase();
  const filas = VINCULOS.filter((v) => (!q.get("expedienteId") || v.e.id === q.get("expedienteId"))
    && (!q.get("tipo") || q.get("tipo") === "todas" || v.tipo === q.get("tipo")) && `${v.nombre} ${v.e.razonSocial} ${v.documento}`.toLowerCase().includes(texto)).map(fila);
  const total = q.get("porEmpresa") === "true" ? new Set(filas.map((v) => v.expedienteId)).size : filas.length;
  return { data: filas, total, page: 1, perPage: 100, totalPages: 1, paises: [{ pais: "Perú", total: 5 }, { pais: "Alemania", total: 1 }], nuevas: 0 };
}

const contar = (f) => Object.entries(VINCULOS.map(fila).reduce((a, v) => ({ ...a, [f(v) ?? ""]: (a[f(v) ?? ""] ?? 0) + 1 }), {})).map(([valor, total]) => ({ valor: valor || null, total }));
export const RESUMEN = {
  empresas: CASOS.length, total: VINCULOS.length, resultadoFinal: contar((v) => v.resultadoFinal),
  resultadoFinalEmpresas: [["documentacion_recibida", 1], ["en_revision", 3], ["documentacion_observada", 1], ["apto", 1]].map(([valor, total]) => ({ valor, total })),
  ambito: contar((v) => v.ambito), tipo: contar((v) => v.tipo), paises: [{ pais: "Perú", total: 15 }, { pais: "Alemania", total: 3 }], sig: contar((v) => v.sigResultado), reputacional: contar((v) => v.repResultado), compliance: [],
  requierenReforzada: 3, pendientesCompliance: 3, enRevision: 9,
};

const bloque = (r, dia, responsable, texto) => ({ fecha: r ? DIA(dia) : null, responsable: r ? responsable : null, resultado: r?.[0] ?? null, observaciones: r ? texto : null, conclusion: r?.[1] ?? null });
/** GET matriz-evaluacion/detalle */
export const detalleVinculo = (id) => {
  const v = vinculo(id);
  const listas = CRITERIOS.filter((c) => (v.tipo === "empresa" ? c.grupo !== "PERSONA_VINCULADA" : c.grupo !== "EMPRESA_NACIONAL") && (c.color === "comun" || c.color === v.e.ambito));
  return {
    id: v.id, tipo: v.tipo, origen: "automatico", nombre: v.nombre, tipoDocumento: v.tipoDocumento, documento: v.documento, nacionalidad: v.tipo === "empresa" ? null : v.e.pais, cargo: v.cargo, ambito: v.e.ambito, ambitoEditado: false, pais: v.e.pais, paisEditado: false,
    expediente: {
      expedienteId: v.e.id, eventoId: EVENTO.id, codigo: v.e.codigo, estado: v.e.estado, empresaRazonSocial: v.e.razonSocial, empresaRuc: v.e.ruc, empresaTipoDocumento: "RUC", paisConstitucion: v.e.pais, actividadEconomica: "Productos y equipos manufacturados",
      tipoRelacionComercial: ["exhibidor"], motivo: "exhibidor", eventoProyecto: EVENTO.nombre, fechaIngreso: DIA(v.e.dia), revisadoPor: "sig@iimp.org.pe", fechaRevision: DIA(v.e.dia + 1), decisionLegal: null,
    },
    generales: { fechaInicioActividades: "2015-03-10", estadoContribuyente: "ACTIVO", direccionLegal: "Av. Ejemplo 123, San Isidro, Lima", actividadEconomica: "Productos y equipos manufacturados", motivo: "exhibidor", eventoProyecto: EVENTO.nombre, paisEmpresa: v.e.pais, historialIimp: null, beneficioMutuo: null },
    listas: listas.map((c) => ({ codigo: c.codigo, label: c.label, color: c.color, valor: v.e.sig ? (/^(central_riesgo|bancarizado)/.test(c.codigo) ? "si" : "no") : null, observacion: v.e.sig ? "Sin registros en la fuente consultada." : null })),
    sig: bloque(v.e.sig, v.e.dia + 1, "sig@iimp.org.pe", "Sin hallazgos relevantes."), reputacional: bloque(v.e.rep, v.e.dia + 2, "comunicaciones@iimp.org.pe", "Sin noticias negativas."), compliance: bloque(null),
    resultadoFinal: v.e.final, finalFecha: v.e.final ? DIA(v.e.dia + 3) : null, finalPor: v.e.final ? "sig@iimp.org.pe" : null, finalComentario: null, adjuntos: [],
    permisos: { editarIdentidad: true, editarGenerales: true, editarListas: true, editarSig: true, editarReputacional: true, editarConclusionReputacional: true, editarCompliance: true, editarFinal: true, complianceDesbloqueado: false, puedeEliminar: false, usarAsistenteIa: true, observacionCriterioObligatoria: false },
    updatedAt: DIA(v.e.dia + 1),
  };
};

const EMPRESA = (e) => ({ id: `emp-${e.id}`, ruc: e.ruc, tipoDocumento: e.ambito === "nacional" ? "RUC" : "RUT", razonSocial: e.razonSocial, nombreComercial: null, sitioWeb: "www.empresademo.pe", emailContacto: "contacto@empresademo.pe", representanteLegalNombre: "ANA DEMO ROJAS", representanteLegalDni: "00000001", representanteCorreo: "ana@empresademo.pe", logoUrl: null, cuentaActiva: true });
const BENEFICIARIO = { id: "ben-1", orden: 1, nombre: "LUIS DEMO PAZ", documento: "00000002", tipoDocumento: "DNI", nacionalidad: "Perú", porcentaje: 60, tipoVinculoPersona: "beneficiario_final" };
const documento = (tipo, nombre, estado = "cargado", observacion = null) => ({ id: `doc-${tipo}`, tipo, nombre, url: `/demo/${nombre}`, estado, observacion, updatedAt: DIA(12), versiones: [{ id: `ver-${tipo}`, version: 1, nombre, url: `/demo/${nombre}`, creadoPor: "ana@empresademo.pe", createdAt: DIA(12) }] });
export const documentos = (e) => [
  documento("ficha_ruc", "ficha-ruc.pdf"),
  e.estado === "observada" ? documento("poderes", "vigencia-de-poderes.pdf", "observado", "La vigencia de poderes tiene más de 3 meses. Sube una actualizada.") : documento("poderes", "vigencia-de-poderes.pdf"),
  documento("identidad_representante", "dni-representante.pdf"), documento("declaracion_jurada", "declaracion-jurada.pdf"),
];
/** GET detalle (expediente completo) */
export const detalleExpediente = (e) => ({
  id: e.id, empresaId: `emp-${e.id}`, eventoId: EVENTO.id, codigo: e.codigo, estado: e.estado, origen: "flujo_regular", estadoOrigen: null, eventoProyecto: null, motivoImportacion: null, tipoRelacionComercial: ["exhibidor"], tipoRelacionComercialOtro: null,
  actividadEconomica: "Productos y equipos manufacturados", actividadEconomicaOtro: null, paisConstitucion: e.pais, sitioWeb: "www.empresademo.pe", emailRepresentante: "ana@empresademo.pe", aceptaDatos: true, aceptaVerificacion: true, declaraVerdad: true,
  vinculosCompletos: e.completos, vinculosCompletosPor: e.completos ? "sig@iimp.org.pe" : null, vinculosCompletosEn: e.completos ? DIA(e.dia + 1) : null, representanteNombre: "ANA DEMO ROJAS", representanteTipoDocumento: "DNI", representanteDocumento: "00000001", representanteNacionalidad: e.pais,
  fechaEnvio: DIA(e.dia), fechaRevision: DIA(e.dia + 1), fechaAprobacion: e.estado === "aprobada" ? DIA(14) : null, fechaVencimiento: e.estado === "aprobada" ? "2027-06-14T15:00:00.000Z" : null, fechaRechazo: null, revisadoPor: "sig@iimp.org.pe",
  motivoRechazo: e.estado === "observada" ? "Actualiza la vigencia de poderes." : e.legal ? "Coincidencia de nombre en una lista internacional. Se pide opinión legal." : null, fechaDerivacionLegal: e.legal ? DIA(16) : null, derivadoLegalPor: e.legal ? "sig@iimp.org.pe" : null, informeLogisticaUrl: null, fechaLegal: e.decisionLegal ? DIA(18) : null, legalRevisor: e.decisionLegal ? "legal@iimp.org.pe" : null, decisionLegal: e.decisionLegal ?? null,
  motivoLegal: e.legal ? "Coincidencia de nombre en una lista internacional. Se pide opinión legal." : null, informeLegalNombre: null, informeLegalUrl: null, comentarioInternoLegal: null, respuestaLegalCliente: null, fechaRespuestaLegal: null, creadoPor: "ana@empresademo.pe", actualizadoPor: null, createdAt: DIA(e.dia), updatedAt: DIA(e.dia + 1),
  empresa: EMPRESA(e), evento: EVENTO, beneficiarios: [{ ...BENEFICIARIO, nacionalidad: e.pais }], documentos: documentos(e), requiereRevalidacion: false, declaracionVigenciaEstado: null,
  observaciones: e.estado === "observada" ? [{ id: "obs-1", area: "logistica", documentoTipo: "poderes", vinculoTipo: null, beneficiarioId: null, vinculoNombre: null, texto: "La vigencia de poderes tiene más de 3 meses. Sube una actualizada.", estado: "abierta", creadoPor: "sig@iimp.org.pe", fechaResolucion: null, createdAt: DIA(15) }] : [],
  reputacion: [],
});
/** Fila de las bandejas de Legal, SIG e informes. */
export const filaBandeja = (e) => {
  const d = detalleExpediente(e);
  return {
    ...Object.fromEntries(["id", "codigo", "estado", "requiereRevalidacion", "declaracionVigenciaEstado", "origen", "estadoOrigen", "eventoProyecto", "motivoImportacion", "tipoRelacionComercial", "empresa", "beneficiarios", "fechaEnvio", "fechaAprobacion", "fechaVencimiento", "revisadoPor", "motivoRechazo", "decisionLegal", "motivoLegal", "fechaLegal", "fechaDerivacionLegal"].map((k) => [k, d[k]])),
    eventoNombre: EVENTO.nombre, fechaInicio: d.createdAt, fechaCreacion: d.createdAt, solicitudesAlquiler: 1, documentoCargados: 4, documentoTotal: 4, documentos: d.documentos.map((x) => ({ tipo: x.tipo, nombre: x.nombre, url: x.url, estado: x.estado, version: 1 })),
    observacionesAbiertas: d.observaciones.length, reputacionCasos: 3, reputacionEstado: null, reputacionPendientes: 0, reputacionSinHallazgos: e.legal ? 2 : 3, reputacionConHallazgos: e.legal ? 1 : 0, reputacionRequiereInformacion: 0,
  };
};
export const bandeja = (casos) => ({
  data: casos.map(filaBandeja), total: casos.length, page: 1, perPage: 10, totalPages: 1,
  resumen: { total: casos.length, pendientes: 0, documentacionRecibida: 0, enRevision: casos.length, observadas: 0, aprobadas: 0, revalidacionPendiente: 0, vencidas: 0, rechazadas: 0 },
});

const casoReputacion = (v, estado, resultado = null) => ({
  id: `rep-${v.id}`, expedienteId: v.e.id, codigo: v.e.codigo, empresa: { razonSocial: v.e.razonSocial, ruc: v.e.ruc }, vinculoId: v.id, vinculoTipo: v.tipo, vinculoNombre: v.nombre, vinculoDocumento: v.documento, nombreARevisar: v.nombre, cargo: v.cargo, nacionalidad: v.e.pais, sitioWeb: "www.empresademo.pe",
  estado, resultado, comentario: resultado ? "Sin noticias negativas." : null, linkHallazgos: null, derivadoPor: "sig@iimp.org.pe", fechaDerivacion: DIA(17), revisor: resultado ? "comunicaciones@iimp.org.pe" : null, fechaCierre: resultado ? DIA(18) : null, observacionesAbiertas: 0,
});
export const REPUTACION = () => {
  const grupo = (e, estados) => {
    const casos = VINCULOS.filter((v) => v.e === e).map((v, i) => casoReputacion(v, ...estados[i]));
    const pendientes = casos.filter((c) => !c.resultado).length;
    return { expedienteId: e.id, codigo: e.codigo, empresa: casos[0].empresa, casos, totalCasos: casos.length, pendientes, cerrados: casos.length - pendientes, fechaDerivacion: DIA(17) };
  };
  const data = [grupo(EN_REVISION, [["en_analisis"], ["por_revisar"], ["por_revisar"]]), grupo(LISTA, [["en_analisis"], ["sin_hallazgos", "aceptado"], ["sin_hallazgos", "aceptado"]])];
  return { data, total: data.length, page: 1, perPage: 10, totalPages: 1 };
};
export const CONFIGURACION = {
  plazoDiasHabiles: 3, estadoCierreAutomatico: "sin_respuesta", exigirEvidencia: true, permitirNaSinEvidencia: true, revalidacionDeclaracion: true, noAptoBloqueaEmpresa: true, legalSoloDerivacionSig: true, vigenciaMeses: 6, permitirReutilizacionVinculo: true, asistenteIaHabilitado: true, exigirObservacionCriterio: false,
  manualUrl: null, reglamentoUrl: null, plantillaInformeUrl: null, linkListasUrl: null, updatedBy: "sig@iimp.org.pe", updatedAt: DIA(10),
};
