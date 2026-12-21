import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import {
  ESTADOS_FALLO_SIE,
  OPERACIONES_INTENTO_FACTURA,
  ORIGENES_INTENTO_FACTURA,
  RESULTADOS_INTENTO_FACTURA,
  TIPOS_FALLO_SIE,
  TIPOS_FALLO_SIE_LABELS,
} from "@/lib/shared/constants";
import { construirExcelErroresSie } from "../errores-sie-excel";
import type { ReporteFallosSie } from "@/domain/models/errores-sie";

const MENSAJE = "fetch failed · causa: ECONNREFUSED: connect ECONNREFUSED 10.0.0.1:8443 · sin respuesta tras 0.2 s";

const REPORTE: ReporteFallosSie = {
  generadoEn: new Date("2026-12-21T17:00:00Z"),
  desde: "2026-12-01",
  hasta: "2026-12-21",
  cuotas: [
    {
      cuotaId: "c1",
      solicitudId: "28558122-f46d-4d27-855e-95ab06a38afc",
      cuotaNumero: 1,
      empresa: "REDCO GLOBAL PERU S.A.C.",
      documento: "20600000001",
      stands: "301",
      moneda: "USD",
      operacion: OPERACIONES_INTENTO_FACTURA.SOLICITAR_FACTURA,
      primerFallo: new Date("2026-12-18T16:27:10Z"),
      ultimoFallo: new Date("2026-12-18T16:33:06Z"),
      intentos: 3,
      origen: ORIGENES_INTENTO_FACTURA.CLIENTE,
      actor: "cliente@redco.pe",
      tipo: TIPOS_FALLO_SIE.SIN_CONEXION,
      httpStatus: null,
      mensaje: MENSAJE,
      identificadorSie: null,
      estado: ESTADOS_FALLO_SIE.PENDIENTE,
    },
  ],
  intentos: [
    {
      id: "i1",
      creadoEn: new Date("2026-12-18T16:33:06Z"),
      solicitudId: "28558122-f46d-4d27-855e-95ab06a38afc",
      cuotaId: "c1",
      cuotaNumero: 1,
      origen: ORIGENES_INTENTO_FACTURA.CLIENTE,
      actor: "cliente@redco.pe",
      resultado: RESULTADOS_INTENTO_FACTURA.ERROR_SIE,
      httpStatus: null,
      mensaje: MENSAJE,
      identificadorSie: null,
      operacion: OPERACIONES_INTENTO_FACTURA.SOLICITAR_FACTURA,
      respuestaSie: null,
      empresa: "REDCO GLOBAL PERU S.A.C.",
      documento: "20600000001",
      stands: "301",
      moneda: "USD",
      tipoSolicitud: null,
      iimpContrato: null,
      cuotaConDocumentos: false,
      requisitosDeclarados: false,
      tipo: TIPOS_FALLO_SIE.SIN_CONEXION,
    },
  ],
};

describe("construirExcelErroresSie", () => {
  it("genera las hojas Cuotas, Intentos y Resumen con el tipo de error y el mensaje tecnico", async () => {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(new Uint8Array(await construirExcelErroresSie(REPORTE)).buffer);
    expect(libro.worksheets.map((h) => h.name)).toEqual(["Cuotas", "Intentos", "Resumen"]);

    const cuotas = libro.getWorksheet("Cuotas");
    const fila = cuotas?.getRow(2);
    expect(fila?.getCell(1).value).toBe("Pendiente");
    expect(fila?.getCell(2).value).toBe(TIPOS_FALLO_SIE_LABELS[TIPOS_FALLO_SIE.SIN_CONEXION]);
    expect(fila?.getCell(4).value).toBe("REDCO GLOBAL PERU S.A.C.");
    expect(fila?.getCell(7).value).toBe("28558122");
    expect(fila?.getCell(10).value).toBe(3);
    expect(fila?.getCell(17).value).toBe(MENSAJE);

    expect(libro.getWorksheet("Intentos")?.rowCount).toBe(2);
  });
});
