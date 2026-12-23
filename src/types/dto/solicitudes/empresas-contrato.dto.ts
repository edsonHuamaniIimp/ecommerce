import type { MotivoEmpresasContrato } from "@/lib/shared/constants";
import type { EmpresaDTO } from "@/types/dto/empresas";

/** Empresa encontrada al elegir quien firma o quien factura. */
export type EmpresaElegibleDTO = Pick<EmpresaDTO, "id" | "razonSocial" | "ruc" | "tipoDocumento" | "sieCode">;

/** Datos de la ficha que usa una solicitud de pabellones: los unicos que Facturacion PI lee y corrige. */
export type FichaEmpresaContratoDTO = Pick<
  EmpresaDTO,
  | "id"
  | "ruc"
  | "tipoDocumento"
  | "razonSocial"
  | "pais"
  | "direccionFiscal"
  | "telefono"
  | "emailContacto"
  | "emailFacturacion"
  | "representanteCorreo"
  | "representanteLegalNombre"
  | "representanteLegalTipoDocumento"
  | "representanteLegalDni"
  | "partidaElectronica"
  | "responsablePagosNombre"
  | "responsablePagosTelefono"
  | "responsablePagosEmail"
>;

/** Una de las empresas de la solicitud de pabellones: la que firma el contrato o la que factura. */
export interface EmpresaContratoDTO {
  /** Id en Empresas; null = no tiene ficha registrada. */
  id: string | null;
  razonSocial: string;
  documento: string;
  /** Codigo del tipo de documento (RUC, no domiciliado o el de la persona en una boleta). */
  tipoDocumento: string | null;
  pais: string | null;
  direccion: string | null;
  telefono: string | null;
  correo: string | null;
  representante: string | null;
  representanteDocumento: string | null;
  /** Responsable de pagos de la que factura; null en la del contrato o si no tiene. */
  responsablePagos: string | null;
  /** Datos que le faltan para lo que hace en la solicitud (firmar o facturar). */
  faltantes: string[];
  /** Por que no se puede cambiar por otra; null = se puede. */
  motivoNoCambiar: MotivoEmpresasContrato | null;
}

/** Respuesta de GET /api/solicitudes/empresas-contrato?id= y /api/facturacion/empresas-contrato?id=: quien firma y quien factura. */
export interface EmpresasContratoDTO {
  solicitudId: string;
  /** true = la misma empresa firma y factura (por defecto). */
  mismaEmpresa: boolean;
  contrato: EmpresaContratoDTO | null;
  facturacion: EmpresaContratoDTO | null;
  /** Comprobante con el que se factura (factura | boleta). */
  tipoComprobante: string | null;
  contratoFirmado: boolean;
  registradaEnSie: boolean;
  /** Por que no se pueden corregir los datos de las empresas; null = se puede. */
  motivoNoModificar: MotivoEmpresasContrato | null;
}

/** Respuesta de los POST: estado nuevo y si se genero contrato. */
export interface EmpresasContratoCambioDTO extends EmpresasContratoDTO {
  /** Nombre del contrato generado; null = el contrato no cambio (ya estaba firmado). */
  contratoGenerado: string | null;
}
