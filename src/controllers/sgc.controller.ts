import { NextResponse } from "next/server";
import { services } from "@/lib/server/services";
import { success, error } from "@/lib/server/api-response";
import { API_ERROR_CODES, PERMISSIONS, SGC_DOCUMENT_CATEGORIES, SGC_INTENTO_ORIGENES, SGC_OUTBOX_OPERACION, SGC_SUBSANACION_MODOS } from "@/lib/shared/constants";
import { DomainError } from "@/domain/errors/domain-error";
import type { SgcDocumentCategory, SgcSubsanacionModo } from "@/lib/shared/constants";
import { getSession } from "@/lib/server/auth";
import { esErrorRevisionEnCurso } from "@/lib/shared/utils/sgc";
import { respuestaContratoFirmadoSgc } from "@/lib/server/contrato-firmado-sgc";

export const sgcController = {
  async detalle(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const solicitudId = new URL(request.url).searchParams.get("solicitudId")?.trim();
    if (!solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    const detalle = await services.sgc.consultarExpediente(solicitudId);
    if (!detalle) return error(API_ERROR_CODES.NOT_FOUND, "El expediente aun no existe en el SGC", 404);
    return success(detalle);
  },

  async sincronizar(): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const sincronizados = await services.sgc.reconciliar();
    return success({ sincronizados });
  },

  async descarga(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const solicitudId = new URL(request.url).searchParams.get("solicitudId")?.trim();
    if (!solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    /* Entrega el PDF (el enlace del SGC se resuelve en el servidor al momento del clic). */
    return respuestaContratoFirmadoSgc(solicitudId);
  },

  async subsanar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const body = (await request.json()) as { solicitudId?: string; documentId?: string; url?: string; title?: string };
    if (!body.solicitudId || !body.documentId || !body.url) {
      return error(API_ERROR_CODES.VALIDATION, "solicitudId, documentId y url requeridos", 400);
    }

    const documento = await services.sgc.subsanarContrato(body.solicitudId, {
      url: body.url,
      title: body.title ?? "Contrato corregido",
      documentId: body.documentId,
    });
    if (!documento) {
      await services.sgcOutbox.encolar(SGC_OUTBOX_OPERACION.SUBSANAR, {
        solicitudId: body.solicitudId,
        documentId: body.documentId,
        url: body.url,
        title: body.title ?? "Contrato corregido",
      });
      return error(API_ERROR_CODES.INTERNAL, "No se pudo registrar la subsanacion; se reintentara", 500);
    }
    return success(documento);
  },

  async subirDocumento(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const body = (await request.json()) as {
      solicitudId?: string;
      category?: string;
      title?: string;
      url?: string;
      documentId?: string | null;
    };
    if (!body.solicitudId || !body.category || !body.url) {
      return error(API_ERROR_CODES.VALIDATION, "solicitudId, category y url requeridos", 400);
    }
    if (body.category !== SGC_DOCUMENT_CATEGORIES.CONTRACT && body.category !== SGC_DOCUMENT_CATEGORIES.ANNEX) {
      return error(API_ERROR_CODES.VALIDATION, "category debe ser contract o annex", 400);
    }

    try {
      const documento = await services.sgc.subirDocumentoDesdeUrl(body.solicitudId, {
        category: body.category as SgcDocumentCategory,
        title: body.title ?? "Documento",
        url: body.url,
        documentId: body.documentId ?? null,
      });
      if (!documento) return error(API_ERROR_CODES.INTERNAL, "No se pudo subir el documento al SGC", 500);
      return success(documento);
    } catch (err) {
      if (esErrorRevisionEnCurso(err)) {
        return error(API_ERROR_CODES.CONFLICT, "El SGC está revisando el expediente; espera a que lo devuelva para subir correcciones.", 409);
      }
      throw err;
    }
  },

  async subirAnexos(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const body = (await request.json()) as { solicitudId?: string };
    if (!body.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    try {
      const documentos = await services.sgc.subirAnexosDeSolicitud(body.solicitudId);
      return success({ enviados: documentos.length, documentos });
    } catch (err) {
      if (esErrorRevisionEnCurso(err)) {
        return error(API_ERROR_CODES.CONFLICT, "El SGC está revisando el expediente; espera a que lo devuelva para subir correcciones.", 409);
      }
      await services.sgcOutbox.encolar(SGC_OUTBOX_OPERACION.SUBIR_ANEXOS, { solicitudId: body.solicitudId });
      return error(API_ERROR_CODES.INTERNAL, "No se pudieron subir los anexos; se reintentara", 500);
    }
  },

  async registrar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const body = (await request.json()) as { solicitudId?: string };
    if (!body.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    const expediente = await services.sgc.crearExpedienteDesdeSolicitud(body.solicitudId);
    if (!expediente?.contractId) {
      if (!services.sgc.estaHabilitado()) {
        return error(API_ERROR_CODES.INTERNAL, "Integracion SGC deshabilitada en el servidor (SGC_ENABLED=0)", 500);
      }
      const registro = await services.sgc.obtenerRegistroLocal(body.solicitudId);
      const causa = registro?.lastError ? `: ${registro.lastError}` : "";
      return error(API_ERROR_CODES.INTERNAL, `No se pudo registrar el expediente en el SGC${causa}`, 500);
    }
    return success(expediente);
  },

  /** Bypass SOLO ADMIN: aprueba la revision Legal (SGC) para habilitar la orden de pago. */
  async aprobarBypass(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);
    if (!session.permissions.includes(PERMISSIONS.ADMIN_FULL)) {
      return error(API_ERROR_CODES.FORBIDDEN, "Solo el administrador puede usar este bypass", 403);
    }
    const body = (await request.json()) as { solicitudId?: string };
    if (!body.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);
    const ok = await services.sgc.aprobarBypass(body.solicitudId, session.email);
    if (!ok) return error(API_ERROR_CODES.NOT_FOUND, "La solicitud no tiene expediente SGC", 404);
    return success({ ok: true });
  },

  async subirContrato(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const body = (await request.json()) as { solicitudId?: string };
    if (!body.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    const documento = await services.sgc.subirContratoDeSolicitud(body.solicitudId);
    if (!documento) {
      return error(
        API_ERROR_CODES.VALIDATION,
        "No hay contrato del administrador adjunto a la solicitud (adjunta el contrato v1).",
        400,
      );
    }
    return success(documento);
  },

  /** Declara la casuistica de subsanacion cuando el SGC devolvio (rechazo) el tramite. */
  async declararMotivo(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const body = (await request.json()) as { solicitudId?: string; motivo?: string | null; modo?: string | null };
    if (!body.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    /* Motivo libre (la casuística no es cerrada); vacío = limpiar la declaración. */
    const motivo = (body.motivo ?? "").trim().slice(0, 500) || null;
    /* Modo declarado: define si el cliente espera un contrato corregido del admin. */
    const modoValido = Object.values(SGC_SUBSANACION_MODOS).includes(body.modo as SgcSubsanacionModo)
      ? (body.modo as SgcSubsanacionModo)
      : null;
    const expediente = await services.sgc.declararMotivoSubsanacion(body.solicitudId, motivo, session.email, modoValido);
    if (!expediente) return error(API_ERROR_CODES.NOT_FOUND, "La solicitud no tiene expediente en el SGC", 404);
    return success(expediente);
  },

  /** Reenvia el tramite al SGC tras la devolucion: sube el firmado del cliente y reabre la ronda. */
  async reenviar(request: Request): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, "No autorizado", 401);

    const body = (await request.json()) as { solicitudId?: string };
    if (!body.solicitudId) return error(API_ERROR_CODES.VALIDATION, "solicitudId requerido", 400);

    const solicitudId = body.solicitudId;
    const registrar = (errorIntento?: unknown, sinEnvio = false) =>
      services.sgc.registrarIntentoSubsanacion({
        solicitudId,
        origen: SGC_INTENTO_ORIGENES.ADMIN,
        actor: session.email,
        error: errorIntento,
        sinEnvio,
      });
    let resultado: Awaited<ReturnType<typeof services.sgc.reenviarCorreccionAlSgc>>;
    try {
      resultado = await services.sgc.reenviarCorreccionAlSgc(solicitudId, session.email);
    } catch (err) {
      await registrar(err);
      throw err;
    }
    if (!resultado.reenviado) {
      const mensaje = "Falta el contrato firmado del cliente (o el expediente no tiene contrato en el SGC).";
      await registrar(new DomainError(mensaje, API_ERROR_CODES.VALIDATION, 400));
      return error(API_ERROR_CODES.VALIDATION, mensaje, 400);
    }
    await registrar(undefined, Boolean(resultado.sinEnvio));
    return success(resultado);
  },
};
