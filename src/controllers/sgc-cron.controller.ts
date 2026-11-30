import { NextResponse } from "next/server";
import { after } from "next/server";
import { services } from "@/lib/server/services";
import { success, error } from "@/lib/server/api-response";
import { API_ERROR_CODES, CRON_SECRET_HEADER } from "@/lib/shared/constants";
import { getCronSecret } from "@/lib/server/sgc-config";
import { comparacionTiempoConstante } from "@/lib/shared/utils/sgc";

/**
 * Endpoint para el scheduler (cron). No usa sesion: se autentica con el header
 * `x-cron-secret` comparado en tiempo constante contra `CRON_SECRET`.
 */
/** Evita corridas solapadas dentro de la misma instancia (programado + manual). */
let enEjecucion = false;

function autorizado(request: Request): boolean {
  const secret = getCronSecret();
  const enviado = request.headers.get(CRON_SECRET_HEADER) ?? "";
  return Boolean(secret && enviado && comparacionTiempoConstante(secret, enviado));
}

async function correr(): Promise<{ sincronizados: number; reintentados: number; outbox: Awaited<ReturnType<typeof services.sgcOutbox.despachar>> }> {
  enEjecucion = true;
  try {
    const reconciliacion = await services.sgc.sincronizarCron();
    const outbox = await services.sgcOutbox.despachar();
    return { ...reconciliacion, outbox };
  } finally {
    enEjecucion = false;
  }
}

export const sgcCronController = {
  /** Llamada manual (GitHub Actions `workflow_dispatch`): espera el resultado y lo devuelve. */
  async reconciliar(request: Request): Promise<NextResponse> {
    if (!autorizado(request)) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (enEjecucion) return success({ omitido: "corrida en curso" });
    return success(await correr());
  },

  /**
   * EventBridge Scheduler (cada 10 min). La API destination corta a los 5 s y la reconciliacion
   * tarda hasta ~40 s: responde 202 enseguida y procesa despues de responder (mismo patron que
   * el cron de facturas programadas). Antes lo disparaba el cron de GitHub, que corria cada 7-9 h.
   */
  async reconciliarProgramado(request: Request): Promise<NextResponse> {
    if (!autorizado(request)) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (enEjecucion) return success({ aceptado: true, omitido: "corrida en curso" }, { status: 202 });
    enEjecucion = true;
    after(async () => {
      try {
        const r = await correr();
        console.info("[sgc-reconciliar]", JSON.stringify(r));
      } catch (e) {
        console.error("[sgc-reconciliar] error", e instanceof Error ? e.message : e);
      } finally {
        enEjecucion = false;
      }
    });
    return success({ aceptado: true }, { status: 202 });
  },
};
