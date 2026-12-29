import type { ISolicitudesRepository, SolicitudesListParams, SolicitudesPaginatedResult } from "@/domain/ports/solicitudes-repository";
import { esSolicitudAdministrativa, rutaBandejaSolicitud } from "@/lib/shared/utils/tipo-solicitud";
import type { SolicitudRow, RevisionEntity } from "@/domain/models/entities";
import { createHash } from "node:crypto";
import type { StorageAdapter } from "@/lib/server/storage";
import { ESTADOS_REVISION, REVISION_AREAS, RESULTADOS_APROBACION, ROLES,ROLES_REVISION_ASOCIADO, PERMISSIONS, API_ERROR_CODES, ANEXO_ASOCIADO_TEXTOS, ANEXOS_CLIENTE_TEXTOS, DOCUMENTO_SOLICITUD_NOMBRE_MAX_CARACTERES, MOTIVOS_CARGA_ANEXO_ASOCIADO_MENSAJES, SGC_UPLOAD_ALLOWED_EXTENSIONS, REVISION_AREA_NEXT_ROLE, SGC_TRIGGER_REVISION_AREA, TIPOS_DOCUMENTO_SOLICITUD, ALERTA_TIPOS, ANEXOS_REQUERIDOS, ESTADOS_SOLICITUD, ESTADOS_DOCUMENTO_SOLICITUD, MODOS_CUOTAS, MONEDAS, SGC_INTENTO_ORIGENES, SGC_LIFECYCLE_STATUSES, SGC_SYNC_ON_READ_TTL_MS, CONTRATO_FIRMADO_EXTENSIONES, ORIGENES_DOCUMENTO, ESTADOS_FIRMA_CONTRATO, FACTURACION_ANTICIPADA_TEXTOS, MOTIVOS_FACTURACION_ANTICIPADA_MENSAJES, MOTIVOS_CARGA_FIRMA_ASOCIADO_MENSAJES, CARGA_FIRMA_ASOCIADO_TEXTOS, extensionesPermitidasAnexo, type TipoDocumentoSolicitud } from "@/lib/shared/constants";
import { getAppUrl } from "@/lib/server/app-url";
import { DomainError } from "@/lib/server/router";
import { archivoUtils } from "@/lib/shared/utils/archivo";
import { nombreArchivoSgc, sha256Hex, tituloSgcDocumento } from "@/lib/shared/utils/sgc";
import { dateUtils } from "@/lib/shared/utils/date";
import { puedeClienteSubirDocumentos, puedeClienteSubirAnexosSgc, enVentanaAnexosReserva, enVentanaAnexosPendiente, anexosBloqueantesFaltantes, enVentanaDocumentosSgc, esperandoContratoCorregidoSgc, hayContratoAdminNuevoParaFirmar, hayFirmadoPosteriorAlContratoCorregido, estadoCorreccionSgc, contratoFirmadoSubidoPorAsociado, estadoFirmaContrato } from "@/lib/shared/utils/solicitud-documentos";
import { motivoNoCargaFirmaAsociadoRegular, puedeAsociadoCargarContratoFirmado } from "@/lib/shared/utils/carga-firma-asociado";
import { esAnexoDelAsociado, motivoNoCargaAnexoAsociado, puedeGestionarAnexosAsociado, puedeQuitarAnexoAsociado } from "@/lib/shared/utils/anexos-asociado";
import { motivoNoFacturacionAnticipada } from "@/lib/shared/utils/facturacion-anticipada";
import type { FacturacionAnticipadaResultadoDTO } from "@/types/dto/solicitudes/facturacion-anticipada-result.dto";
import { permiteCorreosSolicitud } from "@/lib/shared/utils/correos-solicitud";
import { SgcApiError } from "@/domain/models/sgc";
import { sgcEnRevisionLegal } from "@/lib/shared/utils/sgc-estado";
import { areasRevisionLocal } from "@/lib/shared/utils/revision-areas";
import { isSgcEnabled } from "@/lib/server/sgc-config";
import { enviarEmailPlantilla } from "@/lib/server/email";
import { ALERTA_CLAVES } from "@/lib/shared/alert-templates";
import type { JwtPayload } from "@/lib/server/auth";
import type { ModoNotificacion, SolicitudesFiltroTipo } from "@/lib/shared/constants";
import type { SgcIntegracionApplicationService } from "@/application/sgc-integracion/sgc-integracion-service";
import type { IEventoRepository } from "@/domain/ports/evento-repository";
import { convertirNeto, tipoCambioValido, type MonedaContrato } from "@/lib/shared/utils/moneda";
import { aplicarDescuentoMonto, aplicarDescuentoNeto, calcularImportes, redondear2 } from "@/lib/shared/utils/importes";
import { planCuotasConFechas } from "@/lib/shared/utils/cuotas";
import { puedeCambiarMonedaSolicitud } from "@/lib/shared/utils/cambio-moneda-solicitud";
import { contarPorEtapa } from "@/lib/shared/utils/etapa-solicitud";
import type { EstadisticasEtapasSolicitudes } from "@/domain/models/solicitudes-estadisticas";

/** Filas por lote al recorrer la bandeja completa (estadisticas y filtros calculados). */
const LOTE_RECORRIDO_BANDEJA = 500;

export class SolicitudesApplicationService {
  readonly repo: ISolicitudesRepository;

  constructor(
    repo: ISolicitudesRepository,
    private readonly sgcIntegracion?: SgcIntegracionApplicationService,
    private readonly storage?: StorageAdapter,
    private readonly eventoRepo?: IEventoRepository,
  ) {
    this.repo = repo;
  }

  async listar(params: SolicitudesListParams): Promise<SolicitudesPaginatedResult> {
    /* La bandeja del cliente tambien debe reflejar una devolucion nueva del SGC.
     * Se sincronizan solo sus expedientes no terminales y con TTL; el listado
     * completo de admin (sin userId) no dispara llamadas masivas. */
    if (this.sgcIntegracion && params.userId && params.perPage <= 50) {
      const candidatos = await this.repo.listar({
        ...params,
        page: 1,
        perPage: 100,
        estado: undefined,
        observadoPor: undefined,
        sgc: undefined,
        docsObservados: false,
      });
      const ahora = Date.now();
      const pendientes = candidatos.data
        .filter(
          (r) =>
            r.sgcEnabled &&
            r.sgcEstadoEnvio &&
            r.sgcLifecycleStatus !== SGC_LIFECYCLE_STATUSES.ACTIVE &&
            r.sgcLifecycleStatus !== SGC_LIFECYCLE_STATUSES.FINALIZED &&
            (dateUtils.toMs(r.sgcLastSyncedAt ?? null) === null ||
              ahora - (dateUtils.toMs(r.sgcLastSyncedAt ?? null) ?? 0) >= SGC_SYNC_ON_READ_TTL_MS),
        )
        .slice(0, 20);
      await Promise.all(
        pendientes.map((r) =>
          this.sgcIntegracion
            ?.consultarExpediente(r.id, { regenerarContrato: false })
            .catch(() => null),
        ),
      );
    }
    return this.repo.listar(params);
  }

  async paisesConteo(params: { eventoId: string; incluirInactivas?: boolean; tipo?: SolicitudesFiltroTipo }) {
    return this.repo.paisesConteo?.(params) ?? [];
  }

  /** Todas las solicitudes activas que cumplen el filtro (para filtros calculados en memoria). */
  async listarTodas(params: Omit<SolicitudesListParams, "page" | "perPage">): Promise<SolicitudRow[]> {
    const filas: SolicitudRow[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const lote = await this.repo.listar({ ...params, page, perPage: LOTE_RECORRIDO_BANDEJA });
      filas.push(...lote.data);
      totalPages = lote.totalPages;
      page += 1;
    } while (page <= totalPages);
    return filas;
  }

  /** Embudo de la vista Estadisticas: solicitudes activas de la bandeja por etapa de seguimiento. */
  async estadisticasEtapas(params: { eventoId: string; tipo?: SolicitudesFiltroTipo; moneda?: string }): Promise<EstadisticasEtapasSolicitudes> {
    const filas = await this.listarTodas(params);
    return { total: filas.length, etapas: contarPorEtapa(filas) };
  }

  async detalle(solicitudId: string): Promise<SolicitudRow | null> {
    const actual = await this.repo.detalle(solicitudId);
    if (
      !actual ||
      !this.sgcIntegracion ||
      !actual.sgcEnabled ||
      !actual.sgcEstadoEnvio ||
      actual.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.ACTIVE ||
      actual.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.FINALIZED
    ) {
      return actual;
    }

    /*
     * Sync-on-read acotado: si el cliente abre un caso devuelto/rechazado y la
     * copia local esta vieja, se refresca contra el SGC antes de responder.
     * El TTL evita llamar al SGC en cada apertura y el fallo es best-effort.
     */
    const ultimaSync = dateUtils.toMs(actual.sgcLastSyncedAt ?? null);
    if (ultimaSync !== null && Date.now() - ultimaSync < SGC_SYNC_ON_READ_TTL_MS) {
      return actual;
    }
    try {
      await this.sgcIntegracion.consultarExpediente(solicitudId);
      return (await this.repo.detalle(solicitudId)) ?? actual;
    } catch {
      return actual;
    }
  }

  /**
   * Facturacion anticipada (alquiler regular): la solicitud entra a Facturacion con su plan de cuotas
   * antes de que el SGC apruebe el contrato, como pabellones internacionales (dos lineas: revision y
   * pago). El expediente sigue en el SGC; cuando apruebe, la orden automatica solo actualiza esta
   * Facturacion. Las cuotas se facturan en el SIE sin esperar la aprobacion del SGC.
   */
  async pasarAFacturacionAnticipada(params: {
    solicitudId: string;
    actor: string;
    /** Aptitud DD de la empresa: APTA obligatoria (sin bypass de administradores). */
    ddApto: (detalle: SolicitudRow) => Promise<boolean>;
  }): Promise<void> {
    const detalle = await this.detalle(params.solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    const motivoSinDd = motivoNoFacturacionAnticipada(detalle);
    const motivo = motivoSinDd ?? motivoNoFacturacionAnticipada(detalle, { ddApto: await params.ddApto(detalle) });
    if (motivo) {
      throw new DomainError(MOTIVOS_FACTURACION_ANTICIPADA_MENSAJES[motivo], API_ERROR_CODES.CONFLICT, 409);
    }
    await this.repo.marcarOrdenPago(detalle.id, { anticipadaPor: params.actor });
  }

  /** Version por lote de `pasarAFacturacionAnticipada`: cada solicitud se resuelve sola (una falla no corta el lote). */
  async pasarAFacturacionAnticipadaLote(params: {
    solicitudIds: string[];
    actor: string;
    ddApto: (detalle: SolicitudRow) => Promise<boolean>;
  }): Promise<FacturacionAnticipadaResultadoDTO[]> {
    const resultados: FacturacionAnticipadaResultadoDTO[] = [];
    for (const solicitudId of [...new Set(params.solicitudIds)]) {
      try {
        await this.pasarAFacturacionAnticipada({ solicitudId, actor: params.actor, ddApto: params.ddApto });
        resultados.push({ solicitudId, ok: true, mensaje: null });
      } catch (err) {
        /* Solo mensajes de negocio (DomainError o Error plano del plan de cuotas); los tecnicos (BD) no se muestran. */
        const deNegocio = err instanceof DomainError || (err instanceof Error && err.constructor === Error);
        if (!deNegocio) console.error("[facturacion-anticipada]", solicitudId, err);
        resultados.push({
          solicitudId,
          ok: false,
          mensaje: deNegocio ? (err as Error).message : FACTURACION_ANTICIPADA_TEXTOS.ERROR,
        });
      }
    }
    return resultados;
  }

  /**
   * Cambia USD <-> PEN antes de que exista cobranza.
   * Recalcula el plan, invalida contrato/firma local y devuelve la solicitud a revisión.
   */
  async cambiarMoneda(params: {
    solicitudId: string;
    moneda: MonedaContrato;
    userSub: string;
    userPermissions: string[];
    actor: string | null;
  }): Promise<{ moneda: MonedaContrato; tipoCambio: number }> {
    const detalle = await this.repo.detalle(params.solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);

    const esAdmin = params.userPermissions.includes(PERMISSIONS.ADMIN_FULL);
    const esStaff = esAdmin
      || params.userPermissions.includes(PERMISSIONS.SOLICITUDES_GESTION)
      || params.userPermissions.includes(PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO);
    if (!esStaff && detalle.userId !== params.userSub) {
      throw new DomainError("No puedes cambiar la moneda de esta solicitud", API_ERROR_CODES.FORBIDDEN, 403);
    }
    if (!puedeCambiarMonedaSolicitud(detalle)) {
      throw new DomainError(
        "La moneda no se puede cambiar porque ya existe facturación, pago, reserva IIMP o aprobación del SGC.",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (!detalle.planCuotas?.cuotas?.length) {
      throw new DomainError("La solicitud no tiene un plan de cuotas para recalcular.", API_ERROR_CODES.CONFLICT, 409);
    }
    /* Las cuotas fijadas por monto (stands y auspicios) estan pactadas en su moneda: no se convierten por porcentaje. */
    if (detalle.planCuotas.modoCuotas === MODOS_CUOTAS.MONTO) {
      throw new DomainError(
        "Las cuotas de esta solicitud se pactaron por monto en su moneda; no se pueden convertir automaticamente a otra moneda.",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }

    const monedaActual = detalle.moneda === MONEDAS.PEN ? MONEDAS.PEN : MONEDAS.USD;
    if (monedaActual === params.moneda) {
      return { moneda: params.moneda, tipoCambio: detalle.tipoCambio ?? 1 };
    }

    let tipoCambio = 1;
    if (params.moneda === MONEDAS.PEN) {
      const evento = detalle.eventoId && this.eventoRepo
        ? await this.eventoRepo.findById(detalle.eventoId).catch(() => null)
        : null;
      const tcEvento = evento?.tipoCambio;
      if (!tipoCambioValido(tcEvento)) {
        throw new DomainError("El evento no tiene un tipo de cambio configurado para soles.", API_ERROR_CODES.CONFLICT, 409);
      }
      tipoCambio = tcEvento;
    }

    const plan = detalle.planCuotas;
    const netoLista = convertirNeto(detalle.precio ?? 0, params.moneda, tipoCambio);
    const descuentoPorcentaje = plan.descuentoPorcentaje ?? 0;
    const descuentoMontoGuardado = plan.descuentoMonto ?? 0;
    const neto = descuentoMontoGuardado > 0
      ? aplicarDescuentoMonto(netoLista, descuentoMontoGuardado)
      : aplicarDescuentoNeto(netoLista, descuentoPorcentaje);
    const importes = calcularImportes(neto);
    const nuevoPlan = {
      modalidad: plan.modalidad,
      cuotas: planCuotasConFechas(
        importes.total,
        plan.cuotas.map((cuota) => cuota.porcentaje),
        plan.cuotas.map((cuota) => cuota.fechaVencimiento),
      ),
      moneda: params.moneda,
      tipoCambio,
      descuentoPorcentaje,
      descuentoTipo: plan.descuentoTipo ?? "porcentaje",
      descuentoValor: plan.descuentoValor ?? descuentoPorcentaje,
      netoLista,
      descuentoMonto: redondear2(netoLista - neto),
      netoDescontado: neto,
      igv: importes.igv,
      total: importes.total,
    };

    await this.repo.cambiarMonedaSolicitud(params.solicitudId, {
      moneda: params.moneda,
      tipoCambio,
      plan: nuevoPlan,
      actor: params.actor,
    });

    return { moneda: params.moneda, tipoCambio };
  }

  /**
   * Notificacion manual del resultado de revision al cliente (desde la bandeja).
   * La autorizacion se decide aqui (doble validacion JWT + BD), no en el controlador.
   */
  async notificarCliente(
    params: {
      solicitudId: string;
      to: string;
      modo: ModoNotificacion;
      mensaje?: string;
      /** Idioma del destinatario ya resuelto (capa web). */
      idioma: string | null;
    },
    session: JwtPayload,
  ): Promise<void> {
    await this.autorizarNotificacion(session);

    const detalle = await this.detalle(params.solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    if (!permiteCorreosSolicitud(detalle.tipo)) return;

    const faltaRevision = areasRevisionLocal(detalle.revisiones, { sgcEnabled: isSgcEnabled() }).some(
      (area) =>
        (detalle.revisiones.find((r) => r.area === area)?.estado ?? RESULTADOS_APROBACION.PENDIENTE) ===
        RESULTADOS_APROBACION.PENDIENTE,
    );
    if (faltaRevision) {
      throw new DomainError("Faltan revisiones pendientes", API_ERROR_CODES.CONFLICT, 409);
    }

    const nombreUsuario = detalle.userId
      ? (await this.repo.findNombreUsuario(detalle.userId)) ?? "Estimad@"
      : "Estimad@";

    const enviado = await enviarEmailPlantilla({
      to: params.to,
      plantilla: "revision-resultado",
      idioma: params.idioma,
      datos: {
        standCode: detalle.standCode,
        empresa: detalle.empresa ?? "-",
        nombre: nombreUsuario,
        email: detalle.email ?? params.to,
        gessStandId: detalle.id,
        modo: params.modo,
        mensaje: params.mensaje,
        revisiones: detalle.revisiones.map((r) => ({ area: r.area, estado: r.estado, comentario: r.comentario })),
      },
    });
    if (!enviado) throw new DomainError("Error al enviar el correo", API_ERROR_CODES.INTERNAL, 500);
  }

  /** Permiso de notificacion: JWT + revalidacion en BD (permisos pueden cambiar). */
  private async autorizarNotificacion(session: JwtPayload): Promise<void> {
    if (
      !session.permissions.includes(PERMISSIONS.SOLICITUDES_NOTIFY) &&
      !session.permissions.includes(PERMISSIONS.ADMIN_FULL)
    ) {
      throw new DomainError("Sin permisos para notificar", API_ERROR_CODES.FORBIDDEN, 403);
    }
    const { hasDBPermission } = await import("@/lib/server/auth");
    if (!(await hasDBPermission(session, PERMISSIONS.SOLICITUDES_NOTIFY))) {
      throw new DomainError("Permiso revocado. Cierra sesion y vuelve a ingresar.", API_ERROR_CODES.FORBIDDEN, 403);
    }
  }

  async revisar(data: {
    solicitudId: string;
    area: string;
    estado: string;
    comentario?: string;
    /** Documentos (IDs) que el Asociado observa; solo aplica a estado "observado". */
    documentosObservados?: string[];
    reviewerEmail: string;
  }): Promise<RevisionEntity> {
    if (!Object.values(REVISION_AREAS).includes(data.area as never)) {
      throw new Error(`Area invalida: ${data.area}`);
    }
    if (!Object.values(RESULTADOS_APROBACION).includes(data.estado as never)) {
      throw new Error(`Estado invalido: ${data.estado}`);
    }

    const detalleActual = await this.repo.detalle(data.solicitudId);
    if (detalleActual && sgcEnRevisionLegal(detalleActual.sgcStage, detalleActual.sgcLifecycleStatus)) {
      throw new DomainError(
        "El expediente SGC esta en revision Legal. No puedes cambiar el estado local hasta que el SGC lo devuelva.",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    const esReservaEmpresa = esSolicitudAdministrativa(detalleActual?.tipo);
    const firmaSubidaAsociado = detalleActual
      ? contratoFirmadoSubidoPorAsociado(detalleActual)
      : false;
    const flujoSgcIniciado =
      esReservaEmpresa &&
      (firmaSubidaAsociado ||
        Boolean(detalleActual?.sgcEstadoEnvio) ||
        Boolean(detalleActual?.sgcLifecycleStatus));
    const aprobacionAsociadoReservaEmpresa =
      esReservaEmpresa &&
      data.area === REVISION_AREAS.ASOCIADO &&
      data.estado === RESULTADOS_APROBACION.APROBADO;
    if (aprobacionAsociadoReservaEmpresa && detalleActual) {
      this.validarContratoFirmadoReservaEmpresa(detalleActual);
      if (flujoSgcIniciado && !isSgcEnabled()) {
        throw new DomainError(
          "El contrato firmado fue cargado por el Asociado; se requiere el SGC habilitado para continuar.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
    }

    /*
     * Observacion de documentos (solo Asociado): exige justificacion y al menos un
     * documento vigente; los documentos pasan a estado `observado` (baja logica por
     * estado, nunca se eliminan), la solicitud queda `observado` y el cliente recibe
     * alerta + correo con el detalle.
     */
    if (data.estado === RESULTADOS_APROBACION.OBSERVADO) {
      if (data.area !== SGC_TRIGGER_REVISION_AREA) {
        throw new DomainError("Solo el area Asociado puede observar documentos", API_ERROR_CODES.VALIDATION, 400);
      }
      const motivo = String(data.comentario ?? "").trim();
      if (!motivo) {
        throw new DomainError("La justificacion es obligatoria para observar documentos", API_ERROR_CODES.VALIDATION, 400);
      }
      const docIds = [...new Set(data.documentosObservados ?? [])];
      if (docIds.length === 0) {
        throw new DomainError("Selecciona al menos un documento para observar", API_ERROR_CODES.VALIDATION, 400);
      }
      const detalle = await this.repo.detalle(data.solicitudId);
      if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
      const vigentes = detalle.docsAdjuntos.filter(
        (d) =>
          docIds.includes(d.id) &&
          d.userId !== null &&
          (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO),
      );
      if (vigentes.length !== docIds.length) {
        throw new DomainError(
          "Solo puedes observar documentos vigentes subidos por el cliente",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      const marcados = await this.repo.observarDocumentos(data.solicitudId, docIds, motivo, data.reviewerEmail);
      if (marcados !== docIds.length) {
        throw new DomainError("No se pudieron observar todos los documentos (recarga e intenta de nuevo)", API_ERROR_CODES.CONFLICT, 409);
      }

      const revision = await this.repo.crearOActualizarRevision({ ...data, comentario: motivo });

      /*
       * La observacion aplica solo a documentos del cliente; el contrato del
       * administrador es solo lectura para el revisor.
       */

      /* Notificacion al cliente: campana + correo con el detalle de la observacion. */
      const etiquetaDoc = (docId: string): string => {
        const doc = detalle.docsAdjuntos.find((d) => d.id === docId);
        if (!doc) return docId;
        return ANEXOS_REQUERIDOS.find((a) => a.key === doc.requisito)?.label ?? doc.nombre;
      };
      const documentos = docIds.map(etiquetaDoc);
      if (detalle.userId) {
        await this.repo.crearAlertaReserva({
          userId: detalle.userId,
          solicitudId: data.solicitudId,
          tipo: ALERTA_TIPOS.DOCUMENTOS_OBSERVADOS,
          clave: ALERTA_CLAVES.DOCUMENTOS_OBSERVADOS,
          datos: { stands: detalle.standCode, total: docIds.length, documentos },
          url: `/dashboard/mis-solicitudes?solicitud=${data.solicitudId}`,
        }).catch(() => {});
      }
      if (detalle.email && permiteCorreosSolicitud(detalle.tipo)) {
        await enviarEmailPlantilla({
          to: detalle.email,
          plantilla: "documentos-observados",
          idioma: null,
          datos: {
            standCodes: detalle.standCode,
            documentos,
            justificacion: motivo,
            url: `${getAppUrl()}/dashboard/mis-solicitudes?solicitud=${data.solicitudId}`,
          },
        }).catch(() => false);
      }

      /* La observacion detiene el flujo: no se alerta al siguiente revisor. */
      return revision;
    }

    const revision = await this.repo.crearOActualizarRevision(data);

    /*
     * Reserva administrativa: la aprobacion del Asociado es la validacion final
     * cuando el cliente firmo digitalmente. Si el Asociado cargo el contrato
     * firmado en nombre del cliente, se sigue el flujo regular por SGC antes de
     * generar la orden de pago.
     */
    /*
     * Toda reserva administrativa requiere la aprobacion del Asociado y luego
     * pasa por SGC, incluso si el cliente firmo digitalmente. Solo el modo sin
     * SGC conserva el paso directo a facturacion.
     */
    if (aprobacionAsociadoReservaEmpresa && !isSgcEnabled()) {
      if (!detalleActual?.tieneFacturacion) {
        await this.repo.marcarOrdenPago(data.solicitudId, { automatica: true });
      }
      return revision;
    }

    const sgcHabilitado = isSgcEnabled();
    const aprobacionNueva =
      data.area === SGC_TRIGGER_REVISION_AREA &&
      data.estado === RESULTADOS_APROBACION.APROBADO &&
      revision.estadoAnterior !== RESULTADOS_APROBACION.APROBADO;
    const requiereSgcPorFirmaAsociado =
      aprobacionAsociadoReservaEmpresa && aprobacionNueva;
    if ((sgcHabilitado && aprobacionNueva) || requiereSgcPorFirmaAsociado) {
      await this.sgcIntegracion?.crearExpedienteDesdeSolicitud(data.solicitudId);
      /* Envio automatico al SGC (contrato + anexos + revision): el admin ya no necesita pulsar
       * "Enviar al SGC para revisión". Best-effort: no rompe la aprobacion si el SGC falla. */
      await this.sgcIntegracion?.enviarExpedienteAlSgc(data.solicitudId, data.reviewerEmail);
    }

    // Only send alerts when transitioning FROM pendiente (first review)
    if (!revision.fuePrimeraRevision) return revision;
    const nextRole = !sgcHabilitado && data.area === REVISION_AREAS.ASOCIADO && data.estado === RESULTADOS_APROBACION.APROBADO
      ? ROLES.LEGAL
      : REVISION_AREA_NEXT_ROLE[data.area as keyof typeof REVISION_AREA_NEXT_ROLE];
    if (nextRole) {
      const detalle = await this.repo.detalle(data.solicitudId);
      if (detalle) {
        await this.repo.crearAlertaRevision({
          rol: nextRole,
          solicitudId: data.solicitudId,
          clave: ALERTA_CLAVES.TURNO_REVISION,
          datos: { area: data.area, stands: detalle.standCode },
        }).catch(() => {});
      }
    } else {
      const detalle = await this.repo.detalle(data.solicitudId);
      if (detalle) {
        await this.repo.crearAlertaRevision({
          rol: ROLES.ADMIN,
          solicitudId: data.solicitudId,
          clave: ALERTA_CLAVES.REVISION_COMPLETADA,
          datos: { stands: detalle.standCode },
        }).catch(() => {});
      }
    }

    return revision;
  }

  async inicializarRevisiones(solicitudId: string): Promise<void> {
    for (const area of areasRevisionLocal([], { sgcEnabled: isSgcEnabled() })) {
      await this.repo.crearRevisionInicial(solicitudId, area);
    }
  }

  /**
   * La reserva administrativa no crea revisiones al reservar: al firmar el
   * contrato se encola en la revision local del Asociado, igual que el flujo
   * regular, para que el contrato se valide antes de generar la orden de pago.
   */
  private async encolarRevisionReservaEmpresa(detalle: SolicitudRow): Promise<void> {
    if (detalle.revisiones.some((revision) => revision.area === REVISION_AREAS.ASOCIADO)) return;
    await this.repo.crearRevisionInicial(detalle.id, REVISION_AREAS.ASOCIADO);
    for (const rol of ROLES_REVISION_ASOCIADO) {
      await this.repo
        .crearAlertaRevision({
          rol,
          solicitudId: detalle.id,
          clave: ALERTA_CLAVES.NUEVA_SOLICITUD_REVISION,
          datos: { stands: detalle.standCode },
        })
        .catch(() => {});
    }
  }

  /**
   * Contrato cargado por el Asociado con firma del cliente y de Gerencia: queda
   * aprobado por el Asociado y por el SGC sin enviarse al SGC. La Facturacion
   * (`estadoPago`) se habilita sin reiniciar pagos ya confirmados.
   */
  private async aprobarPorContratoFirmadoCompleto(detalle: SolicitudRow, autor: string): Promise<void> {
    await this.aprobarRevisionCompleta(
      detalle,
      autor,
      "Contrato cargado firmado por el cliente y por Gerencia; no requiere envio al SGC.",
    );
  }

  /**
   * Revision completa (reserva administrativa o solicitud regular): el Asociado y el SGC quedan aprobados
   * sin enviar el contrato al SGC y la orden de pago automatica actualiza la Facturacion (nunca crea otra en
   * PI ni auspicios). La usan el contrato firmado por cliente y Gerencia y el vinculo de un expediente del SGC.
   * La revision del Asociado se escribe directo en el repositorio, asi que no dispara el envio al SGC.
   */
  async aprobarRevisionCompleta(detalle: SolicitudRow, autor: string, comentario: string): Promise<void> {
    /*
     * `detalle` puede estar desactualizado: el caller ya encolo la revision del
     * Asociado. Releer evita crearla dos veces (unique solicitud_id + area).
     */
    const actual = (await this.repo.detalle(detalle.id)) ?? detalle;
    await this.encolarRevisionReservaEmpresa(actual);
    await this.repo.crearOActualizarRevision({
      solicitudId: detalle.id,
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.APROBADO,
      comentario,
      reviewerEmail: autor,
    });
    const aprobadoSgc = await this.sgcIntegracion?.aprobarPorContratoFirmadoCompleto(detalle.id, autor);
    if (!aprobadoSgc && !detalle.tieneFacturacion) {
      await this.repo.marcarOrdenPago(detalle.id, { automatica: true });
    }
  }

  /**
   * Deshace la revision completa (se desvinculo el expediente del SGC): la revision del Asociado vuelve
   * a pendiente y se quita la aprobacion local del SGC. La Facturacion no se toca: ya existia desde el
   * registro de la reserva.
   */
  async revertirRevisionCompleta(solicitudId: string, autor: string, comentario: string): Promise<void> {
    await this.repo.crearOActualizarRevision({
      solicitudId,
      area: REVISION_AREAS.ASOCIADO,
      estado: ESTADOS_REVISION.PENDIENTE,
      comentario,
      reviewerEmail: autor,
    });
    await this.sgcIntegracion?.revertirAprobacionLocal(solicitudId, autor);
  }

  /** Antes de generar la orden de pago, exige el contrato firmado vigente de esta solicitud. */
  private validarContratoFirmadoReservaEmpresa(detalle: SolicitudRow): void {
    const firma = estadoFirmaContrato(detalle.docsAdjuntos);
    if (firma === ESTADOS_FIRMA_CONTRATO.SIN_CONTRATO) {
      throw new DomainError(
        "No hay un contrato vigente para esta reserva. Regenera el contrato antes de aprobar.",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (firma === ESTADOS_FIRMA_CONTRATO.SIN_FIRMA) {
      throw new DomainError(
        "El cliente aun no tiene un contrato firmado vigente para esta reserva.",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (firma === ESTADOS_FIRMA_CONTRATO.FIRMA_DESACTUALIZADA) {
      throw new DomainError(
        "El contrato firmado no corresponde a la version vigente. Solicita una nueva firma.",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
  }

  /**
   * Habilita al cliente la firma del contrato. Es solo un habilitador:
   * no genera contrato, no cambia el estado de la solicitud ni las revisiones.
   */
  async habilitarContrato(solicitudId: string): Promise<void> {
    const detalle = await this.repo.detalle(solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    if (
      detalle.estadoSolicitud !== ESTADOS_SOLICITUD.PENDIENTE &&
      detalle.estadoSolicitud !== ESTADOS_SOLICITUD.OBSERVADO
    ) {
      throw new DomainError(
        "La solicitud ya no admite habilitar la firma del contrato",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (detalle.contratoHabilitado === true) return;
    await this.repo.habilitarContrato(solicitudId);
  }

  /**
   * Reenvio tras una observacion local (cliente): exige que TODOS los documentos
   * observados tengan una nueva version vigente del mismo requisito/categoria y,
   * si es asi, los pasa a `reemplazado` (historial), reinicia la revision del
   * Asociado a pendiente y alerta a los revisores. No elimina nada.
   */
  async reenviarObservacion(solicitudId: string, userSub: string, userEmail: string): Promise<void> {
    let detalle = await this.repo.detalle(solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    if (detalle.userId !== userSub) {
      throw new DomainError("No puedes reenviar una solicitud ajena", API_ERROR_CODES.FORBIDDEN, 403);
    }
    /* El cliente pudo llegar con una copia local sin piezas. Antes de validar
     * el reenvío, refrescamos el expediente para conocer las piezas v11. */
    if (typeof this.sgcIntegracion?.consultarExpediente === "function") {
      await this.sgcIntegracion.consultarExpediente(solicitudId).catch(() => null);
      detalle = (await this.repo.detalle(solicitudId)) ?? detalle;
    }
    if (detalle.estadoSolicitud !== ESTADOS_SOLICITUD.OBSERVADO) {
      throw new DomainError("La solicitud no esta observada", API_ERROR_CODES.CONFLICT, 409);
    }

    /*
     * Devolucion/rechazo del **SGC**: el boton "Reenviar" del cliente es el ejecutor del
     * reenvio (nunca automatico). El servicio sube anexos corregidos + contrato (si hay
     * version nueva firmada) y reabre la ronda en el SGC. NO se toca la revision local.
     */
    if (enVentanaDocumentosSgc(detalle)) {
      /* Bitacora: cada intento (exito o error) queda en `sgc_subsanacion_intento` para
       * diagnosticar los casos en que el cliente subsana y el envio no prospera. */
      const ejecutarReenvioSgc = async (detalle: SolicitudRow): Promise<boolean> => {
      if (esperandoContratoCorregidoSgc(detalle)) {
        throw new DomainError(
          "El area revisora aun no ha regenerado el contrato corregido. Espera esa version para reenviar.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      /* Correccion minima: un documento del cliente posterior a la ultima aprobacion local
       * (o el contrato corregido ya firmado, si el area revisora lo regenero). */
      const aprobacionLocal = [...detalle.revisiones]
        .filter((r) => r.estado === RESULTADOS_APROBACION.APROBADO)
        .reduce<number | null>((max, r) => {
          const t = dateUtils.toMs(r.updatedAt) ?? null;
          return t !== null && (max === null || t > max) ? t : max;
        }, null);
      const docsCorregidos = detalle.docsAdjuntos.filter(
        (d) =>
          (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) &&
          d.userId === userSub &&
          d.categoria !== TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO &&
          (aprobacionLocal === null || (dateUtils.toMs(d.createdAt) ?? 0) > aprobacionLocal),
      );
      const contratoRegenerado = hayContratoAdminNuevoParaFirmar(detalle);
      /* Al firmar la version corregida, el contrato del admin deja de ser "nuevo";
       * el firmado posterior si es una correccion valida y debe contar. */
      const contratoCorregidoFirmado = hayFirmadoPosteriorAlContratoCorregido(detalle);
      if (contratoRegenerado && !contratoCorregidoFirmado) {
        throw new DomainError(
          "Firma el contrato corregido por el area revisora antes de reenviar al SGC.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      if (docsCorregidos.length === 0 && !contratoRegenerado && !contratoCorregidoFirmado) {
        throw new DomainError(
          "Sube al menos un documento corregido antes de solicitar una nueva revision.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      const correccionSgc = estadoCorreccionSgc(detalle);
      if (correccionSgc.requeridos > 0 && correccionSgc.faltantes.length > 0) {
        const detalleFaltantes = correccionSgc.faltantes.map((f) => f.title).join(", ");
        throw new DomainError(
          `Te piden ${correccionSgc.requeridos} archivos; llevas ${correccionSgc.cubiertos}. Falta: ${detalleFaltantes}.`,
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      let resultadoReenvio: Awaited<ReturnType<NonNullable<typeof this.sgcIntegracion>["reenviarCorreccionAlSgc"]>> | null | undefined;
      try {
        resultadoReenvio = await this.sgcIntegracion?.reenviarCorreccionAlSgc(solicitudId, userEmail);
      } catch (err) {
        if (err instanceof SgcApiError && err.status === 422 && /todav[ií]a falta|still missing/i.test(err.message)) {
          const mensaje = err.message.replace(/^SGC\s*422:\s*/i, "").slice(0, 300);
          throw new DomainError(
            `El SGC indica que todavía falta documentación: ${mensaje}`,
            API_ERROR_CODES.CONFLICT,
            409,
          );
        }
        /* La devolucion pidio solo adjuntos sin marcar ninguno: el SGC exige al menos un adjunto
         * nuevo o actualizado (el contrato firmado no cuenta). */
        if (err instanceof SgcApiError && err.status === 422 && /adjunto nuevo o actualizado|adjuntos pedidos/i.test(err.message)) {
          throw new DomainError(
            "El área legal pidió corregir documentos adjuntos. Sube al menos un documento corregido (el que te indica en su comentario) con «Adjuntar documentos» y vuelve a solicitar la revisión.",
            API_ERROR_CODES.CONFLICT,
            409,
          );
        }
        /* §8.1/§8.2: el SGC exige una version nueva del documento principal. */
        if (err instanceof SgcApiError && err.status === 422 && /versi[oó]n nueva|new version/i.test(err.message)) {
          throw new DomainError(
            "El área legal pide una versión nueva del contrato firmado. Firma nuevamente el contrato y vuelve a solicitar la revisión.",
            API_ERROR_CODES.CONFLICT,
            409,
          );
        }
        throw err;
      }
      if (!resultadoReenvio?.reenviado) {
        throw new DomainError(
          "No se pudo enviar la solicitud para una nueva revision. Intenta de nuevo o contacta al administrador.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      /* true = no se envio nada (el SGC ya estaba en revision); solo afecta la bitacora. */
      return Boolean(resultadoReenvio.sinEnvio);
      };
      let sinEnvio = false;
      try {
        sinEnvio = await ejecutarReenvioSgc(detalle);
      } catch (err) {
        await this.sgcIntegracion?.registrarIntentoSubsanacion({
          solicitudId,
          origen: SGC_INTENTO_ORIGENES.CLIENTE,
          actor: userEmail,
          error: err,
        });
        throw err;
      }
      await this.sgcIntegracion?.registrarIntentoSubsanacion({
        solicitudId,
        origen: SGC_INTENTO_ORIGENES.CLIENTE,
        actor: userEmail,
        sinEnvio,
      });
      return;
    }

    /*
     * Normalmente los observados siguen en estado `observado`. Si el contrato
     * observado fue regenerado automaticamente, el documento original ya paso a
     * `reemplazado` (conservando el motivo): se usa como referencia del ciclo para
     * poder validar la firma y reenviar.
     */
    const observadosActuales = detalle.docsAdjuntos.filter((d) => d.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO);
    const observados = observadosActuales.length > 0
      ? observadosActuales
      : detalle.docsAdjuntos.filter(
          (d) => d.estado === ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO && Boolean(d.motivoObservacion),
        );
    if (observados.length === 0) {
      throw new DomainError("No hay documentos observados pendientes de reemplazo", API_ERROR_CODES.CONFLICT, 409);
    }

    const etiquetaDoc = (doc: (typeof observados)[number]): string =>
      ANEXOS_REQUERIDOS.find((a) => a.key === doc.requisito)?.label ?? doc.nombre;
    const faltantes: string[] = [];
    for (const obs of observados) {
      const reemplazo = detalle.docsAdjuntos.some((d) =>
        (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) &&
        (d.categoria ?? null) === (obs.categoria ?? null) &&
        (d.requisito ?? null) === (obs.requisito ?? null) &&
        dateUtils.isAfter(d.createdAt, obs.createdAt));
      if (!reemplazo) faltantes.push(etiquetaDoc(obs));
    }

    /*
     * Si se observo el contrato del administrador, ademas de existir la version
     * corregida, el cliente debe firmarla: el reenvio exige un `contrato_firmado`
     * vigente posterior a ese contrato corregido.
     */
    const contratoAdminObservado = observados.some(
      (d) => d.userId === null && d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
    );
    if (contratoAdminObservado) {
      const ordenDesc = (a: { createdAt: Date }, b: { createdAt: Date }) =>
        (dateUtils.toMs(b.createdAt) ?? 0) - (dateUtils.toMs(a.createdAt) ?? 0);
      const adminVigente = detalle.docsAdjuntos
        .filter((d) => (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) &&
          d.userId === null && d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO)
        .sort(ordenDesc)[0];
      if (adminVigente) {
        const firmadoVigente = detalle.docsAdjuntos
          .filter((d) => (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) &&
            d.userId === userSub && d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO)
          .sort(ordenDesc)[0];
        const firmadoOk = firmadoVigente
          ? dateUtils.isAfter(firmadoVigente.createdAt, adminVigente.createdAt)
          : false;
        if (!firmadoOk) faltantes.push("Contrato firmado (version corregida)");
      }
    }

    if (faltantes.length > 0) {
      throw new DomainError(`Faltan las nuevas versiones de: ${faltantes.join(", ")}`, API_ERROR_CODES.CONFLICT, 409);
    }

    /* Stand regular: sin Vigencia de poder ni DNI no vuelve a revision (el cliente pudo eliminarlos). */
    const obligatoriosFaltantes = esSolicitudAdministrativa(detalle.tipo) ? [] : anexosBloqueantesFaltantes(detalle.docsAdjuntos);
    if (obligatoriosFaltantes.length > 0) {
      const etiquetas = obligatoriosFaltantes.map((key) => ANEXOS_REQUERIDOS.find((a) => a.key === key)?.label ?? key);
      throw new DomainError(`${ANEXOS_CLIENTE_TEXTOS.REENVIO_FALTAN_OBLIGATORIOS} ${etiquetas.join(", ")}.`, API_ERROR_CODES.CONFLICT, 409);
    }

    /* Historial: los observados ya reemplazados no vuelven a contar como vigentes. */
    await this.repo.marcarDocumentosReemplazadosPorIds(solicitudId, observados.map((d) => d.id));

    /* Vuelve a la cola de revision del Asociado (queda registrado en el historial). */
    await this.repo.crearOActualizarRevision({
      solicitudId,
      area: REVISION_AREAS.ASOCIADO,
      estado: RESULTADOS_APROBACION.PENDIENTE,
      comentario: undefined,
      reviewerEmail: userEmail,
    });

    await this.repo.crearAlertaRevision({
      rol: ROLES.ASOCIADO,
      solicitudId,
      clave: ALERTA_CLAVES.TURNO_REVISION,
      datos: { area: REVISION_AREAS.ASOCIADO, stands: detalle.standCode },
    }).catch(() => {});
  }

  async uploadDocumento(params: {
    solicitudId: string;
    url: string;
    nombre: string;
    userSub: string;
    userEmail: string;
    userPermissions: string[];
    tipo?: string;
    /** Requisito del anexo (clave de ANEXOS_REQUERIDOS); RF-13. */
    requisito?: string | null;
    /** Eventos con contrato posterior: permite anexos iniciales de la reserva. */
    permitirAnexosIniciales?: boolean;
    /** True solo cuando el archivo firmado lo genera la firma digital del servidor. */
    firmaDigital?: boolean;
    /** El Asociado carga el contrato firmado en nombre del cliente (flujo alterno). */
    subirFirmaAsociado?: boolean;
    /** Declaracion del Asociado: el PDF ya lleva la firma del cliente. */
    firmadoCliente?: boolean;
    /** Declaracion del Asociado: el PDF ya lleva la firma de Gerencia del IIMP. */
    firmadoGerencia?: boolean;
    /**
     * Debida Diligencia APTA de la empresa. Solo se consulta en una solicitud regular firmada por el cliente
     * y Gerencia: esa carga aprueba al Asociado y al SGC sin pasar por la revision (sin excepcion de admin).
     */
    ddApto?: (detalle: SolicitudRow) => Promise<boolean>;
    /** El Asociado carga la version corregida del contrato tras una observacion SGC. */
    subirContratoAsociado?: boolean;
    /** El Asociado adjunta un documento anexo a la solicitud. */
    subirAnexoAsociado?: boolean;
    /** Observacion exacta del SGC que corrige este archivo. */
    sgcObservationId?: string | null;
    /** Documento del SGC a versionar; null = documento nuevo requerido. */
    sgcDocumentId?: string | null;
    /** Titulo exacto de la observacion (anexos arbitrarios). */
    sgcTitle?: string | null;
    /** Pieza del grupo de adjuntos del SGC que cubre este archivo. */
    sgcPieceId?: string | null;
  }): Promise<Record<string, unknown>> {
    const isAdmin = params.userPermissions.includes(PERMISSIONS.ADMIN_FULL) || params.userPermissions.includes(PERMISSIONS.SOLICITUDES_UPLOAD);
    const isAsociado = params.userPermissions.includes(PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO);
    const esCargaFirmaAsociado = params.subirFirmaAsociado === true;
    /* Firmado por el cliente Y por Gerencia: el contrato ya esta completo y no se envia al SGC. */
    const firmadoPorAmbos =
      esCargaFirmaAsociado && params.firmadoCliente === true && params.firmadoGerencia === true;
    const esCargaContratoAsociado = params.subirContratoAsociado === true;
    const esCargaAnexoAsociado = params.subirAnexoAsociado === true;
    const detalle = !isAdmin || esCargaFirmaAsociado || esCargaContratoAsociado || esCargaAnexoAsociado
      ? await this.repo.detalle(params.solicitudId)
      : null;

    /*
     * El cliente solo puede adjuntar documentos mientras la solicitud este en el
     * paso Legal (SGC) y aun no se hayan enviado documentos al SGC. El admin no
     * tiene esta restriccion (adjunta el contrato v1 / anexos en el paso Legal).
     */
    if (!isAdmin && !esCargaFirmaAsociado && !esCargaContratoAsociado && !esCargaAnexoAsociado) {
      if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
      if (detalle.userId !== params.userSub) {
        throw new DomainError("No puedes adjuntar documentos a esta solicitud", API_ERROR_CODES.FORBIDDEN, 403);
      }
      /*
       * Politica fija: el cliente solo puede firmar digitalmente. Se rechaza
       * cualquier subida manual de un contrato firmado.
       */
      if (
        params.tipo === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO &&
        params.firmaDigital !== true
      ) {
        throw new DomainError(
          "Este contrato solo permite firma digital; no se admite subir un contrato firmado manualmente.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      if (
        !puedeClienteSubirDocumentos(detalle) &&
        !(params.permitirAnexosIniciales === true &&
          enVentanaAnexosReserva(detalle) &&
          params.tipo === TIPOS_DOCUMENTO_SOLICITUD.ANEXO) &&
        !(params.tipo === TIPOS_DOCUMENTO_SOLICITUD.ANEXO && enVentanaAnexosPendiente(detalle)) &&
        !(params.tipo === TIPOS_DOCUMENTO_SOLICITUD.ANEXO && puedeClienteSubirAnexosSgc(detalle))
      ) {
        throw new DomainError(
          "Aún no puedes adjuntar documentos. Se habilita al llegar a la revisión Legal (SGC) y se cierra cuando ya se enviaron al SGC.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
    }

    /*
     * Clasificacion del documento adjunto:
     *  - CONTRATO: contrato v1 subido por el administrador (`userId` null).
     *  - CONTRATO_FIRMADO: contrato firmado subido por el cliente (`userId` propio).
     *  - ANEXO: documento anexo del cliente para el SGC (`userId` propio).
     * Sin tipo (legacy): el admin queda como `userId` null y el cliente como propio.
     */
    const tipoValido = Object.values(TIPOS_DOCUMENTO_SOLICITUD).includes(params.tipo as TipoDocumentoSolicitud)
      ? (params.tipo as TipoDocumentoSolicitud)
      : null;

    /*
     * Flujo alterno: el Asociado sube, en nombre del cliente, el PDF firmado.
     * Reserva administrativa: en su ventana de firma. Solicitud regular: antes de
     * la aprobacion del Asociado y fuera del SGC (`puedeAsociadoCargarContratoFirmado`).
     * Deja trazabilidad en `uploadedBy` + `origen`.
     */
    if (esCargaFirmaAsociado) {
      if (!isAsociado && !isAdmin) {
        throw new DomainError(
          "Solo el Asociado puede subir el contrato firmado en nombre del cliente",
          API_ERROR_CODES.FORBIDDEN,
          403,
        );
      }
      if (tipoValido !== TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO) {
        throw new DomainError(
          "La carga en nombre del cliente solo admite un contrato firmado",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
      if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
      if (!params.firmadoCliente && !params.firmadoGerencia) {
        throw new DomainError(
          "Indica quien firmo el contrato: el cliente, Gerencia o ambos",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
      if (!isSgcEnabled() && !firmadoPorAmbos) {
        throw new DomainError(
          "El flujo alterno requiere el SGC habilitado para continuar la revision",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      if (esSolicitudAdministrativa(detalle.tipo)) {
        if (!puedeAsociadoCargarContratoFirmado(detalle)) {
          throw new DomainError(
            "La carga en nombre del cliente solo esta disponible en la firma inicial o cuando el contrato firmado esta observado.",
            API_ERROR_CODES.CONFLICT,
            409,
          );
        }
      } else {
        /* Solicitud regular: solo antes de la aprobacion del Asociado (que envia al SGC) y fuera del SGC. */
        const motivo = motivoNoCargaFirmaAsociadoRegular(detalle);
        if (motivo) {
          throw new DomainError(MOTIVOS_CARGA_FIRMA_ASOCIADO_MENSAJES[motivo], API_ERROR_CODES.CONFLICT, 409);
        }
        /* Cliente + Gerencia aprueba sin la revision del Asociado: la DD APTA es obligatoria (sin bypass). */
        if (firmadoPorAmbos && !(await params.ddApto?.(detalle))) {
          throw new DomainError(CARGA_FIRMA_ASOCIADO_TEXTOS.DD_NO_APTA_AMBOS, API_ERROR_CODES.CONFLICT, 409);
        }
      }
      if (!archivoUtils.extensionPermitida(params.url, CONTRATO_FIRMADO_EXTENSIONES)) {
        throw new DomainError(
          "El contrato firmado debe ser un PDF",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
    }

    if (esCargaContratoAsociado) {
      if (!isAsociado && !isAdmin) {
        throw new DomainError(
          "Solo el Asociado puede subir el contrato corregido en nombre del administrador",
          API_ERROR_CODES.FORBIDDEN,
          403,
        );
      }
      if (tipoValido !== TIPOS_DOCUMENTO_SOLICITUD.CONTRATO) {
        throw new DomainError("La correccion del Asociado solo admite el contrato", API_ERROR_CODES.VALIDATION, 400);
      }
      if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
      if (!esSolicitudAdministrativa(detalle.tipo)) {
        throw new DomainError(
          "La correccion del Asociado solo aplica a reservas administrativas",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      const sgcDevuelto =
        detalle.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
        detalle.sgcLifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED;
      if (!sgcDevuelto) {
        throw new DomainError(
          "El contrato corregido solo se carga cuando el SGC devolvio el tramite",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      const contratosActivos = detalle.docsAdjuntos
        .filter(
          (doc) =>
            doc.userId === null &&
            doc.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO &&
            (!doc.estado || doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO),
        )
        .map((doc) => doc.id);
      if (contratosActivos.length > 0) {
        await this.repo.marcarDocumentosReemplazadosPorIds(params.solicitudId, contratosActivos);
      }
    }

    /*
     * Documentos adicionales que adjunta el Asociado. Reserva administrativa: siempre. Solicitud regular: mientras
     * el SGC reciba archivos (`motivoNoCargaAnexoAsociado`); viajan con el contrato al aprobar o en el reenvio.
     */
    if (esCargaAnexoAsociado) {
      if (!isAsociado && !isAdmin) {
        throw new DomainError(
          "Solo el Asociado puede adjuntar documentos anexos en este flujo",
          API_ERROR_CODES.FORBIDDEN,
          403,
        );
      }
      if (params.tipo !== TIPOS_DOCUMENTO_SOLICITUD.ANEXO) {
        throw new DomainError(
          "La carga de anexos del Asociado solo admite documentos anexos",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
      if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
      if (params.requisito && !esSolicitudAdministrativa(detalle.tipo)) {
        throw new DomainError(ANEXO_ASOCIADO_TEXTOS.SOLO_ADICIONALES, API_ERROR_CODES.VALIDATION, 400);
      }
      const motivo = motivoNoCargaAnexoAsociado(detalle);
      if (motivo) {
        throw new DomainError(MOTIVOS_CARGA_ANEXO_ASOCIADO_MENSAJES[motivo], API_ERROR_CODES.CONFLICT, 409);
      }
      if (!archivoUtils.extensionPermitida(params.url, SGC_UPLOAD_ALLOWED_EXTENSIONS)) {
        throw new DomainError(
          `Formato no permitido. Admitidos: ${SGC_UPLOAD_ALLOWED_EXTENSIONS.map((e) => e.toUpperCase()).join(", ")}`,
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
    }

    if (esCargaFirmaAsociado && detalle) {
      const firmadosActivos = detalle.docsAdjuntos
        .filter(
          (doc) =>
            doc.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO &&
            (!doc.estado || doc.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO),
        )
        .map((doc) => doc.id);
      if (firmadosActivos.length > 0) {
        await this.repo.marcarDocumentosReemplazadosPorIds(params.solicitudId, firmadosActivos);
      }
    }

    const categoria = tipoValido ?? null;
    /*
     * Requisito del anexo (Ficha RUC / Vigencia de Poderes / DNI del representante):
     * solo aplica a documentos ANEXO del cliente y debe ser una clave valida.
     */
    let requisito: string | null = null;
    if (params.requisito && tipoValido === TIPOS_DOCUMENTO_SOLICITUD.ANEXO) {
      if (!ANEXOS_REQUERIDOS.some((a) => a.key === params.requisito)) {
        throw new DomainError(
          `Requisito de anexo invalido: ${params.requisito}`,
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
      /*
       * Formatos por requisito (RF-13): Ficha RUC y Vigencia de Poder solo PDF;
       * DNI o Pasaporte tambien acepta imagen (PNG/JPG). La regla vive en
       * constantes y se valida tanto en el cliente como aqui (backend).
       */
      const extensiones = extensionesPermitidasAnexo(params.requisito);
      if (!archivoUtils.extensionPermitida(params.url, extensiones)) {
        throw new DomainError(
          `Formato no permitido: el anexo solo admite ${extensiones.map((e) => e.toUpperCase()).join(", ")}`,
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
      requisito = params.requisito;
    }
    /*
     * Metadatos de la observacion SGC: solo tienen sentido en documentos que el
     * cliente corrige (anexo o contrato firmado). El titulo exacto evita inferir
     * el documento observado desde el nombre fisico del archivo.
     */
    const permiteMetadatosSgc =
      tipoValido === TIPOS_DOCUMENTO_SOLICITUD.ANEXO ||
      tipoValido === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO;
    const sgcObservationId = permiteMetadatosSgc
      ? (params.sgcObservationId?.trim() || null)
      : null;
    const sgcDocumentId = permiteMetadatosSgc
      ? (params.sgcDocumentId?.trim() || null)
      : null;
    const sgcTitle = permiteMetadatosSgc ? (params.sgcTitle?.trim() || null) : null;
    const sgcPieceId = permiteMetadatosSgc ? (params.sgcPieceId?.trim() || null) : null;

    let userId: string | null;
    if (esCargaFirmaAsociado || esCargaAnexoAsociado) {
      userId = detalle?.userId ?? null;
    } else if (tipoValido === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO) {
      userId = null;
    } else if (tipoValido === TIPOS_DOCUMENTO_SOLICITUD.ANEXO || tipoValido === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO) {
      userId = params.userSub;
    } else {
      userId = isAdmin ? null : params.userSub;
    }

    /*
     * Un contrato firmado debe ser el de ESTA solicitud: se rechaza reutilizar el
     * mismo archivo (mismo SHA-256) ya adjuntado como firmado en otra solicitud
     * (evita cruzar reservas). Solo aplica a archivos servidos por /uploads.
     */
    let sha256Firmado: string | null = null;
    if (tipoValido === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO && this.storage && params.url.startsWith("/uploads/")) {
      const archivo = await this.storage.read(params.url.replace(/^\/uploads\//, "")).catch(() => null);
      if (archivo) {
        sha256Firmado = createHash("sha256").update(archivo.bytes).digest("hex");
        const enOtra = await this.repo.findDocumentoPorHashEnOtraSolicitud(sha256Firmado, params.solicitudId);
        if (enOtra) {
          throw new DomainError(
            "Este archivo firmado ya fue adjuntado a otra solicitud. Descarga el contrato de ESTA solicitud, firmalo y subelo.",
            API_ERROR_CODES.CONFLICT,
            409,
          );
        }
      }
    }

    /*
     * Nueva version del cliente: la version vigente del mismo requisito/categoria
     * pasa a `reemplazado` (historial). Nunca se elimina fisicamente.
     */
    /* Una correccion vinculada a una observacion SGC no debe reemplazar todos
     * los anexos del mismo tipo: la observacion identifica el archivo exacto. */
    /* Un anexo sin requisito ("Otros documentos") no reemplaza a nada: varios archivos
     * adicionales conviven, y antes uno nuevo dejaba como reemplazados a los anteriores
     * (incluidas las piezas de un grupo SGC). */
    const esOtroDocumento = categoria === TIPOS_DOCUMENTO_SOLICITUD.ANEXO && !requisito;
    if (!isAdmin && !esCargaFirmaAsociado && !esCargaAnexoAsociado && categoria && !esOtroDocumento && !sgcObservationId && !sgcDocumentId && !sgcTitle) {
      await this.repo.marcarDocumentosReemplazados(params.solicitudId, params.userSub, categoria, requisito);
    }

    /* Alinea el nombre local con el que se enviara al SGC (mismo URL/requisito/stand). */
    let nombreDocumento = params.nombre;
    /* El SGC identifica un anexo sin requisito por su nombre: dos iguales llegarian como uno solo. */
    if (esCargaAnexoAsociado && !requisito && detalle) {
      nombreDocumento = archivoUtils.nombreSinRepetir(
        params.nombre,
        detalle.docsAdjuntos.map((doc) => doc.nombre),
        DOCUMENTO_SOLICITUD_NOMBRE_MAX_CARACTERES,
      );
    }
    if (tipoValido === TIPOS_DOCUMENTO_SOLICITUD.ANEXO && (requisito || sgcTitle)) {
      const detalleCanonico = await this.repo.detalle(params.solicitudId);
      if (detalleCanonico) {
        const identificador = detalleCanonico.standCode || detalleCanonico.standCodes.join("-") || params.solicitudId.slice(0, 8);
        const hash = (await sha256Hex(new TextEncoder().encode(params.url))).slice(0, 6);
        nombreDocumento = nombreArchivoSgc({
          titulo: sgcTitle ?? tituloSgcDocumento(params.nombre, requisito),
          nombreOriginal: params.nombre,
          requisito,
          identificador,
          hash,
        });
      }
    }

    const sgcMetadata = sgcObservationId || sgcDocumentId || sgcTitle || sgcPieceId
      ? { observationId: sgcObservationId, documentId: sgcDocumentId, title: sgcTitle, pieceId: sgcPieceId }
      : null;
    const esCargaDocumentoAsociado = esCargaFirmaAsociado || esCargaAnexoAsociado;
    const doc = esCargaDocumentoAsociado
      ? await this.repo.crearDocumentoAdjunto(
          params.solicitudId, params.url, nombreDocumento,
          userId,
          params.userEmail,
          categoria,
          requisito,
          sha256Firmado,
          sgcMetadata ?? undefined,
          ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
        )
      : sgcMetadata
        ? await this.repo.crearDocumentoAdjunto(
            params.solicitudId, params.url, nombreDocumento,
            userId,
            params.userEmail,
            categoria,
            requisito,
            sha256Firmado,
            sgcMetadata,
          )
        : await this.repo.crearDocumentoAdjunto(
            params.solicitudId, params.url, nombreDocumento,
            userId,
            params.userEmail,
            categoria,
            requisito,
            sha256Firmado,
          );

    /*
     * Avance del flujo: al firmar se avisa al admin y, en la reserva
     * administrativa, se encola en la revision del Asociado. No se genera la
     * orden de pago hasta que el Asociado valide el contrato.
     */
    if (tipoValido === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO) {
      const detalle = await this.repo.detalle(params.solicitudId);
      if (
        detalle && esSolicitudAdministrativa(detalle.tipo) &&
        (detalle.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE ||
          detalle.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE_PAGO)
      ) {
        await this.encolarRevisionReservaEmpresa(detalle);
      }
      if (firmadoPorAmbos && detalle) {
        await this.aprobarPorContratoFirmadoCompleto(detalle, params.userEmail);
      }
      try {
        if (detalle) {
          await this.repo.crearAlertaRol({
            rol: ROLES.ADMIN,
            solicitudId: params.solicitudId,
            tipo: ALERTA_TIPOS.CONTRATO_FIRMADO,
            clave: ALERTA_CLAVES.CONTRATO_FIRMADO_SUBIDO,
            datos: { stands: detalle.standCode },
            url: `${getAppUrl()}${rutaBandejaSolicitud(detalle.tipo, params.solicitudId)}`,
          });
        }
      } catch { /* best-effort */ }
    }

    return doc;
  }

  /**
   * RF-08: guarda la URL de la imagen (PNG) del recorte del pabellon de una solicitud.
   * Solo el titular de la solicitud o un admin pueden guardarla.
   */
  async guardarRecortePlano(params: {
    solicitudId: string;
    url: string;
    userSub: string;
    userPermissions: string[];
  }): Promise<void> {
    const detalle = await this.repo.detalle(params.solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    const isAdmin =
      params.userPermissions.includes(PERMISSIONS.ADMIN_FULL) ||
      params.userPermissions.includes(PERMISSIONS.SOLICITUDES_UPLOAD);
    if (!isAdmin && detalle.userId !== params.userSub) {
      throw new DomainError("No puedes guardar la imagen de esta solicitud", API_ERROR_CODES.FORBIDDEN, 403);
    }
    await this.repo.guardarRecortePlano(params.solicitudId, params.url);
  }

  async eliminarDocumento(params: {
    docId: string;
    userSub: string;
    userPermissions: string[];
  }): Promise<void> {
    const doc = await this.repo.findDocumento(params.docId);
    if (!doc) throw new DomainError("Documento no encontrado", API_ERROR_CODES.NOT_FOUND, 404);
    const isAdmin = params.userPermissions.includes(PERMISSIONS.ADMIN_FULL) ||
      params.userPermissions.includes(PERMISSIONS.SOLICITUDES_UPLOAD);
    /* Documento adicional del Asociado: figura a nombre del cliente, pero solo lo quita el Asociado (o el admin). */
    if (!isAdmin && esAnexoDelAsociado(doc)) {
      if (!puedeGestionarAnexosAsociado(params.userPermissions)) {
        throw new DomainError(ANEXO_ASOCIADO_TEXTOS.NO_QUITAR_CLIENTE, API_ERROR_CODES.FORBIDDEN, 403);
      }
      const solicitud = await this.repo.detalle(doc.solicitudId);
      if (!solicitud || !doc.flgActivo || !puedeQuitarAnexoAsociado(solicitud, doc)) {
        throw new DomainError(ANEXO_ASOCIADO_TEXTOS.FUERA_DE_VENTANA_QUITAR, API_ERROR_CODES.CONFLICT, 409);
      }
      await this.repo.eliminarDocumento(params.docId);
      return;
    }
    if (doc.userId !== params.userSub && !isAdmin) {
      throw new DomainError("Solo puedes eliminar tus propios documentos", API_ERROR_CODES.FORBIDDEN, 403);
    }
    /*
     * El cliente solo puede eliminar documentos de la iteracion actual (subidos
     * despues del ultimo cambio de revision). Las versiones de iteraciones pasadas
     * son historial y no se eliminan.
     */
    if (!isAdmin) {
      if (!doc.flgActivo || (doc.estado && doc.estado !== ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO)) {
        throw new DomainError("Este documento ya no es la version vigente", API_ERROR_CODES.CONFLICT, 409);
      }
      const detalle = await this.repo.detalle(doc.solicitudId);
      const ultimaRevision = (detalle?.revisiones ?? []).reduce<string | Date | null>(
        (ultima, r) => (!ultima || dateUtils.isAfter(r.updatedAt, ultima) ? r.updatedAt : ultima),
        null,
      );
      if (ultimaRevision && !dateUtils.isAfter(doc.createdAt, ultimaRevision)) {
        throw new DomainError(
          "Solo puedes eliminar el documento subido en la iteracion actual; las versiones anteriores son historial.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
    }
    await this.repo.eliminarDocumento(params.docId);
  }
}
