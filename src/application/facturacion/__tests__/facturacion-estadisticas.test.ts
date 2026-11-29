import { describe, expect, it, vi } from "vitest";
import { ESTADOS_CUOTA, VISTAS_FACTURACION } from "@/lib/shared/constants";
import type { FacturacionRow } from "@/domain/ports/facturacion-repository";
import {
  calcularEstadisticasFacturacion,
  calcularPanelPabellones,
  FacturacionEstadisticasApplicationService,
} from "../facturacion-estadisticas";

type Cuota = FacturacionRow["cuotas"][number];

function cuota(over: Partial<Cuota> = {}): Cuota {
  return {
    id: "c",
    numero: 1,
    monto: 100,
    fechaVencimiento: "2026-12-31T00:00:00.000Z",
    estado: ESTADOS_CUOTA.PENDIENTE,
    comprobante: null,
    comprobanteFiscal: null,
    documentoSie: null,
    documentoSieAnulado: false,
    documentoSieJustificacion: null,
    documentoSieFechaEmision: null,
    iimpDocumento: null,
    ...over,
  };
}

function fila(over: Partial<FacturacionRow> = {}): FacturacionRow {
  return {
    id: "f",
    solicitudId: "s",
    tipo: "manual",
    estado: "pendiente",
    montoTotal: 200,
    moneda: "US$",
    modoPago: "cuotas",
    planCliente: false,
    standCode: "1",
    correoSolicitante: null,
    empresaFacturacion: "ACME",
    requisitos: null,
    iimpContrato: null,
    iimpCuentaCorriente: null,
    tipoSolicitud: null,
    createdAt: "2026-11-10T15:00:00.000Z",
    cuotas: [cuota({ numero: 1 }), cuota({ numero: 2, id: "c2" })],
    ...over,
  };
}

const AHORA = new Date("2026-11-29T15:00:00.000Z");
const REGULAR = VISTAS_FACTURACION.REGULAR;

describe("calcularEstadisticasFacturacion", () => {
  it("embudo con las mismas definiciones que los filtros de la bandeja", () => {
    const e = calcularEstadisticasFacturacion(
      [
        fila({ id: "1" }), // sin solicitud
        fila({ id: "2", iimpContrato: "0000000001" }), // con solicitud, sin factura
        fila({ id: "3", iimpContrato: "0000000002", cuotas: [cuota({ comprobanteFiscal: { tipo: "01", numero: "F1", url: "x", at: "", by: null } })] }), // con factura
        fila({ id: "4", iimpContrato: "0000000003", cuotas: [cuota({ documentoSieAnulado: true })] }), // anulada (sin documento vigente)
      ],
      REGULAR,
      AHORA,
    );
    expect(e.solicitudes).toEqual({ total: 4, sinSolicitud: 1, conSolicitudSinFactura: 2, conFactura: 1, anuladas: 1 });
  });

  it("montos por moneda: nunca mezcla dolares y soles", () => {
    const e = calcularEstadisticasFacturacion(
      [
        fila({ id: "1", moneda: "US$", cuotas: [cuota({ monto: 100, documentoSie: "F001-1" }), cuota({ monto: 300, estado: ESTADOS_CUOTA.PAGADO })] }),
        fila({ id: "2", moneda: "S/", cuotas: [cuota({ monto: 50 })] }),
      ],
      REGULAR,
      AHORA,
    );
    expect(e.montos).toHaveLength(2);
    expect(e.montos.find((m) => m.moneda === "US$")).toEqual({
      moneda: "US$", solicitudes: 1, contratado: 400, facturado: 100, porFacturar: 300, cobrado: 300, pendienteCobro: 100,
    });
    expect(e.montos.find((m) => m.moneda === "S/")).toMatchObject({ contratado: 50, facturado: 0, porFacturar: 50 });
  });

  it("calendario por mes de vencimiento separa facturado y por facturar, por moneda", () => {
    const e = calcularEstadisticasFacturacion(
      [
        fila({
          cuotas: [
            cuota({ monto: 100, fechaVencimiento: "2026-12-25T00:00:00.000Z", documentoSie: "F1" }),
            cuota({ monto: 400, fechaVencimiento: "2026-12-30T00:00:00.000Z" }),
            cuota({ monto: 70, fechaVencimiento: "2027-06-15T00:00:00.000Z" }),
            cuota({ monto: 10, fechaVencimiento: null }),
          ],
        }),
      ],
      REGULAR,
      AHORA,
    );
    expect(e.calendario).toEqual([
      { mes: "2026-12", moneda: "US$", facturado: 100, porFacturar: 400 },
      { mes: "2027-06", moneda: "US$", facturado: 0, porFacturar: 70 },
    ]);
  });

  it("cuotas vencidas sin factura por tramos de antiguedad; las facturadas y las futuras no cuentan", () => {
    const e = calcularEstadisticasFacturacion(
      [
        fila({
          cuotas: [
            cuota({ monto: 10, fechaVencimiento: "2026-11-20T00:00:00.000Z" }), // 9 dias
            cuota({ monto: 20, fechaVencimiento: "2026-10-15T00:00:00.000Z" }), // 45 dias
            cuota({ monto: 30, fechaVencimiento: "2026-08-01T00:00:00.000Z" }), // 120 dias
            cuota({ monto: 40, fechaVencimiento: "2026-08-01T00:00:00.000Z", documentoSie: "F1" }), // facturada
            cuota({ monto: 50, fechaVencimiento: "2026-12-31T00:00:00.000Z" }), // futura
          ],
        }),
      ],
      REGULAR,
      AHORA,
    );
    expect(e.vencidasSinFactura).toEqual([
      { tramo: "1-30", moneda: "US$", cuotas: 1, monto: 10 },
      { tramo: "31-60", moneda: "US$", cuotas: 1, monto: 20 },
      { tramo: "61+", moneda: "US$", cuotas: 1, monto: 30 },
    ]);
  });

  it("ranking de empresas: top 10 por moneda, ordenado por monto", () => {
    const filas = Array.from({ length: 12 }, (_, i) =>
      fila({ id: `f${i}`, empresaFacturacion: `EMP ${i}`, cuotas: [cuota({ monto: (i + 1) * 10 })] }),
    );
    const e = calcularEstadisticasFacturacion([...filas, fila({ id: "x", empresaFacturacion: null, moneda: "S/", cuotas: [cuota({ monto: 5 })] })], REGULAR, AHORA);
    const usd = e.topEmpresas.filter((t) => t.moneda === "US$");
    expect(usd).toHaveLength(10);
    expect(usd[0]).toMatchObject({ empresa: "EMP 11", monto: 120 });
    expect(e.topEmpresas.find((t) => t.moneda === "S/")).toMatchObject({ empresa: "Sin empresa", monto: 5 });
  });

  it("solicitudes por semana: lunes de cada semana y semanas sin solicitudes en cero", () => {
    const e = calcularEstadisticasFacturacion(
      [fila({ id: "1", createdAt: "2026-11-02T15:00:00.000Z" }), fila({ id: "2", createdAt: "2026-11-04T15:00:00.000Z" }), fila({ id: "3", createdAt: "2026-11-17T15:00:00.000Z" })],
      REGULAR,
      AHORA,
    );
    expect(e.solicitudesPorSemana).toEqual([
      { semana: "2026-11-02", solicitudes: 2 },
      { semana: "2026-11-09", solicitudes: 0 },
      { semana: "2026-11-16", solicitudes: 1 },
    ]);
  });

  it("tipos de pago y vista vacia", () => {
    const e = calcularEstadisticasFacturacion([fila({ id: "1", tipo: "manual" }), fila({ id: "2", tipo: "niubizz" }), fila({ id: "3", tipo: "manual" })], REGULAR, AHORA);
    expect(e.tiposPago).toEqual([{ tipo: "manual", solicitudes: 2 }, { tipo: "niubizz", solicitudes: 1 }]);

    const vacia = calcularEstadisticasFacturacion([], VISTAS_FACTURACION.AUSPICIOS, AHORA);
    expect(vacia.solicitudes.total).toBe(0);
    expect(vacia.montos).toEqual([]);
    expect(vacia.solicitudesPorSemana).toEqual([]);
  });
});

describe("calcularPanelPabellones", () => {
  it("cuenta comprobantes pedidos, empresas extranjeras y programadas", () => {
    const panel = calcularPanelPabellones(
      [
        fila({ comprobanteSolicitado: "boleta", tipoDocumentoFacturacion: "0" }),
        fila({ comprobanteSolicitado: "factura", tipoDocumentoFacturacion: "6" }),
        fila({ comprobanteSolicitado: null, tipoDocumentoFacturacion: null }),
      ],
      [{ estado: "pendiente" }, { estado: "error", ultimoError: "x" }],
    );
    expect(panel).toEqual({
      comprobantes: { factura: 1, boleta: 1, sinDato: 1 },
      empresasExtranjeras: 1,
      programadas: { pendientes: 1, conError: 1 },
    });
  });
});

describe("FacturacionEstadisticasApplicationService", () => {
  it("recorre todas las paginas de la vista y filtra por fecha de creacion en hora de Peru", async () => {
    const todas = Array.from({ length: 250 }, (_, i) => fila({ id: `f${i}`, solicitudId: `s${i}`, createdAt: i < 100 ? "2026-10-01T15:00:00.000Z" : "2026-11-10T15:00:00.000Z" }));
    const listar = vi.fn(async ({ page, perPage }: { page: number; perPage: number }) => ({ data: todas.slice((page - 1) * perPage, page * perPage), total: todas.length }));
    const svc = new FacturacionEstadisticasApplicationService({ listar } as never, { vigentes: vi.fn(async () => []) });

    const sinFiltro = await svc.obtener({ vista: REGULAR }, AHORA);
    expect(sinFiltro.solicitudes.total).toBe(250);
    expect(listar).toHaveBeenCalledTimes(2);
    expect(listar).toHaveBeenCalledWith(expect.objectContaining({ vista: REGULAR }));

    const conFiltro = await svc.obtener({ vista: REGULAR, desde: "2026-11-01" }, AHORA);
    expect(conFiltro.solicitudes.total).toBe(150);
  });

  it("solo la vista de pabellones agrega el panel de PI (con las programadas vigentes)", async () => {
    const listar = vi.fn(async () => ({ data: [fila({ solicitudId: "s1", comprobanteSolicitado: "boleta", tipoDocumentoFacturacion: "0" })], total: 1 }));
    const vigentes = vi.fn(async () => [{ estado: "pendiente" }]);
    const svc = new FacturacionEstadisticasApplicationService({ listar } as never, { vigentes });

    const regular = await svc.obtener({ vista: REGULAR }, AHORA);
    expect(regular.pabellones).toBeUndefined();
    expect(vigentes).not.toHaveBeenCalled();

    const pi = await svc.obtener({ vista: VISTAS_FACTURACION.PABELLONES_INTERNACIONALES }, AHORA);
    expect(pi.pabellones).toMatchObject({ empresasExtranjeras: 1, programadas: { pendientes: 1, conError: 0 } });
    expect(vigentes).toHaveBeenCalledWith(["s1"]);
  });
});
