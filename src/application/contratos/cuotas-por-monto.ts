import { API_ERROR_CODES, MODOS_CUOTAS, type ModoCuotas } from "@/lib/shared/constants";
import { DomainError } from "@/lib/server/router";
import { planCuotasPorMonto, planCuotasPorMontoConIgv, type CuotaPlan } from "@/lib/shared/utils/cuotas";
import { calcularImportes } from "@/lib/shared/utils/importes";
import { formatearMonto } from "@/lib/shared/utils/moneda";
import { esPabellonInternacional, esSolicitudConAuspicios } from "@/lib/shared/utils/tipo-solicitud";

/** Cuota recibida del cliente: porcentaje (2 decimales) y, en stands y auspicios, su monto sin IGV. */
export interface CuotaSolicitada {
  porcentaje: number;
  fechaVencimiento: string;
  montoNeto?: number;
  /** Monto con IGV fijado en "Editar cuotas" de un pabellon (interno: no llega por la API); si esta en todas, manda. */
  montoConIgv?: number;
}

/** Las cuotas traen su monto con IGV exacto (pabellones). */
export function cuotasConMontoConIgv(cuotas: CuotaSolicitada[]): boolean {
  return cuotas.length > 0 && cuotas.every((cuota) => cuota.montoConIgv !== undefined);
}

const invalido = (message: string) => new DomainError(message, API_ERROR_CODES.VALIDATION, 400);

/**
 * Modo de las cuotas que envia el cliente. Por defecto, por porcentaje (sin `montoNeto`), como en todas las
 * solicitudes. Stands y auspicios admiten ademas el plan por monto (todas con `montoNeto`) de las solicitudes que ya lo
 * guardaron. Pabellones: por monto con IGV, solo desde "Editar cuotas". Cualquier mezcla se rechaza: nunca se adivina
 * como repartir el dinero.
 */
export function modoCuotasSolicitado(tipoSolicitud: string | null | undefined, cuotas: CuotaSolicitada[]): ModoCuotas {
  if (esPabellonInternacional(tipoSolicitud) && cuotasConMontoConIgv(cuotas)) return MODOS_CUOTAS.MONTO;
  const conMonto = cuotas.filter((cuota) => cuota.montoNeto !== undefined).length;
  if (conMonto > 0 && conMonto < cuotas.length) {
    throw invalido("Indica el monto sin IGV de todas las cuotas.");
  }
  const porMonto = cuotas.length > 0 && conMonto === cuotas.length;
  if (!esSolicitudConAuspicios(tipoSolicitud) && porMonto) {
    throw invalido("Las cuotas por monto solo aplican a solicitudes de stands y auspicios.");
  }
  return porMonto ? MODOS_CUOTAS.MONTO : MODOS_CUOTAS.PORCENTAJE;
}

/**
 * Plan por monto si el cliente lo envio (solo stands y auspicios) o null si sus cuotas van por porcentaje. Valida el
 * modo en ambos casos (ver `modoCuotasSolicitado`).
 */
export function planPorMontoSiCorresponde(
  tipoSolicitud: string | null | undefined,
  cuotas: CuotaSolicitada[],
  neto: number,
  moneda: string,
): { cuotas: CuotaPlan[]; modoCuotas: ModoCuotas } | null {
  if (modoCuotasSolicitado(tipoSolicitud, cuotas) !== MODOS_CUOTAS.MONTO) return null;
  return { cuotas: planPorMontoValidado(cuotas, neto, moneda), modoCuotas: MODOS_CUOTAS.MONTO };
}

/**
 * Plan por monto validado: los montos sin IGV deben sumar EXACTAMENTE el neto del contrato. Cada cuota es su neto mas
 * su IGV y la ultima absorbe el redondeo del IGV; el porcentaje (2 decimales) es informativo.
 */
export function planPorMontoValidado(cuotas: CuotaSolicitada[], neto: number, moneda: string): CuotaPlan[] {
  if (cuotasConMontoConIgv(cuotas)) return planPorMontoConIgvValidado(cuotas, neto, moneda);
  const plan = planCuotasPorMonto(
    cuotas.map((cuota) => cuota.montoNeto ?? 0),
    neto,
    cuotas.map((cuota) => cuota.fechaVencimiento),
  );
  if (!plan) {
    throw invalido(
      `Los montos sin IGV de las cuotas deben sumar exactamente el neto del contrato (${formatearMonto(neto, moneda, { decimales: 2 })}), con hasta 2 decimales.`,
    );
  }
  return plan;
}

/** Igual, con los montos fijados CON IGV: cada cuota queda exactamente con el suyo y juntas suman el total del contrato. */
function planPorMontoConIgvValidado(cuotas: CuotaSolicitada[], neto: number, moneda: string): CuotaPlan[] {
  const plan = planCuotasPorMontoConIgv(
    cuotas.map((cuota) => cuota.montoConIgv ?? 0),
    neto,
    cuotas.map((cuota) => cuota.fechaVencimiento),
  );
  if (!plan) {
    throw invalido(
      `Los montos de las cuotas deben sumar exactamente el total del contrato (${formatearMonto(calcularImportes(neto).total, moneda, { decimales: 2 })}), con hasta 2 decimales.`,
    );
  }
  return plan;
}
