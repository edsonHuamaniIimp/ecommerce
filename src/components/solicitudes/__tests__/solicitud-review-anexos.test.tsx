import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ANEXO_ASOCIADO_TEXTOS,
  ANEXOS_CLIENTE_TEXTOS,
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_SOLICITUD,
  ORIGENES_DOCUMENTO,
  PERMISSIONS,
  RESULTADOS_APROBACION,
  REVISION_AREAS,
  SGC_ESTADO_ENVIO,
  SGC_LIFECYCLE_STATUSES,
  TIPOS_DOCUMENTO_SOLICITUD,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";
import type { SolicitudDTO } from "@/types/dto/solicitudes/solicitudes-response.dto";

vi.mock("@/hooks/use-sesion", () => ({ useSesion: () => ({ session: null, cargando: false }) }));
vi.mock("@/hooks/use-maestra-labels", () => ({ useMaestraLabels: (_t: string, _i: unknown, labels: unknown) => labels }));

import { SolicitudReview } from "../solicitud-review";

const documento = (id: string, extra: Partial<SolicitudDTO["docsAdjuntos"][number]> = {}): SolicitudDTO["docsAdjuntos"][number] => ({
  id,
  url: `/uploads/${id}.pdf`,
  nombre: `${id}.pdf`,
  userId: "cliente-1",
  uploadedBy: "contacto@empresademo.pe",
  categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
  requisito: null,
  origen: null,
  estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
  createdAt: "2026-12-20T10:00:00.000Z",
  ...extra,
});

function solicitud(asociado: string, extra: Partial<SolicitudDTO> = {}): SolicitudDTO {
  const revision = {
    id: "rev-1", solicitudId: "sol-1", area: REVISION_AREAS.ASOCIADO, estado: asociado, comentario: null,
    createdBy: null, updatedBy: null, createdAt: "2026-12-20T10:00:00.000Z", updatedAt: "2026-12-20T10:00:00.000Z",
  };
  return {
    id: "sol-1", tipo: null, standCode: "E-90", standCodes: ["E-90"], standsDetalle: [], empresa: "EMPRESA DEMO S.A.C.",
    userId: "cliente-1", moneda: "USD", precio: 100, estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE, estadoPago: null, flgActivo: true,
    documentos: [], imagenes: [], documentosCategorias: {}, reevaluaciones: [], revisiones: [revision], revisionAsociado: revision,
    revisionLegal: null, docsAdminCount: 0, clienteDocsAdjuntosCount: 0, docsAdjuntosCount: 0, docsAdjuntos: [],
    sgcEnabled: true, sgcEstadoEnvio: null, sgcLifecycleStatus: null, sgcStage: null, sgcDocumentosEnviados: false,
    sgcObservaciones: [], sgcVinculo: null, tieneFacturacion: false, createdAt: "2026-12-20T10:00:00.000Z",
    ...extra,
  } as unknown as SolicitudDTO;
}

const dibujar = (row: SolicitudDTO, permisos: string[]) =>
  renderToStaticMarkup(
    createElement(SolicitudReview, { row, userPermissions: permisos, onSaved: () => undefined, onClose: () => undefined }),
  );

const ASOCIADO = [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO];
const adicionales = [
  documento("poder-especial"),
  documento("carta", { origen: ORIGENES_DOCUMENTO.SUBIDO_ASOCIADO, uploadedBy: "asociado@iimp.org.pe" }),
];

describe("Revisar: documentos adicionales del Asociado", () => {
  it("regular pendiente: ofrece el mismo boton que Pabellones", () => {
    expect(dibujar(solicitud(RESULTADOS_APROBACION.PENDIENTE), ASOCIADO)).toContain(ANEXO_ASOCIADO_TEXTOS.ACCION_VACIO);
    expect(dibujar(solicitud(RESULTADOS_APROBACION.PENDIENTE, { docsAdjuntos: adicionales }), ASOCIADO)).toContain(ANEXO_ASOCIADO_TEXTOS.ACCION);
    expect(
      dibujar(solicitud(RESULTADOS_APROBACION.PENDIENTE, { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA, docsAdjuntos: adicionales }), ASOCIADO),
    ).toContain(ANEXO_ASOCIADO_TEXTOS.ACCION);
  });

  it("regular ya aprobada por el Asociado: no lo ofrece en su paso", () => {
    const html = dibujar(solicitud(RESULTADOS_APROBACION.APROBADO, { docsAdjuntos: adicionales }), ASOCIADO);
    expect(html).not.toContain(ANEXO_ASOCIADO_TEXTOS.ACCION);
  });

  it("aprobada con el contrato firmado por cliente y Gerencia (sin SGC): lo ofrece y se puede quitar", () => {
    const html = dibujar(
      solicitud(RESULTADOS_APROBACION.APROBADO, {
        estadoSolicitud: ESTADOS_SOLICITUD.APROBADO,
        sgcEstadoEnvio: SGC_ESTADO_ENVIO.PENDIENTE,
        sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE,
        sgcAprobadoSinEnvio: true,
        docsAdjuntos: adicionales,
      }),
      ASOCIADO,
    );
    expect(html).toContain(ANEXO_ASOCIADO_TEXTOS.ACCION);
    expect(html).toContain(ANEXO_ASOCIADO_TEXTOS.AYUDA_APROBADA_SIN_SGC);
    expect(html).toContain(`${ANEXO_ASOCIADO_TEXTOS.QUITAR} carta.pdf`);
  });

  it("aprobada de verdad por el SGC: no lo ofrece ni deja quitar", () => {
    const html = dibujar(
      solicitud(RESULTADOS_APROBACION.APROBADO, {
        estadoSolicitud: ESTADOS_SOLICITUD.APROBADO,
        sgcEstadoEnvio: SGC_ESTADO_ENVIO.CREADO,
        sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED,
        sgcAprobadoSinEnvio: false,
        docsAdjuntos: adicionales,
      }),
      ASOCIADO,
    );
    expect(html).not.toContain(ANEXO_ASOCIADO_TEXTOS.ACCION);
    expect(html).not.toContain(`${ANEXO_ASOCIADO_TEXTOS.QUITAR} carta.pdf`);
  });

  it("sin permiso de Asociado no aparece", () => {
    expect(dibujar(solicitud(RESULTADOS_APROBACION.PENDIENTE), [PERMISSIONS.SOLICITUDES_REVIEW_LEGAL])).not.toContain(ANEXO_ASOCIADO_TEXTOS.ACCION_VACIO);
  });

  it("cada adicional tiene su fila y solo se quita el que subio el Asociado", () => {
    const html = dibujar(solicitud(RESULTADOS_APROBACION.PENDIENTE, { docsAdjuntos: adicionales }), ASOCIADO);
    expect(html).not.toContain("versiones anteriores");
    expect(html).toContain("2 documento(s)");
    expect(html).toContain("Subido por el Asociado (asociado@iimp.org.pe)");
    expect(html).toContain(`${ANEXO_ASOCIADO_TEXTOS.QUITAR} carta.pdf`);
    expect(html).not.toContain(`${ANEXO_ASOCIADO_TEXTOS.QUITAR} poder-especial.pdf`);
  });
});

describe("Revisar: el cliente elimino todos sus documentos (caso INDUSTRIAL AND MINING #CD95C6E3)", () => {
  it("regular pendiente sin documentos: sigue el boton Enviar contrato y avisa lo que falta", () => {
    const html = dibujar(solicitud(RESULTADOS_APROBACION.PENDIENTE), ASOCIADO);
    expect(html).toContain("Documentos adjuntos");
    expect(html).toContain("Enviar contrato");
    expect(html).toContain(ANEXOS_CLIENTE_TEXTOS.REVISAR_VACIO);
    expect(html).toContain(ANEXOS_CLIENTE_TEXTOS.REVISAR_FALTAN);
    expect(html).toContain("DNI o Pasaporte del Representante Legal");
  });

  it("con los tres anexos no muestra avisos", () => {
    const html = dibujar(
      solicitud(RESULTADOS_APROBACION.PENDIENTE, {
        docsAdjuntos: [
          documento("ruc", { requisito: "ficha-ruc" }),
          documento("vigencia", { requisito: "vigencia-poder" }),
          documento("dni", { requisito: "dni-representante" }),
        ],
      }),
      ASOCIADO,
    );
    expect(html).toContain("Enviar contrato");
    expect(html).not.toContain(ANEXOS_CLIENTE_TEXTOS.REVISAR_VACIO);
    expect(html).not.toContain(ANEXOS_CLIENTE_TEXTOS.REVISAR_FALTAN);
  });

  it("reserva administrativa sin documentos: no cambia", () => {
    const html = dibujar(solicitud(RESULTADOS_APROBACION.PENDIENTE, { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA }), ASOCIADO);
    expect(html).not.toContain(ANEXOS_CLIENTE_TEXTOS.REVISAR_VACIO);
  });
});
