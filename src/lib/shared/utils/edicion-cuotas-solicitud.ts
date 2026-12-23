import {
  CUOTAS_PORCENTAJE_TOTAL,
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_PAGO_SOLICITUD,
  ESTADOS_SOLICITUD,
  MOTIVOS_EDICION_CUOTAS_SOLICITUD,
  ORIGENES_DOCUMENTO,
  PERMISSIONS,
  TIPOS_DOCUMENTO_SOLICITUD,
  type MotivoEdicionCuotasSolicitud,
} from "@/lib/shared/constants";
import { motivoFueraDeVentanaAsociado, type SolicitudVentanaAsociadoLike } from "@/lib/shared/utils/carga-firma-asociado";
import { planCuotasConFechas } from "@/lib/shared/utils/cuotas";
import { porcentajesDeMontos, type CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";
import { redondear2 } from "@/lib/shared/utils/importes";
import { esPabellonInternacional, esSolicitudAdministrativa } from "@/lib/shared/utils/tipo-solicitud";

/** Datos minimos de la solicitud para decidir si sus cuotas se cambian desde Solicitudes. */
export type SolicitudEdicionCuotasLike = SolicitudVentanaAsociadoLike & {
  tipo?: string | null;
  tieneFacturacion: boolean;
  estadoPago?: string | null;
  planCuotas?: { cuotas?: unknown[] | null } | null;
  /**
   * La facturacion activa ya tiene movimientos: factura solicitada (tambien programada o intentada), emitida o anulada,
   * pago o voucher, registro en el SIE, facturacion cerrada o mas de una activa. `undefined` = no se sabe (se trata
   * como con movimiento).
   */
  facturacionConMovimiento?: boolean;
};

/** Ya paso a Facturacion (con cobranza creada o con estado de pago). */
export function solicitudEnFacturacion(s: SolicitudEdicionCuotasLike): boolean {
  return (
    s.tieneFacturacion ||
    Boolean(s.estadoPago) ||
    s.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE_PAGO ||
    s.estadoSolicitud === ESTADOS_SOLICITUD.PAGADO
  );
}

/**
 * En Facturacion pero sin ningun movimiento (ni factura solicitada o emitida, ni pago): sus cuotas aun se cambian
 * desde Solicitudes, y el cambio tambien reemplaza las cuotas de Facturacion.
 */
export function facturacionSinMovimiento(s: SolicitudEdicionCuotasLike): boolean {
  return (
    s.tieneFacturacion &&
    s.facturacionConMovimiento === false &&
    s.estadoPago !== ESTADOS_PAGO_SOLICITUD.PAGADO &&
    s.estadoSolicitud !== ESTADOS_SOLICITUD.PAGADO
  );
}

/**
 * Regla unica (cliente y servidor): por que las cuotas de la solicitud NO se cambian desde Solicitudes; `null` = se
 * pueden cambiar. Solicitudes regulares, antes de que apruebe el Asociado y fuera del SGC. Si ya estan en
 * Facturacion (tambien la anticipada), solo mientras ninguna cuota tenga factura solicitada o emitida, pago o voucher;
 * despues se cambian alli, con adenda. Los pabellones internacionales nacen en Facturacion y siguen la misma regla; si
 * no estan alli, se usa "Editar reserva", igual que stands y auspicios.
 */
export function motivoNoEditarCuotasSolicitud(s: SolicitudEdicionCuotasLike): MotivoEdicionCuotasSolicitud | null {
  const pabellonEnFacturacion = esPabellonInternacional(s.tipo) && s.tieneFacturacion;
  if (esSolicitudAdministrativa(s.tipo) && !pabellonEnFacturacion) return MOTIVOS_EDICION_CUOTAS_SOLICITUD.NO_REGULAR;
  const fueraDeVentana = motivoFueraDeVentanaAsociado(s);
  if (
    fueraDeVentana === MOTIVOS_EDICION_CUOTAS_SOLICITUD.DADA_DE_BAJA ||
    fueraDeVentana === MOTIVOS_EDICION_CUOTAS_SOLICITUD.RECHAZADA
  ) {
    return fueraDeVentana;
  }
  if (solicitudEnFacturacion(s) && !facturacionSinMovimiento(s)) return MOTIVOS_EDICION_CUOTAS_SOLICITUD.EN_FACTURACION;
  if (fueraDeVentana) return fueraDeVentana;
  if (!s.planCuotas?.cuotas?.length) return MOTIVOS_EDICION_CUOTAS_SOLICITUD.SIN_CRONOGRAMA;
  return null;
}

/** El total de Facturacion y el del plan de la solicitud no coinciden: el cronograma no se toca desde Solicitudes. */
export function mensajeTotalFacturacionDistinto(totalFacturacion: number, totalSolicitud: number): string {
  return `El total de Facturación (${totalFacturacion.toFixed(2)}) no coincide con el de la solicitud (${totalSolicitud.toFixed(2)}): cambia las cuotas desde Facturación.`;
}

/** Quien cambia las cuotas desde Solicitudes: el administrador y el revisor Asociado (igual que la carga del contrato firmado). */
export function puedeEditarCuotasSolicitud(permisos: readonly string[]): boolean {
  return (
    permisos.includes(PERMISSIONS.ADMIN_FULL) ||
    permisos.includes(PERMISSIONS.SOLICITUDES_UPLOAD) ||
    permisos.includes(PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO)
  );
}

interface DocumentoContratoLike {
  categoria?: string | null;
  userId?: string | null;
  estado?: string | null;
  origen?: string | null;
}

/** Que pasa con los documentos de la solicitud al cambiar sus cuotas. */
export interface EfectoContratoEdicionCuotas {
  /** Hay contrato (o firma) que quedaria con las cuotas anteriores: se genera uno nuevo. */
  regenera: boolean;
  /** Hay un contrato firmado vigente que pasa al historial: se necesita una firma nueva. */
  firmado: boolean;
  /** El contrato vigente se subio como archivo (no salio de la plantilla): se pierde lo editado a mano. */
  subidoComoArchivo: boolean;
}

/** Efecto sobre el contrato y su firma de cambiar las cuotas, segun los documentos vigentes. */
export function efectoContratoEdicionCuotas(docs: DocumentoContratoLike[] | null | undefined): EfectoContratoEdicionCuotas {
  const vigentes = (docs ?? []).filter((d) => !d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO);
  const contratos = vigentes.filter((d) => d.userId === null && (d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO || !d.categoria));
  const firmado = vigentes.some((d) => d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO);
  return {
    regenera: contratos.length > 0 || firmado,
    firmado,
    subidoComoArchivo: contratos.some((d) => d.origen !== ORIGENES_DOCUMENTO.GENERADO),
  };
}

/**
 * Porcentajes del cronograma nuevo (el contrato y el SIE trabajan con porcentajes). Una cuota que no cambio de monto
 * conserva su porcentaje guardado; las demas son enteras y la ultima recibe lo que falta para 100.
 */
export function porcentajesCronogramaSolicitud(
  vigentes: Array<Pick<CuotaCronograma, "numero" | "monto"> & { porcentaje: number }>,
  nuevas: CuotaCronograma[],
  total: number,
): number[] {
  if (total <= 0) return nuevas.map(() => 0);
  const porcentajes = nuevas.map((nueva) => {
    const vigente = vigentes.find((v) => v.numero === nueva.numero);
    if (vigente && Math.abs(vigente.monto - nueva.monto) < 0.005) return vigente.porcentaje;
    return Math.round((nueva.monto / total) * CUOTAS_PORCENTAJE_TOTAL);
  });
  const ultimo = porcentajes.length - 1;
  porcentajes[ultimo] = redondear2(CUOTAS_PORCENTAJE_TOTAL - porcentajes.slice(0, ultimo).reduce((s, p) => s + p, 0));
  return porcentajes;
}

/** Cuota del cronograma nuevo como la recibe el generador del contrato. */
export interface CuotaNuevaContrato {
  porcentaje: number;
  fechaVencimiento: string;
  /** Monto con IGV exacto: solo si ningun porcentaje de 2 decimales da ese monto (pabellones). */
  montoConIgv?: number;
}

/**
 * Cronograma nuevo para generar el contrato. Regulares: porcentajes enteros. Pabellones: el monto tecleado se respeta al
 * centimo; si sale de un porcentaje el plan sigue por porcentaje (el entero es el que acepta el SIE) y, si no, por monto.
 */
export function cuotasNuevasParaContrato(params: {
  tipo: string | null | undefined;
  vigentes: Array<Pick<CuotaCronograma, "numero" | "monto"> & { porcentaje: number }>;
  nuevas: CuotaCronograma[];
  total: number;
}): CuotaNuevaContrato[] {
  const { tipo, vigentes, nuevas, total } = params;
  const fechas = nuevas.map((c) => c.fechaVencimiento ?? "");
  if (!esPabellonInternacional(tipo)) {
    const enteros = porcentajesCronogramaSolicitud(vigentes, nuevas, total);
    return nuevas.map((_, i) => ({ porcentaje: enteros[i] ?? 0, fechaVencimiento: fechas[i] ?? "" }));
  }
  const porcentajes = porcentajesDeMontos(nuevas.map((c) => c.monto), total);
  const calculadas = planCuotasConFechas(total, porcentajes, fechas);
  const salenDelPorcentaje = nuevas.every((c, i) => Math.abs((calculadas[i]?.monto ?? 0) - c.monto) < 0.005);
  return nuevas.map((c, i) => ({
    porcentaje: porcentajes[i] ?? 0,
    fechaVencimiento: fechas[i] ?? "",
    ...(salenDelPorcentaje ? {} : { montoConIgv: c.monto }),
  }));
}
