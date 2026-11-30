import type { ISgcRepository, ActualizarSgcExpedienteData } from "@/domain/ports/sgc-repository";
import type { ISgcWebhookRepository } from "@/domain/ports/sgc-webhook-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { SgcExpedienteDetalle, SgcExpedienteEntity, SgcObservacionDocumento, SgcWebhookPayload } from "@/domain/models/sgc";
import {
  SGC_DOCUMENT_CATEGORIES,
  SGC_EVENT_TYPES,
  SGC_FINALIZATION,
  SGC_LIFECYCLE_STATUSES,
  SGC_MOTIVO_DEVOLUCION_MAX,
  SGC_OBSERVACION_ESTADOS,
  SGC_OBSERVACION_IMPLICITA_MENSAJE,
  SGC_OBSERVACION_IMPLICITA_MENSAJE_RECHAZO,
  SGC_OBSERVACION_IMPLICITA_PREFIX,
  SGC_STAGES,
  SGC_TITULOS_DOCUMENTO,
  SGC_WEBHOOK_ATRASO_MAX_MS,
} from "@/lib/shared/constants";
import type { SgcStage } from "@/lib/shared/constants";
import type { SgcIntegracionConfig } from "@/application/sgc-integracion/sgc-integracion-service";
import { resolverIdiomaDestinatario } from "@/application/idioma/resolver-idioma";
import { enviarEmailPlantilla } from "@/lib/server/email";
import { permiteCorreosSolicitud } from "@/lib/shared/utils/correos-solicitud";
import { debeNotificarDevolucionSgc, documentosAvisoDevolucionSgc, esEventoSgcAtrasado, normalizarObservacionesSgc, recortarTextoSgc } from "@/lib/shared/utils/sgc";
import { notificarDevolucionSgc } from "./notificar-devolucion";
import { notificarContratoObservadoSgc, procesarContratoObservadoSgc } from "./contrato-observado";
import type { ContratoApplicationService } from "@/application/contratos/contrato-service";
import type { ConfiguracionApplicationService } from "@/application/configuracion/configuracion-service";
import { habilitarOrdenPagoAutomatica } from "./orden-pago-automatica";
import { esAprobadoSgc } from "@/lib/shared/utils/estado-stand";

const MAX_ERROR_LENGTH = 500;

export interface SgcWebhookResultado {
  recibido: boolean;
  duplicado: boolean;
}

/** Reconciliacion con el GET del expediente (la implementa `SgcIntegracionApplicationService`). */
export interface SgcSincronizadorExpediente {
  consultarExpediente(solicitudId: string): Promise<SgcExpedienteDetalle | null>;
}

/**
 * Eventos que cambian el estado de la revision. Si llegan atrasados no se aplican tal cual:
 * pueden estar superados (una devolucion ya subsanada o un tramite ya aprobado).
 */
const EVENTOS_RECONCILIABLES: ReadonlySet<string> = new Set([
  SGC_EVENT_TYPES.WORKFLOW_ADVANCED,
  SGC_EVENT_TYPES.WORKFLOW_RETURNED,
  SGC_EVENT_TYPES.WORKFLOW_REJECTED,
]);

/**
 * Procesa webhooks del SGC: idempotencia por eventId (inbox) y actualizacion de
 * la correlacion local del expediente. No lanza ante fallos de negocio: los
 * registra en el inbox para diagnostico.
 */
export class SgcWebhookApplicationService {
  constructor(
    private readonly repo: ISgcWebhookRepository,
    private readonly sgcRepo: ISgcRepository,
    private readonly config: SgcIntegracionConfig,
    /* Opcionales: notifican al cliente cuando el SGC aprueba (best-effort). */
    private readonly solicitudes?: ISolicitudesRepository,
    private readonly auth?: IAuthRepository,
    private readonly contrato?: ContratoApplicationService,
    private readonly configuracion?: ConfiguracionApplicationService,
    /* Opcional: GET del expediente para reconciliar eventos atrasados (guia, runbook §10.5). */
    private readonly sincronizador?: SgcSincronizadorExpediente,
  ) {}

  async procesar(payload: SgcWebhookPayload, deliveryId?: string | null): Promise<SgcWebhookResultado> {
    if (!this.config.enabled) return { recibido: true, duplicado: false };
    if (!payload?.eventId || !payload.eventType) return { recibido: false, duplicado: false };

    /* Dedup por entrega (`x-sgc-delivery`): una entrega repetida no reprocesa (runbook §10). */
    if (deliveryId) {
      const entregado = await this.repo.findEventoPorDelivery(deliveryId);
      if (entregado) return { recibido: true, duplicado: true };
    }

    const existente = await this.repo.findEvento(payload.eventId);
    if (existente) return { recibido: true, duplicado: true };

    await this.repo.registrarEvento({
      eventId: payload.eventId,
      eventType: payload.eventType,
      resourceId: payload.resource?.id ?? null,
      resourceCode: payload.resource?.code ?? null,
      deliveryId: deliveryId ?? null,
      payload,
    });

    try {
      await this.aplicar(payload);
      await this.repo.marcarProcesado(payload.eventId, null);
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : "Error desconocido al procesar el webhook";
      await this.repo.marcarProcesado(payload.eventId, mensaje.slice(0, MAX_ERROR_LENGTH));
    }
    return { recibido: true, duplicado: false };
  }

  private async aplicar(payload: SgcWebhookPayload): Promise<void> {
    const contractId = payload.resource?.id;
    if (!contractId) return;

    const expediente = await this.sgcRepo.findExpedientePorContractId(contractId);
    if (!expediente) return;

    if (EVENTOS_RECONCILIABLES.has(payload.eventType) && esEventoSgcAtrasado(payload.createdAt, Date.now(), SGC_WEBHOOK_ATRASO_MAX_MS)) {
      await this.reconciliarConGet(payload, expediente, "Evento atrasado del SGC no aplicado");
      return;
    }
    if (this.requiereEstadoDelGet(payload, expediente)) {
      await this.reconciliarConGet(payload, expediente, "Evento del SGC sin estado suficiente en el aviso");
      return;
    }

    const cambios: ActualizarSgcExpedienteData = { lastSyncedAt: new Date(), lastError: null };
    const data = payload.data ?? {};

    switch (payload.eventType) {
      case SGC_EVENT_TYPES.WORKFLOW_ADVANCED: {
        const destino = data.to;
        if (typeof destino === "string" && Object.values(SGC_STAGES).includes(destino as SgcStage)) {
          cambios.stage = destino as SgcStage;
        }
        break;
      }
      case SGC_EVENT_TYPES.WORKFLOW_RETURNED: {
        /* Guia §8: no toda devolucion exige accion del cliente. `requiresDocumentChange`
         * `true` = el tramite vuelve a elaboracion (subsanable por el cliente); `false` =
         * validacion interna de la misma version (no se pide correccion). Campo ausente
         * = comportamiento legado (se trata como devolucion con cambio). */
        const requiereCambio = data.requiresDocumentChange !== false;
        cambios.devolucionRequiereCambio = requiereCambio;
        cambios.devolucionMotivo = motivoDevolucion(data.reason);
        cambios.devolucionDestinoStepId = textoONull(data.destinationStepId, 64);
        cambios.devolucionEstrategia = textoONull(data.strategy, 30);
        /* Campo OPCIONAL: observaciones por documento. Si no viene, no se toca (compatibilidad). */
        const observaciones = normalizarObservacionesSgc(data.observations);
        if (observaciones) cambios.observaciones = this.conFechasObservaciones(observaciones, expediente.observaciones, payload.createdAt);
        if (requiereCambio) cambios.lifecycleStatus = SGC_LIFECYCLE_STATUSES.OBSERVED;
        break;
      }
      case SGC_EVENT_TYPES.WORKFLOW_APPROVED:
      case SGC_EVENT_TYPES.WORKFLOW_COMPLETED:
        /* Solo llega aqui con `finalization` (ver `requiereEstadoDelGet`). */
        cambios.lifecycleStatus =
          data.finalization === SGC_FINALIZATION.ACTIVE
            ? SGC_LIFECYCLE_STATUSES.ACTIVE
            : SGC_LIFECYCLE_STATUSES.FINALIZED;
        cambios.observaciones = [];
        break;
      case SGC_EVENT_TYPES.WORKFLOW_REJECTED:
        cambios.lifecycleStatus = SGC_LIFECYCLE_STATUSES.REJECTED;
        /* El SGC rechaza con el mismo flujo de correccion que una devolucion. */
        cambios.devolucionRequiereCambio = data.requiresDocumentChange !== false;
        cambios.devolucionMotivo = motivoDevolucion(data.reason);
        cambios.devolucionDestinoStepId = textoONull(data.destinationStepId, 64);
        cambios.devolucionEstrategia = textoONull(data.strategy, 30);
        {
          const observaciones = normalizarObservacionesSgc(data.observations);
          if (observaciones) cambios.observaciones = this.conFechasObservaciones(observaciones, expediente.observaciones, payload.createdAt);
        }
        break;
      case SGC_EVENT_TYPES.CONTRACT_CLOSED:
        cambios.lifecycleStatus = SGC_LIFECYCLE_STATUSES.FINALIZED;
        cambios.observaciones = [];
        break;
      default:
        break;
    }

    /* Devolucion o rechazo sin observaciones abiertas: misma regla que la sincronizacion
     * (`observacionContratoImplicita`, bitacora regla 11). Sin esto la tarjeta decia
     * "La observacion fue subsanada" hasta la siguiente sincronizacion. */
    const implicita = this.observacionContratoImplicita(expediente, cambios, payload.createdAt);
    if (implicita) {
      cambios.observaciones = [...(cambios.observaciones ?? expediente.observaciones ?? []), implicita];
    }

    /* Notificacion automatica al cliente: la primera vez que el SGC aprueba (Vigente). */
    /* Aprobado (Vigente o cerrado): la solicitud pasa a pendiente_pago con su orden (idempotente). */
    const aprobadoAhora = esAprobadoSgc(cambios.lifecycleStatus) && !esAprobadoSgc(expediente.lifecycleStatus);
    const estadoPrevioDevuelto =
      expediente.lifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
      expediente.lifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED;

    await this.sgcRepo.actualizarExpediente(expediente.id, cambios);
    if (aprobadoAhora) await this.notificarAprobacion(expediente.solicitudId);
    /* Devolucion/rechazo con cambio documental: alerta + correo al cliente (paridad con la
     * observacion del Asociado). Idempotente por transicion (o motivo nuevo en otra ronda). */
    const esDevolucion =
      cambios.lifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
      cambios.lifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED;
    const motivoNuevo = cambios.devolucionMotivo ?? null;
    const abiertasEvento = (cambios.observaciones ?? []).filter(
      (o) => o.status !== SGC_OBSERVACION_ESTADOS.RESOLVED && (o.message ?? "").trim().length > 0,
    );
    /* Mismo criterio que la sincronizacion: transicion u observaciones nuevas por id.
     * El `reason` solo se compara contra el guardado (mismo campo) cuando la devolucion
     * no trae observaciones por documento (otra ronda sin `observations[]`). */
    const notificarDevolucion =
      esDevolucion &&
      cambios.devolucionRequiereCambio !== false &&
      (debeNotificarDevolucionSgc({
        preservar: false,
        esDevolucion,
        estabaDevuelto: estadoPrevioDevuelto,
        observacionesAbiertas: abiertasEvento,
        observacionesPrevias: expediente.observaciones,
      }) ||
        (abiertasEvento.length === 0 && motivoNuevo !== null && motivoNuevo !== expediente.devolucionMotivo));
    /*
     * Regeneracion idempotente aunque la notificacion ya se haya enviado: si la
     * regeneracion fallo en una entrega anterior, el cliente no tendria boton de firma.
     */
    const resultadoContrato =
      esDevolucion && cambios.devolucionRequiereCambio !== false && this.solicitudes
        ? await procesarContratoObservadoSgc({
            solicitudId: expediente.solicitudId,
            observaciones: cambios.observaciones ?? expediente.observaciones ?? [],
            solicitudes: this.solicitudes,
            contrato: this.contrato,
          })
        : null;
    if (notificarDevolucion && this.solicitudes) {
      const documentos = documentosAvisoDevolucionSgc(cambios.observaciones ?? []);
      await notificarDevolucionSgc(this.solicitudes, expediente.solicitudId, motivoNuevo, documentos, {
        rechazo: cambios.lifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED,
      });
      if (resultadoContrato) {
        await notificarContratoObservadoSgc({
          solicitudId: expediente.solicitudId,
          resultado: resultadoContrato,
          solicitudes: this.solicitudes,
          configuracion: this.configuracion,
        });
      }
    }
    /* Aprobado el contrato (Vigente), la orden de facturacion se genera sola. */
    if (aprobadoAhora && this.solicitudes) {
      await habilitarOrdenPagoAutomatica(this.solicitudes, expediente.solicitudId);
    }
  }

  /**
   * Eventos cuyo `data` no basta para fijar el estado local; manda el GET del expediente:
   * - `workflow.started`: el SGC abrio otra ronda. Puede venir de nuestro reenvio, pero tambien
   *   de «Aceptar lo recibido», una correccion administrativa o el panel del SGC (bitacora SGC
   *   26-ago y 09-nov): las observaciones previas quedaron resueltas y el aviso no lo dice.
   * - `workflow.returned` con el tramite ya aprobado: retroceso administrativo (bitacora SGC
   *   27-oct; guia §8). El pago y la facturacion no se tocan: la sincronizacion solo ajusta
   *   el estado del SGC.
   * - `workflow.approved` / `workflow.completed` sin `finalization`: aprobacion intermedia
   *   (guia §6.2). Antes se tomaba como finalizado y habilitaba la orden de pago.
   */
  private requiereEstadoDelGet(payload: SgcWebhookPayload, expediente: SgcExpedienteEntity): boolean {
    const finalizacion = payload.data?.finalization;
    switch (payload.eventType) {
      case SGC_EVENT_TYPES.WORKFLOW_STARTED:
        return true;
      case SGC_EVENT_TYPES.WORKFLOW_RETURNED:
        return esAprobadoSgc(expediente.lifecycleStatus);
      case SGC_EVENT_TYPES.WORKFLOW_APPROVED:
      case SGC_EVENT_TYPES.WORKFLOW_COMPLETED:
        return finalizacion !== SGC_FINALIZATION.ACTIVE && finalizacion !== SGC_FINALIZATION.FINALIZED;
      default:
        return false;
    }
  }

  /**
   * Evento atrasado: su `data` puede describir una ronda ya superada. No se aplica ni se avisa
   * al cliente con el payload; se toma el estado vigente del GET (la sincronizacion decide
   * estado, observaciones, regeneracion y avisos con sus reglas de idempotencia). Sin GET no se
   * cambia nada: el cron de reconciliacion lo corrige. El GET no trae el motivo de un rechazo
   * (`lastReturn` solo cubre devoluciones), asi que se conserva el `reason` del evento si el
   * expediente sigue rechazado.
   */
  private async reconciliarConGet(payload: SgcWebhookPayload, expediente: SgcExpedienteEntity, causa: string): Promise<void> {
    const detalle = this.sincronizador
      ? await this.sincronizador.consultarExpediente(expediente.solicitudId).catch(() => null)
      : null;
    if (!detalle) {
      throw new Error(`${causa}: el GET del expediente no respondio; lo corrige la reconciliacion.`);
    }
    if (payload.eventType === SGC_EVENT_TYPES.WORKFLOW_REJECTED && detalle.lifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED) {
      const motivo = motivoDevolucion(payload.data?.reason);
      if (motivo) await this.sgcRepo.actualizarExpediente(expediente.id, { devolucionMotivo: motivo });
    }
    /* La sincronizacion habilita la orden de pago pero no envia el correo de aprobacion (solo
     * lo hace el webhook): si el GET confirma la aprobacion, se envia aqui una sola vez. */
    if (esAprobadoSgc(detalle.lifecycleStatus) && !esAprobadoSgc(expediente.lifecycleStatus) && !expediente.bypassAprobado) {
      await this.notificarAprobacion(expediente.solicitudId);
    }
  }

  /**
   * Observacion del contrato sintetizada cuando el SGC devuelve o rechaza (con cambio documental)
   * sin observaciones abiertas. Mismo id local y mensaje que la sincronizacion, que la reutiliza
   * mientras siga abierta (no se reavisa al cliente).
   */
  private observacionContratoImplicita(
    expediente: SgcExpedienteEntity,
    cambios: ActualizarSgcExpedienteData,
    createdAt: string | undefined,
  ): SgcObservacionDocumento | null {
    const devuelto =
      cambios.lifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
      cambios.lifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED;
    if (!devuelto || cambios.devolucionRequiereCambio === false) return null;
    /* Solo dentro de la misma devolucion vale la implicita previa (id y fecha): en una ronda
     * nueva su fecha vieja haria pasar por corregido un contrato firmado antes. */
    const estabaDevuelto =
      expediente.lifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
      expediente.lifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED;
    const esImplicitaAbierta = (o: SgcObservacionDocumento) =>
      Boolean(o.observationId?.startsWith(SGC_OBSERVACION_IMPLICITA_PREFIX)) && o.status !== SGC_OBSERVACION_ESTADOS.RESOLVED;
    const efectivas = (cambios.observaciones ?? expediente.observaciones ?? []).filter(
      (o) => estabaDevuelto || !esImplicitaAbierta(o),
    );
    if (efectivas.some((o) => o.status !== SGC_OBSERVACION_ESTADOS.RESOLVED && (o.message ?? "").trim().length > 0)) {
      return null;
    }
    /* La lista final parte de `efectivas` (sin la implicita vieja de otra ronda). */
    cambios.observaciones = efectivas;
    const previa = estabaDevuelto ? (expediente.observaciones ?? []).find(esImplicitaAbierta) : undefined;
    const contrato = [...efectivas].reverse().find((o) => o.category === SGC_DOCUMENT_CATEGORIES.CONTRACT);
    return {
      observationId: previa?.observationId ?? `${SGC_OBSERVACION_IMPLICITA_PREFIX}-v${expediente.version ?? 0}`,
      documentId: contrato?.documentId ?? null,
      category: SGC_DOCUMENT_CATEGORIES.CONTRACT,
      title: contrato?.title ?? SGC_TITULOS_DOCUMENTO.CONTRATO,
      message:
        cambios.lifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED
          ? SGC_OBSERVACION_IMPLICITA_MENSAJE_RECHAZO
          : SGC_OBSERVACION_IMPLICITA_MENSAJE,
      severity: "blocking",
      requiresDocumentChange: true,
      status: SGC_OBSERVACION_ESTADOS.OPEN,
      createdAt: previa?.createdAt ?? createdAt ?? new Date().toISOString(),
    };
  }

  /** Conserva la fecha de una observacion previa si el payload no la trae. */
  private conFechasObservaciones(
    observaciones: SgcObservacionDocumento[],
    previas: SgcObservacionDocumento[] | null | undefined,
    fallback: string,
  ): SgcObservacionDocumento[] {
    return observaciones.map((o) => {
      const previa = (previas ?? []).find(
        (p) =>
          (o.observationId && p.observationId === o.observationId) ||
          (!o.observationId && o.documentId && p.documentId === o.documentId),
      );
      return { ...o, createdAt: o.createdAt ?? previa?.createdAt ?? fallback };
    });
  }

  /** Correo "resultado de revision" al cliente cuando Legal (SGC) aprueba. Best-effort. */
  private async notificarAprobacion(solicitudId: string): Promise<void> {
    if (!this.solicitudes || !this.auth) return;
    try {
      const detalle = await this.solicitudes.detalle(solicitudId);
      if (!detalle?.email || !permiteCorreosSolicitud(detalle.tipo)) return;
      const idioma = await resolverIdiomaDestinatario(this.auth, detalle.email);
      const nombre = detalle.userId ? (await this.solicitudes.findNombreUsuario(detalle.userId)) ?? "Estimad@" : "Estimad@";
      await enviarEmailPlantilla({
        to: detalle.email,
        plantilla: "revision-resultado",
        idioma,
        datos: {
          standCode: detalle.standCode,
          empresa: detalle.empresa ?? "-",
          nombre,
          email: detalle.email,
          gessStandId: detalle.id,
          modo: "automatico",
          revisiones: detalle.revisiones.map((r) => ({ area: r.area, estado: r.estado, comentario: r.comentario })),
        },
      });
    } catch {
      /* best-effort: un fallo de correo no revierte la aprobacion del SGC */
    }
  }
}

/** `reason` completo del revisor (hasta `SGC_MOTIVO_DEVOLUCION_MAX`, cortado por palabra con «…»). */
function motivoDevolucion(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const texto = valor.trim();
  return texto ? recortarTextoSgc(texto, SGC_MOTIVO_DEVOLUCION_MAX) : null;
}

/** Texto recortado a `max` caracteres; `null` si no es string o viene vacio. */
function textoONull(valor: unknown, max: number): string | null {
  if (typeof valor !== "string") return null;
  const texto = valor.trim();
  return texto ? texto.slice(0, max) : null;
}
