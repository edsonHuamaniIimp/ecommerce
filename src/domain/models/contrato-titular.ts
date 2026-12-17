import type { CampoEmpresaTitular, ContratoTitular, MotivoContratoTitular } from "@/lib/shared/constants";

/** Empresa que puede figurar en el contrato (razon social y RUC). */
export interface EmpresaContratoTitular {
  razonSocial: string;
  ruc: string;
}

/** Empresa de facturacion que paga cuando el contrato sale a nombre de la empresa solicitante. */
export interface TerceroPagadorContrato extends EmpresaContratoTitular {
  /** Domicilio fiscal de la empresa de facturacion (opcional en el snapshot). */
  domicilio: string | null;
}

/** Titular del contrato de una solicitud y las empresas entre las que se puede elegir. */
export interface ContratoTitularInfo {
  solicitudId: string;
  /** Titular efectivo (por defecto, la empresa de facturacion). */
  titular: ContratoTitular;
  /** Empresa de facturacion de la solicitud (snapshot); null si no tiene datos de facturacion. */
  facturacion: EmpresaContratoTitular | null;
  /** Empresa de la cuenta del cliente y los datos que le faltan para el contrato (Perfil > Empresa y representante). */
  solicitante: (EmpresaContratoTitular & { faltantes: CampoEmpresaTitular[] }) | null;
  /** Por que no se puede cambiar el titular; null = se puede. */
  motivoNoEditable: MotivoContratoTitular | null;
  /** Por que no se puede elegir a la empresa solicitante; null = se puede. */
  motivoNoSolicitante: MotivoContratoTitular | null;
}
