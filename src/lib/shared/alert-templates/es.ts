import { REVISION_AREA_LABELS } from "@/lib/shared/constants";
import { conPunto, type AlertaClave, type AlertaDatosMap, type AlertaPlantilla } from "./tipos";

/** Plantillas de alerta en espanol (texto de la campana de notificaciones). */
export const PLANTILLAS_ALERTA_ES: { [K in AlertaClave]: (datos: AlertaDatosMap[K]) => AlertaPlantilla } = {
  "nueva-solicitud-revision": ({ stands }) => ({
    titulo: "Nueva solicitud para revision",
    mensaje: `Se ha creado una nueva solicitud de los stands ${stands}. Eres el primer revisor.`,
  }),
  "solicitud-multiple-cliente": ({ total, stands }) => ({
    titulo: "Solicitud multiple enviada",
    mensaje: `Se ha creado una solicitud multiple con ${total} stands (${stands}). Adjunta los documentos requeridos para continuar.`,
  }),
  "solicitud-multiple-admin": ({ total, stands }) => ({
    titulo: "Nueva solicitud multiple",
    mensaje: `Se ha recibido una solicitud multiple de ${total} stands (${stands}).`,
  }),
  "turno-revision": ({ area, stands }) => {
    const label = REVISION_AREA_LABELS[area as keyof typeof REVISION_AREA_LABELS] ?? area;
    return {
      titulo: `Turno de revision - ${label}`,
      mensaje: `El area de ${label} ya completo su revision de los stands ${stands}. Ahora es tu turno de revisar.`,
    };
  },
  "revision-completada": ({ stands }) => ({
    titulo: "Revision completada - todas las areas",
    mensaje: `Todas las areas han finalizado la revision de los stands ${stands}.`,
  }),
  "contrato-firmado-subido": ({ stands }) => ({
    titulo: "Contrato firmado subido",
    mensaje: `El cliente subio el contrato firmado de la solicitud ${stands}. Revisa los documentos para continuar con el flujo.`,
  }),
  "factura-anulada-rechazada": ({ cuota, documento }) => ({
    titulo: "Documento anulado o rechazado",
    mensaje: `El sistema de facturacion anulo o rechazo el documento '${documento}' de la cuota ${cuota}. Se reemitira; revisa la cuenta corriente del IIMP.`,
  }),
  "sgc-contrato-observado": ({ stands, empresa, autoRegenerado }) => ({
    titulo: "Contrato observado por el SGC",
    mensaje: autoRegenerado
      ? `El SGC observo el contrato de ${empresa ?? "la solicitud"} (stand ${stands}). Se regenero automaticamente; el cliente debe firmar la nueva version.`
      : `El SGC observo el contrato de ${empresa ?? "la solicitud"} (stand ${stands}). Revisa y regenera el contrato para que el cliente lo firme.`,
  }),
  "documentos-observados": ({ stands, total, documentos }) => ({
    titulo: "Documentos observados",
    mensaje: `El área revisora observó ${total} ${total === 1 ? "documento" : "documentos"} de la solicitud ${stands}.${documentos?.length ? ` Documentos: ${documentos.join("; ")}.` : ""} Sube las nuevas versiones y vuelve a solicitar la revisión.`,
  }),
  "sgc-rechazado": ({ stands, motivo }) => ({
    titulo: "Solicitud rechazada por el área legal",
    mensaje: `El área legal rechazó la solicitud ${stands}.${motivo ? ` Motivo: ${conPunto(motivo)}` : ""} Corrige lo indicado y vuelve a solicitar la revisión.`,
  }),
  "contrato-regenerado-representantes": ({ stands }) => ({
    titulo: "Contrato regenerado por cambio de representantes",
    mensaje: `Se actualizaron los representantes legales de tu empresa, por lo que el contrato de la solicitud ${stands} se regenero con los nuevos firmantes. Revisa la nueva version y firmala.`,
  }),
  "contrato-cuotas-actualizadas": ({ stands }) => ({
    titulo: "Contrato actualizado por cambio de cuotas",
    mensaje: `El IIMP actualizó las cuotas de pago de la solicitud ${stands} y generó un contrato nuevo. Revísalo y fírmalo en Mis solicitudes.`,
  }),
};
