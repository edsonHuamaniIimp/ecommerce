import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { KbServiciosClient } from "../kbservicios-client";
import { EVENTOS_API_PATHS, EVENTOS_API_URL_DEFAULT } from "@/lib/shared/constants";

function resp(ok: boolean, status: number, body: unknown): Response {
  return { ok, status, json: async () => body } as unknown as Response;
}

const ENV_ORIGINAL = { ...process.env };

describe("KbServiciosClient (API publica de servicio-eventos)", () => {
  beforeEach(() => {
    delete process.env.EVENTOS_API_URL;
    delete process.env.NEXT_PUBLIC_APP_ENV;
    process.env.LISTSTAND_API_URL = "https://api.test/api/";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = { ...ENV_ORIGINAL };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lista los tipos de evento activos con POST {} y devuelve listEvent", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      resp(true, 200, { success: true, listEvent: [{ code: 2, event: "PERUMIN" }, { code: 14, event: "GESS" }] }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const tipos = await new KbServiciosClient().listarTiposEvento();

    expect(tipos).toEqual([{ code: 2, event: "PERUMIN" }, { code: 14, event: "GESS" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`https://api.test/api${EVENTOS_API_PATHS.TIPOS_ACTIVOS}`);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.body).toBe("{}");
  });

  it("lista los eventos de un tipo enviando { code } y devuelve eventslist con los mismos codigos", async () => {
    const evento = { inicio: "2027-09-20", event: "PERUMIN 38 - CONVENCIÓN MINERA", fin: "2027-09-24", active: true, codeEvent: 19 };
    const fetchMock = vi.fn().mockResolvedValue(resp(true, 200, { success: true, eventslist: [evento] }));
    vi.stubGlobal("fetch", fetchMock);

    const eventos = await new KbServiciosClient().listarEventos(2);

    expect(eventos).toEqual([evento]);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`https://api.test/api${EVENTOS_API_PATHS.EVENTOS_POR_TIPO}`);
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).body).toBe(JSON.stringify({ code: 2 }));
  });

  it("EVENTOS_API_URL tiene prioridad sobre LISTSTAND_API_URL", async () => {
    process.env.EVENTOS_API_URL = "https://eventos.test/api";
    const fetchMock = vi.fn().mockResolvedValue(resp(true, 200, { success: true, listEvent: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await new KbServiciosClient().listarTiposEvento();

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(`https://eventos.test/api${EVENTOS_API_PATHS.TIPOS_ACTIVOS}`);
  });

  it("sin variables usa la base de Pruebas de servicio-eventos", async () => {
    delete process.env.LISTSTAND_API_URL;
    const fetchMock = vi.fn().mockResolvedValue(resp(true, 200, { success: true, listEvent: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await new KbServiciosClient().listarTiposEvento();

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(`${EVENTOS_API_URL_DEFAULT}${EVENTOS_API_PATHS.TIPOS_ACTIVOS}`);
  });

  it("tipo sin eventos (success false, lista vacia) devuelve []", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resp(true, 200, { success: false, eventslist: [] })));

    expect(await new KbServiciosClient().listarEventos(99)).toEqual([]);
  });

  it("si la API responde error devuelve [] y lo registra, sin romper presala", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resp(false, 404, {})));

    const client = new KbServiciosClient();
    expect(await client.listarTiposEvento()).toEqual([]);
    expect(await client.listarEventos(2)).toEqual([]);
    expect(console.error).toHaveBeenCalledTimes(2);
  });

  it("restaura NODE_TLS_REJECT_UNAUTHORIZED tras la llamada", async () => {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "1";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resp(true, 200, { listEvent: [] })));

    await new KbServiciosClient().listarTiposEvento();

    expect(process.env.NODE_TLS_REJECT_UNAUTHORIZED).toBe("1");
  });
});
