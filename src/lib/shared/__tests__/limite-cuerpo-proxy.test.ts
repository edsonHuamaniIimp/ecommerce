import { describe, expect, it } from "vitest";
import nextConfig from "../../../../next.config";
import {
  ANEXOS_UPLOAD_MAX_BYTES,
  BYTES_POR_MB,
  CARGA_MASIVA_MAX_BYTES,
  DD_DOCUMENTO_MAX_BYTES,
  DD_MATRIZ_ADJUNTO_MAX_BYTES,
  DD_MATRIZ_IMPORTACION,
  FIRMA_PERFIL_MAX_BYTES,
  FOTO_PERSONA_MAX_BYTES,
  SGC_UPLOAD_MAX_BYTES,
  UPLOAD_MAX_BYTES,
} from "@/lib/shared/constants";

/*
 * Con `src/proxy.ts`, Next corta en silencio los cuerpos que superan `proxyClientMaxBodySize` y
 * `request.formData()` falla. Ningun limite de archivo puede quedar por encima de ese corte.
 */
describe("corte de cuerpo del proxy de Next", () => {
  const corte = Number(nextConfig.experimental?.proxyClientMaxBodySize);
  /** Margen para los demas campos del formulario (multipart). */
  const margen = BYTES_POR_MB;

  it.each([
    ["adjuntos de la matriz DD", DD_MATRIZ_ADJUNTO_MAX_BYTES],
    ["documentos del expediente DD", DD_DOCUMENTO_MAX_BYTES],
    ["Excel de la matriz DD", DD_MATRIZ_IMPORTACION.MAX_BYTES],
    ["/api/upload", UPLOAD_MAX_BYTES],
    ["documentos del SGC", SGC_UPLOAD_MAX_BYTES],
    ["anexos de la reserva", ANEXOS_UPLOAD_MAX_BYTES],
    ["firma del perfil", FIRMA_PERFIL_MAX_BYTES],
    ["foto de persona", FOTO_PERSONA_MAX_BYTES],
    ["carga masiva de empresas", CARGA_MASIVA_MAX_BYTES],
  ])("deja pasar %s", (_nombre, maximo) => {
    expect(corte).toBeGreaterThanOrEqual(maximo + margen);
  });
});
