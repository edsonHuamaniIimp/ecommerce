import type { IGessRepository } from "@/domain/ports/gess-repository";
import { randomUUID } from "node:crypto";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { StandEventPublisher } from "@/domain/ports/stand-events";
import type { IConfiguracionRepository } from "@/domain/ports/configuracion-repository";
import type { IEventoRepository } from "@/domain/ports/evento-repository";
import type { ContratoApplicationService } from "@/application/contratos/contrato-service";
import { ADMIN_USER_ID, API_ERROR_CODES, ESTADOS_EMPRESA, ESTADOS_PAGO_SOLICITUD, ESTADOS_SOLICITUD, ESTADOS_STAND, ESTADOS_STAND_LEGACY, IDIOMA_DEFAULT, MAX_AUSPICIOS_SOLICITUD, MAX_CUOTAS_PERSONALIZADAS, MAX_RESERVA_ADMIN_STANDS, MODOS_PAGO, MONEDAS, PERMISSIONS, ROLES_REVISION_ASOCIADO, TIPOS_COMPROBANTE, TIPOS_CONTRATO, TIPOS_DESCUENTO, TIPOS_DOCUMENTO_EMPRESA, TIPOS_DOCUMENTO_PERSONA, TIPOS_SOLICITUD, type TipoDescuento, type TipoDescuentoGlobal } from "@/lib/shared/constants";
import { areasRevisionLocal } from "@/lib/shared/utils/revision-areas";
import { isSgcEnabled } from "@/lib/server/sgc-config";
import { esEmpresaDuenaPreReserva } from "@/lib/shared/utils/estado-stand";
import type { EmpresaViewer } from "@/lib/shared/utils/estado-stand";
import { aplicarDescuentoMonto, aplicarDescuentoNeto, calcularImportes, descuentoMontoValido, descuentoPorcentajeValido, redondear2 } from "@/lib/shared/utils/importes";
import { convertirImporteEntreMonedas, convertirNeto, esMonedaContrato, tipoCambioValido, type MonedaContrato } from "@/lib/shared/utils/moneda";
import { esSolicitudConAuspicios } from "@/lib/shared/utils/tipo-solicitud";
import type { SolicitudAuspicioInput } from "@/domain/models/solicitud-auspicio";
import { configCuotasValida, cuotasCoincidenConfig, fechasCuotasEstructuralmenteValidas, modalidadDeCuotas, porcentajesValidos, planCuotasConFechas } from "@/lib/shared/utils/cuotas";
import { esStandComercialReservable, resolverPrecioStand } from "@/lib/shared/utils/precio-stand";
import { validarEmpresaReservaAdministrativa } from "@/lib/shared/utils/reserva-admin-readiness";
import { normalizarDocumentoPersona, normalizarTipoDocumentoPersona } from "@/lib/shared/utils/documento-persona";
import { esTipoContrato, resolverTipoContrato } from "@/lib/shared/utils/tipo-contrato";
import { getAppUrl } from "@/lib/server/app-url";
import { enviarEmailPlantilla } from "@/lib/server/email";
import { permiteCorreosSolicitud } from "@/lib/shared/utils/correos-solicitud";
import { resolverIdiomaDestinatario } from "@/application/idioma/resolver-idioma";
import { ALERTA_CLAVES } from "@/lib/shared/alert-templates";
import { DomainError } from "@/lib/server/router";
import type { PlanCuotasSolicitud } from "@/domain/models/entities";
import { planPorMontoSiCorresponde, type CuotaSolicitada } from "@/application/contratos/cuotas-por-monto";

/** Auspicio elegido del catalogo de KBServicios, con el importe pactado (neto, en `moneda`). */
export interface AuspicioAdminInput {
  tipoEvento: number;
  codigoEvento: number;
  codAuspicio: number;
  nombre: string;
  tipo: string;
  importe: number;
  moneda: MonedaContrato;
}

const BLOQUEADOS: string[] = [ESTADOS_STAND.EN_EVALUACION, ESTADOS_STAND.RESERVADO, ESTADOS_STAND_LEGACY.RESERVADO, ESTADOS_STAND_LEGACY.EN_EVALUACION];
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "ext_analistaprogramador3@iimp.org.pe";

export class ReservaApplicationService {
  constructor(
    private readonly gessRepo: IGessRepository,
    private readonly solicitudesRepo: ISolicitudesRepository | undefined,
    private readonly authRepo: IAuthRepository,
    private readonly standEvents?: StandEventPublisher,
    private readonly configuracionRepo?: IConfiguracionRepository,
    private readonly eventoRepo?: IEventoRepository,
    private readonly empresaRepo?: IEmpresaRepository,
    private readonly contratoService?: Pick<ContratoApplicationService, "generar">,
  ) {}

  /** Duracion configurada del hold; 25 minutos si no hay configuracion. */
  private async minutosHold(): Promise<number> {
    if (!this.configuracionRepo) return 25;
    try {
      return (await this.configuracionRepo.obtenerPortal())?.holdReservaMinutos ?? 25;
    } catch {
      return 25;
    }
  }

  /** Receptores internos del aviso de nueva solicitud; usa el fallback historico si no hay config. */
  private async destinatariosNuevaSolicitud(): Promise<string[]> {
    let configurados: string[] = [];
    if (this.configuracionRepo) {
      try {
        configurados = (await this.configuracionRepo.obtenerPortal())?.notificacionesSolicitudesEmails ?? [];
      } catch {
        configurados = [];
      }
    }
    const lista = configurados.length > 0 ? configurados : [ADMIN_EMAIL];
    return [...new Set(lista.map((email) => email.trim().toLowerCase()).filter(Boolean))];
  }

  /** Bloquea temporalmente los stands al abrir el wizard (todo o nada). */
  async crearHold(
    standIds: string[],
    eventoId: string,
    userSub: string,
    userEmail: string | undefined,
    minutos?: number,
  ): Promise<{ holdId: string; expiresAt: string; reservaEnMinutos: number }> {
    if (!userSub) throw new DomainError("Inicia sesion para reservar", "UNAUTHORIZED", 401);
    if (!eventoId) throw new DomainError("Evento requerido para bloquear stands", "VALIDATION", 400);
    const ids = [...new Set(standIds.filter(Boolean))];
    /* La empresa duena de una pre-reserva puede bloquear y reservar su propio stand. */
    const perfil = userEmail
      ? await this.authRepo.findPerfilByEmail(userEmail).catch(() => null)
      : null;
    const viewer: EmpresaViewer = {
      ruc: perfil?.empresa?.ruc ?? null,
      razonSocial: perfil?.empresa?.razonSocial ?? perfil?.nombreEmpresa ?? null,
    };
    const detalle = await Promise.all(ids.map((id) => this.gessRepo.findById(id)));
    const preReservadosPropios = detalle
      .filter((stand): stand is NonNullable<typeof stand> =>
        Boolean(stand && stand.eventoId === eventoId && stand.estado === ESTADOS_STAND.PRE_RESERVADO && esEmpresaDuenaPreReserva(stand, viewer)),
      )
      .map((stand) => stand.id);
    const duracion = minutos ?? await this.minutosHold();
    const holdId = randomUUID();
    const expiresAt = new Date(Date.now() + duracion * 60 * 1000);
    const resultado = await this.gessRepo.crearHold({
      standIds: ids,
      eventoId,
      holdId,
      userId: userSub,
      expiresAt,
      preReservadosPropios,
    });
    if (!resultado.ok) {
      throw new DomainError(
        `Los stands ya estan en proceso o reservados: ${resultado.conflictos.join(", ")}`,
        "CONFLICT",
        409,
      );
    }
    if (this.standEvents) {
      const detalle = await Promise.all([...new Set(standIds)].map((id) => this.gessRepo.findById(id)));
      const stands = detalle.filter((s): s is NonNullable<typeof s> => s !== null);
      await this.standEvents.standHold({
        eventoId,
        holdId,
        standIds: stands.map((s) => s.id),
        standCodes: stands.map((s) => s.standCode),
        expiresAt: expiresAt.toISOString(),
      }).catch(() => {});
    }
    return { holdId, expiresAt: expiresAt.toISOString(), reservaEnMinutos: duracion };
  }

  /** Libera un hold propio (al cerrar el wizard). */
  async liberarHold(holdId: string, userSub: string): Promise<number> {
    const stands = await this.gessRepo.liberarHold(holdId, userSub);
    if (stands.length > 0 && this.standEvents) {
      const eventoId = stands[0]?.eventoId;
      if (eventoId) {
        await this.standEvents.standReleased({
          eventoId,
          holdId,
          standIds: stands.map((s) => s.id),
          standCodes: stands.map((s) => s.standCode),
        }).catch(() => {});
      }
    }
    return stands.length;
  }

  /**
   * Reserva administrativa a nombre de una empresa.
   * Convierte stands disponibles o pre-reservados (incluso de otra empresa);
   * genera el contrato y, al firmar, la solicitud pasa a revision del Asociado.
   */
  async crearAdministrativa(input: {
    eventoId: string;
    empresaRuc: string;
    standIds: string[];
    /** Tipo de solicitud; por defecto `reserva_empresa`. Con auspicios: `reserva_empresa_auspicio`. */
    tipo?: string;
    /** Auspicios del catalogo externo; solo con `reserva_empresa_auspicio`. */
    auspicios?: AuspicioAdminInput[];
    moneda?: string;
    /** Comprobante elegido para la solicitud; si falta se usa el de la empresa. */
    tipoComprobante?: string;
    /** Plantilla de contrato; si falta se usa la del Operador Internacional. */
    tipoContrato?: string;
    /** Descuento comercial sobre el neto (0..100, hasta 2 decimales). */
    descuentoPorcentaje?: number;
    /** Descuento fijo sobre el neto, en la moneda del contrato. */
    descuentoMonto?: number;
    /** Descuento porcentual por stand; excluyente con el descuento global. */
    descuentosPorStand?: Array<{ standId: string; tipo: TipoDescuentoGlobal; valor: number }>;
    /** Stands y auspicios: cada cuota con su monto sin IGV (`montoNeto`), que manda sobre el porcentaje. */
    cuotas: CuotaSolicitada[];
    actorEmail: string;
  }): Promise<{ ok: boolean; message: string; solicitudId?: string; estado?: string; estadoPago?: string }> {
    if (!this.empresaRepo) {
      throw new DomainError("No esta configurado el repositorio de empresas", API_ERROR_CODES.INTERNAL, 500);
    }
    if (!this.solicitudesRepo) {
      throw new DomainError("No esta configurado el repositorio de solicitudes", API_ERROR_CODES.INTERNAL, 500);
    }
    if (input.standIds.length > MAX_RESERVA_ADMIN_STANDS) {
      throw new DomainError(
        `Maximo ${MAX_RESERVA_ADMIN_STANDS} stands por reserva administrativa`,
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }

    const tipoSolicitud = input.tipo ?? TIPOS_SOLICITUD.RESERVA_EMPRESA;
    const conAuspicios = esSolicitudConAuspicios(tipoSolicitud);
    const auspicios = input.auspicios ?? [];
    await this.validarAuspiciosAdministrativos({
      conAuspicios,
      auspicios,
      standIds: input.standIds,
      hayDescuentosPorStand: (input.descuentosPorStand ?? []).length > 0,
      eventoId: input.eventoId,
    });

    const empresa = await this.empresaRepo.findByRuc(input.empresaRuc.trim());
    if (!empresa) {
      throw new DomainError("Empresa no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    }
    if (empresa.estado !== ESTADOS_EMPRESA.ACTIVA) {
      throw new DomainError("La empresa no esta activa", API_ERROR_CODES.CONFLICT, 409);
    }

    const tipoComprobante = input.tipoComprobante ?? empresa.tipoComprobante;
    if (input.tipoContrato !== undefined && !esTipoContrato(input.tipoContrato)) {
      throw new DomainError("La plantilla de contrato no es valida.", API_ERROR_CODES.VALIDATION, 400);
    }
    /* El tipo con auspicios tiene su propio contrato (derivado del tipo, no elegible); el resto conserva el flujo previo. */
    if (!conAuspicios && input.tipoContrato === TIPOS_CONTRATO.OPERADOR_AUSPICIOS) {
      throw new DomainError("La plantilla de contrato no es valida.", API_ERROR_CODES.VALIDATION, 400);
    }
    const tipoContratoElegido = conAuspicios
      ? TIPOS_CONTRATO.OPERADOR_AUSPICIOS
      : resolverTipoContrato(input.tipoContrato, TIPOS_SOLICITUD.RESERVA_EMPRESA);
    const descuentoPorcentaje = input.descuentoPorcentaje ?? 0;
    const descuentoMonto = input.descuentoMonto ?? 0;
    const descuentosPorStand = input.descuentosPorStand ?? [];
    const idsDescuentoStand = new Set(descuentosPorStand.map((item) => item.standId));
    if (
      !descuentoPorcentajeValido(descuentoPorcentaje) ||
      !Number.isFinite(descuentoMonto) ||
      descuentoMonto < 0 ||
      (descuentoPorcentaje > 0 && descuentoMonto > 0) ||
      (descuentosPorStand.length > 0 && (descuentoPorcentaje > 0 || descuentoMonto > 0)) ||
      descuentosPorStand.some((item) =>
        item.tipo === TIPOS_DESCUENTO.PORCENTAJE
          ? !descuentoPorcentajeValido(item.valor)
          : !Number.isFinite(item.valor) || item.valor < 0,
      ) ||
      idsDescuentoStand.size !== descuentosPorStand.length
    ) {
      throw new DomainError(
        "Indica un solo tipo de descuento valido: global o porcentaje por stand, con maximo 2 decimales.",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const porcentajesCuotas = input.cuotas.map((cuota) => cuota.porcentaje);
    const fechasCuotas = input.cuotas.map((cuota) => cuota.fechaVencimiento);
    if (
      !porcentajesValidos(porcentajesCuotas, MAX_CUOTAS_PERSONALIZADAS) ||
      !fechasCuotasEstructuralmenteValidas(fechasCuotas)
    ) {
      throw new DomainError(
        "El cronograma debe tener cuotas que sumen 100% y fechas válidas en orden.",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    /* Stands y auspicios: el documento de la empresa impone el comprobante (RUC -> factura; ID extranjero -> boleta). */
    if (conAuspicios) {
      const obligado = empresa.tipoDocumento === TIPOS_DOCUMENTO_EMPRESA.RUC ? TIPOS_COMPROBANTE.FACTURA
        : empresa.tipoDocumento === TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO ? TIPOS_COMPROBANTE.BOLETA : null;
      if (obligado && tipoComprobante !== obligado) {
        throw new DomainError(
          obligado === TIPOS_COMPROBANTE.FACTURA ? "Una empresa con RUC se factura con factura." : "Una empresa extranjera se factura con boleta.",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
    }
    const readiness = validarEmpresaReservaAdministrativa(empresa, tipoComprobante, input.moneda ?? "");
    if (!readiness.ok) {
      throw new DomainError(
        `Faltan datos para crear el contrato y la factura: ${readiness.faltantes.join(", ")}`,
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const contactEmail =
      empresa.representanteCorreo ??
      empresa.emailContacto ??
      empresa.emailFacturacion ??
      undefined;
    /* Empresa extranjera (RUT/ID): la boleta va a la EMPRESA (tipo de documento 0), no a su representante. */
    const esEmpresaExtranjera = empresa.tipoDocumento === TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO;
    const esBoleta = tipoComprobante === TIPOS_COMPROBANTE.BOLETA && !esEmpresaExtranjera;
    /* Boleta a persona: el documento del titular puede ser DNI, carne o pasaporte (se conservan las letras). */
    const tipoDocumentoBoleta = normalizarTipoDocumentoPersona(
      empresa.representanteLegalTipoDocumento || TIPOS_DOCUMENTO_PERSONA.DNI,
    );
    const representanteDni = normalizarDocumentoPersona(tipoDocumentoBoleta, empresa.representanteLegalDni);
    const userSub = empresa.representanteUserId ?? undefined;

    const result = await this.crear({
      standIds: input.standIds,
      eventoId: input.eventoId,
      userSub,
      userEmail: contactEmail,
      actorEmail: input.actorEmail,
      omitirValidacionCronograma: true,
      datos: {
        razonSocial: esBoleta
          ? (empresa.representanteLegalNombre ?? empresa.razonSocial)
          : empresa.razonSocial,
        tipoDocumento: esBoleta ? tipoDocumentoBoleta : empresa.tipoDocumento,
        numeroDocumento: esBoleta ? representanteDni : empresa.ruc,
        email: contactEmail ?? "",
        tipoComprobante,
        direccion: empresa.direccionFiscal ?? undefined,
        telefono: empresa.telefono ?? undefined,
        contacto: empresa.representanteLegalNombre ?? undefined,
        representanteTipoDocumento: empresa.representanteLegalTipoDocumento ?? undefined,
      },
      moneda: input.moneda,
      cuotas: input.cuotas,
      descuentoPorcentaje,
      descuentoMonto,
      descuentosPorStand,
      tipo: tipoSolicitud,
      tipoContrato: tipoContratoElegido,
      auspicios,
      omitirRevisiones: true,
      requerirStandComercial: true,
      permitirPreReservaAjena: true,
    });

    if (!result.ok || !result.solicitudId) return result;
    if (!this.contratoService) {
      throw new DomainError("No esta configurado el servicio de contratos", API_ERROR_CODES.INTERNAL, 500);
    }

    /*
     * La reserva administrativa no pasa por revision del Asociado: se genera el
     * contrato de inmediato (con la plantilla propia de su tipo) y se habilita la
     * firma. El paso a Pendiente Pago ocurre recien cuando el cliente firma.
     */
    await this.contratoService.generar({
      solicitudId: result.solicitudId,
      userSub: userSub ?? "system",
      userEmail: contactEmail,
      userPermissions: [PERMISSIONS.ADMIN_FULL],
      cuotas: input.cuotas,
      contrato: {
        razonSocial: empresa.razonSocial,
        ruc: empresa.ruc,
        direccion: empresa.direccionFiscal ?? undefined,
        representante: empresa.representanteLegalNombre ?? undefined,
        tipoDocumentoRepresentante: empresa.representanteLegalTipoDocumento ?? undefined,
        representanteDni: empresa.representanteLegalDni ?? undefined,
        partidaElectronica: empresa.partidaElectronica ?? undefined,
      },
    });
    await this.solicitudesRepo.habilitarContrato(result.solicitudId);

    /*
     * La reserva administrativa nace con el pago pendiente y su Facturacion
     * creada para que sea visible en /dashboard/facturacion. El flujo de
     * revision/SGC queda separado en `estado`.
     */
    await this.solicitudesRepo.marcarOrdenPago(result.solicitudId);

    for (const standId of input.standIds) {
      await this.gessRepo.update(standId, { estado: ESTADOS_STAND.RESERVADO } as never);
    }

    return {
      ...result,
      estado: ESTADOS_SOLICITUD.PENDIENTE,
      estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO,
    };
  }

  /**
   * Reserva administrativa de stands y/o auspicios (tipo `reserva_empresa_auspicio`).
   * Los auspicios se consumen del catalogo externo; aqui solo se guarda su referencia.
   */
  async crearAdministrativaConAuspicios(
    input: Omit<Parameters<ReservaApplicationService["crearAdministrativa"]>[0], "tipo">,
  ): ReturnType<ReservaApplicationService["crearAdministrativa"]> {
    return this.crearAdministrativa({ ...input, tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO });
  }

  /** Reglas de la solicitud con auspicios: solo en su tipo, sin duplicados, importes validos y evento coherente. */
  private async validarAuspiciosAdministrativos(params: {
    conAuspicios: boolean;
    auspicios: AuspicioAdminInput[];
    standIds: string[];
    hayDescuentosPorStand: boolean;
    eventoId: string;
  }): Promise<void> {
    const { conAuspicios, auspicios, standIds, hayDescuentosPorStand, eventoId } = params;
    const invalido = (message: string) => new DomainError(message, API_ERROR_CODES.VALIDATION, 400);
    if (!conAuspicios && auspicios.length > 0) {
      throw invalido("Los auspicios solo se registran en una solicitud de stands y auspicios.");
    }
    if (conAuspicios && standIds.length === 0 && auspicios.length === 0) {
      throw invalido("Selecciona al menos un stand o un auspicio.");
    }
    if (auspicios.length > MAX_AUSPICIOS_SOLICITUD) {
      throw invalido(`Maximo ${MAX_AUSPICIOS_SOLICITUD} auspicios por solicitud.`);
    }
    if (new Set(auspicios.map((a) => a.codAuspicio)).size !== auspicios.length) {
      throw invalido("Hay auspicios repetidos en la solicitud.");
    }
    if (auspicios.some((a) => !esMonedaContrato(a.moneda) || !Number.isFinite(a.importe) || a.importe <= 0)) {
      throw invalido("Cada auspicio debe tener un importe mayor a cero y una moneda valida.");
    }
    if (standIds.length === 0 && hayDescuentosPorStand) {
      throw invalido("No hay stands a los que aplicar descuentos por stand.");
    }
    if (auspicios.length > 0 && this.eventoRepo) {
      const evento = await this.eventoRepo.findById(eventoId).catch(() => null);
      if (evento && auspicios.some((a) => a.tipoEvento !== evento.tipoEvento || a.codigoEvento !== evento.codigoEvento)) {
        throw invalido("Hay auspicios que no pertenecen al evento de la solicitud.");
      }
    }
  }

  /**
   * Snapshot del plan de cuotas de una solicitud nueva: neto de lista, descuento (global o por stand), importes y
   * cuotas (por porcentaje o, en stands y auspicios, por monto sin IGV). Lanza si algo no es valido.
   */
  private planDeLaSolicitud(params: {
    request: Parameters<ReservaApplicationService["crear"]>[0];
    cuotas: CuotaSolicitada[];
    validos: Array<{ dbId: string; standCode: string; precio: number }>;
    moneda: MonedaContrato;
    tipoCambio: number;
    netoAuspicios: number;
    configCuotas: Parameters<typeof configCuotasValida>[0];
  }): PlanCuotasSolicitud {
    const { request, cuotas, validos, moneda, tipoCambio, netoAuspicios, configCuotas } = params;
    const netoUsd = validos.reduce((total, stand) => total + stand.precio, 0);
    const netoLista = redondear2(convertirNeto(netoUsd, moneda, tipoCambio) + netoAuspicios);
    const descuentoPorcentaje = request.descuentoPorcentaje ?? 0;
    const descuentoMontoSolicitado = request.descuentoMonto ?? 0;
    if (descuentoPorcentaje > 0 && descuentoMontoSolicitado > 0) {
      throw new DomainError(
        "Indica un solo tipo de descuento: porcentaje o monto fijo.",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    if (descuentoMontoSolicitado > 0 && !descuentoMontoValido(netoLista, descuentoMontoSolicitado)) {
      throw new DomainError(
        "El descuento fijo debe ser mayor a 0, tener maximo 2 decimales y no superar el neto.",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const descuentosSolicitados = request.descuentosPorStand ?? [];
    let neto: number;
    let descuentoTipoSnapshot: TipoDescuento;
    let descuentoValorSnapshot: number;
    let descuentosDetalle: Array<{
      standId: string;
      standCode: string;
      precio: number;
      tipo: TipoDescuentoGlobal;
      valor: number;
      porcentaje: number;
      descuentoMonto: number;
      neto: number;
    }> | undefined;

    if (descuentosSolicitados.length > 0) {
      const idsValidos = new Set(validos.map((stand) => stand.dbId));
      const mapaDescuentos = new Map<string, { tipo: TipoDescuentoGlobal; valor: number }>();
      for (const item of descuentosSolicitados) {
        if (!idsValidos.has(item.standId)) {
          throw new DomainError(
            "Un descuento por stand referencia un stand que no pertenece a la solicitud.",
            API_ERROR_CODES.VALIDATION,
            400,
          );
        }
        if (mapaDescuentos.has(item.standId)) {
          throw new DomainError("Hay descuentos duplicados para el mismo stand.", API_ERROR_CODES.VALIDATION, 400);
        }
        mapaDescuentos.set(item.standId, { tipo: item.tipo, valor: item.valor });
      }
      descuentosDetalle = validos.map((stand) => {
        const descuento = mapaDescuentos.get(stand.dbId);
        const precio = convertirNeto(stand.precio, moneda, tipoCambio);
        if (
          descuento?.tipo === TIPOS_DESCUENTO.MONTO &&
          !descuentoMontoValido(precio, descuento.valor)
        ) {
          throw new DomainError(
            `El descuento fijo del stand ${stand.standCode} no puede superar su precio neto.`,
            API_ERROR_CODES.VALIDATION,
            400,
          );
        }
        const netoStand = !descuento
          ? precio
          : descuento.tipo === TIPOS_DESCUENTO.MONTO
            ? aplicarDescuentoMonto(precio, descuento.valor)
            : aplicarDescuentoNeto(precio, descuento.valor);
        return {
          standId: stand.dbId,
          standCode: stand.standCode,
          precio,
          tipo: descuento?.tipo ?? TIPOS_DESCUENTO.PORCENTAJE,
          valor: descuento?.valor ?? 0,
          porcentaje: descuento?.tipo === TIPOS_DESCUENTO.PORCENTAJE ? descuento.valor : 0,
          descuentoMonto: redondear2(precio - netoStand),
          neto: netoStand,
        };
      });
      /* El descuento por stand no alcanza a los auspicios: entran a precio pactado. */
      neto = redondear2(descuentosDetalle.reduce((total, item) => total + item.neto, 0) + netoAuspicios);
      descuentoTipoSnapshot = TIPOS_DESCUENTO.POR_STAND;
      descuentoValorSnapshot = 0;
    } else {
      neto = descuentoMontoSolicitado > 0
        ? aplicarDescuentoMonto(netoLista, descuentoMontoSolicitado)
        : aplicarDescuentoNeto(netoLista, descuentoPorcentaje);
      descuentoTipoSnapshot = descuentoMontoSolicitado > 0 ? TIPOS_DESCUENTO.MONTO : TIPOS_DESCUENTO.PORCENTAJE;
      descuentoValorSnapshot = descuentoMontoSolicitado > 0 ? descuentoMontoSolicitado : descuentoPorcentaje;
    }
    const importes = calcularImportes(neto);
    if (!(neto > 0)) {
      throw new DomainError(
        "El descuento no puede dejar el total del contrato en cero.",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    /* Stands y auspicios: el monto sin IGV de cada cuota manda (debe sumar exactamente el neto). */
    const porMonto = planPorMontoSiCorresponde(request.tipo, cuotas, importes.valorVenta, moneda);
    const porcentajes = porMonto ? porMonto.cuotas.map((cuota) => cuota.porcentaje) : cuotas.map((cuota) => cuota.porcentaje);
    const fechas = cuotas.map((cuota) => cuota.fechaVencimiento);
    return {
      modalidad: request.omitirValidacionCronograma || configCuotasValida(configCuotas)
        ? MODOS_PAGO.PERSONALIZADO
        : modalidadDeCuotas(porcentajes),
      cuotas: porMonto ? porMonto.cuotas : planCuotasConFechas(importes.total, porcentajes, fechas),
      ...(porMonto ? { modoCuotas: porMonto.modoCuotas } : {}),
      moneda,
      tipoCambio,
      descuentoPorcentaje,
      descuentoTipo: descuentoTipoSnapshot,
      descuentoValor: descuentoValorSnapshot,
      ...(descuentosDetalle ? { descuentosPorStand: descuentosDetalle } : {}),
      netoLista,
      descuentoMonto: redondear2(netoLista - neto),
      netoDescontado: neto,
      igv: importes.igv,
      total: importes.total,
    };
  }

  async crear(request: {
    /** Auspicios (solo solicitud administrativa con auspicios); su neto se suma al plan de cuotas. */
    auspicios?: AuspicioAdminInput[];
    standIds: string[];
    documentos?: string[];
    /** Cronograma elegido en el wizard: snapshot para el contrato final (stands y auspicios: con monto sin IGV). */
    cuotas?: CuotaSolicitada[];
    datos?: {
      razonSocial: string;
      tipoDocumento: string;
      numeroDocumento: string;
      email: string;
      tipoComprobante?: string;
      direccion?: string;
      telefono?: string;
      contacto?: string;
      representanteTipoDocumento?: string;
    };
    userEmail?: string;
    userSub?: string;
    /** Moneda elegida para el contrato (USD | PEN). Default USD. */
    moneda?: string;
    /** Tipo de solicitud con flujo propio. Null/undefined = flujo regular. */
    tipo?: string | null;
    /** Plantilla de contrato persistida en la solicitud (null = se deduce del tipo). */
    tipoContrato?: string | null;
    /** Evento de la sesion: los stands deben pertenecer a el. */
    eventoId?: string;
    /** Hold creado al abrir el wizard; se convierte en reserva. */
    holdId?: string;
    /** IP del request para auditoria. */
    ip?: string | null;
    /** Reserva administrativa: no crea revisiones locales ni SGC. */
    omitirRevisiones?: boolean;
    /** Reserva administrativa: exige bloque 3D y precio comercial explícito. */
    requerirStandComercial?: boolean;
    /** Reserva administrativa: el admin puede convertir una pre-reserva de otra empresa. */
    permitirPreReservaAjena?: boolean;
    /** Reserva administrativa: permite un cronograma propio aunque la empresa tenga uno configurado. */
    omitirValidacionCronograma?: boolean;
    /** Descuento comercial sobre el neto; solo aplica a la reserva administrativa. */
    descuentoPorcentaje?: number;
    /** Descuento fijo sobre el neto; excluyente con el porcentaje. */
    descuentoMonto?: number;
    /** Descuento porcentual por stand; excluyente con el descuento global. */
    descuentosPorStand?: Array<{ standId: string; tipo: TipoDescuentoGlobal; valor: number }>;
    /** Actor que ejecuta la operacion (admin), distinto del titular de la solicitud. */
    actorEmail?: string;
  }): Promise<{ ok: boolean; message: string; conflicted?: string[]; solicitudId?: string }> {
    const conflicted: string[] = [];
    const standCodes: string[] = [];
    const contactEmail = request.userEmail || request.datos?.email;
    const idsUnicos = [...new Set(request.standIds)];

    // Fase 1: validar todo antes de mutar (existencia, evento y estado).
    const validos: Array<{ dbId: string; standCode: string; precio: number }> = [];
    let eventoComun: string | null = request.eventoId ?? null;

    /* Empresa del solicitante: le permite reservar su propia pre-reserva (dueño). */
    const perfil = request.userEmail
      ? await this.authRepo.findPerfilByEmail(request.userEmail).catch(() => null)
      : null;
    const configCuotas = perfil?.empresa?.configCuotas ?? null;
    const ahora = new Date();
    const viewer: EmpresaViewer = {
      ruc: perfil?.empresa?.ruc ?? null,
      razonSocial: perfil?.empresa?.razonSocial ?? perfil?.nombreEmpresa ?? null,
    };

    for (const dbId of idsUnicos) {
      const stand = await this.gessRepo.findById(dbId);
      if (!stand) {
        conflicted.push("Stand no encontrado");
        continue;
      }
      if (!stand.eventoId) {
        conflicted.push(`${stand.standCode} no tiene evento asignado`);
        continue;
      }
      if (eventoComun === null) eventoComun = stand.eventoId;
      if (stand.eventoId !== eventoComun) {
        conflicted.push(`${stand.standCode} no pertenece al evento actual`);
        continue;
      }
      if (stand.holdExpiresAt && stand.holdExpiresAt > ahora && stand.holdUserId !== request.userSub) {
        conflicted.push(`${stand.standCode} esta en proceso por otra empresa`);
        continue;
      }
      if (stand.estado && BLOQUEADOS.includes(stand.estado)) {
        const label = stand.estado === ESTADOS_STAND.RESERVADO || stand.estado === ESTADOS_STAND_LEGACY.RESERVADO ? "Reservado" : "En evaluacion";
        conflicted.push(`${stand.standCode} ya esta en estado ${label}`);
        continue;
      }
      /* Pre-reserva: solo la empresa dueña (RUC/SIE/razon social) puede reservarla,
         salvo que un admin la convierta a nombre de otra empresa. */
      if (stand.estado === ESTADOS_STAND.PRE_RESERVADO && !request.permitirPreReservaAjena && !esEmpresaDuenaPreReserva(stand, viewer)) {
        conflicted.push(`${stand.standCode} esta pre-reservado para otra empresa`);
        continue;
      }
      if (request.requerirStandComercial && !esStandComercialReservable(stand)) {
        conflicted.push(`${stand.standCode} no tiene precio comercial o bloque 3D`);
        continue;
      }
      validos.push({ dbId: stand.id, standCode: stand.standCode, precio: resolverPrecioStand(stand) });
      standCodes.push(stand.standCode);
    }

    if (conflicted.length > 0) {
      return { ok: false, message: "Conflicto", conflicted };
    }

    /* El cronograma de la empresa es la fuente de verdad. Se valida antes de
     * mutar los stands: si el cliente manipula cuotas/fechas o la configuracion
     * cambio mientras el wizard estaba abierto, no debe quedar una solicitud
     * huerfana con el stand bloqueado. */
    if (!request.omitirValidacionCronograma && configCuotasValida(configCuotas)) {
      const cuotasSolicitadas = (request.cuotas ?? []).map((cuota) => ({
        porcentaje: cuota.porcentaje,
        fechaVencimiento: cuota.fechaVencimiento,
      }));
      if (!cuotasCoincidenConfig(cuotasSolicitadas, configCuotas)) {
        return {
          ok: false,
          message: "El cronograma de pago no coincide con la configuracion vigente del IIMP. Refresca la pagina para continuar.",
          conflicted: standCodes,
        };
      }
    }

    const monedaSolicitada = request.moneda ?? MONEDAS.USD;
    if (!esMonedaContrato(monedaSolicitada)) {
      return { ok: false, message: "Moneda no valida", conflicted: standCodes };
    }
    const moneda: MonedaContrato = monedaSolicitada;
    let tipoCambio = 1;
    if (moneda === MONEDAS.PEN) {
      const evento = eventoComun && this.eventoRepo
        ? await this.eventoRepo.findById(eventoComun).catch(() => null)
        : null;
      const tcEvento = evento?.tipoCambio;
      if (!tipoCambioValido(tcEvento)) {
        return {
          ok: false,
          message: "El evento no tiene un tipo de cambio configurado para contratos en soles.",
          conflicted: standCodes,
        };
      }
      tipoCambio = tcEvento;
    }

    /* Auspicios: se convierten a la moneda de la solicitud antes de mutar nada. */
    const auspiciosSolicitados = request.auspicios ?? [];
    let auspiciosPersistir: SolicitudAuspicioInput[] = [];
    if (auspiciosSolicitados.length > 0) {
      let tcConversion: number | null = moneda === MONEDAS.PEN ? tipoCambio : null;
      if (tcConversion === null && auspiciosSolicitados.some((a) => a.moneda !== moneda)) {
        const evento = eventoComun && this.eventoRepo
          ? await this.eventoRepo.findById(eventoComun).catch(() => null)
          : null;
        tcConversion = tipoCambioValido(evento?.tipoCambio) ? evento.tipoCambio : null;
        if (tcConversion === null) {
          return {
            ok: false,
            message: "El evento no tiene un tipo de cambio configurado para convertir los auspicios.",
            conflicted: standCodes,
          };
        }
      }
      auspiciosPersistir = auspiciosSolicitados.map((a) => ({
        tipoEvento: a.tipoEvento,
        codigoEvento: a.codigoEvento,
        codAuspicio: a.codAuspicio,
        nombre: a.nombre,
        tipo: a.tipo,
        importe: a.importe,
        moneda: a.moneda,
        importeContrato: convertirImporteEntreMonedas(a.importe, a.moneda, moneda, tcConversion),
      }));
    }
    const netoAuspicios = redondear2(auspiciosPersistir.reduce((total, a) => total + a.importeContrato, 0));

    /* Plan de cuotas (descuentos y, en stands y auspicios, montos por cuota): se valida ANTES de mutar los stands. */
    const planSolicitud = request.cuotas && request.cuotas.length > 0
      ? this.planDeLaSolicitud({ request, cuotas: request.cuotas, validos, moneda, tipoCambio, netoAuspicios, configCuotas })
      : null;

    // Fase 2: aplicar los cambios solo si todo paso la validacion.
    if (request.holdId) {
      const holdValido = request.userSub
        ? await this.gessRepo.validarHold(idsUnicos, request.holdId, request.userSub)
        : false;
      if (!holdValido) {
        return { ok: false, message: "El bloqueo temporal expiro. Vuelve a seleccionar los stands.", conflicted: standCodes };
      }
    }
    const createdStandIds: string[] = [];
    const estadosPrevios = new Map<string, string | null>();
    for (const { dbId } of validos) {
      const stand = await this.gessRepo.findById(dbId);
      estadosPrevios.set(dbId, stand?.estado ?? null);
      await this.gessRepo.update(dbId, {
        estado: ESTADOS_STAND.EN_EVALUACION,
        email: contactEmail ?? null,
        userId: request.userSub ?? null,
        documentos: request.documentos,
        holdId: null,
        holdUserId: null,
        holdExpiresAt: null,
      } as never);
      createdStandIds.push(dbId);
    }

    if (eventoComun && this.standEvents && createdStandIds.length > 0) {
      await this.standEvents.standReservado({
        eventoId: eventoComun,
        standIds: createdStandIds,
        standCodes,
      }).catch(() => {});
    }

    let solicitudId: string | undefined;
    if (this.solicitudesRepo) {
      try {
        /* Snapshot fiscal del paso 1: fuente del payload de reserva del IIMP. */
        const snapshot = request.datos
          ? {
              tipoComprobante: request.datos.tipoComprobante ?? null,
              tipoDocumento: request.datos.tipoDocumento,
              numeroDocumento: request.datos.numeroDocumento,
              razonSocial: request.datos.razonSocial,
              direccion: request.datos.direccion ?? null,
              telefono: request.datos.telefono ?? null,
              contacto: request.datos.contacto ?? null,
              representanteTipoDocumento: request.datos.representanteTipoDocumento ?? null,
              email: request.datos.email,
            }
          : null;
        solicitudId = await this.solicitudesRepo.crearSolicitud(
          createdStandIds,
          request.userSub,
          contactEmail ?? undefined,
          snapshot,
          { actor: request.actorEmail ?? request.userSub ?? null, ip: request.ip ?? null },
          { moneda, tipoCambio },
          request.tipo,
          request.tipoContrato ?? null,
        );
        if (auspiciosPersistir.length > 0) await this.solicitudesRepo.guardarAuspicios(solicitudId, auspiciosPersistir);
        if (!request.omitirRevisiones) {
          for (const area of areasRevisionLocal([], { sgcEnabled: isSgcEnabled() })) {
            await this.solicitudesRepo.crearRevisionInicial(solicitudId, area);
          }
        }

        /* Snapshot del cronograma elegido (calculado y validado antes de mutar): el contrato se genera al final. */
        if (planSolicitud) await this.solicitudesRepo.guardarPlanCuotas(solicitudId, planSolicitud);

        // Alerta a los revisores del nivel local "Asociado" (unifica Logistica + Comunicacion).
        for (const rol of ROLES_REVISION_ASOCIADO) {
          this.solicitudesRepo.crearAlertaRevision({
            rol,
            solicitudId,
            clave: ALERTA_CLAVES.NUEVA_SOLICITUD_REVISION,
            datos: { stands: standCodes.join(", ") },
          }).catch(() => {});
        }

        const esMultiple = createdStandIds.length > 1;
        if (esMultiple && request.userSub) {
          try {
            await this.solicitudesRepo.crearAlertaReserva({
              userId: request.userSub,
              solicitudId,
              tipo: "reserva_multiple",
              clave: ALERTA_CLAVES.SOLICITUD_MULTIPLE_CLIENTE,
              datos: { total: createdStandIds.length, stands: standCodes.join(", ") },
              url: `${getAppUrl()}/dashboard/mis-solicitudes?id=${solicitudId}`,
            });
            await this.solicitudesRepo.crearAlertaReserva({
              userId: ADMIN_USER_ID,
              solicitudId,
              tipo: "reserva_multiple",
              clave: ALERTA_CLAVES.SOLICITUD_MULTIPLE_ADMIN,
              datos: { total: createdStandIds.length, stands: standCodes.join(", ") },
              url: `${getAppUrl()}/dashboard/solicitudes?id=${solicitudId}`,
            });
          } catch { /* ok */ }
        }
      } catch (err) {
        // No ocultar el fallo: si no se crea la solicitud, los stands no deben
        // quedar bloqueados en un estado sin expediente.
        console.error("[reserva] Error al crear solicitud/revisiones iniciales:", err);
        if (err instanceof DomainError && err.status < 500) {
          throw err;
        }
        if (!solicitudId) {
          for (const dbId of createdStandIds) {
            await this.gessRepo.update(dbId, {
              estado: estadosPrevios.get(dbId) ?? ESTADOS_STAND.DISPONIBLE,
            } as never).catch(() => {});
          }
        }
        throw new DomainError(
          "No se pudo crear la solicitud. Intenta nuevamente o revisa el registro del servidor.",
          API_ERROR_CODES.INTERNAL,
          500,
        );
      }
    }

    if (contactEmail && permiteCorreosSolicitud(request.tipo)) {
      const idiomaCliente = await resolverIdiomaDestinatario(this.authRepo, contactEmail);
      enviarEmailPlantilla({
        to: contactEmail,
        plantilla: "reserva-confirmacion",
        idioma: idiomaCliente,
        datos: {
          standCodes: standCodes.join(", "),
          razonSocial: request.datos?.razonSocial || "-",
          documento: `${request.datos?.tipoDocumento || ""} ${request.datos?.numeroDocumento || ""}`.trim() || "-",
          esMultiple: createdStandIds.length > 1,
          solicitudId,
        },
      }).catch(() => {});
      const destinatarios = await this.destinatariosNuevaSolicitud();
      const correoCliente = contactEmail.trim().toLowerCase();
      for (const destinatario of destinatarios) {
        if (destinatario === correoCliente) continue;
        enviarEmailPlantilla({
          to: destinatario,
          plantilla: "reserva-admin",
          idioma: IDIOMA_DEFAULT,
          datos: {
            standCodes: standCodes.join(", "),
            razonSocial: request.datos?.razonSocial || "-",
            documento: `${request.datos?.tipoDocumento || ""} ${request.datos?.numeroDocumento || ""}`.trim() || "-",
            emailCliente: contactEmail,
            solicitudId,
          },
        }).catch(() => {});
      }
    }

    const detalleMensaje = [
      standCodes.length > 0 ? `${standCodes.length} stand(s) reservados` : null,
      auspiciosPersistir.length > 0 ? `${auspiciosPersistir.length} auspicio(s) registrados` : null,
    ].filter(Boolean).join(" y ");
    return { ok: true, message: detalleMensaje || "Solicitud creada", solicitudId };
  }
}
