import { z } from "zod";
import { cronogramaCuotasShape } from "@/validators/facturacion.validator";
import { CIERRE_SGC_TEXTOS, CONTRATO_TITULARES_VALORES, EMPRESAS_CONTRATO_BUSQUEDA, ESTADOS_SOLICITUD, ETAPAS_SEGUIMIENTO_SOLICITUD, MAX_FACTURACION_ANTICIPADA_LOTE, MAX_NOMBRE_DOCUMENTO, MODOS_NOTIFICACION, MONEDAS, MONEDAS_SOLICITUD, REVISION_AREAS, RESULTADOS_APROBACION, REGEX_PAIS, ROLES_EMPRESA_CONTRATO_VALORES, SOLICITUDES_FILTRO_CONTRATO, SOLICITUDES_FILTRO_DD, SOLICITUDES_FILTRO_TIPO, SOLICITUDES_FILTRO_SGC, SOLICITUDES_ORDEN, TIPOS_DOCUMENTO_PERSONA, UPLOADS_URL_PREFIX } from "@/lib/shared/constants";

export const solicitudesListarSchema = z.object({
  eventoId: z.string().uuid(),
  page: z.coerce.number().int().min(1).default(1),
  /* 500 permite la exportacion completa (CSV/Excel) en pocas llamadas. */
  per_page: z.coerce.number().int().min(1).max(500).default(10),
  search: z.string().max(200).optional(),
  estado: z.enum(Object.values(ESTADOS_SOLICITUD) as [string, ...string[]]).optional(),
  dd: z.enum(Object.values(SOLICITUDES_FILTRO_DD) as [string, ...string[]]).optional(),
  empresa: z.string().max(200).optional(),
  /** Empresa seleccionada en el modo "Ver como" (solo admin). */
  empresaId: z.string().uuid().optional(),
  standCode: z.string().max(50).optional(),
  pais: z.string().regex(REGEX_PAIS, "Pais invalido").optional(),
  areaPendiente: z.enum(Object.values(REVISION_AREAS) as [string, ...string[]]).optional(),
    sgc: z.enum(Object.values(SOLICITUDES_FILTRO_SGC) as [string, ...string[]]).optional(),
    contrato: z.enum(Object.values(SOLICITUDES_FILTRO_CONTRATO) as [string, ...string[]]).optional(),
    docsObservados: z.enum(["true", "false"]).optional(),
  observadoPor: z.enum(["asociado", "legal"]).optional(),
  tipo: z.enum(Object.values(SOLICITUDES_FILTRO_TIPO) as [string, ...string[]]).optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  orden: z.enum(Object.values(SOLICITUDES_ORDEN) as [string, ...string[]]).default(SOLICITUDES_ORDEN.RECIENTES),
  moneda: z.enum(Object.values(MONEDAS_SOLICITUD) as [string, ...string[]]).optional(),
  /** Etapa de seguimiento calculada (ETAPAS_SEGUIMIENTO_SOLICITUD); se filtra en memoria. */
  etapa: z.enum(Object.values(ETAPAS_SEGUIMIENTO_SOLICITUD) as [string, ...string[]]).optional(),
});

export const solicitudesEstadisticasSchema = z.object({
  eventoId: z.string().uuid(),
  tipo: z.enum(Object.values(SOLICITUDES_FILTRO_TIPO) as [string, ...string[]]).optional(),
  moneda: z.enum(Object.values(MONEDAS_SOLICITUD) as [string, ...string[]]).optional(),
});

export const solicitudesPaisesSchema = z.object({
  eventoId: z.string().uuid(),
  tipo: z.enum(Object.values(SOLICITUDES_FILTRO_TIPO) as [string, ...string[]]).optional(),
});

export const solicitudesDetalleSchema = z.object({
  id: z.string().uuid(),
});

export const solicitudesCambiarMonedaSchema = z.object({
  solicitudId: z.string().uuid(),
  moneda: z.enum([MONEDAS.USD, MONEDAS.PEN]),
});

export const solicitudesRevisarSchema = z.object({
  solicitudId: z.string().uuid(),
  area: z.enum(Object.values(REVISION_AREAS) as [string, ...string[]]),
  estado: z.enum(Object.values(RESULTADOS_APROBACION) as [string, ...string[]]),
  comentario: z.string().max(2000).optional(),
  /** Documentos (IDs) observados por el Asociado; obligatorio si estado = observado. */
  documentosObservados: z.array(z.string().uuid()).max(50).optional(),
});

/** Reenvio del cliente tras una observacion local (Asociado). */
export const solicitudesReenviarObservacionSchema = z.object({
  solicitudId: z.string().uuid(),
});

/** Habilitador del revisor para mostrar la firma del contrato posterior. */
export const solicitudesHabilitarContratoSchema = z.object({
  solicitudId: z.string().uuid(),
});

/** Titular del contrato (caso especial): empresa de facturacion (por defecto) o empresa solicitante. */
export const solicitudesContratoTitularSchema = z.object({
  solicitudId: z.string().uuid(),
  titular: z.enum(CONTRATO_TITULARES_VALORES),
});

/** Cuerpo de POST `/api/solicitudes/empresas-contrato`: empresa que firma el contrato o que factura (pabellones). */
export const solicitudesEmpresasContratoSchema = z.object({
  solicitudId: z.string().uuid(),
  rol: z.enum(ROLES_EMPRESA_CONTRATO_VALORES),
  empresaId: z.string().uuid(),
});

/** Cuerpo de POST `/api/solicitudes/empresas-contrato/actualizar`: datos vigentes de las empresas a la solicitud. */
export const solicitudesActualizarEmpresasContratoSchema = z.object({
  solicitudId: z.string().uuid(),
  rol: z.enum(ROLES_EMPRESA_CONTRATO_VALORES),
});

/** Consulta de GET `/api/facturacion/empresas-contrato/buscar`: razon social o documento. */
export const empresasContratoBuscarSchema = z.object({
  q: z.string().trim().min(EMPRESAS_CONTRATO_BUSQUEDA.MIN, "Escribe al menos 3 caracteres (razon social o RUC)").max(EMPRESAS_CONTRATO_BUSQUEDA.MAX),
});

/** Consulta de GET `/api/facturacion/empresas-contrato/ficha`. */
export const empresasContratoFichaSchema = z.object({
  solicitudId: z.string().uuid(),
  rol: z.enum(ROLES_EMPRESA_CONTRATO_VALORES),
  empresaId: z.string().uuid(),
});

/** Cuerpo de POST `/api/facturacion/empresas-contrato/ficha`: solo campos del formulario, con el largo de la ficha. */
export const empresasContratoCorregirFichaSchema = empresasContratoFichaSchema.extend({
  datos: z
    .object({
      razonSocial: z.string().trim().max(200),
      pais: z.string().trim().max(2),
      direccionFiscal: z.string().trim().max(250),
      telefono: z.string().trim().max(30),
      correo: z.string().trim().max(150),
      representanteNombre: z.string().trim().max(200),
      representanteTipoDocumento: z.enum([TIPOS_DOCUMENTO_PERSONA.DNI, TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA, TIPOS_DOCUMENTO_PERSONA.PASAPORTE]),
      representanteDocumento: z.string().trim().max(15),
      partidaElectronica: z.string().trim().max(50),
      pagosNombre: z.string().trim().max(200),
      pagosTelefono: z.string().trim().max(35),
    })
    .strict()
    .partial(),
});

/** Cuerpo de POST `/api/solicitudes/editar-cuotas`: cronograma nuevo completo y motivo, sin adenda. */
export const solicitudesEditarCuotasSchema = z.object({
  solicitudId: z.string().uuid(),
  ...cronogramaCuotasShape,
});

/** Cuerpo de POST `/api/solicitudes/cerrar-sgc`: contrato firmado por el cliente y Gerencia (PDF ya subido). */
export const solicitudesCerrarSgcSchema = z.object({
  solicitudId: z.string().uuid(),
  /* Solo archivos propios: la URL no puede apuntar a otro servidor. */
  url: z.string().max(500).startsWith(UPLOADS_URL_PREFIX, CIERRE_SGC_TEXTOS.PDF_ILEGIBLE),
  nombre: z.string().trim().max(MAX_NOMBRE_DOCUMENTO).regex(/\.pdf$/i, CIERRE_SGC_TEXTOS.PDF_INVALIDO),
  firmadoCliente: z.literal(true, CIERRE_SGC_TEXTOS.FALTAN_FIRMAS),
  firmadoGerencia: z.literal(true, CIERRE_SGC_TEXTOS.FALTAN_FIRMAS),
});

/** Facturacion anticipada: una o varias solicitudes regulares (accion individual o masiva de la bandeja). */
export const solicitudesFacturacionAnticipadaSchema = z.object({
  solicitudIds: z
    .array(z.string().uuid())
    .min(1, "Selecciona al menos una solicitud")
    .max(MAX_FACTURACION_ANTICIPADA_LOTE, `Maximo ${MAX_FACTURACION_ANTICIPADA_LOTE} solicitudes por lote`),
});

/** Notificacion manual del resultado al cliente desde la bandeja. */
export const solicitudesNotificarSchema = z.object({
  solicitudId: z.string().uuid(),
  to: z.string().trim().email("Correo invalido"),
  modo: z.enum([MODOS_NOTIFICACION.AUTOMATICO, MODOS_NOTIFICACION.PERSONALIZADO]),
  mensaje: z.string().max(5000).optional(),
});

/** Documento adjunto de una solicitud (contrato, firmado o anexo con requisito RF-13). */
export const uploadDocumentoSchema = z.object({
  solicitudId: z.string().min(1, "solicitudId requerido"),
  url: z.string().min(1, "url requerida").max(500),
  nombre: z.string().trim().max(200).optional(),
  tipo: z.string().max(30).optional(),
  requisito: z.string().max(30).optional().nullable(),
  /** Eventos con contrato posterior: permite los anexos iniciales de la reserva. */
  permitirAnexosIniciales: z.boolean().optional(),
  /** Solo la firma digital del servidor puede adjuntar un contrato firmado en estos eventos. */
  firmaDigital: z.boolean().optional(),
  /** El Asociado sube un contrato firmado en nombre del cliente (flujo alterno). */
  subirFirmaAsociado: z.boolean().optional(),
  /** Declaracion del Asociado: el PDF subido ya lleva la firma del cliente. */
  firmadoCliente: z.boolean().optional(),
  /** Declaracion del Asociado: el PDF subido ya lleva la firma de Gerencia del IIMP. */
  firmadoGerencia: z.boolean().optional(),
  /** El Asociado sube la version corregida del contrato para una observacion SGC. */
  subirContratoAsociado: z.boolean().optional(),
  /** El Asociado adjunta un documento anexo a la solicitud. */
  subirAnexoAsociado: z.boolean().optional(),
  /** Observacion exacta del SGC que corrige este archivo. */
  sgcObservationId: z.string().max(64).optional().nullable(),
  /** Documento del SGC a versionar; null = documento nuevo requerido. */
  sgcDocumentId: z.string().max(64).optional().nullable(),
  /** Titulo exacto de la observacion (anexos arbitrarios). */
  sgcTitle: z.string().trim().max(300).optional().nullable(),
  /** Pieza del grupo de adjuntos del SGC. */
  sgcPieceId: z.string().max(64).optional().nullable(),
});

/** RF-08: imagen del recorte del pabellon (se guarda tras subirla a /api/upload). */
export const solicitudesRecortePlanoSchema = z.object({
  solicitudId: z.string().uuid(),
  url: z.string().min(1, "url requerida").max(500),
});
