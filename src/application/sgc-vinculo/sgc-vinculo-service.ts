import { DomainError } from "@/domain/errors/domain-error";
import type { SolicitudRow } from "@/domain/models/entities";
import { SgcApiError, type SgcExpedienteDetalle, type SgcUrlDescarga } from "@/domain/models/sgc";
import type { SgcVinculoSolicitud } from "@/domain/models/sgc-vinculo";
import type { AuditoriaEvento } from "@/domain/ports/auditoria-repository";
import type { ISgcClient } from "@/domain/ports/sgc-client";
import type { ISgcVinculoRepository } from "@/domain/ports/sgc-vinculo-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import {
  API_ERROR_CODES,
  AUDITORIA_TIPO_INTEGRACION_SGC,
  ESTADOS_PAGO_SOLICITUD,
  REGEX_DOCUMENTO_EMPRESA,
  SGC_VINCULO_ACCIONES,
  SGC_VINCULO_ACTOR_DEFECTO,
  SGC_VINCULO_COMENTARIOS,
  SGC_VINCULO_LIMITES,
  SGC_VINCULO_MENSAJES,
  type SgcVinculoAccion,
} from "@/lib/shared/constants";
import { normalizarDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import { rucTitularContrato } from "@/lib/shared/utils/contrato-titular";
import { esSolicitudConAuspicios } from "@/lib/shared/utils/tipo-solicitud";
import { codigoSolicitud } from "@/lib/shared/utils/codigo-solicitud";
import {
  mapExpedienteSgcVinculado,
  mapSgcVinculoToDTO,
  mapSolicitudAuspicioSgc,
  revisionCompletaDeSolicitud,
} from "@/lib/shared/mappers/sgc-vinculo";
import type { SolicitudAuspicioSgcDTO } from "@/types/dto/sgc/solicitud-auspicio-sgc.dto";
import type { VincularSgcRequestDTO } from "@/types/dto/sgc/vincular-sgc-request.dto";
import type { VincularSgcResultDTO } from "@/types/dto/sgc/vincular-sgc-result.dto";
import type { ExpedienteSgcVinculadoDTO } from "@/types/dto/sgc/expediente-sgc-vinculado.dto";

/** Aprobar / revertir la revision completa (lo implementa el servicio de solicitudes). */
export interface RevisionCompletaPort {
  aprobarRevisionCompleta(detalle: SolicitudRow, autor: string, comentario: string): Promise<void>;
  revertirRevisionCompleta(solicitudId: string, autor: string, comentario: string): Promise<void>;
}

/** Registro de auditoria (audit_log). */
export interface AuditoriaPort {
  registrar(evento: AuditoriaEvento): Promise<void>;
}

/** Datos del borde HTTP para la auditoria. */
export interface OrigenLlamadaSgc {
  ip?: string | null;
  userAgent?: string | null;
  metodo?: string | null;
  ruta?: string | null;
}

/** Codigos HTTP del SGC que significan "el expediente no existe o no es visible para la integracion". */
const SGC_STATUS_SIN_EXPEDIENTE = new Set([400, 403, 404]);

/**
 * Vinculo de una solicitud de auspicios con un expediente trabajado directamente en el SGC.
 * - El SGC consulta las solicitudes de auspicios por RUC.
 * - Vincular (o cambiar a otro expediente) deja la revision completa: Asociado y SGC aprobados.
 * - Desvincular revierte la revision completa que hizo el vinculo, salvo que ya haya pagos o facturas.
 */
export class SgcVinculoApplicationService {
  constructor(
    private readonly vinculos: ISgcVinculoRepository,
    private readonly solicitudes: ISolicitudesRepository,
    private readonly sgc: ISgcClient,
    private readonly revision: RevisionCompletaPort,
    private readonly auditoria: AuditoriaPort,
  ) {}

  /** API 1: solicitudes de auspicios activas de un RUC (o identificacion tributaria). */
  async solicitudesPorDocumento(documentoCrudo: string | null | undefined): Promise<SolicitudAuspicioSgcDTO[]> {
    const documento = normalizarDocumentoEmpresa(documentoCrudo);
    if (
      documento.length < SGC_VINCULO_LIMITES.DOCUMENTO_MIN ||
      documento.length > SGC_VINCULO_LIMITES.DOCUMENTO_MAX ||
      !REGEX_DOCUMENTO_EMPRESA.test(documento)
    ) {
      throw new DomainError(SGC_VINCULO_MENSAJES.DOCUMENTO_INVALIDO, API_ERROR_CODES.VALIDATION, 400);
    }
    const ids = await this.vinculos.idsAuspiciosPorDocumento(documento);
    if (ids.length === 0) return [];
    const filas = await this.solicitudes.listarPorIds(ids);
    return filas.map(mapSolicitudAuspicioSgc);
  }

  /** API 2: vincula, cambia o desvincula (`contractId: null`) el expediente del SGC de una solicitud. */
  async vincular(input: VincularSgcRequestDTO, origen: OrigenLlamadaSgc = {}): Promise<VincularSgcResultDTO> {
    const autor = input.usuario?.trim() || SGC_VINCULO_ACTOR_DEFECTO;
    const detalle = await this.solicitudVinculable(input.solicitudId);
    const actual = detalle.sgcVinculo ?? null;
    const contractId = input.contractId?.trim() || null;

    if ((actual?.contractId ?? null) === contractId) {
      return this.resultado(detalle, SGC_VINCULO_ACCIONES.SIN_CAMBIOS, actual, { aprobo: false, revirtio: false });
    }
    if (contractId === null) return this.desvincular(detalle, actual as SgcVinculoSolicitud, autor, origen);

    const expediente = await this.consultarExpediente(contractId);
    this.validarRuc(expediente, detalle);
    const ocupadaPor = await this.vinculos.solicitudPorContractId(contractId);
    if (ocupadaPor && ocupadaPor !== detalle.id) {
      throw new DomainError(SGC_VINCULO_MENSAJES.EXPEDIENTE_YA_VINCULADO, API_ERROR_CODES.CONFLICT, 409);
    }

    /* Vincular deja la revision completa; si ya lo estaba (p. ej. contrato firmado en la plataforma) se respeta. */
    const aprobar = !revisionCompletaDeSolicitud(detalle);
    const aproboRevision = aprobar || (actual?.aproboRevision ?? false);
    await this.vinculos.guardar(detalle.id, { contractId, codigo: expediente.code, por: autor, aproboRevision });
    if (aprobar) {
      try {
        await this.revision.aprobarRevisionCompleta(detalle, autor, SGC_VINCULO_COMENTARIOS.aprobar(expediente.code));
      } catch (err) {
        /* Sin aprobacion no queda vinculo a medias: se restaura el anterior. */
        await this.vinculos
          .guardar(detalle.id, {
            contractId: actual?.contractId ?? null,
            codigo: actual?.codigo ?? null,
            por: actual?.vinculadoPor ?? autor,
            aproboRevision: actual?.aproboRevision ?? false,
          })
          .catch(() => {});
        throw err;
      }
    }

    const accion = actual ? SGC_VINCULO_ACCIONES.CAMBIAR : SGC_VINCULO_ACCIONES.VINCULAR;
    const final = await this.releer(detalle.id);
    await this.auditar(final, accion, autor, origen, {
      antes: actual?.contractId ?? null,
      despues: contractId,
      codigoSgc: expediente.code,
      aproboRevision: aprobar,
      revirtioRevision: false,
    });
    return this.resultado(final, accion, final.sgcVinculo ?? null, { aprobo: aprobar, revirtio: false });
  }

  /** API 3 (consumo del SGC) para la plataforma: datos basicos del expediente vinculado. */
  async expedienteVinculado(solicitudId: string): Promise<ExpedienteSgcVinculadoDTO> {
    const { vinculo } = await this.vinculoDe(solicitudId);
    const expediente = await this.consultarExpediente(vinculo.contractId);
    return mapExpedienteSgcVinculado(expediente, vinculo);
  }

  /** Enlace de descarga de un documento del expediente vinculado (solo versiones de ese expediente). */
  async urlDocumentoVinculado(solicitudId: string, versionId: string): Promise<SgcUrlDescarga> {
    const { vinculo } = await this.vinculoDe(solicitudId);
    const expediente = await this.consultarExpediente(vinculo.contractId);
    const pertenece = (expediente.documents ?? []).some((documento) => documento.currentVersionId === versionId);
    if (!pertenece) throw new DomainError(SGC_VINCULO_MENSAJES.EXPEDIENTE_NO_ENCONTRADO, API_ERROR_CODES.NOT_FOUND, 404);
    try {
      return await this.sgc.obtenerUrlDescarga(versionId);
    } catch (err) {
      throw this.errorSgc(err);
    }
  }

  private async desvincular(
    detalle: SolicitudRow,
    actual: SgcVinculoSolicitud,
    autor: string,
    origen: OrigenLlamadaSgc,
  ): Promise<VincularSgcResultDTO> {
    /* Solo se revierte la revision que hizo el vinculo; con pagos o facturas revertirla dejaria estados incoherentes. */
    const revertir = actual.aproboRevision && revisionCompletaDeSolicitud(detalle);
    if (revertir) {
      const conMovimientos =
        detalle.estadoPago === ESTADOS_PAGO_SOLICITUD.PAGADO ||
        (await this.vinculos.tieneMovimientosFacturacion(detalle.id));
      if (conMovimientos) {
        throw new DomainError(SGC_VINCULO_MENSAJES.DESVINCULAR_CON_MOVIMIENTOS, API_ERROR_CODES.CONFLICT, 409);
      }
    }
    await this.vinculos.guardar(detalle.id, { contractId: null, codigo: null, por: autor, aproboRevision: false });
    if (revertir) await this.revision.revertirRevisionCompleta(detalle.id, autor, SGC_VINCULO_COMENTARIOS.REVERTIR);

    const final = await this.releer(detalle.id);
    await this.auditar(final, SGC_VINCULO_ACCIONES.DESVINCULAR, autor, origen, {
      antes: actual.contractId,
      despues: null,
      codigoSgc: actual.codigo,
      aproboRevision: false,
      revirtioRevision: revertir,
    });
    return this.resultado(final, SGC_VINCULO_ACCIONES.DESVINCULAR, null, { aprobo: false, revirtio: revertir });
  }

  /** La solicitud debe existir, ser de auspicios y estar activa. */
  private async solicitudVinculable(solicitudId: string): Promise<SolicitudRow> {
    const detalle = await this.solicitudes.detalle(solicitudId);
    if (!detalle) throw new DomainError(SGC_VINCULO_MENSAJES.SOLICITUD_NO_ENCONTRADA, API_ERROR_CODES.NOT_FOUND, 404);
    if (!esSolicitudConAuspicios(detalle.tipo)) {
      throw new DomainError(SGC_VINCULO_MENSAJES.SOLO_AUSPICIOS, API_ERROR_CODES.VALIDATION, 422);
    }
    if (!detalle.flgActivo) {
      throw new DomainError(SGC_VINCULO_MENSAJES.SOLICITUD_DADA_DE_BAJA, API_ERROR_CODES.CONFLICT, 409);
    }
    return detalle;
  }

  private async vinculoDe(solicitudId: string): Promise<{ detalle: SolicitudRow; vinculo: SgcVinculoSolicitud }> {
    const detalle = await this.solicitudes.detalle(solicitudId);
    if (!detalle) throw new DomainError(SGC_VINCULO_MENSAJES.SOLICITUD_NO_ENCONTRADA, API_ERROR_CODES.NOT_FOUND, 404);
    if (!detalle.sgcVinculo) throw new DomainError(SGC_VINCULO_MENSAJES.SIN_VINCULO, API_ERROR_CODES.NOT_FOUND, 404);
    return { detalle, vinculo: detalle.sgcVinculo };
  }

  /** El RUC de la contraparte en el SGC debe existir y coincidir con el del titular del contrato. */
  private validarRuc(expediente: SgcExpedienteDetalle, detalle: SolicitudRow): void {
    const rucSgc = normalizarDocumentoEmpresa(expediente.counterpartyTaxIdentifier);
    if (!rucSgc) throw new DomainError(SGC_VINCULO_MENSAJES.EXPEDIENTE_SIN_RUC, API_ERROR_CODES.VALIDATION, 422);
    const rucSolicitud = normalizarDocumentoEmpresa(rucTitularContrato(detalle));
    if (!rucSolicitud) throw new DomainError(SGC_VINCULO_MENSAJES.SOLICITUD_SIN_RUC, API_ERROR_CODES.CONFLICT, 409);
    if (rucSgc !== rucSolicitud) throw new DomainError(SGC_VINCULO_MENSAJES.RUC_NO_COINCIDE, API_ERROR_CODES.CONFLICT, 409);
  }

  private async consultarExpediente(contractId: string): Promise<SgcExpedienteDetalle> {
    try {
      return await this.sgc.consultarExpediente(contractId);
    } catch (err) {
      throw this.errorSgc(err);
    }
  }

  /** 400/403/404 del SGC = expediente inexistente o fuera del alcance de la clave (422); el resto, SGC caido (502). */
  private errorSgc(err: unknown): DomainError {
    if (err instanceof DomainError) return err;
    if (err instanceof SgcApiError && SGC_STATUS_SIN_EXPEDIENTE.has(err.status)) {
      return new DomainError(SGC_VINCULO_MENSAJES.EXPEDIENTE_NO_ENCONTRADO, API_ERROR_CODES.VALIDATION, 422);
    }
    return new DomainError(
      SGC_VINCULO_MENSAJES.SGC_NO_DISPONIBLE,
      API_ERROR_CODES.BAD_GATEWAY,
      502,
      err instanceof Error ? err.message : String(err),
    );
  }

  private async releer(solicitudId: string): Promise<SolicitudRow> {
    const fila = await this.solicitudes.detalle(solicitudId);
    if (!fila) throw new DomainError(SGC_VINCULO_MENSAJES.SOLICITUD_NO_ENCONTRADA, API_ERROR_CODES.NOT_FOUND, 404);
    return fila;
  }

  private resultado(
    detalle: SolicitudRow,
    accion: SgcVinculoAccion,
    vinculo: SgcVinculoSolicitud | null,
    cambios: { aprobo: boolean; revirtio: boolean },
  ): VincularSgcResultDTO {
    return {
      solicitudId: detalle.id,
      codigo: codigoSolicitud(detalle.id),
      accion,
      vinculoSgc: mapSgcVinculoToDTO(vinculo),
      revisionCompleta: revisionCompletaDeSolicitud(detalle),
      aproboRevision: cambios.aprobo,
      revirtioRevision: cambios.revirtio,
    };
  }

  private async auditar(
    detalle: SolicitudRow,
    accion: SgcVinculoAccion,
    autor: string,
    origen: OrigenLlamadaSgc,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditoria
      .registrar({
        tipo: AUDITORIA_TIPO_INTEGRACION_SGC,
        entidad: `solicitud:${detalle.id}`,
        actor: autor,
        mensaje: `Vinculo con el SGC: ${accion}`,
        ip: origen.ip ?? null,
        userAgent: origen.userAgent ?? null,
        metodo: origen.metodo ?? null,
        ruta: origen.ruta ?? null,
        metadata: { accion, revisionCompleta: revisionCompletaDeSolicitud(detalle), ...metadata },
      })
      .catch(() => {});
  }
}
