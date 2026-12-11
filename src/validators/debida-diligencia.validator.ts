import { z } from "zod";
import {
  DD_ACCIONES_LEGAL,
  DD_ACCIONES_REVISION,
  DD_ALCANCES_REVISION,
  DD_DERIVACION_COMUNICACIONES_MAX_EXPEDIENTES,
  DD_MENSAJES,
  DD_DOCUMENTO_ESTADOS,
  DD_DOCUMENTOS,
  DD_MAX_DOCUMENTOS_EXPEDIENTE,
  DD_ESTADOS,
  DD_ESTADOS_EVALUACION,
  DD_MAX_BENEFICIARIOS,
  DD_MATRIZ_PER_PAGE_MAX,
  DD_MAX_VINCULOS,
  DD_RESULTADOS,
  DD_MAX_OBSERVACIONES,
  DD_PER_PAGE_DEFAULT,
  DD_PORCENTAJE_MAX,
  DD_REPUTACION_ORDEN,
  DD_REPUTACION_RESULTADOS,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_TIPOS_VINCULO_PERSONA,
  DD_VINCULOS,
  REGEX_EMAIL,
  REGEX_NACIONALIDAD,
} from "@/lib/shared/constants";

/** Convierte los valores de un catalogo en tupla literal para Zod. */
function valores<T extends string>(catalogo: Record<string, T>): [T, ...T[]] {
  return Object.values(catalogo) as [T, ...T[]];
}

const textoNullable = (max: number) =>
  z.union([z.literal(""), z.string().trim().max(max)]).nullable().default(null);

const emailNullable = z
  .union([z.literal(""), z.string().trim().regex(REGEX_EMAIL, "Correo inválido")])
  .nullable()
  .default(null);

const nacionalidadNullable = z
  .union([
    z.literal(""),
    z.string().trim().max(80).regex(REGEX_NACIONALIDAD, "Nacionalidad inválida"),
  ])
  .nullable()
  .default(null);

const tipoRelacionSchema = z.preprocess(
  (valor) => (valor == null ? [] : Array.isArray(valor) ? valor : [valor]),
  z
    .array(z.enum(valores(DD_VINCULOS)))
    .max(DD_MAX_VINCULOS)
    .transform((valores) => [...new Set(valores)]),
);

const tipoDocumentoSchema = z.enum(valores(DD_DOCUMENTOS)).nullable().default(null);

const beneficiarioSchema = z.object({
  nombre: z.string().trim().min(1, "El nombre o razón social es obligatorio").max(200),
  documento: z.string().trim().min(1, "El documento es obligatorio").max(30),
  tipoDocumento: z.enum(valores(DD_TIPOS_DOCUMENTO_VINCULO)).nullable().optional(),
  nacionalidad: z
    .string()
    .trim()
    .min(1, "La nacionalidad es obligatoria")
    .max(80)
    .regex(REGEX_NACIONALIDAD, "Nacionalidad inválida"),
  porcentaje: z
    .number()
    .min(0, "El porcentaje no puede ser negativo")
    .max(DD_PORCENTAJE_MAX, "El porcentaje no puede superar 100"),
  tipoVinculoPersona: z
    .enum(valores(DD_TIPOS_VINCULO_PERSONA))
    .nullable()
    .optional(),
});

const documentoSchema = z.object({
  tipo: z.enum(valores(DD_DOCUMENTOS)),
  nombre: z.string().trim().min(1).max(250),
  url: z.string().trim().min(1).max(500),
  estado: z.enum(valores(DD_DOCUMENTO_ESTADOS)).default(DD_DOCUMENTO_ESTADOS.CARGADO),
});

/** Guardado del wizard (borrador o correccion). Los campos son opcionales para permitir guardar por pasos. */
export const ddGuardarSchema = z.object({
  tipoRelacionComercial: tipoRelacionSchema,
  tipoRelacionComercialOtro: textoNullable(200),
  actividadEconomica: textoNullable(120),
  actividadEconomicaOtro: textoNullable(200),
  paisConstitucion: textoNullable(80),
  sitioWeb: textoNullable(200),
  emailRepresentante: emailNullable,
  aceptaDatos: z.boolean().default(false),
  aceptaVerificacion: z.boolean().default(false),
  declaraVerdad: z.boolean().default(false),
  representanteNombre: textoNullable(200),
  representanteTipoDocumento: textoNullable(30),
  representanteDocumento: textoNullable(20),
  representanteNacionalidad: nacionalidadNullable,
  beneficiarios: z
    .array(beneficiarioSchema)
    .max(DD_MAX_BENEFICIARIOS, `Máximo ${DD_MAX_BENEFICIARIOS} beneficiarios`)
    .default([]),
  documentos: z.array(documentoSchema).max(DD_MAX_DOCUMENTOS_EXPEDIENTE).default([]),
});

/** Adjunta la declaracion de vigencia a una DD aprobada de otro evento. */
export const ddRegularizarVigenciaSchema = z.object({
  expedienteId: z.string().trim().min(1, "expedienteId requerido"),
  nombre: z.string().trim().min(1, "nombre requerido").max(250),
  url: z.string().trim().min(1, "url requerida").max(500),
});

/** Envio a revision: usa los datos guardados; al responder a Legal incluye el comentario del cliente. */
export const ddEnviarSchema = z.object({
  respuestaLegal: textoNullable(2000),
});

/** Resolucion de Logistica. */
export const ddRevisarSchema = z
  .object({
    expedienteId: z.string().min(1, "expedienteId requerido"),
    alcance: z.enum(valores(DD_ALCANCES_REVISION)).default(DD_ALCANCES_REVISION.EXPEDIENTE),
    accion: z.enum(valores(DD_ACCIONES_REVISION)),
    motivo: textoNullable(1000),
    informeLogisticaUrl: z
      .string()
      .trim()
      .url("Ingrese un link válido")
      .max(500)
      .refine((valor) => /^https?:\/\//i.test(valor), "El link debe empezar con http:// o https://")
      .nullable()
      .default(null),
    documentosObservados: z.array(z.enum(valores(DD_DOCUMENTOS))).default([]),
    observaciones: z
      .array(
        z.object({
          documentoTipo: tipoDocumentoSchema,
          texto: z.string().trim().min(1, "La observación no puede estar vacía").max(1000),
        }),
      )
      .max(DD_MAX_OBSERVACIONES)
      .default([]),
    derivarComunicaciones: z.boolean().default(false),
  })
  .superRefine((valor, ctx) => {
    if (valor.accion === DD_ACCIONES_REVISION.OBSERVAR) {
            if (valor.observaciones.length === 0 && !valor.motivo?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["observaciones"],
          message: "Registra al menos una observación o un motivo para observar el expediente",
        });
      }
    }
    if (valor.accion === DD_ACCIONES_REVISION.RECHAZAR && !valor.motivo?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["motivo"],
        message: "El motivo del rechazo es obligatorio",
      });
    }
  });

/** Derivacion manual de nombres a revision reputacional (Comunicaciones). */
export const ddDerivarComunicacionesSchema = z.object({
  expedienteId: z.string().min(1, "expedienteId requerido"),
  vinculoIds: z.array(z.string().min(1)).max(500).optional(),
});

/** Derivacion a Comunicaciones en lote (checks de la matriz): un grupo por expediente. */
export const ddDerivarComunicacionesLoteSchema = z.object({
  grupos: z
    .array(ddDerivarComunicacionesSchema)
    .min(1, DD_MENSAJES.DERIVACION_SIN_VINCULOS)
    .max(DD_DERIVACION_COMUNICACIONES_MAX_EXPEDIENTES, DD_MENSAJES.DERIVACION_DEMASIADOS_EXPEDIENTES),
});

/** Declaracion de SIG: todos los vinculos de la solicitud estan revisados y completos. */
export const ddDeclararVinculosCompletosSchema = z.object({
  expedienteId: z.string().min(1, "expedienteId requerido"),
  completos: z.boolean(),
});

/**
 * Decision de Legal (informe legal opcional). Con `gerencia` registra la decision de Gerencia
 * sobre un expediente Observado: conforme o rechazar (NO APTO).
 */
export const ddLegalResolverSchema = z
  .object({
    expedienteId: z.string().min(1, "expedienteId requerido"),
    decision: z.enum(valores(DD_ACCIONES_LEGAL)),
    motivo: textoNullable(2000),
    comentarioInterno: textoNullable(2000),
    gerencia: z.boolean().default(false),
    documentosObservados: z.array(z.enum(valores(DD_DOCUMENTOS))).max(DD_MAX_DOCUMENTOS_EXPEDIENTE).default([]),
    informeLegalNombre: z.string().trim().max(250).nullable().default(null),
    informeLegalUrl: z.string().trim().max(500).nullable().default(null),
  })
  .superRefine((valor, ctx) => {
    const nombre = valor.informeLegalNombre?.trim() ?? "";
    const url = valor.informeLegalUrl?.trim() ?? "";
    if (valor.decision === DD_ACCIONES_LEGAL.RECHAZAR && !valor.motivo?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["motivo"],
        message: valor.gerencia
          ? "El motivo de NO APTO es obligatorio"
          : "El motivo de Observado es obligatorio",
      });
    }
    if (valor.decision === DD_ACCIONES_LEGAL.OBSERVAR && !valor.motivo?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["motivo"],
        message: "El mensaje al cliente es obligatorio para Requiere DD reforzada",
      });
    }
    if (
      valor.gerencia &&
      valor.decision !== DD_ACCIONES_LEGAL.CONFORME &&
      valor.decision !== DD_ACCIONES_LEGAL.RECHAZAR
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["decision"],
        message: "Gerencia solo registra Conforme o NO APTO",
      });
    }
    if ((nombre && !url) || (!nombre && url)) {
      ctx.addIssue({
        code: "custom",
        path: ["informeLegalUrl"],
        message: "El informe legal debe incluir nombre y archivo",
      });
    }
  });

/** Inicio de revision de un caso reputacional. */
export const ddReputacionIniciarSchema = z.object({
  id: z.string().trim().min(1, "id requerido"),
});

/** Observacion de Comunicaciones; no incluye dictamen. */
export const ddReputacionObservarSchema = z
  .object({
    id: z.string().trim().min(1, "id requerido"),
    resultado: z
      .enum([
        DD_REPUTACION_RESULTADOS.ACEPTADO,
        DD_REPUTACION_RESULTADOS.OBSERVADO,
      ])
      .nullable()
      .default(null),
    comentario: textoNullable(1500),
    linkHallazgos: z
      .union([z.literal(""), z.string().trim().url("Ingrese un link válido").max(500)])
      .nullable()
      .default(null),
    cerrar: z.boolean().default(false),
    notificar: z.boolean().default(true),
  })
  .superRefine((valor, ctx) => {
    if (valor.cerrar && !valor.resultado) {
      ctx.addIssue({
        code: "custom",
        path: ["resultado"],
        message: "Selecciona el resultado de Comunicaciones para cerrar la revisión",
      });
    }
    if (
      valor.resultado === DD_REPUTACION_RESULTADOS.OBSERVADO &&
      !valor.linkHallazgos?.trim()
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["linkHallazgos"],
        message: "La fuente es obligatoria cuando el resultado es OBSERVADO",
      });
    }
  });

/** Resolucion de un caso reputacional. */
export const ddReputacionResolverSchema = z
  .object({
    id: z.string().min(1, "id requerido"),
    resultado: z.enum(valores(DD_REPUTACION_RESULTADOS)),
    comentario: textoNullable(1500),
    linkHallazgos: z.string().trim().url("Ingrese un link válido").max(500).nullable().default(null),
    cerrar: z.boolean().default(false),
    notificar: z.boolean().default(true),
  })
  .superRefine((valor, ctx) => {
    const requiereFuente =
      valor.resultado === DD_REPUTACION_RESULTADOS.OBSERVADO ||
      valor.resultado === DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA ||
      valor.resultado === DD_REPUTACION_RESULTADOS.CON_HALLAZGOS;
    if (requiereFuente && !valor.linkHallazgos?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["linkHallazgos"],
        message: "El link de sustento es obligatorio cuando hay hallazgos",
      });
    }
  });

/** Paginacion de las bandejas del modulo. */
export const ddPaginacionSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(DD_PER_PAGE_DEFAULT),
  search: z.string().trim().max(200).optional(),
  estado: z.string().trim().max(40).optional(),
  origen: z.string().trim().max(30).optional(),
  vinculo: z.string().trim().max(40).optional(),
  documentos: z.string().trim().max(20).optional(),
  reputacion: z.string().trim().max(40).optional(),
  asignacion: z.string().trim().max(40).optional(),
  solicitudes: z.string().trim().max(20).optional(),
  multiples: z.string().trim().max(20).optional(),
  orden: z.string().trim().max(30).optional(),
});

const ddFechaFiltroSchema = z.preprocess(
  (valor) => (typeof valor === "string" && valor.trim() === "" ? undefined : valor),
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener formato YYYY-MM-DD")
    .optional(),
);

/** Paginacion y filtros de la bandeja reputacional. */
export const ddReputacionQuerySchema = ddPaginacionSchema
  .extend({
    desde: ddFechaFiltroSchema,
    hasta: ddFechaFiltroSchema,
    orden: z.enum(valores(DD_REPUTACION_ORDEN)).optional(),
  })
  .superRefine((valor, ctx) => {
    if (valor.desde && valor.hasta && valor.desde > valor.hasta) {
      ctx.addIssue({
        code: "custom",
        path: ["hasta"],
        message: "La fecha hasta no puede ser menor que la fecha desde",
      });
    }
  });

/** Paginacion y filtros de la matriz del panel. */
export const ddMatrizQuerySchema = z.object({
  eventoId: z.string().trim().max(50).optional(),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(DD_MATRIZ_PER_PAGE_MAX).default(DD_PER_PAGE_DEFAULT),
  search: z.string().trim().max(200).optional(),
  estado: z.string().trim().max(40).optional(),
  vinculo: z.string().trim().max(40).optional(),
  multiples: z.string().trim().max(20).optional(),
});

/** Consulta de empresas con estado externo de debida diligencia. */
export const ddEmpresasQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(DD_PER_PAGE_DEFAULT),
  search: z.string().trim().max(200).optional(),
  documento: z.string().trim().max(50).optional(),
  resultado: z.enum(valores(DD_RESULTADOS)).optional(),
  estadoEvaluacion: z.enum(valores(DD_ESTADOS_EVALUACION)).optional(),
  evento: z.string().trim().max(120).optional(),
});

/** Consulta de clientes con evaluacion de debida diligencia. */
export const ddClientesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(DD_PER_PAGE_DEFAULT),
  search: z.string().trim().max(200).optional(),
  ruc: z.string().trim().max(20).optional(),
  estado: z.enum(valores(DD_ESTADOS)).optional(),
  resultado: z.enum(valores(DD_RESULTADOS)).optional(),
  estadoEvaluacion: z.enum(valores(DD_ESTADOS_EVALUACION)).optional(),
});



