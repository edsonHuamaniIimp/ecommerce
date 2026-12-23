import type { VistaFacturacion } from "@/lib/shared/constants";
import type { DivisionFacturaCuota } from "@/lib/shared/utils/division-factura-cuota";
import type { CuotaCronograma, DocumentoEdicionCuotas } from "@/lib/shared/utils/edicion-cuotas";

/** Factura en que se divide una cuota (persistida). */
export interface DivisionFacturaCuotaRow extends DivisionFacturaCuota {
  id: string;
  numero: number;
  descripcion: string | null;
  /** pendiente_sie | enviado (ESTADOS_DOCUMENTO_CUOTA). */
  estado: string;
  /** Siempre 1: la cuota se factura una sola vez, en un documento con una linea por concepto. */
  lote: number;
}

/** Comprobante fiscal (boleta/factura) adjuntado a una cuota pagada. */
export interface ComprobanteFiscalRow {
  tipo: string;
  numero: string;
  url: string;
  at: string;
  by: string | null;
}

export interface FacturacionRow {
  id: string;
  solicitudId: string;
  tipo: string;
  estado: string;
  montoTotal: number;
  moneda: string;
  modoPago: string;
  /** El plan de pago lo definio el cliente al reservar (`solicitud.plan_cuotas`): no editable. */
  planCliente: boolean;
  standCode: string;
  correoSolicitante: string | null;
  /** Razon social de la empresa indicada en la facturacion de la reserva (snapshot). */
  empresaFacturacion: string | null;
  /** Requisitos de facturacion declarados por el cliente al solicitar (declaracion referencial). */
  requisitos: {
    oc?: boolean;
    hes?: boolean;
    plataforma?: boolean;
    valorizacion?: boolean;
    otros?: string | null;
    ninguna?: boolean;
    cuota?: number;
    /** Texto libre para la factura de la cuota (se envia al SIE como TextoLibre). */
    descripcionFactura?: string | null;
  } | null;
  /** Contrato y cuenta corriente del IIMP cuando la reserva ya se registro alli. */
  iimpContrato: string | null;
  iimpCuentaCorriente: string | null;
  /** Tipo de solicitud: null = flujo regular; reserva_empresa = reserva administrativa. */
  tipoSolicitud: string | null;
  /** Acuerdo PERUMIN 38: el cliente no ve las fechas de vencimiento de las cuotas (la administracion si). */
  ocultarFechasCuotas?: boolean;
  /**
   * Facturacion anticipada (alquiler regular) y el SGC aun no aprueba el contrato. Solo informativo:
   * sus cuotas se facturan en el SIE como las de cualquier otra solicitud.
   */
  pendienteAprobacionLegal?: boolean;
  /** Paso a Facturacion de forma anticipada (antes de terminar la revision), haya o no aprobado ya el SGC. */
  facturacionAnticipada?: boolean;
  /** Comprobante pedido en el snapshot de facturacion (factura | boleta); null si no hay snapshot. */
  comprobanteSolicitado?: string | null;
  /** Tipo de documento del cliente facturado en el snapshot (6 RUC, 0 empresa extranjera, ...). */
  tipoDocumentoFacturacion?: string | null;
  /** Numero de documento (RUC, DNI...) del cliente facturado en el snapshot; null si no hay. */
  rucFacturacion?: string | null;
  createdAt: string;
  cuotas: Array<{
    id: string;
    numero: number;
    monto: number;
    fechaVencimiento: string | null;
    estado: string;
    comprobante: string | null;
    comprobanteFiscal: ComprobanteFiscalRow | null;
    /** Nombre del documento notificado por el sistema de facturacion externo (sin enlace de descarga). */
    documentoSie: string | null;
    /** true si el sistema de facturacion notifico la anulacion/rechazo del documento de la cuota (estado 2). */
    documentoSieAnulado: boolean;
    /** Justificacion del sistema de facturacion al anular o rechazar (estado 2); null si no aplica. */
    documentoSieJustificacion: string | null;
    /** Fecha de emision de la factura notificada por el sistema de facturacion (YYYY-MM-DD). */
    documentoSieFechaEmision: string | null;
    /** Documento fiscal emitido por el IIMP para la cuota (1ra al reservar; resto en su fecha). */
    iimpDocumento: IimpDocumentoRow | null;
    /** Stands y auspicios: monto de la cuota ya pedido en solicitudes de factura (0 si aun no se pidio nada). */
    montoSolicitado?: number;
  }>;
}

/** Comprobante fiscal emitido por el API de reserva del IIMP. */
export interface IimpDocumentoRow {
  tipoDocumento: string;
  serie: string;
  numero: number;
  fechaEmision: string;
  tipoCambio: string;
  igv: string;
  total: string;
}

export interface FacturacionListParams {
  page: number;
  perPage: number;
  eventoId?: string;
  /** Filtro por estado (ESTADOS_FACTURACION). */
  estado?: string;
  /** Busqueda por stand, correo del solicitante, empresa o contrato IIMP. */
  search?: string;
  /** Filtro por tipo de pago (TIPOS_FACTURACION). */
  tipo?: string;
  /** Filtro por requerimiento de facturacion (REQUERIMIENTOS_FACTURACION). */
  requerimiento?: string;
  /** Vista de Facturacion (obligatoria): fija el tipo de solicitud que se lista, sin mezclar tipos (VISTAS_FACTURACION). */
  vista: VistaFacturacion;
}

export interface FacturacionListResult {
  data: FacturacionRow[];
  total: number;
}

/** Identidad del exhibidor (sesion) para validar propiedad de una facturacion. */
export interface ClienteIdent {
  userId?: string | null;
  email?: string | null;
}

/** Paginado de facturaciones del propio cliente (opcionalmente del evento activo). */
export interface FacturacionClienteParams extends ClienteIdent {
  page: number;
  perPage: number;
  /** Empresa exacta del modo "Ver como" (solo admin). */
  empresaId?: string;
}

/** Datos del comprobante fiscal que adjunta Facturacion a una cuota pagada. */
export interface DatosComprobanteFiscal {
  tipo: string;
  numero: string;
  url: string;
}

/** Candidato a recordatorio: facturacion en proceso con saldo pendiente. */
export interface RecordatorioCandidatoRow {
  facturacionId: string;
  solicitudId: string;
  tipoSolicitud: string | null;
  standCode: string;
  empresa: string | null;
  /** Correo de facturacion del snapshot; si falta, el correo del usuario solicitante. */
  email: string | null;
  moneda: string;
  cuotasPendientes: number;
  montoPendiente: number;
  requisitos: FacturacionRow["requisitos"];
  iimpContrato: string | null;
  iimpCuentaCorriente: string | null;
}

/** Solicitud activa con todas sus revisiones aprobadas que aun no tiene orden de pago (facturacion). */
export interface SolicitudSinOrdenPagoRow {
  solicitudId: string;
  empresa: string | null;
  ruc: string | null;
  standCode: string;
  correo: string | null;
  moneda: string | null;
  createdAt: string;
}

/** Notificacion del sistema de facturacion externo: nombre del documento + estado de pago. */
export interface NotificacionFacturaExterna {
  documento: string;
  estadoPago: import("@/lib/shared/constants").EstadoPagoExterno;
  /** Motivo de la anulacion o rechazo (estado 2); se guarda en el historial de facturacion. */
  justificacion?: string | null;
}

/** Resultado de dar de baja una facturacion. */
export interface BajaFacturacionResultado {
  /**
   * La solicitud (alquiler regular, sin pagos ni facturas) dejo de figurar en Facturacion: se limpio su estado de pago
   * y la marca de facturacion anticipada, y vuelve a su etapa de revision en Solicitudes.
   */
  solicitudLiberada: boolean;
}

export interface IFacturacionRepository {
  listar(params: FacturacionListParams): Promise<FacturacionListResult>;
  /** Solicitudes aprobadas de la vista sin orden de pago (sin facturacion activa). */
  listarSinOrdenPago(params: Pick<FacturacionListParams, "eventoId" | "vista">): Promise<SolicitudSinOrdenPagoRow[]>;
  /** Facturaciones cuya solicitud pertenece al cliente (userId o email). */
  listarPorCliente(params: FacturacionClienteParams): Promise<FacturacionListResult>;
  detalle(id: string): Promise<FacturacionRow | null>;
  agregarCuota(facturacionId: string, monto: number, fechaVencimiento: string | null, createdBy: string): Promise<void>;
  /** Adjunta/reemplaza el voucher (comprobante) de una cuota sin cambiar su estado. */
  adjuntarVoucher(cuotaId: string, comprobante: string, createdBy: string): Promise<void>;
  pagarCuota(cuotaId: string, createdBy: string, comprobante: string | null): Promise<void>;
  /** Adjunta/reemplaza el comprobante fiscal (boleta/factura) de una cuota pagada. */
  adjuntarComprobanteFiscal(cuotaId: string, data: DatosComprobanteFiscal, createdBy: string): Promise<void>;
  /** Guarda el documento fiscal emitido por el IIMP en la cuota con ese numero. */
  guardarDocumentoIImp(facturacionId: string, numero: number, documento: unknown, emitidaAt: Date): Promise<void>;
  /** Facturacion activa (id) de una solicitud. */
  findFacturacionIdPorSolicitud(solicitudId: string): Promise<string | null>;
  /** Registra el documento y el estado de pago notificados por el sistema de facturacion. */
  registrarNotificacionFactura(cuotaId: string, data: NotificacionFacturaExterna, createdBy: string): Promise<void>;
  actualizar(id: string, data: { tipo?: string; modoPago?: string }, createdBy: string): Promise<void>;
  /**
   * Da de baja la facturacion. Si era de un alquiler regular y no tenia movimientos (pagos, vouchers, facturas
   * pedidas, programadas o emitidas, ni registro en el SIE), la solicitud tambien deja de figurar en Facturacion.
   */
  eliminar(id: string, createdBy: string): Promise<BajaFacturacionResultado>;
  eliminarCuota(cuotaId: string, createdBy: string): Promise<void>;
  /** true si la facturacion pertenece al cliente indicado. */
  esPropietario(facturacionId: string, ident: ClienteIdent): Promise<boolean>;
  /** true si la cuota pertenece a una facturacion del cliente indicado. */
  esPropietarioDeCuota(cuotaId: string, ident: ClienteIdent): Promise<boolean>;
  /** Facturacion (con cuotas) a la que pertenece una cuota. */
  facturacionDeCuota(cuotaId: string): Promise<FacturacionRow | null>;
  /** Facturaciones en proceso con empresa, correo, requisitos y saldo pendiente (recordatorios). */
  listarCandidatosRecordatorio(): Promise<RecordatorioCandidatoRow[]>;
  /** Auditoria: registra un recordatorio enviado en el historial de la facturacion. */
  registrarNotificacionRecordatorio(facturacionId: string, detalle: string, createdBy: string): Promise<void>;
  /** Lineas de la factura ya solicitada de una cuota (vacio = aun no se solicito). */
  divisionesDeCuota(cuotaId: string): Promise<DivisionFacturaCuotaRow[]>;
  /**
   * Registra la factura de la cuota (una linea por concepto) y deja rastro en el historial. La cuota se factura una
   * sola vez: si ya tiene lineas, falla. Devuelve el numero de solicitud (siempre 1).
   */
  agregarDocumentosCuota(cuotaId: string, lineas: DivisionFacturaCuota[], estado: string, createdBy: string): Promise<number>;
  /** Cambios del cronograma de cuotas hechos por Facturacion, del mas antiguo al mas reciente. */
  versionesCuotas(facturacionId: string): Promise<FacturacionCuotaVersionRow[]>;
  /**
   * Reemplaza el cronograma vigente (facturacion_cuota) por `nuevas` y guarda la version anterior, todo en una
   * transaccion. Falla con 409 si el cronograma cambio desde que se leyo (`anteriores`). Solo crea, actualiza o borra
   * las cuotas que cambian; el servicio ya valido que las fijas siguen iguales. Devuelve el numero de la version nueva.
   */
  aplicarEdicionCuotas(
    facturacionId: string,
    data: { anteriores: CuotaCronograma[]; nuevas: CuotaCronograma[]; total: number; motivo: string; detalle: string; documentos: DocumentoEdicionCuotas[] },
    createdBy: string,
  ): Promise<number>;
}

/** Un cambio del cronograma de cuotas (facturacion_cuota_version). */
export interface FacturacionCuotaVersionRow {
  id: string;
  /** Version reemplazada (1 = original); la nueva es `version + 1`. */
  version: number;
  cuotasAnteriores: CuotaCronograma[];
  cuotasNuevas: CuotaCronograma[];
  documentos: DocumentoEdicionCuotas[];
  total: number;
  motivo: string;
  createdBy: string | null;
  createdAt: string;
}
