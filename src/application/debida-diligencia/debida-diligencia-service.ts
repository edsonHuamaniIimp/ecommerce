import "server-only";

import { DomainError } from "@/domain/errors/domain-error";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type {
  DdBandejaParams,
  DdBandejaResult,
  DdClientesParams,
  DdClientesResult,
  DdDerivacionComunicacionesGrupo,
  DdDerivacionComunicacionesLoteResultado,
  DdDerivacionComunicacionesResultado,
  DdEmpresaEstadoEntity,
  DdEmpresaResumen,
  DdEvaluacionEmpresa,
  DdEmpresasParams,
  DdEmpresasResult,
  DdEventoImportacionCatalogo,
  DdExpedienteEntity,
  DdGuardarData,
  DdHistorialCreacion,
  DdHistorialEventoEntity,
  DdLegalResolucionData,
  DdMaestraItem,
  DdMatrizParams,
  DdMatrizResult,
  DdMisExpedientesParams,
  DdMisExpedientesResult,
  DdObservacionCreacion,
  DdObservacionEntity,
  DdVinculoObservadoInput,
  DdPanelData,
  DdReputacionParams,
  DdReputacionResult,
} from "@/domain/models/debida-diligencia";
import type { DdReputacionCasoActualizado, IDebidaDiligenciaRepository } from "@/domain/ports/debida-diligencia-repository";
import type { IDebidaDiligenciaNotificacionPort } from "@/domain/ports/debida-diligencia-notificacion";
import type { IDebidaDiligenciaDocumentoValidator } from "@/domain/ports/debida-diligencia-documento-validator";
import type { IDdConfiguracionRepository } from "@/domain/ports/dd-configuracion-repository";
import type {
  DdGuardarRequestDTO,
  DdRegularizarVigenciaRequestDTO,
  DdReputacionObservarRequestDTO,
  DdReputacionResolverRequestDTO,
  DdRevisarRequestDTO,
} from "@/types/dto/debida-diligencia";
import {
  API_ERROR_CODES,
  DD_CIERRE_AUTOMATICO,
  DD_ACCIONES_LEGAL,
  DD_HISTORIAL_TIPOS_INTERNOS,
  DD_ACCIONES_REVISION,
  DD_ALCANCES_REVISION,
  DD_DECLARACION_VIGENCIA_ESTADOS,
  DD_DOCUMENTO_ESTADOS,
  DD_ESTADOS,
  DD_ESTADOS_EVALUACION,
  DD_ETAPAS_ENVIO,
  DD_HISTORIAL_TIPOS,
  DD_ORIGENES,
  DD_OBSERVACION_AREAS,
  DD_OBSERVACION_ESTADOS,
  DD_OBSERVACION_VINCULO_TIPOS,
  DD_REPUTACION_ESTADOS,
  DD_REPUTACION_RESULTADOS,
  DD_MATRIZ_CONCLUSIONES,
  DD_MATRIZ_CONCLUSIONES_COMPLIANCE,
  DD_MATRIZ_RESULTADOS,
  DD_MATRIZ_RESULTADOS_FINALES,
  DD_RESULTADOS,
  DD_MATRIZ_PER_PAGE_MAX,
  DD_DOCUMENTOS,
  DD_DOCUMENTOS_REQUERIDOS,
  DD_EVENTO_TODOS,
  DD_MENSAJES,
  DD_DERIVACION_COMUNICACIONES_MAX_EXPEDIENTES,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_IMPORT_EVENTO_TIPOS,
  DD_PER_PAGE_MAX,
  DD_RUTAS,
  PERMISSIONS,
  REGEX_DNI,
  REGEX_RUC,
  ROLES,
  type DdDocumentoTipo,
  DD_FILTRO_LEGAL_SEGUIMIENTO,
} from "@/lib/shared/constants";
import { DD_VIGENCIAS, ddUtils } from "@/lib/shared/utils/debida-diligencia";
import {
  esEmpresaVinculada,
  normalizarTipoDocumentoVinculo,
} from "@/lib/shared/utils/debida-diligencia-v2";
import { dateUtils } from "@/lib/shared/utils/date";
import { ddCierreAutomaticoUtils } from "@/lib/shared/utils/dd-cierre-automatico";
import { CONFIG_DEFAULT } from "@/application/debida-diligencia/dd-configuracion-service";
import { normalizarTexto } from "@/lib/shared/utils/normalizar-texto";

/** Plan de un grupo de la derivacion a Comunicaciones: casos nuevos calculados antes de escribir. */
interface DdPlanDerivacionComunicaciones {
  expediente: DdExpedienteEntity;
  nuevos: { vinculoId: string | null; nombreARevisar: string; tipo: string | null }[];
  existentes: number;
  total: number;
}

export interface DdSession {
  email: string;
  roles: string[];
  permissions: string[];
  eventoId?: string;
}

interface DdMiExpedienteResultado {
  expediente: DdExpedienteEntity | null;
  empresa: DdEmpresaResumen | null;
  estadoExterno: DdEmpresaEstadoEntity | null;
  esOtroEvento: boolean;
  requiereDeclaracionVigencia: boolean;
  puedeRegularizarDeclaracionVigencia: boolean;
  declaracionVigenciaEstado: string | null;
  /** Cerrada por SIN RESPUESTA (conclusion final de la matriz), no por un NO APTO. */
  cerradaSinRespuesta: boolean;
}

/**
 * Casos de uso del modulo Debida Diligencia.
 * Reglas separadas del resto del sistema: permisos `dd:*`, vigencia de 6 meses,
 * revision de Logistica y revision reputacional de Comunicaciones.
 */
export class DebidaDiligenciaApplicationService {
  constructor(
    private readonly repo: IDebidaDiligenciaRepository,
    private readonly authRepo: IAuthRepository,
    private readonly notificaciones: IDebidaDiligenciaNotificacionPort,
    private readonly documentoValidator: IDebidaDiligenciaDocumentoValidator,
    private readonly configuracionRepo?: IDdConfiguracionRepository,
  ) {}

  private esAdmin(session: DdSession): boolean {
    return session.roles.includes(ROLES.ADMIN);
  }

  private tienePermiso(session: DdSession, permiso: string): boolean {
    return this.esAdmin(session) || session.permissions.includes(permiso);
  }

  private exigirPermiso(session: DdSession, permiso: string): void {
    if (!this.tienePermiso(session, permiso)) {
      throw new DomainError("Sin permiso para acceder a Debida Diligencia", API_ERROR_CODES.FORBIDDEN, 403);
    }
  }

  /** La configuracion es opcional en pruebas; en produccion siempre se inyecta. */
  private async noAptoBloqueaEmpresa(): Promise<boolean> {
    if (!this.configuracionRepo) return false;
    const config = await this.configuracionRepo.obtener();
    return config?.noAptoBloqueaEmpresa !== false;
  }

  private conBloqueoNoApto(
    evaluacion: DdEvaluacionEmpresa,
    bloqueada: boolean,
  ): DdEvaluacionEmpresa {
    if (!bloqueada) return evaluacion;
    return {
      ...evaluacion,
      aptoParaContratar: false,
      mensaje: DD_MENSAJES.NO_APTO_BLOQUEA_EMPRESA,
    };
  }

  private async empresaDelUsuario(session: DdSession): Promise<string> {
    const empresaId = await this.authRepo.findEmpresaIdDeUsuario(session.email);
    if (!empresaId) {
      throw new DomainError(
        "Tu cuenta no está vinculada a una empresa. Completa tus datos de empresa en el perfil para iniciar la debida diligencia.",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    return empresaId;
  }

  private eventoRequerido(session: DdSession): string {
    if (!session.eventoId) {
      throw new DomainError("Selecciona un evento activo para continuar", API_ERROR_CODES.VALIDATION, 400);
    }
    return session.eventoId;
  }

  private async expedienteConAcceso(id: string, session: DdSession): Promise<DdExpedienteEntity> {
    const expediente = await this.repo.findExpedientePorId(id);
    if (!expediente) throw new DomainError("Expediente no encontrado", API_ERROR_CODES.NOT_FOUND, 404);

    const esStaff =
      this.tienePermiso(session, PERMISSIONS.DD_VER) ||
      this.tienePermiso(session, PERMISSIONS.DD_REVISION) ||
      this.tienePermiso(session, PERMISSIONS.DD_LEGAL) ||
      this.tienePermiso(session, PERMISSIONS.DD_REPUTACION) ||
      this.tienePermiso(session, PERMISSIONS.DD_PANEL) ||
      this.tienePermiso(session, PERMISSIONS.DD_MATRIZ) ||
      this.tienePermiso(session, PERMISSIONS.DD_INFORMES) ||
      this.tienePermiso(session, PERMISSIONS.DD_REPOSITORIO);
    if (!esStaff) {
      const empresaId = await this.empresaDelUsuario(session);
      if (empresaId !== expediente.empresaId) {
        throw new DomainError("No puedes consultar este expediente", API_ERROR_CODES.FORBIDDEN, 403);
      }
    }
    return expediente;
  }

  private async registrarHistorial(
    expedienteId: string,
    data: DdHistorialCreacion,
  ): Promise<void> {
    await this.repo.registrarHistorial(expedienteId, data);
  }

  /**
   * Historial del expediente: eventos de workflow persistidos y observaciones
   * emitidas por las areas. El cliente solo puede ver su propia empresa.
   */
  async historial(
    expedienteId: string,
    session: DdSession,
  ): Promise<{ eventos: DdHistorialEventoEntity[]; observaciones: DdObservacionEntity[] }> {
    const expediente = await this.expedienteConAcceso(expedienteId, session);
    const [eventos, observaciones] = await Promise.all([
      this.repo.listarHistorial(expediente.id),
      this.repo.listarObservaciones(expediente.id),
    ]);
    const todos = eventos.length > 0 ? eventos : this.eventosHistoricos(expediente);
    if (ddUtils.veComentarioInternoLegal(session.roles, session.permissions)) {
      return { eventos: todos, observaciones };
    }
    return {
      eventos: todos
        .filter((evento) => !DD_HISTORIAL_TIPOS_INTERNOS.includes(evento.tipo))
        .map((evento) => {
          if (!evento.metadata || !("comentarioInterno" in evento.metadata)) return evento;
          const metadata = { ...evento.metadata };
          delete metadata.comentarioInterno;
          return { ...evento, metadata };
        }),
      observaciones,
    };
  }

  /**
   * Reconstruye hitos para expedientes creados antes de existir la tabla de
   * historial. Solo se usa cuando no hay eventos persistidos, para no duplicar
   * los hitos de los flujos nuevos.
   */
  private eventosHistoricos(expediente: DdExpedienteEntity): DdHistorialEventoEntity[] {
    const eventos: DdHistorialEventoEntity[] = [];
    const push = (evento: Omit<DdHistorialEventoEntity, "id" | "metadata"> & { id: string }) => {
      eventos.push({ ...evento, metadata: { historico: true } });
    };
    const esImportado = expediente.origen === DD_ORIGENES.IMPORTADO;
    if (expediente.fechaEnvio) {
      push({
        id: "historico-envio",
        tipo: DD_HISTORIAL_TIPOS.ENVIO,
        area: null,
        estado: DD_ESTADOS.EN_REVISION,
        titulo: "Expediente enviado a revisión",
        detalle: "Registro reconstruido desde las fechas del expediente.",
        actor: expediente.creadoPor,
        createdAt: expediente.fechaEnvio,
      });
    }
    if (esImportado && expediente.fechaRevision) {
      const estadoOrigen = expediente.estadoOrigen?.trim();
      const cese = expediente.fechaVencimiento
        ? ` Fecha de cese: ${dateUtils.format(expediente.fechaVencimiento)}.`
        : "";
      push({
        id: "historico-fin-dd",
        tipo: DD_HISTORIAL_TIPOS.FIN_DD,
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        estado: expediente.estado,
        titulo: "Fin de DD",
        detalle: `${estadoOrigen ? `Resultado: ${estadoOrigen}. ` : ""}Fin de DD registrado en la fuente oficial.${cese}`,
        actor: expediente.revisadoPor ?? "SIG",
        createdAt: expediente.fechaRevision,
      });
    }
    if (expediente.fechaDerivacionLegal) {
      push({
        id: "historico-derivacion-legal",
        tipo: DD_HISTORIAL_TIPOS.DERIVACION_LEGAL,
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        estado: DD_ESTADOS.EN_LEGAL,
        titulo: "Expediente derivado a Legal",
        detalle: "Registro reconstruido desde las fechas del expediente.",
        actor: expediente.derivadoLegalPor ?? expediente.revisadoPor ?? expediente.creadoPor,
        createdAt: expediente.fechaDerivacionLegal,
      });
    }
    if (expediente.fechaLegal && expediente.decisionLegal) {
      const rechazada = expediente.decisionLegal === DD_ACCIONES_LEGAL.RECHAZAR;
      const observada = expediente.decisionLegal === DD_ACCIONES_LEGAL.OBSERVAR;
      if (!observada) {
        push({
          id: "historico-legal",
          tipo: rechazada
            ? DD_HISTORIAL_TIPOS.LEGAL_RECHAZO
            : DD_HISTORIAL_TIPOS.LEGAL_APROBACION,
          area: DD_OBSERVACION_AREAS.LEGAL,
          estado: expediente.estado,
          titulo: ddUtils.etiquetaDecisionLegal(expediente.decisionLegal, expediente.estado) ?? "Decisión de Legal",
          detalle: expediente.motivoLegal ?? "Registro reconstruido desde las fechas del expediente.",
          actor: expediente.legalRevisor ?? expediente.creadoPor,
          createdAt: expediente.fechaLegal,
        });
      }
    }
    if (expediente.fechaAprobacion && !(esImportado && expediente.fechaRevision)) {
      push({
        id: "historico-aprobacion",
        tipo: DD_HISTORIAL_TIPOS.APROBACION,
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        estado: DD_ESTADOS.APROBADA,
        titulo: "Debida diligencia aprobada",
        detalle: "Registro reconstruido desde las fechas del expediente.",
        actor: expediente.revisadoPor ?? expediente.creadoPor,
        createdAt: expediente.fechaAprobacion,
      });
    }
    if (
      expediente.fechaRechazo &&
      expediente.decisionLegal !== DD_ACCIONES_LEGAL.RECHAZAR &&
      !(esImportado && expediente.fechaRevision)
    ) {
      push({
        id: "historico-rechazo",
        tipo: DD_HISTORIAL_TIPOS.RECHAZO,
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        estado: DD_ESTADOS.RECHAZADA,
        titulo: "Debida diligencia rechazada",
        detalle: expediente.motivoRechazo ?? "Registro reconstruido desde las fechas del expediente.",
        actor: expediente.revisadoPor ?? expediente.creadoPor,
        createdAt: expediente.fechaRechazo,
      });
    }
    return eventos;
  }

  /** Expediente de la empresa del usuario para el evento activo. */
  async obtenerMiExpediente(
    session: DdSession,
    opciones: { soloEvento?: boolean } = {},
  ): Promise<DdMiExpedienteResultado> {
    this.exigirPermiso(session, PERMISSIONS.DD_FORMULARIO);
    const empresaId = await this.empresaDelUsuario(session);
    const eventoId = this.eventoRequerido(session);
    const [expedienteActivo, empresa] = await Promise.all([
      this.repo.findExpedientePorEmpresaEvento(empresaId, eventoId),
      this.repo.findEmpresaResumen(empresaId),
    ]);
    /*
     * La validez prevalece sobre el evento: si la DD activa no esta aprobada
     * o ya vencio, se busca cualquier DD aprobada vigente de la empresa.
     * En su portada no se ofrece iniciar otra mientras exista una vigente.
     */
    const activoVigente =
      expedienteActivo?.estado === DD_ESTADOS.APROBADA &&
      ddUtils.estadoVigencia(
        expedienteActivo.estado,
        expedienteActivo.fechaVencimiento,
        undefined,
        expedienteActivo.fechaAprobacion,
      ) !== DD_VIGENCIAS.VENCIDA;
    let expediente = expedienteActivo;
    let esOtroEvento = false;
    if (!opciones.soloEvento && !activoVigente) {
      const vigente = await this.repo.findExpedienteAprobadoVigentePorEmpresa(
        empresaId,
        dateUtils.now(),
      );
      if (vigente) {
        expediente = vigente;
        esOtroEvento = vigente.eventoId !== eventoId;
      }
    }
    const requiereDeclaracionVigencia = expediente
      ? ddUtils.requiereRevalidacionDeclaracion(expediente, eventoId)
      : false;
    const declaracionVigenciaEstado = expediente
      ? ddUtils.estadoDeclaracionVigencia(expediente.documentos)
      : null;
    const estadoExterno = await this.repo.findEmpresaEstado(
      empresa?.ruc ?? null,
      empresa?.razonSocial ?? null,
    );
    const puedeRegularizarDeclaracionVigencia = expediente
      ? ddUtils.puedeCargarDeclaracionVigencia(expediente, eventoId)
      : false;
    /* La conclusion de la matriz solo se consulta si el expediente esta cerrado. */
    const cerradaSinRespuesta =
      expediente?.estado === DD_ESTADOS.RECHAZADA &&
      ddUtils.cerradaSinRespuesta(expediente.estado, await this.repo.findResultadoFinalMatriz(expediente.id));
    return {
      expediente,
      empresa,
      estadoExterno,
      esOtroEvento,
      requiereDeclaracionVigencia,
      puedeRegularizarDeclaracionVigencia,
      declaracionVigenciaEstado,
      cerradaSinRespuesta,
    };
  }

  /** Historial paginado de todas las DD de la empresa del usuario. */
  async misExpedientes(
    params: Omit<DdMisExpedientesParams, "empresaId">,
    session: DdSession,
  ): Promise<DdMisExpedientesResult> {
    this.exigirPermiso(session, PERMISSIONS.DD_FORMULARIO);
    const empresaId = await this.empresaDelUsuario(session);
    return this.repo.listarMisExpedientes({
      empresaId,
      page: Math.max(1, params.page),
      perPage: Math.min(DD_PER_PAGE_MAX, Math.max(1, params.perPage)),
      search: params.search?.trim() || undefined,
      estado: params.estado,
      eventoId: params.eventoId,
    });
  }

  /**
   * Inicia una nueva DD cuando la ultima ya no admite edicion. Solo permite
   * renovar una aprobada vencida o reemplazar una rechazada.
   */
  async iniciarNueva(session: DdSession): Promise<DdExpedienteEntity> {
    this.exigirPermiso(session, PERMISSIONS.DD_FORMULARIO);
    const empresaId = await this.empresaDelUsuario(session);
    const eventoId = this.eventoRequerido(session);
    const actual = await this.repo.findExpedientePorEmpresaEvento(empresaId, eventoId);
    if (actual && ddUtils.puedeEditar(actual.estado)) return actual;

    if (actual) {
      const vencida =
        actual.estado === DD_ESTADOS.APROBADA &&
        ddUtils.estadoVigencia(
          actual.estado,
          actual.fechaVencimiento,
          undefined,
          actual.fechaAprobacion,
        ) === DD_VIGENCIAS.VENCIDA;
      if (actual.estado !== DD_ESTADOS.RECHAZADA && !vencida) {
        throw new DomainError(
          "La debida diligencia actual aún no puede renovarse.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
    }

    const codigo = await this.repo.siguienteCodigo(String(dateUtils.currentYear()));
    const expediente = await this.repo.crearExpediente({
      empresaId,
      eventoId,
      codigo,
      creadoPor: session.email,
    });
    await this.repo.registrarAuditoria(
      "iniciar-nueva",
      `debida_diligencia:${expediente.codigo}`,
      session.email,
      "El cliente inició una nueva debida diligencia",
    );
    return expediente;
  }

  /** Guarda el wizard (borrador o correccion de observaciones). */
  async guardar(dto: DdGuardarRequestDTO, session: DdSession): Promise<DdExpedienteEntity> {
    this.exigirPermiso(session, PERMISSIONS.DD_FORMULARIO);
    const empresaId = await this.empresaDelUsuario(session);
    const eventoId = this.eventoRequerido(session);

    let expediente = await this.repo.findExpedientePorEmpresaEvento(empresaId, eventoId);
    if (expediente && !ddUtils.puedeEditar(expediente.estado)) {
      const mensaje =
        expediente.estado === DD_ESTADOS.DOCUMENTACION_RECIBIDA
          ? DD_MENSAJES.EDICION_DOCUMENTACION_RECIBIDA
          : expediente.estado === DD_ESTADOS.EN_REVISION
            ? DD_MENSAJES.EDICION_EN_REVISION
            : expediente.estado === DD_ESTADOS.EN_LEGAL
              ? DD_MENSAJES.EDICION_EN_LEGAL
              : expediente.estado === DD_ESTADOS.APROBADA
                ? "La debida diligencia aprobada no se puede editar. Inicia una nueva cuando llegue a su fecha de cese."
                : "El expediente fue rechazado. Inicia una nueva debida diligencia.";
      throw new DomainError(mensaje, API_ERROR_CODES.CONFLICT, 409);
    }

    for (const beneficiario of dto.beneficiarios) {
      const tipoDocumento = normalizarTipoDocumentoVinculo(
        beneficiario.tipoVinculoPersona,
        beneficiario.tipoDocumento,
        beneficiario.nacionalidad,
      );
      const documento = beneficiario.documento.trim();
      if (
        tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.RUC &&
        !esEmpresaVinculada(beneficiario.tipoVinculoPersona)
      ) {
        throw new DomainError(
          "El RUC solo aplica a una empresa vinculada",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
      if (tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.RUC && !REGEX_RUC.test(documento)) {
        throw new DomainError(
          "El RUC de la empresa vinculada debe tener 11 dígitos",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
      if (tipoDocumento === DD_TIPOS_DOCUMENTO_VINCULO.DNI && !REGEX_DNI.test(documento)) {
        throw new DomainError(
          "El DNI del vínculo debe tener 8 dígitos",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
    }

    const data: DdGuardarData = {
      tipoRelacionComercial: dto.tipoRelacionComercial,
      tipoRelacionComercialOtro: dto.tipoRelacionComercialOtro ?? null,
      actividadEconomica: dto.actividadEconomica ?? null,
      actividadEconomicaOtro: dto.actividadEconomicaOtro ?? null,
      /* Con RUC peruano la empresa es peruana: se guarda Peru aunque llegue otro pais. */
      paisConstitucion: ddUtils.paisConstitucionGuardado(
        expediente?.empresa.ruc ?? (await this.repo.findEmpresaResumen(empresaId))?.ruc,
        dto.paisConstitucion,
      ),
      sitioWeb: dto.sitioWeb ?? null,
      emailRepresentante: dto.emailRepresentante ?? null,
      aceptaDatos: dto.aceptaDatos,
      aceptaVerificacion: dto.aceptaVerificacion,
      declaraVerdad: dto.declaraVerdad,
      representanteNombre: dto.representanteNombre ?? null,
      representanteTipoDocumento: dto.representanteTipoDocumento ?? null,
      representanteDocumento: dto.representanteDocumento ?? null,
      representanteNacionalidad: dto.representanteNacionalidad ?? null,
      beneficiarios: dto.beneficiarios.map((b, indice) => ({
        orden: indice,
        nombre: b.nombre,
        documento: b.documento,
        tipoDocumento: normalizarTipoDocumentoVinculo(
          b.tipoVinculoPersona,
          b.tipoDocumento,
          b.nacionalidad,
        ),
        nacionalidad: b.nacionalidad,
        porcentaje: b.porcentaje,
        tipoVinculoPersona: b.tipoVinculoPersona ?? null,
      })),
      documentos: dto.documentos.map((d) => ({
        tipo: d.tipo,
        nombre: d.nombre,
        url: d.url,
        estado: DD_DOCUMENTO_ESTADOS.CARGADO,
      })),
    };

    const tiposPermitidos = new Set([
      ...DD_DOCUMENTOS_REQUERIDOS.map((d) => d.tipo),
      DD_DOCUMENTOS.DECLARACION_VIGENCIA,
      DD_DOCUMENTOS.ADICIONAL,
    ]);
    for (const documento of data.documentos) {
      if (!tiposPermitidos.has(documento.tipo)) {
        throw new DomainError("Tipo de documento inválido", API_ERROR_CODES.VALIDATION, 400);
      }
    }
    await Promise.all(
      data.documentos.map((documento) =>
        this.documentoValidator.validarDocumento({
          url: documento.url,
          nombre: documento.nombre,
          tipo: documento.tipo,
        }),
      ),
    );

    if (expediente?.estado === DD_ESTADOS.OBSERVADA) {
      const expedienteActual = expediente;
      const observaciones = await this.repo.listarObservaciones(expedienteActual.id);
      const tiposEditables = new Set([
        ...expedienteActual.documentos
          .filter((documento) => documento.estado === DD_DOCUMENTO_ESTADOS.OBSERVADO)
          .map((documento) => documento.tipo),
        ...observaciones
          .filter((observacion) => {
            if (observacion.estado !== DD_OBSERVACION_ESTADOS.ABIERTA || !observacion.documentoTipo) return false;
            const documento = expedienteActual.documentos.find((item) => item.tipo === observacion.documentoTipo);
            return documento?.estado !== DD_DOCUMENTO_ESTADOS.APROBADO;
          })
          .map((observacion) => observacion.documentoTipo as DdDocumentoTipo),
      ]);
      for (const documento of data.documentos) {
        const actual = expedienteActual.documentos.find((item) => item.tipo === documento.tipo);
        if (actual && actual.url !== documento.url && !tiposEditables.has(documento.tipo)) {
          throw new DomainError(
            `El documento "${actual.nombre}" ya fue aprobado y no se puede reemplazar.`,
            API_ERROR_CODES.CONFLICT,
            409,
          );
        }
      }
    }

    if (!expediente) {
      const anio = String(dateUtils.currentYear());
      const codigo = await this.repo.siguienteCodigo(anio);
      expediente = await this.repo.crearExpediente({
        empresaId,
        eventoId,
        codigo,
        creadoPor: session.email,
      });
    }

    const actualizado = await this.repo.guardarFormulario(expediente.id, data, session.email);
    await this.repo.registrarAuditoria(
      "guardar",
      `debida_diligencia:${expediente.codigo}`,
      session.email,
      "Se guardó el formulario de debida diligencia",
    );
    return actualizado;
  }

  /**
   * Envia el expediente a revision (o lo reenvia tras subsanar observaciones). Si Legal indico
   * "Requiere DD reforzada", el cliente responde con un comentario obligatorio y vuelve a Legal.
   */
  async enviar(
    session: DdSession,
    datos: { respuestaLegal?: string | null } = {},
  ): Promise<DdExpedienteEntity> {
    this.exigirPermiso(session, PERMISSIONS.DD_FORMULARIO);
    const empresaId = await this.empresaDelUsuario(session);
    const eventoId = this.eventoRequerido(session);
    const expediente = await this.repo.findExpedientePorEmpresaEvento(empresaId, eventoId);
    if (!expediente) throw new DomainError("Primero completa el formulario", API_ERROR_CODES.NOT_FOUND, 404);
    if (!ddUtils.puedeEditar(expediente.estado)) {
      throw new DomainError("El expediente ya fue enviado a revisión", API_ERROR_CODES.CONFLICT, 409);
    }

    const errores = ddUtils.erroresDeEnvio(expediente);
    if (errores.length > 0) {
      throw new DomainError(errores.join(" "), API_ERROR_CODES.VALIDATION, 400);
    }
    const faltantes = ddUtils.documentosFaltantes(expediente.documentos);
    if (faltantes.length > 0) {
      throw new DomainError("Faltan documentos obligatorios", API_ERROR_CODES.VALIDATION, 400);
    }
    const requiereDeclaracionVigencia =
      await this.repo.tieneExpedienteImportadoAprobadoVigente(empresaId, dateUtils.now());
    if (
      requiereDeclaracionVigencia &&
      !expediente.documentos.some(
        (documento) =>
          documento.tipo === DD_DOCUMENTOS.DECLARACION_VIGENCIA &&
          documento.estado !== DD_DOCUMENTO_ESTADOS.PENDIENTE,
      )
    ) {
      throw new DomainError(
        DD_MENSAJES.DECLARACION_VIGENCIA_OBLIGATORIA,
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const observaciones = await this.repo.listarObservaciones(expediente.id);
    /*
     * Marcador exclusivo del nuevo flujo de observacion legal. No inferir por
     * `area = legal`: las derivaciones historicas de Logistica tambien crean
     * observaciones de area legal y no deben cambiar el retorno a Logistica.
     */
    const volveraLegal = expediente.decisionLegal === DD_ACCIONES_LEGAL.OBSERVAR;
    const respuestaLegal = volveraLegal ? datos.respuestaLegal?.trim() || null : null;
    if (volveraLegal && !respuestaLegal) {
      throw new DomainError(DD_MENSAJES.LEGAL_RESPUESTA_OBLIGATORIA, API_ERROR_CODES.VALIDATION, 400);
    }
    const requiereDocumentoAdicional = observaciones.some(
      (observacion) =>
        observacion.estado === DD_OBSERVACION_ESTADOS.ABIERTA &&
        observacion.documentoTipo === DD_DOCUMENTOS.ADICIONAL,
    );
    if (
      requiereDocumentoAdicional &&
      !expediente.documentos.some(
        (documento) => documento.tipo === DD_DOCUMENTOS.ADICIONAL && documento.estado !== DD_DOCUMENTO_ESTADOS.PENDIENTE,
      )
    ) {
      throw new DomainError(
        "Debe adjuntar el documento adicional solicitado por el revisor",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }

    await Promise.all(
      expediente.documentos.map((documento) =>
        this.documentoValidator.validarDocumento({
          url: documento.url,
          nombre: documento.nombre,
          tipo: documento.tipo,
        }),
      ),
    );
    await this.repo.resolverObservaciones(expediente.id);
    /* Orden lineal: borrador -> documentacion recibida -> en revision -> resultado.
     * Solo el primer envio queda en "Documentacion recibida"; la subsanacion vuelve a "En revision". */
    const esPrimerEnvio = !volveraLegal && expediente.estado !== DD_ESTADOS.OBSERVADA;
    const actualizado = await this.repo.actualizarEstado(expediente.id, {
      estado: volveraLegal
        ? DD_ESTADOS.EN_LEGAL
        : esPrimerEnvio
          ? DD_ESTADOS.DOCUMENTACION_RECIBIDA
          : DD_ESTADOS.EN_REVISION,
      fechaEnvio: dateUtils.now(),
      ...(respuestaLegal ? { respuestaLegalCliente: respuestaLegal, fechaRespuestaLegal: dateUtils.now() } : {}),
      actualizadoPor: session.email,
    });
    await this.repo.registrarAuditoria(
      "enviar",
      `debida_diligencia:${actualizado.codigo}`,
      session.email,
      volveraLegal
        ? "El cliente respondió a Requiere DD reforzada y el expediente volvió a revisión legal"
        : esPrimerEnvio
          ? "El cliente envió la debida diligencia (documentación recibida)"
          : "El cliente reenvió la debida diligencia a revisión",
    );

    const observacionesAbiertas = observaciones.filter(
      (observacion) => observacion.estado === DD_OBSERVACION_ESTADOS.ABIERTA,
    ).length;
    const esReenvio = volveraLegal || observacionesAbiertas > 0;
    await this.registrarHistorial(actualizado.id, {
      tipo: volveraLegal
        ? DD_HISTORIAL_TIPOS.RESPUESTA_LEGAL
        : esReenvio
          ? DD_HISTORIAL_TIPOS.REENVIO
          : DD_HISTORIAL_TIPOS.ENVIO,
      estado: actualizado.estado,
      titulo: volveraLegal
        ? "Respuesta enviada a Legal"
        : esReenvio
          ? "Expediente reenviado a Logística"
          : esPrimerEnvio
            ? "Documentación recibida"
            : "Expediente enviado a revisión",
      detalle: volveraLegal
        ? (respuestaLegal ?? "El cliente respondió a Legal.")
        : esReenvio
          ? `El cliente respondió ${observacionesAbiertas} observación(es) y solicitó una nueva revisión.`
          : esPrimerEnvio
            ? "El cliente completó el formulario y lo envió. Queda pendiente de que SIG inicie la revisión."
            : "El cliente completó el formulario y lo envió para revisión.",
      actor: session.email,
      metadata: {
        observacionesRespondidas: observacionesAbiertas,
        reenvioLegal: volveraLegal,
        ...(respuestaLegal ? { respuestaLegal } : {}),
      },
    });

    if (volveraLegal) {
      await this.notificaciones.notificarLegal({
        codigo: actualizado.codigo,
        razonSocial: actualizado.empresa.razonSocial,
        motivo: respuestaLegal,
        reenvio: true,
      });
    } else if (esReenvio) {
      await this.notificaciones.notificarReenvioLogistica({
        codigo: actualizado.codigo,
        razonSocial: actualizado.empresa.razonSocial,
        observacionesRespondidas: observacionesAbiertas,
      });
    }

    const destino =
      actualizado.emailRepresentante ??
      actualizado.empresa.representanteCorreo ??
      actualizado.empresa.emailContacto;
    if (destino) {
      await this.notificaciones.expedienteRecibido({
        to: destino,
        codigo: actualizado.codigo,
        razonSocial: actualizado.empresa.razonSocial,
        etapa: volveraLegal
          ? DD_ETAPAS_ENVIO.LEGAL
          : esPrimerEnvio
            ? DD_ETAPAS_ENVIO.RECIBIDA
            : DD_ETAPAS_ENVIO.REVISION,
      });
    }
    return actualizado;
  }

  /** Bandeja paginada de Logistica. */
  async bandeja(
    params: Omit<DdBandejaParams, "eventoId"> & { eventoId?: string },
    session: DdSession,
  ): Promise<DdBandejaResult> {
    this.exigirPermiso(session, PERMISSIONS.DD_REVISION);
    const eventoId =
      params.eventoId === DD_EVENTO_TODOS
        ? undefined
        : params.eventoId ?? this.eventoRequerido(session);
    return this.repo.listarBandeja({
      eventoId,
      eventoActivoId: this.eventoRequerido(session),
      page: Math.max(1, params.page),
      perPage: Math.min(DD_PER_PAGE_MAX, Math.max(1, params.perPage)),
      search: params.search?.trim() || undefined,
      estado: params.estado,
      origen: params.origen,
      vinculo: params.vinculo,
      documentos: params.documentos,
      reputacion: params.reputacion,
      asignacion: params.asignacion,
      solicitudes: params.solicitudes,
      multiples: params.multiples,
      orden: params.orden,
    });
  }

  /** Bandeja de expedientes derivados a Legal. */
  async bandejaLegal(
    params: Omit<DdBandejaParams, "eventoId" | "estado">,
    session: DdSession,
  ): Promise<DdBandejaResult> {
    this.exigirPermiso(session, PERMISSIONS.DD_LEGAL);
    const eventoId = this.eventoRequerido(session);
    return this.repo.listarBandeja({
      eventoId,
      eventoActivoId: this.eventoRequerido(session),
      page: Math.max(1, params.page),
      perPage: Math.min(DD_PER_PAGE_MAX, Math.max(1, params.perPage)),
      search: params.search?.trim() || undefined,
      estado: DD_FILTRO_LEGAL_SEGUIMIENTO,
      origen: params.origen,
      vinculo: params.vinculo,
      documentos: params.documentos,
      reputacion: params.reputacion,
      asignacion: params.asignacion,
      solicitudes: params.solicitudes,
      orden: params.orden,
    });
  }

  /** Clientes con evaluacion de DD, resultado institucional y vigencia. */
  async clientes(
    params: Omit<DdClientesParams, "eventoId">,
    session: DdSession,
  ): Promise<DdClientesResult> {
    this.exigirPermiso(session, PERMISSIONS.DD_VER);
    const eventoId = this.eventoRequerido(session);
    const resultado = await this.repo.listarClientes({
      eventoId,
      page: Math.max(1, params.page),
      perPage: Math.min(DD_PER_PAGE_MAX, Math.max(1, params.perPage)),
      search: params.search?.trim() || undefined,
      ruc: params.ruc?.trim() || undefined,
      estado: params.estado,
      resultado: params.resultado,
      estadoEvaluacion: params.estadoEvaluacion,
    });

    return {
      ...resultado,
      data: resultado.data.map((expediente) => {
        const observacionesAbiertas = expediente.observaciones.filter((observacion) => {
          if (observacion.estado !== DD_OBSERVACION_ESTADOS.ABIERTA) return false;
          if (!observacion.documentoTipo) return true;
          const documento = expediente.documentos.find(
            (item) => item.tipo === observacion.documentoTipo,
          );
          return documento?.estado !== DD_DOCUMENTO_ESTADOS.APROBADO;
        }).length;
        const resultadoEvaluacion = ddUtils.resultadoEvaluacion(
          expediente.estado,
          observacionesAbiertas,
        );
        const estadoEvaluacion = ddUtils.estadoEvaluacion(
          expediente.estado,
          expediente.fechaVencimiento,
          undefined,
          expediente.fechaAprobacion,
        );
        return {
          expediente,
          resultado: resultadoEvaluacion,
          estadoEvaluacion,
          vigente: estadoEvaluacion === DD_ESTADOS_EVALUACION.VIGENTE,
          diasVigenciaRestantes: ddUtils.diasVigenciaRestantes(
            expediente.estado,
            expediente.fechaVencimiento,
            undefined,
            expediente.fechaAprobacion,
          ),
          aptoParaContratar: ddUtils.aptoParaContratar(
            resultadoEvaluacion,
            estadoEvaluacion,
            expediente.declaraVerdad,
            expediente.origen === DD_ORIGENES.IMPORTADO,
          ),
          alcance: ddUtils.alcanceResultado(resultadoEvaluacion),
          observacionesAbiertas,
        };
      }),
    };
  }

  /**
   * Evaluacion de DD de la empresa vinculada a la cuenta de una solicitud.
   * La usan las revisiones de Solicitudes para bloquear el flujo cuando la
   * empresa no tiene una DD APTA y vigente.
   */
  async evaluacionDeUsuario(
    email: string | null,
    eventoId: string,
    razonSocial?: string | null,
  ): Promise<DdEvaluacionEmpresa> {
    const empresaId =
      (email ? await this.authRepo.findEmpresaIdDeUsuario(email) : null) ??
      (razonSocial ? await this.repo.findEmpresaIdPorRazonSocial(razonSocial) : null);

    const [actual, empresa] = empresaId
      ? await Promise.all([
          this.repo.findExpedientePorEmpresaEvento(empresaId, eventoId),
          this.repo.findEmpresaResumen(empresaId),
        ])
      : [null, null];

    const bloqueada =
      empresaId && (await this.noAptoBloqueaEmpresa())
        ? await this.repo.tieneVinculoNoApto(empresaId)
        : false;

    const actualVigente =
      actual?.estado === DD_ESTADOS.APROBADA &&
      ddUtils.estadoVigencia(
        actual.estado,
        actual.fechaVencimiento,
        undefined,
        actual.fechaAprobacion,
      ) !== DD_VIGENCIAS.VENCIDA;
    /* La validez de otro evento tambien aplica; el evento solo define el contexto. */
    const vigenteEvento = actualVigente || !empresaId
      ? null
      : await this.repo.findExpedienteAprobadoVigentePorEmpresaEvento(
          empresaId,
          eventoId,
          dateUtils.now(),
        );
    const vigente = actualVigente || vigenteEvento || !empresaId
      ? vigenteEvento
      : await this.repo.findExpedienteAprobadoVigentePorEmpresa(empresaId, dateUtils.now());
    const expediente = actualVigente ? actual : vigente ?? actual;
    const declaracionVigenciaEstado = expediente
      ? ddUtils.estadoDeclaracionVigencia(expediente.documentos)
      : null;
    const requiereDeclaracionVigencia = expediente
      ? ddUtils.requiereRevalidacionDeclaracion(expediente, eventoId)
      : false;
    const interna = this.evaluacionDeEmpresa(expediente, empresa, eventoId);
    if (requiereDeclaracionVigencia) {
      const mensaje =
        declaracionVigenciaEstado === DD_DOCUMENTO_ESTADOS.OBSERVADO
          ? "La Declaración jurada de vigencia de información está observada. La solicitud no puede revisarse hasta que sea corregida y aprobada."
          : declaracionVigenciaEstado === DD_DOCUMENTO_ESTADOS.CARGADO
            ? "La Declaración jurada de vigencia de información está pendiente de validación. La solicitud no puede revisarse hasta que sea aprobada."
            : "La empresa tiene una DD APTA y vigente, pero le falta la Declaración jurada de vigencia de información. La solicitud no puede revisarse hasta que sea cargada y aprobada.";
      return this.conBloqueoNoApto({
        ...interna,
        vigente: true,
        aptoParaContratar: false,
        requiereDeclaracionVigencia: true,
        declaracionVigenciaEstado,
        mensaje,
      }, bloqueada);
    }
    if (interna.aptoParaContratar) {
      return this.conBloqueoNoApto(interna, bloqueada);
    }

    const externa = await this.repo.findEmpresaEstado(
      empresa?.ruc ?? null,
      razonSocial ?? empresa?.razonSocial ?? null,
    );
    if (!externa) return this.conBloqueoNoApto(interna, bloqueada);
    /*
     * Si existe un registro externo, su mensaje es el que necesita ver el revisor
     * (declaracion faltante, vencida, no apta), aunque no sea apto.
     */
    return this.conBloqueoNoApto(this.evaluacionDeEmpresaExterna(externa, empresa), bloqueada);
  }

  /** Evaluacion de la DD manual/externa: cuenta como aprobada si esta APTA y vigente. */
  private evaluacionDeEmpresaExterna(
    estado: DdEmpresaEstadoEntity | null,
    empresa: DdEmpresaResumen | null,
  ): DdEvaluacionEmpresa {
    if (!estado) return this.evaluacionDeEmpresa(null, empresa);

    const fechaAprobacion = estado.fechaAprobacion ?? estado.fechaRevision;
    const fechaVencimiento =
      estado.fechaVencimiento ??
      (fechaAprobacion ? ddUtils.sumarMeses(fechaAprobacion) : null);
    const estadoEvaluacion = ddUtils.estadoEvaluacionExterna(
      estado.resultado,
      fechaVencimiento,
    );
    const vigente = estadoEvaluacion === DD_ESTADOS_EVALUACION.VIGENTE;
    const resultadoApto =
      estado.resultado === DD_RESULTADOS.APTO ||
      estado.resultado === DD_RESULTADOS.APTO_CON_OBSERVACIONES;
    const declaracion = estado.declaracionVigenciaEstado ?? null;
    /* null = dato legacy sin columna de declaracion; no se bloquea por si solo. */
    const declaracionValida =
      declaracion === null ||
      declaracion === DD_DECLARACION_VIGENCIA_ESTADOS.NO_CORRESPONDE ||
      declaracion === DD_DECLARACION_VIGENCIA_ESTADOS.APROBADO;
    const requiereDeclaracionVigencia = resultadoApto && !declaracionValida;
    const aptoParaContratar = vigente && resultadoApto && declaracionValida;
    const mensaje = aptoParaContratar
      ? null
      : estado.resultado === DD_RESULTADOS.NO_APTO
        ? "La empresa no es APTA segun el registro externo de Debida Diligencia."
        : !vigente
          ? "La Debida Diligencia de la empresa esta vencida o no tiene fecha de aprobacion vigente."
          : declaracion === DD_DECLARACION_VIGENCIA_ESTADOS.NO_ENVIO
            ? "La empresa tiene una DD APTA y vigente, pero le falta la Declaracion jurada de vigencia de informacion."
            : declaracion === DD_DECLARACION_VIGENCIA_ESTADOS.OBSERVADO
              ? "La Declaracion jurada de vigencia de informacion esta observada."
              : declaracion === DD_DECLARACION_VIGENCIA_ESTADOS.CARGADO ||
                  declaracion === DD_DECLARACION_VIGENCIA_ESTADOS.PENDIENTE
                ? "La Declaracion jurada de vigencia de informacion esta pendiente de validacion."
                : "La empresa aun no cuenta con una Debida Diligencia APTA y vigente en el registro externo.";

    return {
      empresa,
      expediente: null,
      resultado: estado.resultado,
      estadoEvaluacion,
      vigente,
      aptoParaContratar,
      requiereDeclaracionVigencia,
      declaracionVigenciaEstado: declaracion,
      observacionesAbiertas: 0,
      mensaje,
    };
  }

  /** Calcula el resultado institucional de una empresa a partir de su expediente. */
  private evaluacionDeEmpresa(
    expediente: DdExpedienteEntity | null,
    empresa: DdEmpresaResumen | null,
    eventoActivoId?: string,
  ): DdEvaluacionEmpresa {
    if (!expediente) {
      return {
        empresa,
        expediente: null,
        resultado: DD_RESULTADOS.PENDIENTE,
        estadoEvaluacion: null,
        vigente: false,
        aptoParaContratar: false,
        requiereDeclaracionVigencia: false,
        declaracionVigenciaEstado: null,
        observacionesAbiertas: 0,
        mensaje:
          "La empresa no ha pasado por Debida Diligencia. La solicitud no puede revisarse hasta que cuente con una DD APTA y vigente.",
      };
    }

    const observacionesAbiertas = expediente.observaciones.filter((observacion) => {
      if (observacion.estado !== DD_OBSERVACION_ESTADOS.ABIERTA) return false;
      if (!observacion.documentoTipo) return true;
      const documento = expediente.documentos.find((item) => item.tipo === observacion.documentoTipo);
      return documento?.estado !== DD_DOCUMENTO_ESTADOS.APROBADO;
    }).length;
    const resultado = ddUtils.resultadoEvaluacion(expediente.estado, observacionesAbiertas);
    const estadoEvaluacion = ddUtils.estadoEvaluacion(
      expediente.estado,
      expediente.fechaVencimiento,
      undefined,
      expediente.fechaAprobacion,
    );
    const vigente = estadoEvaluacion === DD_ESTADOS_EVALUACION.VIGENTE;
    const declaracionVigenciaEstado = ddUtils.estadoDeclaracionVigencia(expediente.documentos);
    const requiereDeclaracionVigencia = ddUtils.requiereRevalidacionDeclaracion(
      expediente,
      eventoActivoId,
    );
    const aptoParaContratar =
      !requiereDeclaracionVigencia &&
      ddUtils.aptoParaContratar(
        resultado,
        estadoEvaluacion,
        expediente.declaraVerdad,
        expediente.origen === DD_ORIGENES.IMPORTADO,
      );

    let mensaje: string | null = null;
    if (!aptoParaContratar) {
      if (requiereDeclaracionVigencia) {
        mensaje =
          declaracionVigenciaEstado === DD_DOCUMENTO_ESTADOS.OBSERVADO
            ? "La Declaración jurada de vigencia de información está observada. La solicitud no puede revisarse hasta que sea corregida y aprobada."
            : declaracionVigenciaEstado === DD_DOCUMENTO_ESTADOS.CARGADO
              ? "La Declaración jurada de vigencia de información está pendiente de validación. La solicitud no puede revisarse hasta que sea aprobada."
              : "La empresa tiene una DD APTA y vigente, pero le falta la Declaración jurada de vigencia de información. La solicitud no puede revisarse hasta que sea cargada y aprobada.";
      } else if (expediente.estado === DD_ESTADOS.RECHAZADA) {
        mensaje =
          "La Debida Diligencia de la empresa fue rechazada. La solicitud no puede revisarse hasta que cuente con una DD APTA y vigente.";
      } else if (expediente.estado === DD_ESTADOS.APROBADA) {
        mensaje =
          "La Debida Diligencia de la empresa está vencida o no tiene la declaración de veracidad vigente. La solicitud no puede revisarse hasta que cuente con una DD APTA y vigente.";
      } else if (expediente.estado === DD_ESTADOS.OBSERVADA) {
        mensaje =
          "La Debida Diligencia de la empresa está observada. La solicitud no puede revisarse hasta que cuente con una DD APTA y vigente.";
      } else {
        mensaje =
          "La Debida Diligencia de la empresa aún está en proceso. La solicitud no puede revisarse hasta que cuente con una DD APTA y vigente.";
      }
    }

    return {
      empresa,
      expediente,
      resultado,
      estadoEvaluacion,
      vigente,
      aptoParaContratar,
      requiereDeclaracionVigencia,
      declaracionVigenciaEstado,
      observacionesAbiertas,
      mensaje,
    };
  }

  /** Lista consolidada de empresas y su estado externo de DD. */
  async empresas(
    params: Omit<DdEmpresasParams, "page" | "perPage"> & { page: number; perPage: number },
    session: DdSession,
  ): Promise<DdEmpresasResult> {
    this.exigirPermiso(session, PERMISSIONS.DD_VER);
    const resultado = await this.repo.listarEmpresasEstados({
      ...params,
      page: Math.max(1, params.page),
      perPage: Math.min(DD_PER_PAGE_MAX, Math.max(1, params.perPage)),
    });
    const ahora = dateUtils.now();
    const config = this.configuracionRepo ? await this.configuracionRepo.obtener() : null;
    const bloqueoActivo = this.configuracionRepo
      ? config?.noAptoBloqueaEmpresa !== false
      : false;
    const bloqueadas = new Set<string>();
    if (bloqueoActivo) {
      await Promise.all(
        resultado.data.map(async (empresa) => {
          if (await this.repo.tieneVinculoNoAptoPorDocumento(empresa.documento)) {
            bloqueadas.add(empresa.documento);
          }
        }),
      );
    }

    return {
      ...resultado,
      data: resultado.data.map((empresa) => {
        const bloqueada = bloqueadas.has(empresa.documento);
        const fechaAprobacion = empresa.fechaAprobacion ?? empresa.fechaRevision;
        const fechaVencimiento =
          empresa.fechaVencimiento ??
          (fechaAprobacion ? ddUtils.sumarMeses(fechaAprobacion) : null);
        const estadoEvaluacion = ddUtils.estadoEvaluacionExterna(
          empresa.resultado,
          fechaVencimiento,
          ahora,
        );
        const vigente = estadoEvaluacion === DD_ESTADOS_EVALUACION.VIGENTE;
        const declaracionValida =
          empresa.declaracionVigenciaEstado === null ||
          empresa.declaracionVigenciaEstado === DD_DECLARACION_VIGENCIA_ESTADOS.NO_CORRESPONDE ||
          empresa.declaracionVigenciaEstado === DD_DECLARACION_VIGENCIA_ESTADOS.APROBADO;
        const puedeAvanzar =
          vigente &&
          declaracionValida &&
          (empresa.resultado === DD_RESULTADOS.APTO ||
            empresa.resultado === DD_RESULTADOS.APTO_CON_OBSERVACIONES);
        const mensaje = bloqueada
          ? DD_MENSAJES.NO_APTO_BLOQUEA_EMPRESA
          : empresa.resultado === DD_RESULTADOS.NO_APTO
            ? "No habilitada para establecer vínculos con el IIMP."
            : empresa.resultado === DD_RESULTADOS.PENDIENTE
              ? "Debida diligencia pendiente de validación."
              : estadoEvaluacion === DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION
                ? "La evaluación requiere una nueva evaluación."
                : !declaracionValida
                  ? "La Declaración jurada de vigencia de información está pendiente u observada."
                  : empresa.resultado === DD_RESULTADOS.APTO_CON_OBSERVACIONES
                    ? "Apta con observaciones para el vínculo evaluado."
                    : "Debida diligencia vigente.";

        return {
          empresa: { ...empresa, fechaVencimiento },
          estadoEvaluacion,
          vigente,
          diasVigenciaRestantes: fechaVencimiento
            ? Math.max(0, dateUtils.diffInDays(ahora, fechaVencimiento) ?? 0)
            : null,
          puedeReservar: empresa.resultado !== DD_RESULTADOS.NO_APTO && !bloqueada,
          puedeAvanzar: puedeAvanzar && !bloqueada,
          mensaje,
        };
      }),
    };
  }

  /**
   * Importa resultados manuales directamente a la DD interna.
   * Solo crea expedientes que aun no existen: un expediente iniciado por el
   * cliente nunca se actualiza desde la carga masiva.
   */
  async importarExpedientes(
    rows: Array<{
      empresaId: string;
      documento: string;
      razonSocial: string;
      estadoOrigen: string;
      resultado: string;
      motivoEvaluacion: string | null;
      eventoProyecto: string | null;
      fechaIngreso: Date | null;
      fechaRevision: Date | null;
      fechaVencimiento: Date | null;
    }>,
    meta: { archivo: string; hash: string; total: number; omitidos: number; errores: unknown },
    session: DdSession,
    eventoDestinoId?: string,
    catalogoEventos: DdEventoImportacionCatalogo[] = [],
  ): Promise<{ importados: number; actualizados: number; omitidos: number; loteId: string }> {
    this.exigirPermiso(session, PERMISSIONS.DD_VER);
    const eventoId = eventoDestinoId ?? this.eventoRequerido(session);
    const loteId = await this.repo.crearImportacion({
      archivo: meta.archivo,
      hash: meta.hash,
      eventoId,
      usuario: session.email,
      total: meta.total,
      omitidos: meta.omitidos,
      errores: meta.errores,
    });

    let importados = 0;
    let omitidos = 0;
    const anio = String(dateUtils.currentYear());
    const eventosResueltos = new Map<string, string>();
    const eventoFallback = eventoDestinoId ?? eventoId;

    for (const row of rows) {
      const eventoIdFila = await this.resolverEventoImportacion(
        row.eventoProyecto,
        row.fechaIngreso ?? row.fechaRevision,
        eventoFallback,
        eventosResueltos,
        catalogoEventos,
      );
      const existente = await this.repo.findExpedientePorEmpresaEvento(row.empresaId, eventoIdFila);
      if (existente) {
        omitidos += 1;
        continue;
      }
      const estado = this.estadoDesdeImportacion(row.resultado, row.estadoOrigen);
      const codigo = await this.repo.siguienteCodigo(anio);
      await this.repo.importarExpediente({
        empresaId: row.empresaId,
        eventoId: eventoIdFila,
        codigo,
        estado,
        estadoOrigen: row.estadoOrigen,
        eventoProyecto: row.eventoProyecto,
        motivoImportacion: row.motivoEvaluacion,
        importacionId: loteId,
        creadoPor: session.email,
        actualizadoPor: session.email,
        fechaEnvio: row.fechaIngreso,
        fechaRevision: row.fechaRevision,
        /* La aprobacion se registra cuando la DD figura APTA en la fuente. */
        fechaAprobacion: estado === DD_ESTADOS.APROBADA ? row.fechaRevision : null,
        fechaVencimiento: row.fechaVencimiento,
        fechaRechazo: estado === DD_ESTADOS.RECHAZADA ? (row.fechaRevision ?? row.fechaIngreso) : null,
      });
      importados += 1;
    }

    await this.repo.cerrarImportacion(loteId, importados, 0, omitidos + meta.omitidos);
    return { importados, actualizados: 0, omitidos, loteId };
  }

  /**
   * Resuelve la version de evento de una fila del CSV con el catalogo real de
   * eventos: primero por rango de fechas, luego por año y finalmente por la
   * version mas reciente de la familia. Siempre termina usando el id local del
   * evento, nunca un nombre o codigo como identificador persistido.
   */
  private async resolverEventoImportacion(
    eventoProyecto: string | null,
    fechaReferencia: Date | null,
    eventoFallback: string,
    cache: Map<string, string>,
    catalogo: DdEventoImportacionCatalogo[],
  ): Promise<string> {
    const normalizado = (eventoProyecto ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toUpperCase();
    const tipoEvento = Object.entries(DD_IMPORT_EVENTO_TIPOS).find(([prefijo]) =>
      normalizado.startsWith(prefijo),
    )?.[1];
    if (!tipoEvento) return eventoFallback;

    const candidatos = catalogo.filter((evento) => evento.tipoEvento === tipoEvento);
    if (candidatos.length === 0) return eventoFallback;

    const anioReferencia = fechaReferencia?.getFullYear();
    const porFecha = fechaReferencia
      ? candidatos.find(
          (evento) =>
            evento.fechaInicio &&
            evento.fechaFin &&
            fechaReferencia >= evento.fechaInicio &&
            fechaReferencia <= evento.fechaFin,
        )
      : undefined;
    const porAnio = anioReferencia
      ? candidatos.find((evento) => evento.anio === String(anioReferencia))
      : undefined;
    const elegido =
      porFecha ??
      porAnio ??
      [...candidatos].sort((a, b) => b.anio.localeCompare(a.anio))[0];
    if (!elegido) return eventoFallback;

    const clave = `${elegido.tipoEvento}:${elegido.codigoEvento}`;
    const existente = cache.get(clave);
    if (existente) return existente;

    const evento = await this.authRepo.findOrCreateEvento(
      elegido.tipoEvento,
      elegido.codigoEvento,
    );
    await this.authRepo
      .renombrarEvento(evento.id, elegido.nombre, elegido.anio)
      .catch(() => undefined);
    cache.set(clave, evento.id);
    return evento.id;
  }

  private estadoDesdeImportacion(resultado: string, estadoOrigen: string): string {
    if (resultado === DD_RESULTADOS.APTO || resultado === DD_RESULTADOS.APTO_CON_OBSERVACIONES) {
      return DD_ESTADOS.APROBADA;
    }
    if (resultado === DD_RESULTADOS.NO_APTO) return DD_ESTADOS.RECHAZADA;
    const origen = estadoOrigen.trim().toUpperCase();
    if (origen.includes("OBSERV")) return DD_ESTADOS.OBSERVADA;
    if (origen.includes("REVIS") || origen.includes("PROCESO")) return DD_ESTADOS.EN_REVISION;
    return DD_ESTADOS.PENDIENTE;
  }

  /** Detalle de un expediente (staff o empresa duena). */
  async detalle(id: string, session: DdSession): Promise<DdExpedienteEntity> {
    return this.expedienteConAcceso(id, session);
  }

  /**
   * Regulariza una DD aprobada de otro evento adjuntando la declaracion de
   * vigencia, sin modificar su estado ni su vigencia.
   */
  async regularizarDeclaracionVigencia(
    dto: DdRegularizarVigenciaRequestDTO,
    session: DdSession,
  ): Promise<DdExpedienteEntity> {
    this.exigirPermiso(session, PERMISSIONS.DD_FORMULARIO);
    const empresaId = await this.empresaDelUsuario(session);
    const expediente = await this.repo.findExpedientePorId(dto.expedienteId);
    if (!expediente) {
      throw new DomainError("Expediente no encontrado", API_ERROR_CODES.NOT_FOUND, 404);
    }
    if (expediente.empresaId !== empresaId) {
      throw new DomainError("No puedes modificar este expediente", API_ERROR_CODES.FORBIDDEN, 403);
    }
    if (expediente.estado !== DD_ESTADOS.APROBADA) {
      throw new DomainError(
        "Solo se regulariza una DD aprobada",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (expediente.eventoId === this.eventoRequerido(session)) {
      throw new DomainError(
        "Esta DD pertenece al evento activo; no requiere revalidación de vigencia.",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (expediente.origen !== DD_ORIGENES.IMPORTADO) {
      throw new DomainError(
        "Solo las DD importadas de otro evento requieren declaración de vigencia",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (
      ddUtils.estadoVigencia(
        expediente.estado,
        expediente.fechaVencimiento,
        undefined,
        expediente.fechaAprobacion,
      ) === DD_VIGENCIAS.VENCIDA
    ) {
      throw new DomainError("La DD ya no está vigente", API_ERROR_CODES.CONFLICT, 409);
    }
    const declaracion = expediente.documentos.find(
      (documento) => documento.tipo === DD_DOCUMENTOS.DECLARACION_VIGENCIA,
    );
    if (declaracion && declaracion.estado !== DD_DOCUMENTO_ESTADOS.OBSERVADO) {
      throw new DomainError(
        "La declaración de vigencia ya está cargada",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }

    await this.documentoValidator.validarDocumento({
      url: dto.url,
      nombre: dto.nombre,
      tipo: DD_DOCUMENTOS.DECLARACION_VIGENCIA,
    });

    const data: DdGuardarData = {
      tipoRelacionComercial: expediente.tipoRelacionComercial,
      tipoRelacionComercialOtro: expediente.tipoRelacionComercialOtro,
      actividadEconomica: expediente.actividadEconomica,
      actividadEconomicaOtro: expediente.actividadEconomicaOtro,
      paisConstitucion: expediente.paisConstitucion,
      sitioWeb: expediente.sitioWeb,
      emailRepresentante: expediente.emailRepresentante,
      aceptaDatos: expediente.aceptaDatos,
      aceptaVerificacion: expediente.aceptaVerificacion,
      declaraVerdad: expediente.declaraVerdad,
      representanteNombre: expediente.representanteNombre,
      representanteTipoDocumento: expediente.representanteTipoDocumento,
      representanteDocumento: expediente.representanteDocumento,
      representanteNacionalidad: expediente.representanteNacionalidad,
      beneficiarios: expediente.beneficiarios.map((beneficiario, orden) => ({
        orden,
        nombre: beneficiario.nombre,
        documento: beneficiario.documento,
        tipoDocumento: normalizarTipoDocumentoVinculo(
          beneficiario.tipoVinculoPersona,
          beneficiario.tipoDocumento,
          beneficiario.nacionalidad,
        ),
        nacionalidad: beneficiario.nacionalidad,
        porcentaje: beneficiario.porcentaje,
        tipoVinculoPersona: beneficiario.tipoVinculoPersona ?? null,
      })),
      documentos: [
        ...expediente.documentos
          .filter((documento) => documento.tipo !== DD_DOCUMENTOS.DECLARACION_VIGENCIA)
          .map((documento) => ({
            tipo: documento.tipo,
            nombre: documento.nombre,
            url: documento.url,
            estado: documento.estado,
          })),
        {
          tipo: DD_DOCUMENTOS.DECLARACION_VIGENCIA,
          nombre: dto.nombre,
          url: dto.url,
          estado: DD_DOCUMENTO_ESTADOS.CARGADO,
        },
      ],
    };

    return this.repo.guardarFormulario(expediente.id, data, session.email);
  }

  /**
   * Revisa unicamente la declaracion de vigencia de una DD aprobada.
   * No modifica estado, fechaAprobacion ni fechaVencimiento del expediente.
   */
  private async revisarDeclaracionVigencia(
    expediente: DdExpedienteEntity,
    dto: DdRevisarRequestDTO,
    session: DdSession,
  ): Promise<DdExpedienteEntity> {
    if (expediente.origen !== DD_ORIGENES.IMPORTADO) {
      throw new DomainError(
        "Solo las DD importadas requieren revalidación de vigencia",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (expediente.estado !== DD_ESTADOS.APROBADA) {
      throw new DomainError(
        "La declaración de vigencia solo se revisa en una DD aprobada",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (expediente.eventoId === this.eventoRequerido(session)) {
      throw new DomainError(
        "La DD del evento activo no requiere revalidación de vigencia",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (
      ddUtils.estadoVigencia(
        expediente.estado,
        expediente.fechaVencimiento,
        undefined,
        expediente.fechaAprobacion,
      ) === DD_VIGENCIAS.VENCIDA
    ) {
      throw new DomainError("La DD ya no está vigente", API_ERROR_CODES.CONFLICT, 409);
    }
    if (dto.accion === DD_ACCIONES_REVISION.RECHAZAR) {
      throw new DomainError(
        "La declaración de vigencia no se rechaza; se observa o se deriva la DD a Legal",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }

    const declaracion = expediente.documentos.find(
      (documento) => documento.tipo === DD_DOCUMENTOS.DECLARACION_VIGENCIA,
    );
    if (dto.accion === DD_ACCIONES_REVISION.APROBAR) {
      if (!declaracion) {
        throw new DomainError(
          "La declaración de vigencia aún no está cargada",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      if (declaracion.estado !== DD_DOCUMENTO_ESTADOS.CARGADO) {
        throw new DomainError(
          "Solo se aprueba una declaración de vigencia cargada",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      await this.repo.marcarDeclaracionVigencia(
        expediente.id,
        DD_DOCUMENTO_ESTADOS.APROBADO,
        null,
      );
      await this.repo.resolverObservacionesDocumento(
        expediente.id,
        DD_DOCUMENTOS.DECLARACION_VIGENCIA,
      );
      await this.registrarHistorial(expediente.id, {
        tipo: DD_HISTORIAL_TIPOS.REVALIDACION_APROBADA,
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        estado: expediente.estado,
        titulo: "Declaración de vigencia aprobada",
        detalle: "Logística validó la declaración sin modificar la vigencia original de la DD.",
        actor: session.email,
      });
      return (await this.repo.findExpedientePorId(expediente.id)) ?? expediente;
    }

    if (declaracion?.estado === DD_DOCUMENTO_ESTADOS.APROBADO) {
      throw new DomainError(
        "La declaración de vigencia ya está aprobada",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    const texto =
      dto.motivo?.trim() ||
      dto.observaciones.find(
        (observacion) => observacion.documentoTipo === DD_DOCUMENTOS.DECLARACION_VIGENCIA,
      )?.texto.trim() ||
      "La declaración jurada de vigencia de información requiere corrección.";
    if (declaracion) {
      await this.repo.marcarDeclaracionVigencia(
        expediente.id,
        DD_DOCUMENTO_ESTADOS.OBSERVADO,
        texto,
      );
    }
    await this.repo.guardarObservacionDocumento(
      expediente.id,
      DD_DOCUMENTOS.DECLARACION_VIGENCIA,
      texto,
      session.email,
    );
    await this.registrarHistorial(expediente.id, {
      tipo: DD_HISTORIAL_TIPOS.REVALIDACION_OBSERVADA,
      area: DD_OBSERVACION_AREAS.LOGISTICA,
      estado: expediente.estado,
      titulo: "Declaración de vigencia observada",
      detalle: texto,
      actor: session.email,
    });
    return (await this.repo.findExpedientePorId(expediente.id)) ?? expediente;
  }

  /**
   * Puente matriz -> expediente: la matriz ya valido los vinculos y el resultado
   * final APTO debe quedar tambien en el estado legacy que consume el resto del
   * sistema (reservas, bandeja, notificaciones e historial).
   */
  async aprobarDesdeMatriz(expedienteId: string, session: DdSession): Promise<void> {
    this.exigirPermiso(session, PERMISSIONS.DD_REVISION);
    const expediente = await this.repo.findExpedientePorId(expedienteId);
    if (!expediente) throw new DomainError("Expediente no encontrado", API_ERROR_CODES.NOT_FOUND, 404);
    if (expediente.estado === DD_ESTADOS.APROBADA) return;

    await this.revisar(
      {
        expedienteId,
        accion: DD_ACCIONES_REVISION.APROBAR,
        motivo: "Conclusión final APTO registrada desde la matriz.",
        documentosObservados: [],
        observaciones: [],
      },
      session,
      { omitirValidacionComunicaciones: true },
    );
  }

  /**
   * Puente matriz -> expediente: la conclusion final SIN RESPUESTA deja la DD sin uso, asi que se
   * cierra el expediente (el cliente ya no puede editarlo) y la empresa puede presentar una nueva.
   * Solo lo invoca la matriz, que ya valido quien puede registrar el resultado final.
   */
  async cerrarSinRespuestaDesdeMatriz(expedienteId: string, session: DdSession): Promise<void> {
    const expediente = await this.repo.findExpedientePorId(expedienteId);
    if (!expediente) throw new DomainError("Expediente no encontrado", API_ERROR_CODES.NOT_FOUND, 404);
    if (expediente.estado === DD_ESTADOS.RECHAZADA || expediente.estado === DD_ESTADOS.APROBADA) return;

    const ahora = dateUtils.now();
    await this.repo.actualizarEstado(expediente.id, {
      estado: DD_ESTADOS.RECHAZADA,
      fechaRevision: ahora,
      fechaRechazo: ahora,
      revisadoPor: session.email,
      motivoRechazo: DD_MENSAJES.CIERRE_SIN_RESPUESTA,
      actualizadoPor: session.email,
    });
    /* Los demas vinculos sin conclusion se verian NO APTO (derivado del estado rechazada). */
    await this.repo.registrarResultadoFinalVinculosAbiertos(expediente.id, {
      resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA,
      comentario: DD_MENSAJES.CIERRE_SIN_RESPUESTA,
      actor: session.email,
      fecha: ahora,
    });
    await this.registrarHistorial(expediente.id, {
      tipo: DD_HISTORIAL_TIPOS.RECHAZO,
      area: DD_OBSERVACION_AREAS.LOGISTICA,
      estado: DD_ESTADOS.RECHAZADA,
      titulo: "Debida diligencia cerrada sin respuesta de la empresa",
      detalle: DD_MENSAJES.CIERRE_SIN_RESPUESTA,
      actor: session.email,
    });
  }

  /**
   * Cierre automatico (cron diario). Decide por la CONCLUSION FINAL DE LA MATRIZ: los expedientes
   * cuya conclusion es DOCUMENTACIÓN OBSERVADA (misma regla que muestra la matriz), observados dentro
   * del sistema (los importados del Excel sin observaciones no se cierran solos) y que agotaron el
   * plazo de subsanacion (dias habiles desde que se registro la conclusion o se observo) pasan a
   * la conclusion configurada (SIN RESPUESTA / NO APTO) y el expediente del cliente se cierra.
   * Con `simular` solo informa, no cambia nada.
   */
  async cerrarObservadasVencidas(
    opciones: { ahora?: Date; simular?: boolean } = {},
  ): Promise<{ estadoConfigurado: string; limite: string | null; candidatos: number; cerrados: string[]; errores: number; simulado: boolean }> {
    const config = (await this.configuracionRepo?.obtener()) ?? CONFIG_DEFAULT;
    const accion = ddCierreAutomaticoUtils.accion(config.estadoCierreAutomatico);
    const simulado = opciones.simular === true;
    const base = { estadoConfigurado: ddCierreAutomaticoUtils.normalizar(config.estadoCierreAutomatico), simulado };
    if (!accion.cierra) {
      return { ...base, limite: null, candidatos: 0, cerrados: [], errores: 0 };
    }

    const ahora = opciones.ahora ?? dateUtils.now();
    const limite = ddCierreAutomaticoUtils.limiteObservacion(ahora, config.plazoDiasHabiles);
    const candidatos = (
      await this.repo.listarConclusionesMatrizCierre({ limite, max: DD_CIERRE_AUTOMATICO.LOTE_MAX })
    ).filter((c) => ddCierreAutomaticoUtils.vencidaEnDocumentacionObservada(c, limite));
    const ids = candidatos.map((c) => c.expedienteId);
    const cerrados: string[] = [];
    let errores = 0;
    for (const id of ids) {
      try {
        /* Se relee la matriz: el cliente pudo subsanar (la conclusion vuelve a EN REVISIÓN) o SIG
         * pudo registrar otra conclusion entre la consulta y el cierre. */
        const [actual] = await this.repo.listarConclusionesMatrizCierre({ expedienteIds: [id], max: 1 });
        if (!actual || !ddCierreAutomaticoUtils.vencidaEnDocumentacionObservada(actual, limite)) continue;
        if (simulado) {
          cerrados.push(id);
          continue;
        }
        await this.repo.actualizarEstado(id, {
          estado: DD_ESTADOS.RECHAZADA,
          fechaRevision: ahora,
          fechaRechazo: ahora,
          revisadoPor: DD_CIERRE_AUTOMATICO.ACTOR,
          motivoRechazo: accion.motivo,
          actualizadoPor: DD_CIERRE_AUTOMATICO.ACTOR,
        });
        /* La matriz e informes muestran la conclusion configurada (SIN RESPUESTA / NO APTO). */
        await this.repo.registrarResultadoFinalMatriz(id, {
          resultadoFinal: accion.resultadoFinal,
          comentario: accion.motivo,
          actor: DD_CIERRE_AUTOMATICO.ACTOR,
          fecha: ahora,
        });
        /* SIN RESPUESTA alcanza a todos los vinculos abiertos: sin conclusion se verian NO APTO. */
        if (accion.resultadoFinal === DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA) {
          await this.repo.registrarResultadoFinalVinculosAbiertos(id, {
            resultadoFinal: accion.resultadoFinal,
            comentario: accion.motivo,
            actor: DD_CIERRE_AUTOMATICO.ACTOR,
            fecha: ahora,
          });
        }
        await this.registrarHistorial(id, {
          tipo: DD_HISTORIAL_TIPOS.RECHAZO,
          area: DD_OBSERVACION_AREAS.LOGISTICA,
          estado: DD_ESTADOS.RECHAZADA,
          titulo: accion.titulo,
          detalle: accion.motivo,
          actor: DD_CIERRE_AUTOMATICO.ACTOR,
        });
        cerrados.push(id);
      } catch (e) {
        errores += 1;
        console.error("[dd-cierre-automatico] expediente", id, e instanceof Error ? e.message : e);
      }
    }
    return { ...base, limite: limite.toISOString(), candidatos: ids.length, cerrados, errores };
  }

  /** Resolucion de Logistica: aprobar, observar o rechazar. */
  async revisar(
    dto: DdRevisarRequestDTO,
    session: DdSession,
    opciones: { omitirValidacionComunicaciones?: boolean } = {},
  ): Promise<DdExpedienteEntity> {
    this.exigirPermiso(session, PERMISSIONS.DD_REVISION);
    const expediente = await this.repo.findExpedientePorId(dto.expedienteId);
    if (!expediente) throw new DomainError("Expediente no encontrado", API_ERROR_CODES.NOT_FOUND, 404);
    if (dto.alcance === DD_ALCANCES_REVISION.DECLARACION_VIGENCIA) {
      return this.revisarDeclaracionVigencia(expediente, dto, session);
    }
    /* Documentacion recibida: solo se puede observar (inicia la revision); aprobar o derivar exigen revisarla. */
    const iniciaRevision = expediente.estado === DD_ESTADOS.DOCUMENTACION_RECIBIDA;
    if (iniciaRevision && dto.accion !== DD_ACCIONES_REVISION.OBSERVAR) {
      throw new DomainError(DD_MENSAJES.REVISION_NO_INICIADA_DECISION, API_ERROR_CODES.CONFLICT, 409);
    }
    /* Legal sin cerrar (en revision legal o esperando la respuesta del cliente): aprobar lo saltaria. */
    if (
      dto.accion === DD_ACCIONES_REVISION.APROBAR &&
      ddUtils.legalPendiente(expediente.estado, expediente.decisionLegal)
    ) {
      throw new DomainError(DD_MENSAJES.APTO_LEGAL_PENDIENTE, API_ERROR_CODES.CONFLICT, 409);
    }
    const enRevision =
      iniciaRevision ||
      expediente.estado === DD_ESTADOS.EN_REVISION ||
      expediente.estado === DD_ESTADOS.OBSERVADA;
    const derivarExistente =
      (expediente.estado === DD_ESTADOS.APROBADA ||
        (expediente.estado === DD_ESTADOS.RECHAZADA && !expediente.decisionLegal)) &&
      dto.accion === DD_ACCIONES_REVISION.RECHAZAR;
    if (!enRevision && !derivarExistente) {
      throw new DomainError(
        expediente.estado === DD_ESTADOS.APROBADA
          ? "La debida diligencia ya está aprobada. Solo se puede derivar a revisión legal."
          : expediente.estado === DD_ESTADOS.RECHAZADA
            ? "La debida diligencia ya fue rechazada por Legal y no puede derivarse nuevamente."
            : "Solo se pueden revisar expedientes enviados a revisión u observados",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }

    /* Legal ya observo y espera al cliente: derivar de nuevo saltaria la subsanacion. */
    if (
      dto.accion === DD_ACCIONES_REVISION.RECHAZAR &&
      expediente.estado === DD_ESTADOS.OBSERVADA &&
      expediente.decisionLegal === DD_ACCIONES_LEGAL.OBSERVAR
    ) {
      throw new DomainError(DD_MENSAJES.LEGAL_OBSERVADA_ESPERA_CLIENTE, API_ERROR_CODES.CONFLICT, 409);
    }
    if (dto.accion === DD_ACCIONES_REVISION.OBSERVAR) this.exigirCuentaParaObservar(expediente);

    if (dto.accion === DD_ACCIONES_REVISION.APROBAR && !opciones.omitirValidacionComunicaciones) {
      const casos = expediente.reputacion ?? [];
      const pendientes = casos.filter(
        (caso) =>
          (caso.resultado !== DD_REPUTACION_RESULTADOS.SIN_HALLAZGOS &&
            caso.resultado !== DD_REPUTACION_RESULTADOS.SIN_OBSERVACIONES &&
            caso.resultado !== DD_REPUTACION_RESULTADOS.ACEPTADO) ||
          (caso.estado !== DD_REPUTACION_ESTADOS.SIN_HALLAZGOS &&
            caso.estado !== DD_REPUTACION_ESTADOS.CERRADA),
      );
      if (casos.length === 0) {
        throw new DomainError(
          "No se puede aprobar la debida diligencia: Comunicaciones aún no tiene casos ni veredicto.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      if (pendientes.length > 0) {
        throw new DomainError(
          `No se puede aprobar la debida diligencia: Comunicaciones no tiene un veredicto sin hallazgos para: ${pendientes
            .map((caso) => caso.nombreARevisar)
            .join(", ")}`,
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
    }

    const ahora = dateUtils.now();
    const retornoLegal = ddUtils.legalSinObjecion(expediente.decisionLegal);
    let actualizado: DdExpedienteEntity;

    if (dto.accion === DD_ACCIONES_REVISION.APROBAR) {
      await this.repo.resolverDocumentos(expediente.id, [], null);
      actualizado = await this.repo.actualizarEstado(expediente.id, {
        estado: DD_ESTADOS.APROBADA,
        fechaRevision: ahora,
        fechaAprobacion: ahora,
        fechaVencimiento: ddUtils.sumarMeses(ahora),
        revisadoPor: session.email,
        motivoRechazo: null,
        actualizadoPor: session.email,
      });
    } else if (dto.accion === DD_ACCIONES_REVISION.OBSERVAR) {
      const observaciones = dto.observaciones.length > 0
        ? dto.observaciones
        : dto.documentosObservados.length > 0
          ? dto.documentosObservados.map((tipo) => ({
              documentoTipo: tipo,
              texto: dto.motivo?.trim() || "El documento requiere una nueva versión.",
            }))
          : [
              {
                documentoTipo: null,
                texto: dto.motivo?.trim() || "El expediente requiere correcciones.",
              },
            ];
      if (iniciaRevision) {
        await this.repo.iniciarRevisionSiRecibida(
          expediente.id,
          session.email,
          "Registró DOCUMENTACIÓN OBSERVADA desde la bandeja DD.",
        );
      }
      await this.repo.crearObservaciones(
        expediente.id,
        observaciones.map((o) => ({
          area: DD_OBSERVACION_AREAS.LOGISTICA,
          documentoTipo: o.documentoTipo,
          texto: o.texto,
        })),
        session.email,
      );
      if (dto.documentosObservados.length > 0) {
        await this.repo.resolverDocumentos(
          expediente.id,
          dto.documentosObservados,
          dto.motivo,
        );
      }
      actualizado = await this.repo.actualizarEstado(expediente.id, {
        estado: DD_ESTADOS.OBSERVADA,
        fechaRevision: ahora,
        revisadoPor: session.email,
        actualizadoPor: session.email,
      });
    } else if (retornoLegal) {
      actualizado = await this.repo.actualizarEstado(expediente.id, {
        estado: DD_ESTADOS.RECHAZADA,
        fechaRevision: ahora,
        fechaRechazo: ahora,
        revisadoPor: session.email,
        motivoRechazo: dto.motivo,
        actualizadoPor: session.email,
      });
    } else {
      await this.repo.crearObservaciones(
        expediente.id,
        [
          {
            area: DD_OBSERVACION_AREAS.LEGAL,
            documentoTipo: null,
            texto: dto.motivo?.trim() || "Expediente rechazado por Logística.",
          },
        ],
        session.email,
      );
      actualizado = await this.repo.actualizarEstado(expediente.id, {
        estado: DD_ESTADOS.EN_LEGAL,
        fechaRevision: ahora,
        fechaDerivacionLegal: ahora,
        derivadoLegalPor: session.email,
        informeLogisticaUrl: dto.informeLogisticaUrl?.trim() || null,
        revisadoPor: session.email,
        motivoRechazo: dto.motivo,
        actualizadoPor: session.email,
      });
    }

    if (dto.accion === DD_ACCIONES_REVISION.APROBAR) {
      await this.registrarHistorial(actualizado.id, {
        tipo: DD_HISTORIAL_TIPOS.APROBACION,
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        estado: actualizado.estado,
        titulo: "Debida diligencia aprobada",
        detalle: `Logística aprobó la evaluación. Vigente hasta ${dateUtils.format(actualizado.fechaVencimiento)}.`,
        actor: session.email,
      });
    } else if (retornoLegal) {
      await this.registrarHistorial(actualizado.id, {
        tipo: DD_HISTORIAL_TIPOS.RECHAZO,
        area: DD_OBSERVACION_AREAS.LEGAL,
        estado: actualizado.estado,
        titulo: "Debida diligencia rechazada",
        detalle: actualizado.motivoRechazo ?? "Rechazo final luego de la revisión legal.",
        actor: session.email,
      });
    } else if (actualizado.estado === DD_ESTADOS.EN_LEGAL) {
      await this.registrarHistorial(actualizado.id, {
        tipo: DD_HISTORIAL_TIPOS.DERIVACION_LEGAL,
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        estado: actualizado.estado,
        titulo: "Expediente derivado a Legal",
        detalle: actualizado.motivoRechazo ?? "Logística derivó el expediente para revisión legal.",
        actor: session.email,
        metadata: {
          informeLogisticaUrl: actualizado.informeLogisticaUrl,
        },
      });
    }

    if (actualizado.estado === DD_ESTADOS.EN_LEGAL) {
      await this.notificaciones.notificarLegal({
        codigo: actualizado.codigo,
        razonSocial: actualizado.empresa.razonSocial,
        motivo: actualizado.motivoRechazo,
      });
    }

    const destino =
      actualizado.emailRepresentante ??
      actualizado.empresa.representanteCorreo ??
      actualizado.empresa.emailContacto;
    if (destino) {
      const datosBase = { to: destino, codigo: actualizado.codigo, razonSocial: actualizado.empresa.razonSocial };
      if (actualizado.estado === DD_ESTADOS.APROBADA) {
        await this.notificaciones.expedienteAprobado({
          ...datosBase,
          fechaVencimiento: actualizado.fechaVencimiento,
        });
      } else if (actualizado.estado === DD_ESTADOS.OBSERVADA) {
        const observacionesAbiertas = await this.repo.listarObservaciones(actualizado.id);
        await this.notificaciones.expedienteObservado({
          ...datosBase,
          observaciones: observacionesAbiertas
            .filter((o) => o.estado === DD_OBSERVACION_ESTADOS.ABIERTA)
            .map((o) => o.texto),
        });
      } else if (actualizado.estado === DD_ESTADOS.RECHAZADA) {
        await this.notificaciones.expedienteRechazado({
          ...datosBase,
          motivo: actualizado.motivoRechazo,
        });
      }
    }

    await this.repo.registrarAuditoria(
      `revision:${dto.accion}`,
      `debida_diligencia:${actualizado.codigo}`,
      session.email,
      `Logística resolvió la debida diligencia como ${actualizado.estado}`,
    );

    return actualizado;
  }

  /**
   * Registra la conclusión final DOCUMENTACIÓN OBSERVADA desde la matriz
   * reutilizando el estado existente OBSERVADA (sin crear estados nuevos).
   */
  /** DOCUMENTACIÓN OBSERVADA devuelve la DD al cliente: exige que la empresa pueda ingresar al sistema. */
  private exigirCuentaParaObservar(expediente: DdExpedienteEntity): void {
    if (!ddUtils.puedeObservarse(expediente.empresa)) {
      throw new DomainError(DD_MENSAJES.OBSERVAR_SIN_CUENTA_CLIENTE, API_ERROR_CODES.CONFLICT, 409);
    }
  }

  async observarDocumentacionFinal(
    dto: {
      expedienteId: string;
      motivo: string | null;
      documentosObservados: DdDocumentoTipo[];
      vinculosObservados?: DdVinculoObservadoInput[];
    },
    session: DdSession,
  ): Promise<DdExpedienteEntity> {
    this.exigirPermiso(session, PERMISSIONS.DD_REVISION);
    const expediente = await this.repo.findExpedientePorId(dto.expedienteId);
    if (!expediente) {
      throw new DomainError("Expediente no encontrado", API_ERROR_CODES.NOT_FOUND, 404);
    }
    /* Desde Documentacion recibida tambien: SIG puede observar en la primera revision (la inicia). */
    const iniciaRevision = expediente.estado === DD_ESTADOS.DOCUMENTACION_RECIBIDA;
    const estadosPermitidos = new Set<string>([
      DD_ESTADOS.DOCUMENTACION_RECIBIDA,
      DD_ESTADOS.EN_REVISION,
      DD_ESTADOS.OBSERVADA,
      DD_ESTADOS.APROBADA,
    ]);
    if (!estadosPermitidos.has(expediente.estado)) {
      throw new DomainError(
        "El expediente no admite una observación de documentación en su estado actual",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    this.exigirCuentaParaObservar(expediente);

    const motivo = dto.motivo?.trim() || null;
    const vinculosObservados = dto.vinculosObservados ?? [];
    if (!motivo && dto.documentosObservados.length === 0 && vinculosObservados.length === 0) {
      throw new DomainError(
        "Registra el comentario para el cliente o selecciona un documento o vínculo observado",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }

    const observaciones: DdObservacionCreacion[] = dto.documentosObservados.map((documentoTipo) => ({
      area: DD_OBSERVACION_AREAS.LOGISTICA,
      documentoTipo,
      texto: motivo || "El documento requiere una nueva versión.",
    }));
    const vistos = new Set<string>();
    for (const vinculo of vinculosObservados) {
      let clave: string;
      let beneficiarioId: string | null = null;
      let vinculoNombre: string;
      if (vinculo.tipo === DD_OBSERVACION_VINCULO_TIPOS.REPRESENTANTE) {
        clave = DD_OBSERVACION_VINCULO_TIPOS.REPRESENTANTE;
        vinculoNombre = expediente.representanteNombre?.trim() ?? "";
        if (!vinculoNombre) {
          throw new DomainError(
            "El expediente no tiene representante legal para observar",
            API_ERROR_CODES.VALIDATION,
            400,
          );
        }
      } else if (vinculo.tipo === DD_OBSERVACION_VINCULO_TIPOS.BENEFICIARIO) {
        const beneficiario = expediente.beneficiarios.find(
          (item) => item.id === vinculo.beneficiarioId,
        );
        if (!beneficiario) {
          throw new DomainError(
            "El beneficiario observado no pertenece al expediente",
            API_ERROR_CODES.VALIDATION,
            400,
          );
        }
        clave = `${DD_OBSERVACION_VINCULO_TIPOS.BENEFICIARIO}:${beneficiario.id}`;
        beneficiarioId = beneficiario.id;
        vinculoNombre = beneficiario.nombre;
      } else if (vinculo.tipo === DD_OBSERVACION_VINCULO_TIPOS.FALTANTE) {
        clave = DD_OBSERVACION_VINCULO_TIPOS.FALTANTE;
        vinculoNombre = "Vínculo faltante";
      } else {
        throw new DomainError(
          "Tipo de vínculo observado inválido",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      observaciones.push({
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        documentoTipo: null,
        vinculoTipo: vinculo.tipo,
        beneficiarioId,
        vinculoNombre,
        texto:
          vinculo.comentario?.trim() ||
          motivo ||
          (vinculo.tipo === DD_OBSERVACION_VINCULO_TIPOS.FALTANTE
            ? "Falta agregar un vínculo al expediente."
            : "El vínculo requiere corrección."),
      });
    }
    if (observaciones.length === 0 && motivo) {
      observaciones.push({
        area: DD_OBSERVACION_AREAS.LOGISTICA,
        documentoTipo: null,
        texto: motivo,
      });
    }

    const ahora = dateUtils.now();
    if (iniciaRevision) {
      await this.repo.iniciarRevisionSiRecibida(
        expediente.id,
        session.email,
        "Registró DOCUMENTACIÓN OBSERVADA en la conclusión final.",
      );
    }
    await this.repo.crearObservaciones(expediente.id, observaciones, session.email);
    if (dto.documentosObservados.length > 0) {
      await this.repo.resolverDocumentos(
        expediente.id,
        dto.documentosObservados,
        motivo,
      );
    }

    const actualizado = await this.repo.actualizarEstado(expediente.id, {
      estado: DD_ESTADOS.OBSERVADA,
      fechaRevision: ahora,
      revisadoPor: session.email,
      actualizadoPor: session.email,
    });

    await this.registrarHistorial(actualizado.id, {
      tipo: DD_HISTORIAL_TIPOS.OBSERVACION,
      area: DD_OBSERVACION_AREAS.LOGISTICA,
      estado: actualizado.estado,
      titulo: "Documentación observada",
      detalle: motivo || "Se solicitaron correcciones de documentación.",
      actor: session.email,
    });

    const destino =
      actualizado.emailRepresentante ??
      actualizado.empresa.representanteCorreo ??
      actualizado.empresa.emailContacto;
    if (destino) {
      const observacionesAbiertas = await this.repo.listarObservaciones(actualizado.id);
      await this.notificaciones.expedienteObservado({
        to: destino,
        codigo: actualizado.codigo,
        razonSocial: actualizado.empresa.razonSocial,
        observaciones: observacionesAbiertas
          .filter((observacion) => observacion.estado === DD_OBSERVACION_ESTADOS.ABIERTA)
          .map((observacion) =>
            observacion.vinculoNombre
              ? `${observacion.vinculoNombre}: ${observacion.texto}`
              : observacion.texto,
          ),
      });
    }

    await this.repo.registrarAuditoria(
      "revision:documentacion-observada",
      `debida_diligencia:${actualizado.codigo}`,
      session.email,
      `Logística registró DOCUMENTACIÓN OBSERVADA desde la matriz: ${motivo ?? "sin comentario"}`,
    );

    return actualizado;
  }

  /** Compara los vínculos declarados en la solicitud con los existentes en la matriz. */
  private async vinculosFaltantesEnMatriz(expediente: DdExpedienteEntity): Promise<{
    nombresExpediente: string[];
    nombresMatriz: string[];
    faltantes: string[];
  }> {
    const nombresExpediente = ddUtils.nombresARevisar(expediente);
    const nombresMatriz = await this.repo.listarNombresMatriz(expediente.id);
    const matrizNormalizada = new Set(nombresMatriz.map((nombre) => normalizarTexto(nombre)));
    return {
      nombresExpediente,
      nombresMatriz,
      faltantes: nombresExpediente.filter(
        (nombre) => !matrizNormalizada.has(normalizarTexto(nombre)),
      ),
    };
  }

  /** SIG declara que revisó y que están todos los vínculos de la solicitud. */
  async declararVinculosCompletos(
    dto: { expedienteId: string; completos: boolean },
    session: DdSession,
  ): Promise<DdExpedienteEntity> {
    this.exigirPermiso(session, PERMISSIONS.DD_REVISION);
    const expediente = await this.repo.findExpedientePorId(dto.expedienteId);
    if (!expediente) throw new DomainError("Expediente no encontrado", API_ERROR_CODES.NOT_FOUND, 404);

    if (dto.completos) {
      const { faltantes } = await this.vinculosFaltantesEnMatriz(expediente);
      if (faltantes.length > 0) {
        throw new DomainError(
          `No se puede declarar completos los vínculos. Faltan en la matriz: ${faltantes.join(", ")}`,
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
    }

    await this.repo.marcarVinculosCompletos(expediente.id, dto.completos, session.email);
    await this.repo.registrarAuditoria(
      "vinculos-completos:declarar",
      `debida_diligencia:${expediente.codigo}`,
      session.email,
      dto.completos
        ? "SIG declaró revisados y completos todos los vínculos de la solicitud."
        : "SIG retiró la declaración de vínculos completos.",
    );
    if (dto.completos) {
      await this.repo.iniciarRevisionSiRecibida(expediente.id, session.email, "SIG declaró completos los vínculos de la solicitud.");
    }
    return (await this.repo.findExpedientePorId(expediente.id)) ?? expediente;
  }

  /**
   * Deriva manualmente los nombres del expediente (empresa, representante y
   * beneficiarios) a la revision reputacional de Comunicaciones. Es un lote de un solo grupo:
   * crea los casos nuevos y avisa una sola vez a Comunicaciones.
   */
  async derivarComunicaciones(
    dto: DdDerivacionComunicacionesGrupo,
    session: DdSession,
  ): Promise<DdDerivacionComunicacionesResultado> {
    const { derivados, existentes, total } = await this.derivarComunicacionesLote({ grupos: [dto] }, session);
    return { derivados, existentes, total };
  }

  /**
   * Deriva a Comunicaciones, en una sola accion, los vinculos elegidos de uno o varios expedientes
   * (los checks de la matriz). 1) Valida todos los grupos: si uno falla no se crea nada.
   * 2) Crea los casos nuevos de cada expediente (auditoria e historial por expediente).
   * 3) Avisa una sola vez a Comunicaciones (correo + campana) con los vinculos agrupados por
   * expediente; si no hubo vinculos nuevos no avisa.
   */
  async derivarComunicacionesLote(
    dto: { grupos: DdDerivacionComunicacionesGrupo[] },
    session: DdSession,
  ): Promise<DdDerivacionComunicacionesLoteResultado> {
    this.exigirPermiso(session, PERMISSIONS.DD_REVISION);
    const grupos = this.unirGruposDerivacion(dto.grupos);
    if (grupos.length === 0) {
      throw new DomainError(DD_MENSAJES.DERIVACION_SIN_VINCULOS, API_ERROR_CODES.VALIDATION, 400);
    }
    if (grupos.length > DD_DERIVACION_COMUNICACIONES_MAX_EXPEDIENTES) {
      throw new DomainError(DD_MENSAJES.DERIVACION_DEMASIADOS_EXPEDIENTES, API_ERROR_CODES.VALIDATION, 400);
    }

    const conCodigo = grupos.length > 1;
    const planes: DdPlanDerivacionComunicaciones[] = [];
    for (const grupo of grupos) {
      planes.push(await this.planDerivacionComunicaciones(grupo, conCodigo));
    }

    for (const plan of planes) {
      if (plan.nuevos.length === 0) continue;
      const { expediente, nuevos } = plan;
      await this.repo.crearCasosReputacion(
        expediente.id,
        nuevos.map((caso) => ({
          vinculoId: caso.vinculoId,
          nombreARevisar: caso.nombreARevisar,
          sitioWeb: expediente.sitioWeb,
          derivadoPor: session.email,
        })),
      );
      await this.repo.registrarAuditoria(
        "derivar-comunicaciones",
        `debida_diligencia:${expediente.codigo}`,
        session.email,
        `Logística derivó ${nuevos.length} vínculo(s) a Comunicaciones`,
      );
      await this.registrarHistorial(expediente.id, {
        tipo: DD_HISTORIAL_TIPOS.DERIVACION_COMUNICACIONES,
        area: DD_OBSERVACION_AREAS.COMUNICACION,
        estado: expediente.estado,
        titulo: "Revisión reputacional derivada",
        detalle: `Logística derivó ${nuevos.length} vínculo(s) a Comunicaciones.`,
        actor: session.email,
        metadata: { vinculos: nuevos.length, existentes: plan.existentes },
      });
      await this.repo.iniciarRevisionSiRecibida(expediente.id, session.email, `Derivó ${nuevos.length} vínculo(s) a Comunicaciones.`);
    }

    const derivadas = planes.filter((plan) => plan.nuevos.length > 0);
    if (derivadas.length > 0) {
      try {
        await this.notificaciones.notificarComunicaciones({
          derivadoPor: session.email,
          expedientes: derivadas.map((plan) => ({
            codigo: plan.expediente.codigo,
            razonSocial: plan.expediente.empresa.razonSocial,
            vinculos: plan.nuevos.map((caso) => ({ nombre: caso.nombreARevisar, tipo: caso.tipo })),
          })),
        });
      } catch {
        /* El aviso no debe bloquear ni deshacer la derivacion ya registrada. */
      }
    }

    const expedientes = planes.map((plan) => ({
      expedienteId: plan.expediente.id,
      codigo: plan.expediente.codigo,
      derivados: plan.nuevos.length,
      existentes: plan.existentes,
      total: plan.total,
    }));
    return {
      derivados: expedientes.reduce((suma, item) => suma + item.derivados, 0),
      existentes: expedientes.reduce((suma, item) => suma + item.existentes, 0),
      total: expedientes.reduce((suma, item) => suma + item.total, 0),
      expedientes,
    };
  }

  /** Une los grupos del mismo expediente; un grupo sin vinculoIds deriva el expediente completo. */
  private unirGruposDerivacion(grupos: DdDerivacionComunicacionesGrupo[]): DdDerivacionComunicacionesGrupo[] {
    const porExpediente = new Map<string, string[] | undefined>();
    for (const grupo of grupos) {
      if (!porExpediente.has(grupo.expedienteId)) {
        porExpediente.set(grupo.expedienteId, grupo.vinculoIds ? [...grupo.vinculoIds] : undefined);
        continue;
      }
      const actuales = porExpediente.get(grupo.expedienteId);
      porExpediente.set(
        grupo.expedienteId,
        actuales && grupo.vinculoIds ? [...actuales, ...grupo.vinculoIds] : undefined,
      );
    }
    return [...porExpediente].map(([expedienteId, vinculoIds]) => ({ expedienteId, vinculoIds }));
  }

  /**
   * Valida un grupo y calcula sus casos nuevos sin escribir nada. Con `conCodigo` (lote de varios
   * expedientes) los errores llevan el codigo del expediente.
   */
  private async planDerivacionComunicaciones(
    grupo: DdDerivacionComunicacionesGrupo,
    conCodigo: boolean,
  ): Promise<DdPlanDerivacionComunicaciones> {
    const expediente = await this.repo.findExpedientePorId(grupo.expedienteId);
    if (!expediente) throw new DomainError("Expediente no encontrado", API_ERROR_CODES.NOT_FOUND, 404);
    const conPrefijo = (mensaje: string) => (conCodigo ? `${expediente.codigo}: ${mensaje}` : mensaje);
    if (!expediente.vinculosCompletos) {
      throw new DomainError(
        conPrefijo("Aún no se ha declarado que todos los vínculos de la solicitud están registrados y completos."),
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }

    const { nombresExpediente, nombresMatriz, faltantes } =
      await this.vinculosFaltantesEnMatriz(expediente);
    if (faltantes.length > 0) {
      throw new DomainError(
        conPrefijo(`La matriz no tiene todos los vínculos de la solicitud. Sincroniza o crea estos vínculos antes de derivar: ${faltantes.join(", ")}`),
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }

    const vinculos = await this.repo.listarVinculosReputacion(expediente.id);
    const idsSolicitados = grupo.vinculoIds ? [...new Set(grupo.vinculoIds)] : null;
    if (idsSolicitados && idsSolicitados.length === 0) {
      throw new DomainError(conPrefijo(DD_MENSAJES.DERIVACION_SIN_VINCULOS), API_ERROR_CODES.VALIDATION, 400);
    }

    if (vinculos.length > 0) {
      const seleccionados = idsSolicitados
        ? vinculos.filter((vinculo) => idsSolicitados.includes(vinculo.id))
        : vinculos;
      if (idsSolicitados && seleccionados.length !== idsSolicitados.length) {
        throw new DomainError(
          conPrefijo("Uno o más vínculos seleccionados no pertenecen a la solicitud"),
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }

      const conCaso = new Set(await this.repo.listarVinculosConCasoReputacion(expediente.id));
      const nuevos = seleccionados
        .filter((vinculo) => !conCaso.has(vinculo.id))
        .map((vinculo) => ({ vinculoId: vinculo.id, nombreARevisar: vinculo.nombre, tipo: vinculo.tipo }));
      return { expediente, nuevos, existentes: seleccionados.length - nuevos.length, total: seleccionados.length };
    }

    /* Compatibilidad con expedientes sin filas de matriz. */
    const nombres = [...new Set([...nombresExpediente, ...nombresMatriz])];
    if (nombres.length === 0) {
      throw new DomainError(conPrefijo("El expediente no tiene nombres para derivar"), API_ERROR_CODES.VALIDATION, 400);
    }
    const existentes = new Set(
      (await this.repo.listarNombresReputacion(expediente.id)).map((nombre) =>
        nombre.toLocaleLowerCase(),
      ),
    );
    const nuevos = nombres
      .filter((nombre) => !existentes.has(nombre.toLocaleLowerCase()))
      .map((nombre) => ({ vinculoId: null, nombreARevisar: nombre, tipo: null }));
    return { expediente, nuevos, existentes: existentes.size, total: nombres.length };
  }

  /** Panel del modulo: KPIs y agregados de vigencia/vinculo. */
  /**
   * Decision de Legal sobre un expediente derivado por Logistica. Los valores no cambian; el
   * titulo si (DD_ACCION_LEGAL_LABELS):
   * - aprobar "No requiere DD reforzada" y conforme "Conforme": vuelve a Logistica (Compliance ACEPTADO).
   * - observar "Requiere DD reforzada": el cliente responde con un comentario y documentos, sin plazo.
   * - rechazar "Observado": queda en Legal hasta la decision de Gerencia, que Legal registra con
   *   `gerencia`: conforme (vuelve a Logistica) o rechazar (NO APTO: cierra la DD como antes).
   * El informe legal es opcional; el comentario interno solo lo leen Legal y Logistica.
   */
  async resolverLegal(
    dto: DdLegalResolucionData,
    session: DdSession,
  ): Promise<DdExpedienteEntity> {
    this.exigirPermiso(session, PERMISSIONS.DD_LEGAL);
    const expediente = await this.repo.findExpedientePorId(dto.expedienteId);
    if (!expediente) {
      throw new DomainError("Expediente no encontrado", API_ERROR_CODES.NOT_FOUND, 404);
    }
    if (expediente.estado !== DD_ESTADOS.EN_LEGAL) {
      throw new DomainError(
        "El expediente no está pendiente de revisión legal",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    const gerencia = dto.gerencia === true;
    const pendienteGerencia = ddUtils.pendienteGerencia(expediente.estado, expediente.decisionLegal);
    if (pendienteGerencia && !gerencia) {
      throw new DomainError(DD_MENSAJES.LEGAL_PENDIENTE_GERENCIA, API_ERROR_CODES.CONFLICT, 409);
    }
    if (!pendienteGerencia && gerencia) {
      throw new DomainError(DD_MENSAJES.LEGAL_GERENCIA_NO_CORRESPONDE, API_ERROR_CODES.CONFLICT, 409);
    }
    if (!ddUtils.decisionesLegalDisponibles(expediente.estado, expediente.decisionLegal).includes(dto.decision)) {
      throw new DomainError(DD_MENSAJES.LEGAL_DECISION_NO_DISPONIBLE, API_ERROR_CODES.VALIDATION, 400);
    }
    const motivo = dto.motivo?.trim() || null;
    const comentarioInterno = dto.comentarioInterno?.trim() || null;
    if (dto.decision === DD_ACCIONES_LEGAL.RECHAZAR && !motivo) {
      throw new DomainError(
        gerencia ? "El motivo de NO APTO es obligatorio" : "El motivo de Observado es obligatorio",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    if (dto.decision === DD_ACCIONES_LEGAL.OBSERVAR && !motivo) {
      throw new DomainError(
        "El mensaje al cliente es obligatorio para Requiere DD reforzada",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const informeNombreNuevo = dto.informeLegalNombre?.trim() || null;
    const informeUrlNuevo = dto.informeLegalUrl?.trim() || null;
    if (informeNombreNuevo && informeUrlNuevo) {
      await this.documentoValidator.validarInformeLegal({
        url: informeUrlNuevo,
        nombre: informeNombreNuevo,
      });
    }
    /* Gerencia decide sobre el Observado de Legal: sin informe o comentario nuevos se conservan los de Legal. */
    const informeNuevo = Boolean(informeNombreNuevo && informeUrlNuevo);
    const informeLegalNombre = informeNuevo ? informeNombreNuevo : gerencia ? expediente.informeLegalNombre : null;
    const informeLegalUrl = informeNuevo ? informeUrlNuevo : gerencia ? expediente.informeLegalUrl : null;
    const comentarioInternoLegal = comentarioInterno ?? (gerencia ? expediente.comentarioInternoLegal : null);

    const ahora = dateUtils.now();
    const sinObjecion = ddUtils.legalSinObjecion(dto.decision);
    const observar = dto.decision === DD_ACCIONES_LEGAL.OBSERVAR;
    /* "Observado": queda en Legal hasta Gerencia. NO APTO: decision de Gerencia, cierra la DD. */
    const observado = dto.decision === DD_ACCIONES_LEGAL.RECHAZAR && !gerencia;
    const noApto = dto.decision === DD_ACCIONES_LEGAL.RECHAZAR && gerencia;
    await this.repo.resolverObservaciones(expediente.id);
    if (observar) {
      const documentosObservados = dto.documentosObservados ?? [];
      if (documentosObservados.length > 0) {
        await this.repo.resolverDocumentos(expediente.id, documentosObservados, motivo);
      }
      await this.repo.crearObservaciones(
        expediente.id,
        documentosObservados.length > 0
          ? documentosObservados.map((documentoTipo) => ({
              area: DD_OBSERVACION_AREAS.LEGAL,
              documentoTipo,
              texto: motivo ?? "Documento solicitado por Legal.",
            }))
          : [{
              area: DD_OBSERVACION_AREAS.LEGAL,
              documentoTipo: null,
              texto: motivo ?? "Legal requiere información adicional.",
            }],
        session.email,
      );
    }

    const actualizado = await this.repo.actualizarEstado(expediente.id, {
      estado: observar
        ? DD_ESTADOS.OBSERVADA
        : sinObjecion
          ? DD_ESTADOS.EN_REVISION
          : noApto
            ? DD_ESTADOS.RECHAZADA
            : DD_ESTADOS.EN_LEGAL,
      fechaRevision: ahora,
      fechaLegal: ahora,
      legalRevisor: session.email,
      decisionLegal: dto.decision,
      motivoLegal: motivo,
      informeLegalNombre,
      informeLegalUrl,
      comentarioInternoLegal,
      fechaAprobacion: null,
      fechaVencimiento: null,
      fechaRechazo: noApto ? ahora : null,
      actualizadoPor: session.email,
    });

    /* Compliance en la matriz: mismos valores de siempre (Conforme = ACEPTADO). */
    const resultadoLegal = sinObjecion
      ? DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO
      : observar
        ? DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO_CON_OBSERVACIONES
        : DD_MATRIZ_CONCLUSIONES_COMPLIANCE.RECHAZADO;
    await this.repo.actualizarLegalMatriz(expediente.id, {
      resultado: resultadoLegal,
      conclusion: resultadoLegal,
      observaciones: motivo,
      responsable: session.email,
      fecha: ahora,
      ...(noApto
        ? {
            cierreFinal: {
              resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
              comentario: motivo ?? "Cierre NO APTO por decisión de Gerencia.",
            },
          }
        : {}),
    });

    const titulo = ddUtils.etiquetaDecisionLegal(dto.decision, actualizado.estado) ?? dto.decision;
    await this.repo.registrarAuditoria(
      `legal:${dto.decision}${gerencia ? ":gerencia" : ""}`,
      `debida_diligencia:${actualizado.codigo}`,
      session.email,
      gerencia
        ? `Gerencia decidió ${titulo} sobre el expediente Observado por Legal`
        : observado
          ? "Legal registró Observado: el expediente queda pendiente de la decisión de Gerencia"
          : observar
            ? "Legal registró Requiere DD reforzada y solicitó la respuesta del cliente"
            : `Legal registró ${titulo} y devolvió el expediente a Logística`,
    );

    const metadata = {
      decisionLegal: dto.decision,
      gerencia,
      ...(comentarioInterno ? { comentarioInterno } : {}),
      ...(informeNuevo ? { informeLegalNombre, informeLegalUrl } : {}),
    };
    const evento = noApto
      ? {
          tipo: DD_HISTORIAL_TIPOS.LEGAL_RECHAZO,
          titulo: "Debida diligencia NO APTO por decisión de Gerencia",
          detalle: motivo ?? "Gerencia declaró NO APTO la debida diligencia.",
        }
      : observado
        ? {
            tipo: DD_HISTORIAL_TIPOS.LEGAL_OBSERVADO,
            titulo: "Observado por Legal",
            detalle: `${motivo ?? ""} Pendiente de la decisión de Gerencia.`.trim(),
          }
        : observar
          ? {
              tipo: DD_HISTORIAL_TIPOS.LEGAL_REQUIERE_DD,
              titulo: "Requiere DD reforzada",
              detalle: "Legal requiere información adicional: responde a sus comentarios desde tu debida diligencia.",
            }
          : dto.decision === DD_ACCIONES_LEGAL.CONFORME
            ? {
                tipo: DD_HISTORIAL_TIPOS.LEGAL_CONFORME,
                titulo: gerencia ? "Conforme por decisión de Gerencia" : "Conforme de Legal",
                detalle:
                  motivo ??
                  (gerencia
                    ? "Gerencia dio conformidad; el expediente vuelve a Logística."
                    : "Legal dio conformidad a la respuesta del cliente; el expediente vuelve a Logística."),
              }
            : {
                tipo: DD_HISTORIAL_TIPOS.LEGAL_APROBACION,
                titulo: "No requiere DD reforzada",
                detalle: motivo ?? "Legal indicó que no requiere DD reforzada; el expediente vuelve a Logística.",
              };
    await this.registrarHistorial(actualizado.id, {
      ...evento,
      area: DD_OBSERVACION_AREAS.LEGAL,
      estado: actualizado.estado,
      actor: session.email,
      metadata,
    });

    const destino =
      actualizado.emailRepresentante ??
      actualizado.empresa.representanteCorreo ??
      actualizado.empresa.emailContacto;
    if (destino && observar) {
      const observaciones = await this.repo.listarObservaciones(actualizado.id);
      await this.notificaciones.expedienteObservado({
        to: destino,
        codigo: actualizado.codigo,
        razonSocial: actualizado.empresa.razonSocial,
        observaciones: observaciones
          .filter((observacion) => observacion.estado === DD_OBSERVACION_ESTADOS.ABIERTA)
          .map((observacion) => observacion.texto),
        legal: true,
      });
    } else if (destino && noApto) {
      await this.notificaciones.expedienteRechazado({
        to: destino,
        codigo: actualizado.codigo,
        razonSocial: actualizado.empresa.razonSocial,
        motivo: actualizado.motivoLegal ?? actualizado.motivoRechazo,
      });
    }
    /* Legal termino su etapa: la DD vuelve a SIG (o Gerencia la cerro NO APTO). */
    if (sinObjecion || noApto) {
      await this.avisarSigLegal(actualizado, {
        decision: titulo,
        motivo,
        gerencia,
        noApto,
        revisor: session.email,
      });
    }

    return actualizado;
  }

  async panel(eventoId: string | undefined, session: DdSession): Promise<DdPanelData> {
    this.exigirPermiso(session, PERMISSIONS.DD_PANEL);
    return this.repo.resumenPanel(eventoId ?? this.eventoRequerido(session));
  }

  /** Matriz paginada de empresas del evento (panel). */
  async matriz(
    params: Omit<DdMatrizParams, "eventoId"> & { eventoId?: string },
    session: DdSession,
  ): Promise<DdMatrizResult> {
    this.exigirPermiso(session, PERMISSIONS.DD_PANEL);
    const eventoId = params.eventoId ?? this.eventoRequerido(session);
    return this.repo.listarMatriz({
      eventoId,
      page: Math.max(1, params.page),
      perPage: Math.min(DD_MATRIZ_PER_PAGE_MAX, Math.max(1, params.perPage)),
      search: params.search?.trim() || undefined,
      estado: params.estado,
      vinculo: params.vinculo,
      multiples: params.multiples,
    });
  }

  /** Catalogo maestro administrable: etiquetas, orden y disponibilidad. */
  async maestraDdListar(tipos: string[] | undefined, session: DdSession): Promise<DdMaestraItem[]> {
    this.exigirPermiso(session, PERMISSIONS.DD_VER);
    return this.repo.listarMaestraDd(tipos);
  }

  /** Bandeja de revision reputacional (Comunicaciones). */
  async reputacionListar(
    params: Omit<DdReputacionParams, "eventoId">,
    session: DdSession,
  ): Promise<DdReputacionResult> {
    this.exigirPermiso(session, PERMISSIONS.DD_REPUTACION);
    const eventoId = this.eventoRequerido(session);
    return this.repo.listarReputacion({
      eventoId,
      page: Math.max(1, params.page),
      perPage: Math.min(DD_PER_PAGE_MAX, Math.max(1, params.perPage)),
      search: params.search?.trim() || undefined,
      estado: params.estado,
      desde: params.desde,
      hasta: params.hasta,
      orden: params.orden,
    });
  }

  /** Marca el inicio de la revision reputacional de un vinculo. */
  async iniciarReputacion(
    id: string,
    session: DdSession,
  ): Promise<{ estado: string; vinculoId: string | null }> {
    this.exigirPermiso(session, PERMISSIONS.DD_REPUTACION);
    const actualizado = await this.repo.iniciarReputacion(id, session.email);
    if (!actualizado) throw new DomainError("Caso reputacional no encontrado", API_ERROR_CODES.NOT_FOUND, 404);
    await this.repo.registrarAuditoria(
      "reputacion:iniciar",
      `debida_diligencia_reputacion:${id}`,
      session.email,
      "Comunicaciones inició la revisión reputacional del vínculo.",
    );
    return actualizado;
  }

  /** Comunicaciones guarda observaciones y fuentes; SIG define el dictamen. */
  async reputacionObservar(dto: DdReputacionObservarRequestDTO, session: DdSession): Promise<void> {
    this.exigirPermiso(session, PERMISSIONS.DD_REPUTACION);
    if (dto.cerrar && !dto.resultado) {
      throw new DomainError(
        "Selecciona el resultado de Comunicaciones para cerrar la revisión",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const estado = dto.cerrar
      ? DD_REPUTACION_ESTADOS.CERRADA
      : DD_REPUTACION_ESTADOS.EN_ANALISIS;
    const comentario = dto.comentario?.trim() || null;
    const linkHallazgos = dto.linkHallazgos?.trim() || null;
    const actualizado = await this.repo.actualizarObservacionReputacion(dto.id, {
      estado,
      resultado: dto.resultado,
      comentario,
      linkHallazgos,
      revisor: session.email,
      cerrar: dto.cerrar,
    });
    if (dto.cerrar && actualizado.vinculoId && dto.resultado) {
      const observacionesMatriz = [comentario, linkHallazgos ? `Fuente: ${linkHallazgos}` : null]
        .filter(Boolean)
        .join("\n");
      await this.repo.actualizarObservacionMatriz(actualizado.vinculoId, {
        resultado: dto.resultado,
        observaciones: observacionesMatriz || null,
        responsable: session.email,
        fecha: dateUtils.now(),
      });
    }
    await this.repo.registrarAuditoria(
      "reputacion:observar",
      `debida_diligencia_reputacion:${dto.id}`,
      session.email,
      dto.cerrar
        ? "Comunicaciones cerró su revisión y la envió a SIG."
        : "Comunicaciones guardó un borrador de la revisión reputacional.",
    );
    if (dto.cerrar && dto.notificar) {
      await this.notificaciones.notificarLogistica(
        actualizado.derivadoPor,
        "Comunicaciones cerró la revisión reputacional y la envió a SIG.",
        DD_RUTAS.MATRIZ,
      );
    }
    await this.avisarSigReputacionCompleta(actualizado, estado, session.email);
  }

  /** Guarda el resultado de la revision reputacional. */
  async reputacionResolver(dto: DdReputacionResolverRequestDTO, session: DdSession): Promise<void> {
    this.exigirPermiso(session, PERMISSIONS.DD_REPUTACION);
    const resultado = dto.resultado;
    const estadoFinal = ddUtils.estadoReputacion(resultado, dto.cerrar);
    if (!estadoFinal) throw new DomainError("Resultado inválido", API_ERROR_CODES.VALIDATION, 400);

    const requiereFuente =
      resultado === DD_REPUTACION_RESULTADOS.OBSERVADO ||
      resultado === DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA ||
      resultado === DD_REPUTACION_RESULTADOS.CON_HALLAZGOS;
    const actualizado = await this.repo.actualizarReputacion(dto.id, {
      estado: estadoFinal,
      resultado,
      comentario: dto.comentario?.trim() || null,
      linkHallazgos: requiereFuente ? dto.linkHallazgos?.trim() || null : null,
      revisor: session.email,
      cerrar: dto.cerrar,
    });

    if (actualizado.vinculoId) {
      const dictamen =
        resultado === DD_REPUTACION_RESULTADOS.SIN_OBSERVACIONES ||
        resultado === DD_REPUTACION_RESULTADOS.SIN_HALLAZGOS
          ? {
              resultado: DD_MATRIZ_RESULTADOS.ACEPTADO,
              conclusion: DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES,
            }
          : resultado === DD_REPUTACION_RESULTADOS.OBSERVADO ||
              resultado === DD_REPUTACION_RESULTADOS.CON_HALLAZGOS
            ? {
                resultado: DD_MATRIZ_RESULTADOS.OBSERVADO,
                conclusion: DD_MATRIZ_CONCLUSIONES.OBSERVADO,
              }
            : resultado === DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA
              ? {
                  resultado: DD_MATRIZ_RESULTADOS.OBSERVADO,
                  conclusion: DD_MATRIZ_CONCLUSIONES.REQUIERE_DEBIDA_DILIGENCIA,
                }
              : {
                  resultado: DD_MATRIZ_RESULTADOS.OBSERVADO,
                  conclusion: DD_MATRIZ_CONCLUSIONES.EN_REVISION,
                };
      await this.repo.actualizarDictamenMatriz(actualizado.vinculoId, {
        ...dictamen,
        observaciones: dto.comentario?.trim() || null,
        responsable: session.email,
        fecha: dateUtils.now(),
      });
    }

    await this.repo.registrarAuditoria(
      "reputacion:resolver",
      `debida_diligencia_reputacion:${dto.id}`,
      session.email,
      `Comunicaciones registró el resultado ${resultado}${dto.cerrar ? " y cerró el caso" : ""}`,
    );
    if (dto.notificar) {
      await this.notificaciones.notificarLogistica(
        actualizado.derivadoPor,
        `Comunicaciones registró el resultado de la revisión reputacional: ${ddUtils.etiquetaReputacion(resultado)}.`,
        DD_RUTAS.MATRIZ,
      );
    }
    await this.avisarSigReputacionCompleta(actualizado, estadoFinal, session.email);
  }

  /**
   * Un solo aviso (correo + campana) a SIG cuando Comunicaciones cierra el ultimo vinculo pendiente
   * de la DD, con todos los vinculos derivados y su resultado. Solo en la transicion abierto -> cerrado:
   * volver a guardar un caso cerrado no repite el aviso. Si el aviso falla, el cierre se mantiene.
   */
  private async avisarSigReputacionCompleta(
    caso: DdReputacionCasoActualizado,
    estadoNuevo: string,
    revisor: string,
  ): Promise<void> {
    if (!ddUtils.reputacionPendiente(caso.estadoAnterior) || ddUtils.reputacionPendiente(estadoNuevo)) return;
    try {
      const resumen = await this.repo.resumenReputacionExpediente(caso.expedienteId);
      if (!resumen || resumen.pendientes > 0 || resumen.casos.length === 0) return;
      await this.notificaciones.notificarReputacionCompleta({
        codigo: resumen.codigo,
        razonSocial: resumen.razonSocial,
        revisor,
        vinculos: resumen.casos.map((item) => ({
          nombre: item.nombre,
          tipo: item.tipo,
          resultado: ddUtils.etiquetaResultadoReputacion(item.resultado),
        })),
        ruta: ddUtils.rutaMatriz(resumen.matrizEmpresaId),
      });
    } catch (e) {
      console.error("[dd-aviso-sig] reputacion", caso.expedienteId, e instanceof Error ? e.message : e);
    }
  }

  /**
   * Aviso (correo + campana) a SIG cuando Legal termina su etapa: devuelve la DD (No requiere DD
   * reforzada / Conforme) o Gerencia la cierra NO APTO. Si el aviso falla, la decision se mantiene.
   */
  private async avisarSigLegal(
    expediente: DdExpedienteEntity,
    datos: { decision: string; motivo: string | null; gerencia: boolean; noApto: boolean; revisor: string },
  ): Promise<void> {
    try {
      const matrizEmpresaId = await this.repo.idFilaEmpresaMatriz(expediente.id);
      await this.notificaciones.notificarLegalResuelto({
        codigo: expediente.codigo,
        razonSocial: expediente.empresa.razonSocial,
        ...datos,
        ruta: ddUtils.rutaMatriz(matrizEmpresaId),
      });
    } catch (e) {
      console.error("[dd-aviso-sig] legal", expediente.id, e instanceof Error ? e.message : e);
    }
  }
}

