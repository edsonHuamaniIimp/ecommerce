import type { BloqueoCuotaEdicion, TipoDocumentoEdicionCuotas } from "@/lib/shared/constants";

/** Cuota de un cronograma guardado en el historial. */
export interface CuotaVersionDTO {
  numero: number;
  monto: number;
  fechaVencimiento: string | null;
  estado?: string;
}

/** Un cambio del cronograma: version reemplazada, version nueva, quien, cuando, por que y que cambio. */
export interface VersionCuotasDTO {
  id: string;
  /** Version reemplazada (1 = original). */
  version: number;
  /** Version que quedo vigente con el cambio. */
  versionNueva: number;
  cuotasAnteriores: CuotaVersionDTO[];
  cuotasNuevas: CuotaVersionDTO[];
  /** Adendas que sustentan el cambio. */
  documentos: Array<{ tipo: TipoDocumentoEdicionCuotas; nombre: string; url: string }>;
  total: number;
  motivo: string;
  createdBy: string | null;
  createdAt: string;
  /** Frases cortas de lo que cambio ("Cuota 2: vencimiento 2027-01-15 → 2027-02-15"). */
  cambios: string[];
}

/** Cuota vigente en el editor, con el motivo por el que esta fija (null = editable). */
export interface CuotaEditableDTO {
  numero: number;
  monto: number;
  fechaVencimiento: string | null;
  estado: string;
  bloqueo: BloqueoCuotaEdicion | null;
}

/** GET `/api/facturacion/editar-cuotas`: cronograma vigente, si se puede editar e historial de versiones. */
export interface EdicionCuotasResponseDTO {
  facturacionId: string;
  solicitudId: string;
  moneda: string;
  total: number;
  /** Numero de la version vigente (1 = original, sin cambios). */
  versionVigente: number;
  editable: boolean;
  /** Por que no se puede editar (registrada en el SIE, pagada, archivada); null si es editable. */
  motivoNoEditable: string | null;
  /** Stands regulares: cada cuota es un porcentaje ENTERO del total (el SIE no acepta decimales); auspicios: por monto. */
  porcentajeEntero: boolean;
  cuotas: CuotaEditableDTO[];
  versiones: VersionCuotasDTO[];
}

/** POST `/api/facturacion/editar-cuotas`: version que quedo vigente. */
export interface EditarCuotasResponseDTO {
  versionVigente: number;
  cambios: string[];
}
