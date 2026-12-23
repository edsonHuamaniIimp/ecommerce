import { DOCUMENTACION_API_BASE, DOCUMENTACION_GRUPOS, DOCUMENTACION_TIPOS, PERMISSIONS, type DocumentacionGrupo, type DocumentacionTipo } from "@/lib/shared/constants";
import { tieneAccesoRuta } from "@/lib/shared/utils/proxy-acceso";

/**
 * Catalogo de la vista "Manuales y diagramas" (/dashboard/documentacion).
 * Los archivos viven en `docs/` (fuente unica) y se sirven con sesion desde `/api/documentacion/<archivo>`.
 */
export interface DocumentoInterno {
  id: string;
  tipo: DocumentacionTipo;
  /** Modulo del sistema al que pertenece: cada uno es una pestaña de la vista. */
  grupo: DocumentacionGrupo;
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
const { GENERAL, SOLICITUDES, PI_AUSPICIOS, FACTURACION, DEBIDA_DILIGENCIA, ADMINISTRACION } = DOCUMENTACION_GRUPOS;

export const DOCUMENTOS_INTERNOS: readonly DocumentoInterno[] = [
  { id: "manual-procesos", tipo: MANUAL, grupo: GENERAL, titulo: "Manual de procesos", descripcion: "Cómo se conecta el trabajo de todas las áreas, con fichas y diagramas.", archivo: "manual-procesos.pdf" },
  { id: "proceso-mapa", tipo: DIAGRAMA, grupo: GENERAL, titulo: "Mapa de procesos", descripcion: "Todos los procesos del portal: estratégicos, operativos y de soporte.", archivo: "00-mapa-procesos.png" },
  { id: "proceso-general", tipo: DIAGRAMA, grupo: GENERAL, titulo: "Proceso general", descripcion: "Cómo se conectan los procesos, desde la cuenta hasta el pago.", archivo: "00-proceso-general.png", bpmn: "00-proceso-general.bpmn" },

  { id: "manual-asociado", tipo: MANUAL, grupo: SOLICITUDES, titulo: "Manual del Asociado", descripcion: "Revisar solicitudes de alquiler, contrato, cuotas y envío al SGC.", archivo: "manual-asociado.pdf" },
  { id: "guia-subsanacion-sgc", tipo: MANUAL, grupo: SOLICITUDES, titulo: "Guía de subsanación SGC", descripcion: "Corregir observaciones del SGC y reenviar el expediente.", enlace: "/manual/subsanacion-asociado", permisos: [PERMISSIONS.SOLICITUDES_VIEW, PERMISSIONS.SOLICITUDES_GESTION] },
  { id: "proceso-solicitud-regular", tipo: DIAGRAMA, grupo: SOLICITUDES, titulo: "Solicitud regular", descripcion: "De la reserva del stand al pago.", archivo: "01-solicitud-regular.png", bpmn: "01-solicitud-regular.bpmn" },
  { id: "proceso-solicitud-estados", tipo: DIAGRAMA, grupo: SOLICITUDES, titulo: "Estados de la solicitud", descripcion: "Qué significa cada estado y qué lo cambia.", archivo: "01-1-solicitud-estados.png" },
  { id: "proceso-contrato-sgc", tipo: DIAGRAMA, grupo: SOLICITUDES, titulo: "Aprobar el contrato en el SGC", descripcion: "Revisión de Legal y Gerencia, y correcciones.", archivo: "07-contrato-sgc.png", bpmn: "07-contrato-sgc.bpmn" },

  { id: "manual-pi-auspicios", tipo: MANUAL, grupo: PI_AUSPICIOS, titulo: "Manual de PI y auspicios", descripcion: "Pabellones internacionales y stands entregados por auspicio.", archivo: "manual-pi-auspicios.pdf" },
  { id: "proceso-pabellon-internacional", tipo: DIAGRAMA, grupo: PI_AUSPICIOS, titulo: "Pabellón internacional", descripcion: "Reserva y contrato de un pabellón.", archivo: "03-pabellon-internacional.png", bpmn: "03-pabellon-internacional.bpmn" },
  { id: "proceso-stands-auspicios", tipo: DIAGRAMA, grupo: PI_AUSPICIOS, titulo: "Stands y auspicios", descripcion: "Stands entregados por un auspicio.", archivo: "04-stands-auspicios.png", bpmn: "04-stands-auspicios.bpmn" },

  { id: "manual-facturacion", tipo: MANUAL, grupo: FACTURACION, titulo: "Manual de Facturación", descripcion: "Facturas, pagos, programación y cuotas.", archivo: "manual-facturacion-interno.pdf" },
  { id: "proceso-facturacion", tipo: DIAGRAMA, grupo: FACTURACION, titulo: "Facturación", descripcion: "Factura y pago de cada cuota.", archivo: "02-facturacion.png", bpmn: "02-facturacion.bpmn" },

  { id: "manual-debida-diligencia", tipo: MANUAL, grupo: DEBIDA_DILIGENCIA, titulo: "Manual interno de Debida Diligencia", descripcion: "Evaluación de empresas: SIG, Comunicaciones y Legal.", archivo: "manual-debida-diligencia-interno.pdf" },
  { id: "proceso-debida-diligencia", tipo: DIAGRAMA, grupo: DEBIDA_DILIGENCIA, titulo: "Debida diligencia", descripcion: "Proceso completo y sus subprocesos.", archivo: "05-debida-diligencia.png", bpmn: "05-debida-diligencia.bpmn" },
  { id: "proceso-dd-estados", tipo: DIAGRAMA, grupo: DEBIDA_DILIGENCIA, titulo: "Estados del expediente", descripcion: "Qué significa cada estado y qué lo cambia.", archivo: "05-8-dd-estados.png" },
  { id: "proceso-dd-registro", tipo: DIAGRAMA, grupo: DEBIDA_DILIGENCIA, titulo: "P2.1 Registrar y enviar", descripcion: "Lo que completa la empresa.", archivo: "05-1-dd-registro.png", bpmn: "05-1-dd-registro.bpmn" },
  { id: "proceso-dd-documentos", tipo: DIAGRAMA, grupo: DEBIDA_DILIGENCIA, titulo: "P2.2 Revisar documentos", descripcion: "Revisión de SIG, correcciones y plazo.", archivo: "05-2-dd-documentos.png", bpmn: "05-2-dd-documentos.bpmn" },
  { id: "proceso-dd-vinculos", tipo: DIAGRAMA, grupo: DEBIDA_DILIGENCIA, titulo: "P2.3 Evaluar vínculos", descripcion: "Trabajo de SIG y Comunicaciones.", archivo: "05-3-dd-vinculos.png", bpmn: "05-3-dd-vinculos.bpmn" },
  { id: "proceso-dd-legal", tipo: DIAGRAMA, grupo: DEBIDA_DILIGENCIA, titulo: "P2.4 Revisar en Legal", descripcion: "Opinión de Legal y decisión de Gerencia.", archivo: "05-4-dd-legal.png", bpmn: "05-4-dd-legal.bpmn" },
  { id: "proceso-dd-conclusion", tipo: DIAGRAMA, grupo: DEBIDA_DILIGENCIA, titulo: "P2.5 Concluir", descripcion: "Registro de APTO o NO APTO.", archivo: "05-5-dd-conclusion.png", bpmn: "05-5-dd-conclusion.bpmn" },
  { id: "proceso-dd-vigencia", tipo: DIAGRAMA, grupo: DEBIDA_DILIGENCIA, titulo: "P2.6 Reutilizar o renovar", descripcion: "Vigencia, declaración y nueva evaluación.", archivo: "05-6-dd-vigencia.png", bpmn: "05-6-dd-vigencia.bpmn" },
  { id: "proceso-dd-importacion", tipo: DIAGRAMA, grupo: DEBIDA_DILIGENCIA, titulo: "P2.7 Importar desde Excel", descripcion: "Carga del formulario de Google.", archivo: "05-7-dd-importacion.png", bpmn: "05-7-dd-importacion.bpmn" },

  { id: "manual-administrador", tipo: MANUAL, grupo: ADMINISTRACION, titulo: "Manual del Administrador", descripcion: "Accesos, empresas, evento, stands y configuración.", archivo: "manual-administrador.pdf", permisos: [PERMISSIONS.ADMIN_FULL] },
  { id: "proceso-registro-cliente", tipo: DIAGRAMA, grupo: ADMINISTRACION, titulo: "Registrar al cliente", descripcion: "Cuenta y datos de la empresa.", archivo: "06-registro-cliente.png", bpmn: "06-registro-cliente.bpmn" },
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

  /** Manuales y diagramas de cada modulo, en el orden de la vista; sin modulos vacios. */
  porGrupo(documentos: readonly DocumentoInterno[]): { grupo: DocumentacionGrupo; documentos: DocumentoInterno[] }[] {
    return Object.values(DOCUMENTACION_GRUPOS)
      .map((grupo) => ({ grupo, documentos: documentos.filter((d) => d.grupo === grupo) }))
      .filter((modulo) => modulo.documentos.length > 0);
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
