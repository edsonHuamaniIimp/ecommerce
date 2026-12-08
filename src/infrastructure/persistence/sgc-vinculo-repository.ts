import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { DomainError } from "@/domain/errors/domain-error";
import type { ISgcVinculoRepository } from "@/domain/ports/sgc-vinculo-repository";
import type { GuardarSgcVinculoData } from "@/domain/models/sgc-vinculo";
import { CUOTA_CON_MOVIMIENTO } from "@/infrastructure/persistence/facturacion-movimientos";
import { API_ERROR_CODES, ESTADOS_FACTURACION, SGC_VINCULO_MENSAJES, TIPOS_SOLICITUD } from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";

/** Codigo de Prisma para violacion de restriccion unica. */
const PRISMA_UNIQUE_VIOLATION = "P2002";

export class SgcVinculoPrismaRepository implements ISgcVinculoRepository {
  async idsAuspiciosPorDocumento(documento: string): Promise<string[]> {
    /* Misma normalizacion que `normalizarDocumentoEmpresa`: mayusculas, solo letras y numeros. */
    const filas = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT s.id
      FROM solicitud s
      WHERE s.tipo = ${TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO}
        AND s.flg_activo = true
        AND regexp_replace(upper(coalesce(s.datos_facturacion->>'numeroDocumento', '')), '[^A-Z0-9]', '', 'g') = ${documento}
      ORDER BY s.created_at DESC`);
    return filas.map((fila) => fila.id);
  }

  async solicitudPorContractId(contractId: string): Promise<string | null> {
    const fila = await prisma.solicitud.findUnique({ where: { sgcVinculoContractId: contractId }, select: { id: true } });
    return fila?.id ?? null;
  }

  async tieneMovimientosFacturacion(solicitudId: string): Promise<boolean> {
    const total = await prisma.facturacion.count({
      where: {
        solicitudId,
        flgActivo: true,
        OR: [{ estado: ESTADOS_FACTURACION.PAGADO }, { cuotas: { some: CUOTA_CON_MOVIMIENTO } }],
      },
    });
    return total > 0;
  }

  async guardar(solicitudId: string, data: GuardarSgcVinculoData): Promise<void> {
    try {
      await prisma.solicitud.update({
        where: { id: solicitudId },
        data: {
          sgcVinculoContractId: data.contractId,
          sgcVinculoCodigo: data.contractId ? data.codigo : null,
          sgcVinculoAt: dateUtils.now(),
          sgcVinculoPor: data.por,
          sgcVinculoAprobo: data.aproboRevision,
        },
      });
    } catch (err) {
      /* Carrera: otra llamada vinculo el mismo contractId a otra solicitud entre la validacion y el guardado. */
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === PRISMA_UNIQUE_VIOLATION) {
        throw new DomainError(SGC_VINCULO_MENSAJES.EXPEDIENTE_YA_VINCULADO, API_ERROR_CODES.CONFLICT, 409);
      }
      throw err;
    }
  }
}
