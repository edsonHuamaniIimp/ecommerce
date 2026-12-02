import ExcelJS from "exceljs";
import {
  ETAPAS_APROBACION_SOLICITUD_LABELS,
  RESPONSABLES_ETAPA_LABELS,
  TRAMOS_DIAS_SIN_MOVIMIENTO,
} from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { nombrePais } from "@/lib/shared/utils/pais";
import { numberUtils } from "@/lib/shared/utils/number";
import { agregarHoja } from "@/lib/server/reportes-excel";
import type { MontoMoneda, ReportePendientesAprobacion } from "@/domain/models/reportes";

const ETIQUETA_TRAMO = new Map<string, string>(TRAMOS_DIAS_SIN_MOVIMIENTO.map((t) => [t.tramo, t.etiqueta]));

function textoMontos(montos: MontoMoneda[]): string {
  return montos.map((m) => numberUtils.monto(m.monto, m.moneda, { decimales: 2 })).join(" · ");
}

/** Excel "Pendientes de aprobacion": una fila por solicitud, resumen por etapa/responsable e info. */
export async function construirExcelPendientesAprobacion(data: ReportePendientesAprobacion): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "IIMP ContratosStands";
  workbook.created = new Date(data.generadoEn);

  agregarHoja(
    workbook,
    "Pendientes de aprobación",
    [
      { header: "Etapa", key: "etapa", width: 32 },
      { header: "Debe actuar", key: "responsable", width: 14 },
      { header: "Empresa", key: "empresa", width: 40 },
      { header: "RUC", key: "ruc", width: 14 },
      { header: "País", key: "pais", width: 14 },
      { header: "Tipo", key: "tipo", width: 20 },
      { header: "Stand(s)", key: "stands", width: 22 },
      { header: "Moneda", key: "moneda", width: 9 },
      { header: "Monto", key: "monto", width: 14 },
      { header: "Base del monto", key: "base", width: 22 },
      { header: "Días sin movimiento", key: "diasSinMovimiento", width: 12 },
      { header: "Días desde creación", key: "diasDesdeCreacion", width: 12 },
      { header: "Creada", key: "creada", width: 18 },
      { header: "Última actualización", key: "actualizada", width: 18 },
      { header: "Última observación", key: "observacion", width: 60 },
      { header: "Usuario", key: "usuario", width: 28 },
      { header: "Correo", key: "correo", width: 32 },
    ],
    data.filas.map((f) => ({
      etapa: ETAPAS_APROBACION_SOLICITUD_LABELS[f.etapa],
      responsable: f.responsable ? RESPONSABLES_ETAPA_LABELS[f.responsable] : "",
      empresa: f.empresa ?? "",
      ruc: f.ruc ?? "",
      pais: f.pais ? nombrePais(f.pais) : "",
      tipo: f.tipo,
      stands: f.standCodes,
      moneda: f.moneda,
      monto: f.monto,
      base: f.montoOrigen === "plan" ? "Plan de cuotas (con IGV)" : "Precio neto (sin IGV)",
      diasSinMovimiento: f.diasSinMovimiento,
      diasDesdeCreacion: f.diasDesdeCreacion,
      creada: dateUtils.formatDateTime(f.creada),
      actualizada: dateUtils.formatDateTime(f.actualizada),
      observacion: f.observacion ?? "",
      usuario: f.usuario ?? "",
      correo: f.correo ?? "",
    })),
  );
  const hoja = workbook.getWorksheet("Pendientes de aprobación");
  if (hoja) hoja.getColumn("monto").numFmt = "#,##0.00";

  agregarHoja(
    workbook,
    "Resumen",
    [
      { header: "Agrupación", key: "grupo", width: 18 },
      { header: "Valor", key: "valor", width: 34 },
      { header: "Solicitudes", key: "solicitudes", width: 12 },
      { header: "Monto en juego", key: "montos", width: 40 },
    ],
    [
      ...data.etapas.map((e) => ({ grupo: "Etapa", valor: ETAPAS_APROBACION_SOLICITUD_LABELS[e.etapa], solicitudes: e.solicitudes, montos: textoMontos(e.montos) })),
      ...data.responsables.map((r) => ({ grupo: "Debe actuar", valor: RESPONSABLES_ETAPA_LABELS[r.responsable], solicitudes: r.solicitudes, montos: textoMontos(r.montos) })),
      ...data.antiguedad.map((a) => ({ grupo: "Sin movimiento", valor: ETIQUETA_TRAMO.get(a.tramo) ?? a.tramo, solicitudes: a.solicitudes, montos: "" })),
    ],
  );

  agregarHoja(
    workbook,
    "Info",
    [
      { header: "Campo", key: "campo", width: 30 },
      { header: "Valor", key: "valor", width: 80 },
    ],
    [
      { campo: "Generado", valor: dateUtils.formatDateTime(data.generadoEn) },
      { campo: "Pendientes de aprobación", valor: data.totalPendientes },
      { campo: "Rechazadas (no cuentan)", valor: data.totalRechazadas },
      { campo: "Monto en juego", valor: textoMontos(data.montos) },
      { campo: "Alcance", valor: "Solicitudes activas del evento sin orden de pago (aún no llegan a Facturación)" },
      { campo: "Días sin movimiento", valor: "Días desde la última actualización de la solicitud" },
      { campo: "Monto", valor: "Plan de cuotas (con IGV) si existe; si no, precio neto convertido (sin IGV)" },
    ],
  );

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
