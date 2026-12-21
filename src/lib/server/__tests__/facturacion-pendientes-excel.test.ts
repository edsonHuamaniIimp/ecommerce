import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { CAMINOS_FACTURACION, ETAPAS_COBRANZA_CUOTA, ETAPAS_SEGUIMIENTO_FACTURACION, VISTAS_FACTURACION } from "@/lib/shared/constants";
import { construirExcelPendientesFacturacion } from "../facturacion-pendientes-excel";
import type { ReportePendientesFacturacion } from "@/domain/models/facturacion-pendientes";

const cuota = {
  empresa: "ACME",
  ruc: "20100000001",
  standCode: "622",
  iimpContrato: null,
  moneda: "US$",
  numero: 2,
  totalCuotas: 3,
  monto: 1500,
  fechaVencimiento: "2026-12-05",
  dias: 6,
  etapa: ETAPAS_COBRANZA_CUOTA.POR_FACTURAR,
  comprobante: null,
  fechaEmision: null,
  solicitudAlSie: false,
  tramoProxima: "0-7" as const,
};

const data: ReportePendientesFacturacion = {
  vista: VISTAS_FACTURACION.REGULAR,
  generadoEn: new Date("2026-11-29T15:00:00.000Z"),
  seguimiento: [
    {
      empresa: "ACME", ruc: "20100000001", standCode: "622", iimpContrato: null, correo: "a@x.pe", moneda: "US$",
      contratado: 4500, facturado: 1500, cobrado: 1500, porCobrar: 3000, totalCuotas: 3, cuotasPagadas: 1,
      etapa: ETAPAS_SEGUIMIENTO_FACTURACION.SIN_SOLICITUD, responsable: "Cliente (o Facturación IIMP en su nombre)",
      accion: "El cliente debe enviar su solicitud de factura (cuota 2).", cuotaNumero: 2, cuotaMonto: 1500,
      cuotaVencimiento: "2026-12-05", cuotaDias: 6, camino: CAMINOS_FACTURACION.ANTICIPADA, pendienteAprobacionLegal: true, fechaIngreso: "2026-11-10",
    },
  ],
  resumenEtapas: [{ etapa: ETAPAS_SEGUIMIENTO_FACTURACION.SIN_SOLICITUD, moneda: "US$", solicitudes: 1, porCobrar: 3000 }],
  empresas: [
    {
      empresa: "ACME", ruc: "20100000001", moneda: "US$", solicitudes: 1, stands: 1, cuotas: 3, contratado: 4500, facturado: 1500,
      porFacturar: 3000, cobrado: 1500, pendienteCobro: 3000, porcentajeFacturado: 33.3, porcentajeCobrado: 33.3,
      cuotasVencidasSinPagar: 0, proximoVencimiento: "2026-12-05",
    },
  ],
  cuotas: [cuota],
  proximas: [cuota],
  sinOrdenPago: [{ solicitudId: "s", empresa: "BETA", ruc: "20200000002", standCode: "700", correo: "b@x.pe", moneda: "USD", createdAt: "2026-11-20T15:00:00.000Z" }],
};

describe("construirExcelPendientesFacturacion", () => {
  it("genera las hojas de resumen, cuotas, proximas, sin orden de pago e info", async () => {
    const workbook = new ExcelJS.Workbook();
    const archivo = await construirExcelPendientesFacturacion(data);
    await workbook.xlsx.load(new Uint8Array(archivo).buffer);
    expect(workbook.worksheets.map((h) => h.name)).toEqual(["Seguimiento", "Resumen por etapa", "Resumen por empresa", "Detalle por cuota", "Próximas a vencer", "Sin orden de pago", "Info"]);

    const seguimiento = workbook.getWorksheet("Seguimiento");
    expect(seguimiento?.getRow(1).getCell(1).value).toBe("Etapa");
    expect(seguimiento?.getRow(1).getCell(2).value).toBe("¿Quién debe actuar?");
    expect(seguimiento?.getRow(2).getCell(1).value).toBe("Falta la solicitud de factura");
    expect(seguimiento?.getRow(2).getCell(2).value).toBe("Cliente (o Facturación IIMP en su nombre)");
    expect(seguimiento?.getRow(2).getCell(7).value).toBe("Directo a Facturación (anticipada)");
    expect(seguimiento?.getRow(2).getCell(9).value).toBe("2 de 3");
    expect(seguimiento?.getRow(2).getCell(11).value).toBe("05/12/2026");
    expect(seguimiento?.getRow(2).getCell(8).value).toBe("Pendiente (pasó a Facturación antes de aprobarse)");
    expect(workbook.getWorksheet("Resumen por etapa")?.getRow(2).getCell(4).value).toBe(1);

    const resumen = workbook.getWorksheet("Resumen por empresa");
    expect(resumen?.getRow(1).getCell(2).value).toBe("RUC");
    expect(resumen?.getRow(2).getCell(2).value).toBe("20100000001");
    expect(resumen?.getRow(2).getCell(15).value).toBe("05/12/2026");

    const detalle = workbook.getWorksheet("Detalle por cuota");
    expect(detalle?.getRow(2).getCell(6).value).toBe("2 de 3");
    expect(detalle?.getRow(2).getCell(10).value).toBe("Por facturar");

    expect(workbook.getWorksheet("Próximas a vencer")?.getRow(2).getCell(1).value).toBe("En 7 días");
    expect(workbook.getWorksheet("Sin orden de pago")?.getRow(2).getCell(2).value).toBe("20200000002");
  });
});
