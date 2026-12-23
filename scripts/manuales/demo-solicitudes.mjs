/** Solicitudes de DEMOSTRACION (empresas ficticias) para las capturas de los manuales. */
const CREADA = "2026-12-14T15:20:00.000Z";
const CONTRATO = "2026-12-15T14:05:00.000Z";
const FIRMA = "2026-12-16T16:40:00.000Z";
const APROBADA = "2026-12-17T15:10:00.000Z";
const TOTAL = 8584.5;

const uuid = (prefijo) => `${prefijo}-0000-4000-8000-000000000000`;
export const doc = (id, extra) => ({
  id, url: `/uploads/demo/${id}.pdf`, nombre: `${id}.pdf`, userId: "cliente-demo", uploadedBy: "contacto@empresademo.pe",
  categoria: "anexo", requisito: null, origen: null, estado: "activo", motivoObservacion: null, observadoPor: null,
  observadoAt: null, sgcObservationId: null, sgcDocumentId: null, sgcTitle: null, sgcPieceId: null, createdAt: CREADA, ...extra,
});
const RUC = doc("ficha-ruc", { requisito: "ficha-ruc" });
const VIGENCIA = doc("vigencia-poder", { requisito: "vigencia-poder" });
const DNI = doc("dni-representante", { requisito: "dni-representante" });
export const ANEXOS = [RUC, VIGENCIA, DNI];
export const CONTRATO_ADMIN = doc("contrato-admin", {
  userId: null, uploadedBy: "sistema", categoria: "contrato", origen: "generado",
  nombre: "Contrato de exhibicion (50% / 50%).pdf", createdAt: CONTRATO,
});
export const CONTRATO_FIRMADO = doc("contrato-firmado", { categoria: "contrato_firmado", nombre: "contrato-firmado.pdf", createdAt: FIRMA });

export const CUOTAS = [
  { numero: 1, porcentaje: 50, monto: 4292.25, fechaVencimiento: "2027-01-15" },
  { numero: 2, porcentaje: 50, monto: 4292.25, fechaVencimiento: "2027-06-15" },
];

function dd(id, apta) {
  return {
    solicitudId: id, empresaId: "empresa-demo", empresaRazonSocial: null, expedienteId: "dd-demo", codigo: "DD-2026-I0000",
    estado: apta ? "aprobado" : "en_revision", resultado: apta ? "apto" : null, estadoEvaluacion: null, vigente: apta,
    aptoParaContratar: apta, requiereDeclaracionVigencia: false, declaracionVigenciaEstado: null, mensaje: null,
  };
}

export function solicitud(prefijo, { empresa, stand, asociado = "pendiente", comentario = null, apta = true, docs = ANEXOS, ...cambios }) {
  const id = uuid(prefijo);
  const revision = {
    id: `rev-${prefijo}`, solicitudId: id, area: "asociado", estado: asociado, comentario,
    createdBy: asociado === "pendiente" ? null : "asociado@iimp.org.pe", updatedBy: null,
    createdAt: asociado === "pendiente" ? CREADA : APROBADA, updatedAt: asociado === "pendiente" ? CREADA : APROBADA,
  };
  return {
    id, eventoId: null, gessStandId: `stand-${prefijo}`, standCode: stand, standCodes: [stand], standsDetalle: [], standApiId: null,
    tipoStand: "ESTANDAR", medidas: "9 m2", precio: 7275, moneda: "USD", tipoCambio: 1, empresa, pais: "PE", ruc: "20000000001",
    email: "contacto@empresademo.pe", userId: "cliente-demo", tipo: null,
    planCuotas: { modalidad: "2", moneda: "USD", netoLista: 7275, netoDescontado: 7275, igv: 1309.5, total: TOTAL, cuotas: CUOTAS },
    nombreUsuario: "Representante Demo", bloqueId: "E", pabellon: "EXTERIORES", ubicacion: null, documentosCategorias: {},
    empresaMontajistaId: null, empresaMontajistaNombre: null, estado: null, estadoPago: null, estadoSolicitud: "pendiente",
    flgActivo: true, contratoHabilitado: false, recortePlanoUrl: null, documentos: [], imagenes: [], createdAt: CREADA, updatedAt: CREADA,
    docsAdjuntos: docs, docsAdjuntosCount: docs.length, clienteDocsAdjuntosCount: docs.filter((d) => d.userId).length,
    docsAdminCount: docs.filter((d) => !d.userId).length, revisiones: [revision], reevaluaciones: [], revisionAsociado: revision,
    revisionLegal: null, tieneFacturacion: false, tipoFacturacion: null, facturacionId: null, facturacionAnticipadaAt: null,
    contratoTitular: null, rucCuenta: "20000000001", sgcEstadoEnvio: null, sgcLifecycleStatus: null, sgcStage: null,
    sgcDevolucionMotivo: null, sgcSubsanacionMotivo: null, sgcSubsanacionModo: null, sgcObservaciones: [], sgcDocumentosEnviados: false,
    sgcEnabled: true, sgcVinculo: null, ddEstado: dd(id, apta), ...cambios,
  };
}

export const NUEVA = solicitud("a1b2c3d4", { empresa: "EMPRESA DEMO S.A.C.", stand: "E-90" });
export const FIRMADA = solicitud("b2c3d4e5", {
  empresa: "MINERA EJEMPLO S.A.", stand: "E-91", contratoHabilitado: true, docs: [...ANEXOS, CONTRATO_ADMIN, CONTRATO_FIRMADO],
});
export const POR_FIRMAR = solicitud("c3d4e5f6", {
  empresa: "SERVICIOS MUESTRA E.I.R.L.", stand: "E-92", contratoHabilitado: true, docs: [...ANEXOS, CONTRATO_ADMIN],
});
export const NO_APTA = solicitud("d4e5f6a7", { empresa: "CONSTRUCTORA PRUEBA S.A.C.", stand: "E-93", apta: false });
export const OBSERVADA = solicitud("e5f6a7b8", {
  empresa: "EQUIPOS MODELO S.A.", stand: "E-94", asociado: "observado", estadoSolicitud: "observado",
  comentario: "La vigencia de poder está vencida. Sube una vigencia actualizada.",
  docs: [RUC, { ...VIGENCIA, estado: "observado", motivoObservacion: "La vigencia de poder está vencida." }, DNI],
});
export const EN_SGC = solicitud("f6a7b8c9", {
  empresa: "PERFORACIONES DEMO S.A.C.", stand: "E-95", asociado: "aprobado", estadoSolicitud: "en_proceso", contratoHabilitado: true,
  docs: [...ANEXOS, CONTRATO_ADMIN, CONTRATO_FIRMADO], sgcEstadoEnvio: "creado", sgcLifecycleStatus: "draft", sgcStage: "internal-review",
  sgcDocumentosEnviados: true,
});
export const EN_COBRANZA = solicitud("a7b8c9d0", {
  empresa: "LOGISTICA EJEMPLO S.A.C.", stand: "E-96", asociado: "aprobado", estadoSolicitud: "pendiente_pago", estadoPago: "pendiente_pago",
  contratoHabilitado: true, docs: [...ANEXOS, CONTRATO_ADMIN, CONTRATO_FIRMADO], sgcEstadoEnvio: "creado", sgcLifecycleStatus: "active",
  sgcStage: "validity", sgcDocumentosEnviados: true, tieneFacturacion: true, facturacionId: "fact-demo",
});
/** Con documentos adicionales: uno del cliente y uno que adjunto el Asociado (no va en FILAS: solo su captura). */
export const CON_ADICIONALES = solicitud("b8c9d0e1", {
  empresa: "EMPRESA DEMO S.A.C.", stand: "E-90",
  docs: [
    ...ANEXOS,
    doc("poder-especial", { nombre: "Poder especial.pdf" }),
    doc("carta-stand", { nombre: "Carta de autorización.pdf", origen: "subido_asociado", uploadedBy: "asociado@iimp.org.pe", createdAt: FIRMA }),
  ],
});
export const FILAS = [NUEVA, FIRMADA, POR_FIRMAR, NO_APTA, OBSERVADA, EN_SGC, EN_COBRANZA];
export const porId = (id) => [...FILAS, CON_ADICIONALES].find((f) => f.id === id) ?? NUEVA;

const paso = (code, name, position, status) => ({ code, name, kind: "approval", position, status, areaId: null, completedBy: null });
export const EXPEDIENTE = {
  contractId: "11111111-2222-4333-8444-555555555555", code: "STAND-E-95-F6A7B8C9", name: "Contrato de separación de stand E-95",
  stage: "internal-review", lifecycleStatus: "draft", areaName: "Legal", contractTypeName: "Separación de stand",
  counterpartyName: "PERFORACIONES DEMO S.A.C.", counterpartyEmail: "contacto@empresademo.pe", counterpartyTaxIdentifier: "20000000001",
  currency: "USD", totalMinorUnits: 858450, startDate: null, endDate: null, version: 1, createdAt: APROBADA, updatedAt: APROBADA,
  documents: [{ documentId: "doc-contrato", category: "contract", title: "Contrato de separación de stand", currentVersionId: "v1" }],
  steps: [paso("legal", "Revisión de Legal", 1, "current"), paso("gerencia", "Aprobación de Gerencia", 2, "pending")],
  history: [{ id: "h1", source: "workflow", title: "Expediente enviado a revisión", detail: "El trámite inició su revisión legal.", actorName: "Portal de Stands", occurredAt: APROBADA }],
  forcedFinalization: { available: true, reason: null, completed: null },
};
export const HISTORIAL = [
  { fecha: APROBADA, area: "Asociado", accion: "Cambio de estado", detalle: "Estado: pendiente → aprobado", usuario: "asociado@iimp.org.pe", esActual: false },
  { fecha: APROBADA, area: "Asociado", accion: "Estado actual", detalle: "Estado: Aprobado", usuario: "asociado@iimp.org.pe", esActual: true },
  { fecha: APROBADA, area: "Legal (SGC)", accion: "Enviado al SGC", detalle: "Expediente enviado a revisión legal", usuario: "Portal de Stands", esActual: false },
];
export const EDICION = (id) => ({
  solicitudId: id, moneda: "USD", total: TOTAL, versionVigente: 1, editable: true, motivoNoEditable: null, porcentajeEntero: true,
  cuotas: CUOTAS.map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: c.fechaVencimiento, estado: "pendiente", bloqueo: null })),
  versiones: [], contrato: { regenera: true, firmado: true, subidoComoArchivo: false },
});

/** Aplica los filtros de la bandeja (tarjetas y buscador) a las filas demo. */
export function filtrarSolicitudes(filas, url) {
  const p = new URL(url).searchParams;
  const texto = (p.get("search") ?? "").toLowerCase();
  const estado = p.get("estado");
  const observadoPor = p.get("observadoPor");
  return filas.filter((f) => {
    if (texto && !`${f.empresa} ${f.standCode} ${f.id}`.toLowerCase().includes(texto)) return false;
    if (estado && f.estadoSolicitud !== estado) return false;
    if (observadoPor === "asociado" && f.revisionAsociado.estado !== "observado") return false;
    if (observadoPor === "legal") return false;
    return true;
  });
}
