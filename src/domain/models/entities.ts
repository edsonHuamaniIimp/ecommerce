import type { ContratoTitular, EtapaSeguimientoSolicitud, ModoCuotas, Rol, TipoDescuento, TipoDescuentoGlobal } from "@/lib/shared/constants";
import type { SolicitudAuspicioEntity } from "./solicitud-auspicio";
import type { SgcVinculoSolicitud } from "./sgc-vinculo";

/** Observacion del SGC sobre un documento (campo OPCIONAL de la integracion; puede no venir). */
export interface SgcObservacionSolicitud {
  observationId?: string | null;
  /** `documentId` del SGC (se mapea al documento local via la tabla sgc_documento). */
  documentId?: string | null;
  /** Version revisada por el SGC (opcional). */
  versionId?: string | null;
  versionNumber?: number | null;
  /** Documento local equivalente (si se pudo mapear por nombre de archivo). */
  documentoLocalId?: string | null;
  categoria?: string | null;
  requisito?: string | null;
  nombre?: string | null;
  title?: string | null;
  message: string;
  severity?: string | null;
  status?: string | null;
  requiresDocumentChange?: boolean | null;
  /** true = el faltante exige un archivo nuevo (documentId null). */
  requiresNewDocument?: boolean | null;
  expectedDocuments?: number | null;
  expectedDocumentTitles?: string[] | null;
  pieces?: Array<{ id: string; title: string; acceptedDocumentId?: string | null }> | null;
  documentsMissing?: number | null;
  documentIds?: string[] | null;
  resolvedAt?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
}

/** Solicitud de cuenta de nuevo exhibidor enviada desde el portal publico. */
export interface SolicitudCuentaEntity {
  id: string;
  email: string;
  nombre: string;
  apellidos: string;
  telefono: string | null;
  razonSocial: string;
  ruc: string | null;
  cargo: string | null;
  mensaje: string | null;
  estado: string;
  motivoRechazo: string | null;
  revisadoPor: string | null;
  revisadoEn: Date | null;
  usuarioId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventoPadreEntity {
  id: string;
  codigo: string;
  vertical: string;
  nombre: string;
}

/** Item del modal informativo de /mapa (config por version de evento). */
export interface ModalInfoItem {
  titulo: string;
  descripcion: string;
}

/** Bloque de ayuda del modal informativo (link a Mesa de Ayuda, etc.). */
export interface ModalInfoAyuda {
  titulo: string;
  descripcion: string;
  texto_boton: string;
  url: string;
}

/** Contenido configurable del modal informativo que se muestra al entrar a /mapa. */
export interface ModalInfoConfig {
  activo: boolean;
  titulo: string;
  subtitulo?: string | null;
  items: ModalInfoItem[];
  ayuda?: ModalInfoAyuda | null;
}

export interface EventoEntity {
  id: string;
  eventoPadreId: string;
  tipoEvento: number;
  codigoEvento: number;
  anio: string;
  estado: string;
  fechaInicio: Date | null;
  fechaFin: Date | null;
  imagen: string | null;
  flgActivo: boolean;
  flgVisible: boolean;
  plano: string;
  /** Soles por dolar para contratos en PEN; null = PEN no habilitado. */
  tipoCambio?: number | null;
  eventoPadre?: EventoPadreEntity;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface GessStandEntity {
  id: string;
  eventoId: string;
  standApiId: string;
  standCode: string;
  tipoStand: string | null;
  medidas: string | null;
    estado: string | null;
    /** Baja logica: false = registro desactivado. */
    flgActivo?: boolean;
    empresa: string | null;
  /** Logo de la empresa/usuario que reservo el stand (solo en la respuesta de listar). */
  empresaLogo?: string | null;
  /** Imagen referencial del tipo de stand (solo en la respuesta de listar). */
  tipoImagen?: string | null;
  bloqueId: string | null;
  email: string | null;
  userId: string | null;
  /** Bloqueo temporal mientras el cliente completa el wizard. */
  holdId?: string | null;
  holdUserId?: string | null;
  holdExpiresAt?: Date | null;
  rawData: unknown;
  /** Pre-reserva (bloqueo con empresa o titulo, sin solicitud): snapshot y autor. */
  preReservaRazonSocial?: string | null;
  preReservaTitulo?: string | null;
  preReservaRuc?: string | null;
  preReservaSie?: string | null;
  preReservaLogoUrl?: string | null;
  preReservaNota?: string | null;
  preReservaPor?: string | null;
  preReservaAt?: Date | null;
  /** Codigos cortos de las solicitudes vigentes del stand (solo si se piden: Exportar de pre-reservas). */
  solicitudCodigos?: string[];
  /** Etapa de seguimiento de cada solicitud vigente del stand (mismo orden que `solicitudCodigos`). */
  solicitudEtapas?: EtapaSeguimientoSolicitud[];
}

export interface RoleEntity {
  id: string;
  nombre: string;
  descripcion: string | null;
  permisos: string[];
  modulos?: string[];
  usuarios: UserRoleEntity[];
  count?: number;
}

export interface RoleUserRow {
  id: string;
  userId: string;
  email: string;
  roleId: string;
  roleNombre: string;
}

export interface RoleUsersParams {
  page: number;
  perPage: number;
  search?: string;
  roleId?: string;
}

export interface RoleUsersResult {
  data: RoleUserRow[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

export interface UserRoleEntity {
  id: string;
  userId: string;
  email: string;
  roleId: string;
  /** Ultimo evento seleccionado por el usuario (se reusa al iniciar sesion). */
  eventoId?: string | null;
  /** Nombre visible del ultimo evento elegido (presala); se reusa al iniciar sesion. */
  eventoNombre?: string | null;
  eventoPadreNombre?: string | null;
  /** Empresa del Portal del Cliente vinculada (alta por backoffice). */
  empresaId?: string | null;
  /** Credencial temporal: debe cambiar la contrasena en el primer ingreso. */
  debeCambiarPassword?: boolean;
  /** Acceso habilitado (flg_activo): false = deshabilitado por backoffice. */
  flgActivo?: boolean;
  /** Reactivacion programada (desactivacion masiva): fecha/hora en que vuelve a estar activa. */
  reactivarEn?: Date | null;
}

export interface AuthUser {
  sub: string;
  email: string;
  name: string;
  roles: Rol[];
  permissions: string[];
  eventoId?: string;
  eventoPadreId?: string;
}

export interface RevisionEntity {
  id: string;
  solicitudId: string;
  area: string;
  estado: string;
  comentario: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  /** Estado de la revisión antes de esta actualización (null = revisión nueva). */
  estadoAnterior: string | null;
  fuePrimeraRevision: boolean;
}

export interface ReevaluacionEntity {
  id: string;
  solicitudId: string;
  estado: string;
  motivo: string | null;
  documentos: unknown;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RevisionHistorialEntity {
  id: string;
  solicitudId: string;
  area: string;
  estadoAnterior: string;
  comentarioAnterior: string | null;
  motivo: string;
  createdBy: string | null;
  createdAt: Date;
}

export interface SolicitudRow {
  id: string;
  /** Version de evento de los stands de la solicitud (para resolver el TC del evento). */
  eventoId?: string | null;
  gessStandId: string | null;
  standCode: string;
  standCodes: string[];
  /** Auspicios (referencia a KBServicios) del tipo `reserva_empresa_auspicio`. */
  auspicios?: SolicitudAuspicioEntity[];
  /** Stands de la solicitud con su bloque y pabellon de plano (para ubicacion agrupada). */
  standsDetalle?: Array<{
    standCode: string;
    bloqueId: string | null;
    planoId: string | null;
    planoCodigo: string | null;
    planoNombre: string | null;
    /** Precio comercial unitario en USD. */
    precio?: number;
    tipoStand?: string | null;
    /** Area comercial en m2 (API del IIMP): es el metraje del Anexo 1 del contrato. */
    area?: number | null;
  }>;
  /** Identificador del stand en el API externo (para integraciones M2M). */
  standApiId?: string | null;
  tipoStand: string | null;
  medidas: string | null;
  /** Precio base de la reserva en USD (del stand simple o suma de la reserva multiple). */
  precio?: number;
  /** Moneda elegida para el contrato (USD | PEN). */
  moneda?: string;
  /** Tipo de cambio aplicado al crear la solicitud (soles por dolar; 1 para USD). */
  tipoCambio?: number | null;
  empresa: string | null;
  /** Pais ISO alpha-2 de la empresa vinculada. */
  pais?: string | null;
  /** RUC/documento del cliente: el de la facturacion de la solicitud o, si no hay, el de la empresa vinculada. */
  ruc?: string | null;
  email: string | null;
  userId: string | null;
  /** Tipo de solicitud (`reserva_empresa`); null para el flujo regular. */
  tipo?: string | null;
  /** Plantilla de contrato persistida (`TIPOS_CONTRATO`); null = se deduce de `tipo`. */
  tipoContrato?: string | null;
  /** Nombre del usuario solicitante (user_role.nombre + apellidos). */
  nombreUsuario?: string | null;
  bloqueId: string | null;
  /** Pabellon del stand (segun API externa). */
  pabellon?: string | null;
  /** Ubicacion del stand (segun API externa). */
  ubicacion?: string | null;
  /** Categoria por documento del stand: { "<url>": "<categoria>" }. */
  documentosCategorias?: Record<string, string>;
  /** Empresa montajista asignada al stand (SIE) y su nombre. */
  empresaMontajistaId?: string | null;
  empresaMontajistaNombre?: string | null;
  estado: string | null;
  /** Estado de pago/facturacion, independiente del flujo/revision. */
  estadoPago?: string | null;
  estadoSolicitud: string;
  flgActivo: boolean;
  /** El revisor habilito la firma del contrato para el cliente. */
  contratoHabilitado?: boolean;
  /** RF-08: URL de la imagen del recorte del pabellon (para el contrato). */
  recortePlanoUrl?: string | null;
  /** Plan de cuotas configurado al reservar (snapshot para regenerar el contrato). */
  planCuotas?: PlanCuotasSolicitud | null;
  /** Reserva oficial en el IIMP: contrato, cuenta corriente, cliente y respuesta completa. */
  iimpContrato?: string | null;
  iimpCuentaCorriente?: string | null;
  iimpClienteCodigo?: string | null;
  iimpReserva?: unknown;
  iimpReservaAt?: Date | null;
  documentos: unknown;
  imagenes: unknown;
  docsAdjuntosCount: number;
  clienteDocsAdjuntosCount: number;
  /** Documentos del administrador/contrato (`userId` null). */
  docsAdminCount: number;
  docsAdjuntos: Array<{ id: string; url: string; nombre: string; userId: string | null; uploadedBy: string | null; categoria: string | null; requisito: string | null; sgcObservationId?: string | null; sgcDocumentId?: string | null; sgcTitle?: string | null; sgcPieceId?: string | null; origen?: string | null; createdAt: Date; estado?: string | null; motivoObservacion?: string | null; observadoPor?: string | null; observadoAt?: Date | null }>;
  updatedAt: Date;
  createdAt: Date;
  revisiones: RevisionEntity[];
  reevaluaciones: ReevaluacionEntity[];
  revisionAsociado: RevisionEntity | null;
  revisionLegal: RevisionEntity | null;
  tieneFacturacion: boolean;
  /**
   * La facturacion activa ya tiene movimientos (factura solicitada, programada, intentada o emitida, pago, voucher,
   * registro en el SIE o facturacion cerrada): sus cuotas ya no se cambian desde Solicitudes.
   */
  facturacionConMovimiento?: boolean;
  tipoFacturacion: string | null;
  facturacionId: string | null;
  /** Paso a Facturacion antes de la aprobacion del SGC (solo alquiler regular); null = flujo normal. */
  facturacionAnticipadaAt?: Date | null;
  facturacionAnticipadaPor?: string | null;
  /** Titular del contrato (CONTRATO_TITULARES); null = empresa de facturacion (por defecto). */
  contratoTitular?: ContratoTitular | null;
  /** RUC de la empresa vinculada a la cuenta del cliente (titular "solicitante"). */
  rucCuenta?: string | null;
  /** Pabellones: empresa que firma el contrato cuando es distinta de la que factura; null = la misma. */
  contratoEmpresaId?: string | null;
  /** Pabellones: empresa que recibe la factura cuando es distinta de la que firma; null = la misma. */
  facturacionEmpresaId?: string | null;
  /** Pabellones (solo en el detalle): alguna cuota ya tiene el comprobante que carga Facturacion. */
  tieneComprobanteCuota?: boolean;
  /** true = el cliente no ve las fechas de vencimiento de las cuotas (contrato y web); la administracion si. */
  ocultarFechasCuotas?: boolean;
  /** Estado del expediente en el SGC (null = no aplica / aun sin expediente). */
  sgcEstadoEnvio: string | null;
  sgcLifecycleStatus: string | null;
  sgcStage: string | null;
  /** Ultima sincronizacion del expediente SGC (para sync-on-read con TTL). */
  sgcLastSyncedAt?: Date | null;
  /** Motivo textual de la ultima devolucion/rechazo del SGC. */
  sgcDevolucionMotivo?: string | null;
  /** true/false si el SGC exige cambio documental; null = no informado. */
  sgcDevolucionRequiereCambio?: boolean | null;
  /** Casuística de subsanación declarada por el admin (null = no declarada). */
  sgcSubsanacionMotivo: string | null;
  /** Modo de la subsanación vigente: `nuevo_contrato` | `mismo_contrato` (null = libre/legacy). */
  sgcSubsanacionModo?: string | null;
  /** Fecha del ultimo reenvio de correccion (null = aun no solicitado). */
  sgcSubsanacionReenviadaAt?: string | null;
  /** Observaciones por documento de la ultima devolucion del SGC (campo opcional). */
  sgcObservaciones?: SgcObservacionSolicitud[] | null;
  /** True si ya se enviaron documentos al expediente SGC (contrato y/o anexos). */
  sgcDocumentosEnviados: boolean;
  /**
   * Legal la dio por aprobada (Vigente) sin enviarla al SGC: el Asociado cargo el contrato firmado por cliente y
   * Gerencia (o hubo bypass admin antes del envio). Sus documentos adicionales quedan en la solicitud.
   */
  sgcAprobadoSinEnvio?: boolean;
  /** True si la integracion SGC esta habilitada (SGC_ENABLED=1) en el servidor. */
  sgcEnabled: boolean;
  /** Expediente trabajado directamente en el SGC y vinculado por su API (solo auspicios); null = sin vinculo. */
  sgcVinculo?: SgcVinculoSolicitud | null;
}

/** Cuota del plan configurado por el cliente (snapshot persistido en la solicitud). */
export interface PlanCuotasItem {
  numero: number;
  porcentaje: number;
  monto: number;
  /** Fecha de vencimiento ISO (yyyy-mm-dd) o null. */
  fechaVencimiento: string | null;
  /** Solo en el plan por monto (`MODOS_CUOTAS.MONTO`): monto sin IGV pactado de la cuota. */
  montoNeto?: number;
}

/** Plan de cuotas configurado al reservar: fuente de verdad para el contrato y Facturacion. */
export interface PlanCuotasSolicitud {
  /** `completo` | `cuotas` | `tres_cuotas` | `personalizado` (ver MODOS_PAGO). */
  modalidad: string;
  cuotas: PlanCuotasItem[];
  /** Como se fijaron las cuotas; sin valor = por porcentaje (`MODOS_CUOTAS`). */
  modoCuotas?: ModoCuotas;
  /** Moneda de los montos del plan (USD | PEN). */
  moneda?: string;
  /** Tipo de cambio aplicado al crear el plan (soles por dolar). */
  tipoCambio?: number | null;
  /** Snapshot comercial: descuento aplicado al neto, en porcentaje. */
  descuentoPorcentaje?: number;
  /** Tipo de descuento aplicado: `porcentaje`, `monto` o `por_stand`. */
  descuentoTipo?: TipoDescuento;
  /** Valor ingresado del descuento (porcentaje o monto). */
  descuentoValor?: number;
  /** Descuento aplicado por stand (modo unitario). */
  descuentosPorStand?: Array<{
    standId: string;
    standCode?: string;
    precio: number;
    tipo?: TipoDescuentoGlobal;
    valor?: number;
    porcentaje: number;
    descuentoMonto: number;
    neto: number;
  }>;
  /** Neto de lista antes del descuento. */
  netoLista?: number;
  /** Importe descontado. */
  descuentoMonto?: number;
  /** Neto después del descuento, antes de IGV. */
  netoDescontado?: number;
  /** IGV calculado sobre el neto descontado. */
  igv?: number;
  /** Total del contrato (neto descontado + IGV). */
  total?: number;
}

/**
 * Snapshot de los datos comerciales/fiscales que el cliente llena en el paso 1
 * del wizard de reserva; fuente del payload de `POST /stands/reserva` del IIMP.
 */
export interface DatosFacturacionSolicitud {
  /** `factura` | `boleta` (TIPOS_COMPROBANTE). */
  tipoComprobante: string | null;
  /** `RUC` | `DNI` (TIPOS_DOCUMENTO). */
  tipoDocumento: string;
  numeroDocumento: string;
  razonSocial: string;
  direccion: string | null;
  telefono: string | null;
  contacto: string | null;
  email: string;
  /** Tipo de documento del representante legal (opcional; snapshot nuevo). */
  representanteTipoDocumento?: string | null;
}

/** Datos del exhibidor que van al cuerpo del contrato (paso Cuotas del wizard). */
export interface DatosContrato {
  /** Nombre o razon social del exhibidor. */
  razonSocial?: string;
  /** RUC/RUT/TaxID o equivalente. */
  ruc?: string;
  /** Domicilio del exhibidor. */
  direccion?: string;
  /** Representante legal (nombre completo). */
  representante?: string;
  /** Tipo de documento del representante (TIPOS_DOCUMENTO_PERSONA). */
  tipoDocumentoRepresentante?: string;
  /** DNI/ID Card/Pasaporte del representante. */
  representanteDni?: string;
  /** Partida electronica de poderes (opcional). */
  partidaElectronica?: string;
  /** Correo del contacto comercial (paso 1 de la reserva): clausula de comunicaciones. */
  correoContacto?: string;
}
