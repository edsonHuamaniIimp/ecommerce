import "server-only";
import { DomainError } from "@/domain/errors/domain-error";
import { API_ERROR_CODES, EVENTOS_API_PATHS } from "@/lib/shared/constants";
import { fetchIimp, getIimpApiUrl, invalidarTokenIimp, obtenerTokenIimp } from "./liststand-client";

/** Auspicio del catalogo del SIE para un evento (`codigo` va en `Auspicios[].Codigo` de la reserva). */
export interface AuspicioSie {
  codigo: number;
  nombre: string;
  tipo: string;
  /** Simbolo de moneda (`US$` / `S/`). */
  moneda: string;
  /** Monto sugerido del tipo (referencial; el importe lo define la web). */
  monto?: number;
}

async function mensajeDe(res: Response): Promise<string | null> {
  const cuerpo = (await res.json().catch(() => null)) as { mensaje?: string; message?: string } | null;
  return cuerpo?.mensaje ?? cuerpo?.message ?? null;
}

/**
 * Catalogo de auspicios del evento desde el SIE 2.0 (`POST /stands/listauspicio`), con el
 * token de la cuenta tecnica VTA. Reemplaza `listauspicio` de KBServicios (dado de baja);
 * la respuesta conserva el formato `{ auspicios: [...] }`.
 */
export async function listarAuspiciosSie(code: number, codeEvent: number): Promise<AuspicioSie[]> {
  const url = `${getIimpApiUrl()}${EVENTOS_API_PATHS.AUSPICIOS_LISTAR}`;
  const consultar = async (token: string) =>
    fetchIimp(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ code, codeEvent }),
    });

  let res = await consultar(await obtenerTokenIimp());
  /* Token vencido o revocado: nuevo login y un solo reintento. */
  if (res.status === 401) {
    invalidarTokenIimp();
    res = await consultar(await obtenerTokenIimp());
  }

  if (res.ok) {
    const data = (await res.json()) as { auspicios?: AuspicioSie[] };
    return Array.isArray(data.auspicios) ? data.auspicios : [];
  }
  if (res.status === 400) {
    throw new DomainError((await mensajeDe(res)) ?? "Evento invalido para el catalogo de auspicios", API_ERROR_CODES.VALIDATION, 400);
  }
  if (res.status === 404) {
    throw new DomainError((await mensajeDe(res)) ?? "El evento no existe en el SIE", API_ERROR_CODES.NOT_FOUND, 404);
  }
  if (res.status === 401 || res.status === 403) {
    throw new DomainError("La cuenta tecnica del IIMP no tiene acceso al catalogo de auspicios", API_ERROR_CODES.BAD_GATEWAY, 502);
  }
  throw new DomainError(`Error externo: ${res.status}`, API_ERROR_CODES.BAD_GATEWAY, 502, { httpStatus: res.status });
}
