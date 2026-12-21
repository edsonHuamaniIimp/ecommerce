import type { FalloSieCuota, ListadoFallosSie } from "@/domain/models/errores-sie";
import type { ErroresSieResponseDTO, FalloSieCuotaDTO } from "@/types/dto/facturacion/errores-sie-response.dto";

/** Modelo de dominio -> DTO de la pestaña "Errores SIE" (fechas en ISO-8601). */
export function aFalloSieCuotaDTO(fila: FalloSieCuota): FalloSieCuotaDTO {
  return {
    cuotaId: fila.cuotaId,
    solicitudId: fila.solicitudId,
    cuotaNumero: fila.cuotaNumero,
    empresa: fila.empresa,
    documento: fila.documento,
    stands: fila.stands,
    moneda: fila.moneda,
    operacion: fila.operacion,
    primerFallo: fila.primerFallo.toISOString(),
    ultimoFallo: fila.ultimoFallo.toISOString(),
    intentos: fila.intentos,
    origen: fila.origen,
    actor: fila.actor,
    tipo: fila.tipo,
    httpStatus: fila.httpStatus,
    mensaje: fila.mensaje,
    identificadorSie: fila.identificadorSie,
    estado: fila.estado,
  };
}

export function aErroresSieResponseDTO(listado: ListadoFallosSie): ErroresSieResponseDTO {
  return {
    data: listado.data.map(aFalloSieCuotaDTO),
    total: listado.total,
    resumen: listado.resumen,
    desde: listado.desde,
    hasta: listado.hasta,
  };
}
