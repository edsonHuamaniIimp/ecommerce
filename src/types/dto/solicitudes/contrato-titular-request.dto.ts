import type { ContratoTitular } from "@/lib/shared/constants";

/** POST /api/solicitudes/contrato-titular: elige el titular del contrato y regenera el contrato del administrador. */
export interface ContratoTitularRequestDTO {
  solicitudId: string;
  titular: ContratoTitular;
}
