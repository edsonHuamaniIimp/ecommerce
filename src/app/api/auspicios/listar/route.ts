import { getSession } from "@/lib/server/auth";
import { success, error } from "@/lib/server/api-response";
import { API_ERROR_CODES } from "@/lib/shared/constants";
import { DomainError } from "@/domain/errors/domain-error";
import { listarAuspiciosSie } from "@/infrastructure/external/auspicios-sie-client";

/** Catalogo de auspicios del evento (SIE 2.0 `/stands/listauspicio`). Respuesta: `{ auspicios: [...] }`. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

  try {
    const { code, codeEvent } = (await request.json()) as { code: number; codeEvent: number };
    if (!code || !codeEvent) return error(API_ERROR_CODES.VALIDATION, "code y codeEvent requeridos", 400);

    const auspicios = await listarAuspiciosSie(Number(code), Number(codeEvent));
    return success({ auspicios });
  } catch (e) {
    if (e instanceof DomainError) return error(e.code, e.message, e.status);
    return error(API_ERROR_CODES.INTERNAL, e instanceof Error ? e.message : "Error al consultar auspicios", 500);
  }
}
