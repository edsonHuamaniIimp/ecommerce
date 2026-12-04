import type { Prisma } from "@prisma/client";
import { ESTADOS_CUOTA } from "@/lib/shared/constants";

/**
 * Cuota con movimiento: pagada, con voucher, con factura (emitida o anulada) o con la factura ya
 * solicitada (lineas de documento). Una Facturacion con alguna cuota asi no se da de baja junto con su
 * solicitud ni se oculta del listado: guarda dinero o documentos que Facturacion debe seguir viendo.
 */
export const CUOTA_CON_MOVIMIENTO: Prisma.FacturacionCuotaWhereInput = {
  OR: [
    { estado: ESTADOS_CUOTA.PAGADO },
    { comprobante: { not: null } },
    { comprobanteFiscal: { not: null } },
    { comprobanteFiscalAt: { not: null } },
    { iimpEmitidaAt: { not: null } },
    { divisiones: { some: {} } },
  ],
};
