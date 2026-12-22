import { DOCUMENTACION_API_BASE, DOCUMENTACION_TIPOS, PERMISSIONS, type DocumentacionTipo } from "@/lib/shared/constants";
import { tieneAccesoRuta } from "@/lib/shared/utils/proxy-acceso";

/**
 * Catalogo de la vista "Manuales y diagramas" (/dashboard/documentacion).
 * Los archivos viven en `docs/` (fuente unica) y se sirven con sesion desde `/api/documentacion/<archivo>`.
 */
export interface DocumentoInterno {
  id: string;
  tipo: DocumentacionTipo;
  titulo: string;
  descripcion: string;
  /** Archivo que se ve en pantalla (PDF del manual o imagen del diagrama). */
  archivo?: string;
  /** Diagrama editable para Bizagi (BPMN 2.0). */
  bpmn?: string;
  /** Guia que ya existe como pagina del portal, en lugar de archivo. */
  enlace?: string;
  /** Ademas de `documentacion:view`, exige UNO de estos permisos. */
  permisos?: readonly string[];
}

/** Carpeta de `docs/` donde esta cada tipo de documento. */
export const DOCUMENTACION_CARPETAS: Record<DocumentacionTipo, string> = {
  [DOCUMENTACION_TIPOS.MANUAL]: "08-manual",
  [DOCUMENTACION_TIPOS.DIAGRAMA]: "09-procesos",
};

const { MANUAL, DIAGRAMA } = DOCUMENTACION_TIPOS;

export const DOCUMENTOS_INTERNOS: readonly DocumentoInterno[] = [
  { id: "manual-asociado", tipo: MANUAL, titulo: "Manual del Asociado", descripcion: "Revisar solicitudes de alquiler, contrato, cuotas y envío al SGC.", archivo: "manual-asociado.pdf" },
  { id: "manual-facturacion", tipo: MANUAL, titulo: "Manual de Facturación", descripcion: "Facturas, pagos, programación y cuotas.", archivo: "manual-facturacion-interno.pdf" },
  { id: "manual-pi-auspicios", tipo: MANUAL, titulo: "Manual de PI y auspicios", descripcion: "Pabellones internacionales y stands entregados por auspicio.", archivo: "manual-pi-auspicios.pdf" },
  { id: "manual-debida-diligencia", tipo: MANUAL, titulo: "Manual interno de Debida Diligencia", descripcion: "Evaluación de empresas: SIG, Comunicaciones y Legal.", archivo: "manual-debida-diligencia-interno.pdf" },
  { id: "manual-administrador", tipo: MANUAL, titulo: "Manual del Administrador", descripcion: "Accesos, empresas, evento, stands y configuración.", archivo: "manual-administrador.pdf", permisos: [PERMISSIONS.ADMIN_FULL] },
  { id: "guia-subsanacion-sgc", tipo: MANUAL, titulo: "Guía de subsanación SGC", descripcion: "Corregir observaciones del SGC y reenviar el expediente.", enlace: "/manual/subsanacion-asociado", permisos: [PERMISSIONS.SOLICITUDES_VIEW, PERMISSIONS.SOLICITUDES_GESTION] },

  { id: "proceso-solicitud-regular", tipo: DIAGRAMA, titulo: "Solicitud regular", descripcion: "De la reserva del stand al pago.", archivo: "01-solicitud-regular.png", bpmn: "01-solicitud-regular.bpmn" },
  { id: "proceso-facturacion", tipo: DIAGRAMA, titulo: "Facturación", descripcion: "Factura y pago de cada cuota.", archivo: "02-facturacion.png", bpmn: "02-facturacion.bpmn" },
  { id: "proceso-pabellon-internacional", tipo: DIAGRAMA, titulo: "Pabellón internacional", descripcion: "Reserva y contrato de un pabellón.", archivo: "03-pabellon-internacional.png", bpmn: "03-pabellon-internacional.bpmn" },
  { id: "proceso-stands-auspicios", tipo: DIAGRAMA, titulo: "Stands y auspicios", descripcion: "Stands entregados por un auspicio.", archivo: "04-stands-auspicios.png", bpmn: "04-stands-auspicios.bpmn" },
  { id: "proceso-debida-diligencia", tipo: DIAGRAMA, titulo: "Debida diligencia", descripcion: "Evaluación de una empresa.", archivo: "05-debida-diligencia.png", bpmn: "05-debida-diligencia.bpmn" },
];

function puedeVer(documento: DocumentoInterno, permisos: readonly string[]): boolean {
  return (
    tieneAccesoRuta({ permission: PERMISSIONS.DOCUMENTACION_VIEW }, permisos) &&
    tieneAccesoRuta({ anyOf: documento.permisos }, permisos)
  );
}

export const documentacionInternaUtils = {
  /** Documentos que puede ver la persona segun sus permisos. */
  visibles(permisos: readonly string[]): DocumentoInterno[] {
    return DOCUMENTOS_INTERNOS.filter((documento) => puedeVer(documento, permisos));
  },

  /** Nombres de todos los archivos publicables (lista cerrada: la API no acepta otros). */
  archivos(): string[] {
    return DOCUMENTOS_INTERNOS.flatMap((d) => [d.archivo, d.bpmn]).filter((a): a is string => Boolean(a));
  },

  /** Documento al que pertenece un archivo, solo si la persona puede verlo. */
  porArchivo(archivo: string, permisos: readonly string[]): DocumentoInterno | null {
    return documentacionInternaUtils.visibles(permisos).find((d) => d.archivo === archivo || d.bpmn === archivo) ?? null;
  },

  url(archivo: string): string {
    return `${DOCUMENTACION_API_BASE}/${archivo}`;
  },
};
