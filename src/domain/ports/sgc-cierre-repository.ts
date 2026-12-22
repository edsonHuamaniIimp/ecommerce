import type { SgcCierreEntity } from "@/domain/models/sgc";
import type { EstadoCierreSgc } from "@/lib/shared/constants";

export interface CrearSgcCierreData {
  sgcExpedienteId: string;
  documentoUrl: string;
  nombre: string;
  sha256: string;
  sizeBytes: number;
  solicitadoPor: string;
}

export interface ActualizarSgcCierreData {
  versionId?: string;
  estado?: EstadoCierreSgc;
  ultimoError?: string | null;
}

export interface CompletarSgcCierreData {
  solicitudId: string;
  /** Titular de la solicitud: el contrato firmado queda como suyo. */
  userId: string | null;
  cerradoAt: Date;
}

/** Intentos de cierre del expediente del SGC con el contrato firmado (`sgc_cierre_forzado`). */
export interface ISgcCierreRepository {
  crear(data: CrearSgcCierreData): Promise<SgcCierreEntity>;
  actualizar(id: string, data: ActualizarSgcCierreData): Promise<void>;
  /** Intento que subio esa version al SGC. */
  buscarPorVersion(versionId: string): Promise<SgcCierreEntity | null>;
  /**
   * Marca el intento como cerrado y deja su PDF como contrato firmado vigente de la solicitud, todo o nada.
   * `false` = otra peticion ya lo habia completado (no duplica el documento).
   */
  completar(cierre: SgcCierreEntity, data: CompletarSgcCierreData): Promise<boolean>;
}
