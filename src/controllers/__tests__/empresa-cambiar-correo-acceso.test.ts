import { beforeEach, describe, expect, it, vi } from "vitest";
import { API_ERROR_CODES, PERMISSIONS } from "@/lib/shared/constants";
import { DomainError } from "@/domain/errors/domain-error";

const getSession = vi.fn();
const cambiarCorreoAcceso = vi.fn();

vi.mock("@/lib/server/auth", () => ({ getSession: (...args: unknown[]) => getSession(...args) }));
vi.mock("@/lib/server/services", () => ({
  services: {
    empresas: {
      /* Misma regla que EmpresaApplicationService.autorizarGestion. */
      autorizarGestion: (permisos: string[]) => {
        if (!permisos.includes(PERMISSIONS.ADMIN_FULL) && !permisos.includes(PERMISSIONS.EMPRESAS_MANAGE)) {
          throw new DomainError("Sin permiso para gestionar empresas", API_ERROR_CODES.FORBIDDEN, 403);
        }
      },
      cambiarCorreoAcceso: (...args: unknown[]) => cambiarCorreoAcceso(...args),
    },
  },
}));

const { empresaController } = await import("../empresa.controller");

const EMPRESA_ID = "33333333-3333-4333-8333-333333333333";

function post(body: unknown): Request {
  return new Request("http://localhost/api/empresas/cambiar-correo-acceso", {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "vitest", "x-forwarded-for": "10.0.0.9" },
    body: JSON.stringify(body),
  });
}

const empresaEntity = {
  id: EMPRESA_ID,
  ruc: "20601234567",
  tipoDocumento: "6",
  pais: "PE",
  sieCode: null,
  razonSocial: "Minera Cordillera S.A.C.",
  representantesAdicionales: [],
  cuentaEmail: "nuevo@empresa.pe",
  cuentaCreada: true,
  primerAccesoCompletado: true,
  datosValidadosEn: null,
  inicioOperaciones: null,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  updatedAt: new Date("2026-12-01T00:00:00Z"),
};

describe("empresaController.cambiarCorreoAcceso", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cambiarCorreoAcceso.mockResolvedValue({
      emailAnterior: "antes@empresa.pe",
      emailNuevo: "nuevo@empresa.pe",
      representanteActualizado: true,
      avisoEnviado: true,
      empresa: empresaEntity,
    });
  });

  it("sin sesion responde 401 y no cambia nada", async () => {
    getSession.mockResolvedValue(null);
    await expect(empresaController.cambiarCorreoAcceso(post({ id: EMPRESA_ID, email: "nuevo@empresa.pe" })))
      .rejects.toMatchObject({ status: 401 });
    expect(cambiarCorreoAcceso).not.toHaveBeenCalled();
  });

  it("sin empresas:manage ni admin:full responde 403", async () => {
    getSession.mockResolvedValue({ sub: "u-1", email: "logistica@iimp.org.pe", permissions: [PERMISSIONS.EMPRESAS_VIEW] });
    await expect(empresaController.cambiarCorreoAcceso(post({ id: EMPRESA_ID, email: "nuevo@empresa.pe" })))
      .rejects.toMatchObject({ status: 403 });
    expect(cambiarCorreoAcceso).not.toHaveBeenCalled();
  });

  it("correo invalido responde 400 sin llamar al servicio", async () => {
    getSession.mockResolvedValue({ sub: "u-1", email: "admin@iimp.org.pe", permissions: [PERMISSIONS.EMPRESAS_MANAGE] });
    const res = await empresaController.cambiarCorreoAcceso(post({ id: EMPRESA_ID, email: "no-es-correo" }));
    expect(res.status).toBe(400);
    expect(cambiarCorreoAcceso).not.toHaveBeenCalled();
  });

  it("con permiso normaliza el correo, pasa actor/metadatos y devuelve la ficha", async () => {
    getSession.mockResolvedValue({ sub: "u-1", email: "admin@iimp.org.pe", permissions: [PERMISSIONS.EMPRESAS_MANAGE] });
    const res = await empresaController.cambiarCorreoAcceso(post({ id: EMPRESA_ID, email: " Nuevo@Empresa.PE ", actualizarRepresentante: true }));

    expect(res.status).toBe(200);
    expect(cambiarCorreoAcceso).toHaveBeenCalledWith(
      EMPRESA_ID,
      { email: "nuevo@empresa.pe", actualizarRepresentante: true },
      expect.objectContaining({ email: "admin@iimp.org.pe", ip: "10.0.0.9", userAgent: "vitest", metodo: "POST", ruta: "/api/empresas/cambiar-correo-acceso" }),
    );
    const body = (await res.json()) as { data: { emailNuevo: string; empresa: { cuentaEmail: string | null } } };
    expect(body.data.emailNuevo).toBe("nuevo@empresa.pe");
    expect(body.data.empresa.cuentaEmail).toBe("nuevo@empresa.pe");
  });
});
