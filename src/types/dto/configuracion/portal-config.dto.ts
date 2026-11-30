/** Configuracion publica del portal (login/presala). Campo vacio = enlace oculto. */
export interface PortalConfigDTO {
  mesaAyudaEmail: string | null;
  contactoEmail: string | null;
  /** Correos de contacto de Facturacion y Cobranzas (varios). */
  facturacionEmails: string[];
  /** Telefonos de contacto de Facturacion y Cobranzas (varios). */
  facturacionTelefonos: string[];
  manualUrl: string | null;
  reglamentoUrl: string | null;
  /** Minutos de bloqueo del stand al abrir el wizard de reserva. */
  holdReservaMinutos: number;
  /** Maximo de stands que un cliente puede solicitar en una reserva. */
  maxStandsReserva: number;
  /** Aviso global de mantenimiento para los usuarios del portal. */
  mantenimientoActivo: boolean;
  mantenimientoInicio: string | null;
  mantenimientoFin: string | null;
  mantenimientoPermiteCerrar: boolean;
  /** Bloqueo temporal de la vista de solicitar/reservar stands (/mapa). */
  bloqueoReservaActivo: boolean;
  bloqueoReservaInicio: string | null;
  bloqueoReservaFin: string | null;
}
