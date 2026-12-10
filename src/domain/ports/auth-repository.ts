import type { UserRoleEntity } from "../models/entities";

export interface EventoInfo {
  id: string;
  eventoPadreId: string;
  eventoPadre: { nombre: string };
  anio: string;
  tipoEvento?: number;
  codigoEvento?: number;
}

/** Datos minimos para crear una cuenta de exhibidor (auto-registro o backoffice). */
export interface NuevoUsuarioAuth {
  userId: string;
  email: string;
  password: string;
  nombre: string;
  apellidos: string;
  telefono: string | null;
  nombreEmpresa: string;
  roleId: string;
  /** Empresa del Portal del Cliente vinculada (FK local, opcional). */
  empresaId?: string | null;
  /** Empresa de la API de entidades (codigo SIE, ej. E0000003804) y su razon social. */
  idEmpresa?: string | null;
  /** Identificador de la persona en servicio-persona (sie_code). */
  sieCode?: string | null;
  /** RUC de la empresa vinculada (copia local para representar la cuenta). */
  ruc?: string | null;
  /** Credencial temporal: exigir cambio de contrasena en el primer ingreso. */
  debeCambiarPassword?: boolean;
  /** Idioma preferido al crear la cuenta (es | en); default espanol. */
  idioma?: string;
}

/** Datos de un registro de exhibidor pendiente de verificacion por codigo. */
export interface RegistroPendienteData {
  email: string;
  codigo: string;
  password: string;
  nombre: string;
  apellidos: string;
  razonSocial: string;
  telefono: string | null;
  ruc: string | null;
  expiraEn: Date;
}

/** Cuenta de acceso agregada por userId (una cuenta puede tener varias filas de rol). */
export interface CuentaAccesoResumen {
  userId: string;
  email: string;
  /** Empresa del Portal (FK local) de la primera fila que la tenga; null si ninguna. */
  empresaId: string | null;
  /** Documento de empresa copiado en la cuenta (RUC/RUT); null si ninguno. */
  ruc: string | null;
  /** Union de los permisos de todos los roles de la cuenta. */
  permisos: string[];
}

export interface RegistroPendienteEntity extends RegistroPendienteData {
  id: string;
  intentos: number;
}

export interface IAuthRepository {
  findByEmail(email: string): Promise<(UserRoleEntity & { password: string; role: { nombre: string; permisos: string[] } })[]>;
  /** Cuentas por RUC (login alternativo y validacion de duplicados). */
  findByRuc(ruc: string): Promise<(UserRoleEntity & { password: string; role: { nombre: string; permisos: string[] } })[]>;
  existeEmail(email: string): Promise<boolean>;
  crearUsuario(data: NuevoUsuarioAuth): Promise<void>;
  upsertRegistroPendiente(data: RegistroPendienteData): Promise<void>;
  findRegistroPendiente(email: string): Promise<RegistroPendienteEntity | null>;
  actualizarIntentosRegistro(id: string, intentos: number): Promise<void>;
  eliminarRegistroPendiente(id: string): Promise<void>;
  findEventoById(id: string): Promise<EventoInfo | null>;
  findOrCreateEvento(tipoEvento: number, codigoEvento: number): Promise<{ id: string }>;
  /** Persiste el ultimo evento elegido para reusarlo en el proximo login. */
  setEventoSeleccionado(email: string, eventoId: string, eventoNombre?: string | null, eventoPadreNombre?: string | null): Promise<void>;
  findPerfilByEmail(email: string): Promise<{ email: string; nombre: string | null; apellidos: string | null; telefono: string | null; tipoUsuarioId: number | null; idEmpresa: string | null; nombreEmpresa: string | null; notificationEmail: string | null; notificationEmailVerifiedAt: Date | null; notificationEmailPending: string | null; empresa: { ruc: string; pais: string; razonSocial: string; nombreComercial: string | null; direccionFiscal: string | null; telefono: string | null; emailContacto: string | null; emailFacturacion: string | null; nombreFriso: string | null; actividadEconomica: string | null; estadoContribuyente: string | null; facturarANombre: string | null; responsableExteminNombre: string | null; responsableExteminTelefono: string | null; responsableExteminDni: string | null; responsableExteminEmail: string | null; responsablePagosNombre: string | null; responsablePagosTelefono: string | null; responsablePagosDni: string | null; responsablePagosEmail: string | null; tipoComprobante: string; sitioWeb: string | null; representanteLegalNombre: string | null; representanteLegalDni: string | null; representanteCorreo: string | null; representanteCelular: string | null; representanteDireccion: string | null; partidaElectronica: string | null; representantesAdicionales: Array<{ id: string; nombre: string; tipoDocumento: string; documento: string; correo: string | null; celular: string | null; direccion: string | null; firmaUrl: string | null; orden: number }>; configCuotas: { maxCuotas: number; fechas: string[]; porcentajes?: number[] } | null } | null; logoUrl: string | null; firmaUrl: string | null; idioma: string | null } | null>;
  updatePerfil(email: string, data: { nombre?: string; apellidos?: string; telefono?: string; tipoUsuarioId?: number | null; idEmpresa?: string | null; nombreEmpresa?: string | null; empresaId?: string | null; logoUrl?: string | null; firmaUrl?: string | null }): Promise<void>;
  findNotificationConfig(userId: string): Promise<{ email: string; notificationEmail: string | null; notificationEmailVerifiedAt: Date | null; notificationEmailPending: string | null; notificationEmailCode: string | null; notificationEmailCodeExpires: Date | null } | null>;
  guardarNotificacionPendiente(userId: string, pending: string, code: string, expires: Date): Promise<void>;
  activarNotificacionEmail(userId: string, email: string): Promise<void>;
  usarCorreoAccesoParaNotificaciones(userId: string): Promise<void>;
  findForReset(email: string): Promise<{ id: string; email: string; nombre: string | null; flgActivo: boolean } | null>;
  setResetToken(id: string, token: string, expires: Date): Promise<void>;
  findByResetToken(token: string): Promise<{ id: string } | null>;
  updatePassword(id: string, password: string): Promise<void>;
  /** Cambia el correo de todas las filas de rol de la cuenta; el userId UUID no cambia. */
  actualizarEmailCuenta(userId: string, email: string): Promise<void>;
  /**
   * Igual que `actualizarEmailCuenta`, pero dentro de la transaccion bloquea el correo y
   * re-verifica que ninguna otra cuenta lo use (sin distinguir mayusculas).
   * false = el correo ya pertenece a otra cuenta y no se cambio nada.
   */
  cambiarEmailCuentaSiLibre(userId: string, email: string): Promise<boolean>;
  /** true si otra cuenta (distinto userId) ya usa ese correo de acceso (sin distinguir mayusculas). */
  existeEmailEnOtraCuenta(email: string, userId: string): Promise<boolean>;
  /** Cuenta completa (todas sus filas de rol) por userId; null si no existe. */
  findCuentaPorUserId(userId: string): Promise<CuentaAccesoResumen | null>;
  /** Setea el sie_code (persona en servicio-persona) a las cuentas de la empresa que aun no lo tienen. */
  actualizarSieCodeDeEmpresa(empresaId: string, sieCode: string): Promise<void>;
  /** Refleja los datos del representante (usuario del sistema) en las cuentas de la empresa. */
  actualizarDatosUsuarioDeEmpresa(empresaId: string, data: { nombre?: string | null; telefono?: string | null }): Promise<void>;
  /** Empresa del Portal (PK) a la que pertenece la cuenta, si tiene. */
  findEmpresaIdDeUsuario(email: string): Promise<string | null>;
  /** Empresa del Portal (PK) a la que pertenece la cuenta identificada por su userId; null si no tiene. */
  findEmpresaIdPorUserId(userId: string): Promise<string | null>;
  /** Identificador de la persona en servicio-persona (sie_code) del usuario; null si no tiene. */
  findSieCodePorEmail(email: string): Promise<string | null>;
  /** true si ya existe una cuenta local con ese RUC (evita recrear cuentas de empresa). */
  existeCuentaConRuc(ruc: string): Promise<boolean>;
  /** Actualiza el nombre visible del evento/padre local con los datos de KB (best-effort). */
  renombrarEvento(eventoId: string, padreNombre: string | null, anio: string | null): Promise<void>;
  /** Marca/limpia la exigencia de cambio de contrasena (credencial temporal). */
  marcarCambioPasswordRequerido(email: string, requerido: boolean): Promise<void>;
  /**
   * Reactiva las cuentas cuya reactivacion programada ya vencio (flg_activo=false y
   * reactivar_en <= ahora) y limpia la fecha. Devuelve cuantas filas reactivo.
   */
  reactivarCuentasProgramadas(): Promise<number>;
  /** Estado de la empresa del Portal vinculada al usuario (null si no tiene empresa). */
  estadoEmpresaPortal(email: string): Promise<{ empresaId: string; primerAccesoCompletado: boolean } | null>;
  /** Guarda el idioma preferido del usuario (es | en). */
  setIdioma(email: string, idioma: string): Promise<void>;
}
