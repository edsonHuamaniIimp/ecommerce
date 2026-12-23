import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(async (_consulta: TemplateStringsArray, ..._valores: unknown[]): Promise<unknown[]> => []),
  solicitud: { findUnique: vi.fn(), update: vi.fn() },
  solicitudDocumento: { updateMany: vi.fn(async () => ({ count: 0 })), create: vi.fn() },
  solicitudCuotaVersion: { findFirst: vi.fn(async () => null), create: vi.fn() },
  facturacion: { findUnique: vi.fn() },
  facturacionCuota: { update: vi.fn(), delete: vi.fn(), create: vi.fn() },
  facturacionProgramada: { count: vi.fn(async () => 0) },
  facturacionSolicitudIntento: { count: vi.fn(async () => 0) },
  facturacionHistorial: { create: vi.fn() },
}));
const prismaMock = vi.hoisted(() => ({ $transaction: vi.fn(), solicitud: { findUnique: vi.fn() } }));

vi.mock("@/lib/server/db", () => ({ prisma: prismaMock }));

import { SolicitudesPrismaRepository } from "../solicitudes-repository";
import {
  ACCIONES_FACTURACION,
  API_ERROR_CODES,
  ESTADOS_FACTURACION,
  ESTADOS_PAGO_SOLICITUD,
  ORIGEN_EDICION_CUOTAS_SOLICITUDES,
  RESULTADOS_APROBACION,
} from "@/lib/shared/constants";
import type { EdicionCuotasSolicitudData } from "@/domain/ports/solicitudes-repository";
import type { CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";

const SOL = "sol-1";
const FACT = "fact-1";

/** Facturacion anticipada: una cuota de 1000 (vencida), sin facturas ni pagos. */
const ANTERIORES: CuotaCronograma[] = [{ numero: 1, monto: 1000, fechaVencimiento: "2026-11-15" }];
const NUEVAS: CuotaCronograma[] = [
  { numero: 1, monto: 500, fechaVencimiento: "2027-01-15" },
  { numero: 2, monto: 500, fechaVencimiento: "2027-03-15" },
];
const PLAN_NUEVO = {
  modalidad: "personalizado",
  total: 1000,
  cuotas: [
    { numero: 1, porcentaje: 50, monto: 500, fechaVencimiento: "2027-01-15" },
    { numero: 2, porcentaje: 50, monto: 500, fechaVencimiento: "2027-03-15" },
  ],
};

function solicitud(extra: Record<string, unknown> = {}) {
  return {
    planCuotas: { total: 1000, cuotas: [{ numero: 1, porcentaje: 100, monto: 1000, fechaVencimiento: "2026-11-15" }] },
    flgActivo: true,
    estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO,
    iimpContrato: null,
    contratoHabilitado: true,
    revisiones: [{ estado: RESULTADOS_APROBACION.PENDIENTE }],
    sgcExpediente: null,
    facturaciones: [{ id: FACT }],
    ...extra,
  };
}

function facturacion(extra: Record<string, unknown> = {}) {
  return {
    estado: ESTADOS_FACTURACION.PENDIENTE,
    cuotas: [{ id: "cuota-1", numero: 1, monto: 1000, fechaVencimiento: new Date("2026-11-15T00:00:00.000Z") }],
    _count: { cuotas: 0 },
    ...extra,
  };
}

function editar(cambios: Partial<EdicionCuotasSolicitudData> = {}) {
  return new SolicitudesPrismaRepository().aplicarEdicionCuotas(SOL, {
    anteriores: ANTERIORES,
    nuevas: NUEVAS,
    plan: PLAN_NUEVO as never,
    contrato: { url: "/uploads/contrato.pdf", nombre: "Contrato.pdf" },
    motivo: "La empresa pidió dos cuotas",
    actor: "admin@iimp.org.pe",
    ...cambios,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
  tx.solicitud.findUnique.mockResolvedValue(solicitud());
  tx.facturacion.findUnique.mockResolvedValue(facturacion());
});

describe("aplicarEdicionCuotas (Solicitudes) con la solicitud en Facturacion sin movimientos", () => {
  it("bloquea la facturacion y sus cuotas antes de revisarlas", async () => {
    await editar();
    const consultas = tx.$queryRaw.mock.calls.map((llamada) => [...llamada[0]].join("?"));
    expect(consultas).toEqual([
      expect.stringMatching(/FROM solicitud WHERE id = \? FOR UPDATE/),
      expect.stringMatching(/FROM facturacion WHERE id = \? FOR UPDATE/),
      expect.stringMatching(/FROM facturacion_cuota WHERE facturacion_id = \? FOR UPDATE/),
    ]);
    const ultimoLock = Math.max(...tx.$queryRaw.mock.invocationCallOrder);
    expect(ultimoLock).toBeLessThan(tx.facturacion.findUnique.mock.invocationCallOrder[0]!);
  });

  it("reemplaza las cuotas de Facturacion, guarda el plan y deja constancia en su historial", async () => {
    const resultado = await editar();

    expect(resultado).toMatchObject({ facturacionActualizada: true, versionVigente: 2 });
    expect(tx.facturacionCuota.update).toHaveBeenCalledWith({
      where: { id: "cuota-1" },
      data: { monto: 500, fechaVencimiento: expect.any(Date) },
    });
    const fecha = (tx.facturacionCuota.update.mock.calls[0]![0] as { data: { fechaVencimiento: Date } }).data.fechaVencimiento;
    expect(fecha.toISOString().slice(0, 10)).toBe("2027-01-15");
    expect(tx.facturacionCuota.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ facturacionId: FACT, numero: 2, monto: 500 }),
    });
    expect(tx.facturacionCuota.delete).not.toHaveBeenCalled();
    expect(tx.solicitud.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ planCuotas: PLAN_NUEVO }) }));
    expect(tx.facturacionHistorial.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        facturacionId: FACT,
        accion: ACCIONES_FACTURACION.EDITAR_CUOTAS,
        detalle: expect.stringContaining("desde Solicitudes"),
        metadata: expect.objectContaining({ origen: ORIGEN_EDICION_CUOTAS_SOLICITUDES }),
      }),
    });
  });

  it("quita las cuotas que sobran", async () => {
    tx.facturacion.findUnique.mockResolvedValue(
      facturacion({
        cuotas: [
          { id: "cuota-1", numero: 1, monto: 500, fechaVencimiento: new Date("2027-01-15T00:00:00.000Z") },
          { id: "cuota-2", numero: 2, monto: 500, fechaVencimiento: new Date("2027-03-15T00:00:00.000Z") },
        ],
      }),
    );
    await editar({
      anteriores: NUEVAS,
      nuevas: [{ numero: 1, monto: 1000, fechaVencimiento: "2027-02-15" }],
    });
    expect(tx.facturacionCuota.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "cuota-1" } }));
    expect(tx.facturacionCuota.delete).toHaveBeenCalledWith({ where: { id: "cuota-2" } });
    expect(tx.facturacionCuota.create).not.toHaveBeenCalled();
  });

  it.each([
    ["una cuota con movimiento (pagada, voucher, factura)", () => tx.facturacion.findUnique.mockResolvedValue(facturacion({ _count: { cuotas: 1 } }))],
    ["la facturacion ya no esta pendiente", () => tx.facturacion.findUnique.mockResolvedValue(facturacion({ estado: ESTADOS_FACTURACION.PAGADO }))],
    ["una factura programada", () => tx.facturacionProgramada.count.mockResolvedValueOnce(1)],
    ["un intento de factura fallido", () => tx.facturacionSolicitudIntento.count.mockResolvedValueOnce(1)],
    ["ya registrada en el SIE", () => tx.solicitud.findUnique.mockResolvedValue(solicitud({ iimpContrato: "C-1" }))],
    ["dos facturaciones activas", () => tx.solicitud.findUnique.mockResolvedValue(solicitud({ facturaciones: [{ id: FACT }, { id: "fact-2" }] }))],
    ["pagada", () => tx.solicitud.findUnique.mockResolvedValue(solicitud({ estadoPago: ESTADOS_PAGO_SOLICITUD.PAGADO }))],
    ["estado de pago sin cobranza", () => tx.solicitud.findUnique.mockResolvedValue(solicitud({ facturaciones: [] }))],
  ])("con %s mientras se editaba: 409 y no toca nada", async (_caso, preparar) => {
    preparar();
    await expect(editar()).rejects.toMatchObject({
      status: 409,
      code: API_ERROR_CODES.CONFLICT,
      message: expect.stringContaining("movimientos en Facturación"),
    });
    expect(tx.solicitud.update).not.toHaveBeenCalled();
    expect(tx.solicitudDocumento.updateMany).not.toHaveBeenCalled();
    expect(tx.facturacionCuota.update).not.toHaveBeenCalled();
    expect(tx.facturacionHistorial.create).not.toHaveBeenCalled();
  });

  it("si las cuotas de Facturacion cambiaron desde la vista previa, no pisa nada", async () => {
    tx.facturacion.findUnique.mockResolvedValue(
      facturacion({ cuotas: [{ id: "cuota-1", numero: 1, monto: 1000, fechaVencimiento: new Date("2026-12-31T00:00:00.000Z") }] }),
    );
    await expect(editar()).rejects.toMatchObject({ status: 409, message: expect.stringContaining("cambiaron mientras editabas") });
    expect(tx.solicitud.update).not.toHaveBeenCalled();
  });
});

describe("aplicarEdicionCuotas (Solicitudes) sin Facturacion", () => {
  it("compara con el plan, no toca Facturacion y responde facturacionActualizada=false", async () => {
    tx.solicitud.findUnique.mockResolvedValue(solicitud({ estadoPago: null, facturaciones: [] }));

    const resultado = await editar();

    expect(resultado.facturacionActualizada).toBe(false);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.facturacion.findUnique).not.toHaveBeenCalled();
    expect(tx.facturacionCuota.update).not.toHaveBeenCalled();
    expect(tx.facturacionHistorial.create).not.toHaveBeenCalled();
    expect(tx.solicitud.update).toHaveBeenCalled();
  });
});

describe("detalle: la facturacion dada de baja no cuenta", () => {
  it("solo trae las facturaciones activas, igual que la bandeja", async () => {
    prismaMock.solicitud.findUnique.mockResolvedValueOnce(null);
    await new SolicitudesPrismaRepository().detalle(SOL);
    expect(prismaMock.solicitud.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({ facturaciones: expect.objectContaining({ where: { flgActivo: true } }) }),
      }),
    );
  });
});
