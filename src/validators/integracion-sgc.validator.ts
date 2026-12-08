import { z } from "zod";
import { SGC_VINCULO_LIMITES, SGC_VINCULO_MENSAJES } from "@/lib/shared/constants";

/** `GET /api/integracion/sgc/solicitudes?ruc=` (el servicio normaliza y valida el formato). */
export const sgcSolicitudesPorRucSchema = z.object({
  ruc: z
    .string({ error: SGC_VINCULO_MENSAJES.DOCUMENTO_INVALIDO })
    .trim()
    .min(SGC_VINCULO_LIMITES.DOCUMENTO_MIN, SGC_VINCULO_MENSAJES.DOCUMENTO_INVALIDO),
});

/** `PUT /api/integracion/sgc/vinculo`: `contractId: null` desvincula. */
export const sgcVincularSchema = z.object({
  solicitudId: z.string().uuid(),
  contractId: z.string().trim().min(1).max(SGC_VINCULO_LIMITES.CONTRACT_ID_MAX).nullable(),
  usuario: z.string().trim().max(SGC_VINCULO_LIMITES.USUARIO_MAX).nullish(),
});

/** `GET /api/solicitudes/sgc-vinculo?solicitudId=` (plataforma). */
export const sgcExpedienteVinculadoSchema = z.object({
  solicitudId: z.string().uuid(),
});

/** `GET /api/solicitudes/sgc-vinculo-documento?solicitudId=&versionId=` (plataforma). */
export const sgcDocumentoVinculadoSchema = z.object({
  solicitudId: z.string().uuid(),
  versionId: z.string().trim().min(1).max(SGC_VINCULO_LIMITES.CONTRACT_ID_MAX),
});
