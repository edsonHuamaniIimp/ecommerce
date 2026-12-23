import type { SolicitudRow, RevisionEntity, RevisionHistorialEntity, ReevaluacionEntity, PlanCuotasSolicitud, DatosFacturacionSolicitud } from "../models/entities";
import type { SolicitudAuspicioEntity, SolicitudAuspicioInput } from "../models/solicitud-auspicio";
import type { EmpresasContratoPersistir } from "../models/empresas-contrato";
import type { AlertaClave, AlertaDatos } from "@/lib/shared/alert-templates";
import type { CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";
import type { ContratoTitular, SolicitudesFiltroTipo } from "@/lib/shared/constants";

/** Un cambio del cronograma de cuotas hecho desde Solicitudes (solicitud_cuota_version). */
export interface SolicitudCuotaVersionRow {
  id: string;
  /** Version reemplazada (1 = original); la nueva es `version + 1`. */
  version: number;
  cuotasAnteriores: CuotaCronograma[];
  cuotasNuevas: CuotaCronograma[];
  total: number;
  motivo: string;
  createdBy: string | null;
  createdAt: string;
}

/** Cambio de cuotas de una solicitud regular, con el contrato ya generado. */
export interface EdicionCuotasSolicitudData {
  /** Cronograma leido al validar: si cambio desde entonces, no se pisa. */
  anteriores: CuotaCronograma[];
  nuevas: CuotaCronograma[];
  plan: PlanCuotasSolicitud;
  /** Contrato nuevo del administrador; null = la solicitud aun no tiene contrato. */
  contrato: { url: string; nombre: string } | null;
  motivo: string;
  actor: string;
}

/** Cronograma de la facturacion activa de una solicitud (lo que el cliente ve en Mis pagos). */
export interface CronogramaFacturacionSolicitud {
  facturacionId: string;
  total: number;
  cuotas: CuotaCronograma[];
}

/** Resultado de cambiar las cuotas desde Solicitudes. */
export interface EdicionCuotasSolicitudResultado {
  versionVigente: number;
  firmasReemplazadas: number;
  firmaHabilitada: boolean;
  /** Tambien se reemplazaron las cuotas de la facturacion (estaba en Facturacion sin movimientos). */
  facturacionActualizada: boolean;
}

export interface PaisConteo {
  /** Pais ISO alpha-2; null cuando la empresa no tiene pais. */
  pais: string | null;
  solicitudes: number;
}

export interface SolicitudesListParams {
  eventoId: string;
  page: number;
  perPage: number;
  search?: string;
  userId?: string;
  /** Estado calculado de la solicitud (ESTADOS_SOLICITUD). */
  estado?: string;
  /** Filtro por empresa (contiene, case-insensitive). */
  empresa?: string;
  /** Empresa exacta del modo "Ver como" (solo admin). */
  empresaId?: string;
  /** Filtro por codigo de stand (contiene, case-insensitive). */
  standCode?: string;
  /** Pais ISO alpha-2 de la empresa vinculada. */
  pais?: string;
  /** Area de revision con estado pendiente (REVISION_AREAS). */
  areaPendiente?: string;
  /** Situacion del expediente SGC. */
  sgc?: "con" | "sin" | "observado" | "rechazado";
  /** Contrato generado/firmado: solo solicitudes que aun no lo tienen. */
  contrato?: "sin_generado" | "sin_firmado";
  /** Solo solicitudes con documentos observados por el revisor. */
  docsObservados?: boolean;
  /** Origen de la observacion cuando el estado es OBSERVADO. */
  observadoPor?: "asociado" | "legal";
  /** Origen de la solicitud: regular (tipo nulo) o reserva administrativa. */
  tipo?: SolicitudesFiltroTipo;
  /** Rango por fecha de creacion (YYYY-MM-DD, hora Lima). */
  desde?: string;
  hasta?: string;
  orden?: "recientes" | "antiguos";
  /** Moneda del contrato (MONEDAS_SOLICITUD). */
  moneda?: string;
}

export interface SolicitudesPaginatedResult {
  data: SolicitudRow[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

/** Opciones de `marcarOrdenPago`. */
export interface OpcionesOrdenPago {
  /**
   * Orden generada por el sistema (aprobacion del SGC, bypass, contrato firmado por cliente y Gerencia,
   * aprobacion sin SGC): solo crea la Facturacion en el flujo regular (la primera vez). En pabellones
   * internacionales y auspicios/stands la Facturacion nace al registrar la reserva: solo actualiza la activa.
   * No recrea la Facturacion que se dio de baja ni la de una solicitud dada de baja.
   * La orden manual ("Generar orden de pago") no la usa: si puede recrear la Facturacion dada de baja,
   * pero sobre una solicitud dada de baja se rechaza (409).
   */
  automatica?: boolean;
  /**
   * Facturacion anticipada (alquiler regular): usuario que pasa la solicitud a Facturacion antes de que
   * el SGC apruebe. Marca la solicitud en la misma transaccion que crea la Facturacion.
   */
  anticipadaPor?: string;
}

export interface ISolicitudesRepository {
  listar(params: SolicitudesListParams): Promise<SolicitudesPaginatedResult>;
  /** IDs de las solicitudes de una empresa (por usuarios vinculados o RUC/SIE), para regenerar contratos. */
  listarIdsPorEmpresa(empresaId: string, ruc: string | null, sieCode: string | null): Promise<string[]>;
  /** Conteo por pais para ordenar el filtro sin alterar la paginacion de la bandeja. */
  paisesConteo?(params: { eventoId: string; incluirInactivas?: boolean; tipo?: SolicitudesFiltroTipo }): Promise<PaisConteo[]>;
  detalle(solicitudId: string): Promise<SolicitudRow | null>;
  /** Filas completas (como la bandeja) de varias solicitudes, en el orden de `ids`; omite las que no existen. */
  listarPorIds(ids: string[]): Promise<SolicitudRow[]>;
  crearOActualizarRevision(data: {
    solicitudId: string;
    area: string;
    estado: string;
    comentario?: string;
    reviewerEmail: string;
  }): Promise<RevisionEntity>;
  crearRevisionInicial(solicitudId: string, area: string): Promise<RevisionEntity>;
    crearSolicitud(
      standIds: string[],
      userId?: string,
      email?: string,
      datosFacturacion?: DatosFacturacionSolicitud | null,
      auditoria?: { actor?: string | null; ip?: string | null },
      moneda?: { moneda: string; tipoCambio: number | null },
      tipo?: string | null,
      tipoContrato?: string | null,
      /** true = el cliente no ve las fechas de vencimiento de las cuotas (contrato y web). */
      ocultarFechasCuotas?: boolean,
    ): Promise<string>;
  /** Pivote solicitud-auspicio: guarda las referencias y snapshots de los auspicios de la solicitud. */
  guardarAuspicios(solicitudId: string, auspicios: SolicitudAuspicioInput[]): Promise<void>;
  /** Auspicios activos de la solicitud. */
  listarAuspicios(solicitudId: string): Promise<SolicitudAuspicioEntity[]>;
  touchAuditoria(solicitudId: string, actor: string | null, ip: string | null): Promise<void>;
  crearAlertaReserva(data: { userId: string; tipo: string; clave: AlertaClave; datos: AlertaDatos; url?: string; solicitudId?: string }): Promise<void>;
  crearReevaluacion(solicitudId: string, estado: string, motivo: string | null, documentos: unknown, createdBy: string): Promise<ReevaluacionEntity>;
  tieneReevaluacionPendiente(solicitudId: string): Promise<boolean>;
  atenderReevaluacionAprobacion(reevaluacionId: string, reviewerEmail: string): Promise<void>;
  atenderReevaluacionRechazo(reevaluacionId: string, reviewerEmail: string): Promise<void>;
  /** Da de baja la solicitud, libera sus stands y da de baja su Facturacion sin movimientos (pagos, comprobantes o factura solicitada). */
  darDeBajaSolicitud(solicitudId: string, autor: string): Promise<void>;
  /** Genera o actualiza la orden de pago (Facturacion). Manual sobre una solicitud dada de baja: `DomainError` 409. */
  marcarOrdenPago(solicitudId: string, opciones?: OpcionesOrdenPago): Promise<void>;
  obtenerHistorial(solicitudId: string): Promise<{
    revisiones: RevisionEntity[];
    historial: RevisionHistorialEntity[];
    /** Tracking del expediente SGC para la linea de tiempo general. */
    sgcEventos: Array<{ id: string; tipo: string; detalle: string; actor: string | null; createdAt: Date }>;
  }>;
  crearDocumentoAdjunto(solicitudId: string, url: string, nombre: string, userId: string | null, email: string, categoria?: string | null, requisito?: string | null, sha256?: string | null, sgc?: { observationId?: string | null; documentId?: string | null; title?: string | null; pieceId?: string | null }, origen?: string | null): Promise<Record<string, unknown>>;
  findDocumento(docId: string): Promise<{ id: string; userId: string | null; solicitudId: string; createdAt: Date; estado: string | null; flgActivo: boolean; categoria: string | null; origen: string | null } | null>;
  /** SHA-256 de un contrato firmado ya adjunto a OTRA solicitud (anti-reutilizacion). */
  findDocumentoPorHashEnOtraSolicitud(sha256: string, solicitudId: string): Promise<{ solicitudId: string } | null>;
  /** Marca documentos como observados (baja logica por estado, con motivo y auditoria); devuelve cuantos marco. */
  observarDocumentos(solicitudId: string, docIds: string[], motivo: string, observadoPor: string): Promise<number>;
  /** Marca como reemplazados los documentos ACTIVOS del cliente con la misma categoria/requisito (nueva version). */
  marcarDocumentosReemplazados(solicitudId: string, userId: string, categoria: string | null, requisito: string | null): Promise<void>;
  /** Marca como reemplazados (historial) los documentos indicados (reenvio tras observacion). */
  marcarDocumentosReemplazadosPorIds(solicitudId: string, docIds: string[]): Promise<void>;
  eliminarDocumento(docId: string): Promise<void>;
  crearAlertaRevision(data: { rol: string; solicitudId: string; clave: AlertaClave; datos: AlertaDatos }): Promise<void>;
  crearAlertaRol(data: { rol: string; tipo: string; clave: AlertaClave; datos: AlertaDatos; url: string; solicitudId?: string }): Promise<void>;
  /** Nombre completo del usuario titular de una solicitud (para correos). */
  findNombreUsuario(userId: string): Promise<string | null>;
  /** RF-08: guarda la URL de la imagen del recorte del pabellon de una solicitud. */
  guardarRecortePlano(solicitudId: string, url: string): Promise<void>;
  /** Habilita la firma del contrato posterior sin generar ni modificar documentos. */
  habilitarContrato(solicitudId: string): Promise<void>;
  /** Titular del contrato (null = empresa de facturacion, por defecto) y quien lo eligio. */
  guardarContratoTitular(solicitudId: string, titular: ContratoTitular | null, actor: string | null): Promise<void>;
  /** RF-10/11: persiste el plan de cuotas configurado por el cliente (snapshot). */
  guardarPlanCuotas(solicitudId: string, plan: PlanCuotasSolicitud): Promise<void>;
  /** Cambios del cronograma hechos desde Solicitudes, del mas antiguo al mas reciente. */
  versionesCuotas(solicitudId: string): Promise<SolicitudCuotaVersionRow[]>;
  /** Cuotas vigentes de la unica facturacion activa de la solicitud; null si no hay (o hay mas de una). */
  cronogramaFacturacion(solicitudId: string): Promise<CronogramaFacturacionSolicitud | null>;
  /**
   * Cambio de cuotas desde Solicitudes, en una sola transaccion: guarda el plan nuevo, reemplaza el contrato del
   * administrador, pasa al historial las firmas vigentes (quedan `reemplazado`), deja habilitada la firma si habia
   * una y guarda la version anterior. Si la solicitud ya esta en Facturacion sin movimientos, tambien reemplaza las
   * cuotas de la facturacion (con el `anteriores` leido de ella). No cambia el estado ni las revisiones. Falla con 409
   * si la solicitud avanzo, la facturacion tuvo movimientos o el cronograma cambio desde que se leyo.
   */
  aplicarEdicionCuotas(solicitudId: string, data: EdicionCuotasSolicitudData): Promise<EdicionCuotasSolicitudResultado>;
  /**
   * Cambia la moneda de una solicitud sin cobranza, actualizando el snapshot del plan,
   * reemplazando contratos/firmas locales y devolviendo las revisiones a pendiente.
   */
  cambiarMonedaSolicitud(
    solicitudId: string,
    data: {
      moneda: string;
      tipoCambio: number;
      plan: PlanCuotasSolicitud;
      actor: string | null;
    },
  ): Promise<void>;
  /**
   * RF-11: crea o actualiza el contrato generado por el sistema (categoria `contrato`,
   * `uploadedBy = "sistema"`), garantizando un unico contrato vigente por solicitud.
   */
  upsertContratoSistema(solicitudId: string, url: string, nombre: string): Promise<void>;
  /** Reserva oficial en el IIMP: guarda contrato, cuenta corriente, cliente y la respuesta completa. */
  guardarReservaIImp(solicitudId: string, data: {
    contrato: string;
    cuentaCorriente: string;
    clienteCodigo: string | null;
    reserva: unknown;
    at: Date;
    /** Declaracion de requisitos de facturacion del cliente (checklist por solicitud). */
    requisitos: unknown | null;
  }): Promise<void>;
  /** Actualiza la declaracion de requisitos de facturacion de una solicitud ya registrada. */
  actualizarRequisitosFacturacion(solicitudId: string, requisitos: unknown): Promise<void>;
  /**
   * Reemplaza los datos de facturacion (snapshot) de una solicitud y, si se indica, su correo de contacto.
   * Auditoria en `updatedBy`. No toca lo ya registrado en el SIE.
   */
  actualizarDatosFacturacion(
    solicitudId: string,
    datos: DatosFacturacionSolicitud,
    opciones: { email?: string | null; actor?: string | null },
  ): Promise<void>;
  /**
   * Pabellones: guarda en una sola transaccion que empresa firma el contrato y cual recibe la factura (ids null = la
   * misma), los datos de facturacion, el contacto de la empresa del contrato (solicitud y stands) y el contrato nuevo.
   * Rechaza (409) si mientras tanto la solicitud se firmo, se registro en el SIE, se dio de baja o cambio de empresas.
   */
  guardarEmpresasContrato(solicitudId: string, datos: EmpresasContratoPersistir, actor: string | null): Promise<void>;
  /** Datos para armar el payload de `POST /stands/reserva` del IIMP. */
  datosReservaIImp(solicitudId: string): Promise<{    iimpContrato: string | null;
    iimpCuentaCorriente: string | null;
    email: string | null;
    moneda: string;
    tipoCambio: number | null;
    tipoEvento: number | null;
    codigoEvento: number | null;
    /** Tipo de cambio actual del evento (soles por dolar); solo lo usa la consulta de solo lectura del SIE. */
    tipoCambioEvento?: number | null;
    stands: string[];
    /** Tipo de solicitud (null = regular). */
    tipoSolicitud?: string | null;
    /** Stands y auspicios: auspicios activos de la solicitud. */
    auspicios?: SolicitudAuspicioEntity[];
    /** Codigo enviado al IIMP, codigo comercial y precio de lista (USD) de cada stand. */
    standsPrecio?: Array<{ codigo: string; standCode: string; precioUsd: number }>;
    planCuotas: PlanCuotasSolicitud | null;
    /** Datos comerciales/fiscales del paso 1 del wizard (solicitudes nuevas). */
    datosFacturacion: DatosFacturacionSolicitud | null;
    /** Declaracion del cliente sobre requisitos de facturacion (checklist). */
    requisitosFacturacion: unknown | null;
    /** Pabellones: empresa que recibe la factura cuando es distinta de la que firma el contrato. */
    facturacionEmpresaId?: string | null;
  } | null>;
  /** Id de la solicitud cuyo `NumeroSolicitud` del IIMP (determinista) coincide. */
  findSolicitudIdPorNumeroIImp(numeroSolicitud: string): Promise<string | null>;
  /** Id de la solicitud registrada en el IIMP con ese contrato. */
  findSolicitudIdPorContrato(contrato: string): Promise<string | null>;
}
