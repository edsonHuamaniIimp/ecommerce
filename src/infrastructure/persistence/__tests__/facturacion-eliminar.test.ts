import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(async (_consulta: TemplateStringsArray, ..._valores: unknown[]): Promise<unknown[]> => []),
  facturacion: { update: vi.fn(), count: vi.fn(async () => 0) },
  facturacionProgramada: { count: vi.fn(async () => 0) },
  facturacionSolicitudIntento: { count: vi.fn(async () => 0) },
  facturacionHistorial: { create: vi.fn() },
  solicitud: { findUnique: vi.fn(), updateMany: vi.fn(async () => ({ count: 1 })) },
}));
const prismaMock = vi.hoisted(() => ({ $transaction: vi.fn() }));

vi.mock("@/lib/server/db", () => ({ prisma: prismaMock }));

import { FacturacionPrismaRepository } from "../facturacion-repository";
import {
  ACCIONES_FACTURACION,
  BAJA_FACTURACION_TEXTOS,
  ESTADOS_FACTURACION,
  ESTADOS_PAGO_SOLICITUD,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";

const FACT = "fact-1";
const SOL = "sol-1";

/** Facturacion anticipada de un stand regular, sin pagos ni facturas. */
function facturacion(extra: Record<string, unknown> = {}) {
  return { id: FACT, solicitudId: SOL, estado: ESTADOS_FACTURACION.PENDIENTE, _count: { cuotas: 0 }, ...extra };
}
function solicitud(extra: Record<string, unknown> = {}) {
  return { tipo: null, flgActivo: true, estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO, iimpContrato: null, ...extra };
}

const darDeBaja = () => new FacturacionPrismaRepository().eliminar(FACT, "liset@iimp.org.pe");

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
  tx.facturacion.update.mockResolvedValue(facturacion());
  tx.solicitud.findUnique.mockResolvedValue(solicitud());
});

describe("eliminar (baja de una facturacion)", () => {
  it("bloquea la facturacion y sus cuotas antes de darla de baja", async () => {
    await darDeBaja();
    const consultas = tx.$queryRaw.mock.calls.map((llamada) => [...llamada[0]].join("?"));
    expect(consultas).toEqual([
      expect.stringMatching(/FROM facturacion WHERE id = \? FOR UPDATE/),
      expect.stringMatching(/FROM facturacion_cuota WHERE facturacion_id = \? FOR UPDATE/),
    ]);
    expect(Math.max(...tx.$queryRaw.mock.invocationCallOrder)).toBeLessThan(tx.facturacion.update.mock.invocationCallOrder[0]!);
    expect(tx.facturacion.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: FACT }, data: { flgActivo: false } }));
  });

  it("stand regular sin movimientos: la solicitud deja de figurar en Facturacion (tambien la anticipada)", async () => {
    const resultado = await darDeBaja();

    expect(resultado).toEqual({ solicitudLiberada: true });
    expect(tx.solicitud.updateMany).toHaveBeenCalledWith({
      where: { id: SOL, estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO, iimpContrato: null },
      data: { estadoPago: null, facturacionAnticipadaAt: null, facturacionAnticipadaPor: null },
    });
    expect(tx.facturacionHistorial.create).toHaveBeenCalledWith({
      data: {
        facturacionId: FACT,
        accion: ACCIONES_FACTURACION.ELIMINAR,
        detalle: BAJA_FACTURACION_TEXTOS.SOLICITUD_LIBERADA,
        createdBy: "liset@iimp.org.pe",
      },
    });
  });

  it.each([
    ["una cuota con pago, voucher o factura", () => tx.facturacion.update.mockResolvedValue(facturacion({ _count: { cuotas: 1 } }))],
    ["la facturacion pagada", () => tx.facturacion.update.mockResolvedValue(facturacion({ estado: ESTADOS_FACTURACION.PAGADO }))],
    ["la solicitud pagada", () => tx.solicitud.findUnique.mockResolvedValue(solicitud({ estadoPago: ESTADOS_PAGO_SOLICITUD.PAGADO }))],
    ["registro en el SIE", () => tx.solicitud.findUnique.mockResolvedValue(solicitud({ iimpContrato: "C-123" }))],
    ["pabellon internacional", () => tx.solicitud.findUnique.mockResolvedValue(solicitud({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA }))],
    ["reserva con auspicios", () => tx.solicitud.findUnique.mockResolvedValue(solicitud({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO }))],
    ["solicitud dada de baja", () => tx.solicitud.findUnique.mockResolvedValue(solicitud({ flgActivo: false }))],
    ["otra facturacion activa", () => tx.facturacion.count.mockResolvedValueOnce(1)],
    ["una factura programada", () => tx.facturacionProgramada.count.mockResolvedValueOnce(1)],
    ["un intento de factura", () => tx.facturacionSolicitudIntento.count.mockResolvedValueOnce(1)],
  ])("con %s: solo da de baja el registro; la solicitud queda como estaba", async (_caso, preparar) => {
    preparar();

    const resultado = await darDeBaja();

    expect(resultado).toEqual({ solicitudLiberada: false });
    expect(tx.facturacion.update).toHaveBeenCalled();
    expect(tx.solicitud.updateMany).not.toHaveBeenCalled();
    expect(tx.facturacionHistorial.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ detalle: BAJA_FACTURACION_TEXTOS.DADA_DE_BAJA }),
    });
  });

  it("si la solicitud cambio en paralelo (ya no esta pendiente de pago), no la toca", async () => {
    tx.solicitud.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(darDeBaja()).resolves.toEqual({ solicitudLiberada: false });
    expect(tx.facturacionHistorial.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ detalle: BAJA_FACTURACION_TEXTOS.DADA_DE_BAJA }),
    });
  });
});
