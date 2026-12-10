import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { entidadesClient, resetEntidadesCache } from "../entidades-client";
import { DomainError } from "@/domain/errors/domain-error";
import { API_ERROR_CODES, ENTIDADES_TIPO_DOCUMENTO, EVENTOS_API_PATHS, MENSAJE_SIE_LIMITE_BUSQUEDA } from "@/lib/shared/constants";

function resp(ok: boolean, status: number, body: unknown): Response {
  return { ok, status, json: async () => body } as unknown as Response;
}

const BRADKEN = { origen: "SIE", tipoDocumento: "6", numeroDocumento: "20524263751", razonSocial: "BRADKEN PERU S.A.C.", codigo: "E0000061660" };
const CCPIT = { origen: "SIE", tipoDocumento: "0", numeroDocumento: "Y1100000400004035H", razonSocial: "CCPIT", codigo: "E0000052892" };
const NO_ENCONTRADO = { codigo: "NO_ENCONTRADO", mensaje: "No se encontro ninguna entidad con los datos indicados" };
const ENV_ORIGINAL = { ...process.env };

function cuerpoDe(fetchMock: ReturnType<typeof vi.fn>, llamada: number): Record<string, unknown> {
  return JSON.parse(String((fetchMock.mock.calls[llamada]?.[1] as RequestInit).body)) as Record<string, unknown>;
}

describe("entidadesClient.searchEmpresa (SIE 2.0 /publico/entidades/buscar)", () => {
  beforeEach(() => {
    resetEntidadesCache();
    delete process.env.EVENTOS_API_URL;
    process.env.LISTSTAND_API_URL = "https://api.test/api";
  });

  afterEach(() => {
    process.env = { ...ENV_ORIGINAL };
    vi.unstubAllGlobals();
  });

  it("RUC de 11 digitos: una consulta con TipoDocumento 6 y formato legado (ecicod)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(resp(true, 200, { total: 1, entidades: [BRADKEN] }));
    vi.stubGlobal("fetch", fetchMock);

    const data = await entidadesClient.searchEmpresa({ nroDocument: "20524263751" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(`https://api.test/api${EVENTOS_API_PATHS.ENTIDADES_BUSCAR}`);
    expect(cuerpoDe(fetchMock, 0)).toEqual({ TipoDocumento: ENTIDADES_TIPO_DOCUMENTO.RUC, NumeroDocumento: "20524263751" });
    const esperado = { ecicod: "E0000061660", razonSocial: "BRADKEN PERU S.A.C.", numDocumento: "20524263751", tipoDocumento: "6", origen: "SIE" };
    expect(data.ListInfoEmpresa).toEqual([esperado]);
    expect(data.ListEmpresa).toEqual([esperado]);
  });

  it("documento que no es RUC se busca como empresa extranjera (TipoDocumento 0)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(resp(true, 200, { total: 1, entidades: [CCPIT] }));
    vi.stubGlobal("fetch", fetchMock);

    const data = await entidadesClient.searchEmpresa({ nroDocument: "Y1100000400004035H" });

    expect(cuerpoDe(fetchMock, 0)).toEqual({ TipoDocumento: ENTIDADES_TIPO_DOCUMENTO.EXTRANJERA, NumeroDocumento: "Y1100000400004035H" });
    expect(data.ListInfoEmpresa[0]?.ecicod).toBe("E0000052892");
  });

  it("razon social: busca RUC primero y no consulta extranjeras si hubo resultados", async () => {
    const fetchMock = vi.fn().mockResolvedValue(resp(true, 200, { total: 1, entidades: [BRADKEN] }));
    vi.stubGlobal("fetch", fetchMock);

    const data = await entidadesClient.searchEmpresa({ razonSocial: "bradken" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cuerpoDe(fetchMock, 0)).toEqual({ TipoDocumento: ENTIDADES_TIPO_DOCUMENTO.RUC, RazonSocial: "bradken" });
    expect(data.ListInfoEmpresa).toHaveLength(1);
  });

  it("razon social sin resultados como RUC (404): consulta extranjeras", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(resp(false, 404, NO_ENCONTRADO))
      .mockResolvedValueOnce(resp(true, 200, { total: 1, entidades: [CCPIT] }));
    vi.stubGlobal("fetch", fetchMock);

    const data = await entidadesClient.searchEmpresa({ razonSocial: "CCPIT" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(cuerpoDe(fetchMock, 1)).toEqual({ TipoDocumento: ENTIDADES_TIPO_DOCUMENTO.EXTRANJERA, RazonSocial: "CCPIT" });
    expect(data.ListInfoEmpresa[0]?.razonSocial).toBe("CCPIT");
  });

  it("404 del SIE es lista vacia, no error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resp(false, 404, NO_ENCONTRADO)));

    const data = await entidadesClient.searchEmpresa({ nroDocument: "20999999999" });

    expect(data).toEqual({ success: true, message: "", ListInfoEmpresa: [], ListEmpresa: [] });
  });

  it("429 del SIE es DomainError TOO_MANY_REQUESTS con mensaje claro", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resp(false, 429, { codigo: "DEMASIADOS_INTENTOS" })));

    const error = await entidadesClient.searchEmpresa({ nroDocument: "20524263751" }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(API_ERROR_CODES.TOO_MANY_REQUESTS);
    expect((error as DomainError).status).toBe(429);
    expect((error as DomainError).message).toBe(MENSAJE_SIE_LIMITE_BUSQUEDA);
  });

  it("repetir la misma busqueda usa el cache (no gasta cuota del SIE), incluso sin resultados", async () => {
    const fetchMock = vi.fn().mockResolvedValue(resp(true, 200, { total: 1, entidades: [BRADKEN] }));
    vi.stubGlobal("fetch", fetchMock);

    await entidadesClient.searchEmpresa({ nroDocument: "20524263751" });
    await entidadesClient.searchEmpresa({ nroDocument: " 20524263751 " });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValue(resp(false, 404, NO_ENCONTRADO));
    await entidadesClient.searchEmpresa({ nroDocument: "20999999999" });
    await entidadesClient.searchEmpresa({ nroDocument: "20999999999" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("un 429 no se cachea: la siguiente busqueda vuelve a consultar", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(resp(false, 429, {}))
      .mockResolvedValueOnce(resp(true, 200, { total: 1, entidades: [BRADKEN] }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(entidadesClient.searchEmpresa({ nroDocument: "20524263751" })).rejects.toBeInstanceOf(DomainError);
    const data = await entidadesClient.searchEmpresa({ nroDocument: "20524263751" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(data.ListInfoEmpresa).toHaveLength(1);
  });

  it("sin documento ni razon social no consulta", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const data = await entidadesClient.searchEmpresa({});

    expect(fetchMock).not.toHaveBeenCalled();
    expect(data.ListInfoEmpresa).toEqual([]);
  });
});
