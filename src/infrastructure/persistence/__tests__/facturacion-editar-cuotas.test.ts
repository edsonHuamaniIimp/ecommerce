import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(async (_consulta: TemplateStringsArray, ..._valores: unknown[]): Promise<unknown[]> => []),
  facturacionCuota: { findMany: vi.fn(), update: vi.fn(), delete: vi.fn(), create: vi.fn() },
  facturacionProgramada: { count: vi.fn(async () => 0) },
  facturacionCuotaVersion: { findFirst: vi.fn(async () => null), create: vi.fn() },
  facturacionHistorial: { create: vi.fn() },
}));
const prismaMock = vi.hoisted(() => ({ $transaction: vi.fn() }));

vi.mock("@/lib/server/db", () => ({ prisma: prismaMock }));

import { FacturacionPrismaRepository } from "../facturacion-repository";
import { API_ERROR_CODES, ESTADOS_CUOTA } from "@/lib/shared/constants";
import type { CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";

const FACT = "fact-1";

/** Cuota de facturacion_cuota tal como la lee el repositorio (sin factura ni pago por defecto). */
function cuota(numero: number, monto: number, fecha: string, extra: Record<string, unknown> = {}) {
  return {
    id: `cuota-${numero}`,
    numero,
    monto,
    fechaVencimiento: new Date(`${fecha}T00:00:00.000Z`),
    estado: ESTADOS_CUOTA.PENDIENTE,
    comprobanteFiscal: null,
    iimpDocumento: null,
    divisiones: [] as Array<{ monto: number }>,
    ...extra,
  };
}

const ANTERIORES: CuotaCronograma[] = [
  { numero: 1, monto: 5000, fechaVencimiento: "2027-01-15", estado: ESTADOS_CUOTA.PENDIENTE },
  { numero: 2, monto: 3000, fechaVencimiento: "2027-03-15", estado: ESTADOS_CUOTA.PENDIENTE },
  { numero: 3, monto: 2000, fechaVencimiento: "2027-05-15", estado: ESTADOS_CUOTA.PENDIENTE },
];

function editar(nuevas: CuotaCronograma[]) {
  return new FacturacionPrismaRepository().aplicarEdicionCuotas(
    FACT,
    { anteriores: ANTERIORES, nuevas, total: 10000, motivo: "Adenda firmada", detalle: "cambio", documentos: [] },
    "admin@iimp.org.pe",
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
});

describe("aplicarEdicionCuotas: bloqueo al guardar", () => {
  it("bloquea la facturacion y sus cuotas antes de leer el cronograma", async () => {
    tx.facturacionCuota.findMany.mockResolvedValue([
      cuota(1, 5000, "2027-01-15"),
      cuota(2, 3000, "2027-03-15"),
      cuota(3, 2000, "2027-05-15"),
    ]);

    const version = await editar([ANTERIORES[0]!, { ...ANTERIORES[1]!, fechaVencimiento: "2027-04-15" }, ANTERIORES[2]!]);

    expect(version).toBe(2);
    const consultas = tx.$queryRaw.mock.calls.map((llamada) => [...llamada[0]].join("?"));
    expect(consultas).toEqual([
      expect.stringMatching(/FROM facturacion WHERE id = \? FOR UPDATE/),
      expect.stringMatching(/FROM facturacion_cuota WHERE facturacion_id = \? FOR UPDATE/),
    ]);
    const ultimoLock = Math.max(...tx.$queryRaw.mock.invocationCallOrder);
    expect(ultimoLock).toBeLessThan(tx.facturacionCuota.findMany.mock.invocationCallOrder[0]!);
    expect(tx.facturacionCuota.update).toHaveBeenCalledTimes(1);
  });

  it("no cambia una cuota cuya factura se pidio mientras se editaba", async () => {
    tx.facturacionCuota.findMany.mockResolvedValue([
      cuota(1, 5000, "2027-01-15"),
      cuota(2, 3000, "2027-03-15", { divisiones: [{ monto: 3000 }] }),
      cuota(3, 2000, "2027-05-15"),
    ]);

    await expect(editar([ANTERIORES[0]!, { ...ANTERIORES[1]!, monto: 2500 }, { ...ANTERIORES[2]!, monto: 2500 }])).rejects.toMatchObject({
      status: 409,
      code: API_ERROR_CODES.CONFLICT,
      message: expect.stringContaining("La cuota 2 ya está con su factura solicitada"),
    });
    expect(tx.facturacionCuota.update).not.toHaveBeenCalled();
    expect(tx.facturacionCuotaVersion.create).not.toHaveBeenCalled();
  });

  it("no quita una cuota que se facturo mientras se editaba", async () => {
    tx.facturacionCuota.findMany.mockResolvedValue([
      cuota(1, 5000, "2027-01-15"),
      cuota(2, 3000, "2027-03-15"),
      cuota(3, 2000, "2027-05-15", { comprobanteFiscal: "https://s3/factura.pdf" }),
    ]);

    await expect(editar([ANTERIORES[0]!, { ...ANTERIORES[1]!, monto: 5000 }])).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("La cuota 3 ya está"),
    });
    expect(tx.facturacionCuota.delete).not.toHaveBeenCalled();
  });

  it("una cuota pagada que no cambia no impide editar las demas", async () => {
    tx.facturacionCuota.findMany.mockResolvedValue([
      cuota(1, 5000, "2027-01-15", { estado: ESTADOS_CUOTA.PAGADO }),
      cuota(2, 3000, "2027-03-15"),
      cuota(3, 2000, "2027-05-15"),
    ]);

    await expect(editar([ANTERIORES[0]!, ANTERIORES[1]!, { ...ANTERIORES[2]!, fechaVencimiento: "2027-06-15" }])).resolves.toBe(2);
    expect(tx.facturacionCuota.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "cuota-3" } }));
  });
});
