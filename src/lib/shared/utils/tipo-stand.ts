import { TIPOS_STAND_CATALOGO } from "@/lib/shared/constants";
import { repararTextoCp437 } from "@/lib/shared/utils/texto-externo";

/**
 * Repara los caracteres CP437 que aparecen cuando una vocal acentuada llega
 * desde una fuente Latin-1/CP437 ("EST┴NDAR" / "EXHIBICIËN" -> "ESTÁNDAR" / "EXHIBICIÓN").
 */
export function normalizarTipoStand(tipo: string | null | undefined): string | null {
  const normalizado = repararTextoCp437(String(tipo ?? "")).trim();
  return normalizado || null;
}

/**
 * Clave canonica del tipo de stand: normaliza mayusculas/espacios y resuelve los
 * alias del catalogo (p. ej. "Isla Grande" no aplica; "ISLA" -> "ISLAS").
 * Devuelve null si el tipo viene vacio.
 */
export function claveTipoStand(tipo: string | null | undefined): string | null {
  const normalizado = normalizarTipoStand(tipo)?.toUpperCase().replace(/\s+/g, "");
  if (!normalizado) return null;
  const grupo = TIPOS_STAND_CATALOGO.find((t) => t.key === normalizado || t.alias.includes(normalizado));
  return grupo?.key ?? normalizado;
}

/** Etiqueta legible de un tipo de stand (catalogo) o el mismo valor si no esta. */
export function labelTipoStand(tipo: string | null | undefined): string | null {
  const clave = claveTipoStand(tipo);
  if (!clave) return null;
  return TIPOS_STAND_CATALOGO.find((t) => t.key === clave)?.label ?? clave;
}

/**
 * Tipo(s) de stand de una solicitud para mostrar en bandejas y detalles.
 * Con un solo tipo devuelve ese tipo; con tipos mezclados cuenta cada uno en el
 * orden en que aparecen ("1 ESQUINERO 16MT2 · 2 ESTÁNDAR 6MT2"). El `tipoStand`
 * de la solicitud (tipo del primer stand) queda como respaldo.
 */
export function resumenTiposStand(solicitud: {
  tipoStand?: string | null;
  standsDetalle?: Array<{ tipoStand?: string | null }> | null;
}): string | null {
  const conteo = new Map<string, number>();
  for (const stand of solicitud.standsDetalle ?? []) {
    const tipo = normalizarTipoStand(stand.tipoStand);
    if (tipo) conteo.set(tipo, (conteo.get(tipo) ?? 0) + 1);
  }
  if (conteo.size === 0) return normalizarTipoStand(solicitud.tipoStand);
  if (conteo.size === 1) return [...conteo.keys()][0] ?? null;
  return [...conteo.entries()].map(([tipo, cantidad]) => `${cantidad} ${tipo}`).join(" · ");
}

/**
 * Area comercial del stand en m2 (fuente de verdad del metraje del contrato):
 *  1. `rawData.area` del API comercial del IIMP ("16.00").
 *  2. El area del nombre del tipo comercial ("ESQUINERO 16MT2" -> 16).
 * null si ninguna fuente la trae (el contrato cae al calculo del plano 3D).
 */
export function areaComercialStand(stand: { rawData?: unknown; tipoStand?: string | null }): number | null {
  const raw = stand.rawData && typeof stand.rawData === "object" ? (stand.rawData as Record<string, unknown>) : null;
  const desdeApi = Number.parseFloat(String(raw?.area ?? "").replace(",", "."));
  if (Number.isFinite(desdeApi) && desdeApi > 0) return desdeApi;
  const match = /(\d+(?:[.,]\d+)?)\s*MT2/i.exec(String(stand.tipoStand ?? ""));
  const desdeTipo = Number.parseFloat(match?.[1]?.replace(",", ".") ?? "");
  return Number.isFinite(desdeTipo) && desdeTipo > 0 ? desdeTipo : null;
}

/** Area declarada en el tipo de stand ("ESQUINERO 16MT2" -> "16 m2"); null si no se puede inferir. */
export function areaDesdeTipoStand(tipo: string | null | undefined): string | null {
  const match = /(\d+(?:[.,]\d+)?)\s*MT2/i.exec(String(tipo ?? ""));
  const numero = match?.[1]?.replace(",", ".");
  return numero ? `${numero} m²` : null;
}
