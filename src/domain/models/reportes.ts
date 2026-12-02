import type { EtapaAprobacionSolicitud, ResponsableEtapa, TramoDiasSinMovimiento } from "@/lib/shared/constants";

export interface ResumenPaisSolicitudes {
  pais: string | null;
  empresas: number;
  solicitudes: number;
}

export interface EmpresaPaisReporte {
  empresaId: string | null;
  pais: string | null;
  ruc: string | null;
  tipoDocumento: string | null;
  razonSocial: string;
  estado: string | null;
  solicitudes: number;
  solicitudesActivas: number;
  solicitudesInactivas: number;
  datosValidadosEn: string | null;
}

/** Distribucion de una metrica por pais dentro del mapa de pabellones. */
export interface PaisMetricaPabellon {
  pais: string | null;
  empresas: number;
  solicitudes: number;
}

/** Metricas agregadas de un pabellon o de un bloque del plano. */
export interface PabellonMapaReporte {
  planoCodigo: string | null;
  planoNombre: string | null;
  pabellon: string | null;
  empresas: number;
  solicitudes: number;
  paises: PaisMetricaPabellon[];
}

/** Metricas agregadas de un bloque concreto del plano 2D. */
export interface BloqueMapaReporte {
  planoCodigo: string;
  bloqueId: string;
  standCode: string | null;
  empresas: number;
  solicitudes: number;
  paises: PaisMetricaPabellon[];
}

/** Respuesta del mapa de calor de pabellones. */
export interface MapaPabellonesReporte {
  pabellones: PabellonMapaReporte[];
  bloques: BloqueMapaReporte[];
}

/** Datos exportables de una solicitud. */
export interface ReporteExportacionSolicitud {
  id: string;
  empresa: string | null;
  ruc: string | null;
  pais: string | null;
  estado: string | null;
  activa: boolean;
  createdAt: string;
  updatedAt: string;
  usuario: string | null;
  email: string | null;
  standCodes: string[];
  pabellones: string[];
  tipoStand: string | null;
  precio: number;
}

/** Datos exportables de un stand vinculado a una solicitud. */
export interface ReporteExportacionStand {
  solicitudId: string;
  empresa: string | null;
  ruc: string | null;
  pais: string | null;
  standCode: string | null;
  bloqueId: string | null;
  pabellon: string | null;
  estadoSolicitud: string | null;
  activa: boolean;
  tipoStand: string | null;
  precio: number;
}

/** Dataset completo para el Excel de reportes. */
export interface ReporteExportacion {
  empresas: EmpresaPaisReporte[];
  solicitudes: ReporteExportacionSolicitud[];
  stands: ReporteExportacionStand[];
}

/** Fila unificada por stand: solicitud activa o pre-reserva activa. */
export interface ReporteStandRegistro {
  tipo: "solicitud" | "pre_reserva";
  standCode: string | null;
  bloqueId: string | null;
  pabellon: string | null;
  tipoStand: string | null;
  empresa: string | null;
  precio: number;
  ruc: string | null;
  sie: string | null;
  estado: string | null;
  email: string | null;
  fecha: string | null;
  nota: string | null;
}

export type ReporteSolicitudesPreReservas = ReporteStandRegistro[];

/** Una solicitud que aun no llega a Facturacion, con su etapa y quien debe actuar. */
export interface PendienteAprobacionFila {
  solicitudId: string;
  /** Etiqueta del tipo de solicitud (alquiler regular, reserva administrativa...). */
  tipo: string;
  empresa: string | null;
  ruc: string | null;
  pais: string | null;
  standCodes: string;
  moneda: string;
  monto: number;
  /** `plan` = suma del plan de cuotas (con IGV); `precio` = precio neto convertido (sin IGV). */
  montoOrigen: "plan" | "precio";
  etapa: EtapaAprobacionSolicitud;
  /** null en las rechazadas (no cuentan como pendientes). */
  responsable: ResponsableEtapa | null;
  diasSinMovimiento: number;
  diasDesdeCreacion: number;
  creada: string;
  actualizada: string;
  /** Ultima observacion (revisor o SGC) o motivo de rechazo. */
  observacion: string | null;
  correo: string | null;
  usuario: string | null;
}

export interface MontoMoneda {
  moneda: string;
  monto: number;
}

/** Reporte "Pendientes de aprobacion": solicitudes activas que aun no tienen orden de pago. */
export interface ReportePendientesAprobacion {
  generadoEn: string;
  /** Pendientes (sin rechazadas). */
  totalPendientes: number;
  totalRechazadas: number;
  montos: MontoMoneda[];
  etapas: Array<{ etapa: EtapaAprobacionSolicitud; solicitudes: number; montos: MontoMoneda[] }>;
  responsables: Array<{ responsable: ResponsableEtapa; solicitudes: number; montos: MontoMoneda[] }>;
  antiguedad: Array<{ tramo: TramoDiasSinMovimiento; solicitudes: number }>;
  /** Pendientes primero (por etapa del flujo y mas dias sin movimiento), luego rechazadas. */
  filas: PendienteAprobacionFila[];
}
