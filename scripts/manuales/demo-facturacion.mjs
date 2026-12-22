/** Filas de Facturacion de DEMOSTRACION (empresas ficticias) para las capturas de los manuales. */
const EMISION = "2026-12-10T15:00:00.000Z";

/** Cuota: situacion = "pendiente" | "facturada" | "pagada" | "anulada". */
function cuota(id, numero, monto, vence, situacion = "pendiente", solicitado = 0) {
  const emitida = situacion === "facturada" || situacion === "pagada";
  const conDocumento = situacion !== "pendiente";
  return {
    id: `${id}-c${numero}`, numero, monto, fechaVencimiento: `${vence}T05:00:00.000Z`,
    estado: situacion === "pagada" ? "pagado" : "pendiente", comprobante: null,
    comprobanteFiscal: conDocumento ? { tipo: "factura", numero: `F001-0000${numero}23`, url: "/demo/factura.pdf", at: EMISION, by: null } : null,
    documentoSie: emitida ? "/demo/factura.pdf" : null, documentoSieAnulado: situacion === "anulada",
    documentoSieJustificacion: situacion === "anulada" ? "Dirección fiscal incorrecta" : null, documentoSieFechaEmision: conDocumento ? EMISION : null,
    iimpDocumento: null, montoSolicitado: solicitado,
  };
}

function fila(id, standCode, empresa, cambios) {
  const base = {
    id, solicitudId: `${id}-demo-0000`, tipo: "manual", estado: "pendiente", moneda: "USD", modoPago: "cuotas", planCliente: true, standCode,
    correoSolicitante: `contacto@${empresa.toLowerCase().split(" ")[0]}.pe`, empresaFacturacion: empresa, requisitos: null, iimpContrato: null, iimpCuentaCorriente: null,
    tipoSolicitud: "reserva_stand", ocultarFechasCuotas: false, pendienteAprobacionLegal: false, facturacionAnticipada: false, comprobanteSolicitado: "factura",
    tipoDocumentoFacturacion: "RUC", rucFacturacion: "20999999991", createdAt: "2026-12-09T15:20:00.000Z", solicitudEstado: "pendiente_pago", programada: null,
    ...cambios,
  };
  return { ...base, montoTotal: base.cuotas.reduce((t, c) => t + c.monto, 0) };
}

const OC = { oc: true, cuota: 1 };

export const SIN_SOLICITUD = fila("a1000001", "A-12", "MINERA ANDINA DEMO S.A.C.", { cuotas: [cuota("a1", 1, 4389.6, "2027-01-15"), cuota("a1", 2, 4389.6, "2027-06-15")] });
export const ANTICIPADA = fila("a1000002", "B-07", "SERVICIOS COSTA DEMO S.A.", { pendienteAprobacionLegal: true, facturacionAnticipada: true, cuotas: [cuota("a2", 1, 8779.2, "2027-06-15")] });
export const REQUISITOS_PENDIENTES = fila("a1000003", "C-31", "PERFORACIONES DEMO S.R.L.", { iimpContrato: "1000201", iimpCuentaCorriente: "5201", cuotas: [cuota("a3", 1, 5451.6, "2027-01-15"), cuota("a3", 2, 5451.6, "2027-06-15")] });
export const ENVIADA = fila("a1000004", "D-05", "INGENIERÍA NORTE DEMO S.A.C.", { iimpContrato: "1000202", iimpCuentaCorriente: "5202", requisitos: OC, cuotas: [cuota("a4", 1, 4389.6, "2027-01-15"), cuota("a4", 2, 4389.6, "2027-06-15")] });
export const EMITIDA = fila("a1000005", "E-18", "EQUIPOS SUR DEMO S.A.", { iimpContrato: "1000203", iimpCuentaCorriente: "5203", requisitos: OC, cuotas: [cuota("a5", 1, 5451.6, "2026-12-15", "facturada"), cuota("a5", 2, 5451.6, "2027-06-15")] });
export const COMPLETADA = fila("a1000006", "F-02", "LABORATORIO CENTRAL DEMO S.A.C.", { estado: "pagado", iimpContrato: "1000204", iimpCuentaCorriente: "5204", requisitos: { ninguna: true, cuota: 1 }, cuotas: [cuota("a6", 1, 8779.2, "2026-12-15", "pagada")] });
export const REGULARES = [SIN_SOLICITUD, ANTICIPADA, REQUISITOS_PENDIENTES, ENVIADA, EMITIDA, COMPLETADA];

const PI = { tipoSolicitud: "reserva_empresa", planCliente: false };
export const PI_NUEVA = fila("b1000001", "P-01, P-02, P-03", "PABELLÓN PAÍS DEMO GMBH", { ...PI, comprobanteSolicitado: "boleta", tipoDocumentoFacturacion: "RUT", rucFacturacion: "DE-000111", cuotas: [cuota("b1", 1, 21000, "2027-01-15"), cuota("b1", 2, 21000, "2027-06-15")] });
export const PI_PROGRAMADA = fila("b1000002", "P-10, P-11", "PABELLÓN NÓRDICO DEMO AB", { ...PI, programada: { fechaProgramada: "2027-01-12T14:00:00.000Z", estado: "pendiente", ultimoError: null, cuotaId: "b2-c1" }, cuotas: [cuota("b2", 1, 28000, "2027-01-15")] });
export const PI_ENVIADA = fila("b1000003", "P-20", "PABELLÓN AUSTRAL DEMO PTY", { ...PI, iimpContrato: "1000301", iimpCuentaCorriente: "5301", requisitos: { ninguna: true, cuota: 1 }, cuotas: [cuota("b3", 1, 14000, "2027-01-15")] });
export const INTERNACIONALES = [PI_NUEVA, PI_PROGRAMADA, PI_ENVIADA];

const AUS = { tipoSolicitud: "reserva_empresa_auspicio", planCliente: false };
export const AUS_NUEVA = fila("c1000001", "G-14", "BANCO DEMO S.A.", { ...AUS, cuotas: [cuota("c1", 1, 23600, "2027-01-15"), cuota("c1", 2, 23600, "2027-05-15")] });
export const AUS_PARCIAL = fila("c1000002", "Solo auspicio", "SEGUROS DEMO S.A.", { ...AUS, iimpContrato: "1000401", iimpCuentaCorriente: "5401", requisitos: OC, cuotas: [cuota("c2", 1, 11800, "2027-01-10", "pendiente", 11800), cuota("c2", 2, 11800, "2027-01-20")] });
export const AUSPICIOS = [AUS_NUEVA, AUS_PARCIAL];

/** Respuesta de /api/facturacion/listar y /api/pagos/listar segun los filtros de la pantalla. */
export function listar(filas, url) {
  const p = new URL(url).searchParams;
  const factura = (r) => r.cuotas.some((c) => c.comprobanteFiscal && !c.documentoSieAnulado);
  const reglas = {
    sin_solicitud: (r) => !r.iimpContrato, con_solicitud_sin_factura: (r) => r.iimpContrato && !factura(r), con_factura: factura, sin_factura: (r) => !factura(r),
    anulada: (r) => r.cuotas.some((c) => c.documentoSieAnulado),
  };
  const regla = reglas[p.get("requerimiento")] ?? (() => true);
  const data = filas.filter(regla);
  return { data, total: data.length };
}
