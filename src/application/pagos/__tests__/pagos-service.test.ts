import { describe, it, expect, vi } from "vitest";
import { PagosApplicationService } from "../pagos-service";
import { DomainError } from "@/lib/server/router";
import type { IFacturacionRepository, FacturacionRow } from "@/domain/ports/facturacion-repository";

vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400) {
      super(message);
      this.name = "DomainError";
    }
  },
}));

function mockRepo(): IFacturacionRepository {
  return {
    listar: vi.fn(),
    listarSinOrdenPago: vi.fn(),
    listarPorCliente: vi.fn(),
    detalle: vi.fn(),
    agregarCuota: vi.fn(),
    actualizarCuota: vi.fn(),
    adjuntarVoucher: vi.fn(),
    pagarCuota: vi.fn(),
    adjuntarComprobanteFiscal: vi.fn(),
    guardarDocumentoIImp: vi.fn(),
    findFacturacionIdPorSolicitud: vi.fn(),
    registrarNotificacionFactura: vi.fn(),
    actualizar: vi.fn(),
    eliminar: vi.fn(),
    eliminarCuota: vi.fn(),
    esPropietario: vi.fn(),
    esPropietarioDeCuota: vi.fn(),
    facturacionDeCuota: vi.fn(),
    listarCandidatosRecordatorio: vi.fn(),
    registrarNotificacionRecordatorio: vi.fn(),
    divisionesDeCuota: vi.fn(),
    agregarDocumentosCuota: vi.fn(),
  };
}

const ident = { userId: "u1", email: "a@b.com" };

/** Facturacion con una cuota que ya tiene voucher adjunto. */
function rowConVoucher(): FacturacionRow {
  return {
    id: "f1", solicitudId: "s1", tipo: "manual", tipoSolicitud: null, estado: "pendiente",
    montoTotal: 2000, moneda: "US$", modoPago: "cuotas", planCliente: false, standCode: "44",
    correoSolicitante: "a@b.com", empresaFacturacion: null, requisitos: null, iimpContrato: null, iimpCuentaCorriente: null, createdAt: "2024-06-01T00:00:00Z",
    cuotas: [{ id: "c1", numero: 1, monto: 1000, fechaVencimiento: null, estado: "pendiente", comprobante: "/uploads/v.pdf", comprobanteFiscal: null, iimpDocumento: null, documentoSie: null, documentoSieAnulado: false, documentoSieJustificacion: null, documentoSieFechaEmision: null }],
  };
}

function rowConCuotas(total: number, montos: number[]): FacturacionRow {
  return {
    id: "f1", solicitudId: "s1", tipo: "manual", tipoSolicitud: null, estado: "pendiente",
    montoTotal: total, moneda: "US$", modoPago: "cuotas", planCliente: false, standCode: "44",
    correoSolicitante: "a@b.com", empresaFacturacion: null, requisitos: null, iimpContrato: null, iimpCuentaCorriente: null, createdAt: "2024-06-01T00:00:00Z",
    cuotas: montos.map((m, i) => ({
      id: `c${i + 1}`, numero: i + 1, monto: m,
      fechaVencimiento: null, estado: "pendiente", comprobante: null, comprobanteFiscal: null, iimpDocumento: null, documentoSie: null, documentoSieAnulado: false, documentoSieJustificacion: null, documentoSieFechaEmision: null,
    })),
  };
}

const sampleRow: FacturacionRow = {
  id: "f1", solicitudId: "s1", tipo: "manual", tipoSolicitud: null, estado: "pendiente",
  montoTotal: 3000, moneda: "US$", modoPago: "cuotas", planCliente: false, standCode: "44",
  correoSolicitante: "a@b.com", empresaFacturacion: null, requisitos: null, iimpContrato: null, iimpCuentaCorriente: null, createdAt: "2024-06-01T00:00:00Z",
  cuotas: [],
};

describe("PagosApplicationService", () => {
  it("listar delega en listarPorCliente con la identidad", async () => {
    const repo = mockRepo();
    repo.listarPorCliente = vi.fn().mockResolvedValue({ data: [], total: 0 });
    const svc = new PagosApplicationService(repo);
    await svc.listar(ident, { page: 2, perPage: 10 });
    expect(repo.listarPorCliente).toHaveBeenCalledWith({ userId: "u1", email: "a@b.com", page: 2, perPage: 10 });
  });

  it("listar propaga el filtro de empresa del modo Ver como", async () => {
    const repo = mockRepo();
    repo.listarPorCliente = vi.fn().mockResolvedValue({ data: [], total: 0 });
    const svc = new PagosApplicationService(repo);
    await svc.listar(ident, { page: 1, perPage: 10, empresaId: "empresa-1" });
    expect(repo.listarPorCliente).toHaveBeenCalledWith({
      userId: "u1", email: "a@b.com", page: 1, perPage: 10, empresaId: "empresa-1",
    });
  });

  it("factura resuelve la URL del documento IIMP para una cuota propia", async () => {
    vi.stubEnv("FACTURAS_PDF_URL_TEMPLATE", "https://cdn.example/pdf/{ruc}-{tipo}-{serie}-{numero}.pdf");
    vi.stubEnv("FACTURAS_EMISOR_RUC", "20107972090");
    const repo = mockRepo();
    const row = rowConCuotas(1000, [1000]);
    row.cuotas[0] = {
      ...row.cuotas[0]!,
      iimpDocumento: {
        tipoDocumento: "01", serie: "FRS1", numero: 4, fechaEmision: "2026-10-06",
        tipoCambio: "3.435", igv: "1339.20", total: "8779.20",
      },
    };
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(true);
    repo.facturacionDeCuota = vi.fn().mockResolvedValue(row);
    const svc = new PagosApplicationService(repo);

    await expect(svc.factura("c1", ident)).resolves.toEqual({
      url: "https://cdn.example/pdf/20107972090-01-FRS1-4.pdf",
      nombre: "FRS1-4.pdf",
    });
    vi.unstubAllEnvs();
  });

  it("factura descarga el documento notificado por el SIE via el repositorio del IIMP", async () => {
    vi.stubEnv("FACTURAS_PDF_URL_TEMPLATE", "https://cdn.example/vouchers/{ruc}-{tipo}-{serie}-{numero}.pdf");
    vi.stubEnv("FACTURAS_EMISOR_RUC", "20107972090");
    const repo = mockRepo();
    const row = rowConCuotas(1000, [1000]);
    row.cuotas[0] = { ...row.cuotas[0]!, documentoSie: "20107972090-01-F009-3303.pdf" };
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(true);
    repo.facturacionDeCuota = vi.fn().mockResolvedValue(row);
    const svc = new PagosApplicationService(repo);

    await expect(svc.factura("c1", ident)).resolves.toEqual({
      url: "https://cdn.example/vouchers/20107972090-01-F009-3303.pdf",
      nombre: "20107972090-01-F009-3303.pdf",
    });
    vi.unstubAllEnvs();
  });

  it("factura con omitirPropiedad (staff de facturacion) no valida propiedad", async () => {
    vi.stubEnv("FACTURAS_PDF_URL_TEMPLATE", "https://cdn.example/vouchers/{ruc}-{tipo}-{serie}-{numero}.pdf");
    vi.stubEnv("FACTURAS_EMISOR_RUC", "20107972090");
    const repo = mockRepo();
    const row = rowConCuotas(1000, [1000]);
    row.cuotas[0] = { ...row.cuotas[0]!, documentoSie: "20107972090-01-F009-3303.pdf" };
    repo.facturacionDeCuota = vi.fn().mockResolvedValue(row);
    const svc = new PagosApplicationService(repo);

    await expect(svc.factura("c1", ident, { omitirPropiedad: true })).resolves.toEqual({
      url: "https://cdn.example/vouchers/20107972090-01-F009-3303.pdf",
      nombre: "20107972090-01-F009-3303.pdf",
    });
    expect(repo.esPropietarioDeCuota).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("factura rechaza descargar un documento anulado por el IIMP (409)", async () => {
    const repo = mockRepo();
    const row = rowConCuotas(1000, [1000]);
    row.cuotas[0] = { ...row.cuotas[0]!, documentoSieAnulado: true };
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(true);
    repo.facturacionDeCuota = vi.fn().mockResolvedValue(row);
    const svc = new PagosApplicationService(repo);

    await expect(svc.factura("c1", ident)).rejects.toMatchObject({ status: 409 });
  });

  it("detalle lanza 404 si la facturacion no existe", async () => {
    const repo = mockRepo();
    repo.detalle = vi.fn().mockResolvedValue(null);
    const svc = new PagosApplicationService(repo);
    await expect(svc.detalle("x", ident)).rejects.toBeInstanceOf(DomainError);
  });

  it("detalle lanza 403 si no es propietario", async () => {
    const repo = mockRepo();
    repo.detalle = vi.fn().mockResolvedValue(sampleRow);
    repo.esPropietario = vi.fn().mockResolvedValue(false);
    const svc = new PagosApplicationService(repo);
    await expect(svc.detalle("f1", ident)).rejects.toMatchObject({ status: 403 });
  });

  it("agregarCuota exige propiedad y no toca el repo si no lo es", async () => {
    const repo = mockRepo();
    repo.esPropietario = vi.fn().mockResolvedValue(false);
    const svc = new PagosApplicationService(repo);
    await expect(svc.agregarCuota("f1", 100, null, ident)).rejects.toMatchObject({ status: 403 });
    expect(repo.agregarCuota).not.toHaveBeenCalled();
  });

  it("agregarCuota usa el email del cliente como autor", async () => {
    const repo = mockRepo();
    repo.esPropietario = vi.fn().mockResolvedValue(true);
    repo.detalle = vi.fn().mockResolvedValue(rowConCuotas(1000, []));
    repo.agregarCuota = vi.fn().mockResolvedValue(undefined);
    const svc = new PagosApplicationService(repo);
    await svc.agregarCuota("f1", 100, null, ident);
    expect(repo.agregarCuota).toHaveBeenCalledWith("f1", 100, null, "a@b.com");
  });

  it("eliminarCuota exige propiedad de la cuota", async () => {
    const repo = mockRepo();
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(false);
    const svc = new PagosApplicationService(repo);
    await expect(svc.eliminarCuota("c1", ident)).rejects.toMatchObject({ status: 403 });
    expect(repo.eliminarCuota).not.toHaveBeenCalled();
  });

  it("agregarCuota rechaza si la suma de cuotas supera el monto total", async () => {
    const repo = mockRepo();
    repo.esPropietario = vi.fn().mockResolvedValue(true);
    repo.detalle = vi.fn().mockResolvedValue(rowConCuotas(2000, [1000, 1000]));
    const svc = new PagosApplicationService(repo);
    await expect(svc.agregarCuota("f1", 500, null, ident)).rejects.toMatchObject({ status: 400 });
    expect(repo.agregarCuota).not.toHaveBeenCalled();
  });

  it("agregarCuota permite si la suma no supera el total", async () => {
    const repo = mockRepo();
    repo.esPropietario = vi.fn().mockResolvedValue(true);
    repo.detalle = vi.fn().mockResolvedValue(rowConCuotas(2000, [500]));
    repo.agregarCuota = vi.fn().mockResolvedValue(undefined);
    const svc = new PagosApplicationService(repo);
    await svc.agregarCuota("f1", 1500, null, ident);
    expect(repo.agregarCuota).toHaveBeenCalledWith("f1", 1500, null, "a@b.com");
  });

  it("actualizarCuota rechaza si el nuevo monto excede el total", async () => {
    const repo = mockRepo();
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(true);
    repo.facturacionDeCuota = vi.fn().mockResolvedValue(rowConCuotas(2000, [1000, 1000]));
    const svc = new PagosApplicationService(repo);
    await expect(svc.actualizarCuota("c1", { monto: 1500 }, ident)).rejects.toMatchObject({ status: 400 });
    expect(repo.actualizarCuota).not.toHaveBeenCalled();
  });

  it("actualizarCuota rechaza si la cuota ya tiene voucher adjunto", async () => {
    const repo = mockRepo();
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(true);
    repo.facturacionDeCuota = vi.fn().mockResolvedValue(rowConVoucher());
    const svc = new PagosApplicationService(repo);
    await expect(svc.actualizarCuota("c1", { monto: 500 }, ident)).rejects.toMatchObject({ status: 409 });
    expect(repo.actualizarCuota).not.toHaveBeenCalled();
  });

  it("eliminarCuota rechaza si la cuota ya tiene voucher adjunto", async () => {
    const repo = mockRepo();
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(true);
    repo.facturacionDeCuota = vi.fn().mockResolvedValue(rowConVoucher());
    const svc = new PagosApplicationService(repo);
    await expect(svc.eliminarCuota("c1", ident)).rejects.toMatchObject({ status: 409 });
    expect(repo.eliminarCuota).not.toHaveBeenCalled();
  });

  it("adjuntarVoucher exige propiedad de la cuota", async () => {
    const repo = mockRepo();
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(false);
    const svc = new PagosApplicationService(repo);
    await expect(svc.adjuntarVoucher("c1", "/uploads/x.pdf", ident)).rejects.toMatchObject({ status: 403 });
    expect(repo.adjuntarVoucher).not.toHaveBeenCalled();
  });

  it("actualizarCuota delega cuando es propietario", async () => {
    const repo = mockRepo();
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(true);
    repo.facturacionDeCuota = vi.fn().mockResolvedValue(rowConCuotas(2000, [500]));
    repo.actualizarCuota = vi.fn().mockResolvedValue(undefined);
    const svc = new PagosApplicationService(repo);
    await svc.actualizarCuota("c1", { monto: 500 }, ident);
    expect(repo.actualizarCuota).toHaveBeenCalledWith("c1", { monto: 500 }, "a@b.com");
  });

  // ==================== PLAN DEL CLIENTE (contrato) ====================
  it("no permite agregar cuota cuando el plan viene del contrato", async () => {
    const repo = mockRepo();
    repo.esPropietario = vi.fn().mockResolvedValue(true);
    repo.detalle = vi.fn().mockResolvedValue({ ...rowConCuotas(2000, [1000]), planCliente: true });
    const svc = new PagosApplicationService(repo);

    await expect(svc.agregarCuota("f1", 500, null, ident)).rejects.toMatchObject({ status: 409 });
    expect(repo.agregarCuota).not.toHaveBeenCalled();
  });

  it("no permite editar ni eliminar cuotas del plan del contrato", async () => {
    const repo = mockRepo();
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(true);
    repo.facturacionDeCuota = vi.fn().mockResolvedValue({ ...rowConCuotas(2000, [1000]), planCliente: true });
    const svc = new PagosApplicationService(repo);

    await expect(svc.actualizarCuota("c1", { monto: 500 }, ident)).rejects.toMatchObject({ status: 409 });
    await expect(svc.eliminarCuota("c1", ident)).rejects.toMatchObject({ status: 409 });
    expect(repo.actualizarCuota).not.toHaveBeenCalled();
    expect(repo.eliminarCuota).not.toHaveBeenCalled();
  });

  it("si permite adjuntar el voucher de pago con plan del contrato", async () => {
    const repo = mockRepo();
    repo.esPropietarioDeCuota = vi.fn().mockResolvedValue(true);
    repo.facturacionDeCuota = vi.fn().mockResolvedValue({ ...rowConCuotas(2000, [1000]), planCliente: true });
    repo.adjuntarVoucher = vi.fn().mockResolvedValue(undefined);
    const svc = new PagosApplicationService(repo);

    await svc.adjuntarVoucher("c1", "/uploads/voucher.pdf", ident);
    expect(repo.adjuntarVoucher).toHaveBeenCalledWith("c1", "/uploads/voucher.pdf", "a@b.com");
  });
});
