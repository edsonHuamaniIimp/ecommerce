import type { CuotaEditableDTO, VersionCuotasDTO } from "@/types/dto/facturacion";

/** GET `/api/solicitudes/editar-cuotas?id=`: cronograma vigente de la solicitud, si se puede editar e historial. */
export interface EdicionCuotasSolicitudResponseDTO {
  solicitudId: string;
  /** Codigo de la moneda del contrato (USD | PEN). */
  moneda: string;
  total: number;
  /** Numero de la version vigente (1 = original, sin cambios). */
  versionVigente: number;
  editable: boolean;
  /** Por que no se puede editar, en lenguaje de usuario; null si es editable. */
  motivoNoEditable: string | null;
  /** Cada cuota es un porcentaje ENTERO del total (el SIE no acepta decimales en stands). */
  porcentajeEntero: boolean;
  /** El SIE solo confirma porcentajes enteros: con otros montos puede rechazar la solicitud de factura. */
  sieExigePorcentajeEntero: boolean;
  cuotas: CuotaEditableDTO[];
  /** Cambios hechos desde Solicitudes (sin adendas). */
  versiones: VersionCuotasDTO[];
  /** Que pasa con el contrato al guardar. */
  contrato: {
    regenera: boolean;
    firmado: boolean;
    subidoComoArchivo: boolean;
  };
  /** Ya esta en Facturacion sin movimientos: al guardar tambien se reemplazan sus cuotas (Mis pagos del cliente). */
  actualizaFacturacion: boolean;
}

/** POST `/api/solicitudes/editar-cuotas`: version que quedo vigente y efecto en el contrato. */
export interface EditarCuotasSolicitudResponseDTO {
  versionVigente: number;
  cambios: string[];
  contratoRegenerado: boolean;
  /** Habia un contrato firmado y paso al historial: se necesita una firma nueva. */
  requiereNuevaFirma: boolean;
  /** Tambien se reemplazaron las cuotas de Facturacion. */
  facturacionActualizada: boolean;
}
