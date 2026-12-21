import type {
  EstadoFalloSie,
  OperacionIntentoFactura,
  OrigenIntentoFactura,
  TipoFalloSie,
  TipoSolicitud,
} from "@/lib/shared/constants";

/** Un intento fallido contra el SIE (fila de `facturacion_solicitud_intento` con los datos de su solicitud). */
export interface IntentoFallidoFactura {
  id: string;
  creadoEn: Date;
  solicitudId: string;
  cuotaId: string;
  /** Numero de la cuota (null si la cuota ya no existe). */
  cuotaNumero: number | null;
  origen: OrigenIntentoFactura;
  actor: string | null;
  resultado: string;
  httpStatus: number | null;
  mensaje: string | null;
  identificadorSie: string | null;
  operacion: OperacionIntentoFactura;
  /** Respuesta del SIE en texto (JSON), recortada. */
  respuestaSie: string | null;
  empresa: string | null;
  documento: string | null;
  stands: string;
  moneda: string;
  tipoSolicitud: string | null;
  /** Contrato del SIE vigente de la solicitud (la reserva ya quedo registrada). */
  iimpContrato: string | null;
  /** La cuota ya tiene documentos registrados (stands y auspicios). */
  cuotaConDocumentos: boolean;
  /** La solicitud ya tiene requisitos de facturacion declarados. */
  requisitosDeclarados: boolean;
}

/** Filtros de lectura de la bitacora (el rango es obligatorio para acotar la consulta). */
export interface FiltrosIntentosFallidos {
  desde: Date;
  /** Exclusivo. */
  hasta: Date;
  /** Tipo de solicitud de la vista (null = flujo regular). */
  tipoSolicitud: TipoSolicitud | null;
  eventoId: string | null;
  limite: number;
}

/** Una cuota con fallos en el SIE (fila de la pestaña "Errores SIE"): resume todos sus intentos. */
export interface FalloSieCuota {
  cuotaId: string;
  solicitudId: string;
  cuotaNumero: number | null;
  empresa: string | null;
  documento: string | null;
  stands: string;
  moneda: string;
  operacion: OperacionIntentoFactura;
  primerFallo: Date;
  ultimoFallo: Date;
  intentos: number;
  /** Del ultimo intento. */
  origen: OrigenIntentoFactura;
  actor: string | null;
  tipo: TipoFalloSie;
  httpStatus: number | null;
  mensaje: string | null;
  /** Ultimo identificador del SIE informado (para ubicar el error en sus logs). */
  identificadorSie: string | null;
  estado: EstadoFalloSie;
}

/** Resultado de la pestaña "Errores SIE": cuotas paginadas y conteos del rango filtrado. */
export interface ListadoFallosSie {
  data: FalloSieCuota[];
  total: number;
  resumen: {
    cuotas: number;
    pendientes: number;
    resueltos: number;
    intentos: number;
    porTipo: Array<{ tipo: TipoFalloSie; cuotas: number }>;
  };
  desde: string;
  hasta: string;
}

/** Datos del Excel: las cuotas (una fila) y cada intento (bitacora completa). */
export interface ReporteFallosSie {
  generadoEn: Date;
  desde: string;
  hasta: string;
  cuotas: FalloSieCuota[];
  intentos: Array<IntentoFallidoFactura & { tipo: TipoFalloSie }>;
}
