import { z } from "zod";
import { AUSPICIO_IMPORTE_MAX, MAX_AUSPICIOS_SOLICITUD, MAX_RESERVA_ADMIN_STANDS, MONEDAS, TIPOS_COMPROBANTE, TIPOS_CONTRATO_VALORES, TIPOS_DESCUENTO, DESCUENTO_PORCENTAJE_MAX, DESCUENTO_PORCENTAJE_MIN } from "@/lib/shared/constants";
import { montoNetoCuotaSchema } from "@/validators/contratos.validator";

export const reservaRequestSchema = z.object({
  standIds: z.array(z.string()).min(1),
  /** Moneda elegida para la solicitud/contrato. */
  moneda: z.enum([MONEDAS.USD, MONEDAS.PEN]).optional(),
  /** Hold creado al abrir el wizard. */
  holdId: z.string().uuid().optional(),
  documentos: z.array(z.string()).optional(),
  cuotas: z.array(z.object({
    porcentaje: z.number().min(0).max(100),
    fechaVencimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })).min(1).max(9).optional(),
  datos: z.object({
    razonSocial: z.string(),
    tipoDocumento: z.string(),
    numeroDocumento: z.string(),
    email: z.string().email(),
    tipoComprobante: z.string().max(20).optional(),
    direccion: z.string().max(200).optional(),
    telefono: z.string().max(20).optional(),
    contacto: z.string().max(150).optional(),
  }).optional(),
});

export type ReservaRequestInput = z.infer<typeof reservaRequestSchema>;

/** Reserva administrativa a nombre de una empresa (pabellones internacionales). */
export const reservaAdminSchema = z.object({
  eventoId: z.string().uuid(),
  empresaRuc: z.string().min(1).max(20),
  standIds: z.array(z.string()).min(1).max(MAX_RESERVA_ADMIN_STANDS),
  moneda: z.enum([MONEDAS.USD, MONEDAS.PEN]).optional(),
  tipoComprobante: z.enum([TIPOS_COMPROBANTE.FACTURA, TIPOS_COMPROBANTE.BOLETA]).optional(),
  tipoContrato: z.enum(TIPOS_CONTRATO_VALORES).optional(),
  descuentoPorcentaje: z.number().min(DESCUENTO_PORCENTAJE_MIN).max(DESCUENTO_PORCENTAJE_MAX).optional(),
  descuentoMonto: z.number().min(0).optional(),
  descuentosPorStand: z.array(z.object({
    standId: z.string().min(1),
    tipo: z.enum([TIPOS_DESCUENTO.PORCENTAJE, TIPOS_DESCUENTO.MONTO]),
    valor: z.number().min(0),
  })).optional(),
  cuotas: z.array(z.object({
    porcentaje: z.number().min(0).max(100),
    fechaVencimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })).min(1).max(9),
});

export type ReservaAdminInput = z.infer<typeof reservaAdminSchema>;

/** Auspicio elegido del catalogo de KBServicios, con el importe neto pactado. */
export const auspicioSolicitudSchema = z.object({
  tipoEvento: z.number().int().positive(),
  codigoEvento: z.number().int().positive(),
  codAuspicio: z.number().int().positive(),
  nombre: z.string().trim().min(1).max(200),
  tipo: z.string().trim().max(100).default(""),
  importe: z.number().positive().max(AUSPICIO_IMPORTE_MAX),
  moneda: z.enum([MONEDAS.USD, MONEDAS.PEN]),
});

/**
 * Reserva administrativa de stands y/o auspicios (`reserva_empresa_auspicio`). Sus cuotas van por porcentaje, como en
 * pabellones; el monto sin IGV por cuota es opcional (si viene en todas, manda y debe sumar el neto del contrato).
 */
export const reservaAdminAuspicioSchema = reservaAdminSchema
  .extend({
    standIds: z.array(z.string()).max(MAX_RESERVA_ADMIN_STANDS).default([]),
    auspicios: z.array(auspicioSolicitudSchema).max(MAX_AUSPICIOS_SOLICITUD).default([]),
    cuotas: z.array(reservaAdminSchema.shape.cuotas.element.extend({ montoNeto: montoNetoCuotaSchema.optional() })).min(1).max(9),
  })
  .refine((v) => v.standIds.length > 0 || v.auspicios.length > 0, {
    message: "Selecciona al menos un stand o un auspicio.",
    path: ["standIds"],
  });

export type ReservaAdminAuspicioInput = z.infer<typeof reservaAdminAuspicioSchema>;
