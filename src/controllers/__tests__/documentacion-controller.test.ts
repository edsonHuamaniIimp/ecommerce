import { beforeEach, describe, expect, it, vi } from "vitest";
import { ROLES, ROLES_PERMISSIONS, type Rol } from "@/lib/shared/constants";

const getSession = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth", () => ({ getSession: (...args: unknown[]) => getSession(...args) }));

const { GET } = await import("@/app/api/documentacion/[...slug]/route");

const pedir = (archivo: string) => {
  if (!GET) throw new Error("La ruta no exporta GET");
  return GET(new Request(`http://localhost/api/documentacion/${archivo}`), { params: Promise.resolve({ slug: archivo.split("/") }) });
};
const como = (rol: Rol) => getSession.mockResolvedValue({ email: "a@b.pe", roles: [rol], permissions: ROLES_PERMISSIONS[rol] });

describe("GET /api/documentacion/<archivo>", () => {
  beforeEach(() => getSession.mockReset());

  it("401 sin sesion", async () => {
    getSession.mockResolvedValue(null);
    expect((await pedir("manual-asociado.pdf")).status).toBe(401);
  });

  it("403 para el cliente", async () => {
    como(ROLES.CLIENTE);
    expect((await pedir("manual-asociado.pdf")).status).toBe(403);
    expect((await pedir("01-solicitud-regular.png")).status).toBe(403);
  });

  it("el manual del Administrador solo lo descarga el administrador", async () => {
    como(ROLES.ASOCIADO);
    expect((await pedir("manual-administrador.pdf")).status).toBe(403);
    como(ROLES.ADMIN);
    expect((await pedir("manual-administrador.pdf")).status).toBe(200);
  });

  it("entrega PDF en pantalla y BPMN como descarga, sin cache compartida", async () => {
    como(ROLES.ASOCIADO);
    const pdf = await pedir("manual-asociado.pdf");
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(pdf.headers.get("content-disposition")).toContain("inline");
    expect(pdf.headers.get("cache-control")).toBe("private, no-store");
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString()).toBe("%PDF");
    expect((await pedir("02-facturacion.bpmn")).headers.get("content-disposition")).toContain("attachment");
  });

  it("404 para lo que no esta en el catalogo", async () => {
    como(ROLES.ADMIN);
    expect((await pedir("manual-exhibidor.md")).status).toBe(404);
    expect((await pedir("../07-seguridad/x.md")).status).toBe(404);
  });
});
