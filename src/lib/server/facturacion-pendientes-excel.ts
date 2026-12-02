import ExcelJS from "exceljs";
import { ETAPAS_COBRANZA_CUOTA_LABELS, TRAMOS_CUOTAS_PROXIMAS, VISTAS_FACTURACION_LABELS } from "@/lib/shared/constants";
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
      { campo: "Empresas", valor: data.empresas.length },
      { campo: "Cuotas", valor: data.cuotas.length },
      { campo: "Cuotas próximas a vencer (30 días)", valor: data.proximas.length },
      { campo: "Solicitudes aprobadas sin orden de pago", valor: data.sinOrdenPago.length },
      { campo: "Etapas", valor: "Por facturar: sin factura/boleta vigente · Facturada, sin pagar · Pagada" },
      { campo: "Montos", valor: "Incluyen IGV; nunca se suman monedas distintas (una fila por moneda)" },
    ],
  );

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
