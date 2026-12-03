import { API_ERROR_CODES, MODOS_CUOTAS, type ModoCuotas } from "@/lib/shared/constants";
import { DomainError } from "@/lib/server/router";
import { planCuotasPorMonto, type CuotaPlan } from "@/lib/shared/utils/cuotas";
import { formatearMonto } from "@/lib/shared/utils/moneda";
import { esSolicitudConAuspicios } from "@/lib/shared/utils/tipo-solicitud";

/** Cuota recibida del cliente: porcentaje (2 decimales) y, en stands y auspicios, su monto sin IGV. */
export interface CuotaSolicitada {
  porcentaje: number;
  fechaVencimiento: string;
  montoNeto?: number;
}

const invalido = (message: string) => new DomainError(message, API_ERROR_CODES.VALIDATION, 400);

/**
 * Modo de las cuotas que envia el cliente. Stands y auspicios se fijan SIEMPRE por monto (todas con `montoNeto`); el
 * resto, por porcentaje (sin `montoNeto`). Cualquier mezcla se rechaza: nunca se adivina como repartir el dinero.
 */
export function modoCuotasSolicitado(tipoSolicitud: string | null | undefined, cuotas: CuotaSolicitada[]): ModoCuotas {
  const conMonto = cuotas.filter((cuota) => cuota.montoNeto !== undefined).length;
  if (conMonto > 0 && conMonto < cuotas.length) {
    throw invalido("Indica el monto sin IGV de todas las cuotas.");
  }
  const porMonto = cuotas.length > 0 && conMonto === cuotas.length;
  if (esSolicitudConAuspicios(tipoSolicitud) && !porMonto) {
    throw invalido("Las cuotas de stands y auspicios se fijan por monto sin IGV. Actualiza la pagina e ingresa el monto de cada cuota.");
  }
  if (!esSolicitudConAuspicios(tipoSolicitud) && porMonto) {
    throw invalido("Las cuotas por monto solo aplican a solicitudes de stands y auspicios.");
  }
  return porMonto ? MODOS_CUOTAS.MONTO : MODOS_CUOTAS.PORCENTAJE;
}

/**
 * Plan por monto si la solicitud lo exige (stands y auspicios) o null si sus cuotas van por porcentaje. Valida el modo
 * en ambos casos (ver `modoCuotasSolicitado`).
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
