import type { DdEtapaEnvio } from "@/lib/shared/constants";

/** Contrato de las plantillas de correo: un tipo por plantilla y sus datos. */

export interface PlantillaEmail {
  subject: string;
  html: string;
}

export interface DatosPlantilla {
  /** Codigo de verificacion del registro de exhibidor. */
  "codigo-registro": { codigo: string; nombre: string };
  /** Restablecimiento de contrasena. */
  "reset-password": { nombre?: string | null; url: string; minutos: number };
  /** Verificacion del correo elegido para notificaciones. */
  "notificacion-verificacion": { codigo: string; email: string; minutos: number };
  /** Credenciales del Portal del Cliente (cuenta creada por backoffice). */
  "credenciales-empresa": {
    razonSocial: string;
    nombreContacto: string | null;
    email: string;
    passwordTemporal: string;
  };
  /**
   * Aviso de seguridad: el backoffice cambio el correo de acceso de la cuenta del Portal.
   * Se envia al correo anterior y al nuevo (`destino` indica a cual).
   */
  "cambio-correo-acceso": {
    razonSocial: string;
    emailAnterior: string;
    emailNuevo: string;
    destino: "anterior" | "nuevo";
  };
  /** Notificacion a RR.HH. por una solicitud de cuenta de exhibidor. */
  "notificacion-solicitud-cuenta": {
    email: string;
    nombre: string;
    apellidos: string;
    razonSocial: string;
    ruc?: string | null;
    telefono?: string | null;
    cargo?: string | null;
    mensaje?: string | null;
  };
  /** Invitacion al exhibidor aprobado para crear su contrasena. */
  "invitacion-cuenta": { nombre: string; razonSocial: string; token: string };
  /** Aviso de solicitud de cuenta rechazada. */
  "rechazo-cuenta": { nombre: string; razonSocial: string; motivo: string };
  /** Confirmacion de reserva al cliente (simple o multiple). */
  "reserva-confirmacion": {
    standCodes: string;
    razonSocial: string;
    documento: string;
    esMultiple?: boolean;
    solicitudId?: string;
  };
  /** Alerta al administrador por una nueva solicitud de reserva. */
  "reserva-admin": {
    standCodes: string;
    razonSocial: string;
    documento: string;
    emailCliente: string;
    solicitudId?: string;
  };
  /** Resultado de revision por areas (automatico o mensaje libre del admin). */
  "revision-resultado": {
    standCode: string;
    empresa: string;
    nombre: string;
    email: string;
    gessStandId: string;
    modo: "automatico" | "personalizado";
    mensaje?: string;
    revisiones: { area: string; estado: string; comentario: string | null }[];
  };
  /** Aviso al cliente de que Facturacion adjunto el comprobante fiscal de su pago. */
  "comprobante-pago": {
    standCode: string;
    /** "boleta" | "factura" (ver TIPOS_COMPROBANTE). */
    tipo: string;
    numero: string;
  };
  /** Recordatorio: la empresa tiene pagos pendientes y aun no registro su solicitud de factura. */
  "facturacion-recordatorio-solicitud": {
    razonSocial: string;
    standCodes: string;
  };
  /** Recordatorio: la empresa declaro requisitos pero faltan documentos en su cuenta corriente. */
  "facturacion-recordatorio-documentos": {
    razonSocial: string;
    standCodes: string;
    faltantes: string[];
  };
  /** Aviso: la solicitud se envio sin requisitos y el cliente debe completarlos. */
  "facturacion-completar-requisitos": {
    razonSocial: string;
    standCodes: string;
  };
  /** Aviso: la factura de una cuota ya fue emitida y esta disponible en el portal. */
  "facturacion-factura-disponible": {
    razonSocial: string;
    standCodes: string;
    numero: string;
    fechaEmision?: string | null;
  };
  /** Debida Diligencia: expediente enviado (primer envio = documentacion recibida; subsanacion = en revision o en Legal). */
  "dd-recibida": { codigo: string; razonSocial: string; etapa?: DdEtapaEnvio };
  /** Debida Diligencia: expediente observado (SIG) o "Requiere DD reforzada" (`legal`: el cliente responde a Legal). */
  "dd-observada": { codigo: string; razonSocial: string; observaciones: string[]; legal?: boolean };
  /** Debida Diligencia: expediente aprobado. */
  "dd-aprobada": { codigo: string; razonSocial: string; fechaVencimiento: string };
  /** Debida Diligencia: expediente rechazado. */
  "dd-rechazada": { codigo: string; razonSocial: string; motivo: string };
  /** Debida Diligencia: derivado a revision legal o, con `respuestaCliente`, el cliente respondio a Legal (`motivo` = respuesta). */
  "dd-legal-revision": { codigo: string; razonSocial: string; motivo: string; respuestaCliente?: boolean };
  /** Debida Diligencia: SIG derivo vinculos a Comunicaciones (un correo por accion, agrupado por expediente). */
  "dd-comunicaciones-derivacion": {
    derivadoPor: string;
    expedientes: { codigo: string; razonSocial: string; vinculos: { nombre: string; tipo: string | null }[] }[];
  };
  /** Debida Diligencia: cliente reenvio documentos observados (aviso interno). */
  "dd-subsanada": { codigo: string; razonSocial: string; observacionesRespondidas: number };
  /** Debida Diligencia: Comunicaciones cerro todos los vinculos derivados de la DD (aviso a SIG). */
  "dd-reputacion-completa": {
    codigo: string;
    razonSocial: string;
    revisor: string;
    /** `resultado`: etiqueta del resultado de Comunicaciones. */
    vinculos: { nombre: string; tipo: string | null; resultado: string }[];
    /** Ruta de la DD en la matriz. */
    ruta: string;
  };
  /** Debida Diligencia: Legal devolvio la DD a SIG o Gerencia la cerro NO APTO (aviso a SIG). */
  "dd-legal-resuelta": {
    codigo: string;
    razonSocial: string;
    /** Etiqueta de la decision (No requiere DD reforzada, Conforme, NO APTO). */
    decision: string;
    motivo: string;
    gerencia: boolean;
    noApto: boolean;
    revisor: string;
    ruta: string;
  };
  /** Solicitud de reserva observada: el cliente debe reemplazar documentos y reenviar. */
  "documentos-observados": {
    standCodes: string;
    documentos: string[];
    justificacion: string;
    url: string;
  };
  /** Aviso interno al Asociado cuando el SGC observa el contrato. */
  "sgc-contrato-observado": {
    standCode: string;
    empresa: string;
    motivo: string;
    autoRegenerado: boolean;
    url: string;
  };
}

export type PlantillaEmailKind = keyof DatosPlantilla;

/** Constructor de una plantilla (recibe solo los datos de su tipo). */
export type ConstructorPlantilla<K extends PlantillaEmailKind> = (datos: DatosPlantilla[K]) => PlantillaEmail;

/** Paquete completo de plantillas de un idioma. */
export type PlantillasEmail = { [K in PlantillaEmailKind]: ConstructorPlantilla<K> };
