import { DomainError } from "@/domain/errors/domain-error";
import type { SolicitudRow } from "@/domain/models/entities";
import {
  SgcApiError,
  type SgcCierreEntity,
  type SgcCierreForzadoHecho,
  type SgcExpedienteDetalle,
  type SgcExpedienteEntity,
} from "@/domain/models/sgc";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IDocumentoOrigen } from "@/domain/ports/documento-origen";
import type { ISgcCierreRepository } from "@/domain/ports/sgc-cierre-repository";
import type { ISgcClient } from "@/domain/ports/sgc-client";
import type { ISgcRepository } from "@/domain/ports/sgc-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import {
  API_ERROR_CODES,
  CIERRE_SGC_TEXTOS,
  ESTADOS_CIERRE_SGC,
  FIRMA_PDF,
  MOTIVOS_NO_CIERRE_SGC,
  MOTIVOS_NO_CIERRE_SGC_MENSAJES,
  SGC_APPROVAL_RESULT,
  SGC_IDEMPOTENCY_CIERRE_PREFIX,
  SGC_LIFECYCLE_STATUSES,
  SGC_UPLOAD_MAX_BYTES,
} from "@/lib/shared/constants";
import { motivoNoCierreSgc, puedeCerrarExpedienteSgc, tieneContratoEnSgc } from "@/lib/shared/utils/cierre-sgc";
import { esAprobadoSgc } from "@/lib/shared/utils/estado-stand";
import { mensajeErrorSgc, sha256Hex } from "@/lib/shared/utils/sgc";
import type { CerrarSgcRequestDTO } from "@/types/dto/solicitudes/cerrar-sgc-request.dto";
import type { CerrarSgcResponseDTO } from "@/types/dto/solicitudes/cerrar-sgc-response.dto";
import { completarCierreSgc } from "./completar-cierre";
import { notificarAprobacionSgc } from "./notificar-aprobacion";
import { habilitarOrdenPagoAutomatica } from "./orden-pago-automatica";
import type { SgcIntegracionApplicationService } from "./sgc-integracion-service";

const MAX_ERROR_LENGTH = 500;

/** Quien confirma el cierre. */
export interface ActorCierreSgc {
  email: string;
  permisos: string[];
}

interface ExpedienteConContrato extends SgcExpedienteEntity {
  contractId: string;
}

/**
 * "Cerrar con contrato firmado": la solicitud regular ya esta en el SGC pero el contrato se firmo fuera (cliente y
 * Gerencia). Envia el PDF al SGC y cierra su expediente desde cualquier etapa (finalizacion forzada, guia del SGC §12);
 * aqui queda como contrato firmado vigente y la solicitud pasa a Facturacion.
 *
 * El cierre no tiene deshacer, asi que el SGC manda: nada se aprueba aqui hasta que confirma. Cada intento se guarda en
 * `sgc_cierre_forzado`; si algo se corta despues de cerrar, la siguiente sincronizacion termina de actualizar la solicitud.
 */
export class CerrarExpedienteSgcApplicationService {
  constructor(
    private readonly solicitudes: ISolicitudesRepository,
    private readonly sgc: ISgcRepository,
    private readonly cierres: ISgcCierreRepository,
    private readonly client: ISgcClient,
    private readonly documentos: IDocumentoOrigen,
    private readonly integracion: Pick<SgcIntegracionApplicationService, "estaHabilitado" | "subirContratoDeSolicitud">,
    private readonly auth: IAuthRepository,
  ) {}

  async cerrar(
    dto: CerrarSgcRequestDTO,
    actor: ActorCierreSgc,
    /** DD APTA obligatoria, tambien para administradores: el cierre aprueba sin revision. */
    ddApto: (detalle: SolicitudRow) => Promise<boolean>,
  ): Promise<CerrarSgcResponseDTO> {
    const expediente = await this.validar(dto, actor, ddApto);

    const enSgc = await this.consultar(expediente.contractId);
    const yaCerrado = enSgc.forcedFinalization?.completed;
    if (yaCerrado) return this.terminar(expediente, yaCerrado, true);
    if (esAprobadoSgc(enSgc.lifecycleStatus)) {
      throw conflicto(MOTIVOS_NO_CIERRE_SGC_MENSAJES[MOTIVOS_NO_CIERRE_SGC.YA_APROBADA]);
    }

    const pdf = await this.leerPdf(dto);
    await this.asegurarDisponible(expediente, enSgc);

    const cierre = await this.cierres.crear({
      sgcExpedienteId: expediente.id,
      documentoUrl: dto.url,
      nombre: dto.nombre,
      sha256: pdf.sha256,
      sizeBytes: pdf.bytes.byteLength,
      solicitadoPor: actor.email,
    });
    const versionId = await this.enviarPdf(expediente, cierre, pdf.bytes);
    const hecho = await this.forzar(expediente, cierre, versionId, actor.email);
    return this.terminar(expediente, hecho, false);
  }

  private async validar(
    dto: CerrarSgcRequestDTO,
    actor: ActorCierreSgc,
    ddApto: (detalle: SolicitudRow) => Promise<boolean>,
  ): Promise<ExpedienteConContrato> {
    if (!puedeCerrarExpedienteSgc(actor.permisos)) {
      throw new DomainError("Solo el administrador o el Asociado pueden cerrar el expediente del SGC.", API_ERROR_CODES.FORBIDDEN, 403);
    }
    if (!dto.firmadoCliente || !dto.firmadoGerencia) {
      throw new DomainError(CIERRE_SGC_TEXTOS.FALTAN_FIRMAS, API_ERROR_CODES.VALIDATION, 400);
    }
    if (!this.integracion.estaHabilitado()) throw conflicto(CIERRE_SGC_TEXTOS.NO_DISPONIBLE);

    const detalle = await this.solicitudes.detalle(dto.solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    const motivo = motivoNoCierreSgc(detalle);
    if (motivo) throw conflicto(MOTIVOS_NO_CIERRE_SGC_MENSAJES[motivo]);
    const expediente = await this.sgc.findExpedientePorSolicitud(dto.solicitudId);
    if (!expediente?.contractId) throw conflicto(MOTIVOS_NO_CIERRE_SGC_MENSAJES[MOTIVOS_NO_CIERRE_SGC.SIN_EXPEDIENTE]);
    if (!(await ddApto(detalle))) throw conflicto(CIERRE_SGC_TEXTOS.DD_NO_APTA);
    return { ...expediente, contractId: expediente.contractId };
  }

  /** El PDF subido: legible, de verdad PDF, dentro del limite del SGC y no usado como firmado de otra solicitud. */
  private async leerPdf(dto: CerrarSgcRequestDTO): Promise<{ bytes: Uint8Array; sha256: string }> {
    const archivo = await this.documentos.leer(dto.url).catch(() => null);
    if (!archivo) throw new DomainError(CIERRE_SGC_TEXTOS.PDF_ILEGIBLE, API_ERROR_CODES.VALIDATION, 400);
    if (new TextDecoder("latin1").decode(archivo.bytes.subarray(0, FIRMA_PDF.length)) !== FIRMA_PDF) {
      throw new DomainError(CIERRE_SGC_TEXTOS.PDF_INVALIDO, API_ERROR_CODES.VALIDATION, 400);
    }
    if (archivo.bytes.byteLength > SGC_UPLOAD_MAX_BYTES) {
      throw new DomainError(
        `El archivo supera el máximo de ${SGC_UPLOAD_MAX_BYTES / 1024 / 1024} MB.`,
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const sha256 = await sha256Hex(archivo.bytes);
    if (await this.solicitudes.findDocumentoPorHashEnOtraSolicitud(sha256, dto.solicitudId)) {
      throw conflicto(CIERRE_SGC_TEXTOS.PDF_DE_OTRA_SOLICITUD);
    }
    return { bytes: archivo.bytes, sha256 };
  }

  /** El SGC decide si lo admite. Exige un contrato cargado: si falta, se carga antes el de la solicitud. */
  private async asegurarDisponible(expediente: ExpedienteConContrato, enSgc: SgcExpedienteDetalle): Promise<void> {
    let actual = enSgc;
    if (!actual.forcedFinalization?.available && !tieneContratoEnSgc(actual)) {
      const contrato = await this.integracion.subirContratoDeSolicitud(expediente.solicitudId).catch((err: unknown) => {
        throw this.errorSgc(err);
      });
      if (!contrato) throw conflicto(CIERRE_SGC_TEXTOS.SIN_CONTRATO);
      actual = await this.consultar(expediente.contractId);
    }
    if (!actual.forcedFinalization?.available) {
      throw conflicto(actual.forcedFinalization?.reason ?? CIERRE_SGC_TEXTOS.NO_DISPONIBLE);
    }
  }

  /** Reservar, transferir y confirmar el PDF. El expediente todavia no cambia: si falla, no hay nada que deshacer. */
  private async enviarPdf(expediente: ExpedienteConContrato, cierre: SgcCierreEntity, bytes: Uint8Array): Promise<string> {
    try {
      const reserva = await this.client.reservarSubidaCierre(
        expediente.contractId,
        { fileName: cierre.nombre, sizeBytes: cierre.sizeBytes, checksumSha256: cierre.sha256 },
        `${SGC_IDEMPOTENCY_CIERRE_PREFIX}/${cierre.id}/reserva`,
      );
      /* Antes de cerrar: con la version guardada, un corte posterior se puede completar. */
      await this.cierres.actualizar(cierre.id, { versionId: reserva.versionId });
      await this.client.transferirArchivo(reserva.uploadUrl, reserva.headers, bytes);
      const confirmacion = await this.client.confirmarSubida(reserva.versionId);
      if (confirmacion.outcome === SGC_APPROVAL_RESULT.REJECTED) {
        throw new DomainError(CIERRE_SGC_TEXTOS.PDF_RECHAZADO, API_ERROR_CODES.VALIDATION, 422);
      }
      return reserva.versionId;
    } catch (err) {
      const error = err instanceof DomainError ? err : this.errorSgc(err);
      await this.registrarError(cierre, err);
      throw error;
    }
  }

  /**
   * Cierra el expediente. Ante cualquier error se le pregunta al SGC que paso de verdad: un corte de red puede llegar
   * despues de haberlo cerrado.
   */
  private async forzar(
    expediente: ExpedienteConContrato,
    cierre: SgcCierreEntity,
    versionId: string,
    operatorEmail: string,
  ): Promise<SgcCierreForzadoHecho> {
    try {
      return await this.client.forzarFinalizado(
        expediente.contractId,
        { documentVersionId: versionId, operatorEmail },
        `${SGC_IDEMPOTENCY_CIERRE_PREFIX}/${cierre.id}/cierre`,
      );
    } catch (err) {
      const actual = await this.client.consultarExpediente(expediente.contractId).catch(() => null);
      const hecho = actual?.forcedFinalization?.completed;
      if (hecho?.documentVersionId === versionId) return hecho;
      if (hecho || rechazadoPorSgc(err)) {
        await this.registrarError(cierre, err);
        throw hecho ? conflicto(CIERRE_SGC_TEXTOS.OTRO_ARCHIVO) : this.errorSgc(err);
      }
      /* Sin respuesta clara el SGC todavia puede estar cerrandolo: el intento sigue pendiente y la sincronizacion lo resuelve. */
      await this.cierres.actualizar(cierre.id, { ultimoError: textoError(err) }).catch(() => undefined);
      throw new DomainError(CIERRE_SGC_TEXTOS.SIN_CONFIRMAR, API_ERROR_CODES.INTERNAL, 502);
    }
  }

  /** El SGC ya cerro: se actualiza la solicitud. Un fallo aqui no es un fallo del cierre (se completa despues). */
  private async terminar(
    expediente: ExpedienteConContrato,
    hecho: SgcCierreForzadoHecho,
    yaEstabaCerrado: boolean,
  ): Promise<CerrarSgcResponseDTO> {
    const respuesta = { cerradoAt: hecho.completedAt, yaEstabaCerrado };
    try {
      const cierre = await completarCierreSgc({ solicitudes: this.solicitudes, cierres: this.cierres, expediente, hecho });
      await this.aprobar(expediente);
      return { ...respuesta, archivo: cierre?.nombre ?? null, solicitudActualizada: true };
    } catch (err) {
      console.error("[sgc] Expediente cerrado con contrato firmado, pero la solicitud no se actualizo", {
        solicitudId: expediente.solicitudId,
        error: textoError(err),
      });
      return { ...respuesta, archivo: null, solicitudActualizada: false };
    }
  }

  /** Mismo efecto que la aprobacion que llega por webhook. Si el aviso del SGC se adelanto, no repite el correo. */
  private async aprobar(expediente: ExpedienteConContrato): Promise<void> {
    const actual = await this.sgc.findExpedientePorSolicitud(expediente.solicitudId);
    const avisoAdelantado = esAprobadoSgc(actual?.lifecycleStatus);
    if (!avisoAdelantado) {
      await this.sgc.actualizarExpediente(expediente.id, {
        lifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED,
        observaciones: [],
        contratoRegeneradoObservationId: null,
        contratoRegeneradoAt: null,
        lastSyncedAt: new Date(),
        lastError: null,
      });
    }
    await habilitarOrdenPagoAutomatica(this.solicitudes, expediente.solicitudId);
    if (!avisoAdelantado) await notificarAprobacionSgc(this.solicitudes, this.auth, expediente.solicitudId);
  }

  private async consultar(contractId: string): Promise<SgcExpedienteDetalle> {
    return this.client.consultarExpediente(contractId).catch((err: unknown) => {
      throw this.errorSgc(err);
    });
  }

  private async registrarError(cierre: SgcCierreEntity, err: unknown): Promise<void> {
    await this.cierres
      .actualizar(cierre.id, { estado: ESTADOS_CIERRE_SGC.ERROR, ultimoError: textoError(err) })
      .catch(() => undefined);
  }

  /** El motivo que dio el SGC, si lo dio; si no respondio, que se puede reintentar. */
  private errorSgc(err: unknown): DomainError {
    const mensaje = mensajeErrorSgc(err);
    if (rechazadoPorSgc(err) && mensaje) {
      return new DomainError(`El SGC no permitió el cierre: ${mensaje}`, API_ERROR_CODES.CONFLICT, 409);
    }
    return new DomainError(CIERRE_SGC_TEXTOS.SGC_NO_RESPONDE, API_ERROR_CODES.INTERNAL, 502);
  }
}

/** El SGC respondio que no (4xx): respuesta definitiva, a diferencia de un corte de red o un error interno. */
function rechazadoPorSgc(err: unknown): boolean {
  return err instanceof SgcApiError && err.status < 500;
}

function conflicto(mensaje: string): DomainError {
  return new DomainError(mensaje, API_ERROR_CODES.CONFLICT, 409);
}

function textoError(err: unknown): string {
  return (err instanceof Error ? err.message : "Error desconocido").slice(0, MAX_ERROR_LENGTH);
}
