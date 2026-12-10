import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { listarAuspiciosSie } from "../auspicios-sie-client";
import { resetListstandTokenCache } from "../liststand-client";
import { DomainError } from "@/domain/errors/domain-error";
import { API_ERROR_CODES, EVENTOS_API_PATHS } from "@/lib/shared/constants";

function resp(ok: boolean, status: number, body: unknown): Response {
  return { ok, status, json: async () => body } as unknown as Response;
}

const LOGIN = (token: string) => resp(true, 200, { token, expiraEnSegundos: 1800 });
const CATALOGO = {
  auspicios: [
    { codigo: 5, nombre: "EFECTIVO - ORO", tipo: "EFECTIVO", moneda: "US$", monto: 0 },
    { codigo: 15, nombre: "CANJE - ORO", tipo: "CANJE", moneda: "US$", monto: 0 },
  ],
};
const ENV_ORIGINAL = { ...process.env };

describe("listarAuspiciosSie (SIE 2.0 /stands/listauspicio)", () => {
  beforeEach(() => {
    resetListstandTokenCache();
    process.env.LISTSTAND_API_URL = "https://api.test/api";
    process.env.LISTSTAND_USUARIO = "usuario";
    process.env.LISTSTAND_CLAVE = "clave";
  });

  afterEach(() => {
    process.env = { ...ENV_ORIGINAL };
    vi.unstubAllGlobals();
  });

  it("hace login VTA y consulta el catalogo con Bearer y { code, codeEvent }", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(LOGIN("t1")).mockResolvedValueOnce(resp(true, 200, CATALOGO));
    vi.stubGlobal("fetch", fetchMock);

    const auspicios = await listarAuspiciosSie(2, 19);

    expect(auspicios).toEqual(CATALOGO.auspicios);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://api.test/api/auth/login");
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(`https://api.test/api${EVENTOS_API_PATHS.AUSPICIOS_LISTAR}`);
    const init = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer t1");
    expect(init.body).toBe(JSON.stringify({ code: 2, codeEvent: 19 }));
  });

  it("ante 401 descarta el token, vuelve a hacer login y reintenta una vez", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(LOGIN("viejo"))
      .mockResolvedValueOnce(resp(false, 401, { codigo: "NO_AUTORIZADO" }))
      .mockResolvedValueOnce(LOGIN("nuevo"))
      .mockResolvedValueOnce(resp(true, 200, CATALOGO));
    vi.stubGlobal("fetch", fetchMock);

    const auspicios = await listarAuspiciosSie(2, 19);

    expect(auspicios).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(((fetchMock.mock.calls[3]?.[1] as RequestInit).headers as Record<string, string>).Authorization).toBe("Bearer nuevo");
  });

  it("evento sin tipos (auspicios vacio) devuelve []", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(LOGIN("t")).mockResolvedValueOnce(resp(true, 200, { auspicios: [] })));
    expect(await listarAuspiciosSie(2, 19)).toEqual([]);
  });

  it("404 del SIE (evento inexistente) es DomainError NOT_FOUND con el mensaje del SIE", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(LOGIN("t")).mockResolvedValueOnce(resp(false, 404, { mensaje: "No existe el evento 2/99999" })),
    );

    const error = await listarAuspiciosSie(2, 99999).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(API_ERROR_CODES.NOT_FOUND);
    expect((error as DomainError).status).toBe(404);
    expect((error as DomainError).message).toBe("No existe el evento 2/99999");
  });

  it("otro error del SIE es 502 con 'Error externo: <status>'", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(LOGIN("t")).mockResolvedValueOnce(resp(false, 500, {})));

    const error = await listarAuspiciosSie(2, 19).catch((e: unknown) => e);
    expect((error as DomainError).status).toBe(502);
    expect((error as DomainError).message).toBe("Error externo: 500");
  });
});
