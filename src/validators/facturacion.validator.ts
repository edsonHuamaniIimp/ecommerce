import { z } from "zod";
import { CONCEPTOS_FACTURA_CUOTA, ERRORES_SIE_MAX_BUSQUEDA, ERRORES_SIE_PER_PAGE_DEFAULT, ERRORES_SIE_PER_PAGE_MAX, ESTADOS_FALLO_SIE, TIPOS_FALLO_SIE, VISTAS_FACTURACION, type EstadoFalloSie, type TipoFalloSie, type VistaFacturacion, MAX_CORREOS_COPIA_FACTURA, MAX_CUOTAS_PERSONALIZADAS, MAX_ADENDAS_EDICION_CUOTAS, MAX_DESCRIPCION_FACTURA, MAX_MOTIVO_EDICION_CUOTAS, MIN_ADENDAS_EDICION_CUOTAS, MIN_MOTIVO_EDICION_CUOTAS, RECORDATORIOS_FACTURACION, REGEX_FECHA_ISO, TIPOS_COMPROBANTE } from "@/lib/shared/constants";

/** Correos adicionales (en copia) de la solicitud de factura de auspicios: validos, en minusculas y sin repetir. */
export const correosCopiaSchema = z
  .array(z.string().trim().toLowerCase().email("Correo en copia invalido").max(150, "Correo en copia demasiado largo"))
  .max(MAX_CORREOS_COPIA_FACTURA, `Maximo ${MAX_CORREOS_COPIA_FACTURA} correos en copia`)
  .transform((correos) => [...new Set(correos)]);

/** Cuerpo de POST `/api/facturacion/adjuntar-comprobante` (bandeja de Facturacion). */
export const adjuntarComprobanteFiscalSchema = z.object({
  cuotaId: z.string().min(1, "cuotaId requerido"),
  tipo: z.enum([TIPOS_COMPROBANTE.FACTURA, TIPOS_COMPROBANTE.BOLETA], {
    message: "Tipo de comprobante invalido",
  }),
  numero: z.string().trim().min(1, "numero requerido").max(30, "numero demasiado largo"),
  url: z.string().min(1, "url requerida").max(500),
});

/** Parametro/cuerpo de `/api/facturacion/actualizar-datos` (GET vista previa, POST aplicar). */
export const actualizarDatosFacturacionSchema = z.object({
  solicitudId: z.string().trim().min(1, "solicitudId requerido").max(100),
});

/** Cronograma nuevo completo y motivo de un cambio de cuotas (Facturacion y Solicitudes). */
export const cronogramaCuotasShape = {
  cuotas: z
    .array(
      z.object({
        numero: z.number().int().min(1).max(MAX_CUOTAS_PERSONALIZADAS),
        monto: z.number({ message: "Monto invalido" }).positive("El monto debe ser mayor a cero").max(1_000_000_000),
        fechaVencimiento: z.string().regex(REGEX_FECHA_ISO, "Fecha invalida (AAAA-MM-DD)"),
      }),
    )
    .min(1, "Indica al menos una cuota")
    .max(MAX_CUOTAS_PERSONALIZADAS, `Maximo ${MAX_CUOTAS_PERSONALIZADAS} cuotas`),
  motivo: z
    .string()
    .trim()
    .min(MIN_MOTIVO_EDICION_CUOTAS, "Indica el motivo del cambio")
    .max(MAX_MOTIVO_EDICION_CUOTAS, "Motivo demasiado largo"),
};

/** Cuerpo de POST `/api/facturacion/editar-cuotas`: cronograma nuevo completo y motivo (las reglas de negocio, en el servicio). */
export const editarCuotasSchema = z.object({
  facturacionId: z.string().trim().min(1, "facturacionId requerido").max(100),
  ...cronogramaCuotasShape,
  adendas: z
    .array(
      z.object({
        nombre: z.string().trim().min(1, "Nombre de la adenda requerido").max(200, "Nombre de la adenda demasiado largo"),
        url: z.string().trim().min(1, "Adenda sin archivo").max(500),
      }),
    )
    .min(MIN_ADENDAS_EDICION_CUOTAS, "Sube al menos una adenda")
    .max(MAX_ADENDAS_EDICION_CUOTAS, `Maximo ${MAX_ADENDAS_EDICION_CUOTAS} adendas`),
});

/** Cuerpo de POST `/api/facturacion/recordatorios/enviar`. */
export const enviarRecordatoriosSchema = z.object({
  tipo: z.enum([RECORDATORIOS_FACTURACION.SIN_SOLICITUD, RECORDATORIOS_FACTURACION.DOCUMENTOS_PENDIENTES], {
    message: "Tipo de recordatorio invalido",
  }),
  facturacionIds: z
    .array(z.string().min(1))
    .min(1, "Selecciona al menos una empresa")
    .max(500, "Maximo 500 empresas por envio"),
});

/**
 * Conceptos (lineas) de la UNICA factura de una cuota de stands y auspicios: uno por concepto, sin repetir. Que sumen
 * el monto de la cuota se valida en el servicio.
 */
export const documentosCuotaSchema = z
  .array(
    z.object({
      concepto: z.enum([CONCEPTOS_FACTURA_CUOTA.AUSPICIO, CONCEPTOS_FACTURA_CUOTA.EXHIBICION], { message: "Concepto invalido" }),
      monto: z.number({ message: "Monto invalido" }).positive("El monto debe ser mayor a cero").max(1_000_000_000),
      descripcion: z.string().trim().max(MAX_DESCRIPCION_FACTURA, "Descripcion demasiado larga").nullish(),
    }),
  )
  .min(1, "La factura debe tener al menos un concepto")
  .max(Object.keys(CONCEPTOS_FACTURA_CUOTA).length, "La factura admite un concepto por cada tipo (exhibicion y auspicio)");

/** Query de GET `/api/facturacion/errores-sie` y `/api/facturacion/errores-sie/excel` (pestaña "Errores SIE"). */
export const erroresSieQuerySchema = z.object({
  vista: z.enum(Object.values(VISTAS_FACTURACION) as [VistaFacturacion, ...VistaFacturacion[]], {
    message: "vista requerida (regular | pabellones_internacionales | auspicios)",
  }),
  eventoId: z.string().trim().min(1).optional(),
  desde: z.string().regex(REGEX_FECHA_ISO, "desde debe ser AAAA-MM-DD").optional(),
  hasta: z.string().regex(REGEX_FECHA_ISO, "hasta debe ser AAAA-MM-DD").optional(),
  tipo: z.enum(Object.values(TIPOS_FALLO_SIE) as [TipoFalloSie, ...TipoFalloSie[]]).optional(),
  estado: z.enum(Object.values(ESTADOS_FALLO_SIE) as [EstadoFalloSie, ...EstadoFalloSie[]]).optional(),
  search: z.string().trim().max(ERRORES_SIE_MAX_BUSQUEDA).optional(),
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(ERRORES_SIE_PER_PAGE_MAX).default(ERRORES_SIE_PER_PAGE_DEFAULT),
});
