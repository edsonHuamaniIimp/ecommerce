import { z } from "zod";
import { CUOTAS_PORCENTAJE_DECIMALES_ESTANDAR, CUOTAS_PORCENTAJE_PASO, CUOTAS_SUMA_TOLERANCIA, IDIOMAS_DISPONIBLES, MAX_CUOTAS_PERSONALIZADAS, MONEDAS, type Idioma } from "@/lib/shared/constants";
import { fechasCuotasEstructuralmenteValidas, tieneDecimalesMaximos } from "@/lib/shared/utils/cuotas";
import { dateUtils } from "@/lib/shared/utils/date";

const fechaISO = /^\d{4}-\d{2}-\d{2}$/;

const cuotaSchema = z.object({
  porcentaje: z
    .number({ message: "Porcentaje invalido" })
    .gt(0, "Cada cuota debe tener un porcentaje mayor a 0")
    .lte(100, "El porcentaje no puede superar 100")
    .multipleOf(CUOTAS_PORCENTAJE_PASO, { message: `El porcentaje admite hasta ${CUOTAS_PORCENTAJE_DECIMALES_ESTANDAR} decimales` }),
  fechaVencimiento: z.string().regex(fechaISO, "Fecha invalida (usa yyyy-mm-dd)"),
});

/** Monto sin IGV pactado de una cuota fijada por monto (stands y auspicios): mayor a 0 y en centavos. */
export const montoNetoCuotaSchema = z
  .number({ message: "Monto sin IGV invalido" })
  .positive("El monto sin IGV de cada cuota debe ser mayor a 0")
  .refine((monto) => tieneDecimalesMaximos(monto, 2), { message: "El monto sin IGV admite hasta 2 decimales" });

/**
 * Cuota de la regeneracion de una solicitud existente. En stands y auspicios puede llevar su monto sin IGV (si llega,
 * manda y el porcentaje es informativo); el servicio exige que este en todas o en ninguna y que sumen el neto.
 */
const cuotaRegeneracionSchema = cuotaSchema.extend({
  montoNeto: montoNetoCuotaSchema.optional(),
});

const crearCuotasContratoSchema = <T extends z.ZodType<{ porcentaje: number; fechaVencimiento: string }>>(cuota: T) => z
  .array(cuota)
  .min(1, "Configura al menos una cuota")
  .max(MAX_CUOTAS_PERSONALIZADAS, `Maximo ${MAX_CUOTAS_PERSONALIZADAS} cuotas`)
  .refine(
    (cuotas) => Math.abs(cuotas.reduce((s, c) => s + c.porcentaje, 0) - 100) < CUOTAS_SUMA_TOLERANCIA,
    { message: "Las cuotas deben sumar 100%" },
  )
  .refine((cuotas) => fechasCuotasEstructuralmenteValidas(cuotas.map((c) => c.fechaVencimiento)), {
    message: "Las fechas deben ser validas y estar en orden ascendente",
  })
  .refine((cuotas) => cuotas.every((c) => c.fechaVencimiento > dateUtils.todayLimaInputValue()), {
    message: "Las fechas de pago deben ser futuras",
  });

/** Borrador del wizard de stands: porcentajes con hasta 2 decimales. */
const cuotasContratoSchema = crearCuotasContratoSchema(cuotaSchema);
/** Regeneracion de una solicitud existente: porcentajes con hasta 2 decimales y, en stands y auspicios, el monto sin IGV. */
const cuotasRegeneracionSchema = crearCuotasContratoSchema(cuotaRegeneracionSchema);

/** Datos del exhibidor para el cuerpo del contrato (paso Cuotas del wizard). */
const contratoDatosSchema = z.object({
  razonSocial: z.string().trim().max(200).optional(),
  ruc: z.string().trim().max(20).optional(),
  direccion: z.string().trim().max(250).optional(),
  representante: z.string().trim().max(200).optional(),
  representanteDni: z.string().trim().max(15).optional(),
  partidaElectronica: z.string().trim().max(50).optional(),
  /** Correo del contacto comercial del paso 1 (vacio = se usa el correo de la empresa). */
  correoContacto: z.string().trim().max(200).optional(),
});

/**
 * Cuerpo de POST `/api/contratos/generar`.
 * El cliente configura porcentajes y **fechas** (1..3 cuotas; los porcentajes suman 100%,
 * las fechas no son pasadas y van en orden ascendente). Los MONTOS NO se reciben:
 * se calculan en el servidor desde el precio del stand. Las imagenes del Anexo 1
 * (recortes por pabellon con version/fecha) tambien se generan en el servidor.
 */
export const generarContratoSchema = z.object({
  solicitudId: z.string().uuid("solicitudId invalido"),
  /** Moneda del contrato. */
  moneda: z.enum([MONEDAS.USD, MONEDAS.PEN]).optional(),
  /** Idioma del documento (F3); si falta se resuelve el del cliente. */
  idioma: z.enum(IDIOMAS_DISPONIBLES as [Idioma, ...Idioma[]]).optional(),
  /** Cuotas del plan; si faltan (p.ej. admin regenerando en una correccion SGC) se usa el plan persistido. */
  cuotas: cuotasRegeneracionSchema.optional(),
  /** Descuento comercial administrado desde la bandeja (solo admin). */
  descuentoTipo: z.enum(["porcentaje", "monto"]).optional(),
  descuentoValor: z.number().min(0).optional(),
  /** Descuento individual por stand; excluyente con el descuento global. */
  descuentosPorStand: z
    .array(z.object({
      standCode: z.string().trim().min(1).max(30),
      tipo: z.enum(["porcentaje", "monto"]),
      valor: z.number().min(0),
    }))
    .max(50)
    .optional(),
  /** Datos del exhibidor capturados en el wizard (cuerpo del contrato). */
  contrato: contratoDatosSchema.optional(),
});

/**
 * Cuerpo de POST `/api/contratos/borrador` y `/api/contratos/firmar-borrador`
 * (paso Contrato del wizard): genera el contrato con los stands seleccionados
 * **sin crear la solicitud** (se crea recien al enviar la reserva).
 */
export const borradorContratoSchema = z.object({
  standIds: z.array(z.string().uuid("standId invalido")).min(1, "Selecciona al menos un stand").max(50, "Demasiados stands"),
  /** Moneda del contrato. */
  moneda: z.enum([MONEDAS.USD, MONEDAS.PEN]).optional(),
  /** Idioma del documento (F3); si falta se resuelve el del cliente. */
  idioma: z.enum(IDIOMAS_DISPONIBLES as [Idioma, ...Idioma[]]).optional(),
  cuotas: cuotasContratoSchema,
  /** Datos del exhibidor capturados en el wizard (cuerpo del contrato). */
  contrato: contratoDatosSchema.optional(),
});

/**
 * Cuerpo de POST `/api/contratos/firmar` (RF-12): firma digital del cliente con la
 * imagen cargada en su perfil. No recibe archivos: el servidor estampa la firma.
 */
export const firmarContratoSchema = z.object({
  solicitudId: z.string().uuid("solicitudId invalido"),
  /** Idioma del documento (F3); si falta se resuelve el del cliente. */
  idioma: z.enum(IDIOMAS_DISPONIBLES as [Idioma, ...Idioma[]]).optional(),
  /** Datos del exhibidor capturados en el wizard (cuerpo del contrato). */
  contrato: contratoDatosSchema.optional(),
  /** Sellos vectoriales: uno por firmante (principal primero). */
  sellos: z
    .array(
      z.object({
        esSello: z.boolean(),
        nombres: z.string(),
        apellidos: z.string(),
        fecha: z.string(),
        imagen: z.string().optional(),
        secciones: z.array(
          z.object({
            pagina: z.number().int().min(1),
            x: z.number(),
            y: z.number(),
            w: z.number(),
            h: z.number(),
          }),
        ).max(4),
      }),
    )
    .max(10)
    .optional(),
});
