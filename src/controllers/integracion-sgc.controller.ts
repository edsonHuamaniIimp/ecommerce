import type { NextResponse } from "next/server";
import { success, error } from "@/lib/server/api-response";
import { API_ERROR_CODES } from "@/lib/shared/constants";
import { validarIntegracionSgc } from "@/lib/server/integracion-m2m";
import { requestMetadata } from "@/lib/server/request-metadata";
import { services } from "@/lib/server/services";
import { sgcSolicitudesPorRucSchema, sgcVincularSchema } from "@/validators/integracion-sgc.validator";
import type { SolicitudAuspicioSgcDTO } from "@/types/dto/sgc/solicitud-auspicio-sgc.dto";
import type { VincularSgcRequestDTO } from "@/types/dto/sgc/vincular-sgc-request.dto";
import type { VincularSgcResultDTO } from "@/types/dto/sgc/vincular-sgc-result.dto";

/**
 * APIs entrantes (M2M) que consume el SGC para vincular sus expedientes de auspicios con las
 * solicitudes `reserva_empresa_auspicio`. Autenticacion: `x-api-key` = `SGC_INTEGRACION_API_KEY`.
 * Los errores de negocio (`DomainError`) los traduce `createRouter()`.
 */
export const integracionSgcController = {
  /** API 1 — `GET /api/integracion/sgc/solicitudes?ruc=`: solicitudes de auspicios activas del RUC. */
  async solicitudes(request: Request): Promise<NextResponse> {
    if (!validarIntegracionSgc(request)) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const params = new URL(request.url).searchParams;
    const { ruc } = sgcSolicitudesPorRucSchema.parse({ ruc: params.get("ruc") ?? undefined });
    const result: SolicitudAuspicioSgcDTO[] = await services.sgcVinculo.solicitudesPorDocumento(ruc);
    return success(result);
  },

  /**
   * API 2 — `PUT /api/integracion/sgc/vinculo`: vincula, cambia o desvincula (`contractId: null`)
   * el expediente del SGC de una solicitud de auspicios.
   * @request VincularSgcRequestDTO
   */
  async vinculo(request: Request): Promise<NextResponse> {
    if (!validarIntegracionSgc(request)) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    const dto: VincularSgcRequestDTO = sgcVincularSchema.parse(await request.json().catch(() => ({})));
    const result: VincularSgcResultDTO = await services.sgcVinculo.vincular(dto, requestMetadata(request));
    return success(result);
  },
};
