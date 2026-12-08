import type { GuardarSgcVinculoData } from "@/domain/models/sgc-vinculo";

/** Persistencia del vinculo SGC -> solicitud de auspicios (columnas `sgc_vinculo_*` de `solicitud`). */
export interface ISgcVinculoRepository {
  /**
   * Ids de las solicitudes de auspicios activas cuyo documento de facturacion (RUC o
   * identificacion tributaria, ya normalizado) es `documento`. Mas recientes primero.
   */
  idsAuspiciosPorDocumento(documento: string): Promise<string[]>;
  /** Solicitud a la que esta vinculado ese contractId del SGC (null = libre). */
  solicitudPorContractId(contractId: string): Promise<string | null>;
  /** true si la solicitud tiene una Facturacion activa pagada o con movimientos (pagos, comprobantes o factura solicitada). */
  tieneMovimientosFacturacion(solicitudId: string): Promise<boolean>;
  /** Guarda el vinculo (contractId null = desvincular). Lanza `DomainError` 409 si el contractId ya es de otra solicitud. */
  guardar(solicitudId: string, data: GuardarSgcVinculoData): Promise<void>;
}
