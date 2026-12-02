import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMAIL_ENVIO } from "@/lib/shared/constants";

type SendEmail = typeof import("../email").sendEmail;

const CORREO = { to: "logistica@iimp.test", subject: "DD subsanada", html: "<p>ok</p>" };
const LIMITE = JSON.stringify({ name: "rate_limit_exceeded", statusCode: 429 });
const CUOTA = JSON.stringify({ name: "daily_quota_exceeded", statusCode: 429 });

function respuesta(status: number, body = "{}", headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers });
}

describe("sendEmail - limite de Resend", () => {
  let sendEmail: SendEmail;
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(async () => {
    vi.useFakeTimers({ now: 0 });
    vi.resetModules();
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    ({ sendEmail } = await import("../email"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("no manda mas correos por segundo que el maximo de la ventana", async () => {
    fetchMock.mockImplementation(async () => respuesta(200));
    const total = EMAIL_ENVIO.MAX_POR_VENTANA + 4;

    const envios = Promise.all(Array.from({ length: total }, () => sendEmail(CORREO)));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(EMAIL_ENVIO.MAX_POR_VENTANA);

    await vi.advanceTimersByTimeAsync(EMAIL_ENVIO.VENTANA_MS);
    expect(fetchMock).toHaveBeenCalledTimes(total);
    expect(await envios).toEqual(Array(total).fill(true));
  });

  it("reintenta un 429 tras la espera de retry-after y entrega el correo", async () => {
    fetchMock
      .mockResolvedValueOnce(respuesta(429, LIMITE, { "retry-after": "2" }))
      .mockResolvedValueOnce(respuesta(200));

    const envio = sendEmail(CORREO);
    await vi.advanceTimersByTimeAsync(1999);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(await envio).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("deja de reintentar al agotar los intentos", async () => {
    fetchMock.mockImplementation(async () => respuesta(429, LIMITE));

    const envio = sendEmail(CORREO);
    await vi.advanceTimersByTimeAsync(EMAIL_ENVIO.ESPERA_REINTENTO_MAX_MS * EMAIL_ENVIO.MAX_INTENTOS);

    expect(await envio).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(EMAIL_ENVIO.MAX_INTENTOS);
  });

  it("no reintenta si el 429 es por cuota agotada ni ante otros errores", async () => {
    fetchMock
      .mockResolvedValueOnce(respuesta(429, CUOTA))
      .mockResolvedValueOnce(respuesta(500, "error"));

    expect(await sendEmail(CORREO)).toBe(false);
    expect(await sendEmail(CORREO)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
