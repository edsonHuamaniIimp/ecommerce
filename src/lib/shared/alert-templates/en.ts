import { conPunto, type AlertaClave, type AlertaDatosMap, type AlertaPlantilla } from "./tipos";

/** Etiquetas de area en ingles (mismas claves que `REVISION_AREAS`). */
const AREA_LABELS_EN: Record<string, string> = {
  asociado: "Associate",
  legal: "Legal",
};

/** Plantillas de alerta en ingles (campana de notificaciones). */
export const PLANTILLAS_ALERTA_EN: { [K in AlertaClave]: (datos: AlertaDatosMap[K]) => AlertaPlantilla } = {
  "nueva-solicitud-revision": ({ stands }) => ({
    titulo: "New request for review",
    mensaje: `A new request for stands ${stands} has been created. You are the first reviewer.`,
  }),
  "solicitud-multiple-cliente": ({ total, stands }) => ({
    titulo: "Multiple request submitted",
    mensaje: `A multiple request with ${total} stands (${stands}) has been created. Attach the required documents to continue.`,
  }),
  "solicitud-multiple-admin": ({ total, stands }) => ({
    titulo: "New multiple request",
    mensaje: `A multiple request for ${total} stands (${stands}) has been received.`,
  }),
  "turno-revision": ({ area, stands }) => {
    const label = AREA_LABELS_EN[area] ?? area;
    return {
      titulo: `Review turn - ${label}`,
      mensaje: `${label} has completed its review of stands ${stands}. It is now your turn to review.`,
    };
  },
  "revision-completada": ({ stands }) => ({
    titulo: "Review completed - all levels",
    mensaje: `All review levels have completed the review of stands ${stands}.`,
  }),
  "contrato-firmado-subido": ({ stands }) => ({
    titulo: "Signed contract uploaded",
    mensaje: `The client uploaded the signed contract for request ${stands}. Review the documents to continue the process.`,
  }),
  "factura-anulada-rechazada": ({ cuota, documento }) => ({
    titulo: "Document cancelled or rejected",
    mensaje: `The billing system cancelled or rejected document '${documento}' for installment ${cuota}. It will be reissued; check the IIMP account statement.`,
  }),
  "sgc-contrato-observado": ({ stands, empresa, autoRegenerado }) => ({
    titulo: "Contract observed by the SGC",
    mensaje: autoRegenerado
      ? `The SGC observed the contract of ${empresa ?? "the request"} (stand ${stands}). It was regenerated automatically; the client must sign the new version.`
      : `The SGC observed the contract of ${empresa ?? "the request"} (stand ${stands}). Review and regenerate the contract so the client can sign it.`,
  }),
  "documentos-observados": ({ stands, total, documentos }) => ({
    titulo: "Documents observed",
    mensaje: `The reviewing area observed ${total} ${total === 1 ? "document" : "documents"} of request ${stands}.${documentos?.length ? ` Documents: ${documentos.join("; ")}.` : ""} Upload the new versions and resubmit the request for review.`,
  }),
  "sgc-rechazado": ({ stands, motivo }) => ({
    titulo: "Request rejected by the legal area",
    mensaje: `The legal area rejected request ${stands}.${motivo ? ` Reason: ${conPunto(motivo)}` : ""} Correct what was indicated and request a new review.`,
  }),
  "contrato-regenerado-representantes": ({ stands }) => ({
    titulo: "Contract regenerated due to representative changes",
    mensaje: `Your company's legal representatives were updated, so the contract for request ${stands} was regenerated with the new signers. Review the new version and sign it.`,
  }),
  "contrato-cuotas-actualizadas": ({ stands }) => ({
    titulo: "Contract updated due to installment changes",
    mensaje: `The IIMP updated the payment installments for request ${stands} and generated a new contract. Review it and sign it in My requests.`,
  }),
};
