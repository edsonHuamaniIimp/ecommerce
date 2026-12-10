import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = vi.hoisted(() => ({
  solicitud: { findUnique: vi.fn(), update: vi.fn() },
  solicitudStand: { findMany: vi.fn() },
  gessStand: { findMany: vi.fn() },
  facturacion: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  facturacionHistorial: { createMany: vi.fn() },
  /* Sin versiones: la orden de pago alinea las cuotas con el plan de la solicitud. */
  facturacionCuotaVersion: { count: vi.fn(async () => 0) },
}));
const prismaMock = vi.hoisted(() => ({
  $transaction: vi.fn(),
  solicitud: { findUnique: vi.fn() },
  solicitudStand: { findMany: vi.fn() },
  gessStand: { findUnique: vi.fn(), update: vi.fn() },
  facturacion: { findMany: vi.fn(), count: vi.fn() },
  userRole: { findMany: vi.fn() },
}));

vi.mock("@/lib/server/db", () => ({ prisma: prismaMock }));

import { SolicitudesPrismaRepository } from "../solicitudes-repository";
import { FacturacionPrismaRepository } from "../facturacion-repository";
import { CUOTA_CON_MOVIMIENTO } from "../facturacion-movimientos";
import { DomainError } from "@/domain/errors/domain-error";
import { ACCIONES_FACTURACION, API_ERROR_CODES, ESTADOS_FACTURACION, ESTADOS_PAGO_SOLICITUD, MENSAJE_ORDEN_PAGO_SOLICITUD_DADA_DE_BAJA, TIPOS_SOLICITUD, VISTAS_FACTURACION } from "@/lib/shared/constants";

const SOL = "sol-1";
const solicitud = (extra: Record<string, unknown> = {}) => ({
  gessStandId: null, planCuotas: null, moneda: null, tipoCambio: null, estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO, flgActivo: true, tipo: null, ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
  tx.solicitudStand.findMany.mockResolvedValue([]);
  tx.facturacion.findFirst.mockResolvedValue(null);
  tx.facturacion.create.mockResolvedValue({ id: "fact-nueva" });
});

describe("marcarOrdenPago: la orden automatica respeta las bajas", () => {
  it("no recrea la Facturacion que se dio de baja", async () => {
    tx.solicitud.findUnique.mockResolvedValue(solicitud());
    tx.facturacion.findMany.mockResolvedValue([{ flgActivo: false }]);

    await new SolicitudesPrismaRepository().marcarOrdenPago(SOL, { automatica: true });

    expect(tx.facturacion.create).not.toHaveBeenCalled();
    expect(tx.solicitud.update).not.toHaveBeenCalled();
  });

  it("no genera la orden de una solicitud dada de baja", async () => {
    tx.solicitud.findUnique.mockResolvedValue(solicitud({ flgActivo: false }));
    tx.facturacion.findMany.mockResolvedValue([]);

    await new SolicitudesPrismaRepository().marcarOrdenPago(SOL, { automatica: true });

    expect(tx.facturacion.create).not.toHaveBeenCalled();
    expect(tx.solicitud.update).not.toHaveBeenCalled();
  });

  it("flujo regular: sin Facturacion previa la crea (primera orden de pago)", async () => {
    tx.solicitud.findUnique.mockResolvedValue(solicitud({ tipo: null }));
    tx.facturacion.findMany.mockResolvedValue([]);

    await new SolicitudesPrismaRepository().marcarOrdenPago(SOL, { automatica: true });

    expect(tx.facturacion.create).toHaveBeenCalledTimes(1);
  });

  it.each([TIPOS_SOLICITUD.RESERVA_EMPRESA, TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO])(
    "reserva administrativa (%s): la aprobacion nunca crea la Facturacion",
    async (tipo) => {
      tx.solicitud.findUnique.mockResolvedValue(solicitud({ tipo }));
      tx.facturacion.findMany.mockResolvedValue([]);

      await new SolicitudesPrismaRepository().marcarOrdenPago(SOL, { automatica: true });

      expect(tx.facturacion.create).not.toHaveBeenCalled();
      expect(tx.solicitud.update).not.toHaveBeenCalled();
    },
  );

  it("reserva administrativa: la aprobacion actualiza la Facturacion con la que nacio", async () => {
    tx.solicitud.findUnique.mockResolvedValue(solicitud({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO }));
    tx.facturacion.findMany.mockResolvedValue([{ flgActivo: true }]);
    tx.facturacion.findFirst.mockResolvedValue({ id: "fact-reserva", estado: ESTADOS_FACTURACION.PENDIENTE });
    tx.facturacion.update.mockResolvedValue({ id: "fact-reserva" });

    await new SolicitudesPrismaRepository().marcarOrdenPago(SOL, { automatica: true });

    expect(tx.facturacion.create).not.toHaveBeenCalled();
    expect(tx.facturacion.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "fact-reserva" } }));
  });

  it("con una Facturacion activa la actualiza y no crea otra", async () => {
    tx.solicitud.findUnique.mockResolvedValue(solicitud());
    tx.facturacion.findMany.mockResolvedValue([{ flgActivo: false }, { flgActivo: true }]);
    tx.facturacion.findFirst.mockResolvedValue({ id: "fact-activa", estado: ESTADOS_FACTURACION.PENDIENTE });
    tx.facturacion.update.mockResolvedValue({ id: "fact-activa" });

    await new SolicitudesPrismaRepository().marcarOrdenPago(SOL, { automatica: true });

    expect(tx.facturacion.create).not.toHaveBeenCalled();
    expect(tx.facturacion.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "fact-activa" } }));
  });

  it("la orden manual sobre una solicitud dada de baja se rechaza (409) y no crea nada", async () => {
    tx.solicitud.findUnique.mockResolvedValue(solicitud({ flgActivo: false }));

    const orden = new SolicitudesPrismaRepository().marcarOrdenPago(SOL);

    await expect(orden).rejects.toBeInstanceOf(DomainError);
    await expect(orden).rejects.toMatchObject({ status: 409, code: API_ERROR_CODES.CONFLICT, message: MENSAJE_ORDEN_PAGO_SOLICITUD_DADA_DE_BAJA });
    expect(tx.facturacion.create).not.toHaveBeenCalled();
    expect(tx.solicitud.update).not.toHaveBeenCalled();
  });

  it("la orden manual si recrea la Facturacion dada de baja", async () => {
    tx.solicitud.findUnique.mockResolvedValue(solicitud());
    tx.facturacion.findMany.mockResolvedValue([{ flgActivo: false }]);

    await new SolicitudesPrismaRepository().marcarOrdenPago(SOL);

    expect(tx.facturacion.findMany).not.toHaveBeenCalled();
    expect(tx.facturacion.create).toHaveBeenCalledTimes(1);
  });
});

describe("darDeBajaSolicitud: la orden de pago cae con la solicitud", () => {
  beforeEach(() => {
    prismaMock.solicitud.findUnique.mockResolvedValue({ gessStandId: null, flgActivo: true });
    prismaMock.solicitudStand.findMany.mockResolvedValue([]);
  });

  it("da de baja la Facturacion sin movimientos y lo deja en su historial", async () => {
    tx.facturacion.findMany.mockResolvedValue([{ id: "fact-1" }]);

    await new SolicitudesPrismaRepository().darDeBajaSolicitud(SOL, "admin@iimp.org.pe");

    expect(tx.solicitud.update).toHaveBeenCalledWith({ where: { id: SOL }, data: { flgActivo: false } });
    expect(tx.facturacion.findMany).toHaveBeenCalledWith({
      where: { solicitudId: SOL, flgActivo: true, estado: { not: ESTADOS_FACTURACION.PAGADO }, cuotas: { none: CUOTA_CON_MOVIMIENTO } },
      select: { id: true },
    });
    expect(tx.facturacion.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["fact-1"] } }, data: { flgActivo: false } });
    expect(tx.facturacionHistorial.createMany.mock.calls[0]![0].data).toEqual([
      expect.objectContaining({ facturacionId: "fact-1", accion: ACCIONES_FACTURACION.ELIMINAR, createdBy: "admin@iimp.org.pe" }),
    ]);
  });

  it("conserva la Facturacion con movimientos", async () => {
    tx.facturacion.findMany.mockResolvedValue([]);

    await new SolicitudesPrismaRepository().darDeBajaSolicitud(SOL, "admin@iimp.org.pe");

    expect(tx.solicitud.update).toHaveBeenCalled();
    expect(tx.facturacion.updateMany).not.toHaveBeenCalled();
    expect(tx.facturacionHistorial.createMany).not.toHaveBeenCalled();
  });
});

describe("listar (Facturacion admin): oculta las ordenes de solicitudes dadas de baja", () => {
  it("solo lista solicitudes activas, salvo ordenes pagadas o con movimientos", async () => {
    prismaMock.facturacion.findMany.mockResolvedValue([]);
    prismaMock.facturacion.count.mockResolvedValue(0);

    await new FacturacionPrismaRepository().listar({ page: 1, perPage: 10, vista: VISTAS_FACTURACION.AUSPICIOS });

    const where = prismaMock.facturacion.findMany.mock.calls[0]![0].where;
    expect(where.flgActivo).toBe(true);
    expect(where.OR).toEqual([
      { solicitud: { flgActivo: true } },
      { estado: ESTADOS_FACTURACION.PAGADO },
      { cuotas: { some: CUOTA_CON_MOVIMIENTO } },
    ]);
  });
});
