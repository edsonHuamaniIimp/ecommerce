import type { IKbServiciosClient, ApiEventType, ApiEvent } from "@/domain/ports/kbservicios-client";
import { EVENTOS_API_PATHS, EVENTOS_API_URL_DEFAULT } from "@/lib/shared/constants";
import { LOCAL_MOCK_EVENTS, LOCAL_MOCK_EVENT_TYPES } from "./kbservicios-local-mock";
import { fetchIimp } from "./liststand-client";

/*
 * Tipos de evento y eventos del IIMP desde la API publica de servicio-eventos
 * (sin login). Antes salian de KBServicios (`/rest/listeventtype`, `/rest/events`),
 * que dejo de responder; la respuesta y los codigos son los mismos.
 */

function usarMockLocal(): boolean {
  return process.env.NEXT_PUBLIC_APP_ENV === "local";
}

/** Base de servicio-eventos: `EVENTOS_API_URL`, o la misma del liststand, o Pruebas. */
function baseUrl(): string {
  return (process.env.EVENTOS_API_URL || process.env.LISTSTAND_API_URL || EVENTOS_API_URL_DEFAULT).replace(/\/+$/, "");
}

async function fetchApi<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetchIimp(`${baseUrl()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API eventos: ${res.status}`);
  return res.json() as Promise<T>;
}

function extractArray(data: unknown): unknown[] | null {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== "object") return null;
  const rec = data as Record<string, unknown>;
  for (const key of ["listEvent", "eventslist", "data", "payload", "results", "list"]) {
    if (Array.isArray(rec[key])) return rec[key] as unknown[];
  }
  for (const key of Object.keys(rec)) {
    if (Array.isArray(rec[key])) return rec[key] as unknown[];
  }
  return null;
}

export class KbServiciosClient implements IKbServiciosClient {
  async listarTiposEvento(): Promise<ApiEventType[]> {
    if (usarMockLocal()) return LOCAL_MOCK_EVENT_TYPES;
    try {
      const data = await fetchApi<unknown>(EVENTOS_API_PATHS.TIPOS_ACTIVOS);
      return (extractArray(data) ?? []) as ApiEventType[];
    } catch (err) {
      console.error(
        "[eventosApi] Error tipos de evento:",
        err instanceof Error ? err.message : err,
      );
      return [];
    }
  }

  async listarEventos(code: number): Promise<ApiEvent[]> {
    if (usarMockLocal()) return LOCAL_MOCK_EVENTS[code] ?? [];
    try {
      const data = await fetchApi<unknown>(EVENTOS_API_PATHS.EVENTOS_POR_TIPO, { code });
      return (extractArray(data) ?? []) as ApiEvent[];
    } catch (err) {
      console.error(`[eventosApi] Error code=${code}:`, err instanceof Error ? err.message : err);
      return [];
    }
  }
}
