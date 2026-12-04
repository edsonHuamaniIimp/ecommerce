import { z } from "zod";
import { CONCEPTOS_FACTURA_CUOTA, MAX_CORREOS_COPIA_FACTURA, MAX_DESCRIPCION_FACTURA, RECORDATORIOS_FACTURACION, TIPOS_COMPROBANTE } from "@/lib/shared/constants";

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
