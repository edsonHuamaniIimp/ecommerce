import type { EmpresaEntity, EmpresasPaginatedResult, ResultadoCambioCorreoAcceso } from "@/domain/models/empresa";
import type { EmpresaApi } from "@/domain/ports/empresa-client";
import type { PersonaApi } from "@/domain/ports/persona-client";
import { REGEX_RUC, TIPOS_DOCUMENTO_EMPRESA } from "@/lib/shared/constants";
import type { EmpresaDTO, EmpresaFuenteDTO, EmpresasPaginatedDTO, PersonaFuenteDTO, ResultadoCambioCorreoAccesoDTO } from "@/types/dto/empresas";

/** Entidad de dominio -> DTO de respuesta (fechas ISO para la API). */
export function mapEmpresaToDTO(entity: EmpresaEntity): EmpresaDTO {
  return {
    id: entity.id,
    ruc: entity.ruc,
    tipoDocumento: entity.tipoDocumento,
    pais: entity.pais,
    paisOrigen: entity.paisOrigen ?? null,
    sieCode: entity.sieCode,
    razonSocial: entity.razonSocial,
    logoUrl: entity.logoUrl,
    nombreComercial: entity.nombreComercial,
    direccionFiscal: entity.direccionFiscal,
    inicioOperaciones: entity.inicioOperaciones ? entity.inicioOperaciones.toISOString().slice(0, 10) : null,
    telefono: entity.telefono,
    emailContacto: entity.emailContacto,
    emailFacturacion: entity.emailFacturacion,
    representanteLegalNombre: entity.representanteLegalNombre,
    representanteLegalTipoDocumento: entity.representanteLegalTipoDocumento,
    representanteLegalDni: entity.representanteLegalDni,
    representanteCorreo: entity.representanteCorreo,
    representanteCelular: entity.representanteCelular,
    representanteDireccion: entity.representanteDireccion,
    representanteSieCode: entity.representanteSieCode ?? null,
    representanteUserId: entity.representanteUserId ?? null,
    partidaElectronica: entity.partidaElectronica,
    nombreFriso: entity.nombreFriso ?? null,
    actividadEconomica: entity.actividadEconomica ?? null,
    estadoContribuyente: entity.estadoContribuyente ?? null,
    facturarANombre: entity.facturarANombre ?? null,
    responsableExteminNombre: entity.responsableExteminNombre ?? null,
    responsableExteminTelefono: entity.responsableExteminTelefono ?? null,
    responsableExteminTipoDocumento: entity.responsableExteminTipoDocumento ?? "1",
    responsableExteminDni: entity.responsableExteminDni ?? null,
    responsableExteminEmail: entity.responsableExteminEmail ?? null,
    responsablePagosNombre: entity.responsablePagosNombre ?? null,
    responsablePagosTelefono: entity.responsablePagosTelefono ?? null,
    responsablePagosTipoDocumento: entity.responsablePagosTipoDocumento ?? "1",
    responsablePagosDni: entity.responsablePagosDni ?? null,
    responsablePagosEmail: entity.responsablePagosEmail ?? null,
    configCuotas: entity.configCuotas,
    tipoComprobante: entity.tipoComprobante,
    sitioWeb: entity.sitioWeb,
    representantesAdicionales: (entity.representantesAdicionales ?? []).map((rep) => ({
      id: rep.id,
      nombre: rep.nombre,
      tipoDocumento: rep.tipoDocumento,
      documento: rep.documento,
      correo: rep.correo,
      celular: rep.celular,
      direccion: rep.direccion,
      firmaUrl: rep.firmaUrl ?? null,
      orden: rep.orden,
    })),
    estado: entity.estado,
    cuentaCreada: entity.cuentaCreada,
    cuentaEmail: entity.cuentaEmail ?? null,
    notificationEmail: entity.notificationEmail ?? null,
    notificationEmailPending: entity.notificationEmailPending ?? null,
    notificationEmailVerifiedAt: entity.notificationEmailVerifiedAt
      ? entity.notificationEmailVerifiedAt.toISOString()
      : null,
    primerAccesoCompletado: entity.primerAccesoCompletado,
    datosValidadosEn: entity.datosValidadosEn ? entity.datosValidadosEn.toISOString() : null,
    creadoPor: entity.creadoPor,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

/** Resultado paginado del dominio -> DTO de respuesta. */
export function mapEmpresasPaginatedToDTO(result: EmpresasPaginatedResult): EmpresasPaginatedDTO {
  return {
    data: result.data.map(mapEmpresaToDTO),
    total: result.total,
    page: result.page,
    perPage: result.perPage,
    totalPages: result.totalPages,
  };
}

/** Empresa de servicio-persona (fuente) -> DTO de respuesta de la busqueda. */
export function mapEmpresaFuenteToDTO(empresa: EmpresaApi): EmpresaFuenteDTO {
  const documento = empresa.documento ?? "";
  const tipo = empresa.id_tipo_documento ?? (REGEX_RUC.test(documento) ? TIPOS_DOCUMENTO_EMPRESA.RUC : TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
  return {
    sieCode: empresa.sie_code ?? "",
    nombre: empresa.nombre ?? "",
    idTipoDocumento: tipo,
    documento,
    direccion: empresa.direccion ?? null,
    correo: empresa.correo ?? null,
    telefono: empresa.telefono ?? null,
  };
}

/** Persona de servicio-persona (padron interno) -> DTO de respuesta. */
export function mapPersonaFuenteToDTO(persona: PersonaApi): PersonaFuenteDTO {
  return {
      sieCode: persona.sie_code ?? "",
      tipoDocumento: persona.id_tipo_documento ?? "",
      documento: persona.documento ?? "",
    nombreCompleto: persona.nombre_completo ?? "",
    direccion: persona.direccion ?? null,
    correo: persona.correo ?? null,
    celular: persona.celular ?? null,
  };
}

/** Resultado del cambio del correo de acceso -> DTO (incluye la ficha actualizada). */
export function mapResultadoCambioCorreoAccesoToDTO(resultado: ResultadoCambioCorreoAcceso): ResultadoCambioCorreoAccesoDTO {
  return {
    emailAnterior: resultado.emailAnterior,
    emailNuevo: resultado.emailNuevo,
    representanteActualizado: resultado.representanteActualizado,
    avisoEnviado: resultado.avisoEnviado,
    empresa: mapEmpresaToDTO(resultado.empresa),
  };
}
