import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { DatosFacturacionSolicitud } from "@/domain/models/entities";
import type { EmpresaEntity } from "@/domain/models/empresa";
import {
  API_ERROR_CODES,
  CAMPOS_DATOS_FACTURACION,
  CAMPOS_DATOS_FACTURACION_LABELS,
  TIPOS_DOCUMENTO_EMPRESA_LABELS,
  TIPOS_DOCUMENTO_PERSONA_LABELS,
  type CampoDatosFacturacion,
} from "@/lib/shared/constants";
import { DomainError } from "@/lib/server/router";
import { esSolicitudAdministrativa } from "@/lib/shared/utils/tipo-solicitud";
import { normalizarDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import {
  construirDatosFacturacionDeEmpresa,
  correoContactoEmpresa,
} from "@/application/facturacion/datos-facturacion-empresa";
import type {
  ActualizarDatosFacturacionResponseDTO,
  CambioDatoFacturacionDTO,
  DatosFacturacionActualizablesResponseDTO,
} from "@/types/dto/facturacion";

const CAMPOS_CORREO: CampoDatosFacturacion[] = [CAMPOS_DATOS_FACTURACION.EMAIL, CAMPOS_DATOS_FACTURACION.EMAIL_SOLICITANTE];

interface CalculoActualizacion {
  empresa: EmpresaEntity;
  registradaEnSie: boolean;
  cambios: CambioDatoFacturacionDTO[];
  datosNuevos: DatosFacturacionSolicitud;
  emailNuevo: string | null;
}

const texto = (valor: string | null | undefined): string | null => valor?.trim() || null;

/** Lo que ve el usuario: los tipos de documento se muestran por nombre ("RUC", "DNI"), no por codigo. */
function mostrar(campo: CampoDatosFacturacion, valor: string | null): string | null {
  if (!valor) return null;
  if (campo === CAMPOS_DATOS_FACTURACION.TIPO_DOCUMENTO) {
    return TIPOS_DOCUMENTO_EMPRESA_LABELS[valor] ?? TIPOS_DOCUMENTO_PERSONA_LABELS[valor] ?? valor;
  }
  if (campo === CAMPOS_DATOS_FACTURACION.REPRESENTANTE_TIPO_DOCUMENTO) return TIPOS_DOCUMENTO_PERSONA_LABELS[valor] ?? valor;
  return valor;
}

/** Igualdad para decidir si un dato cambio: sin espacios sobrantes y, en correos, sin distinguir mayusculas. */
function mismoValor(campo: CampoDatosFacturacion, a: string | null, b: string | null): boolean {
  if (CAMPOS_CORREO.includes(campo)) return (a ?? "").toLowerCase() === (b ?? "").toLowerCase();
  return (a ?? "") === (b ?? "");
}

/**
 * "Actualizar datos" de la bandeja de Facturacion: vuelve a leer la ficha vigente de la empresa de una solicitud
 * interna y refresca los datos de facturacion que la solicitud guardo al crearse (razon social, documento, direccion,
 * correo de facturacion, etc.). Primero se previsualiza lo que cambiaria; recien al confirmar se guarda.
 * Lo ya registrado en el SIE no se modifica: los datos nuevos rigen en los siguientes envios.
 */
export class ActualizarDatosFacturacionApplicationService {
  constructor(
    private readonly solicitudes: Pick<ISolicitudesRepository, "detalle" | "datosReservaIImp" | "actualizarDatosFacturacion">,
    private readonly empresas: Pick<IEmpresaRepository, "findById" | "findByRuc">,
    private readonly auth: Pick<IAuthRepository, "findEmpresaIdPorUserId" | "findEmpresaIdDeUsuario">,
  ) {}

  /** Que cambiaria en la solicitud con los datos actuales de su empresa (no guarda nada). */
  async previsualizar(solicitudId: string): Promise<DatosFacturacionActualizablesResponseDTO> {
    const calculo = await this.calcular(solicitudId);
    return {
      solicitudId,
      empresa: calculo.empresa.razonSocial,
      registradaEnSie: calculo.registradaEnSie,
      cambios: calculo.cambios,
    };
  }

  /** Aplica los cambios vigentes. Se recalculan aqui (no se confia en lo que mostro la vista previa). */
  async aplicar(solicitudId: string, actor: string | null): Promise<ActualizarDatosFacturacionResponseDTO> {
    const calculo = await this.calcular(solicitudId);
    if (calculo.cambios.length === 0) return { actualizado: false, cambios: [] };
    await this.solicitudes.actualizarDatosFacturacion(solicitudId, calculo.datosNuevos, {
      email: calculo.emailNuevo,
      actor,
    });
    return { actualizado: true, cambios: calculo.cambios };
  }

  /**
   * Empresa que factura: la elegida por el administrador en los pabellones con dos empresas; si no, por el documento
   * del snapshot (identifica a la empresa en facturas y en extranjeras), luego por la cuenta que la creo y, por
   * ultimo, por el correo de la solicitud.
   */
  private async resolverEmpresa(
    solicitud: { userId: string | null; email: string | null; facturacionEmpresaId?: string | null },
    snapshot: DatosFacturacionSolicitud | null,
  ) {
    if (solicitud.facturacionEmpresaId) return this.empresas.findById(solicitud.facturacionEmpresaId);
    const documento = snapshot?.numeroDocumento ? normalizarDocumentoEmpresa(snapshot.numeroDocumento) : "";
    if (documento) {
      const porDocumento = await this.empresas.findByRuc(documento).catch(() => null);
      if (porDocumento) return porDocumento;
    }
    const idPorCuenta = solicitud.userId ? await this.auth.findEmpresaIdPorUserId(solicitud.userId).catch(() => null) : null;
    const idPorCorreo = !idPorCuenta && solicitud.email ? await this.auth.findEmpresaIdDeUsuario(solicitud.email).catch(() => null) : null;
    const empresaId = idPorCuenta ?? idPorCorreo;
    return empresaId ? this.empresas.findById(empresaId) : null;
  }

  private async calcular(solicitudId: string): Promise<CalculoActualizacion> {
    const solicitud = await this.solicitudes.detalle(solicitudId);
    if (!solicitud) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    if (!esSolicitudAdministrativa(solicitud.tipo)) {
      throw new DomainError(
        "Solo las solicitudes internas se actualizan desde la ficha de la empresa",
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }
    const reserva = await this.solicitudes.datosReservaIImp(solicitudId);
    const snapshot = reserva?.datosFacturacion ?? null;
    const empresa = await this.resolverEmpresa(solicitud, snapshot);
    if (!empresa) {
      throw new DomainError("No se encontró la empresa de la solicitud para actualizar sus datos", API_ERROR_CODES.NOT_FOUND, 404);
    }

    const tipoComprobante = texto(snapshot?.tipoComprobante) ?? texto(empresa.tipoComprobante) ?? "";
    const vigente = construirDatosFacturacionDeEmpresa(empresa, tipoComprobante);
    /* Con dos empresas, el correo de la solicitud es de la que firma el contrato: no se reemplaza por el de la que factura. */
    const emailContacto = solicitud.facturacionEmpresaId ? null : (correoContactoEmpresa(empresa) ?? null);

    const propuestos: Record<CampoDatosFacturacion, string | null> = {
      [CAMPOS_DATOS_FACTURACION.RAZON_SOCIAL]: texto(vigente.razonSocial),
      [CAMPOS_DATOS_FACTURACION.TIPO_DOCUMENTO]: texto(vigente.tipoDocumento),
      [CAMPOS_DATOS_FACTURACION.NUMERO_DOCUMENTO]: texto(vigente.numeroDocumento),
      [CAMPOS_DATOS_FACTURACION.DIRECCION]: texto(vigente.direccion),
      [CAMPOS_DATOS_FACTURACION.TELEFONO]: texto(vigente.telefono),
      [CAMPOS_DATOS_FACTURACION.CONTACTO]: texto(vigente.contacto),
      [CAMPOS_DATOS_FACTURACION.EMAIL]: texto(vigente.email),
      [CAMPOS_DATOS_FACTURACION.REPRESENTANTE_TIPO_DOCUMENTO]: texto(vigente.representanteTipoDocumento),
      [CAMPOS_DATOS_FACTURACION.EMAIL_SOLICITANTE]: texto(emailContacto),
    };
    const actuales: Record<CampoDatosFacturacion, string | null> = {
      [CAMPOS_DATOS_FACTURACION.RAZON_SOCIAL]: texto(snapshot?.razonSocial),
      [CAMPOS_DATOS_FACTURACION.TIPO_DOCUMENTO]: texto(snapshot?.tipoDocumento),
      [CAMPOS_DATOS_FACTURACION.NUMERO_DOCUMENTO]: texto(snapshot?.numeroDocumento),
      [CAMPOS_DATOS_FACTURACION.DIRECCION]: texto(snapshot?.direccion),
      [CAMPOS_DATOS_FACTURACION.TELEFONO]: texto(snapshot?.telefono),
      [CAMPOS_DATOS_FACTURACION.CONTACTO]: texto(snapshot?.contacto),
      [CAMPOS_DATOS_FACTURACION.EMAIL]: texto(snapshot?.email),
      [CAMPOS_DATOS_FACTURACION.REPRESENTANTE_TIPO_DOCUMENTO]: texto(snapshot?.representanteTipoDocumento),
      [CAMPOS_DATOS_FACTURACION.EMAIL_SOLICITANTE]: texto(solicitud.email),
    };

    const cambios: CambioDatoFacturacionDTO[] = [];
    const datosNuevos: DatosFacturacionSolicitud = { ...(snapshot ?? vigente), tipoComprobante: tipoComprobante || null };
    let emailNuevo: string | null = null;
    for (const campo of Object.values(CAMPOS_DATOS_FACTURACION)) {
      const nuevo = propuestos[campo];
      /* Un dato vacio en la ficha no borra el que ya tiene la solicitud. */
      if (!nuevo || mismoValor(campo, actuales[campo], nuevo)) continue;
      cambios.push({
        campo,
        etiqueta: CAMPOS_DATOS_FACTURACION_LABELS[campo],
        actual: mostrar(campo, actuales[campo]),
        nuevo: mostrar(campo, nuevo),
      });
      if (campo === CAMPOS_DATOS_FACTURACION.EMAIL_SOLICITANTE) emailNuevo = nuevo;
      else (datosNuevos as unknown as Record<string, string | null>)[campo] = nuevo;
    }

    return { empresa, registradaEnSie: Boolean(reserva?.iimpContrato), cambios, datosNuevos, emailNuevo };
  }
}
