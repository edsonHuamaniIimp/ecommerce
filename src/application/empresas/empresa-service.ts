import { randomUUID } from "node:crypto";
import { API_ERROR_CODES, AUDITORIA_TIPO_CAMBIO_CORREO_ACCESO, AUDITORIA_TIPO_EDICION_EMPRESA, CARGA_MASIVA_MAX_FILAS, ESTADOS_EMPRESA, ESTADOS_FILA_CARGA, FOTO_PERSONA_MAX_BYTES, IDIOMA_DEFAULT, MENSAJES_ALTA_EMPRESA, MENSAJES_CAMBIO_CORREO_ACCESO, PAIS_DEFAULT, PERMISOS_CUENTA_PERSONAL, PERMISSIONS, REGEX_EMAIL, REGEX_PAIS, REGEX_RUC, ROLES, TIPOS_COMPROBANTE, TIPOS_DOCUMENTO_EMPRESA, TIPOS_DOCUMENTO_PERSONA, UBIGEO_PAIS_PERU, VALIDACIONES } from "@/lib/shared/constants";
import type { TipoComprobante } from "@/lib/shared/constants";
import { DomainError } from "@/lib/server/router";
import { hashPassword, generarPasswordTemporal } from "@/lib/server/utils/password";
import { enviarEmailPlantilla } from "@/lib/server/email";
import { validarDocumentoPersona } from "@/lib/shared/utils/documento-persona";
import { paisDeTexto } from "@/lib/shared/utils/pais";
import { normalizarDocumentoEmpresa, resolverTipoDocumentoEmpresa, validarDocumentoEmpresa, validarRegistroDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import { emailProvisionalPorDocumento, esEmailProvisional } from "@/lib/shared/utils/email";
import { actualizarPersonaSiDifiere } from "@/lib/server/utils/persona-fuente";
import { leerImagenFuente, tipoImagen } from "@/lib/server/utils/imagen-fuente";
import { configCuotasValida, normalizarConfigCuotas, type ConfigCuotasEmpresa } from "@/lib/shared/utils/cuotas";
import { cambiosEmpresa } from "@/lib/shared/utils/cambios-empresa";
import { dateUtils } from "@/lib/shared/utils/date";
import type { IConsultaDocumentoClient } from "@/domain/ports/consulta-documento-client";
import type { EmpresaApi, IEmpresaClient } from "@/domain/ports/empresa-client";
import type { IPersonaClient } from "@/domain/ports/persona-client";
import type { ActualizarEmpresaData, IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { CuentaAccesoResumen, IAuthRepository } from "@/domain/ports/auth-repository";
import type { IAuditoriaRepository } from "@/domain/ports/auditoria-repository";
import type { IRoleRepository } from "@/domain/ports/role-repository";
import type {
  ActorAuditoriaEmpresa,
  CambioCorreoAccesoInput,
  CrearEmpresaData,
  EmpresaEntity,
  EmpresaInput,
  EmpresasListParams,
  EmpresasPaginatedResult,
  FilaCargaEmpresa,
  FilaCargaValidada,
  PrevisualizacionCargaEmpresas,
  ResultadoAltaEmpresa,
  ResultadoCambioCorreoAcceso,
  ResultadoCreacionCuentasEmpresas,
  ResultadoCredencialesEmpresa,
  ResultadoCuentaEmpresa,
  ResultadoImportacionEmpresas,
} from "@/domain/models/empresa";

const LARGO_MIN_RAZON_SOCIAL = 2;

function partesNombrePersona(nombre: string | null | undefined): {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
} | null {
  const limpio = String(nombre ?? "").trim().replace(/\s+/g, " ");
  if (!limpio) return null;
  if (limpio.includes(",")) {
    const [apellidos, nombres] = limpio.split(",", 2).map((parte) => parte.trim());
    const partesApellido = (apellidos ?? "").split(" ").filter(Boolean);
    if (!nombres || partesApellido.length === 0) return null;
    return {
      nombres,
      apellidoPaterno: partesApellido[0]!,
      apellidoMaterno: partesApellido.slice(1).join(" ") || null,
    };
  }
  const partes = limpio.split(" ").filter(Boolean);
  if (partes.length < 2) return null;
  return {
    nombres: partes[0]!,
    apellidoPaterno: partes[1]!,
    apellidoMaterno: partes.slice(2).join(" ") || null,
  };
}

/** Datos de la empresa a registrar en servicio-persona (si no existe en la fuente). */
export interface RegistrarEmpresaFuenteInput {
  nombre: string;
  /** Codigo de tipo de documento de empresa (6 = RUC, 0 = no domiciliado). */
  idTipoDocumento: string;
  documento: string;
  direccion: string;
  correo: string;
  telefono: string;
  /** Codigo de pais del catalogo de ubigeo (75 = PERU). */
  pais: number;
  linkLogo?: string | null;
}

/** Persona de contacto que se reutiliza (por documento) o se crea en la fuente. */
export interface RegistrarPersonaContactoInput {
  tipoDocumento: string;
  documento: string;
  apellidoPaterno: string;
  apellidoMaterno?: string | null;
  nombres: string;
  celular?: string | null;
  direccion?: string | null;
}

/** Registro de la relacion usuario (persona) - empresa (fuente: servicio-persona). */
export interface RegistrarCuentaEmpresaInput {
  /** sie_code de la empresa ya elegida en la busqueda (null = crearla en la fuente). */
  sieCodeEmpresa?: string | null;
  empresa: RegistrarEmpresaFuenteInput;
  persona: RegistrarPersonaContactoInput;
  email: string;
  rolId?: string | null;
  /** Usuario del backoffice que registra la relacion. */
  creadoPor?: string | null;
}

export interface ResultadoRegistroEmpresa {
  email: string;
  emailEnviado: boolean;
  sieCodeEmpresa: string;
  sieCodePersona: string;
  empresaCreadaEnFuente: boolean;
  /** true = la empresa ya existia en la fuente con datos distintos y se actualizo (PUT). */
  empresaActualizadaEnFuente: boolean;
  personaCreadaEnFuente: boolean;
  /** FK de la ficha contractual local por RUC (null si no aplica). */
  empresaId: string | null;
}

/** Texto limpio (trim) o null si queda vacio. */
function limpiar(valor?: string | null): string | null {
  const texto = (valor ?? "").trim();
  return texto.length > 0 ? texto : null;
}

/** Normaliza el pais ISO alpha-2; vacio usa Peru. */
function normalizarPais(valor?: string | null): string {
  const codigo = (valor ?? "").trim().toUpperCase() || PAIS_DEFAULT;
  if (!REGEX_PAIS.test(codigo)) {
    throw new DomainError("Pais invalido: usa el codigo ISO de 2 letras", API_ERROR_CODES.VALIDATION, 400);
  }
  return codigo;
}

/** Tipo de documento de persona; vacio usa DNI. */
function normalizarTipoDocumentoPersona(valor?: string | null): string {
  const codigo = (valor ?? "").trim() || TIPOS_DOCUMENTO_PERSONA.DNI;
  const validos = Object.values(TIPOS_DOCUMENTO_PERSONA) as string[];
  if (!validos.includes(codigo)) {
    throw new DomainError("Tipo de documento de persona invalido", API_ERROR_CODES.VALIDATION, 400);
  }
  return codigo;
}

/** Valida tipo de comprobante (default factura). */
function validarTipoComprobante(tipo?: string | null): TipoComprobante {
  const valores = Object.values(TIPOS_COMPROBANTE) as string[];
  if (!tipo) return TIPOS_COMPROBANTE.FACTURA;
  if (!valores.includes(tipo)) {
    throw new DomainError(
      `Tipo de comprobante invalido: ${tipo}. Valores: ${valores.join(", ")}`,
      API_ERROR_CODES.VALIDATION,
      400,
    );
  }
  return tipo as TipoComprobante;
}

/** Valida los correos informados (contacto / facturacion). */
function validarEmails(emailContacto?: string | null, emailFacturacion?: string | null): void {
  for (const email of [emailContacto, emailFacturacion]) {
    const limpio = limpiar(email);
    if (limpio && !REGEX_EMAIL.test(limpio)) {
      throw new DomainError(`Correo invalido: ${limpio}`, API_ERROR_CODES.VALIDATION, 400);
    }
  }
}

/**
 * Empresas exhibidoras del Portal del Cliente: alta (individual/masiva), edicion y
 * validaciones de datos contractuales (RUC, razon social, correos, comprobante).
 */
export class EmpresaApplicationService {
  constructor(
    private readonly repo: IEmpresaRepository,
    private readonly authRepo: IAuthRepository,
    private readonly roleRepo: IRoleRepository,
    private readonly personaClient: IPersonaClient,
    private readonly empresaClient: IEmpresaClient,
    private readonly consultaDocumento: IConsultaDocumentoClient,
    /** Auditoria (audit_log) de operaciones sensibles de cuentas; opcional en tests. */
    private readonly auditoria?: IAuditoriaRepository,
  ) {}

  async listar(params: EmpresasListParams): Promise<EmpresasPaginatedResult> {
    return this.repo.listarPaginated(params);
  }

  /** Busca empresas en la fuente (servicio-persona) por razon social o RUC. */
  buscarEmpresasFuente(q: string) {
    return this.empresaClient.buscarEmpresas(q);
  }

  /** Busca una persona en la fuente (servicio-persona) por documento exacto (padron interno). */
  buscarPersonaEnFuente(numeroDocumento: string, tipoDocumento: string) {
    return this.personaClient.buscarPorDocumento(numeroDocumento, tipoDocumento);
  }

  /**
   * Previsualiza o aplica el pais de empresas no domiciliadas que hoy tienen el
   * valor por defecto. La fuente manda; si no devuelve un pais reconocible no se
   * escribe nada.
   */
  async sincronizarPaises(opciones: { aplicar?: boolean; limite?: number } = {}) {
    const limite = Math.min(Math.max(opciones.limite ?? 50, 1), 200);
    const pendientes = await this.repo.findPaisesPendientes(limite);
    const resultados: Array<{
      id: string;
      ruc: string;
      razonSocial: string;
      paisActual: string;
      paisSie: string | null;
      paisNombreSie: string | null;
      estado: "sin_dato" | "por_actualizar" | "actualizado" | "igual" | "error";
      error?: string;
    }> = [];
    let actualizados = 0;

    for (const empresa of pendientes) {
      try {
        const fuente = await this.empresaClient.buscarPorDocumento(empresa.tipoDocumento, empresa.ruc);
        const paisSie = fuente
          ? (paisDeTexto(fuente.pais_nombre) ?? (fuente.pais === UBIGEO_PAIS_PERU ? PAIS_DEFAULT : null))
          : null;
        let estado: "sin_dato" | "por_actualizar" | "actualizado" | "igual" = "sin_dato";

        if (paisSie) {
          if (paisSie === empresa.pais) {
            estado = "igual";
          } else if (opciones.aplicar) {
            await this.repo.update(empresa.id, {
              pais: paisSie,
              paisOrigen: "sie",
              paisSincronizadoEn: new Date(),
            });
            actualizados += 1;
            estado = "actualizado";
          } else {
            estado = "por_actualizar";
          }
        }

        resultados.push({
          id: empresa.id,
          ruc: empresa.ruc,
          razonSocial: empresa.razonSocial,
          paisActual: empresa.pais,
          paisSie,
          paisNombreSie: fuente?.pais_nombre ?? null,
          estado,
        });
      } catch (error) {
        resultados.push({
          id: empresa.id,
          ruc: empresa.ruc,
          razonSocial: empresa.razonSocial,
          paisActual: empresa.pais,
          paisSie: null,
          paisNombreSie: null,
          estado: "error",
          error: error instanceof Error ? error.message : "No se pudo consultar SIE",
        });
      }
    }

    return { total: pendientes.length, actualizados, resultados };
  }

  /**
   * Asegura al representante legal en la fuente con su tipo de documento.
   * - DNI: RENIEC obtiene los nombres oficiales y se crea/actualiza la persona.
   * - Carné/pasaporte: solo se busca una persona existente; no se consulta RENIEC.
   * Valida tipo, documento y nombre antes de actualizar o vincular.
   */
  private async asegurarRepresentanteEnFuente(
    tipoDocumento: string,
    documento: string,
    nombreCompleto: string | null,
    email: string | null,
    telefono: string | null,
    direccion: string | null,
    fotoUrl: string | null,
  ): Promise<string | null> {
    try {
      const existente = await this.personaClient.buscarPorDocumento(documento, tipoDocumento);
      if (existente) {
        if (existente.id_tipo_documento && existente.id_tipo_documento !== tipoDocumento) {
          throw new DomainError(
            `El documento ${documento} existe en la fuente con otro tipo (${existente.id_tipo_documento}); no se puede sincronizar como ${tipoDocumento}.`,
            API_ERROR_CODES.CONFLICT,
            409,
          );
        }
      }

      if (tipoDocumento !== TIPOS_DOCUMENTO_PERSONA.DNI) {
        if (existente) return existente.sie_code ?? null;
        const partes = partesNombrePersona(nombreCompleto);
        if (!partes) return null;
        const creada = await this.personaClient.crearPersona({
          apellido_paterno: partes.apellidoPaterno,
          apellido_materno: partes.apellidoMaterno,
          nombres: partes.nombres,
          id_tipo_documento: tipoDocumento,
          documento,
          direccion,
          correo: email,
          celular: telefono,
        });
        return creada.sie_code ?? null;
      }

      const datos = await this.consultaDocumento.consultarDni(documento).catch(() => null);
      if (!datos?.apellidoPaterno || !datos.nombres) return existente?.sie_code ?? null;
      const deseada = {
        tipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
        documento,
        apellidoPaterno: datos.apellidoPaterno,
        apellidoMaterno: datos.apellidoMaterno ?? null,
        nombres: datos.nombres,
        correo: email,
        celular: telefono,
        direccion,
      };
      let sieCode = existente?.sie_code ?? null;
      if (sieCode) {
        await actualizarPersonaSiDifiere(this.personaClient, existente ?? {}, deseada);
      } else {
        const creada = await this.personaClient.crearPersona({
          apellido_paterno: deseada.apellidoPaterno,
          apellido_materno: deseada.apellidoMaterno,
          nombres: deseada.nombres,
          id_tipo_documento: deseada.tipoDocumento,
          documento,
          direccion,
          correo: email,
          celular: telefono,
        });
        sieCode = creada.sie_code ?? null;
      }
      /* Foto: se sube a la fuente (Post /personas/{codigo}/foto) cuando hay imagen valida. */
      if (sieCode && fotoUrl) {
        const imagen = await leerImagenFuente(fotoUrl);
        const tipo = imagen ? tipoImagen(imagen) : null;
        if (imagen && tipo && imagen.length <= FOTO_PERSONA_MAX_BYTES) {
          await this.personaClient.subirFoto(sieCode, imagen, tipo);
        }
      }
      return sieCode;
    } catch (error) {
      if (error instanceof DomainError && error.status < 500) throw error;
      /* best-effort: la ficha contractual local no depende de la fuente */
      return null;
    }
  }

  /** Valida y normaliza los datos de la empresa segun la guia de servicio-persona. */
  private validarEmpresaFuente(empresa: RegistrarEmpresaFuenteInput): RegistrarEmpresaFuenteInput {
    const tipos = Object.values(TIPOS_DOCUMENTO_EMPRESA) as string[];
    const nombre = String(empresa.nombre ?? "").trim();
    if (nombre.length < LARGO_MIN_RAZON_SOCIAL) {
      throw new DomainError("La razon social es obligatoria", API_ERROR_CODES.VALIDATION, 400);
    }
    if (!tipos.includes(empresa.idTipoDocumento)) {
      throw new DomainError(`Tipo de documento de empresa invalido: ${empresa.idTipoDocumento}. Valores: ${tipos.join(", ")}`, API_ERROR_CODES.VALIDATION, 400);
    }
    const documento = normalizarDocumentoEmpresa(empresa.documento);
    if (empresa.idTipoDocumento === TIPOS_DOCUMENTO_EMPRESA.RUC && !REGEX_RUC.test(documento)) {
      throw new DomainError("El RUC debe tener 11 digitos", API_ERROR_CODES.VALIDATION, 400);
    }
    if (!documento || documento.length > 20) {
      throw new DomainError("El documento de la empresa es obligatorio (maximo 20 caracteres)", API_ERROR_CODES.VALIDATION, 400);
    }
    const direccion = String(empresa.direccion ?? "").trim();
    if (!direccion || direccion.length > 200) {
      throw new DomainError("La direccion es obligatoria (maximo 200 caracteres)", API_ERROR_CODES.VALIDATION, 400);
    }
    const correo = String(empresa.correo ?? "").trim();
    if (!REGEX_EMAIL.test(correo) || correo.length > 101) {
      throw new DomainError("El correo de la empresa es invalido", API_ERROR_CODES.VALIDATION, 400);
    }
    const telefono = String(empresa.telefono ?? "").trim();
    if (!telefono || telefono.length > 35) {
      throw new DomainError("El telefono de la empresa es obligatorio (maximo 35 caracteres)", API_ERROR_CODES.VALIDATION, 400);
    }
    const pais = Number.isInteger(empresa.pais) && empresa.pais > 0 ? empresa.pais : UBIGEO_PAIS_PERU;
    return { nombre, idTipoDocumento: empresa.idTipoDocumento, documento, direccion, correo, telefono, pais, linkLogo: limpiar(empresa.linkLogo) };
  }

  /**
   * Criterio de deduplicacion en la fuente: si la empresa ya existe alli se
   * reutiliza (nunca se crea de nuevo); solo se actualiza (PUT) cuando los datos
   * difieren y hay minimos completos (direccion, correo y telefono).
   */
  private async resolverEmpresaFuente(sieCodeElegido: string | null | undefined, empresa: RegistrarEmpresaFuenteInput): Promise<{ sieCode: string; creada: boolean; actualizada: boolean }> {
    const elegido = String(sieCodeElegido ?? "").trim();
    const existente = elegido ? null : await this.empresaClient.buscarPorDocumento(empresa.idTipoDocumento, empresa.documento);
    const sieCode = elegido || existente?.sie_code || "";
    if (sieCode) {
      const actualizada = await this.actualizarFuenteSiDifiere(sieCode, existente, empresa);
      return { sieCode, creada: false, actualizada };
    }
    const creada = await this.empresaClient.crearEmpresa({
      nombre: empresa.nombre,
      id_tipo_documento: empresa.idTipoDocumento,
      documento: empresa.documento,
      direccion: empresa.direccion,
      correo: empresa.correo,
      telefono: empresa.telefono,
      pais: empresa.pais,
      link_logo: empresa.linkLogo ?? null,
    });
    if (!creada.sie_code) {
      throw new DomainError("servicio-persona no devolvio el identificador (sie_code) de la empresa", API_ERROR_CODES.INTERNAL, 502);
    }
    return { sieCode: creada.sie_code, creada: true, actualizada: false };
  }

  /** Actualiza (PUT) la empresa de la fuente solo si sus datos difieren de los locales. */
  private async actualizarFuenteSiDifiere(sieCode: string, actual: EmpresaApi | null, empresa: RegistrarEmpresaFuenteInput): Promise<boolean> {
    if (!empresa.direccion || !empresa.correo || !empresa.telefono) return false;
    const enFuente = actual ?? (await this.empresaClient.buscarPorDocumento(empresa.idTipoDocumento, empresa.documento));
    if (!enFuente) return false;
    const igual = (a?: string | null, b?: string | null) => (a ?? "").trim() === (b ?? "").trim();
    const sinCambios =
      igual(enFuente.nombre, empresa.nombre) &&
      igual(enFuente.direccion, empresa.direccion) &&
      igual(enFuente.correo, empresa.correo) &&
      igual(enFuente.telefono, empresa.telefono);
    if (sinCambios) return false;
    await this.empresaClient.actualizarEmpresa(sieCode, {
      nombre: empresa.nombre,
      id_tipo_documento: empresa.idTipoDocumento,
      documento: empresa.documento,
      direccion: empresa.direccion,
      correo: empresa.correo,
      telefono: empresa.telefono,
      pais: empresa.pais,
      link_logo: empresa.linkLogo ?? null,
    });
    return true;
  }

  /**
   * Best-effort: asegura la empresa en servicio-persona (fuente) al registrarla en el
   * backoffice. Sin los datos minimos que exige la fuente (direccion, correo y
   * telefono) o si la fuente falla, la ficha local se crea igual y el `sie_code`
   * queda pendiente (se completa al usar el flujo "Registrar desde servicio-persona").
   */
  private async asegurarEmpresaEnFuenteBestEffort(empresa: RegistrarEmpresaFuenteInput): Promise<string | null> {
    if (!empresa.direccion || !empresa.correo || !empresa.telefono) return null;
    try {
      return (await this.resolverEmpresaFuente(null, empresa)).sieCode;
    } catch {
      return null;
    }
  }

  /** Asegura la persona de contacto en la fuente: reutiliza (y actualiza si difiere) o la crea. */
  private async resolverPersonaFuente(persona: RegistrarPersonaContactoInput, email: string): Promise<{ sieCode: string; creada: boolean }> {
    const documento = String(persona.documento ?? "").trim();
    const existente = await this.personaClient.buscarPorDocumento(documento, persona.tipoDocumento);
    if (existente?.sie_code) {
      await actualizarPersonaSiDifiere(this.personaClient, existente, {
        tipoDocumento: persona.tipoDocumento,
        documento,
        apellidoPaterno: String(persona.apellidoPaterno ?? "").trim(),
        apellidoMaterno: (persona.apellidoMaterno ?? "").trim() || null,
        nombres: String(persona.nombres ?? "").trim(),
        correo: email,
        celular: (persona.celular ?? "").trim() || null,
        direccion: (persona.direccion ?? "").trim() || null,
      });
      return { sieCode: existente.sie_code, creada: false };
    }
    const creada = await this.personaClient.crearPersona({
      apellido_paterno: String(persona.apellidoPaterno ?? "").trim(),
      apellido_materno: (persona.apellidoMaterno ?? "").trim() || null,
      nombres: String(persona.nombres ?? "").trim(),
      id_tipo_documento: persona.tipoDocumento,
      documento,
      direccion: (persona.direccion ?? "").trim() || null,
      correo: email,
      celular: (persona.celular ?? "").trim() || null,
    });
    if (!creada.sie_code) {
      throw new DomainError("servicio-persona no devolvio el identificador (sie_code) de la persona", API_ERROR_CODES.INTERNAL, 502);
    }
    return { sieCode: creada.sie_code, creada: true };
  }

  /**
   * Ficha contractual local por RUC (contratos / facturacion / portal): reutiliza la
   * existente (solo agrega `sie_code` si falta) o la crea minima desde la fuente.
   * Para empresas no domiciliadas (sin RUC) no aplica.
   */
  private async asegurarFichaLocal(empresa: RegistrarEmpresaFuenteInput, sieCode: string, creadoPor: string | null): Promise<{ empresaId: string | null; ficha: EmpresaEntity | null }> {
    if (empresa.idTipoDocumento !== TIPOS_DOCUMENTO_EMPRESA.RUC) {
      return { empresaId: null, ficha: null };
    }
    const ruc = empresa.documento.replace(/\D/g, "");
    let ficha = await this.repo.findByRuc(ruc);
    if (ficha) {
      if (!ficha.sieCode) ficha = await this.repo.update(ficha.id, { sieCode });
      return { empresaId: ficha.id, ficha };
    }
    ficha = await this.repo.create({
      ruc,
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
      pais: PAIS_DEFAULT,
      sieCode,
      razonSocial: empresa.nombre,
      logoUrl: empresa.linkLogo ?? null,
      nombreComercial: null,
      direccionFiscal: empresa.direccion,
      inicioOperaciones: null,
      telefono: empresa.telefono,
      emailContacto: empresa.correo,
      emailFacturacion: null,
      representanteLegalNombre: null,
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
      representanteLegalDni: null,
      representanteCorreo: null,
      representanteCelular: null,
      representanteDireccion: null,
      representanteSieCode: null,
      partidaElectronica: null,
      tipoComprobante: TIPOS_COMPROBANTE.FACTURA,
      sitioWeb: null,
      creadoPor,
    });
    return { empresaId: ficha.id, ficha };
  }

  /**
   * Registra la relacion usuario (persona) - empresa: asegura empresa y persona en
   * servicio-persona (crea si no existen) y crea la cuenta local con sus
   * identificadores (sie_code / id_empresa). Si la empresa es RUC, mantiene la
   * ficha contractual local minima (contratos/facturacion) ligada por RUC.
   */
  async registrarCuentaEmpresa(input: RegistrarCuentaEmpresaInput): Promise<ResultadoRegistroEmpresa> {
    const email = String(input.email ?? "").trim().toLowerCase();
    if (!REGEX_EMAIL.test(email)) {
      throw new DomainError("Correo invalido", API_ERROR_CODES.VALIDATION, 400);
    }
    const empresa = this.validarEmpresaFuente(input.empresa);
    const errorPersona = validarDocumentoPersona(input.persona.tipoDocumento, input.persona.documento ?? "");
    if (errorPersona) {
      throw new DomainError(errorPersona, API_ERROR_CODES.VALIDATION, 400);
    }
    if (!String(input.persona.apellidoPaterno ?? "").trim() || !String(input.persona.nombres ?? "").trim()) {
      throw new DomainError("Apellido paterno y nombres del contacto son requeridos", API_ERROR_CODES.VALIDATION, 400);
    }

    if (await this.authRepo.existeEmail(email)) {
      throw new DomainError(`El correo ${email} ya tiene una cuenta habilitada`, API_ERROR_CODES.CONFLICT, 409);
    }

    const empresaFuente = await this.resolverEmpresaFuente(input.sieCodeEmpresa, empresa);
    const personaFuente = await this.resolverPersonaFuente(input.persona, email);

    const { empresaId, ficha } = await this.asegurarFichaLocal(empresa, empresaFuente.sieCode, limpiar(input.creadoPor));

    const rol = input.rolId
      ? await this.roleRepo.findById(input.rolId)
      : await this.roleRepo.findByNombre(ROLES.CLIENTE);
    if (!rol) {
      throw new DomainError(
        input.rolId ? "Rol no encontrado" : `No existe el rol ${ROLES.CLIENTE} en el sistema`,
        input.rolId ? API_ERROR_CODES.NOT_FOUND : API_ERROR_CODES.INTERNAL,
        input.rolId ? 404 : 500,
      );
    }

    const passwordTemporal = generarPasswordTemporal();
    const representanteUserId = randomUUID();
    await this.authRepo.crearUsuario({
      userId: representanteUserId,
      email,
      password: hashPassword(passwordTemporal),
      /* Solo referencia: la persona y la empresa viven en servicio-persona. */
      nombre: "",
      apellidos: "",
      telefono: empresa.telefono,
      nombreEmpresa: empresa.nombre,
      roleId: rol.id,
      empresaId,
      idEmpresa: empresaFuente.sieCode,
      sieCode: personaFuente.sieCode,
      ruc: empresa.idTipoDocumento === TIPOS_DOCUMENTO_EMPRESA.RUC ? empresa.documento : null,
      debeCambiarPassword: true,
    });
    if (ficha) {
      const nombreRepresentante = [
        String(input.persona.nombres ?? "").trim(),
        String(input.persona.apellidoPaterno ?? "").trim(),
        String(input.persona.apellidoMaterno ?? "").trim(),
      ].filter(Boolean).join(" ");
      const cambios: ActualizarEmpresaData = {};
      if (!ficha.cuentaCreada) cambios.cuentaCreada = true;
      if (!ficha.representanteUserId) cambios.representanteUserId = representanteUserId;
      /* El usuario vive tambien en servicio-persona: conservar su sie_code en la ficha. */
      if (!ficha.representanteSieCode) cambios.representanteSieCode = personaFuente.sieCode;
      if (!ficha.representanteLegalNombre && nombreRepresentante) cambios.representanteLegalNombre = nombreRepresentante;
      if (!ficha.representanteLegalDni) cambios.representanteLegalDni = String(input.persona.documento ?? "").trim() || null;
      if (!ficha.representanteLegalDni && input.persona.tipoDocumento) cambios.representanteLegalTipoDocumento = input.persona.tipoDocumento;
      if (!ficha.representanteCorreo) cambios.representanteCorreo = email;
      if (!ficha.representanteCelular) cambios.representanteCelular = limpiar(input.persona.celular);
      if (!ficha.representanteDireccion) cambios.representanteDireccion = limpiar(input.persona.direccion);
      if (Object.keys(cambios).length > 0) await this.repo.update(ficha.id, cambios);
    }

    const emailEnviado = await this.enviarCredenciales(
      {
        razonSocial: empresa.nombre,
        representanteLegalNombre: [String(input.persona.nombres ?? "").trim(), String(input.persona.apellidoPaterno ?? "").trim()].filter(Boolean).join(" "),
      },
      email,
      passwordTemporal,
    );
    return {
      email,
      emailEnviado,
      sieCodeEmpresa: empresaFuente.sieCode,
      sieCodePersona: personaFuente.sieCode,
      empresaCreadaEnFuente: empresaFuente.creada,
      empresaActualizadaEnFuente: empresaFuente.actualizada,
      personaCreadaEnFuente: personaFuente.creada,
      empresaId,
    };
  }

  /**
   * Autorizacion (la decide la capa de aplicacion, no el controlador):
   * lectura de empresas (empresas:view).
   */
  autorizarLectura(userPermissions: string[], opciones?: { permitirPreReserva?: boolean }): void {
    const puedePreReservar = Boolean(
      opciones?.permitirPreReserva
      && (userPermissions.includes(PERMISSIONS.STANDS_PRE_RESERVAR) || userPermissions.includes(PERMISSIONS.STANDS_MANAGE)),
    );
    if (
      !userPermissions.includes(PERMISSIONS.ADMIN_FULL)
      && !userPermissions.includes(PERMISSIONS.EMPRESAS_VIEW)
      && !puedePreReservar
    ) {
      throw new DomainError("Sin permiso para ver empresas", API_ERROR_CODES.FORBIDDEN, 403);
    }
  }

  /** Autorizacion de gestion de empresas y cuentas (empresas:manage). */
  autorizarGestion(userPermissions: string[]): void {
    if (!userPermissions.includes(PERMISSIONS.ADMIN_FULL) && !userPermissions.includes(PERMISSIONS.EMPRESAS_MANAGE)) {
      throw new DomainError("Sin permiso para gestionar empresas", API_ERROR_CODES.FORBIDDEN, 403);
    }
  }

  async obtener(id: string): Promise<EmpresaEntity> {
    const empresa = await this.repo.findById(id);
    if (!empresa) throw new DomainError("Empresa no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    return empresa;
  }

  /**
   * Configura el cronograma personalizado de cuotas de una empresa (Modalidad 4).
   * `null` elimina la configuracion y devuelve la empresa al cronograma estandar.
   * Las fechas deben ser futuras, estar en orden y coincidir con la cantidad; si se
   * envian porcentajes, deben sumar 100% y quedan fijos para el cliente.
   */
  async configurarCuotas(id: string, config: ConfigCuotasEmpresa | null): Promise<EmpresaEntity> {
    await this.obtener(id);
    if (config !== null && !configCuotasValida(config)) {
      throw new DomainError(
        "Configuracion de cuotas invalida: indica entre 1 y 9 cuotas con fechas posteriores a hoy, validas y en orden ascendente; los porcentajes deben sumar 100%.",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const normalizada = config ? normalizarConfigCuotas(config) : null;
    return this.repo.update(id, { configCuotas: normalizada });
  }

  /**
   * Alta de empresa (backoffice): valida y normaliza los datos contractuales.
   * Con `sincronizarFuente` (default) asegura la empresa y al representante en
   * servicio-persona; la carga masiva lo desactiva (se sincroniza despues 1x1).
   */
  /**
   * Alta idempotente para importaciones: crea la empresa solo si el documento
   * aun no existe y no sincroniza la fuente (la importacion ya trae la razon social).
   */
  async crearSiNoExiste(
    input: EmpresaInput,
    creadoPor: string | null,
  ): Promise<{ empresa: EmpresaEntity; creada: boolean }> {
    const ruc = normalizarDocumentoEmpresa(input.ruc);
    /* Idempotente por documento normalizado: el tipo declarado no crea una ficha duplicada. */
    const existente = await this.repo.findByRuc(ruc);
    if (existente) return { empresa: existente, creada: false };
    const empresa = await this.crear(input, creadoPor, { sincronizarFuente: false });
    return { empresa, creada: true };
  }

  async crear(input: EmpresaInput, creadoPor: string | null, opciones: { sincronizarFuente?: boolean } = {}): Promise<EmpresaEntity> {
    return (await this.crearConAvisos(input, creadoPor, opciones)).empresa;
  }

  /**
   * Alta con los avisos para quien registra la ficha (no bloquean el alta): p. ej. que el
   * correo del representante ya tiene una cuenta del Portal en otra empresa y no se movio.
   */
  async crearConAvisos(
    input: EmpresaInput,
    creadoPor: string | null,
    opciones: { sincronizarFuente?: boolean } = {},
  ): Promise<ResultadoAltaEmpresa> {
    const sincronizarFuente = opciones.sincronizarFuente ?? true;
    const razonSocial = limpiar(input.razonSocial);
    if (!razonSocial || razonSocial.length < LARGO_MIN_RAZON_SOCIAL) {
      throw new DomainError("La razon social es obligatoria", API_ERROR_CODES.VALIDATION, 400);
    }
    const ruc = normalizarDocumentoEmpresa(input.ruc);
    const tipoDocumento = resolverTipoDocumentoEmpresa(input.tipoDocumento, ruc);
    if (!tipoDocumento) {
      throw new DomainError(`Tipo de documento de empresa invalido: ${input.tipoDocumento}. Usa RUC o RUT`, API_ERROR_CODES.VALIDATION, 400);
    }
    const errorDocumento = validarRegistroDocumentoEmpresa(tipoDocumento, ruc);
    if (errorDocumento) {
      throw new DomainError(errorDocumento, API_ERROR_CODES.VALIDATION, 400);
    }
    validarEmails(input.emailContacto, input.emailFacturacion);
    const tipoComprobante = validarTipoComprobante(input.tipoComprobante);

    const existente = await this.repo.findByRuc(ruc);
    if (existente) {
      throw new DomainError(`Ya existe una empresa con el documento ${ruc}`, API_ERROR_CODES.CONFLICT, 409);
    }

    /* Criterio: si el padron ya dio el codigo SIE se usa; si no, se asegura en la fuente. */
    const sieCode = limpiar(input.sieCode) ?? (sincronizarFuente ? await this.asegurarEmpresaEnFuenteBestEffort({
      nombre: razonSocial,
      idTipoDocumento: tipoDocumento,
      documento: ruc,
      direccion: limpiar(input.direccionFiscal) ?? "",
      correo: limpiar(input.emailContacto) ?? limpiar(input.emailFacturacion) ?? "",
      telefono: limpiar(input.telefono) ?? "",
      pais: UBIGEO_PAIS_PERU,
    }) : null);

    /* Misma logica para el representante legal: valida su tipo y lo reutiliza/crea en la fuente. */
    const tipoRepresentante = normalizarTipoDocumentoPersona(input.representanteLegalTipoDocumento);
    const documentoRepresentante = limpiar(input.representanteLegalDni);
    let representanteSieCode: string | null = null;
    if (
      sincronizarFuente &&
      documentoRepresentante &&
      validarDocumentoPersona(tipoRepresentante, documentoRepresentante) === null
    ) {
      representanteSieCode = await this.asegurarRepresentanteEnFuente(
        tipoRepresentante,
        documentoRepresentante,
        limpiar(input.representanteLegalNombre),
        limpiar(input.representanteCorreo) ?? limpiar(input.emailContacto) ?? limpiar(input.emailFacturacion),
        limpiar(input.representanteCelular) ?? limpiar(input.telefono),
        limpiar(input.representanteDireccion) ?? limpiar(input.direccionFiscal),
        limpiar(input.representanteFotoUrl),
      );
    }

    const emailRepresentante = limpiar(input.representanteCorreo)?.toLowerCase() ?? null;
    const cuentasRepresentante = emailRepresentante
      ? await this.authRepo.findByEmail(emailRepresentante).catch(() => [])
      : [];
    /*
     * Una cuenta del Portal pertenece a una sola empresa: si el correo ya esta vinculado a otra,
     * no se mueve ni se toma como representante de esta ficha (misma regla que la edicion).
     * Moverla dejaba a la otra empresa sin cuenta y al cliente sin acceso a su DD.
     */
    const empresaIdCuentaAjena = cuentasRepresentante.find((cuenta) => cuenta.empresaId)?.empresaId ?? null;
    const representanteUserId = empresaIdCuentaAjena ? null : cuentasRepresentante[0]?.userId ?? null;

    const data: CrearEmpresaData = {
      ruc,
      tipoDocumento,
      pais: normalizarPais(input.pais),
      sieCode,
      razonSocial,
      logoUrl: limpiar(input.logoUrl),
      nombreComercial: limpiar(input.nombreComercial),
      direccionFiscal: limpiar(input.direccionFiscal),
      inicioOperaciones: dateUtils.toDate(input.inicioOperaciones),
      telefono: limpiar(input.telefono),
      emailContacto: limpiar(input.emailContacto),
      emailFacturacion: limpiar(input.emailFacturacion),
      representanteLegalNombre: limpiar(input.representanteLegalNombre),
      representanteLegalTipoDocumento: normalizarTipoDocumentoPersona(input.representanteLegalTipoDocumento),
      representanteLegalDni: limpiar(input.representanteLegalDni),
      representanteCorreo: limpiar(input.representanteCorreo),
      representanteCelular: limpiar(input.representanteCelular),
      representanteDireccion: limpiar(input.representanteDireccion),
      representanteSieCode,
      representanteUserId,
      partidaElectronica: limpiar(input.partidaElectronica),
      nombreFriso: limpiar(input.nombreFriso),
      actividadEconomica: limpiar(input.actividadEconomica),
      estadoContribuyente: limpiar(input.estadoContribuyente),
      facturarANombre: limpiar(input.facturarANombre),
      responsableExteminNombre: limpiar(input.responsableExteminNombre),
      responsableExteminTelefono: limpiar(input.responsableExteminTelefono),
      responsableExteminTipoDocumento: normalizarTipoDocumentoPersona(input.responsableExteminTipoDocumento),
      responsableExteminDni: limpiar(input.responsableExteminDni),
      responsableExteminEmail: limpiar(input.responsableExteminEmail),
      responsablePagosNombre: limpiar(input.responsablePagosNombre),
      responsablePagosTelefono: limpiar(input.responsablePagosTelefono),
      responsablePagosTipoDocumento: normalizarTipoDocumentoPersona(input.responsablePagosTipoDocumento),
      responsablePagosDni: limpiar(input.responsablePagosDni),
      responsablePagosEmail: limpiar(input.responsablePagosEmail),
      tipoComprobante,
      sitioWeb: limpiar(input.sitioWeb),
      creadoPor: limpiar(creadoPor),
    };
    const empresa = await this.repo.create(data);

    /*
     * Relacion usuario(representante) - empresa: MISMA logica que /dashboard/perfil
     * (user_role.id_empresa + nombre_empresa + FK local por RUC). Solo si el correo
     * del representante ya tiene una cuenta local; el resto de relaciones se crean
     * en los flujos de Usuarios / Registro desde servicio-persona.
     */
    if (sincronizarFuente && emailRepresentante && cuentasRepresentante.length > 0 && !empresaIdCuentaAjena) {
      const correo = emailRepresentante;
      await this.authRepo
        .updatePerfil(correo, { idEmpresa: sieCode, nombreEmpresa: razonSocial, empresaId: empresa.id })
        .catch(() => {});
    }
    const avisos: string[] = [];
    if (emailRepresentante && empresaIdCuentaAjena) {
      const ajena = await this.repo.findById(empresaIdCuentaAjena).catch(() => null);
      avisos.push(MENSAJES_ALTA_EMPRESA.CUENTA_REPRESENTANTE_EN_OTRA_EMPRESA(
        emailRepresentante,
        ajena ? `${ajena.razonSocial} (${ajena.ruc})` : MENSAJES_ALTA_EMPRESA.OTRA_EMPRESA,
      ));
    }
    if (input.representantesAdicionales !== undefined) {
      await this.repo.replaceRepresentantesAdicionales(empresa.id, input.representantesAdicionales);
      return { empresa: await this.obtener(empresa.id), avisos };
    }
    return { empresa, avisos };
  }

  /**
   * Edicion parcial: solo actualiza los campos enviados (undefined = sin cambio).
   * Con `actor` (edicion desde el backoffice) audita los campos que realmente cambiaron.
   */
  async actualizar(id: string, input: Partial<EmpresaInput>, actor?: ActorAuditoriaEmpresa): Promise<EmpresaEntity> {
    const actual = await this.obtener(id);

    const cambios: Record<string, unknown> = {};

    if (input.razonSocial !== undefined) {
      const razonSocial = limpiar(input.razonSocial);
      if (!razonSocial || razonSocial.length < LARGO_MIN_RAZON_SOCIAL) {
        throw new DomainError("La razon social es obligatoria", API_ERROR_CODES.VALIDATION, 400);
      }
      cambios.razonSocial = razonSocial;
    }

    if (input.ruc !== undefined) {
      const ruc = normalizarDocumentoEmpresa(input.ruc);
      const tipoDocumento = resolverTipoDocumentoEmpresa(input.tipoDocumento ?? actual.tipoDocumento, ruc);
      if (!tipoDocumento) {
        throw new DomainError(`Tipo de documento de empresa invalido: ${input.tipoDocumento}. Usa RUC o RUT`, API_ERROR_CODES.VALIDATION, 400);
      }
      const errorDocumento = validarRegistroDocumentoEmpresa(tipoDocumento, ruc);
      if (errorDocumento) {
        throw new DomainError(errorDocumento, API_ERROR_CODES.VALIDATION, 400);
      }
      if (ruc !== actual.ruc) {
        const existente = await this.repo.findByRuc(ruc);
        if (existente && existente.id !== id) {
          throw new DomainError(`Ya existe una empresa con el documento ${ruc}`, API_ERROR_CODES.CONFLICT, 409);
        }
      }
      cambios.ruc = ruc;
      cambios.tipoDocumento = tipoDocumento;
    } else if (input.tipoDocumento !== undefined && input.tipoDocumento !== null) {
      const tipoDocumento = resolverTipoDocumentoEmpresa(input.tipoDocumento, actual.ruc);
      if (!tipoDocumento || validarDocumentoEmpresa(tipoDocumento, actual.ruc)) {
        throw new DomainError("El tipo de documento no es compatible con el documento registrado", API_ERROR_CODES.VALIDATION, 400);
      }
      const errorRucComoRut = validarRegistroDocumentoEmpresa(tipoDocumento, actual.ruc);
      if (errorRucComoRut) {
        throw new DomainError(errorRucComoRut, API_ERROR_CODES.VALIDATION, 400);
      }
      cambios.tipoDocumento = tipoDocumento;
    }

    if (input.inicioOperaciones !== undefined) {
      cambios.inicioOperaciones = dateUtils.toDate(input.inicioOperaciones);
    }

    if (input.emailContacto !== undefined || input.emailFacturacion !== undefined) {
      validarEmails(
        input.emailContacto !== undefined ? input.emailContacto : actual.emailContacto,
        input.emailFacturacion !== undefined ? input.emailFacturacion : actual.emailFacturacion,
      );
      if (input.emailContacto !== undefined) cambios.emailContacto = limpiar(input.emailContacto);
      if (input.emailFacturacion !== undefined) cambios.emailFacturacion = limpiar(input.emailFacturacion);
    }

    if (input.tipoComprobante !== undefined) {
      cambios.tipoComprobante = validarTipoComprobante(input.tipoComprobante);
    }

    if (input.pais !== undefined) {
      cambios.pais = normalizarPais(input.pais);
      cambios.paisOrigen = "manual";
      cambios.paisSincronizadoEn = null;
    }

    for (const campo of ["logoUrl", "nombreComercial", "direccionFiscal", "telefono", "representanteLegalNombre", "representanteLegalTipoDocumento", "representanteLegalDni", "representanteCorreo", "representanteCelular", "representanteUserId", "representanteDireccion", "partidaElectronica", "sitioWeb", "nombreFriso", "actividadEconomica", "estadoContribuyente", "facturarANombre", "responsableExteminNombre", "responsableExteminTelefono", "responsableExteminTipoDocumento", "responsableExteminDni", "responsableExteminEmail", "responsablePagosNombre", "responsablePagosTelefono", "responsablePagosTipoDocumento", "responsablePagosDni", "responsablePagosEmail"] as const) {
      if (input[campo] !== undefined) cambios[campo] = limpiar(input[campo]);
    }

    /* Si cambia la identidad del representante, el SIE anterior deja de ser confiable. */
    const nombreRepresentanteCambio =
      input.representanteLegalNombre !== undefined &&
      limpiar(input.representanteLegalNombre) !== actual.representanteLegalNombre;
    const tipoRepresentanteCambio =
      input.representanteLegalTipoDocumento !== undefined &&
      normalizarTipoDocumentoPersona(input.representanteLegalTipoDocumento) !==
        normalizarTipoDocumentoPersona(actual.representanteLegalTipoDocumento);
    const documentoRepresentanteCambio =
      input.representanteLegalDni !== undefined &&
      limpiar(input.representanteLegalDni) !== actual.representanteLegalDni;
    if (nombreRepresentanteCambio || tipoRepresentanteCambio || documentoRepresentanteCambio) {
      cambios.representanteSieCode = null;
    }

    let actualizada = await this.repo.update(id, cambios);

    /*
     * Si cambia el correo del representante, la cuenta vinculada debe seguirlo.
     * Solo se asigna una cuenta de la misma empresa (o sin empresa); si aun no
     * existe, se limpia el vinculo anterior para no actualizar a la persona equivocada.
     */
    if (input.representanteCorreo !== undefined && input.representanteUserId === undefined) {
      const correo = limpiar(input.representanteCorreo)?.toLowerCase() ?? null;
      const cuentas = correo ? await this.authRepo.findByEmail(correo).catch(() => []) : [];
      const cuenta = cuentas.find((c) => !c.empresaId || c.empresaId === id) ?? null;
      /* Sin cuenta con el correo nuevo se conserva el vinculo si la cuenta actual es de esta misma
         empresa (p. ej. la cuenta provisional por RUC); si no, se limpia. */
      const vinculoActual = actualizada.representanteUserId;
      const cuentasEmpresa = !cuenta && vinculoActual && actualizada.ruc
        ? await this.authRepo.findByRuc(actualizada.ruc).catch(() => [])
        : [];
      const conservarVinculo = cuentasEmpresa.some((c) => c.userId === vinculoActual && c.empresaId === id);
      if (!conservarVinculo && cuenta?.userId !== vinculoActual) {
        actualizada = await this.repo.update(id, { representanteUserId: cuenta?.userId ?? null });
      }
    }

    if (input.representantesAdicionales !== undefined) {
      await this.repo.replaceRepresentantesAdicionales(id, input.representantesAdicionales);
      actualizada = (await this.obtener(id)) ?? actualizada;
    }

    if (actor) await this.auditarEdicion(actual, actor);

    return actualizada;
  }

  /**
   * Auditoria best-effort de la edicion: compara la ficha anterior con la recien leida
   * (incluye representantes adicionales) y registra solo lo que cambio. Nunca rompe la edicion.
   */
  private async auditarEdicion(antes: EmpresaEntity, actor: ActorAuditoriaEmpresa): Promise<void> {
    if (!this.auditoria) return;
    try {
      const despues = await this.obtener(antes.id);
      const cambios = cambiosEmpresa(antes, despues);
      if (cambios.length === 0) return;
      await this.auditoria.registrar({
        tipo: AUDITORIA_TIPO_EDICION_EMPRESA,
        entidad: `empresa:${antes.id}`,
        actor: actor.email,
        mensaje: `Empresa ${despues.razonSocial} editada: ${cambios.map((c) => c.campo).join(", ")}`,
        ip: actor.ip ?? null,
        userAgent: actor.userAgent ?? null,
        metodo: actor.metodo ?? null,
        ruta: actor.ruta ?? null,
        metadata: { cambios },
      });
    } catch {
      /* La auditoria no debe bloquear ni revertir la edicion. */
    }
  }

  /** Activa o desactiva la empresa (baja logica). */
  async cambiarEstado(id: string, estado: string): Promise<EmpresaEntity> {
    const valores = Object.values(ESTADOS_EMPRESA) as string[];
    if (!valores.includes(estado)) {
      throw new DomainError(`Estado invalido: ${estado}. Valores: ${valores.join(", ")}`, API_ERROR_CODES.VALIDATION, 400);
    }
    await this.obtener(id);
    return this.repo.update(id, { estado });
  }

  /**
   * Sincroniza al representante legal con servicio-persona (admin) usando el tipo
   * de documento de la ficha. DNI usa RENIEC; carné/pasaporte solo el padrón.
   */
  async sincronizarRepresentante(id: string): Promise<EmpresaEntity> {
    const empresa = await this.obtener(id);
    const tipoDocumento = normalizarTipoDocumentoPersona(empresa.representanteLegalTipoDocumento);
    const documento = limpiar(empresa.representanteLegalDni);
    const errorDocumento = validarDocumentoPersona(tipoDocumento, documento ?? "");
    if (!documento || errorDocumento) {
      throw new DomainError(
        errorDocumento ?? "La empresa no tiene documento valido del representante legal: no se puede sincronizar",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const sieCode = await this.asegurarRepresentanteEnFuente(
      tipoDocumento,
      documento,
      limpiar(empresa.representanteLegalNombre),
      limpiar(empresa.representanteCorreo) ?? limpiar(empresa.emailContacto) ?? limpiar(empresa.emailFacturacion),
      limpiar(empresa.representanteCelular) ?? limpiar(empresa.telefono),
      limpiar(empresa.representanteDireccion) ?? limpiar(empresa.direccionFiscal),
      null,
    );
    if (!sieCode) {
      throw new DomainError(
        tipoDocumento === TIPOS_DOCUMENTO_PERSONA.DNI
          ? "No se pudo sincronizar: RENIEC no devolvio datos del DNI o el servicio de personas no respondio"
          : "No se pudo sincronizar: el documento no existe en el padron interno.",
        API_ERROR_CODES.BAD_GATEWAY,
        502,
      );
    }
    let actualizada = await this.repo.update(id, { representanteSieCode: sieCode });
    /* Alinea la cuenta vinculada (si no tenia persona en la fuente) para el sync del perfil. */
    await this.authRepo.actualizarSieCodeDeEmpresa(id, sieCode).catch(() => {});
    if (!actualizada.representanteUserId) {
      const email = limpiar(empresa.representanteCorreo)?.toLowerCase() ?? null;
      const porEmail = email ? await this.authRepo.findByEmail(email).catch(() => []) : [];
      const porRuc = empresa.ruc ? await this.authRepo.findByRuc(empresa.ruc).catch(() => []) : [];
      const cuenta = [...porEmail, ...porRuc].find((c) => !c.empresaId || c.empresaId === id);
      if (cuenta) actualizada = await this.repo.update(id, { representanteUserId: cuenta.userId });
    }
    return actualizada;
  }

  /** Marca que la cuenta del Portal fue creada y las credenciales enviadas. */
  async marcarCuentaCreada(id: string, cuentaCreada = true): Promise<EmpresaEntity> {
    await this.obtener(id);
    return this.repo.update(id, { cuentaCreada });
  }

  /** Primer login: la empresa valido/actualizo sus datos contractuales. */
  async marcarDatosValidados(id: string): Promise<EmpresaEntity> {
    await this.obtener(id);
    return this.repo.update(id, { primerAccesoCompletado: true, datosValidadosEn: new Date() });
  }

  /* ================================================================
     Portal del Cliente (primer ingreso de la empresa)
     ================================================================ */

  /** Empresa vinculada al usuario del Portal (null si el usuario no tiene empresa). */
  async obtenerDatosPortal(email: string): Promise<EmpresaEntity> {
    const estado = await this.authRepo.estadoEmpresaPortal(email).catch(() => null);
    if (!estado) {
      throw new DomainError("El usuario no tiene una empresa vinculada", API_ERROR_CODES.NOT_FOUND, 404);
    }
    return this.obtener(estado.empresaId);
  }

  /** Reemplaza los representantes adicionales de la empresa del usuario (wizard). */
  async actualizarRepresentantesPortal(
    email: string,
    representantes: NonNullable<EmpresaInput["representantesAdicionales"]>,
  ): Promise<EmpresaEntity> {
    const empresa = await this.obtenerDatosPortal(email);
    await this.repo.replaceRepresentantesAdicionales(empresa.id, representantes);
    return this.obtener(empresa.id);
  }

  /**
   * Valida/actualiza los datos contractuales de la empresa del usuario y marca el
   * primer acceso completado (el contrato usara estos datos). Devuelve tambien el
   * correo adoptado por la cuenta (correo del representante) para reemitir la sesion.
   */
  async validarDatosPortal(email: string, input: EmpresaInput): Promise<{ empresa: EmpresaEntity; correoNuevo: string | null }> {
    const empresa = await this.obtenerDatosPortal(email);
    /*
     * El representante legal ES el usuario del sistema: si la cuenta se creo solo con
     * RUC (correo provisional `acceso-<ruc>@acceso.iimp`), adopta su correo como correo
     * de acceso. El token se reemite en el controlador para no cortar la sesion.
     */
    let correoNuevo: string | null = null;
    const correoRepresentante = limpiar(input.representanteCorreo)?.toLowerCase();
    const cuentasActuales = await this.authRepo.findByEmail(email).catch(() => []);
    const representanteUserId = cuentasActuales[0]?.userId ?? empresa.representanteUserId ?? null;
    if (correoRepresentante && empresa.ruc) {
      const provisional = emailProvisionalPorDocumento(empresa.ruc);
      const cuentas = await this.authRepo.findByEmail(provisional).catch(() => []);
      const principal = cuentas[0];
      if (principal && principal.email.trim().toLowerCase() !== correoRepresentante) {
        if (await this.authRepo.existeEmail(correoRepresentante)) {
          throw new DomainError(`El correo ${correoRepresentante} ya pertenece a otra cuenta del Portal`, API_ERROR_CODES.CONFLICT, 409);
        }
        await this.authRepo.actualizarEmailCuenta(principal.userId, correoRepresentante);
        correoNuevo = correoRepresentante;
      }
    }
    await this.actualizar(empresa.id, {
      ruc: input.ruc,
      tipoDocumento: input.tipoDocumento,
      razonSocial: input.razonSocial,
      nombreComercial: input.nombreComercial,
      direccionFiscal: input.direccionFiscal,
      inicioOperaciones: input.inicioOperaciones,
      telefono: input.telefono,
      emailFacturacion: input.emailFacturacion,
      representanteLegalNombre: input.representanteLegalNombre,
      representanteLegalTipoDocumento: input.representanteLegalTipoDocumento,
      representanteLegalDni: input.representanteLegalDni,
      representanteCorreo: input.representanteCorreo,
      representanteCelular: input.representanteCelular,
      representanteUserId,
      representanteDireccion: input.representanteDireccion,
      emailContacto: input.emailContacto,
      partidaElectronica: input.partidaElectronica,
      nombreFriso: input.nombreFriso,
      actividadEconomica: input.actividadEconomica,
      estadoContribuyente: input.estadoContribuyente,
      facturarANombre: input.facturarANombre,
      responsableExteminNombre: input.responsableExteminNombre,
      responsableExteminTelefono: input.responsableExteminTelefono,
      responsableExteminTipoDocumento: input.responsableExteminTipoDocumento,
      responsableExteminDni: input.responsableExteminDni,
      responsableExteminEmail: input.responsableExteminEmail,
      responsablePagosNombre: input.responsablePagosNombre,
      responsablePagosTelefono: input.responsablePagosTelefono,
      responsablePagosTipoDocumento: input.responsablePagosTipoDocumento,
      responsablePagosDni: input.responsablePagosDni,
      responsablePagosEmail: input.responsablePagosEmail,
      tipoComprobante: input.tipoComprobante,
      pais: input.pais,
      sitioWeb: input.sitioWeb,
    });
    if (input.representantesAdicionales !== undefined) {
      await this.repo.replaceRepresentantesAdicionales(empresa.id, input.representantesAdicionales);
    }
    /*
     * Usuario del sistema: las cuentas de la empresa reflejan lo basico del representante
     * (nombre visible y celular). La sincronizacion con servicio-persona la hace el admin.
     */
    const nombreRepresentante = limpiar(input.representanteLegalNombre);
    const celularRepresentante = limpiar(input.representanteCelular);
    if (nombreRepresentante || celularRepresentante) {
      await this.authRepo
        .actualizarDatosUsuarioDeEmpresa(empresa.id, {
          ...(nombreRepresentante ? { nombre: nombreRepresentante } : {}),
          ...(celularRepresentante ? { telefono: celularRepresentante } : {}),
        })
        .catch(() => {});
    }
    const actualizada = await this.repo.update(empresa.id, { primerAccesoCompletado: true, datosValidadosEn: new Date() });
    return { empresa: actualizada, correoNuevo };
  }

  /* ================================================================
     Carga masiva (Excel / CSV)
     ================================================================ */

  /**
   * Valida las filas del archivo (sin persistir): formato de RUC, correos,
   * comprobante, duplicados en el archivo y contra la BD, y datos contractuales
   * faltantes (advertencia). Devuelve la previsualizacion por fila.
   */
  async previsualizarCarga(filas: FilaCargaEmpresa[]): Promise<PrevisualizacionCargaEmpresas> {
    if (filas.length === 0) {
      throw new DomainError("El archivo no tiene filas con datos", API_ERROR_CODES.VALIDATION, 400);
    }
    if (filas.length > CARGA_MASIVA_MAX_FILAS) {
      throw new DomainError(`El archivo supera el maximo de ${CARGA_MASIVA_MAX_FILAS} filas`, API_ERROR_CODES.VALIDATION, 400);
    }

    const tiposValidos = Object.values(TIPOS_COMPROBANTE) as string[];
    const documentosVistos = new Map<string, number>();
    const validadas: FilaCargaValidada[] = [];

    for (const cruda of filas) {
      const fila = normalizarFilaCarga(cruda);
      const mensajes: string[] = [];
      let conError = false;
      let conAdvertencia = false;
      let sieCode: string | null = null;
      let tieneCuenta: boolean | undefined;

      const tipoDeclarado = fila.tipoDocumento;
      const tipoDocumento = resolverTipoDocumentoEmpresa(tipoDeclarado, fila.ruc);
      if (!tipoDocumento) {
        mensajes.push(`Tipo de documento invalido: ${tipoDeclarado || "(vacio)"} (usa RUC o RUT)`);
        conError = true;
      } else {
        fila.tipoDocumento = tipoDocumento;
        const errorDocumento = validarRegistroDocumentoEmpresa(tipoDocumento, fila.ruc);
        if (errorDocumento) {
          mensajes.push(errorDocumento);
          conError = true;
        } else if (!tipoDeclarado && /^\d+$/.test(fila.ruc) && !REGEX_RUC.test(fila.ruc)) {
          /* Numero sin tipo explicito: puede ser un RUC mal escrito; se avisa igual. */
          mensajes.push("Sin tipo de documento: se interpreto como RUT/no domiciliado; verifica el numero");
          conAdvertencia = true;
        }
      }

      /*
       * Alta con RUC o RUT: la razon social y los datos de contacto se intentan
       * completar desde servicio-persona (la empresa vive en la fuente).
       */
      if (!conError && tipoDocumento) {
        const fuente = await this.empresaClient
          .buscarPorDocumento(tipoDocumento, fila.ruc)
          .catch(() => null);
        if (fuente) {
          sieCode = fuente.sie_code ?? null;
          const completados: string[] = [];
          if (!fila.razonSocial && fuente.nombre) { fila.razonSocial = fuente.nombre.trim(); completados.push("razon social"); }
          if (!fila.direccionFiscal && fuente.direccion) { fila.direccionFiscal = fuente.direccion.trim(); completados.push("direccion"); }
          if (!fila.telefono && fuente.telefono) { fila.telefono = fuente.telefono.trim(); completados.push("telefono"); }
          if (!fila.emailContacto && fuente.correo && REGEX_EMAIL.test(fuente.correo.trim())) {
            fila.emailContacto = fuente.correo.trim();
            completados.push("correo");
          }
          if (completados.length > 0) {
            mensajes.push(`Completado desde servicio-persona: ${completados.join(", ")}`);
          }
        }
      }
      if (!fila.razonSocial) {
        mensajes.push("Razon social obligatoria (no se encontro en servicio-persona)");
        conError = true;
      }
      if (fila.emailContacto && !REGEX_EMAIL.test(fila.emailContacto)) {
        mensajes.push("Correo de contacto invalido");
        conError = true;
      }
      if (fila.emailFacturacion && !REGEX_EMAIL.test(fila.emailFacturacion)) {
        mensajes.push("Correo de facturacion invalido");
        conError = true;
      }
      if (!tiposValidos.includes(fila.tipoComprobante)) {
        mensajes.push(`Tipo de comprobante invalido: ${cruda.tipoComprobante || "(vacio)"}`);
        conError = true;
      }

      if (tipoDocumento) {
        const clave = `${tipoDocumento}|${fila.ruc}`;
        const filaPrevia = documentosVistos.get(clave);
        if (filaPrevia) {
          mensajes.push(`Duplicado en el archivo (fila ${filaPrevia})`);
          conError = true;
        } else {
          documentosVistos.set(clave, fila.numero);
          const existente = await this.repo.findByRuc(fila.ruc);
          if (existente) {
            tieneCuenta = existente.cuentaCreada;
            mensajes.push(
              existente.cuentaCreada
                ? `Documento ya registrado: ${existente.razonSocial} (su cuenta de acceso ya existe: usa "Reenviar credenciales")`
                : `Documento ya registrado: ${existente.razonSocial} (se reutiliza la ficha y puedes crear su cuenta)`,
            );
            conAdvertencia = true;
          }
        }
      }

      if (!conError) {
        const faltantes: string[] = [];
        if (!fila.direccionFiscal) faltantes.push("direccion fiscal");
        if (!fila.representanteLegalNombre) faltantes.push("representante legal");
        if (!fila.representanteLegalDni) faltantes.push("DNI del representante");
        if (faltantes.length > 0) {
          mensajes.push(`Faltan datos contractuales (${faltantes.join(", ")}): se completan en el primer acceso`);
          conAdvertencia = true;
        }
      }

      validadas.push({
        ...fila,
        sieCode,
        estado: conError ? ESTADOS_FILA_CARGA.ERROR : conAdvertencia ? ESTADOS_FILA_CARGA.ADVERTENCIA : ESTADOS_FILA_CARGA.LISTA,
        mensajes,
        ...(tieneCuenta !== undefined ? { tieneCuenta } : {}),
      });
    }

    const resumen = {
      listas: validadas.filter((f) => f.estado === ESTADOS_FILA_CARGA.LISTA).length,
      advertencias: validadas.filter((f) => f.estado === ESTADOS_FILA_CARGA.ADVERTENCIA).length,
      errores: validadas.filter((f) => f.estado === ESTADOS_FILA_CARGA.ERROR).length,
    };
    return { filas: validadas, resumen };
  }

  /** Importa las filas validas (lista/advertencia); revalida por seguridad. */
  async importarCarga(filas: FilaCargaEmpresa[], creadoPor: string | null): Promise<ResultadoImportacionEmpresas> {
    const { filas: validadas } = await this.previsualizarCarga(filas);
    let creadas = 0;
    let omitidas = 0;

    for (const fila of validadas) {
      if (fila.estado === ESTADOS_FILA_CARGA.ERROR) {
        omitidas++;
        continue;
      }
      try {
        const ficha = await this.crear(
          {
            ruc: fila.ruc,
            tipoDocumento: fila.tipoDocumento,
            razonSocial: fila.razonSocial,
            nombreComercial: fila.nombreComercial || null,
            direccionFiscal: fila.direccionFiscal || null,
            telefono: fila.telefono || null,
            emailContacto: fila.emailContacto || null,
            emailFacturacion: fila.emailFacturacion || null,
            representanteLegalNombre: fila.representanteLegalNombre || null,
            representanteLegalDni: fila.representanteLegalDni || null,
            tipoComprobante: fila.tipoComprobante,
            sitioWeb: fila.sitioWeb || null,
          },
          creadoPor,
          /* Carga masiva: solo crea empresas; la fuente/representante se asigna luego 1x1. */
          { sincronizarFuente: false },
        );
        /* sie_code completado en la validacion (servicio-persona): se persiste en la ficha. */
        if (fila.sieCode && !ficha.sieCode) {
          await this.repo.update(ficha.id, { sieCode: fila.sieCode });
        }
        creadas++;
      } catch {
        omitidas++;
      }
    }
    return { creadas, omitidas };
  }
  /* ================================================================
     Cuenta del Portal del Cliente (credenciales)
     ================================================================ */

  /**
   * Crea la cuenta del Portal del Cliente (1 por empresa) SOLO con RUC: usuario
   * provisional (`acceso-<ruc>@acceso.iimp`) y contrasena temporal que se muestra
   * una vez al administrador. No se envia correo: el representante ingresa con su
   * RUC, cambia la contrasena y completa sus datos en el perfil.
   */
  async crearCuenta(id: string): Promise<ResultadoCredencialesEmpresa> {
    const empresa = await this.obtener(id);
    return this.crearCuentaParaEmpresa(empresa);
  }

  /** Crea las cuentas de acceso de varias empresas; una fila por documento (RUC o RUT). */
  async crearCuentasPorDocumento(documentos: { tipoDocumento: string; documento: string }[]): Promise<ResultadoCreacionCuentasEmpresas> {
    const resultados: ResultadoCuentaEmpresa[] = [];
    for (const entrada of documentos) {
      const documento = normalizarDocumentoEmpresa(entrada.documento);
      const tipoDocumento = resolverTipoDocumentoEmpresa(entrada.tipoDocumento, documento) ?? TIPOS_DOCUMENTO_EMPRESA.RUC;
      const errorDocumento = validarDocumentoEmpresa(tipoDocumento, documento);
      if (errorDocumento) {
        resultados.push({ ruc: documento, tipoDocumento, razonSocial: "", usuario: null, passwordTemporal: null, creada: false, error: errorDocumento });
        continue;
      }
      const empresa = await this.repo.findByRuc(documento).catch(() => null);
      if (!empresa) {
        resultados.push({ ruc: documento, tipoDocumento, razonSocial: "", usuario: null, passwordTemporal: null, creada: false, error: "No existe la ficha local de la empresa" });
        continue;
      }
      try {
        const credenciales = await this.crearCuentaParaEmpresa(empresa);
        resultados.push({
          ruc: documento,
          tipoDocumento,
          razonSocial: empresa.razonSocial,
          usuario: credenciales.usuario,
          passwordTemporal: credenciales.passwordTemporal,
          creada: true,
          error: null,
        });
      } catch (err) {
        resultados.push({
          ruc: documento,
          tipoDocumento,
          razonSocial: empresa.razonSocial,
          usuario: null,
          passwordTemporal: null,
          creada: false,
          error: err instanceof DomainError ? err.message : err instanceof Error ? err.message : "No se pudo crear la cuenta",
        });
      }
    }
    return {
      creadas: resultados.filter((r) => r.creada).length,
      omitidas: resultados.filter((r) => !r.creada).length,
      resultados,
    };
  }

  /** Nucleo: valida, vincula la empresa (SIE best-effort) y crea el usuario local sin enviar correo. */
  private async crearCuentaParaEmpresa(empresa: EmpresaEntity): Promise<ResultadoCredencialesEmpresa> {
    if (empresa.cuentaCreada) {
      throw new DomainError("La empresa ya tiene cuenta creada. Usa 'Reenviar credenciales'.", API_ERROR_CODES.CONFLICT, 409);
    }
    /* Evita recrear cuentas: mismo documento ya habilitado (rol cliente, 1 cuenta por empresa). */
    if (empresa.ruc && await this.authRepo.existeCuentaConRuc(empresa.ruc)) {
      throw new DomainError(`El documento ${empresa.ruc} ya tiene una cuenta habilitada`, API_ERROR_CODES.CONFLICT, 409);
    }

    const rol = await this.roleRepo.findByNombre(ROLES.CLIENTE);
    if (!rol) {
      throw new DomainError(`No existe el rol ${ROLES.CLIENTE} en el sistema`, API_ERROR_CODES.INTERNAL, 500);
    }

    /*
     * Vinculo con la fuente: se reutiliza la empresa existente (nunca se crea una
     * nueva aqui); si no esta en la fuente, best-effort con los datos de la ficha.
     */
    let idEmpresa = empresa.sieCode;
    if (!idEmpresa && empresa.ruc) {
      idEmpresa = (await this.empresaClient
        .buscarPorDocumento(empresa.tipoDocumento, empresa.ruc)
        .catch(() => null))?.sie_code ?? null;
    }
    if (!idEmpresa) {
      idEmpresa = await this.asegurarEmpresaEnFuenteBestEffort({
        nombre: empresa.razonSocial,
        idTipoDocumento: empresa.tipoDocumento,
        documento: empresa.ruc,
        direccion: limpiar(empresa.direccionFiscal) ?? "",
        correo: limpiar(empresa.emailContacto) ?? limpiar(empresa.emailFacturacion) ?? "",
        telefono: limpiar(empresa.telefono) ?? "",
        pais: UBIGEO_PAIS_PERU,
      });
    }
    if (idEmpresa && idEmpresa !== empresa.sieCode) {
      await this.repo.update(empresa.id, { sieCode: idEmpresa });
    }

    /* Persona del representante en la fuente si el documento es valido (sin correo: lo completa al ingresar). */
    const tipoRepresentante = normalizarTipoDocumentoPersona(empresa.representanteLegalTipoDocumento);
    const documentoRepresentante = limpiar(empresa.representanteLegalDni);
    const sieCode = documentoRepresentante && validarDocumentoPersona(tipoRepresentante, documentoRepresentante) === null
      ? await this.asegurarRepresentanteEnFuente(
          tipoRepresentante,
          documentoRepresentante,
          limpiar(empresa.representanteLegalNombre),
          null,
          limpiar(empresa.representanteCelular),
          null,
          null,
        )
      : null;

    const usuario = emailProvisionalPorDocumento(empresa.ruc);
    if (await this.authRepo.existeEmail(usuario)) {
      throw new DomainError(`La cuenta provisional ${usuario} ya existe`, API_ERROR_CODES.CONFLICT, 409);
    }

    /* user_role.telefono es varchar(20): el telefono de la fuente (a veces con anexos) se normaliza y recorta. */
    const telefonoContacto = (empresa.representanteCelular ?? empresa.telefono ?? "")
      .replace(/[^\d+\-() ]/g, "")
      .replace(/\s{2,}/g, " ")
      .trim()
      .slice(0, 20) || null;

    const passwordTemporal = generarPasswordTemporal();
    const representanteUserId = randomUUID();
    await this.authRepo.crearUsuario({
      userId: representanteUserId,
      email: usuario,
      password: hashPassword(passwordTemporal),
      nombre: empresa.representanteLegalNombre ?? empresa.razonSocial,
      apellidos: "",
      telefono: telefonoContacto,
      nombreEmpresa: empresa.razonSocial,
      roleId: rol.id,
      empresaId: empresa.id,
      idEmpresa: idEmpresa ?? null,
      sieCode: sieCode ?? null,
      ruc: empresa.ruc,
      debeCambiarPassword: true,
    });
    await this.repo.update(empresa.id, {
      cuentaCreada: true,
      ...(sieCode ? { representanteSieCode: sieCode } : {}),
      ...(!empresa.representanteUserId ? { representanteUserId } : {}),
    });
    /* Sin envio de correo: las credenciales se muestran una vez al administrador. */
    return { email: usuario, usuario: empresa.ruc, passwordTemporal, emailEnviado: null };
  }

  /**
   * Regenera la contrasena temporal. Si la cuenta tiene correo real se reenvia por
   * correo; si es provisional (solo RUC), se devuelve para mostrarla al administrador.
   */
  async reenviarCredenciales(id: string): Promise<ResultadoCredencialesEmpresa> {
    const empresa = await this.obtener(id);
    if (!empresa.cuentaCreada) {
      throw new DomainError("La empresa aun no tiene cuenta creada", API_ERROR_CODES.CONFLICT, 409);
    }

    const porRuc = empresa.ruc ? await this.authRepo.findByRuc(empresa.ruc).catch(() => []) : [];
    const correoRepresentante = limpiar(empresa.representanteCorreo)?.toLowerCase() ?? "";
    const email = (correoRepresentante || empresa.emailContacto || empresa.emailFacturacion || "").trim().toLowerCase();
    const porEmail = email ? await this.authRepo.findByEmail(email) : [];
    const principal = porRuc[0] ?? porEmail[0];
    if (!principal) {
      throw new DomainError("No se encontro la cuenta de la empresa", API_ERROR_CODES.NOT_FOUND, 404);
    }

    let emailDestino = principal.email;
    if (correoRepresentante && !esEmailProvisional(principal.email) && correoRepresentante !== principal.email.trim().toLowerCase()) {
      if (await this.authRepo.existeEmail(correoRepresentante)) {
        throw new DomainError(`El correo ${correoRepresentante} ya pertenece a otra cuenta del Portal`, API_ERROR_CODES.CONFLICT, 409);
      }
      await this.authRepo.actualizarEmailCuenta(principal.userId, correoRepresentante);
      emailDestino = correoRepresentante;
    }

    const passwordTemporal = generarPasswordTemporal();
    await this.authRepo.updatePassword(principal.id, hashPassword(passwordTemporal));
    await this.authRepo.marcarCambioPasswordRequerido(emailDestino, true);
    await this.repo.update(id, { cuentaCreada: true, primerAccesoCompletado: false });

    const esProvisional = esEmailProvisional(emailDestino);
    const emailEnviado = esProvisional ? null : await this.enviarCredenciales(empresa, emailDestino, passwordTemporal);
    return { email: emailDestino, usuario: empresa.ruc, passwordTemporal, emailEnviado };
  }

  /**
   * Revierte una cuenta creada con correo real a cuenta solo-RUC (usuario = RUC):
   * cambia el correo de acceso al provisional, reescribe el userId de la cuenta y
   * regenera la contrasena temporal sin enviar correo (la entrega el administrador).
   * Solo aplica a empresas SIN representante legal: con representante, la cuenta
   * con correo es la registrada desde servicio-persona.
   */
  async revertirCuentaARuc(id: string): Promise<ResultadoCredencialesEmpresa> {
    const empresa = await this.obtener(id);
    if (limpiar(empresa.representanteLegalNombre)) {
      throw new DomainError(
        "La empresa tiene representante legal: su cuenta se registra con 'Registrar desde servicio-persona' (correo)",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (!empresa.cuentaCreada) {
      throw new DomainError("La empresa aun no tiene cuenta creada", API_ERROR_CODES.CONFLICT, 409);
    }
    if (!empresa.ruc) {
      throw new DomainError("La empresa no tiene RUC para la cuenta de acceso", API_ERROR_CODES.VALIDATION, 400);
    }

    const porRuc = await this.authRepo.findByRuc(empresa.ruc).catch(() => []);
    const emailContacto = (limpiar(empresa.representanteCorreo) ?? empresa.emailContacto ?? empresa.emailFacturacion ?? "").trim().toLowerCase();
    const porEmail = emailContacto ? await this.authRepo.findByEmail(emailContacto) : [];
    const principal = porRuc[0] ?? porEmail[0];
    if (!principal) {
      throw new DomainError("No se encontro la cuenta de la empresa", API_ERROR_CODES.NOT_FOUND, 404);
    }
    if (esEmailProvisional(principal.email)) {
      throw new DomainError("La cuenta ya usa el documento como usuario", API_ERROR_CODES.CONFLICT, 409);
    }

    const usuario = emailProvisionalPorDocumento(empresa.ruc);
    if (await this.authRepo.existeEmail(usuario)) {
      throw new DomainError(`La cuenta provisional ${usuario} ya existe`, API_ERROR_CODES.CONFLICT, 409);
    }

    const passwordTemporal = generarPasswordTemporal();
    await this.authRepo.actualizarEmailCuenta(principal.userId, usuario);
    await this.authRepo.updatePassword(principal.id, hashPassword(passwordTemporal));
    await this.authRepo.marcarCambioPasswordRequerido(usuario, true);
    await this.repo.update(id, { cuentaCreada: true, primerAccesoCompletado: false });
    return { email: usuario, usuario: empresa.ruc, passwordTemporal, emailEnviado: null };
  }

  /**
   * Cambia el correo de acceso (login) de la cuenta del Portal de la empresa (backoffice).
   * No toca la contrasena. El token vigente lleva el correo anterior, asi que la sesion
   * abierta se corta sola (getSession/proxy) y el cliente vuelve a ingresar con el correo
   * nuevo o con su RUC/RUT. Solo cuentas de cliente: las del personal se cambian en Usuarios.
   */
  async cambiarCorreoAcceso(
    id: string,
    input: CambioCorreoAccesoInput,
    actor: ActorAuditoriaEmpresa,
  ): Promise<ResultadoCambioCorreoAcceso> {
    const empresa = await this.obtener(id);
    const email = String(input.email ?? "").trim().toLowerCase();
    if (!REGEX_EMAIL.test(email) || email.length > VALIDACIONES.EMAIL_MAX) {
      throw new DomainError(MENSAJES_CAMBIO_CORREO_ACCESO.CORREO_INVALIDO, API_ERROR_CODES.VALIDATION, 400);
    }
    if (esEmailProvisional(email)) {
      throw new DomainError(MENSAJES_CAMBIO_CORREO_ACCESO.CORREO_PROVISIONAL, API_ERROR_CODES.VALIDATION, 400);
    }

    const cuenta = await this.resolverCuentaAcceso(empresa);
    if (!cuenta) {
      throw new DomainError(MENSAJES_CAMBIO_CORREO_ACCESO.SIN_CUENTA, API_ERROR_CODES.NOT_FOUND, 404);
    }
    if (PERMISOS_CUENTA_PERSONAL.some((permiso) => cuenta.permisos.includes(permiso))) {
      throw new DomainError(MENSAJES_CAMBIO_CORREO_ACCESO.CUENTA_NO_CLIENTE, API_ERROR_CODES.CONFLICT, 409);
    }
    const emailAnterior = cuenta.email.trim().toLowerCase();
    if (emailAnterior === email) {
      throw new DomainError(MENSAJES_CAMBIO_CORREO_ACCESO.MISMO_CORREO, API_ERROR_CODES.VALIDATION, 400);
    }
    if (await this.authRepo.existeEmailEnOtraCuenta(email, cuenta.userId)) {
      throw new DomainError(MENSAJES_CAMBIO_CORREO_ACCESO.CORREO_EN_USO(email), API_ERROR_CODES.CONFLICT, 409);
    }
    /* Re-verificacion atomica: otro cambio concurrente pudo tomar el correo. */
    if (!(await this.authRepo.cambiarEmailCuentaSiLibre(cuenta.userId, email))) {
      throw new DomainError(MENSAJES_CAMBIO_CORREO_ACCESO.CORREO_EN_USO(email), API_ERROR_CODES.CONFLICT, 409);
    }

    /* La ficha queda vinculada a la cuenta cambiada y, si se pidio, su representante usa el correo nuevo. */
    const cambios: ActualizarEmpresaData = {};
    if (empresa.representanteUserId !== cuenta.userId) cambios.representanteUserId = cuenta.userId;
    const representanteActualizado =
      input.actualizarRepresentante === true && limpiar(empresa.representanteCorreo)?.toLowerCase() !== email;
    if (representanteActualizado) cambios.representanteCorreo = email;
    if (Object.keys(cambios).length > 0) await this.repo.update(id, cambios);

    await this.auditoria
      ?.registrar({
        tipo: AUDITORIA_TIPO_CAMBIO_CORREO_ACCESO,
        entidad: `empresa:${id}`,
        actor: actor.email,
        mensaje: `Correo de acceso de ${empresa.razonSocial} cambiado de ${emailAnterior} a ${email}`,
        ip: actor.ip ?? null,
        userAgent: actor.userAgent ?? null,
        metodo: actor.metodo ?? null,
        ruta: actor.ruta ?? null,
        metadata: { userId: cuenta.userId, emailAnterior, emailNuevo: email, representanteActualizado },
      })
      .catch(() => {});

    const avisoEnviado = await this.avisarCambioCorreo(empresa.razonSocial, emailAnterior, email, "nuevo");
    /* El correo provisional (acceso.iimp) no recibe correos. */
    if (!esEmailProvisional(emailAnterior)) {
      await this.avisarCambioCorreo(empresa.razonSocial, emailAnterior, email, "anterior");
    }

    return {
      emailAnterior,
      emailNuevo: email,
      representanteActualizado,
      avisoEnviado,
      empresa: await this.obtener(id),
    };
  }

  /**
   * Cuenta del Portal de la empresa: la vinculada al representante legal o, si no hay,
   * la principal por documento (misma regla que `cuentaEmail`). Solo cuentas de esta empresa.
   */
  private async resolverCuentaAcceso(empresa: EmpresaEntity): Promise<CuentaAccesoResumen | null> {
    const candidatos: string[] = [];
    if (empresa.representanteUserId) candidatos.push(empresa.representanteUserId);
    const porDocumento = empresa.ruc ? await this.authRepo.findByRuc(empresa.ruc).catch(() => []) : [];
    const principal = porDocumento.find((c) => c.empresaId === empresa.id) ?? porDocumento[0];
    if (principal && !candidatos.includes(principal.userId)) candidatos.push(principal.userId);

    for (const userId of candidatos) {
      const cuenta = await this.authRepo.findCuentaPorUserId(userId).catch(() => null);
      const deEstaEmpresa = cuenta
        && (cuenta.empresaId === empresa.id || (!cuenta.empresaId && cuenta.ruc === empresa.ruc));
      if (cuenta && deEstaEmpresa) return cuenta;
    }
    return null;
  }

  /** Aviso best-effort del cambio de correo de acceso (no revierte el cambio). */
  private async avisarCambioCorreo(
    razonSocial: string,
    emailAnterior: string,
    emailNuevo: string,
    destino: "anterior" | "nuevo",
  ): Promise<boolean> {
    try {
      return await enviarEmailPlantilla({
        to: destino === "nuevo" ? emailNuevo : emailAnterior,
        plantilla: "cambio-correo-acceso",
        idioma: IDIOMA_DEFAULT,
        datos: { razonSocial, emailAnterior, emailNuevo, destino },
      });
    } catch {
      return false;
    }
  }

  /** Envio best-effort del correo con las credenciales (no revierte la cuenta). */
  private async enviarCredenciales(empresa: Pick<EmpresaEntity, "razonSocial" | "representanteLegalNombre">, email: string, passwordTemporal: string): Promise<boolean> {
    try {
      /* Nota: la empresa aun no tiene idioma propio; se envia en español (default). */
      return await enviarEmailPlantilla({
        to: email,
        plantilla: "credenciales-empresa",
        idioma: IDIOMA_DEFAULT,
        datos: {
          razonSocial: empresa.razonSocial,
          nombreContacto: empresa.representanteLegalNombre,
          email,
          passwordTemporal,
        },
      });
    } catch {
      return false;
    }
  }
}

/** Normaliza una fila cruda del archivo (documento sin separadores, textos recortados). */
function normalizarFilaCarga(fila: FilaCargaEmpresa): FilaCargaEmpresa {
  const tipo = (fila.tipoComprobante ?? "").trim().toLowerCase() || TIPOS_COMPROBANTE.FACTURA;
  return {
    numero: fila.numero,
    tipoDocumento: (fila.tipoDocumento ?? "").trim(),
    ruc: normalizarDocumentoEmpresa(fila.ruc),
    razonSocial: (fila.razonSocial ?? "").trim(),
    nombreComercial: (fila.nombreComercial ?? "").trim(),
    direccionFiscal: (fila.direccionFiscal ?? "").trim(),
    telefono: (fila.telefono ?? "").trim(),
    emailContacto: (fila.emailContacto ?? "").trim(),
    emailFacturacion: (fila.emailFacturacion ?? "").trim(),
    representanteLegalNombre: (fila.representanteLegalNombre ?? "").trim(),
    representanteLegalDni: (fila.representanteLegalDni ?? "").trim(),
    tipoComprobante: tipo,
    sitioWeb: (fila.sitioWeb ?? "").trim(),
  };
}
