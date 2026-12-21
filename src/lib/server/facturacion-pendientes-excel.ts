import ExcelJS from "exceljs";
import {
  APROBACION_LEGAL_FACTURACION_LABELS,
  CAMINOS_FACTURACION,
  CAMINOS_FACTURACION_LABELS,
  ETAPAS_COBRANZA_CUOTA_LABELS,
  ETAPAS_SEGUIMIENTO_FACTURACION,
  ETAPAS_SEGUIMIENTO_FACTURACION_DESCRIPCION,
  ETAPAS_SEGUIMIENTO_FACTURACION_LABELS,
  ORDEN_ETAPAS_SEGUIMIENTO_FACTURACION,
  RESPONSABLE_SEGUIMIENTO_FACTURACION_LABELS,
  TRAMOS_CUOTAS_PROXIMAS,
  VISTAS_FACTURACION_LABELS,
  type EtapaSeguimientoFacturacion,
} from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { agregarHoja } from "@/lib/server/reportes-excel";
import type { PendientesCuotaFila, ReportePendientesFacturacion } from "@/domain/models/facturacion-pendientes";

/** AAAA-MM-DD -> DD/MM/AAAA (texto vacio si no hay fecha). */
function fecha(dia: string | null): string {
  if (!dia) return "";
  const [anio, mes, diaMes] = dia.slice(0, 10).split("-");
  return `${diaMes}/${mes}/${anio}`;
}

function siNo(valor: boolean): string {
  return valor ? "SI" : "NO";
}

/** Color suave de la celda "Etapa" (rojo = urgente, ambar = falta un paso, azul = esperando, verde = al dia/pagada). */
const COLOR_ETAPA: Record<EtapaSeguimientoFacturacion, string> = {
  [ETAPAS_SEGUIMIENTO_FACTURACION.PAGO_VENCIDO]: "FFF8D7DA",
  [ETAPAS_SEGUIMIENTO_FACTURACION.SIN_SOLICITUD]: "FFFFF3CD",
  [ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_ANULADA]: "FFF8D7DA",
  [ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_POR_EMITIR]: "FFFFF3CD",
  [ETAPAS_SEGUIMIENTO_FACTURACION.ESPERANDO_PAGO]: "FFDCEBFA",
  [ETAPAS_SEGUIMIENTO_FACTURACION.AL_DIA]: "FFE2F3E5",
  [ETAPAS_SEGUIMIENTO_FACTURACION.PAGADA]: "FFE2F3E5",
};

const ETIQUETA_TRAMO = new Map<string, string>(TRAMOS_CUOTAS_PROXIMAS.map((t) => [t.tramo, t.etiqueta]));

const COLUMNAS_CUOTA = [
  { header: "Empresa", key: "empresa", width: 40 },
  { header: "RUC", key: "ruc", width: 14 },
  { header: "Stand(s)", key: "standCode", width: 22 },
  { header: "Contrato IIMP", key: "iimpContrato", width: 16 },
  { header: "Moneda", key: "moneda", width: 9 },
  { header: "Cuota", key: "cuota", width: 9 },
  { header: "Monto", key: "monto", width: 14 },
  { header: "Vencimiento", key: "vencimiento", width: 13 },
  { header: "Días al vencimiento", key: "dias", width: 12 },
  { header: "Etapa", key: "etapa", width: 20 },
  { header: "Solicitud al SIE", key: "solicitudAlSie", width: 12 },
  { header: "Comprobante", key: "comprobante", width: 22 },
  { header: "Fecha de emisión", key: "fechaEmision", width: 14 },
];

function filaCuota(c: PendientesCuotaFila): Record<string, string | number | null> {
  return {
    empresa: c.empresa,
    ruc: c.ruc ?? "",
    standCode: c.standCode,
    iimpContrato: c.iimpContrato ?? "",
    moneda: c.moneda,
    cuota: `${c.numero} de ${c.totalCuotas}`,
    monto: c.monto,
    vencimiento: fecha(c.fechaVencimiento),
    dias: c.dias,
    etapa: ETAPAS_COBRANZA_CUOTA_LABELS[c.etapa],
    solicitudAlSie: siNo(c.solicitudAlSie),
    comprobante: c.comprobante ?? "",
    fechaEmision: fecha(c.fechaEmision),
  };
}

/** Formato numerico de las columnas de montos y porcentajes. */
function formatearColumnas(hoja: ExcelJS.Worksheet | undefined, montos: string[], porcentajes: string[] = []): void {
  if (!hoja) return;
  for (const clave of montos) hoja.getColumn(clave).numFmt = "#,##0.00";
  for (const clave of porcentajes) hoja.getColumn(clave).numFmt = "0.0\"%\"";
}

/** Excel "Pendientes de facturar": resumen por empresa, detalle por cuota, proximas a vencer y sin orden de pago. */
export async function construirExcelPendientesFacturacion(data: ReportePendientesFacturacion): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "IIMP ContratosStands";
  workbook.created = data.generadoEn;

  /* Hoja principal para la usuaria: una fila por solicitud, en que etapa esta y quien debe actuar. */
  agregarHoja(
    workbook,
    "Seguimiento",
    [
      { header: "Etapa", key: "etapa", width: 38 },
      { header: "¿Quién debe actuar?", key: "responsable", width: 30 },
      { header: "¿Qué falta hacer?", key: "accion", width: 70 },
      { header: "Empresa", key: "empresa", width: 40 },
      { header: "RUC", key: "ruc", width: 14 },
      { header: "Stand(s)", key: "standCode", width: 22 },
      { header: "Cómo llegó a Facturación", key: "camino", width: 34 },
      { header: "Aprobación legal (SGC)", key: "aprobacionLegal", width: 26 },
      { header: "Cuota en curso", key: "cuota", width: 12 },
      { header: "Monto de la cuota", key: "cuotaMonto", width: 15 },
      { header: "Vencimiento", key: "vencimiento", width: 13 },
      { header: "Días al vencimiento", key: "dias", width: 12 },
      { header: "Moneda", key: "moneda", width: 9 },
      { header: "Total contratado", key: "contratado", width: 15 },
      { header: "Facturado", key: "facturado", width: 14 },
      { header: "Cobrado", key: "cobrado", width: 14 },
      { header: "Por cobrar", key: "porCobrar", width: 14 },
      { header: "Contrato IIMP", key: "iimpContrato", width: 14 },
      { header: "Correo del solicitante", key: "correo", width: 32 },
      { header: "Ingreso a Facturación", key: "ingreso", width: 14 },
    ],
    data.seguimiento.map((s) => ({
      etapa: ETAPAS_SEGUIMIENTO_FACTURACION_LABELS[s.etapa],
      responsable: s.responsable || "—",
      accion: s.accion,
      empresa: s.empresa,
      ruc: s.ruc ?? "",
      standCode: s.standCode,
      camino: CAMINOS_FACTURACION_LABELS[s.camino],
      cuota: s.cuotaNumero !== null ? `${s.cuotaNumero} de ${s.totalCuotas}` : `${s.cuotasPagadas} de ${s.totalCuotas} pagadas`,
      cuotaMonto: s.cuotaMonto,
      vencimiento: fecha(s.cuotaVencimiento),
      dias: s.cuotaDias,
      moneda: s.moneda,
      contratado: s.contratado,
      facturado: s.facturado,
      cobrado: s.cobrado,
      porCobrar: s.porCobrar,
      aprobacionLegal: s.pendienteAprobacionLegal ? APROBACION_LEGAL_FACTURACION_LABELS.PENDIENTE : APROBACION_LEGAL_FACTURACION_LABELS.APROBADA,
      iimpContrato: s.iimpContrato ?? "",
      correo: s.correo ?? "",
      ingreso: fecha(s.fechaIngreso),
    })),
  );
  const hojaSeguimiento = workbook.getWorksheet("Seguimiento");
  formatearColumnas(hojaSeguimiento, ["cuotaMonto", "contratado", "facturado", "cobrado", "porCobrar"]);
  hojaSeguimiento?.eachRow((fila, indice) => {
    if (indice === 1) return;
    fila.getCell("accion").alignment = { vertical: "top", wrapText: true };
    const etapa = data.seguimiento[indice - 2]?.etapa;
    const color = etapa ? COLOR_ETAPA[etapa] : undefined;
    if (color) fila.getCell("etapa").fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
  });

  agregarHoja(
    workbook,
    "Resumen por etapa",
    [
      { header: "Etapa", key: "etapa", width: 38 },
      { header: "¿Quién debe actuar?", key: "responsable", width: 30 },
      { header: "Moneda", key: "moneda", width: 9 },
      { header: "Solicitudes", key: "solicitudes", width: 12 },
      { header: "Por cobrar", key: "porCobrar", width: 16 },
    ],
    data.resumenEtapas.map((r) => ({
      etapa: ETAPAS_SEGUIMIENTO_FACTURACION_LABELS[r.etapa],
      responsable: RESPONSABLE_SEGUIMIENTO_FACTURACION_LABELS[r.etapa] || "—",
      moneda: r.moneda,
      solicitudes: r.solicitudes,
      porCobrar: r.porCobrar,
    })),
  );
  formatearColumnas(workbook.getWorksheet("Resumen por etapa"), ["porCobrar"]);

  agregarHoja(
    workbook,
    "Resumen por empresa",
    [
      { header: "Empresa", key: "empresa", width: 40 },
      { header: "RUC", key: "ruc", width: 14 },
      { header: "Moneda", key: "moneda", width: 9 },
      { header: "Solicitudes", key: "solicitudes", width: 12 },
      { header: "Stands", key: "stands", width: 9 },
      { header: "Cuotas", key: "cuotas", width: 9 },
      { header: "Contratado", key: "contratado", width: 14 },
      { header: "Facturado", key: "facturado", width: 14 },
      { header: "Por facturar", key: "porFacturar", width: 14 },
      { header: "Cobrado", key: "cobrado", width: 14 },
      { header: "Pendiente de cobro", key: "pendienteCobro", width: 16 },
      { header: "% facturado", key: "porcentajeFacturado", width: 12 },
      { header: "% cobrado", key: "porcentajeCobrado", width: 11 },
      { header: "Cuotas vencidas sin pagar", key: "cuotasVencidasSinPagar", width: 14 },
      { header: "Próximo vencimiento", key: "proximoVencimiento", width: 14 },
    ],
    data.empresas.map((e) => ({
      empresa: e.empresa,
      ruc: e.ruc ?? "",
      moneda: e.moneda,
      solicitudes: e.solicitudes,
      stands: e.stands,
      cuotas: e.cuotas,
      contratado: e.contratado,
      facturado: e.facturado,
      porFacturar: e.porFacturar,
      cobrado: e.cobrado,
      pendienteCobro: e.pendienteCobro,
      porcentajeFacturado: e.porcentajeFacturado,
      porcentajeCobrado: e.porcentajeCobrado,
      cuotasVencidasSinPagar: e.cuotasVencidasSinPagar,
      proximoVencimiento: fecha(e.proximoVencimiento),
    })),
  );
  formatearColumnas(workbook.getWorksheet("Resumen por empresa"), ["contratado", "facturado", "porFacturar", "cobrado", "pendienteCobro"], ["porcentajeFacturado", "porcentajeCobrado"]);

  agregarHoja(workbook, "Detalle por cuota", COLUMNAS_CUOTA, data.cuotas.map(filaCuota));
  formatearColumnas(workbook.getWorksheet("Detalle por cuota"), ["monto"]);

  agregarHoja(
    workbook,
    "Próximas a vencer",
    [{ header: "Tramo", key: "tramo", width: 13 }, ...COLUMNAS_CUOTA],
    data.proximas.map((c) => ({ tramo: c.tramoProxima ? (ETIQUETA_TRAMO.get(c.tramoProxima) ?? c.tramoProxima) : "", ...filaCuota(c) })),
  );
  formatearColumnas(workbook.getWorksheet("Próximas a vencer"), ["monto"]);

  agregarHoja(
    workbook,
    "Sin orden de pago",
    [
      { header: "Empresa", key: "empresa", width: 40 },
      { header: "RUC", key: "ruc", width: 14 },
      { header: "Stand(s)", key: "standCode", width: 22 },
      { header: "Correo", key: "correo", width: 32 },
      { header: "Moneda", key: "moneda", width: 9 },
      { header: "Creada", key: "creada", width: 18 },
    ],
    data.sinOrdenPago.map((s) => ({
      empresa: s.empresa ?? "",
      ruc: s.ruc ?? "",
      standCode: s.standCode,
      correo: s.correo ?? "",
      moneda: s.moneda ?? "",
      creada: dateUtils.formatDateTime(s.createdAt),
    })),
  );

  agregarHoja(
    workbook,
    "Info",
    [
      { header: "Campo", key: "campo", width: 30 },
      { header: "Valor", key: "valor", width: 60 },
    ],
    [
      { campo: "Vista", valor: VISTAS_FACTURACION_LABELS[data.vista] },
      { campo: "Generado", valor: dateUtils.formatDateTime(data.generadoEn.toISOString()) },
      { campo: "Solicitudes en Facturación", valor: data.seguimiento.length },
      { campo: "Empresas", valor: data.empresas.length },
      { campo: "Cuotas", valor: data.cuotas.length },
      { campo: "Cuotas próximas a vencer (30 días)", valor: data.proximas.length },
      { campo: "Solicitudes aprobadas sin orden de pago", valor: data.sinOrdenPago.length },
      { campo: "Cómo leer \"Seguimiento\"", valor: "Una fila por solicitud. La etapa mira la cuota en curso (la primera sin pagar); primero salen las urgentes." },
      ...ORDEN_ETAPAS_SEGUIMIENTO_FACTURACION.map((etapa) => ({
        campo: ETAPAS_SEGUIMIENTO_FACTURACION_LABELS[etapa],
        valor: ETAPAS_SEGUIMIENTO_FACTURACION_DESCRIPCION[etapa],
      })),
      ...Object.values(CAMINOS_FACTURACION).map((camino) => ({
        campo: CAMINOS_FACTURACION_LABELS[camino],
        valor: `${data.seguimiento.filter((s) => s.camino === camino).length} solicitud(es)`,
      })),
      { campo: "Aprobación legal (SGC)", valor: "\"Pendiente\": la solicitud pasó a Facturación antes de que el SGC aprobara el contrato." },
      { campo: "Etapas de cuota", valor: "Por facturar: sin factura/boleta vigente · Facturada, sin pagar · Pagada" },
      { campo: "Montos", valor: "Incluyen IGV; nunca se suman monedas distintas (una fila por moneda)" },
    ],
  );
  workbook.getWorksheet("Info")?.getColumn("valor").eachCell((celda) => { celda.alignment = { vertical: "top", wrapText: true }; });

  /* La hoja principal abre primero. */
  workbook.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: 0, visibility: "visible" }];

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
