import { NextResponse } from "next/server";
import { services } from "@/lib/server/services";
import { error, success } from "@/lib/server/api-response";
import { getSession } from "@/lib/server/auth";
import { leerExcelMatrizImportacion } from "@/lib/server/dd-matriz-importacion-excel";
import { DomainError } from "@/domain/errors/domain-error";
import { API_ERROR_CODES, DD_MATRIZ_IMPORT_MENSAJES } from "@/lib/shared/constants";
import {
  mapDdMatrizImportDecisionFromDTO,
  mapDdMatrizImportResultadoToDTO,
  mapDdMatrizImportSimulacionToDTO,
} from "@/lib/shared/mappers/dd-matriz-importacion";
import type { DdSession } from "@/application/debida-diligencia/debida-diligencia-service";
import type {
  DdMatrizImportacionResultadoResponseDTO,
  DdMatrizImportacionSimulacionResponseDTO,
} from "@/types/dto/debida-diligencia";
import {
  ddMatrizImportacionAplicarSchema,
  ddMatrizImportacionSimularSchema,
  leerDecisionesImportacion,
  validarArchivoMatrizImportacion,
} from "@/validators/dd-matriz-importacion.validator";

async function sesionRequerida(): Promise<DdSession> {
  const session = await getSession();
  if (!session) throw new DomainError("No autorizado", API_ERROR_CODES.UNAUTHORIZED, 401);
  return {
    email: session.email,
    roles: session.roles,
    permissions: session.permissions,
    eventoId: session.eventoId,
  };
}

/** Controller HTTP del importador de vinculos y documentos (`/api/debida-diligencia/matriz-evaluacion/importar/*`). */
export const ddMatrizImportacionController = {
  /** @request DdMatrizImportacionSimularRequestDTO (multipart: eventoId + file + decisiones opcional) */
  async simular(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    services.ddMatrizImportacion.autorizar(session);
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return error(API_ERROR_CODES.VALIDATION, DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_REQUERIDO, 400);
    }
    const parsed = ddMatrizImportacionSimularSchema.safeParse({ eventoId: formData.get("eventoId") });
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues[0]?.message ?? DD_MATRIZ_IMPORT_MENSAJES.EVENTO_REQUERIDO, 400);
    }
    const file = formData.get("file");
    const errorArchivo = validarArchivoMatrizImportacion(file);
    if (errorArchivo || !(file instanceof File)) {
      return error(API_ERROR_CODES.VALIDATION, errorArchivo ?? DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_REQUERIDO, 400);
    }

    const decisiones = leerDecisionesImportacion(formData.get("decisiones"));
    if (!decisiones) return error(API_ERROR_CODES.VALIDATION, DD_MATRIZ_IMPORT_MENSAJES.DECISIONES_INVALIDAS, 400);

    const { lectura, hash } = await leerExcelMatrizImportacion(Buffer.from(await file.arrayBuffer()));
    const simulacion = await services.ddMatrizImportacion.simular(session, {
      eventoId: parsed.data.eventoId,
      archivo: file.name,
      hash,
      lectura,
      decisiones: decisiones.map(mapDdMatrizImportDecisionFromDTO),
    });
    const dto: DdMatrizImportacionSimulacionResponseDTO = mapDdMatrizImportSimulacionToDTO(simulacion);
    return success(dto);
  },

  /** @request DdMatrizImportacionAplicarRequestDTO (multipart: eventoId + hash + file + decisiones) */
  async aplicar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    services.ddMatrizImportacion.autorizar(session);
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return error(API_ERROR_CODES.VALIDATION, DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_REQUERIDO, 400);
    }
    const parsed = ddMatrizImportacionAplicarSchema.safeParse({
      eventoId: formData.get("eventoId"),
      hash: formData.get("hash"),
    });
    if (!parsed.success) {
      return error(API_ERROR_CODES.VALIDATION, parsed.error.issues[0]?.message ?? DD_MATRIZ_IMPORT_MENSAJES.REVISION_REQUERIDA, 400);
    }
    const file = formData.get("file");
    const errorArchivo = validarArchivoMatrizImportacion(file);
    if (errorArchivo || !(file instanceof File)) {
      return error(API_ERROR_CODES.VALIDATION, errorArchivo ?? DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_REQUERIDO, 400);
    }

    const decisiones = leerDecisionesImportacion(formData.get("decisiones"));
    if (!decisiones) return error(API_ERROR_CODES.VALIDATION, DD_MATRIZ_IMPORT_MENSAJES.DECISIONES_INVALIDAS, 400);

    const { lectura, hash } = await leerExcelMatrizImportacion(Buffer.from(await file.arrayBuffer()));
    const resultado = await services.ddMatrizImportacion.aplicar(session, {
      eventoId: parsed.data.eventoId,
      archivo: file.name,
      hash,
      hashRevisado: parsed.data.hash,
      lectura,
      decisiones: decisiones.map(mapDdMatrizImportDecisionFromDTO),
    });
    const dto: DdMatrizImportacionResultadoResponseDTO = mapDdMatrizImportResultadoToDTO(resultado);
    return success(dto);
  },
};
