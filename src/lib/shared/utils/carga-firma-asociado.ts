import {
  ESTADOS_FIRMA_CONTRATO,
  ESTADOS_SOLICITUD,
  MOTIVOS_CARGA_FIRMA_ASOCIADO,
  REVISION_AREAS,
  RESULTADOS_APROBACION,
  type MotivoCargaFirmaAsociado,
} from "@/lib/shared/constants";
import {
  contratoClientePendienteFirma,
  contratoFirmadoPendienteReemplazo,
  estadoFirmaContrato,
  type SolicitudDocumentosGate,
} from "@/lib/shared/utils/solicitud-documentos";
import { esSolicitudAdministrativa } from "@/lib/shared/utils/tipo-solicitud";

/** Datos minimos de la solicitud para decidir si el Asociado puede cargar el contrato firmado. */
export type SolicitudCargaFirmaAsociadoLike = Omit<SolicitudDocumentosGate, "revisiones"> & {
  tipo?: string | null;
  flgActivo?: boolean | null;
  revisiones: Array<{ area: string; estado: string }>;
  /** Vinculo manual con un expediente ya trabajado en el SGC. */
  sgcVinculo?: unknown;
};

/** Datos minimos para saber si la solicitud sigue en manos del Asociado. */
export type SolicitudVentanaAsociadoLike = Pick<
  SolicitudCargaFirmaAsociadoLike,
  "estadoSolicitud" | "flgActivo" | "revisiones" | "sgcEstadoEnvio" | "sgcVinculo" | "sgcLifecycleStatus" | "sgcDocumentosEnviados"
>;

/**
 * Solicitud regular: por que ya NO esta en manos del Asociado (dada de baja, rechazada, aprobada o en el SGC).
 * La comparten la carga del contrato firmado y la edicion de cuotas. `null` = sigue pendiente del Asociado.
 */
export function motivoFueraDeVentanaAsociado(
  s: SolicitudVentanaAsociadoLike,
): Exclude<MotivoCargaFirmaAsociado, typeof MOTIVOS_CARGA_FIRMA_ASOCIADO.SIN_CONTRATO> | null {
  if (s.flgActivo === false) return MOTIVOS_CARGA_FIRMA_ASOCIADO.DADA_DE_BAJA;
  if (s.estadoSolicitud === ESTADOS_SOLICITUD.RECHAZADO) return MOTIVOS_CARGA_FIRMA_ASOCIADO.RECHAZADA;
  const asociado = s.revisiones.find((r) => r.area === REVISION_AREAS.ASOCIADO);
  if (asociado?.estado === RESULTADOS_APROBACION.APROBADO) return MOTIVOS_CARGA_FIRMA_ASOCIADO.APROBADA_ASOCIADO;
  if (
    s.sgcEstadoEnvio !== null ||
    Boolean(s.sgcVinculo) ||
    Boolean(s.sgcLifecycleStatus) ||
    s.sgcDocumentosEnviados
  ) {
    return MOTIVOS_CARGA_FIRMA_ASOCIADO.EN_SGC;
  }
  return null;
}

/**
 * Solicitud regular: por que el Asociado NO puede cargar el contrato firmado (solo cliente o cliente + Gerencia).
 * Al aprobar el Asociado se crea el expediente y se envia al SGC, por eso la carga solo existe antes de esa
 * aprobacion y mientras la solicitud no este en el SGC. `null` = puede cargarlo.
 */
export function motivoNoCargaFirmaAsociadoRegular(s: SolicitudCargaFirmaAsociadoLike): MotivoCargaFirmaAsociado | null {
  const fueraDeVentana = motivoFueraDeVentanaAsociado(s);
  if (fueraDeVentana) return fueraDeVentana;
  if (estadoFirmaContrato(s.docsAdjuntos) === ESTADOS_FIRMA_CONTRATO.SIN_CONTRATO) {
    return MOTIVOS_CARGA_FIRMA_ASOCIADO.SIN_CONTRATO;
  }
  return null;
}

/**
 * Regla unica (cliente y servidor) de la ventana de carga del contrato firmado por el Asociado:
 *  - Reserva administrativa (pabellon / stands y auspicios): firma inicial pendiente o firmado observado.
 *  - Solicitud regular: antes de la aprobacion del Asociado y fuera del SGC.
 */
export function puedeAsociadoCargarContratoFirmado(s: SolicitudCargaFirmaAsociadoLike): boolean {
  if (esSolicitudAdministrativa(s.tipo)) {
    return contratoClientePendienteFirma(s) || contratoFirmadoPendienteReemplazo(s);
  }
  return motivoNoCargaFirmaAsociadoRegular(s) === null;
}
