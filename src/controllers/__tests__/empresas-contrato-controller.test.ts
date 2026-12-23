import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, exigirAccesoABandejaPorId, autorizarGestion, registrar, servicio } = vi.hoisted(() => ({
  getSession: vi.fn(),
  exigirAccesoABandejaPorId: vi.fn(),
  autorizarGestion: vi.fn(),
  registrar: vi.fn(async () => undefined),
  servicio: { consultar: vi.fn(), cambiar: vi.fn(), actualizarDatos: vi.fn(), buscar: vi.fn(), ficha: vi.fn(), corregirFicha: vi.fn() },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth", () => ({ getSession }));
vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400) {
      super(message);
    }
  },
}));
vi.mock("@/lib/server/acceso-bandeja-solicitud", () => ({ exigirAccesoABandejaPorId }));
vi.mock("@/lib/server/services", () => ({
  services: {
    empresasContrato: servicio,
    facturacion: { autorizarGestion },
    solicitudes: { repo: { touchAuditoria: vi.fn(async () => undefined) } },
    auditoria: { registrar },
  },
}));

import { empresasContratoFacturacionController as facturacion, empresasContratoSolicitudesController as solicitudes } from "../empresas-contrato.controller";

const ID = "11111111-1111-4111-8111-111111111111";
const EMPRESA = "22222222-2222-4222-8222-222222222222";
const get = (ruta: string) => new Request(`http://localhost${ruta}`);
const post = (ruta: string, body: object) => new Request(`http://localhost${ruta}`, { method: "POST", body: JSON.stringify(body) });
const BASE = "/api/facturacion/empresas-contrato";

describe("empresas del contrato: rutas de Solicitudes PI y de Facturacion PI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    autorizarGestion.mockReset();
    getSession.mockResolvedValue({ sub: "conta", email: "conta@demo.pe", permissions: ["facturacion:view"] });
    exigirAccesoABandejaPorId.mockResolvedValue(new Response(null, { status: 403 }));
    servicio.consultar.mockResolvedValue({ solicitudId: ID });
    servicio.cambiar.mockResolvedValue({ contratoGenerado: "Contrato.pdf", facturacion: { razonSocial: "DOS S.A.C." }, contrato: null });
    servicio.corregirFicha.mockResolvedValue({ id: EMPRESA });
  });

  it("Facturacion exige su permiso y no la bandeja de Solicitudes PI", async () => {
    expect((await facturacion.consultar(get(`${BASE}?id=${ID}`))).status).toBe(200);
    expect(autorizarGestion).toHaveBeenCalledWith(["facturacion:view"]);
    expect(exigirAccesoABandejaPorId).not.toHaveBeenCalled();
  });

  it("Solicitudes PI sigue exigiendo la bandeja", async () => {
    expect((await solicitudes.consultar(get(`/api/solicitudes/empresas-contrato?id=${ID}`))).status).toBe(403);
    expect(servicio.consultar).not.toHaveBeenCalled();
  });

  it("sin permiso de Facturacion no llega a ningun paso; sin sesion, 401", async () => {
    autorizarGestion.mockImplementation(() => { throw Object.assign(new Error("Sin permiso"), { status: 403 }); });
    const pasos = [
      () => facturacion.consultar(get(`${BASE}?id=${ID}`)),
      () => facturacion.cambiar(post(BASE, { solicitudId: ID, rol: "facturacion", empresaId: EMPRESA })),
      () => facturacion.actualizar(post(`${BASE}/actualizar`, { solicitudId: ID, rol: "facturacion" })),
      () => facturacion.buscar(get(`${BASE}/buscar?q=demo`)),
      () => facturacion.ficha(get(`${BASE}/ficha?solicitudId=${ID}&rol=facturacion&empresaId=${EMPRESA}`)),
      () => facturacion.corregirFicha(post(`${BASE}/ficha`, { solicitudId: ID, rol: "facturacion", empresaId: EMPRESA, datos: {} })),
    ];
    for (const paso of pasos) await expect(paso()).rejects.toMatchObject({ status: 403 });
    for (const metodo of Object.values(servicio)) expect(metodo).not.toHaveBeenCalled();
    getSession.mockResolvedValue(null);
    for (const paso of pasos) await expect(paso()).rejects.toMatchObject({ status: 401 });
  });

  it("el cambio queda auditado con quien lo hizo", async () => {
    await facturacion.cambiar(post(BASE, { solicitudId: ID, rol: "facturacion", empresaId: EMPRESA }));
    expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ actor: "conta", ruta: BASE, mensaje: expect.stringContaining("DOS S.A.C.") }));
  });

  it("corregir la ficha acepta solo campos del formulario", async () => {
    const pedido = { solicitudId: ID, rol: "facturacion", empresaId: EMPRESA };
    await facturacion.corregirFicha(post(`${BASE}/ficha`, { ...pedido, datos: { telefono: "988888888" } }));
    expect(servicio.corregirFicha).toHaveBeenCalledWith(
      { ...pedido, datos: { telefono: "988888888" } },
      { sub: "conta", email: "conta@demo.pe", permisos: ["facturacion:view"] },
      expect.objectContaining({ email: "conta@demo.pe", ruta: `${BASE}/ficha` }),
    );
    for (const datos of [{ ruc: "20547481675" }, { estado: "inactiva" }, { representanteUserId: "x" }]) {
      await expect(facturacion.corregirFicha(post(`${BASE}/ficha`, { ...pedido, datos }))).rejects.toThrow();
    }
    expect(servicio.corregirFicha).toHaveBeenCalledOnce();
  });

  it("la busqueda pide al menos 3 caracteres", async () => {
    await expect(facturacion.buscar(get(`${BASE}/buscar?q=ab`))).rejects.toThrow();
    expect(servicio.buscar).not.toHaveBeenCalled();
  });
});
