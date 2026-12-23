import type { DatosFacturacionSolicitud, SolicitudRow } from "@/domain/models/entities";
import type { ActorAuditoriaEmpresa, EmpresaEntity } from "@/domain/models/empresa";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { ContratoApplicationService } from "@/application/contratos/contrato-service";
import type { EmpresaApplicationService } from "@/application/empresas/empresa-service";
import { construirDatosFacturacionDeEmpresa, correoContactoEmpresa, correoFacturacionEmpresa } from "@/application/facturacion/datos-facturacion-empresa";
import { DomainError } from "@/lib/server/router";
import {
  API_ERROR_CODES,
  EMPRESAS_CONTRATO_BUSQUEDA,
  EMPRESAS_CONTRATO_CAMPOS_LABELS,
  EMPRESAS_CONTRATO_CORREO_LABELS,
  EMPRESAS_CONTRATO_TEXTOS,
  ESTADOS_EMPRESA,
  MONEDAS,
  MOTIVOS_EMPRESAS_CONTRATO,
  MOTIVOS_EMPRESAS_CONTRATO_MENSAJES,
  ROLES_EMPRESA_CONTRATO,
  ROLES_EMPRESA_CONTRATO_LABELS,
  TIPOS_COMPROBANTE,
  type MotivoEmpresasContrato,
  type RolEmpresaContrato,
  type TipoComprobante,
} from "@/lib/shared/constants";
import {
  cambiosDatosEmpresa,
  camposDatosEmpresa,
  erroresDatosEmpresa,
  facturaAlRepresentante,
  formularioDatosEmpresa,
  textoReal,
  type CampoDatosEmpresaContrato,
} from "@/lib/shared/utils/datos-empresa-contrato";
import { errorPaisEmpresa, normalizarDocumentoEmpresa, resolverTipoDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import {
  comprobanteDeEmpresa,
  contratoPabellonFirmado,
  motivoNoCambiarEmpresa,
  motivoNoModificarEmpresas,
  puedeCambiarEmpresasContrato,
  puedeCambiarEmpresasEnFacturacion,
} from "@/lib/shared/utils/empresas-contrato";
import { validarEmpresaReservaAdministrativa } from "@/lib/shared/utils/reserva-admin-readiness";
import type {
  EmpresaContratoDTO,
  EmpresaElegibleDTO,
  EmpresasContratoCambioDTO,
  EmpresasContratoDTO,
  FichaEmpresaContratoDTO,
} from "@/types/dto/solicitudes/empresas-contrato.dto";
import type {
  ActualizarEmpresasContratoRequestDTO,
  CambiarEmpresaContratoRequestDTO,
  CorregirFichaEmpresaContratoRequestDTO,
} from "@/types/dto/solicitudes/empresas-contrato-request.dto";

type Solicitudes = Pick<ISolicitudesRepository, "detalle" | "datosReservaIImp" | "guardarEmpresasContrato">;
type Empresas = Pick<IEmpresaRepository, "findById" | "findByRuc">;
type Cuentas = Pick<IAuthRepository, "findEmpresaIdPorUserId" | "findEmpresaIdDeUsuario">;
type Contratos = Pick<ContratoApplicationService, "prepararConEmpresas">;
type Fichas = Pick<EmpresaApplicationService, "listar" | "actualizar">;

/** Quien pide la operacion. */
export interface ActorEmpresasContrato {
  sub: string;
  email: string | null;
  permisos: string[];
}

/** Situacion actual de la solicitud: su fila, sus datos de facturacion y la ficha de cada empresa. */
interface Situacion {
  detalle: SolicitudRow;
  facturacion: DatosFacturacionSolicitud | null;
  empresaContrato: EmpresaEntity | null;
  empresaFacturacion: EmpresaEntity | null;
}

const conflicto = (mensaje: string) => new DomainError(mensaje, API_ERROR_CODES.CONFLICT, 409);
const EMPRESA_INACTIVA = "La empresa está inactiva. Actívala en Empresas o elige otra.";
const texto = (valor: string | null | undefined): string | null => valor?.trim() || null;

/**
 * Pabellones internacionales: quien firma el contrato y quien factura. La empresa no tiene cuenta en el portal, asi
 * que el IIMP elige cada una y corrige sus datos: el administrador desde Solicitudes PI y quien entra a Facturacion PI
 * desde ahi. Por defecto es la misma y nada cambia. Cada cambio genera
 * un contrato nuevo (mientras no este firmado) y se guarda todo junto: si algo falla, la solicitud queda como estaba.
 */
export class EmpresasContratoApplicationService {
  constructor(
    private readonly solicitudes: Solicitudes,
    private readonly empresas: Empresas,
    private readonly cuentas: Cuentas,
    private readonly contratos: Contratos,
    private readonly fichas: Fichas,
  ) {}

  async consultar(solicitudId: string, permisos: string[]): Promise<EmpresasContratoDTO> {
    this.exigirPermiso(permisos);
    return this.aDTO(await this.cargar(solicitudId));
  }

  /** Empresas activas por razon social o documento, para elegir la que firma o la que factura. */
  async buscar(q: string, permisos: string[]): Promise<EmpresaElegibleDTO[]> {
    this.exigirPermiso(permisos);
    const { data } = await this.fichas.listar({ page: 1, perPage: EMPRESAS_CONTRATO_BUSQUEDA.RESULTADOS, search: q, estado: ESTADOS_EMPRESA.ACTIVA });
    return data.map(({ id, razonSocial, ruc, tipoDocumento, sieCode }) => ({ id, razonSocial, ruc, tipoDocumento, sieCode }));
  }

  /** Datos de la ficha que usa la solicitud (nada mas de la empresa). */
  async ficha(input: { solicitudId: string; rol: RolEmpresaContrato; empresaId: string }, permisos: string[]): Promise<FichaEmpresaContratoDTO> {
    this.exigirPermiso(permisos);
    return this.aFicha((await this.empresaDelRol(input)).empresa);
  }

  /**
   * Corrige en la ficha los datos que la empresa usa en la solicitud: los campos del formulario y ninguno mas. Para
   * que pasen a la solicitud se llama despues a `actualizarDatos`.
   */
  async corregirFicha(
    input: CorregirFichaEmpresaContratoRequestDTO,
    actor: ActorEmpresasContrato,
    auditoria: ActorAuditoriaEmpresa,
  ): Promise<FichaEmpresaContratoDTO> {
    this.exigirPermiso(actor.permisos);
    const { empresa, alRepresentante } = await this.empresaDelRol(input);
    const ficha = this.aFicha(empresa);
    const campos = camposDatosEmpresa(input.rol, ficha.ruc, alRepresentante);
    const form = { ...formularioDatosEmpresa(ficha, input.rol), ...input.datos };
    const errores = Object.entries(erroresDatosEmpresa(form, campos, ficha.ruc)) as Array<[CampoDatosEmpresaContrato, string]>;
    if (errores.length > 0) {
      const etiqueta = (campo: CampoDatosEmpresaContrato) =>
        campo === "correo" ? EMPRESAS_CONTRATO_CORREO_LABELS[input.rol] : EMPRESAS_CONTRATO_CAMPOS_LABELS[campo];
      throw new DomainError(errores.map(([campo, e]) => `${etiqueta(campo)}: ${e}`).join("; "), API_ERROR_CODES.VALIDATION, 400);
    }
    const cambios = cambiosDatosEmpresa(ficha, input.rol, form, campos);
    if (!cambios) return ficha;
    const { id, ...datos } = cambios;
    return this.aFicha(await this.fichas.actualizar(id, datos, auditoria));
  }

  /** Cambia la empresa que firma o la que factura por otra registrada en el sistema. */
  async cambiar(input: CambiarEmpresaContratoRequestDTO, actor: ActorEmpresasContrato): Promise<EmpresasContratoCambioDTO> {
    this.exigirPermiso(actor.permisos);
    const actual = await this.cargar(input.solicitudId);
    const motivo = motivoNoCambiarEmpresa(actual.detalle, input.rol);
    if (motivo) throw conflicto(MOTIVOS_EMPRESAS_CONTRATO_MENSAJES[motivo]);

    const elegida = await this.empresas.findById(input.empresaId);
    if (!elegida) throw new DomainError("Empresa no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    if (elegida.estado !== ESTADOS_EMPRESA.ACTIVA) throw conflicto(EMPRESA_INACTIVA);

    const esContrato = input.rol === ROLES_EMPRESA_CONTRATO.CONTRATO;
    const vigente = esContrato ? actual.empresaContrato : actual.empresaFacturacion;
    if (vigente?.id === elegida.id) return { ...this.aDTO(actual), contratoGenerado: null };

    const otra = esContrato ? actual.empresaFacturacion : actual.empresaContrato;
    if (!otra) {
      const rolOtra = esContrato ? ROLES_EMPRESA_CONTRATO.FACTURACION : ROLES_EMPRESA_CONTRATO.CONTRATO;
      throw conflicto(`${ROLES_EMPRESA_CONTRATO_LABELS[rolOtra]}: ${MOTIVOS_EMPRESAS_CONTRATO_MENSAJES[MOTIVOS_EMPRESAS_CONTRATO.SIN_FICHA]}`);
    }
    const empresaContrato = esContrato ? elegida : otra;
    const empresaFacturacion = esContrato ? otra : elegida;
    const facturacion = esContrato && actual.facturacion ? actual.facturacion : this.datosDeFacturacion(empresaFacturacion);
    return this.guardar(actual, { empresaContrato, empresaFacturacion, facturacion, cambiaFacturacion: !esContrato, contacto: esContrato ? "cuenta" : null }, actor);
  }

  /**
   * Despues de corregir la ficha de una empresa ("Modificar datos"): lleva esos datos a la solicitud. El contrato
   * firmado no se toca y lo ya enviado al SIE tampoco.
   */
  async actualizarDatos(input: ActualizarEmpresasContratoRequestDTO, actor: ActorEmpresasContrato): Promise<EmpresasContratoCambioDTO> {
    this.exigirPermiso(actor.permisos);
    const actual = await this.cargar(input.solicitudId);
    const motivo = motivoNoModificarEmpresas(actual.detalle);
    if (motivo) throw conflicto(MOTIVOS_EMPRESAS_CONTRATO_MENSAJES[motivo]);
    const { empresaContrato, empresaFacturacion } = actual;
    if (!empresaContrato || !empresaFacturacion) throw conflicto(MOTIVOS_EMPRESAS_CONTRATO_MENSAJES[MOTIVOS_EMPRESAS_CONTRATO.SIN_FICHA]);

    const esContrato = input.rol === ROLES_EMPRESA_CONTRATO.CONTRATO;
    const soloContrato = esContrato && empresaContrato.id !== empresaFacturacion.id;
    const facturacion = soloContrato && actual.facturacion
      ? actual.facturacion
      : this.datosDeFacturacion(empresaFacturacion, texto(actual.facturacion?.tipoComprobante));
    return this.guardar(actual, { empresaContrato, empresaFacturacion, facturacion, cambiaFacturacion: false, contacto: esContrato ? "correo" : null }, actor);
  }

  /** Genera el contrato (si no esta firmado) y guarda empresas, datos de facturacion y contrato en una transaccion. */
  private async guardar(
    actual: Situacion,
    nuevo: {
      empresaContrato: EmpresaEntity;
      empresaFacturacion: EmpresaEntity;
      facturacion: DatosFacturacionSolicitud;
      cambiaFacturacion: boolean;
      /** Contacto de la solicitud: pasa a la cuenta de la que firma, solo se refresca su correo o no cambia. */
      contacto: "cuenta" | "correo" | null;
    },
    actor: ActorEmpresasContrato,
  ): Promise<EmpresasContratoCambioDTO> {
    const { detalle } = actual;
    const { empresaContrato, empresaFacturacion, facturacion } = nuevo;
    /* Con el contrato firmado no se genera otro: solo importan los datos de la que factura. */
    const firmado = contratoPabellonFirmado(detalle.docsAdjuntos);
    const faltantes = [
      ...(firmado ? [] : this.faltantesParaFirmar(empresaContrato)).map((f) => `${empresaContrato.razonSocial}: ${f}`),
      ...(facturacion === actual.facturacion ? [] : this.faltantesParaFacturar(empresaFacturacion, facturacion.tipoComprobante)).map((f) => `${empresaFacturacion.razonSocial}: ${f}`),
    ];
    if (faltantes.length > 0) {
      throw conflicto(`${EMPRESAS_CONTRATO_TEXTOS.FALTAN_DATOS} ${[...new Set(faltantes)].join(", ")}. Complétalos con ${EMPRESAS_CONTRATO_TEXTOS.MODIFICAR} o en Empresas.`);
    }

    const distintas = empresaContrato.id !== empresaFacturacion.id;
    const contrato = firmado
      ? null
      : await this.contratos.prepararConEmpresas({
          solicitudId: detalle.id,
          empresas: { contrato: empresaContrato, facturacion, distintas },
          userEmail: actor.email ?? undefined,
          userSub: actor.sub,
          userPermissions: actor.permisos,
        });

    /*
     * El contacto y la cuenta de la solicitud son de quien firma (igual que al crearla): asi el contrato le llega a
     * esa empresa si algun dia tiene cuenta. Al corregir sus datos solo se refresca el correo.
     */
    const contactoNuevo = correoContactoEmpresa(empresaContrato) ?? detalle.email;
    const correoCambia = contactoNuevo?.toLowerCase() !== detalle.email?.toLowerCase();
    const contacto = nuevo.contacto === "cuenta"
      ? { email: contactoNuevo, userId: empresaContrato.representanteUserId ?? null }
      : nuevo.contacto === "correo" && correoCambia
        ? { email: contactoNuevo, userId: detalle.userId }
        : null;

    await this.solicitudes.guardarEmpresasContrato(
      detalle.id,
      {
        previo: { contratoEmpresaId: detalle.contratoEmpresaId ?? null, facturacionEmpresaId: detalle.facturacionEmpresaId ?? null },
        contratoEmpresaId: distintas ? empresaContrato.id : null,
        facturacionEmpresaId: distintas ? empresaFacturacion.id : null,
        datosFacturacion: facturacion,
        cambiaFacturacion: nuevo.cambiaFacturacion,
        contacto,
        contrato,
      },
      actor.email ?? actor.sub,
    );
    return { ...this.aDTO(await this.cargar(detalle.id)), contratoGenerado: contrato?.nombre ?? null };
  }

  /**
   * Empresa cuya ficha se puede ver y corregir por esta solicitud: la que hoy cumple el rol o, si ese rol aun se puede
   * cambiar, otra activa que se esta eligiendo.
   */
  private async empresaDelRol(input: { solicitudId: string; rol: RolEmpresaContrato; empresaId: string }): Promise<{ empresa: EmpresaEntity; alRepresentante: boolean }> {
    const actual = await this.cargar(input.solicitudId);
    const motivo = motivoNoModificarEmpresas(actual.detalle);
    if (motivo) throw conflicto(MOTIVOS_EMPRESAS_CONTRATO_MENSAJES[motivo]);
    const esFacturacion = input.rol === ROLES_EMPRESA_CONTRATO.FACTURACION;
    const vigente = esFacturacion ? actual.empresaFacturacion : actual.empresaContrato;
    if (vigente?.id === input.empresaId) {
      return { empresa: vigente, alRepresentante: esFacturacion && facturaAlRepresentante(actual.facturacion?.tipoComprobante, vigente.tipoDocumento) };
    }
    const motivoCambio = motivoNoCambiarEmpresa(actual.detalle, input.rol);
    if (motivoCambio) throw conflicto(MOTIVOS_EMPRESAS_CONTRATO_MENSAJES[motivoCambio]);
    const elegida = await this.empresas.findById(input.empresaId);
    if (!elegida) throw new DomainError("Empresa no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    if (elegida.estado !== ESTADOS_EMPRESA.ACTIVA) throw conflicto(EMPRESA_INACTIVA);
    return { empresa: elegida, alRepresentante: false };
  }

  private aFicha(e: EmpresaEntity): FichaEmpresaContratoDTO {
    return {
      id: e.id,
      ruc: e.ruc,
      tipoDocumento: e.tipoDocumento,
      razonSocial: e.razonSocial,
      pais: e.pais,
      direccionFiscal: e.direccionFiscal,
      telefono: e.telefono,
      emailContacto: e.emailContacto,
      emailFacturacion: e.emailFacturacion,
      representanteCorreo: e.representanteCorreo,
      representanteLegalNombre: e.representanteLegalNombre,
      representanteLegalTipoDocumento: e.representanteLegalTipoDocumento,
      representanteLegalDni: e.representanteLegalDni,
      partidaElectronica: e.partidaElectronica,
      responsablePagosNombre: e.responsablePagosNombre ?? null,
      responsablePagosTelefono: e.responsablePagosTelefono ?? null,
      responsablePagosEmail: e.responsablePagosEmail ?? null,
    };
  }

  /** Datos de facturacion desde la ficha; el comprobante sale del documento salvo que la solicitud ya tenga uno. */
  private datosDeFacturacion(empresa: EmpresaEntity, tipoComprobante?: string | null): DatosFacturacionSolicitud {
    return construirDatosFacturacionDeEmpresa(empresa, tipoComprobante ?? this.comprobante(empresa));
  }

  private async cargar(solicitudId: string): Promise<Situacion> {
    const detalle = await this.solicitudes.detalle(solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    const facturacion = (await this.solicitudes.datosReservaIImp(solicitudId))?.datosFacturacion ?? null;
    if (detalle.contratoEmpresaId && detalle.facturacionEmpresaId) {
      const [empresaContrato, empresaFacturacion] = await Promise.all([
        this.empresas.findById(detalle.contratoEmpresaId),
        this.empresas.findById(detalle.facturacionEmpresaId),
      ]);
      return { detalle, facturacion, empresaContrato, empresaFacturacion };
    }
    const empresa = await this.resolverEmpresa(detalle, facturacion);
    return { detalle, facturacion, empresaContrato: empresa, empresaFacturacion: empresa };
  }

  /** Empresa unica de la solicitud: por el documento de facturacion, la cuenta vinculada o el correo. */
  private async resolverEmpresa(detalle: SolicitudRow, facturacion: DatosFacturacionSolicitud | null): Promise<EmpresaEntity | null> {
    const documento = normalizarDocumentoEmpresa(facturacion?.numeroDocumento);
    const porDocumento = documento ? await this.empresas.findByRuc(documento).catch(() => null) : null;
    if (porDocumento) return porDocumento;
    const porCuenta = detalle.userId ? await this.cuentas.findEmpresaIdPorUserId(detalle.userId).catch(() => null) : null;
    const id = porCuenta ?? (detalle.email ? await this.cuentas.findEmpresaIdDeUsuario(detalle.email).catch(() => null) : null);
    return id ? this.empresas.findById(id) : null;
  }

  /** Datos de la ficha que faltan para que la empresa firme: los suyos y los de su representante legal. */
  private faltantesParaFirmar(empresa: EmpresaEntity): string[] {
    const { faltantesEmpresa, faltantesRepresentante } = validarEmpresaReservaAdministrativa(
      { ...empresa, direccionFiscal: textoReal(empresa.direccionFiscal) },
      this.comprobante(empresa),
      MONEDAS.USD,
    );
    return [...faltantesEmpresa, ...faltantesRepresentante.map((f) => `${f} del representante legal`)];
  }

  /**
   * Datos de la ficha que faltan para facturarle: los del representante solo si la boleta sale a su nombre y el pais
   * solo si es extranjera (sin el, el SIE rechaza la factura).
   */
  private faltantesParaFacturar(empresa: EmpresaEntity, tipoComprobante: string | null | undefined): string[] {
    const comprobante = texto(tipoComprobante) ?? this.comprobante(empresa);
    const ficha = { ...empresa, direccionFiscal: textoReal(empresa.direccionFiscal), emailFacturacion: correoFacturacionEmpresa(empresa) ?? null };
    const { faltantesEmpresa, faltantesRepresentante } = validarEmpresaReservaAdministrativa(ficha, comprobante, MONEDAS.USD);
    const extranjera = this.comprobante(empresa) === TIPOS_COMPROBANTE.BOLETA;
    const boletaAPersona = comprobante === TIPOS_COMPROBANTE.BOLETA && !extranjera;
    return [
      ...faltantesEmpresa,
      ...(extranjera && errorPaisEmpresa(empresa.ruc, empresa.pais) ? ["país"] : []),
      ...(boletaAPersona ? faltantesRepresentante.map((f) => `${f} del representante legal`) : []),
    ];
  }

  /** Comprobante que le corresponde a la empresa por su documento. */
  private comprobante(empresa: EmpresaEntity): TipoComprobante {
    return comprobanteDeEmpresa(resolverTipoDocumentoEmpresa(empresa.tipoDocumento, empresa.ruc));
  }

  private exigirPermiso(permisos: string[]): void {
    if (!puedeCambiarEmpresasContrato(permisos) && !puedeCambiarEmpresasEnFacturacion(permisos)) {
      throw new DomainError(EMPRESAS_CONTRATO_TEXTOS.SIN_PERMISO, API_ERROR_CODES.FORBIDDEN, 403);
    }
  }

  private aDTO(s: Situacion): EmpresasContratoDTO {
    const { detalle, facturacion, empresaContrato, empresaFacturacion } = s;
    const motivo = (rol: RolEmpresaContrato, otra: EmpresaEntity | null): MotivoEmpresasContrato | null =>
      motivoNoCambiarEmpresa(detalle, rol) ?? (otra ? null : MOTIVOS_EMPRESAS_CONTRATO.SIN_FICHA);
    const contrato: EmpresaContratoDTO | null = empresaContrato
      ? {
          id: empresaContrato.id,
          razonSocial: empresaContrato.razonSocial,
          documento: empresaContrato.ruc,
          tipoDocumento: empresaContrato.tipoDocumento,
          pais: texto(empresaContrato.pais),
          direccion: texto(empresaContrato.direccionFiscal),
          telefono: texto(empresaContrato.telefono),
          correo: correoContactoEmpresa(empresaContrato) ?? null,
          representante: texto(empresaContrato.representanteLegalNombre),
          representanteDocumento: texto(empresaContrato.representanteLegalDni),
          responsablePagos: null,
          faltantes: this.faltantesParaFirmar(empresaContrato),
          motivoNoCambiar: motivo(ROLES_EMPRESA_CONTRATO.CONTRATO, empresaFacturacion),
        }
      : null;
    /* La que factura se muestra con los datos guardados en la solicitud: son los que van al comprobante. */
    const factura: EmpresaContratoDTO | null = facturacion || empresaFacturacion
      ? {
          id: empresaFacturacion?.id ?? null,
          razonSocial: texto(facturacion?.razonSocial) ?? empresaFacturacion?.razonSocial ?? "",
          documento: texto(facturacion?.numeroDocumento) ?? empresaFacturacion?.ruc ?? "",
          tipoDocumento: texto(facturacion?.tipoDocumento) ?? empresaFacturacion?.tipoDocumento ?? null,
          pais: texto(empresaFacturacion?.pais),
          direccion: texto(facturacion?.direccion) ?? texto(empresaFacturacion?.direccionFiscal),
          telefono: texto(facturacion?.telefono) ?? texto(empresaFacturacion?.telefono),
          correo: texto(facturacion?.email),
          representante: texto(facturacion?.contacto),
          representanteDocumento: texto(empresaFacturacion?.representanteLegalDni),
          responsablePagos: texto(empresaFacturacion?.responsablePagosNombre),
          faltantes: empresaFacturacion ? this.faltantesParaFacturar(empresaFacturacion, facturacion?.tipoComprobante) : [],
          motivoNoCambiar: motivo(ROLES_EMPRESA_CONTRATO.FACTURACION, empresaContrato),
        }
      : null;
    return {
      solicitudId: detalle.id,
      mismaEmpresa: !detalle.contratoEmpresaId,
      contrato,
      facturacion: factura,
      tipoComprobante: texto(facturacion?.tipoComprobante),
      contratoFirmado: contratoPabellonFirmado(detalle.docsAdjuntos),
      registradaEnSie: Boolean(detalle.iimpContrato?.trim()),
      motivoNoModificar: motivoNoModificarEmpresas(detalle),
    };
  }
}
