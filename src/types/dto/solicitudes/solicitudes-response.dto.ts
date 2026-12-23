import type { ApiResponse } from "@/lib/server/api-response";
import type { TipoDescuento, TipoDescuentoGlobal } from "@/lib/shared/constants";
import type { SolicitudDdEstadoDTO } from "./solicitud-dd-estado.dto";
import type { SgcVinculoDTO } from "../sgc/sgc-vinculo.dto";

interface ReevaluacionDTO {
  id: string;
  solicitudId: string;
  estado: string;
  motivo: string | null;
  documentos: unknown;
  createdBy: string | null;
  createdAt: string;
}

interface RevisionDTO {
  id: string;
  solicitudId: string;
  area: string;
  estado: string;
  comentario: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SolicitudDTO {
  id: string;
  /** Version de evento de los stands (TC del evento). */
  eventoId?: string | null;
  gessStandId: string | null;
  standCode: string;
  standCodes: string[];
  /** Stands de la solicitud con su bloque y pabellon de plano (ubicacion agrupada). */
  standsDetalle?: Array<{
    standCode: string;
    bloqueId: string | null;
    planoId: string | null;
    planoCodigo: string | null;
    planoNombre: string | null;
    /** Precio comercial unitario en USD. */
    precio?: number;
    tipoStand?: string | null;
  }>;
  /** Identificador del stand en el API externo (para integraciones M2M). */
  standApiId?: string | null;
  tipoStand: string | null;
  medidas: string | null;
  /** Precio base de la reserva en USD (del stand simple o suma de la reserva multiple). */
  precio: number;
  /** Moneda elegida para el contrato (USD | PEN). */
  moneda: string;
  /** Tipo de cambio aplicado al crear la solicitud (soles por dolar; 1 para USD). */
  tipoCambio: number | null;
  empresa: string | null;
  /** Pais ISO alpha-2 de la empresa vinculada. */
  pais?: string | null;
  /** RUC/documento del cliente (facturacion de la solicitud o empresa vinculada). */
  ruc?: string | null;
  email: string | null;
  userId: string | null;
  /** Tipo de solicitud (`reserva_empresa`); null para el flujo regular. */
  tipo?: string | null;
  /** Snapshot del cronograma de pagos (fechas/montos del contrato). */
  planCuotas?: {
    modalidad?: string;
    moneda?: string;
    netoLista?: number;
    descuentoTipo?: TipoDescuento;
    descuentoValor?: number;
    descuentoPorcentaje?: number;
    descuentoMonto?: number;
    netoDescontado?: number;
    igv?: number;
    total?: number;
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
    cuotas?: Array<{
      numero: number;
      porcentaje: number;
      monto: number;
      fechaVencimiento: string | null;
      /** Solo en el plan por monto: monto sin IGV pactado de la cuota. */
      montoNeto?: number;
    }>;
    /** `monto` si las cuotas se fijaron por monto sin IGV (stands y auspicios); sin valor = por porcentaje. */
    modoCuotas?: string;
  } | null;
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
  /** Estado de pago/facturacion, independiente del estado de flujo. */
  estadoPago?: string | null;
  estadoSolicitud: string;
  flgActivo: boolean;
  /** El revisor habilito la firma del contrato para el cliente. */
  contratoHabilitado?: boolean;
  /** RF-08: URL de la imagen del recorte del pabellon (se adjunta al contrato). */
  recortePlanoUrl?: string | null;
  documentos: string[];
  imagenes: string[];
  updatedAt: string;
  createdAt: string;
  docsAdjuntosCount: number;
  clienteDocsAdjuntosCount: number;
  /** Documentos del administrador/contrato (`userId` null). */
  docsAdminCount: number;
    docsAdjuntos: Array<{ id: string; url: string; nombre: string; userId: string | null; uploadedBy: string | null; categoria: string | null; requisito: string | null; sgcObservationId?: string | null; sgcDocumentId?: string | null; sgcTitle?: string | null; sgcPieceId?: string | null; origen?: string | null; createdAt: string; estado?: string | null; motivoObservacion?: string | null; observadoPor?: string | null; observadoAt?: string | null }>;
  revisiones: RevisionDTO[];
  reevaluaciones: ReevaluacionDTO[];
  revisionAsociado: RevisionDTO | null;
  revisionLegal: RevisionDTO | null;
  tieneFacturacion: boolean;
  /** La facturacion ya tiene factura solicitada o emitida, pago, voucher o registro en el SIE (cuotas fijas en Solicitudes). */
  facturacionConMovimiento?: boolean;
  tipoFacturacion: string | null;
  facturacionId: string | null;
  /** Paso a Facturacion antes de la aprobacion del SGC (solo alquiler regular); null = flujo normal. */
  facturacionAnticipadaAt?: string | null;
  facturacionAnticipadaPor?: string | null;
  /** Titular del contrato (CONTRATO_TITULARES); null = empresa de facturacion (por defecto). */
  contratoTitular?: string | null;
  /** RUC de la empresa vinculada a la cuenta del cliente. */
  rucCuenta?: string | null;
  /** Estado del expediente en el SGC (null = no aplica / aun sin expediente). */
  sgcEstadoEnvio: string | null;
  sgcLifecycleStatus: string | null;
  sgcStage: string | null;
  /** Motivo textual de la ultima devolucion/rechazo del SGC. */
  sgcDevolucionMotivo?: string | null;
  /** true/false si el SGC exige cambio documental; null = no informado. */
  sgcDevolucionRequiereCambio?: boolean | null;
  /** Casuística de subsanación declarada por el admin (null = no declarada). */
  sgcSubsanacionMotivo: string | null;
  /** Modo de la subsanación vigente: `nuevo_contrato` | `mismo_contrato` (null = libre/legacy). */
  sgcSubsanacionModo: string | null;
  /** Fecha del ultimo reenvio de correccion (null = aun no solicitado). */
  sgcSubsanacionReenviadaAt?: string | null;
  /** Observaciones por documento de la ultima devolucion del SGC (campo opcional; puede no venir). */
  sgcObservaciones?: Array<{
    observationId?: string | null;
    documentId?: string | null;
    versionId?: string | null;
    versionNumber?: number | null;
    documentoLocalId?: string | null;
    categoria?: string | null;
    requisito?: string | null;
    nombre?: string | null;
    title?: string | null;
    message: string;
    severity?: string | null;
    status?: string | null;
    requiresDocumentChange?: boolean | null;
    requiresNewDocument?: boolean | null;
    expectedDocuments?: number | null;
    expectedDocumentTitles?: string[] | null;
    pieces?: Array<{ id: string; title: string; acceptedDocumentId?: string | null }> | null;
    documentsMissing?: number | null;
    documentIds?: string[] | null;
    resolvedAt?: string | null;
    createdBy?: string | null;
    createdAt?: string | null;
  }> | null;
  /** True si ya se enviaron documentos al expediente SGC (contrato y/o anexos). */
  sgcDocumentosEnviados: boolean;
  /**
   * Legal la dio por aprobada (Vigente) sin enviarla al SGC: el Asociado cargo el contrato firmado por cliente y
   * Gerencia (o hubo bypass admin antes del envio). Sus documentos adicionales quedan en la solicitud.
   */
  sgcAprobadoSinEnvio?: boolean;
  /** True si la integracion SGC esta habilitada (SGC_ENABLED=1) en el servidor. */
  sgcEnabled: boolean;
  /** Expediente trabajado directamente en el SGC y vinculado por su API (solo auspicios). */
  sgcVinculo?: SgcVinculoDTO | null;
  /** Estado resumido de Debida Diligencia de la empresa solicitante. */
  ddEstado?: SolicitudDdEstadoDTO;
}

export interface SolicitudesPaginatedDTO {
  data: SolicitudDTO[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

export type SolicitudesListResponse = ApiResponse<SolicitudesPaginatedDTO>;
export type SolicitudDetalleResponse = ApiResponse<SolicitudDTO>;
export type SolicitudNotificarResponse = ApiResponse<{ ok: boolean }>;
