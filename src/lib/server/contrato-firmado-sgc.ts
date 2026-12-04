import { NextResponse } from "next/server";
import { error } from "@/lib/server/api-response";
import { services } from "@/lib/server/services";
import {
  API_ERROR_CODES,
  MENSAJE_CONTRATO_FIRMADO_ERROR_SGC,
  MENSAJE_CONTRATO_FIRMADO_NO_DISPONIBLE,
  SGC_DESCARGA,
} from "@/lib/shared/constants";
import { archivoUtils } from "@/lib/shared/utils/archivo";
import type { SgcContratoFirmadoArchivo } from "@/domain/models/sgc";

/**
 * Entrega el contrato firmado del SGC desde nuestro servidor (Mis solicitudes, panel SGC y
 * Facturacion). Cada ruta valida antes su propio acceso; aqui solo se resuelve el archivo.
 * El navegador recibe el PDF, nunca el enlace del SGC.
 */
export async function respuestaContratoFirmadoSgc(solicitudId: string): Promise<NextResponse> {
  let archivo: SgcContratoFirmadoArchivo | null;
  try {
    archivo = await services.sgc.abrirContratoFirmado(solicitudId);
  } catch (err) {
    console.error(`[SGC] contrato firmado (${solicitudId}): ${err instanceof Error ? err.message : String(err)}`);
    return error(API_ERROR_CODES.BAD_GATEWAY, MENSAJE_CONTRATO_FIRMADO_ERROR_SGC, 502);
  }
  if (!archivo) return error(API_ERROR_CODES.NOT_FOUND, MENSAJE_CONTRATO_FIRMADO_NO_DISPONIBLE, 404);

  /* S3 puede responder `binary/octet-stream`: un .pdf se declara PDF para verlo en el navegador. */
  const contentType = archivoUtils.esPdf(archivo.fileName)
    ? SGC_DESCARGA.CONTENT_TYPE_PDF
    : archivo.contentType ?? SGC_DESCARGA.CONTENT_TYPE_PDF;
  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Disposition": archivoUtils.contentDisposition(archivo.fileName, "inline"),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  if (archivo.contentLength) headers.set("Content-Length", String(archivo.contentLength));
  return new NextResponse(archivo.body, { status: 200, headers });
}
