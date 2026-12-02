import { beforeEach, describe, expect, it, vi } from "vitest";
import { ALERTA_TIPOS, PERMISSIONS } from "@/lib/shared/constants";

const { findMany, createMany, enviarEmailPlantilla } = vi.hoisted(() => ({
  findMany: vi.fn(),
  createMany: vi.fn(),
  enviarEmailPlantilla: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  prisma: { userRole: { findMany }, alerta: { createMany } },
}));
vi.mock("@/lib/server/email", () => ({ enviarEmailPlantilla }));

import { DebidaDiligenciaNotificacion } from "../debida-diligencia-notificacion";

describe("DebidaDiligenciaNotificacion.notificarReenvioLogistica", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    enviarEmailPlantilla.mockResolvedValue(true);
    createMany.mockResolvedValue({ count: 0 });
  });

  it("avisa solo a los roles con permiso dd:matriz, sin sumar a los admin", async () => {
    findMany.mockResolvedValue([
      { userId: "u1", email: "logistica@iimp.test" },
      { userId: "u2", email: "sig@iimp.test" },
    ]);

    await new DebidaDiligenciaNotificacion().notificarReenvioLogistica({
      codigo: "DD-2026-0001",
      razonSocial: "Empresa Demo S.A.C.",
      observacionesRespondidas: 2,
    });

    expect(findMany).toHaveBeenCalledWith({
      where: { flgActivo: true, role: { permisos: { has: PERMISSIONS.DD_MATRIZ } } },
      select: { userId: true, email: true },
    });
    expect(JSON.stringify(findMany.mock.calls)).not.toContain(PERMISSIONS.ADMIN_FULL);
    expect(createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ userId: "u1", tipo: ALERTA_TIPOS.DD_REENVIO }),
        expect.objectContaining({ userId: "u2", tipo: ALERTA_TIPOS.DD_REENVIO }),
      ],
    });
    expect(enviarEmailPlantilla).toHaveBeenCalledTimes(2);
    expect(enviarEmailPlantilla).toHaveBeenCalledWith(
      expect.objectContaining({ plantilla: "dd-subsanada", to: "logistica@iimp.test" }),
    );
    expect(enviarEmailPlantilla).toHaveBeenCalledWith(
      expect.objectContaining({ plantilla: "dd-subsanada", to: "sig@iimp.test" }),
    );
  });

  it("un usuario con varios roles recibe un solo aviso", async () => {
    findMany.mockResolvedValue([
      { userId: "u1", email: "logistica@iimp.test" },
      { userId: "u1", email: "logistica@iimp.test" },
    ]);

    await new DebidaDiligenciaNotificacion().notificarReenvioLogistica({
      codigo: "DD-2026-0001",
      razonSocial: "Empresa Demo S.A.C.",
      observacionesRespondidas: 1,
    });

    expect(enviarEmailPlantilla).toHaveBeenCalledTimes(1);
  });
});
