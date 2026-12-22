import type { SgcCierreForzado } from "@prisma/client";
import type { SgcCierreEntity } from "@/domain/models/sgc";
import type {
  ActualizarSgcCierreData,
  CompletarSgcCierreData,
  CrearSgcCierreData,
  ISgcCierreRepository,
} from "@/domain/ports/sgc-cierre-repository";
import { prisma } from "@/lib/server/db";
import {
  ESTADOS_CIERRE_SGC,
  ESTADOS_DOCUMENTO_SOLICITUD,
  ORIGENES_DOCUMENTO,
  TIPOS_DOCUMENTO_SOLICITUD,
  type EstadoCierreSgc,
} from "@/lib/shared/constants";

function mapCierre(row: SgcCierreForzado): SgcCierreEntity {
  return {
    id: row.id,
    sgcExpedienteId: row.sgcExpedienteId,
    documentoUrl: row.documentoUrl,
    nombre: row.nombre,
    sha256: row.sha256,
    sizeBytes: row.sizeBytes,
    versionId: row.versionId,
    estado: row.estado as EstadoCierreSgc,
    solicitadoPor: row.solicitadoPor,
    ultimoError: row.ultimoError,
    cerradoAt: row.cerradoAt,
    createdAt: row.createdAt,
  };
}

export class SgcCierrePrismaRepository implements ISgcCierreRepository {
  async crear(data: CrearSgcCierreData): Promise<SgcCierreEntity> {
    return mapCierre(await prisma.sgcCierreForzado.create({ data }));
  }

  async actualizar(id: string, data: ActualizarSgcCierreData): Promise<void> {
    /* Un cierre completado no vuelve atras (respuesta tardia de otra peticion). */
    await prisma.sgcCierreForzado.updateMany({ where: { id, estado: { not: ESTADOS_CIERRE_SGC.CERRADO } }, data });
  }

  async buscarPorVersion(versionId: string): Promise<SgcCierreEntity | null> {
    const row = await prisma.sgcCierreForzado.findUnique({ where: { versionId } });
    return row ? mapCierre(row) : null;
  }

  async completar(cierre: SgcCierreEntity, data: CompletarSgcCierreData): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.sgcCierreForzado.updateMany({
        where: { id: cierre.id, estado: { not: ESTADOS_CIERRE_SGC.CERRADO } },
        data: { estado: ESTADOS_CIERRE_SGC.CERRADO, cerradoAt: data.cerradoAt, ultimoError: null },
      });
      if (count === 0) return false;

      await tx.solicitudDocumento.updateMany({
        where: {
          solicitudId: data.solicitudId,
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          flgActivo: true,
        },
        data: { estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO },
      });
      await tx.solicitudDocumento.create({
        data: {
          solicitudId: data.solicitudId,
          url: cierre.documentoUrl,
          nombre: cierre.nombre,
          uploadedBy: cierre.solicitadoPor,
          userId: data.userId,
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
          origen: ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO,
          sha256: cierre.sha256,
        },
      });
      return true;
    });
  }
}
