/** Configuracion publica del portal (registro unico, administrable). */
export interface PortalConfigEntity {
  /** Correo de la Mesa de Ayuda (mailto en el portal). */
  mesaAyudaEmail: string | null;
  /** Correo de contacto general. */
  contactoEmail: string | null;
  /** Correos de contacto de Facturacion y Cobranzas (varios; visibles en Mis documentos). */
  facturacionEmails: string[];
  /** Telefonos de contacto de Facturacion y Cobranzas (varios; visibles en Mis documentos). */
  facturacionTelefonos: string[];
  /** Correos internos que reciben el aviso de nuevas solicitudes de alquiler. */
  notificacionesSolicitudesEmails: string[];
  /** URL del Manual del Exhibidor. */
  manualUrl: string | null;
  /** URL del Reglamento de Stands. */
  reglamentoUrl: string | null;
  /** Minutos que un stand queda bloqueado mientras el cliente completa el wizard. */
  holdReservaMinutos: number;
  /** Maximo de stands que un cliente puede solicitar en una reserva. */
  maxStandsReserva: number;
  /** Aviso global de mantenimiento para los usuarios del portal. */
  mantenimientoActivo: boolean;
  mantenimientoInicio: Date | null;
  mantenimientoFin: Date | null;
  mantenimientoPermiteCerrar: boolean;
  /** Bloqueo temporal de la vista de solicitar/reservar stands (/mapa). */
  bloqueoReservaActivo: boolean;
  bloqueoReservaInicio: Date | null;
  bloqueoReservaFin: Date | null;
  updatedBy: string | null;
  updatedAt: Date | null;
}

/** Cambios de la configuracion del portal (siempre se guardan completos). */
export interface ActualizarPortalConfigData {
  mesaAyudaEmail: string | null;
  contactoEmail: string | null;
  facturacionEmails: string[];
  facturacionTelefonos: string[];
  manualUrl: string | null;
  reglamentoUrl: string | null;
  holdReservaMinutos: number;
  maxStandsReserva: number;
  mantenimientoActivo: boolean;
  mantenimientoInicio: Date | null;
  mantenimientoFin: Date | null;
  mantenimientoPermiteCerrar: boolean;
  bloqueoReservaActivo: boolean;
  bloqueoReservaInicio: Date | null;
  bloqueoReservaFin: Date | null;
  updatedBy: string | null;
}
