import type { DdEtapaEnvio } from "@/lib/shared/constants";

/** Datos base de una notificacion de debida diligencia. */
export interface DdNotificacionBase {
  to: string;
  codigo: string;
  razonSocial: string;
}

export interface DdNotificacionRecibida extends DdNotificacionBase {
  etapa: DdEtapaEnvio;
}

export interface DdNotificacionObservada extends DdNotificacionBase {
  observaciones: string[];
  /** Legal indico "Requiere DD reforzada": el cliente responde (sin plazo). */
  legal?: boolean;
}

export interface DdNotificacionAprobada extends DdNotificacionBase {
  fechaVencimiento: Date | null;
}

export interface DdNotificacionRechazada extends DdNotificacionBase {
  motivo: string | null;
}

/** Vinculos derivados a Comunicaciones en una sola accion, agrupados por expediente. */
export interface DdNotificacionComunicaciones {
  derivadoPor: string;
  expedientes: {
    codigo: string;
    razonSocial: string;
    vinculos: { nombre: string; tipo: string | null }[];
  }[];
}

/** Comunicaciones cerro todos los vinculos que SIG derivo de un expediente. */
export interface DdNotificacionReputacionCompleta {
  codigo: string;
  razonSocial: string;
  /** Quien cerro el ultimo vinculo. */
  revisor: string;
  vinculos: { nombre: string; tipo: string | null; resultado: string }[];
  /** Ruta de la DD en la matriz. */
  ruta: string;
}

/** Legal termino su etapa: devolvio la DD a SIG o Gerencia la cerro NO APTO. */
export interface DdNotificacionLegalResuelto {
  codigo: string;
  razonSocial: string;
  decision: string;
  motivo: string | null;
  gerencia: boolean;
  noApto: boolean;
  revisor: string;
  ruta: string;
}

/** Puerto de notificaciones del modulo (correo + campana interna). */
export interface IDebidaDiligenciaNotificacionPort {
  expedienteRecibido(datos: DdNotificacionRecibida): Promise<void>;
  expedienteObservado(datos: DdNotificacionObservada): Promise<void>;
  expedienteAprobado(datos: DdNotificacionAprobada): Promise<void>;
  expedienteRechazado(datos: DdNotificacionRechazada): Promise<void>;
  notificarLogistica(email: string, mensaje: string, url: string): Promise<void>;
  /** Alerta + correo a quienes tienen permiso de Legal; `reenvio` = el cliente respondio a "Requiere DD reforzada" (`motivo` = su respuesta). */
  notificarLegal(datos: {
    codigo: string;
    razonSocial: string;
    motivo: string | null;
    reenvio?: boolean;
  }): Promise<void>;
  /** Un solo aviso (correo + campana) a Comunicaciones por cada derivacion de SIG, aunque incluya varios expedientes. */
  notificarComunicaciones(datos: DdNotificacionComunicaciones): Promise<void>;
  /** Un aviso (correo + campana) a SIG cuando Comunicaciones cierra el ultimo vinculo pendiente de la DD. */
  notificarReputacionCompleta(datos: DdNotificacionReputacionCompleta): Promise<void>;
  /** Un aviso (correo + campana) a SIG cuando Legal devuelve la DD o Gerencia la cierra NO APTO. */
  notificarLegalResuelto(datos: DdNotificacionLegalResuelto): Promise<void>;
  /** Avisa a los usuarios con acceso a la matriz que el cliente reenvió la documentación. */
  notificarReenvioLogistica(datos: {
    codigo: string;
    razonSocial: string;
    observacionesRespondidas: number;
  }): Promise<void>;
}
