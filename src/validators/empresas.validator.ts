import { z } from "zod";
import { CARGA_MASIVA_MAX_FILAS, CUOTAS_PORCENTAJE_PASO, CUOTAS_SUMA_TOLERANCIA, ESTADOS_EMPRESA, IDIOMAS, MAX_CUOTAS_PERSONALIZADAS, MAX_REPRESENTANTES_ADICIONALES, MENSAJES_CAMBIO_CORREO_ACCESO, REGEX_EMAIL, TIPOS_COMPROBANTE, TIPOS_DOCUMENTO_EMPRESA, TIPOS_DOCUMENTO_PERSONA, UBIGEO_PAIS_PERU, VALIDACIONES } from "@/lib/shared/constants";
import { validarDocumentoPersona } from "@/lib/shared/utils/documento-persona";
import { esEmailProvisional } from "@/lib/shared/utils/email";
import { resolverTipoDocumentoEmpresa, validarDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";

const emailOpcional = z
  .union([z.literal(""), z.string().trim().regex(REGEX_EMAIL, "Correo invalido")])
  .optional()
  .nullable();

const textoOpcional = z.string().trim().max(250).optional().nullable();

/** Representante legal adicional (los datos del principal viven en Empresa). */
const representanteAdicionalSchema = z.object({
  id: z.string().optional(),
  nombre: z.string().trim().min(2, "El nombre del representante es obligatorio").max(200),
  tipoDocumento: z.enum([
    TIPOS_DOCUMENTO_PERSONA.DNI,
    TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
    TIPOS_DOCUMENTO_PERSONA.PASAPORTE,
  ]).optional().nullable(),
  documento: z.string().trim().min(1, "El documento del representante es obligatorio").max(15),
  correo: emailOpcional,
  celular: z.string().trim().max(35).optional().nullable(),
  direccion: z.string().trim().max(100).optional().nullable(),
  /** Firma digital del representante (URL del storage). */
  firmaUrl: z.string().trim().max(500).optional().nullable(),
}).refine((v) => {
  const tipo = v.tipoDocumento ?? TIPOS_DOCUMENTO_PERSONA.DNI;
  return validarDocumentoPersona(tipo, v.documento) === null;
}, { message: "Documento del representante adicional invalido", path: ["documento"] });
/** Reemplazo de representantes adicionales desde el wizard de reserva. */
export const guardarRepresentantesAdicionalesSchema = z.object({
  representantes: z.array(representanteAdicionalSchema).max(MAX_REPRESENTANTES_ADICIONALES, `Maximo ${MAX_REPRESENTANTES_ADICIONALES} representantes adicionales`),
});
/** Campos base del alta/edicion de empresa (documento RUC de 11 digitos o RUT alfanumerico hasta 20). */
const empresaBaseSchema = z.object({
  ruc: z.string().trim().min(1, "El RUC/RUT es obligatorio").max(20),
  /** Tipo de documento (6 = RUC, 0 = no domiciliado/RUT); omitido = autodetecta. */
  tipoDocumento: z.enum([TIPOS_DOCUMENTO_EMPRESA.RUC, TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO]).optional().nullable(),
  /** Pais ISO 3166-1 alpha-2; omitido = PE. */
  pais: z.string().trim().regex(/^[A-Za-z]{2}$/, "Pais invalido (codigo ISO de 2 letras)").optional().nullable(),
  razonSocial: z.string().trim().min(2, "La razon social es obligatoria").max(200),
  sieCode: z.string().trim().max(20).optional().nullable(),
  logoUrl: z.string().max(500).optional().nullable(),
  nombreComercial: z.string().trim().max(200).optional().nullable(),
  direccionFiscal: textoOpcional,
  inicioOperaciones: z
    .union([z.literal(""), z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha invalida")])
    .optional()
    .nullable(),
  telefono: z.string().trim().max(30).optional().nullable(),
  emailContacto: emailOpcional,
  emailFacturacion: emailOpcional,
  representanteLegalNombre: z.string().trim().max(200).optional().nullable(),
  representanteLegalTipoDocumento: z.enum([
    TIPOS_DOCUMENTO_PERSONA.DNI,
    TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
    TIPOS_DOCUMENTO_PERSONA.PASAPORTE,
  ]).optional().nullable(),
  representanteLegalDni: z.string().trim().max(15).optional().nullable(),
  partidaElectronica: z.string().trim().max(50).optional().nullable(),
  nombreFriso: z.string().trim().max(200).optional().nullable(),
  actividadEconomica: z.string().trim().max(200).optional().nullable(),
  estadoContribuyente: z.string().trim().max(80).optional().nullable(),
  facturarANombre: z.string().trim().max(200).optional().nullable(),
  responsableExteminNombre: z.string().trim().max(200).optional().nullable(),
  responsableExteminTelefono: z.string().trim().max(35).optional().nullable(),
  responsableExteminTipoDocumento: z.enum([
    TIPOS_DOCUMENTO_PERSONA.DNI,
    TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
    TIPOS_DOCUMENTO_PERSONA.PASAPORTE,
  ]).optional().nullable(),
  responsableExteminDni: z.string().trim().max(15).optional().nullable(),
  responsableExteminEmail: emailOpcional,
  responsablePagosNombre: z.string().trim().max(200).optional().nullable(),
  responsablePagosTelefono: z.string().trim().max(35).optional().nullable(),
  responsablePagosTipoDocumento: z.enum([
    TIPOS_DOCUMENTO_PERSONA.DNI,
    TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
    TIPOS_DOCUMENTO_PERSONA.PASAPORTE,
  ]).optional().nullable(),
  responsablePagosDni: z.string().trim().max(15).optional().nullable(),
  responsablePagosEmail: emailOpcional,
  representanteDireccion: z.string().trim().max(100).optional().nullable(),
  representanteCorreo: emailOpcional,
  representanteCelular: z.string().trim().max(35).optional().nullable(),
  representanteFotoUrl: z.string().max(2048).optional().nullable(),
  tipoComprobante: z.enum([TIPOS_COMPROBANTE.FACTURA, TIPOS_COMPROBANTE.BOLETA]).optional().nullable(),
  sitioWeb: z.string().trim().max(200).optional().nullable(),
  representantesAdicionales: z.array(representanteAdicionalSchema).max(MAX_REPRESENTANTES_ADICIONALES, `Maximo ${MAX_REPRESENTANTES_ADICIONALES} representantes adicionales`).optional(),
});

/** Documento valido segun su tipo (autodetectado si no viene explicito). */
function documentoEmpresaValido(v: { ruc?: string; tipoDocumento?: string | null | undefined }): boolean {
  const ruc = String(v.ruc ?? "").trim();
  if (!ruc) return false;
  const tipo = resolverTipoDocumentoEmpresa(v.tipoDocumento ?? "", ruc);
  return tipo !== null && validarDocumentoEmpresa(tipo, ruc) === null;
}

/** Documento del representante valido segun su tipo (DNI 8 digitos; carne/pasaporte alfanumerico). */
function documentoRepresentanteValido(v: { representanteLegalDni?: string | null; representanteLegalTipoDocumento?: string | null }): boolean {
  const documento = String(v.representanteLegalDni ?? "").trim();
  if (!documento) return false;
  return validarDocumentoPersona(v.representanteLegalTipoDocumento ?? TIPOS_DOCUMENTO_PERSONA.DNI, documento) === null;
}

/** Alta de empresa (backoffice). */
export const crearEmpresaSchema = empresaBaseSchema
  .refine((v) => Boolean(v.tipoDocumento), {
    message: "Selecciona el tipo de documento (RUC o RUT)",
    path: ["tipoDocumento"],
  })
  .refine(documentoEmpresaValido, {
    message: "Documento de empresa invalido (RUC de 11 digitos o RUT alfanumerico hasta 20)",
    path: ["ruc"],
  })
  .refine(
    (v) => Boolean(v.emailContacto?.trim() || v.emailFacturacion?.trim() || v.representanteCorreo?.trim()),
    {
      message: "Ingresa al menos un correo de contacto, facturacion o representante",
      path: ["emailFacturacion"],
    },
  )
  .refine((v) => Boolean(v.representanteLegalNombre?.trim()), {
    message: "El representante legal es obligatorio: ingresa su nombre",
    path: ["representanteLegalNombre"],
  })
  .refine(documentoRepresentanteValido, {
    message: "El representante legal es obligatorio: documento invalido (DNI de 8 digitos, carne o pasaporte alfanumerico)",
    path: ["representanteLegalDni"],
  });

/** Edicion parcial (solo campos enviados); si llega el documento, se valida igual. */
export const actualizarEmpresaSchema = empresaBaseSchema
  .partial()
  .extend({
    id: z.string().min(1, "id requerido"),
  })
  .refine((v) => v.ruc === undefined || documentoEmpresaValido(v), {
    message: "Documento de empresa invalido (RUC de 11 digitos o RUT alfanumerico hasta 20)",
    path: ["ruc"],
  })
  /* La edicion no puede dejar a la empresa sin representante legal (ej. "Quitar" y guardar). */
  .refine((v) => v.representanteLegalNombre === undefined || Boolean(v.representanteLegalNombre?.trim()), {
    message: "El representante legal es obligatorio: no se puede dejar sin nombre",
    path: ["representanteLegalNombre"],
  })
  .refine((v) => v.representanteLegalDni === undefined || documentoRepresentanteValido(v), {
    message: "El representante legal es obligatorio: documento invalido (DNI de 8 digitos, carne o pasaporte alfanumerico)",
    path: ["representanteLegalDni"],
  });

/** Activar/desactivar empresa. */
export const cambiarEstadoEmpresaSchema = z.object({
  id: z.string().min(1, "id requerido"),
  estado: z.enum([ESTADOS_EMPRESA.ACTIVA, ESTADOS_EMPRESA.INACTIVA]),
});

/** Operaciones que solo requieren el id de la empresa. */
export const idEmpresaSchema = z.object({
  id: z.string().min(1, "id requerido"),
});

/**
 * Cambio del correo de acceso (login) de la cuenta del Portal de la empresa.
 * Nunca acepta el dominio provisional: volver a usuario RUC es "Revertir a RUC".
 */
export const cambiarCorreoAccesoEmpresaSchema = z.object({
  id: z.string().min(1, "id requerido"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(VALIDACIONES.EMAIL_MAX, `Maximo ${VALIDACIONES.EMAIL_MAX} caracteres`)
    .regex(REGEX_EMAIL, MENSAJES_CAMBIO_CORREO_ACCESO.CORREO_INVALIDO)
    .refine((email) => !esEmailProvisional(email), MENSAJES_CAMBIO_CORREO_ACCESO.CORREO_PROVISIONAL),
  /** true = el correo nuevo tambien pasa a ser el correo del representante legal de la ficha. */
  actualizarRepresentante: z.boolean().optional().default(false),
});

/** Configuracion personalizada de cuotas por empresa (Modalidad 4). */
export const configurarCuotasEmpresaSchema = z.object({
  id: z.string().min(1, "id requerido"),
  configCuotas: z.object({
    maxCuotas: z.number().int().min(1, "Minimo 1 cuota").max(MAX_CUOTAS_PERSONALIZADAS, `Maximo ${MAX_CUOTAS_PERSONALIZADAS} cuotas`),
    fechas: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha invalida (yyyy-mm-dd)")).min(1).max(MAX_CUOTAS_PERSONALIZADAS),
    /** Opcional para compatibilidad con configuraciones que aun no fijan porcentajes. */
    porcentajes: z.array(z.number().positive("Cada porcentaje debe ser mayor a 0").max(100, "Maximo 100%")).min(1).max(MAX_CUOTAS_PERSONALIZADAS).optional(),
  }).nullable(),
}).refine(
  (v) => {
    const config = v.configCuotas;
    if (!config) return true;
    if (config.fechas.length !== config.maxCuotas) return false;
    if (!config.fechas.every((fecha, i) => i === 0 || fecha > (config.fechas[i - 1] ?? ""))) return false;
    if (!config.porcentajes) return true;
    if (config.porcentajes.length !== config.maxCuotas) return false;
    if (config.porcentajes.some((porcentaje) => {
      const pasos = porcentaje / CUOTAS_PORCENTAJE_PASO;
      return Math.abs(pasos - Math.round(pasos)) >= 1e-9;
    })) return false;
    const suma = config.porcentajes.reduce((total, porcentaje) => total + porcentaje, 0);
    return Math.abs(suma - 100) < CUOTAS_SUMA_TOLERANCIA;
  },
  { message: "La cantidad de fechas debe coincidir con las cuotas, estar en orden ascendente y los porcentajes deben sumar 100%", path: ["configCuotas"] },
);

/** Crear cuenta del Portal (solo con RUC; ya no recibe correo). */
export const crearCuentaEmpresaSchema = idEmpresaSchema;

/** Creacion masiva de cuentas de acceso para empresas ya registradas (documento = RUC o RUT). */
export const crearCuentasEmpresasSchema = z.object({
  documentos: z
    .array(z.object({
      tipoDocumento: z.enum([TIPOS_DOCUMENTO_EMPRESA.RUC, TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO]),
      documento: z.string().trim().min(1, "documento requerido").max(20),
    }))
    .min(1, "Al menos un documento")
    .max(CARGA_MASIVA_MAX_FILAS, `Maximo ${CARGA_MASIVA_MAX_FILAS} documentos por lote`),
});

/** Fila de la carga masiva (texto plano del archivo). */
const filaCargaEmpresaSchema = z.object({
  numero: z.number().int().nonnegative(),
  tipoDocumento: z.string().max(30),
  ruc: z.string().max(30),
  razonSocial: z.string(),
  nombreComercial: z.string(),
  direccionFiscal: z.string(),
  telefono: z.string(),
  emailContacto: z.string(),
  emailFacturacion: z.string(),
  representanteLegalNombre: z.string(),
  representanteLegalDni: z.string(),
  tipoComprobante: z.string(),
  sitioWeb: z.string(),
});

/** Importacion de la carga masiva (filas previamente previsualizadas). */
export const importarCargaEmpresasSchema = z.object({
  filas: z.array(filaCargaEmpresaSchema).min(1, "filas requeridas"),
});

/** Datos adicionales que solo acepta el formulario del Portal (no el alta/edicion admin). */
const validarDatosEmpresaExtrasSchema = z.object({
  representantesAdicionales: z.array(representanteAdicionalSchema).max(MAX_REPRESENTANTES_ADICIONALES, `Maximo ${MAX_REPRESENTANTES_ADICIONALES} representantes adicionales`).optional(),
});
/**
 * Validacion del primer ingreso del Portal: exige los datos del representante legal que
 * usa el sistema (contrato + sincronizacion con servicio-persona): nombre, DNI valido,
 * correo (usuario del sistema), celular y direccion. La partida es opcional.
 */
export const validarDatosEmpresaSchema = crearEmpresaSchema.and(validarDatosEmpresaExtrasSchema)
  .refine((v) => Boolean(String(v.pais ?? "").trim()), {
    message: "Selecciona el pais de la empresa",
    path: ["pais"],
  })
  .refine((v) => Boolean(v.representanteLegalNombre?.trim()), {
    message: "El nombre del representante legal es obligatorio",
    path: ["representanteLegalNombre"],
  })
  .refine((v) => {
    const documento = String(v.representanteLegalDni ?? "").trim();
    if (!documento) return false;
    const tipo = v.representanteLegalTipoDocumento ?? TIPOS_DOCUMENTO_PERSONA.DNI;
    return validarDocumentoPersona(tipo, documento) === null;
  }, {
    message: "Documento del representante legal invalido: DNI de 8 digitos, carnet o pasaporte de 1 a 15 caracteres",
    path: ["representanteLegalDni"],
  })
  .refine((v) => Boolean(v.representanteCorreo?.trim()), {
    message: "El correo del representante legal es obligatorio",
    path: ["representanteCorreo"],
  })
  .refine((v) => Boolean(v.representanteCelular?.trim()), {
    message: "El celular del representante legal es obligatorio",
    path: ["representanteCelular"],
  })
  .refine((v) => Boolean(v.representanteDireccion?.trim()), {
    message: "La direccion del representante legal es obligatoria",
    path: ["representanteDireccion"],
  })
  .refine((v) => {
    const tipo = resolverTipoDocumentoEmpresa(v.tipoDocumento, v.ruc);
    if (tipo !== TIPOS_DOCUMENTO_EMPRESA.RUC) return true;
    return Boolean(String(v.partidaElectronica ?? "").trim());
  }, {
    message: "La partida electronica es obligatoria para empresas con RUC",
    path: ["partidaElectronica"],
  })
  .refine((v) => Boolean(String(v.inicioOperaciones ?? "").trim()), {
    message: "La fecha de inicio de operaciones es obligatoria",
    path: ["inicioOperaciones"],
  });

/** Cambio del idioma preferido del usuario. */
export const cambiarIdiomaSchema = z.object({
  idioma: z.enum([IDIOMAS.ES, IDIOMAS.EN]),
});

/** Busqueda de empresas en la fuente servicio-persona (mismo criterio que personas). */
export const buscarEmpresaFuenteSchema = z.object({
  q: z.string().trim().min(3, "q requerido (minimo 3 caracteres)").max(120),
});

/** Busqueda de una persona en el padron interno (servicio-persona) por documento exacto. */
export const buscarPersonaFuenteSchema = z.object({
  tipoDocumento: z.enum([TIPOS_DOCUMENTO_PERSONA.DNI, TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA, TIPOS_DOCUMENTO_PERSONA.PASAPORTE]),
  numeroDocumento: z.string().trim().min(1, "numeroDocumento requerido").max(15),
});

/** Empresa a registrar en servicio-persona (se crea en la fuente si no existe). */
const registrarEmpresaFuenteSchema = z.object({
  nombre: z.string().trim().min(2, "La razon social es obligatoria").max(100),
  idTipoDocumento: z.enum([TIPOS_DOCUMENTO_EMPRESA.RUC, TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO]),
  documento: z.string().trim().min(1, "El documento es obligatorio").max(20),
  direccion: z.string().trim().min(1, "La direccion es obligatoria").max(200),
  correo: z.string().trim().regex(REGEX_EMAIL, "Correo invalido").max(101),
  telefono: z.string().trim().min(1, "El telefono es obligatorio").max(35),
  pais: z.number().int().positive().default(UBIGEO_PAIS_PERU),
  linkLogo: z.string().max(2048).optional().nullable(),
});

/** Persona de contacto (se reutiliza por documento o se crea en la fuente). */
const registrarPersonaContactoSchema = z.object({
  tipoDocumento: z.enum([TIPOS_DOCUMENTO_PERSONA.DNI, TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA, TIPOS_DOCUMENTO_PERSONA.PASAPORTE]),
  documento: z.string().trim().min(1, "El documento del contacto es obligatorio").max(15),
  apellidoPaterno: z.string().trim().min(1, "El apellido paterno es obligatorio").max(30),
  apellidoMaterno: z.string().trim().max(30).optional().nullable(),
  nombres: z.string().trim().min(1, "Los nombres son obligatorios").max(30),
  celular: z.string().trim().max(35).optional().nullable(),
  direccion: z.string().trim().max(100).optional().nullable(),
});

/** Registro de la relacion usuario (persona) - empresa (fuente servicio-persona). */
export const registrarCuentaEmpresaSchema = z.object({
  sieCodeEmpresa: z.string().trim().max(20).optional().nullable(),
  empresa: registrarEmpresaFuenteSchema,
  persona: registrarPersonaContactoSchema,
  email: z.string().trim().regex(REGEX_EMAIL, "Correo invalido"),
  rolId: z.string().trim().optional().nullable(),
});
