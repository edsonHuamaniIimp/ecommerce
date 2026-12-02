import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { ETAPAS_APROBACION_SOLICITUD, RESPONSABLES_ETAPA } from "@/lib/shared/constants";
import { construirExcelPendientesAprobacion } from "../pendientes-aprobacion-excel";
import type { ReportePendientesAprobacion } from "@/domain/models/reportes";

const data: ReportePendientesAprobacion = {
  generadoEn: "2026-12-01T15:00:00.000Z",
  totalPendientes: 1,
  totalRechazadas: 0,
  montos: [{ moneda: "USD", monto: 1180 }],
  etapas: [{ etapa: ETAPAS_APROBACION_SOLICITUD.CONTRATO_POR_FIRMAR, solicitudes: 1, montos: [{ moneda: "USD", monto: 1180 }] }],
  responsables: [{ responsable: RESPONSABLES_ETAPA.CLIENTE, solicitudes: 1, montos: [{ moneda: "USD", monto: 1180 }] }],
  antiguedad: [{ tramo: "8-15", solicitudes: 1 }],
  filas: [
    {
      solicitudId: "s",
      tipo: "Alquiler regular",
      empresa: "ACME S.A.C.",
      ruc: "20100000001",
      pais: "PE",
      standCodes: "622, 623",
      moneda: "USD",
      monto: 1180,
      montoOrigen: "plan",
      etapa: ETAPAS_APROBACION_SOLICITUD.CONTRATO_POR_FIRMAR,
      responsable: RESPONSABLES_ETAPA.CLIENTE,
      diasSinMovimiento: 10,
      diasDesdeCreacion: 20,
      creada: "2026-11-11T15:00:00.000Z",
      actualizada: "2026-11-21T15:00:00.000Z",
      observacion: null,
      correo: "acme@x.pe",
      usuario: "Ana Pérez",
    },
  ],
};

describe("construirExcelPendientesAprobacion", () => {
  it("genera detalle, resumen e info con etapa, responsable y RUC", async () => {
    const workbook = new ExcelJS.Workbook();
    const archivo = await construirExcelPendientesAprobacion(data);
    await workbook.xlsx.load(new Uint8Array(archivo).buffer);
    expect(workbook.worksheets.map((h) => h.name)).toEqual(["Pendientes de aprobación", "Resumen", "Info"]);

    const detalle = workbook.getWorksheet("Pendientes de aprobación");
    expect(detalle?.getRow(2).getCell(1).value).toBe("Contrato por firmar");
    expect(detalle?.getRow(2).getCell(2).value).toBe("Cliente");
    expect(detalle?.getRow(2).getCell(4).value).toBe("20100000001");
    expect(detalle?.getRow(2).getCell(10).value).toBe("Plan de cuotas (con IGV)");

    const resumen = workbook.getWorksheet("Resumen");
    expect(resumen?.getRow(2).getCell(2).value).toBe("Contrato por firmar");
    expect(resumen?.getRow(4).getCell(2).value).toBe("8 a 15 días");
  });
});
