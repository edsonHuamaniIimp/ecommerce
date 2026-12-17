import type { CampoEmpresaTitular, ContratoTitular, MotivoContratoTitular } from "@/lib/shared/constants";

/** Empresa que puede figurar en el contrato. */
export interface EmpresaContratoTitularDTO {
  razonSocial: string;
  ruc: string;
}

/** Respuesta de GET /api/solicitudes/contrato-titular?id=: titular actual y empresas elegibles. */
export interface ContratoTitularDTO {
  solicitudId: string;
  /** Titular efectivo (por defecto, la empresa de facturacion). */
  titular: ContratoTitular;
  /** Empresa de facturacion (snapshot de la solicitud); null si no tiene datos de facturacion. */
  facturacion: EmpresaContratoTitularDTO | null;
  /** Empresa de la cuenta del cliente y los datos que le faltan (Perfil > Empresa y representante). */
  solicitante: (EmpresaContratoTitularDTO & { faltantes: CampoEmpresaTitular[] }) | null;
  /** Por que no se puede cambiar el titular; null = se puede. */
  motivoNoEditable: MotivoContratoTitular | null;
  /** Por que no se puede elegir a la empresa solicitante; null = se puede. */
  motivoNoSolicitante: MotivoContratoTitular | null;
}

/** Respuesta de POST /api/solicitudes/contrato-titular: titular aplicado y contrato regenerado (null si no cambio). */
export interface ContratoTitularCambioDTO extends ContratoTitularDTO {
  contrato: { docxUrl: string; pdfUrl: string | null; nombre: string; pdfDisponible: boolean } | null;
}
