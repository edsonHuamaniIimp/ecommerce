import ExcelJS from "exceljs";
import {
  ESTADOS_FALLO_SIE_LABELS,
  OPERACIONES_INTENTO_FACTURA_LABELS,
  ORIGENES_INTENTO_FACTURA_LABELS,
  TIPOS_FALLO_SIE_ACCION,
  TIPOS_FALLO_SIE_LABELS,
} from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { agregarHoja } from "@/lib/server/reportes-excel";
import type { ReporteFallosSie } from "@/domain/models/errores-sie";

/** Fecha y hora de Peru para una celda. */
function fechaHora(fecha: Date): string {
  return dateUtils.formatDateTime(fecha.toISOString());
}

/**
 * Excel de la pestaña "Errores SIE": hoja "Cuotas" (una fila por cuota con fallos, estado y que revisar)
 * y hoja "Intentos" (cada intento fallido con su mensaje tecnico y la respuesta del SIE).
 */
export async function construirExcelErroresSie(data: ReporteFallosSie): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "IIMP ContratosStands";
  workbook.created = data.generadoEn;

  agregarHoja(
    workbook,
    "Cuotas",
    [
      { header: "Estado", key: "estado", width: 12 },
      { header: "Tipo de error", key: "tipo", width: 30 },
      { header: "Qué revisar", key: "accion", width: 70 },
      { header: "Empresa", key: "empresa", width: 40 },
      { header: "RUC / documento", key: "documento", width: 16 },
      { header: "Stand(s)", key: "stands", width: 20 },
      { header: "Solicitud", key: "solicitud", width: 12 },
      { header: "Cuota", key: "cuota", width: 8 },
      { header: "Operación", key: "operacion", width: 20 },
      { header: "Intentos", key: "intentos", width: 10 },
      { header: "Primer fallo", key: "primerFallo", width: 20 },
      { header: "Último fallo", key: "ultimoFallo", width: 20 },
      { header: "Origen", key: "origen", width: 20 },
      { header: "Usuario", key: "actor", width: 32 },
      { header: "HTTP", key: "httpStatus", width: 8 },
      { header: "Identificador SIE", key: "identificadorSie", width: 18 },
      { header: "Mensaje técnico", key: "mensaje", width: 90 },
    ],
    data.cuotas.map((c) => ({
      estado: ESTADOS_FALLO_SIE_LABELS[c.estado],
      tipo: TIPOS_FALLO_SIE_LABELS[c.tipo],
      accion: TIPOS_FALLO_SIE_ACCION[c.tipo],
      empresa: c.empresa ?? "",
      documento: c.documento ?? "",
      stands: c.stands,
      solicitud: c.solicitudId.slice(0, 8).toUpperCase(),
      cuota: c.cuotaNumero,
      operacion: OPERACIONES_INTENTO_FACTURA_LABELS[c.operacion],
      intentos: c.intentos,
      primerFallo: fechaHora(c.primerFallo),
      ultimoFallo: fechaHora(c.ultimoFallo),
      origen: ORIGENES_INTENTO_FACTURA_LABELS[c.origen],
      actor: c.actor ?? "",
      httpStatus: c.httpStatus,
      identificadorSie: c.identificadorSie ?? "",
      mensaje: c.mensaje ?? "",
    })),
  );

  agregarHoja(
    workbook,
    "Intentos",
    [
      { header: "Fecha", key: "fecha", width: 20 },
      { header: "Tipo de error", key: "tipo", width: 30 },
      { header: "Empresa", key: "empresa", width: 40 },
      { header: "Solicitud", key: "solicitud", width: 12 },
      { header: "Cuota", key: "cuota", width: 8 },
      { header: "Operación", key: "operacion", width: 20 },
      { header: "Origen", key: "origen", width: 20 },
      { header: "Usuario", key: "actor", width: 32 },
      { header: "HTTP", key: "httpStatus", width: 8 },
      { header: "Identificador SIE", key: "identificadorSie", width: 18 },
      { header: "Mensaje técnico", key: "mensaje", width: 90 },
      { header: "Respuesta del SIE", key: "respuestaSie", width: 90 },
    ],
    data.intentos.map((i) => ({
      fecha: fechaHora(i.creadoEn),
      tipo: TIPOS_FALLO_SIE_LABELS[i.tipo],
      empresa: i.empresa ?? "",
      solicitud: i.solicitudId.slice(0, 8).toUpperCase(),
      cuota: i.cuotaNumero,
      operacion: OPERACIONES_INTENTO_FACTURA_LABELS[i.operacion],
      origen: ORIGENES_INTENTO_FACTURA_LABELS[i.origen],
      actor: i.actor ?? "",
      httpStatus: i.httpStatus,
      identificadorSie: i.identificadorSie ?? "",
      mensaje: i.mensaje ?? "",
      respuestaSie: i.respuestaSie ?? "",
    })),
  );

  agregarHoja(
    workbook,
    "Resumen",
    [
      { header: "Campo", key: "campo", width: 28 },
      { header: "Valor", key: "valor", width: 40 },
    ],
    [
      { campo: "Generado", valor: fechaHora(data.generadoEn) },
      { campo: "Desde (día de Perú)", valor: data.desde },
      { campo: "Hasta (día de Perú)", valor: data.hasta },
      { campo: "Cuotas con fallos", valor: data.cuotas.length },
      { campo: "Intentos fallidos", valor: data.intentos.length },
    ],
  );

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
