import type { ISgcClient } from "@/domain/ports/sgc-client";
import { SgcApiError } from "@/domain/models/sgc";
import type {
  SgcActualizarExpedienteInput,
  SgcArchivoDescargado,
  SgcConfirmarSubidaResult,
  SgcContractTypesCatalogo,
  SgcCrearExpedienteInput,
  SgcCrearExpedienteResult,
  SgcDocumentoDetalle,
  SgcExpedienteDetalle,
  SgcForzarFinalizadoInput,
  SgcForzarFinalizadoResult,
  SgcListarFiltros,
  SgcPaginaExpedientes,
  SgcReservarCierreInput,
  SgcReservarSubidaInput,
  SgcReservarSubidaResult,
  SgcResendResult,
  SgcTemplate,
  SgcUrlDescarga,
  SgcVersionResuelta,
} from "@/domain/models/sgc";
import { HTTP_METHODS, SGC_API_PATHS, SGC_APPROVAL_RESULT, SGC_DESCARGA, SGC_IDEMPOTENCY_DOC_PREFIX } from "@/lib/shared/constants";
import { sha256Hex } from "@/lib/shared/utils/sgc";
import type { HttpMethod } from "@/lib/shared/constants";

export interface SgcClientConfig {
  apiUrl: string;
  apiKey: string;
  timeoutMs: number;
}

/**
 * Adaptador HTTP real del SGC (`/api/integrations/v1`). Autentica con
 * `Authorization: Bearer sgc_<clave>`; usa `Idempotency-Key` en la creacion de
 * expediente y timeout por AbortController. Los binarios NO viajan por estos
 * endpoints: se suben al `uploadUrl` prefirmado (PUT) y se descargan por enlace
 * de vida corta.
 */
export class SgcClient implements ISgcClient {
  constructor(private readonly cfg: SgcClientConfig) {}

  private url(path: string): string {
    return `${this.cfg.apiUrl.replace(/\/$/, "")}${path}`;
  }

  private async request<T>(
    method: HttpMethod,
    path: string,
    opciones?: { body?: unknown; idempotencyKey?: string; raw?: Uint8Array; headers?: Record<string, string> },
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${this.cfg.apiKey}`,
        ...(opciones?.idempotencyKey ? { "Idempotency-Key": opciones.idempotencyKey } : {}),
        ...opciones?.headers,
      };
      let body: BodyInit | undefined;
      if (opciones?.raw !== undefined) body = opciones.raw as unknown as BodyInit;
      else if (opciones?.body !== undefined) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(opciones.body);
      }

      const res = await fetch(this.url(path), { method, headers, body, cache: "no-store", signal: controller.signal });
      if (!res.ok) {
        const detalle = await res.text().catch(() => "");
        throw new SgcApiError(`SGC ${res.status}: ${detalle.slice(0, 300) || res.statusText}`, res.status);
      }
      if (res.status === 204) return undefined as T;
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  crearExpediente(input: SgcCrearExpedienteInput, idempotencyKey: string): Promise<SgcCrearExpedienteResult> {
    return this.request<SgcCrearExpedienteResult>(HTTP_METHODS.POST, SGC_API_PATHS.CONTRACTS, { body: input, idempotencyKey });
  }

  async actualizarExpediente(contractId: string, input: SgcActualizarExpedienteInput): Promise<void> {
    await this.request<void>(HTTP_METHODS.PATCH, SGC_API_PATHS.CONTRACT(contractId), { body: input });
  }

  consultarExpediente(contractId: string): Promise<SgcExpedienteDetalle> {
    return this.request<SgcExpedienteDetalle>(HTTP_METHODS.GET, SGC_API_PATHS.CONTRACT(contractId));
  }

  async listarExpedientes(filtros: SgcListarFiltros): Promise<SgcPaginaExpedientes> {
    const qs = new URLSearchParams();
    if (filtros.q) qs.set("q", filtros.q);
    if (filtros.stage) qs.set("stage", filtros.stage);
    if (filtros.page) qs.set("page", String(filtros.page));
    if (filtros.pageSize) qs.set("pageSize", String(filtros.pageSize));
    const sufijo = qs.size > 0 ? `?${qs.toString()}` : "";
    const data = await this.request<unknown>(HTTP_METHODS.GET, `${SGC_API_PATHS.CONTRACTS}${sufijo}`);
    return normalizarPagina(data);
  }

  reabrirExpediente(contractId: string, idempotencyKey: string): Promise<SgcResendResult> {
    return this.request<SgcResendResult>(HTTP_METHODS.POST, SGC_API_PATHS.CONTRACT_RESEND(contractId), {
      idempotencyKey,
    });
  }

  listarTiposContrato(): Promise<SgcContractTypesCatalogo> {
    return this.request<SgcContractTypesCatalogo>(HTTP_METHODS.GET, SGC_API_PATHS.CONTRACT_TYPES);
  }

  async listarTemplates(): Promise<SgcTemplate[]> {
    const data = await this.request<{ items?: SgcTemplate[] }>(HTTP_METHODS.GET, SGC_API_PATHS.TEMPLATES);
    return data.items ?? [];
  }

  obtenerTemplate(code: string): Promise<SgcTemplate> {
    return this.request<SgcTemplate>(HTTP_METHODS.GET, SGC_API_PATHS.TEMPLATE(code));
  }

  async reservarSubida(contractId: string, input: SgcReservarSubidaInput, opciones?: { idempotencySuffix?: string }): Promise<SgcReservarSubidaResult> {
    /* Idempotency-Key = hash del payload COMPLETO (incluye title/fileName): un reintento
     * identico recupera el mismo ticket y dos archivos con el mismo contenido pero distinto
     * payload (p.ej. anexos clonados) son intenciones distintas — evita el 409 por clave
     * reutilizada con otro contenido. Si el ticket ya expiro, el caller puede pedir uno
     * nuevo con `idempotencySuffix` (ver reintento de subida). */
    const base = `${SGC_IDEMPOTENCY_DOC_PREFIX}/${contractId}/${(await sha256Hex(new TextEncoder().encode(JSON.stringify(input)))).slice(0, 16)}`;
    const idempotencyKey = opciones?.idempotencySuffix ? `${base}/${opciones.idempotencySuffix}` : base;
    return this.request<SgcReservarSubidaResult>(HTTP_METHODS.POST, SGC_API_PATHS.CONTRACT_DOCUMENTS(contractId), {
      body: input,
      idempotencyKey,
    });
  }

  async transferirArchivo(uploadUrl: string, headers: Record<string, string>, binario: Uint8Array): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
    try {
      const res = await fetch(uploadUrl, {
        method: HTTP_METHODS.PUT,
        headers,
        body: binario as unknown as BodyInit,
        signal: controller.signal,
      });
      if (!res.ok) {
        const detalle = await res.text().catch(() => "");
        throw new SgcApiError(
          `Subida rechazada por el almacenamiento: ${res.status}${detalle ? ` - ${detalle.slice(0, 300)}` : ""}`,
          res.status,
        );
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async confirmarSubida(versionId: string): Promise<SgcConfirmarSubidaResult> {
    const res = await fetch(this.url(SGC_API_PATHS.DOCUMENT_VERSION_COMPLETE(versionId)), {
      method: HTTP_METHODS.POST,
      headers: {
        Authorization: `Bearer ${this.cfg.apiKey}`,
        /* Clave estable por version reservada (guia v5: stands/documento/<versionId>/complete). */
        "Idempotency-Key": `${SGC_IDEMPOTENCY_DOC_PREFIX}/${versionId}/complete`,
      },
      cache: "no-store",
    });
    if (res.status === 422) {
      const cuerpo = (await res.json().catch(() => ({}))) as { outcome?: string; message?: string };
      return { outcome: SGC_APPROVAL_RESULT.REJECTED, message: cuerpo.message };
    }
    if (!res.ok) {
      const detalle = await res.text().catch(() => "");
      throw new SgcApiError(`SGC ${res.status}: ${detalle.slice(0, 300) || res.statusText}`, res.status);
    }
    return (await res.json()) as SgcConfirmarSubidaResult;
  }

  reservarSubidaCierre(contractId: string, input: SgcReservarCierreInput, idempotencyKey: string): Promise<SgcReservarSubidaResult> {
    return this.request<SgcReservarSubidaResult>(HTTP_METHODS.POST, SGC_API_PATHS.CONTRACT_FORCED_UPLOAD(contractId), { body: input, idempotencyKey });
  }

  forzarFinalizado(contractId: string, input: SgcForzarFinalizadoInput, idempotencyKey: string): Promise<SgcForzarFinalizadoResult> {
    return this.request<SgcForzarFinalizadoResult>(HTTP_METHODS.POST, SGC_API_PATHS.CONTRACT_FORCED_FINALIZATION(contractId), { body: input, idempotencyKey });
  }

  consultarDocumento(documentId: string): Promise<SgcDocumentoDetalle> {
    return this.request<SgcDocumentoDetalle>(HTTP_METHODS.GET, SGC_API_PATHS.DOCUMENT(documentId));
  }

  resolverVersion(versionId: string): Promise<SgcVersionResuelta> {
    return this.request<SgcVersionResuelta>(HTTP_METHODS.GET, SGC_API_PATHS.DOCUMENT_VERSION(versionId));
  }

  obtenerUrlDescarga(versionId: string): Promise<SgcUrlDescarga> {
    return this.request<SgcUrlDescarga>(HTTP_METHODS.GET, SGC_API_PATHS.DOCUMENT_VERSION_DOWNLOAD(versionId));
  }

  /*
   * El enlace del SGC responde 307 a una URL prefirmada de S3. Las redirecciones se siguen a mano
   * para validar cada destino (HTTPS, host del SGC o del almacenamiento): evita que una respuesta
   * alterada lleve nuestro servidor a otro host. No se envia la clave: el enlace ya es la credencial.
   * Los mensajes de error nunca incluyen la URL (contiene el token).
   */
  async descargarArchivo(url: string): Promise<SgcArchivoDescargado> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
    try {
      let destino = this.destinoDescargaPermitido(url);
      for (let salto = 0; ; salto += 1) {
        const res = await fetch(destino, {
          method: HTTP_METHODS.GET,
          redirect: "manual",
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get("location");
          await res.body?.cancel().catch(() => {});
          if (!location || salto >= SGC_DESCARGA.MAX_REDIRECCIONES) {
            throw new SgcApiError(`Descarga del SGC: redireccion invalida (${res.status})`, 502);
          }
          destino = this.destinoDescargaPermitido(new URL(location, destino).toString());
          continue;
        }
        if (!res.ok || !res.body) {
          const detalle = await res.text().catch(() => "");
          throw new SgcApiError(
            `Descarga del SGC rechazada: ${res.status}${detalle ? ` - ${detalle.slice(0, 200)}` : ""}`,
            res.status,
          );
        }
        const largo = Number(res.headers.get("content-length"));
        return {
          body: res.body,
          contentType: res.headers.get("content-type"),
          contentLength: Number.isFinite(largo) && largo > 0 ? largo : null,
        };
      }
    } finally {
      /* El limite cubre conexion y cabeceras; el cuerpo sigue en streaming hacia el navegador. */
      clearTimeout(timer);
    }
  }

  private destinoDescargaPermitido(url: string): string {
    let destino: URL;
    try {
      destino = new URL(url);
    } catch {
      throw new SgcApiError("Descarga del SGC: enlace invalido", 502);
    }
    const hostSgc = new URL(this.cfg.apiUrl).host.toLowerCase();
    const host = destino.host.toLowerCase();
    const permitido =
      host === hostSgc || SGC_DESCARGA.SUFIJOS_HOST_ALMACENAMIENTO.some((sufijo) => host.endsWith(sufijo));
    if (destino.protocol !== SGC_DESCARGA.PROTOCOLO || !permitido) {
      throw new SgcApiError(`Descarga del SGC: destino no permitido (${destino.protocol}//${host})`, 502);
    }
    return destino.toString();
  }
}

function normalizarPagina(data: unknown): SgcPaginaExpedientes {
  if (Array.isArray(data)) {
    return { items: data as SgcPaginaExpedientes["items"], page: 1, pageSize: data.length, total: data.length };
  }
  const obj = (data ?? {}) as Partial<SgcPaginaExpedientes>;
  const items = obj.items ?? [];
  return { items, page: obj.page ?? 1, pageSize: obj.pageSize ?? items.length, total: obj.total ?? items.length };
}
