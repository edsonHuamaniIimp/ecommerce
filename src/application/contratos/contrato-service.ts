import 'server-only';

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import ImageModule from "docxtemplater-image-module-free";
import sharp from "sharp";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { concatenarAnexosPdf } from "./anexos-pdf";

import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { IPlanoRepository } from "@/domain/ports/plano-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IGessRepository } from "@/domain/ports/gess-repository";
import type { IEventoRepository } from "@/domain/ports/evento-repository";
import type { PlanoEntity } from "@/domain/models/plano-entities";
import type { EmpresaEntity, EmpresaRepresentanteAdicionalEntity } from "@/domain/models/empresa";
import type { DatosContrato, DatosFacturacionSolicitud, PlanCuotasSolicitud, SolicitudRow } from "@/domain/models/entities";
import type { ContratoTitularInfo, TerceroPagadorContrato } from "@/domain/models/contrato-titular";
import type { EmpresasParaContrato } from "@/domain/models/empresas-contrato";
import type { PlanoItem } from "@/lib/shared/planos/registry";
import type { StorageAdapter } from "@/lib/server/storage";
import { DomainError } from "@/lib/server/router";
import { API_ERROR_CODES, CONTRATO_TITULARES, MOTIVOS_CONTRATO_TITULAR, MOTIVOS_CONTRATO_TITULAR_MENSAJES, CUOTAS_PORCENTAJE_DECIMALES_ESTANDAR, CUOTA_MONTO_MINIMO, ESTADOS_DOCUMENTO_SOLICITUD, ESTADOS_SOLICITUD, IDIOMAS, MAX_CUOTAS_PAGO, MAX_CUOTAS_PERSONALIZADAS, MODOS_CUOTAS, MODOS_PAGO, ORIGENES_DOCUMENTO, PERMISSIONS, TIPOS_DESCUENTO, TIPOS_DOCUMENTO_PERSONA, TIPOS_DOCUMENTO_PERSONA_LABELS, TIPOS_CONTRATO, TIPOS_DOCUMENTO_SOLICITUD, TOLERANCIA_TOTAL_CUOTAS, type ContratoTitular, type Idioma, type ModoCuotas, type TipoContrato, type TipoDescuentoGlobal } from "@/lib/shared/constants";
import { esContratoOperador, resolverTipoContrato } from "@/lib/shared/utils/tipo-contrato";
import { ocultaFechasCuotasAlCrear } from "@/lib/shared/utils/tipo-solicitud";
import type { CuotaNuevaContrato } from "@/lib/shared/utils/edicion-cuotas-solicitud";
import { modoCuotasSolicitado, planPorMontoValidado, type CuotaSolicitada } from "@/application/contratos/cuotas-por-monto";
import { correoContactoEmpresa } from "@/application/facturacion/datos-facturacion-empresa";
import { ALERTA_CLAVES } from "@/lib/shared/alert-templates";
import { resolverIdiomaDestinatario } from "@/application/idioma/resolver-idioma";
import { aplicarDescuentoMonto, aplicarDescuentoNeto, calcularImportes, descuentoMontoValido, descuentoPorcentajeValido, redondear2 } from "@/lib/shared/utils/importes";
import { convertirNeto, esMonedaContrato, etiquetaMoneda, simboloMoneda, tipoCambioValido, CUENTAS_CONTRATO, MONEDAS_CONTRATO, type MonedaContrato } from "@/lib/shared/utils/moneda";
import { resolverPrecioStand } from "@/lib/shared/utils/precio-stand";
import { configCuotasValida, cronogramaValido, cuotasCoincidenConfig, etiquetaModalidad, fechasCuotasEstructuralmenteValidas, modalidadDeCuotas, planCuotasConFechas, tieneDecimalesMaximos, porcentajesValidos, porcentajeVisible, type ConfigCuotasEmpresa } from "@/lib/shared/utils/cuotas";
import { construirSvgRecorte } from "@/lib/shared/utils/recorte-plano";
import { ANCHO_SALIDA_OPERADOR, renderizarMacroConSecciones } from "@/lib/server/macro-plano";
import { numberUtils } from "@/lib/shared/utils/number";
import { nombrePais } from "@/lib/shared/utils/pais";
import { areaComercialStand, labelTipoStand } from "@/lib/shared/utils/tipo-stand";
import { codigoComercialStand } from "@/lib/shared/utils/stand-codigo";
import { dateUtils } from "@/lib/shared/utils/date";
import { puedeClienteSubirDocumentos } from "@/lib/shared/utils/solicitud-documentos";
import { camposFaltantesEmpresaTitular, esContratoTitular, mensajeFaltantesEmpresaTitular, motivoNoCambiarTitular, titularEfectivo, titularEsSolicitante } from "@/lib/shared/utils/contrato-titular";
import { normalizarDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import { admiteEmpresasContrato, contratoPabellonFirmado } from "@/lib/shared/utils/empresas-contrato";

/** Limite de espera de la conversion DOCX -> PDF (LibreOffice/Word headless). */
const CONVERSION_PDF_TIMEOUT_MS = 90_000;

/**
 * Cola de conversion PDF: limita los procesos concurrentes (LibreOffice/Word pesan
 * ~200 MB y la tarea ECS es pequena). Evita que una rafaga de envios tumbe el contenedor;
 * las conversiones extra esperan turno (~1-3 s c/u).
 */
const MAX_CONVERSIONES_PDF = 2;
let conversionesPdfActivas = 0;
const esperaTurnoPdf: Array<() => void> = [];

function adquirirTurnoConversion(): Promise<void> {
  if (conversionesPdfActivas < MAX_CONVERSIONES_PDF) {
    conversionesPdfActivas++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    esperaTurnoPdf.push(() => {
      conversionesPdfActivas++;
      resolve();
    });
  });
}

function liberarTurnoConversion(): void {
  conversionesPdfActivas = Math.max(0, conversionesPdfActivas - 1);
  esperaTurnoPdf.shift()?.();
}

/** Fila del Anexo 1 economico por stand (solo contrato de Pabellones Internacionales). */
interface TablaEconomicaFila {
  numero: string;
  modulo: string;
  tipo: string;
  precio: string;
  descuento_porcentaje: string;
  descuento_monto: string;
  neto: string;
  final: string;
}

/** Neto, IGV y total (en centavos) de un componente del contrato (auspicio o exhibicion). */
interface ComponenteEconomico {
  netoCents: number;
  igvCents: number;
  totalCents: number;
}

interface TablaEconomicaData {
  filas: TablaEconomicaFila[];
  total_precio: string;
  total_descuento: string;
  total_neto: string;
  total_final: string;
  /** Desglose por componente: lo consume el Anexo 3 del contrato de stands y auspicios. */
  componentes: { auspicio: ComponenteEconomico; exhibicion: ComponenteEconomico };
}

/** Reparte un importe (centavos) segun los porcentajes del plan; la ultima cuota absorbe el redondeo. */
function repartirPorPorcentajes(totalCents: number, porcentajes: number[]): number[] {
  let acumulado = 0;
  return porcentajes.map((porcentaje, indice) => {
    const esUltima = indice === porcentajes.length - 1;
    const cuota = esUltima ? totalCents - acumulado : Math.round((totalCents * porcentaje) / 100);
    acumulado += cuota;
    return cuota;
  });
}

/**
 * Plan por monto: reparte un importe (centavos) en proporcion a los montos de las cuotas (el porcentaje es solo
 * informativo). Con el total del plan devuelve exactamente sus montos; la ultima cuota absorbe el redondeo.
 */
function repartirPorMontos(totalCents: number, montos: number[]): number[] {
  const montosC = montos.map((monto) => Math.round((monto + Number.EPSILON) * 100));
  const sumaC = montosC.reduce((suma, monto) => suma + monto, 0);
  let acumulado = 0;
  return montosC.map((montoC, indice) => {
    const esUltima = indice === montosC.length - 1;
    const cuota = esUltima ? totalCents - acumulado : sumaC > 0 ? Math.round((totalCents * montoC) / sumaC) : 0;
    acumulado += cuota;
    return cuota;
  });
}

/** Plantillas DOCX etiquetadas por idioma (F3: contrato en el idioma del cliente). */
export const PLANTILLAS_CONTRATO: Record<Idioma, string[]> = {
  [IDIOMAS.ES]: ["plantillas", "contrato-perumin38-tags.docx"],
  [IDIOMAS.EN]: ["plantillas", "contrato-perumin38-tags-en.docx"],
};

/** Plantilla oficial del contrato de participacion del Operador Internacional (P38). */
export const PLANTILLAS_CONTRATO_RESERVA_EMPRESA: Record<Idioma, string[]> = {
  [IDIOMAS.ES]: ["plantillas", "contrato-p38-operador-tags.docx"],
  [IDIOMAS.EN]: ["plantillas", "contrato-p38-operador-tags.docx"],
};

/** Plantilla del contrato de Auspicio-Exhibicion (Word oficial etiquetado: anexos 1 a 3 se rellenan con los datos de la solicitud). */
export const PLANTILLAS_CONTRATO_AUSPICIOS: Record<Idioma, string[]> = {
  [IDIOMAS.ES]: ["plantillas", "contrato-p38-operador-auspicios-tags.docx"],
  [IDIOMAS.EN]: ["plantillas", "contrato-p38-operador-auspicios-tags.docx"],
};

/** Plantilla DOCX por tipo de contrato (`solicitud.tipo_contrato`). */
export const PLANTILLAS_POR_TIPO_CONTRATO: Record<TipoContrato, Record<Idioma, string[]>> = {
  [TIPOS_CONTRATO.ESTANDAR]: PLANTILLAS_CONTRATO,
  [TIPOS_CONTRATO.OPERADOR_INTERNACIONAL]: PLANTILLAS_CONTRATO_RESERVA_EMPRESA,
  [TIPOS_CONTRATO.OPERADOR_AUSPICIOS]: PLANTILLAS_CONTRATO_AUSPICIOS,
};

/**
 * Anexos PDF fijos que se concatenan al final del contrato, en este orden:
 * 1) Fichas de Reglamento (Anexo B1 + listados por pabellon), 2) Fichas IPD.
 * Se copian tal cual (copyPages: sin re-render ni recomprimir) para conservar su
 * diseno y distribucion; hoy son las mismas para ES/EN (documentos oficiales en espanol).
 */
/**
 * Contrato de Auspicio-Exhibicion: se adjuntan el Anexo 5 (Reglamento de Participacion) y el Anexo 6 (Reglamento de
 * Exhibidores de PERUMIN 38), en ese orden; reemplazan a las fichas del contrato de stands.
 */
export const ANEXOS_PDF_CONTRATO_AUSPICIOS: Record<Idioma, string[]> = {
  [IDIOMAS.ES]: ["anexos/anexo-5-reglamento-participacion-perumin38.pdf", "anexos/anexo-6-reglamento-exhibidores-perumin38.pdf"],
  [IDIOMAS.EN]: ["anexos/anexo-5-reglamento-participacion-perumin38.pdf", "anexos/anexo-6-reglamento-exhibidores-perumin38.pdf"],
};

export const ANEXOS_PDF_CONTRATO: Record<Idioma, string[]> = {
  [IDIOMAS.ES]: ["anexos/fichas-reglamento-perumin38.pdf", "anexos/fichas-ipd-perumin38.pdf"],
  [IDIOMAS.EN]: ["anexos/fichas-reglamento-perumin38.pdf", "anexos/fichas-ipd-perumin38.pdf"],
};

/** PNG 1x1 transparente: se usa cuando el contrato no lleva firma digital. */
const PNG_1PX_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAJYAAAA3CAYAAADuQbOpAAAACXBIWXMAAAPoAAAD6AG1e1JrAAABHElEQVR4nO2SsQnAABCEfv+lzRIJR8TCXsQDLmrAyw2aqqnuiwaN1VjXWE1wf2kwFwiUDeYCgbLBXCBQNpgLBMoGc4FA2WAuECgbzAUCZYO5QKBsMBcIlA3mAoGywVwgUDaYCwTKBnOBQNlgLhAoG8wFAmWDuUCgbDAXCJQN5gKBssFcIFA2mAsEygZzgUDZYC4QKBvMBQJlg7lAoGwwFwiUDeYCgbLBXCBQNpgLBMoGc4FA2WAuECgbzAUCZYO5QKBsMBcIlA3mAoGywVwgUDaYCwTKBnOBQNlgLhAoG8wFAmWDuUCgbDAXCJQN5gKBssFcIFA2mAsEygZzgUDZYC4QKBvMBQJlg7lAoGwwFwiUDeYCgbLBXCBQNngA4xNS816GO2oAAAAASUVORK5CYII=";

export interface SelloVectorialFirma {
  esSello: boolean;
  nombres: string;
  apellidos: string;
  fecha: string;
  /** Imagen capturada (cursor) en base64 (dataURL); solo cuando NO es sello. */
  imagen?: string;
  secciones: Array<{ pagina: number; x: number; y: number; w: number; h: number }>;
}

export interface GenerarContratoInput {
  solicitudId: string;
  /** Moneda solicitada (la solicitud ya guarda el snapshot; se conserva por compatibilidad). */
  moneda?: MonedaContrato;
  /** Cuotas configuradas por el cliente (1..3); si falta usa el plan persistido. */
  /** En stands y auspicios cada cuota puede llevar su monto sin IGV (`montoNeto`, en todas o en ninguna); si llega, manda. */
  cuotas?: CuotaSolicitada[];
  /** Descuento comercial administrado desde la bandeja (solo admin). */
  descuentoTipo?: TipoDescuentoGlobal;
  descuentoValor?: number;
  /** Descuento individual por stand; excluyente con el descuento global. */
  descuentosPorStand?: Array<{ standCode: string; tipo: TipoDescuentoGlobal; valor: number }>;
  /** Idioma del documento (es|en); si falta se resuelve el del cliente. */
  idioma?: Idioma;
  /** Firma digital del cliente (imagen base64) para estamparla en el contrato. */
  firmaExhibidorBase64?: string;
  /** Datos del exhibidor capturados en el wizard (prioridad sobre la empresa local). */
  contrato?: DatosContrato;
  /** Correo de la sesion: resuelve la empresa/config aunque el correo de contacto sea otro. */
  userEmail?: string;
  userSub: string;
  userPermissions: string[];
  /** Al firmar se genera el PDF firmado pero NO se reemplaza el contrato del admin. */
  registrarContrato?: boolean;
  /** Sellos vectoriales (uno por firmante, principal primero). */
  sellosFirmantes?: SelloVectorialFirma[];
  /** true = estampar imagenes de firma reales (solo al firmar; el contrato del admin va sin firmas). */
  estamparFirmas?: boolean;
  /** true = generacion interna de la firma: el cliente ya paso las validaciones de `firmar`. */
  esFirma?: boolean;
  /** true = cambio interno de cuotas (`prepararCambioCuotas`): cantidad y fechas libres, ya validadas por quien llama. */
  cronogramaLibre?: boolean;
  /** Pabellones (`prepararConEmpresas`): empresas nuevas, aun sin guardar; sin esto rigen las de la solicitud. */
  empresas?: EmpresasParaContrato;
  /** true = quien llama ya comprobo el permiso (p. ej. Facturacion PI): se genera como lo haria el administrador. */
  autorizado?: boolean;
}

/** Contrato listo para guardarse: el plan de cuotas ya calculado y la generacion del documento, sin escribir en la BD. */
interface ContratoPreparado {
  plan: PlanCuotasSolicitud;
  /** Plan guardado hoy en la solicitud. */
  planVigente: PlanCuotasSolicitud | null;
  renderizar: () => Promise<{ generado: ContratoGenerado; documento: DocumentoContrato }>;
}

/** Contrato del administrador por registrar en la solicitud. */
export interface DocumentoContrato {
  url: string;
  nombre: string;
}

/** Cambio de cuotas de una solicitud regular desde Solicitudes (cronograma ya validado). */
export interface PrepararCambioCuotasInput {
  solicitudId: string;
  /** `montoConIgv` (pabellones): el monto exacto de la cuota manda y el porcentaje es informativo. */
  cuotas: CuotaNuevaContrato[];
  /** Total del plan vigente: las cuotas nuevas reparten ese mismo total. */
  totalVigente: number;
  /** false = la solicitud aun no tiene contrato: solo se calcula el plan. */
  conContrato: boolean;
  userEmail?: string;
  userSub: string;
  userPermissions: string[];
}

export interface FirmarContratoInput {
  solicitudId: string;
  idioma?: Idioma;
  /** Datos del exhibidor capturados en el wizard (prioridad sobre la empresa local). */
  contrato?: DatosContrato;
  /** Correo de la sesion: resuelve el perfil/empresa del firmante. */
  userEmail?: string;
  userSub: string;
  userPermissions: string[];
  /** Sellos vectoriales (uno por firmante, principal primero). */
  sellosVectoriales?: SelloVectorialFirma[];
}

/** Borrador del contrato del wizard (paso Contrato): aun NO existe solicitud. */
export interface GenerarBorradorInput {
  /** IDs (gess_stand) de los stands seleccionados. */
  standIds: string[];
  /** Moneda elegida (USD | PEN). */
  moneda?: MonedaContrato;
  cuotas: Array<{ porcentaje: number; fechaVencimiento: string }>;
  idioma?: Idioma;
  /** Email de la cuenta autenticada (empresa y firma del perfil). */
  email: string;
  /** Firma digital del cliente (imagen base64) para estamparla en el contrato. */
  firmaExhibidorBase64?: string;
  /** Datos del exhibidor capturados en el wizard (prioridad sobre la empresa local). */
  contrato?: DatosContrato;
}

/** Firma digital del borrador (antes de que exista la solicitud). */
export interface FirmarBorradorInput {
  standIds: string[];
  moneda?: MonedaContrato;
  cuotas: Array<{ porcentaje: number; fechaVencimiento: string }>;
  idioma?: Idioma;
  email: string;
  /** Datos del exhibidor capturados en el wizard (prioridad sobre la empresa local). */
  contrato?: DatosContrato;
}

export interface ContratoFirmado {
  docxUrl: string;
  pdfUrl: string | null;
  nombre: string;
}

export interface ContratoGenerado {
  docxUrl: string;
  pdfUrl: string | null;
  nombre: string;
  pdfDisponible: boolean;
}

/**
 * Genera el contrato de exhibicion (plantilla DOCX etiquetada) con los datos de la
 * empresa, los modulos (stands), el cronograma de pagos y los recortes por pabellon;
 * lo adjunta a la solicitud como documento CONTRATO y devuelve las URLs (DOCX + PDF).
 */
export class ContratoApplicationService {
  constructor(
    private readonly solicitudes: ISolicitudesRepository,
    private readonly empresas: IEmpresaRepository,
    private readonly planos: IPlanoRepository,
    private readonly gess: IGessRepository,
    private readonly auth: IAuthRepository,
    private readonly storage: StorageAdapter,
    private readonly eventoRepo?: IEventoRepository,
  ) {}

  async generar(input: GenerarContratoInput): Promise<ContratoGenerado> {
    const { plan, renderizar } = await this.prepararContrato(input);
    /* Snapshot del plan: fuente de verdad para regenerar el contrato y para Facturacion. */
    await this.solicitudes.guardarPlanCuotas(input.solicitudId, plan);
    const { generado, documento } = await renderizar();
    /*
     * El contrato del administrador se registra al generarlo. Al FIRMAR solo se
     * produce el archivo firmado: el contrato vigente (version nueva) no se
     * sobrescribe; el caller lo adjunta como `contrato_firmado`.
     */
    if (input.registrarContrato !== false) {
      await this.solicitudes.upsertContratoSistema(input.solicitudId, documento.url, documento.nombre);
    }
    return generado;
  }

  /**
   * Cambio de cuotas desde Solicitudes: calcula el plan nuevo y genera el contrato con esas cuotas SIN guardar nada.
   * Quien llama guarda plan, contrato e historial en una sola transaccion: si la generacion falla, la solicitud queda
   * igual que antes.
   */
  async prepararCambioCuotas(
    input: PrepararCambioCuotasInput,
  ): Promise<{ plan: PlanCuotasSolicitud; contrato: DocumentoContrato | null }> {
    const { plan, renderizar } = await this.prepararContrato({
      solicitudId: input.solicitudId,
      cuotas: input.cuotas,
      userEmail: input.userEmail,
      userSub: input.userSub,
      userPermissions: input.userPermissions,
      cronogramaLibre: true,
    });
    this.exigirMismoTotal(plan, input.totalVigente, "Regenera primero el contrato desde Revisar.");
    return { plan, contrato: input.conContrato ? (await renderizar()).documento : null };
  }

  /**
   * Pabellones: genera el contrato con las empresas indicadas (quien firma y quien factura) SIN guardar nada. Quien
   * llama comprueba el permiso y guarda empresas, datos y contrato en una sola transaccion: si la generacion falla, la
   * solicitud queda igual.
   */
  async prepararConEmpresas(input: {
    solicitudId: string;
    empresas: EmpresasParaContrato;
    userEmail?: string;
    userSub: string;
    userPermissions: string[];
  }): Promise<DocumentoContrato> {
    const { plan, planVigente, renderizar } = await this.prepararContrato({ ...input, autorizado: true });
    if (planVigente?.total !== undefined) {
      this.exigirMismoTotal(plan, planVigente.total, "Actualiza primero la reserva con Editar.");
    }
    return (await renderizar()).documento;
  }

  /** El contrato no puede decir un total distinto al del cronograma guardado (p. ej. si cambio el precio del stand). */
  private exigirMismoTotal(plan: PlanCuotasSolicitud, totalVigente: number, accion: string): void {
    const total = plan.total ?? 0;
    if (Math.abs(total - totalVigente) <= TOLERANCIA_TOTAL_CUOTAS) return;
    throw new DomainError(
      `El total del contrato es ahora ${total.toFixed(2)} y el cronograma guardado suma ${totalVigente.toFixed(2)} (cambió el precio del stand). ${accion}`,
      API_ERROR_CODES.CONFLICT,
      409,
    );
  }

  /** Valida permisos, importes y cuotas, y deja listo el contrato. No escribe en la BD. */
  private async prepararContrato(input: GenerarContratoInput): Promise<ContratoPreparado> {
    const detalle = await this.solicitudes.detalle(input.solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);

    const isAdmin =
      input.autorizado === true ||
      input.userPermissions.includes(PERMISSIONS.ADMIN_FULL) ||
      input.userPermissions.includes(PERMISSIONS.SOLICITUDES_UPLOAD);
    /*
     * El revisor **Asociado** habilita/regenera el contrato; el cliente no puede generar
     * el contrato antes de esa accion. Legal no regenera (su revision vive en el SGC).
     */
    const esRevisorContrato = input.userPermissions.includes(PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO);
    const puedeGenerar = isAdmin || esRevisorContrato;
    if (!puedeGenerar && detalle.userId !== input.userSub) {
      throw new DomainError("No puedes generar el contrato de esta solicitud", API_ERROR_CODES.FORBIDDEN, 403);
    }
    /* El cliente puede (re)generar mientras la solicitud este en una ventana habilitada
     * (pendiente, observada, Legal/SGC o subsanacion); despues, solo admin. */
    if (!puedeGenerar && detalle.estadoSolicitud !== ESTADOS_SOLICITUD.PENDIENTE && !puedeClienteSubirDocumentos(detalle)) {
      throw new DomainError("La solicitud ya avanzo en el flujo; no puedes regenerar el contrato.", API_ERROR_CODES.CONFLICT, 409);
    }
    if (!isAdmin && !esRevisorContrato && detalle.contratoHabilitado !== true && input.esFirma !== true) {
      const esPrimeraPlantilla = detalle.estadoSolicitud === ESTADOS_SOLICITUD.PENDIENTE && detalle.docsAdminCount === 0;
      if (!esPrimeraPlantilla) {
        throw new DomainError(
          "El IIMP aún no ha habilitado la firma del contrato de esta solicitud.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
    }

    /* Datos de la empresa del cliente (cuenta → empresa del Portal). */
    /* Datos de la empresa del cliente (cuenta -> empresa del Portal). Se usa el correo
     * de la sesion: el correo de contacto de la solicitud puede ser distinto. */
    /* Al generar para el cliente, usar los datos de la solicitud, no la cuenta
     * del revisor/admin que ejecuta la accion. */
    const emailPropietario = isAdmin || esRevisorContrato
      ? (detalle.email ?? input.userEmail)
      : (input.userEmail ?? detalle.email);
    const empresaId = emailPropietario ? await this.auth.findEmpresaIdDeUsuario(emailPropietario) : null;
    const empresaCuenta = empresaId ? await this.empresas.findById(empresaId) : null;
    let empresa = empresaCuenta;
    const datosReserva = typeof this.solicitudes.datosReservaIImp === "function"
      ? await this.solicitudes.datosReservaIImp(input.solicitudId).catch(() => null)
      : null;
    const snapshotFacturacion = datosReserva?.datosFacturacion ?? null;
    /*
     * Las reservas administrativas pueden tener el email de contacto sin vincular
     * a la cuenta de la empresa. En ese caso se recupera la ficha por el documento
     * fiscal del snapshot para no perder los datos contractuales del representante.
     */
    if (!empresa && snapshotFacturacion?.numeroDocumento) {
      empresa = await this.empresas.findByRuc(snapshotFacturacion.numeroDocumento).catch(() => null);
    }
    /* Pabellones: empresa que firma elegida por el administrador (la que factura puede ser otra). */
    const empresasPabellon = input.empresas ?? (await this.empresasDeSolicitud(detalle, snapshotFacturacion));
    if (empresasPabellon) empresa = empresasPabellon.contrato;
    const contratoSnapshot: DatosContrato | null = snapshotFacturacion
      ? {
          razonSocial: snapshotFacturacion.razonSocial,
          ruc: snapshotFacturacion.numeroDocumento,
          direccion: snapshotFacturacion.direccion ?? undefined,
          representante:
            empresa?.representanteLegalNombre?.trim() ||
            snapshotFacturacion.contacto?.trim() ||
            undefined,
          tipoDocumentoRepresentante:
            empresa?.representanteLegalTipoDocumento ??
            snapshotFacturacion.representanteTipoDocumento ??
            undefined,
          representanteDni:
            empresa?.representanteLegalDni?.trim() ||
            (snapshotFacturacion.tipoDocumento === TIPOS_DOCUMENTO_PERSONA.DNI
              ? snapshotFacturacion.numeroDocumento
              : undefined),
          partidaElectronica: empresa?.partidaElectronica ?? undefined,
          correoContacto: snapshotFacturacion.email?.trim() || undefined,
        }
      : null;
    /*
     * Titular del contrato (caso especial elegido por el admin): la empresa de la cuenta es
     * EL EXHIBIDOR con sus datos de Perfil > Empresa y representante, y la de facturacion
     * figura solo como tercero pagador. Rige en toda (re)generacion, tambien al firmar.
     */
    const titular = empresasPabellon
      ? this.titularPabellon(empresasPabellon)
      : titularEsSolicitante(detalle)
        ? this.titularSolicitante(empresaCuenta, snapshotFacturacion)
        : null;

    /* Idioma del contrato: el elegido por quien lo genera (UI) o el del cliente (perfil/cookie). */
    const idioma: Idioma = input.idioma ?? (await resolverIdiomaDestinatario(this.auth, emailPropietario ?? null));

    /* Modulos (stands) + recortes por pabellon (el recorte se genera en el servidor).
     * El contrato usa el CODIGO COMERCIAL del stand (standCode); el bloqueId del plano
     * solo sirve para ubicarlo (nunca se muestra al cliente). */
    const refs = detalle.standsDetalle && detalle.standsDetalle.length > 0
      ? detalle.standsDetalle.map((s) => ({
          bloqueId: s.bloqueId ?? s.standCode,
          codigoComercial: s.standCode,
          /* Tipo de CADA stand (en una reserva multiple pueden ser distintos); el
             `detalle.tipoStand` de la solicitud es el del primer stand. */
          tipoStand: s.tipoStand ?? detalle.tipoStand,
          area: s.area ?? null,
          pabellon: detalle.pabellon ?? null,
        }))
      : (detalle.bloqueId ? [detalle.bloqueId] : [...(detalle.standCodes ?? [])]).map((bloqueId) => ({
          bloqueId,
          codigoComercial: null,
          tipoStand: detalle.tipoStand,
          pabellon: detalle.pabellon ?? null,
        }));
    const { modulos, gruposPabellon } = await this.construirModulos(refs);

    /* Importes y cuotas: los MONTOS nunca vienen del cliente (precio del stand en BD). */
    const planGuardadoPorMonto = detalle.planCuotas?.modoCuotas === MODOS_CUOTAS.MONTO;
    const cuotasPersistidas: CuotaSolicitada[] | undefined = detalle.planCuotas?.cuotas.map((c) => ({
      porcentaje: c.porcentaje,
      fechaVencimiento: c.fechaVencimiento ?? "",
      /* Al regenerar, cada cuota conserva el monto con IGV pactado (al centimo). */
      ...(planGuardadoPorMonto && c.montoNeto !== undefined ? { montoNeto: c.montoNeto, montoConIgv: c.monto } : {}),
    }));
    /*
     * Con la facturacion creada, las cuotas se cambian solo desde Facturacion (con adenda): nadie las cambia aqui.
     * El personal las cambia desde Solicitudes (`prepararCambioCuotas`) antes o mientras Facturacion no tenga
     * movimientos: eso lo comprueba quien llama, y otra vez al guardar. El cliente las define una sola vez
     * (al enviar la solicitud) y despues rige el plan guardado.
     */
    if (detalle.tieneFacturacion && input.cuotas?.length && input.cronogramaLibre !== true) {
      throw new DomainError(
        "La solicitud ya está en Facturación: sus cuotas solo se modifican desde Facturación.",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    const clienteConPlanGuardado = !puedeGenerar && Boolean(detalle.planCuotas?.cuotas?.length);
    const cuotasEntrada = clienteConPlanGuardado ? undefined : input.cuotas;
    const usandoPlanPersistido = !cuotasEntrada || cuotasEntrada.length === 0;
    const cuotasSolicitadas = usandoPlanPersistido ? cuotasPersistidas : cuotasEntrada;
    if (cuotasEntrada?.some((c) => !tieneDecimalesMaximos(c.porcentaje, CUOTAS_PORCENTAJE_DECIMALES_ESTANDAR))) {
      throw new DomainError("El porcentaje admite hasta 2 decimales", API_ERROR_CODES.VALIDATION, 400);
    }
    /* Por porcentaje; en stands y auspicios, si llega el monto sin IGV de cada cuota, ese manda. El plan guardado conserva su modo al regenerar. */
    const modoCuotas: ModoCuotas = usandoPlanPersistido
      ? (planGuardadoPorMonto ? MODOS_CUOTAS.MONTO : MODOS_CUOTAS.PORCENTAJE)
      : modoCuotasSolicitado(detalle.tipo, cuotasEntrada ?? []);
    const configCuotasEmpresa = empresa?.configCuotas
      ?? (emailPropietario ? (await this.auth.findPerfilByEmail(emailPropietario).catch(() => null))?.empresa?.configCuotas : null)
      ?? null;
    const moneda: MonedaContrato = esMonedaContrato(detalle.moneda) ? detalle.moneda : MONEDAS_CONTRATO.USD;
    const tipoCambio = detalle.tipoCambio ?? 1;
    if (moneda === MONEDAS_CONTRATO.PEN && !tipoCambioValido(tipoCambio)) {
      throw new DomainError("La solicitud no tiene un tipo de cambio valido para soles.", API_ERROR_CODES.CONFLICT, 409);
    }
    /* Auspicios (ya convertidos a la moneda de la solicitud al crearla) suman al neto de lista. */
    const auspiciosContrato = detalle.auspicios ?? [];
    const netoLista = redondear2(
      convertirNeto(detalle.precio ?? 0, moneda, tipoCambio) +
        auspiciosContrato.reduce((suma, a) => suma + a.importeContrato, 0),
    );
    const planPersistido = detalle.planCuotas;
    let descuentoTipo = input.descuentoTipo ?? planPersistido?.descuentoTipo ?? TIPOS_DESCUENTO.PORCENTAJE;
    let descuentoValor = input.descuentoValor ?? planPersistido?.descuentoValor ?? planPersistido?.descuentoPorcentaje ?? 0;
    let descuentoPorcentaje = 0;
    let neto: number;
    let descuentosDetalle = planPersistido?.descuentosPorStand ?? null;

    if (input.descuentosPorStand) {
      if (!isAdmin) {
        throw new DomainError("Solo un administrador puede modificar el descuento del plan.", API_ERROR_CODES.FORBIDDEN, 403);
      }
      if (input.descuentoTipo !== undefined || input.descuentoValor !== undefined) {
        throw new DomainError("No se puede combinar descuento global con descuento por stand.", API_ERROR_CODES.VALIDATION, 400);
      }
      if (auspiciosContrato.length > 0) {
        throw new DomainError("Las solicitudes con auspicios solo admiten descuento global.", API_ERROR_CODES.VALIDATION, 400);
      }
      const stands = detalle.standsDetalle ?? [];
      if (stands.length === 0 || stands.length !== input.descuentosPorStand.length) {
        throw new DomainError("El descuento por stand no coincide con los stands de la solicitud.", API_ERROR_CODES.VALIDATION, 400);
      }
      const detalles: NonNullable<typeof descuentosDetalle> = [];
      for (const stand of stands) {
        const item = input.descuentosPorStand.find((descuento) => descuento.standCode === stand.standCode);
        if (!item) {
          throw new DomainError(`Falta el descuento del stand ${stand.standCode}.`, API_ERROR_CODES.VALIDATION, 400);
        }
        const precio = convertirNeto(stand.precio ?? 0, moneda, tipoCambio);
        const valido = item.tipo === TIPOS_DESCUENTO.PORCENTAJE
          ? descuentoPorcentajeValido(item.valor)
          : descuentoMontoValido(precio, item.valor);
        if (!valido) {
          throw new DomainError(`El descuento del stand ${stand.standCode} es invalido.`, API_ERROR_CODES.VALIDATION, 400);
        }
        const descuento = item.tipo === TIPOS_DESCUENTO.PORCENTAJE
          ? redondear2(precio - aplicarDescuentoNeto(precio, item.valor))
          : redondear2(item.valor);
        const netoStand = item.tipo === TIPOS_DESCUENTO.PORCENTAJE
          ? aplicarDescuentoNeto(precio, item.valor)
          : aplicarDescuentoMonto(precio, item.valor);
        detalles.push({
          standId: stand.standCode,
          standCode: stand.standCode,
          precio,
          tipo: item.tipo,
          valor: item.valor,
          porcentaje: item.tipo === TIPOS_DESCUENTO.PORCENTAJE
            ? item.valor
            : redondear2(precio > 0 ? (descuento * 100) / precio : 0),
          descuentoMonto: descuento,
          neto: netoStand,
        });
      }
      descuentoTipo = TIPOS_DESCUENTO.POR_STAND;
      descuentoValor = 0;
      descuentoPorcentaje = 0;
      descuentosDetalle = detalles;
      neto = redondear2(detalles.reduce((total, detalleStand) => total + detalleStand.neto, 0));
    } else {
      if ((input.descuentoTipo !== undefined || input.descuentoValor !== undefined) && !isAdmin) {
        throw new DomainError("Solo un administrador puede modificar el descuento del plan.", API_ERROR_CODES.FORBIDDEN, 403);
      }
      if (descuentoTipo === TIPOS_DESCUENTO.PORCENTAJE && !descuentoPorcentajeValido(descuentoValor)) {
        throw new DomainError("El porcentaje de descuento es invalido.", API_ERROR_CODES.VALIDATION, 400);
      }
      if (descuentoTipo === TIPOS_DESCUENTO.MONTO && !descuentoMontoValido(netoLista, descuentoValor)) {
        throw new DomainError("El monto de descuento es invalido o supera el neto.", API_ERROR_CODES.VALIDATION, 400);
      }
      const descuentoPorStandSinInput =
        descuentoTipo === TIPOS_DESCUENTO.POR_STAND &&
        input.descuentoTipo === undefined &&
        input.descuentoValor === undefined;
      const descuentoMontoGuardado = planPersistido?.descuentoMonto ?? 0;
      if (descuentoPorStandSinInput && !descuentoMontoValido(netoLista, descuentoMontoGuardado)) {
        throw new DomainError("El descuento por stand del plan es invalido o supera el neto.", API_ERROR_CODES.VALIDATION, 400);
      }
      descuentoPorcentaje = descuentoTipo === TIPOS_DESCUENTO.PORCENTAJE ? descuentoValor : 0;
      neto = descuentoPorStandSinInput
        ? aplicarDescuentoMonto(netoLista, descuentoMontoGuardado)
        : descuentoTipo === TIPOS_DESCUENTO.MONTO
          ? aplicarDescuentoMonto(netoLista, descuentoValor)
          : aplicarDescuentoNeto(netoLista, descuentoPorcentaje);
      descuentosDetalle = descuentoTipo === TIPOS_DESCUENTO.POR_STAND
        ? (planPersistido?.descuentosPorStand ?? null)
        : null;
    }

    const { importes, plan, porcentajes, modalidad } = this.calcularPlan(
      neto,
      cuotasSolicitadas,
      {
        permitirPersonalizado: isAdmin || usandoPlanPersistido || input.cronogramaLibre === true,
        configCuotas: configCuotasEmpresa,
        modalidadPersistida: usandoPlanPersistido ? detalle.planCuotas?.modalidad : undefined,
        porMonto: modoCuotas === MODOS_CUOTAS.MONTO ? { moneda } : undefined,
      },
    );
    const planParaTabla = descuentosDetalle
      ? { ...(planPersistido ?? { modalidad: "", cuotas: [] }), descuentosPorStand: descuentosDetalle }
      : planPersistido;
    /* Plantilla persistida en la solicitud: toda (re)generacion la respeta. */
    const tipoContrato = resolverTipoContrato(detalle.tipoContrato, detalle.tipo);
    const tablaEconomica = esContratoOperador(tipoContrato)
      ? this.construirTablaEconomica({
          stands: detalle.standsDetalle,
          auspicios: auspiciosContrato,
          plan: planParaTabla,
          moneda,
          tipoCambio,
          netoLista,
          neto,
          igv: importes.igv,
          total: importes.total,
          descuentoTipo,
          descuentoValor,
        })
      : undefined;

    const planSolicitud: PlanCuotasSolicitud = {
      modalidad,
      cuotas: plan,
      ...(modoCuotas === MODOS_CUOTAS.MONTO ? { modoCuotas } : {}),
      moneda,
      tipoCambio,
      descuentoPorcentaje,
      descuentoTipo,
      descuentoValor,
      ...(descuentosDetalle ? { descuentosPorStand: descuentosDetalle } : {}),
      netoLista,
      descuentoMonto: redondear2(netoLista - neto),
      netoDescontado: neto,
      igv: importes.igv,
      total: importes.total,
    };

    const renderizar = async (): Promise<{ generado: ContratoGenerado; documento: DocumentoContrato }> => {
      const base = `contrato-${(detalle.standCode || input.solicitudId.slice(0, 8)).replace(/[^A-Za-z0-9_-]/g, "")}-${Date.now()}`;
      const generado = await this.renderContrato({
        idioma,
        empresa,
        empresaFallback: detalle.empresa,
        modulos,
        gruposPabellon,
        importes,
        plan,
        porcentajes,
        modalidad,
        moneda,
        tipoContrato,
        /* El contacto comercial de la reserva se conserva aunque quien regenera envie sus propios datos. */
        contrato: titular
          ? { ...titular.datos, correoContacto: titular.datos.correoContacto || input.contrato?.correoContacto?.trim() || contratoSnapshot?.correoContacto }
          : input.contrato
            ? { ...input.contrato, correoContacto: input.contrato.correoContacto?.trim() || contratoSnapshot?.correoContacto }
            : contratoSnapshot,
        terceroPagador: titular?.pagador ?? null,
        ocultarFechasCuotas: detalle.ocultarFechasCuotas === true,
        pais: empresasPabellon?.contrato.pais ?? detalle.pais ?? null,
        tablaEconomica,
        auspicios: auspiciosContrato,
        esFirma: input.esFirma === true,
        firmaExhibidorBase64: input.firmaExhibidorBase64,
        sellosFirmantes: input.sellosFirmantes,
        estamparFirmas: input.estamparFirmas,
        base,
      });
      const etiquetaContrato = idioma === IDIOMAS.EN ? "Exhibition contract" : "Contrato de exhibicion";
      return {
        generado,
        documento: {
          url: generado.pdfUrl ?? generado.docxUrl,
          nombre: `${etiquetaContrato} (${porcentajes.map((c) => `${porcentajeVisible(c)}%`).join(" / ")}).${generado.pdfUrl ? "pdf" : "docx"}`,
        },
      };
    };

    return { plan: planSolicitud, planVigente: detalle.planCuotas ?? null, renderizar };
  }

  /** Titular del contrato de la solicitud y las empresas entre las que el admin puede elegir. */
  async consultarTitular(input: { solicitudId: string; userPermissions: string[] }): Promise<ContratoTitularInfo> {
    this.exigirAdminTitular(input.userPermissions);
    const detalle = await this.solicitudes.detalle(input.solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    return this.infoTitular(detalle);
  }

  /**
   * Cambia el titular del contrato (caso especial) y regenera el contrato del administrador.
   * Si la regeneracion falla, el titular vuelve al anterior para no dejar la solicitud a medias.
   */
  async cambiarTitular(input: {
    solicitudId: string;
    titular: ContratoTitular;
    actor: string | null;
    userEmail?: string;
    userSub: string;
    userPermissions: string[];
  }): Promise<ContratoTitularInfo & { contrato: ContratoGenerado | null }> {
    this.exigirAdminTitular(input.userPermissions);
    const detalle = await this.solicitudes.detalle(input.solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    const info = await this.infoTitular(detalle);
    if (info.titular === input.titular) return { ...info, contrato: null };
    if (info.motivoNoEditable) {
      throw new DomainError(MOTIVOS_CONTRATO_TITULAR_MENSAJES[info.motivoNoEditable], API_ERROR_CODES.CONFLICT, 409);
    }
    if (input.titular === CONTRATO_TITULARES.SOLICITANTE) {
      if (info.motivoNoSolicitante) {
        throw new DomainError(MOTIVOS_CONTRATO_TITULAR_MENSAJES[info.motivoNoSolicitante], API_ERROR_CODES.CONFLICT, 409);
      }
      if (info.solicitante?.faltantes.length) {
        throw new DomainError(mensajeFaltantesEmpresaTitular(info.solicitante.faltantes), API_ERROR_CODES.CONFLICT, 409);
      }
    }

    const anterior = esContratoTitular(detalle.contratoTitular) ? detalle.contratoTitular : null;
    const nuevo = input.titular === CONTRATO_TITULARES.SOLICITANTE ? CONTRATO_TITULARES.SOLICITANTE : null;
    await this.solicitudes.guardarContratoTitular(input.solicitudId, nuevo, input.actor);
    try {
      const contrato = await this.generar({
        solicitudId: input.solicitudId,
        userEmail: input.userEmail,
        userSub: input.userSub,
        userPermissions: input.userPermissions,
      });
      return { ...info, titular: input.titular, contrato };
    } catch (err) {
      await this.solicitudes.guardarContratoTitular(input.solicitudId, anterior, input.actor).catch(() => {});
      throw err;
    }
  }

  /** Solo el administrador elige el titular del contrato. */
  private exigirAdminTitular(permisos: string[]): void {
    const isAdmin = permisos.includes(PERMISSIONS.ADMIN_FULL) || permisos.includes(PERMISSIONS.SOLICITUDES_UPLOAD);
    if (!isAdmin) {
      throw new DomainError("Solo un administrador puede elegir el titular del contrato.", API_ERROR_CODES.FORBIDDEN, 403);
    }
  }

  /** Empresa de facturacion (snapshot) y empresa de la cuenta del cliente, con lo que impide elegir cada una. */
  private async infoTitular(detalle: SolicitudRow): Promise<ContratoTitularInfo> {
    const datosReserva = typeof this.solicitudes.datosReservaIImp === "function"
      ? await this.solicitudes.datosReservaIImp(detalle.id).catch(() => null)
      : null;
    const df = datosReserva?.datosFacturacion ?? null;
    const facturacion = df?.razonSocial?.trim() && df.numeroDocumento?.trim()
      ? { razonSocial: df.razonSocial.trim(), ruc: df.numeroDocumento.trim() }
      : null;
    const empresaId = detalle.email ? await this.auth.findEmpresaIdDeUsuario(detalle.email).catch(() => null) : null;
    const empresa = empresaId ? await this.empresas.findById(empresaId).catch(() => null) : null;
    const solicitante = empresa
      ? { razonSocial: empresa.razonSocial, ruc: empresa.ruc, faltantes: camposFaltantesEmpresaTitular(empresa) }
      : null;
    const motivoNoSolicitante = !facturacion
      ? MOTIVOS_CONTRATO_TITULAR.SIN_DATOS_FACTURACION
      : !solicitante
        ? MOTIVOS_CONTRATO_TITULAR.SIN_EMPRESA_CUENTA
        : normalizarDocumentoEmpresa(solicitante.ruc) === normalizarDocumentoEmpresa(facturacion.ruc)
          ? MOTIVOS_CONTRATO_TITULAR.MISMA_EMPRESA
          : null;
    return {
      solicitudId: detalle.id,
      titular: titularEfectivo(detalle),
      facturacion,
      solicitante,
      motivoNoEditable: motivoNoCambiarTitular(detalle),
      motivoNoSolicitante,
    };
  }

  /**
   * Datos del contrato cuando la empresa de la cuenta es la titular: sus datos de Perfil >
   * Empresa y representante, y la empresa de facturacion como tercero pagador.
   */
  private titularSolicitante(
    empresaCuenta: EmpresaEntity | null,
    facturacion: DatosFacturacionSolicitud | null,
  ): { datos: DatosContrato; pagador: TerceroPagadorContrato | null } {
    if (!empresaCuenta) {
      throw new DomainError(
        MOTIVOS_CONTRATO_TITULAR_MENSAJES[MOTIVOS_CONTRATO_TITULAR.SIN_EMPRESA_CUENTA],
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    const faltantes = camposFaltantesEmpresaTitular(empresaCuenta);
    if (faltantes.length > 0) {
      throw new DomainError(mensajeFaltantesEmpresaTitular(faltantes), API_ERROR_CODES.CONFLICT, 409);
    }
    return { datos: this.datosContratoDeEmpresa(empresaCuenta), pagador: this.pagadorDeFacturacion(facturacion) };
  }

  /** Datos del contrato tomados de la ficha de la empresa. */
  private datosContratoDeEmpresa(empresa: EmpresaEntity): DatosContrato {
    return {
      razonSocial: empresa.razonSocial,
      ruc: empresa.ruc,
      direccion: empresa.direccionFiscal ?? undefined,
      representante: empresa.representanteLegalNombre ?? undefined,
      tipoDocumentoRepresentante: empresa.representanteLegalTipoDocumento,
      representanteDni: empresa.representanteLegalDni ?? undefined,
      partidaElectronica: empresa.partidaElectronica ?? undefined,
    };
  }

  /** Empresa de facturacion como tercero pagador del contrato. */
  private pagadorDeFacturacion(facturacion: DatosFacturacionSolicitud | null): TerceroPagadorContrato | null {
    const razonSocial = facturacion?.razonSocial?.trim();
    const ruc = facturacion?.numeroDocumento?.trim();
    return razonSocial && ruc ? { razonSocial, ruc, domicilio: facturacion?.direccion?.trim() || null } : null;
  }

  /**
   * Pabellones con dos empresas guardadas en la solicitud: la que firma y los datos de la que factura. null = la misma
   * empresa hace las dos cosas (o no es un pabellon) y rige el flujo normal.
   */
  private async empresasDeSolicitud(
    detalle: SolicitudRow,
    facturacion: DatosFacturacionSolicitud | null,
  ): Promise<EmpresasParaContrato | null> {
    if (!detalle.contratoEmpresaId || !admiteEmpresasContrato(detalle.tipo)) return null;
    const contrato = await this.empresas.findById(detalle.contratoEmpresaId);
    if (!contrato || !facturacion) {
      throw new DomainError(
        "No se encontró la empresa del contrato o los datos de facturación de la solicitud. Revísalos en Ver detalle > Contrato.",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    return { contrato, facturacion, distintas: true };
  }

  /** Pabellones: el contrato sale con la ficha de la empresa que firma; si factura otra, figura solo como quien paga. */
  private titularPabellon(empresas: EmpresasParaContrato): { datos: DatosContrato; pagador: TerceroPagadorContrato | null } {
    const datos = this.datosContratoDeEmpresa(empresas.contrato);
    const correoFirma = empresas.distintas ? correoContactoEmpresa(empresas.contrato) : empresas.facturacion.email?.trim();
    return {
      datos: { ...datos, correoContacto: correoFirma || undefined },
      pagador: empresas.distintas ? this.pagadorDeFacturacion(empresas.facturacion) : null,
    };
  }

  /**
   * Regenera el contrato desde la plantilla cuando el SGC observa el contrato.
   * Se ejecuta como sistema (sin depender de una sesion del Asociado) y habilita
   * la firma del cliente para la nueva version.
   */
  async regenerarContratoParaSgc(solicitudId: string): Promise<ContratoGenerado> {
    const detalle = await this.solicitudes.detalle(solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    const generado = await this.generar({
      solicitudId,
      userPermissions: [PERMISSIONS.ADMIN_FULL],
      userSub: detalle.userId ?? "system",
      userEmail: detalle.email ?? undefined,
    });
    await this.solicitudes.habilitarContrato(solicitudId);
    return generado;
  }

  /**
   * Regenera el contrato de las solicitudes de una empresa cuando cambia la lista
   * de representantes adicionales (0->1, 1->0, reemplazos...). Crea una NUEVA
   * version del contrato del administrador y habilita la firma; el firmado
   * anterior queda como historial (no se elimina ni se invalida).
   */
  async regenerarPorCambioRepresentantes(empresaId: string): Promise<number> {
    const empresa = await this.empresas.findById(empresaId).catch(() => null);
    if (!empresa) return 0;
    const ids = await this.solicitudes.listarIdsPorEmpresa(
      empresa.id,
      empresa.ruc ?? null,
      empresa.sieCode ?? null,
    );
    let regeneradas = 0;
    for (const solicitudId of ids) {
      const detalle = await this.solicitudes.detalle(solicitudId).catch(() => null);
      if (!detalle) continue;
      if (
        detalle.estadoSolicitud !== ESTADOS_SOLICITUD.PENDIENTE &&
        detalle.estadoSolicitud !== ESTADOS_SOLICITUD.OBSERVADO
      ) {
        continue;
      }
      /* Pabellones: corregir la ficha no anula un contrato ya firmado (se firma en papel, fuera del portal). */
      if (admiteEmpresasContrato(detalle.tipo) && contratoPabellonFirmado(detalle.docsAdjuntos)) continue;
      try {
        await this.generar({
          solicitudId,
          userPermissions: [PERMISSIONS.ADMIN_FULL],
          userSub: detalle.userId ?? "system",
          userEmail: detalle.email ?? undefined,
          registrarContrato: true,
        });
        await this.solicitudes.habilitarContrato(solicitudId).catch(() => undefined);
        if (detalle.userId) {
          await this.solicitudes
            .crearAlertaReserva({
              userId: detalle.userId,
              solicitudId,
              tipo: "reserva",
              clave: ALERTA_CLAVES.CONTRATO_REGENERADO_REPRESENTANTES,
              datos: { stands: detalle.standCode ?? solicitudId },
              url: "/dashboard/mis-solicitudes",
            })
            .catch(() => undefined);
        }
        regeneradas += 1;
      } catch {
        /* Una solicitud que no se pueda regenerar no rompe el guardado de representantes. */
      }
    }
    return regeneradas;
  }

  /**
   * Borrador del contrato (paso Contrato del wizard): genera el DOCX/PDF con los stands
   * seleccionados y las cuotas configuradas SIN crear la solicitud ni persistir nada.
   * La solicitud recien se crea al enviar la reserva (paso Confirmar).
   */
  async generarBorrador(input: GenerarBorradorInput): Promise<ContratoGenerado> {
    const empresaId = await this.auth.findEmpresaIdDeUsuario(input.email).catch(() => null);
    const empresa = empresaId ? await this.empresas.findById(empresaId) : null;
    const idioma: Idioma = input.idioma ?? (await resolverIdiomaDestinatario(this.auth, input.email));

    const filas = await Promise.all(input.standIds.map((id) => this.gess.findById(id)));
    const stands = filas.filter((s): s is NonNullable<typeof s> => s !== null);
    if (stands.length !== input.standIds.length) {
      throw new DomainError("Algun stand seleccionado ya no esta disponible.", API_ERROR_CODES.CONFLICT, 409);
    }
    const { modulos, gruposPabellon } = await this.construirModulos(
      stands.map((s) => ({
        bloqueId: s.bloqueId ?? s.standCode,
        codigoComercial: s.standCode,
        tipoStand: s.tipoStand,
        area: areaComercialStand(s),
        pabellon: null,
      })),
    );
    const moneda: MonedaContrato = input.moneda ?? MONEDAS_CONTRATO.USD;
    let tipoCambio = 1;
    if (moneda === MONEDAS_CONTRATO.PEN) {
      const eventoId = stands[0]?.eventoId;
      const evento = eventoId && this.eventoRepo ? await this.eventoRepo.findById(eventoId).catch(() => null) : null;
      const tcEvento = evento?.tipoCambio;
      if (!tipoCambioValido(tcEvento)) {
        throw new DomainError("El evento no tiene un tipo de cambio configurado para contratos en soles.", API_ERROR_CODES.CONFLICT, 409);
      }
      tipoCambio = tcEvento;
    }
    const netoUsd = stands.reduce((sum, s) => sum + resolverPrecioStand(s), 0);
    const neto = convertirNeto(netoUsd, moneda, tipoCambio);
    const configCuotasEmpresa = empresa?.configCuotas
      ?? (await this.auth.findPerfilByEmail(input.email).catch(() => null))?.empresa?.configCuotas
      ?? null;
    const { importes, plan, porcentajes, modalidad } = this.calcularPlan(neto, input.cuotas, {
      configCuotas: configCuotasEmpresa,
    });

    const codigos = stands.map((s) => s.standCode).join("-").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60);
    const base = `contrato-borrador-${codigos || "stands"}-${Date.now()}`;
    return this.renderContrato({
      idioma,
      empresa,
      empresaFallback: null,
      modulos,
      gruposPabellon,
      importes,
      plan,
      porcentajes,
      modalidad,
      moneda,
      firmaExhibidorBase64: input.firmaExhibidorBase64,
      contrato: input.contrato,
      /* El borrador es de una solicitud regular nueva (wizard del mapa): ya nace sin fechas visibles. */
      ocultarFechasCuotas: ocultaFechasCuotasAlCrear(null),
      estamparFirmas: Boolean(input.firmaExhibidorBase64),
      base,
    });
  }

  /** Firma digital del BORRADOR: estampa la firma del perfil sin crear solicitud. */
  async firmarBorrador(input: FirmarBorradorInput): Promise<ContratoFirmado> {
    const perfil = await this.auth.findPerfilByEmail(input.email);
    if (!perfil?.firmaUrl) {
      throw new DomainError("Antes de firmar digitalmente, sube tu firma (imagen) en tu Perfil.", API_ERROR_CODES.VALIDATION, 409);
    }
    const imagen = await this.leerImagenFirma(perfil.firmaUrl);
    const png = await sharp(imagen).resize({ width: 480, withoutEnlargement: true }).png().toBuffer();
    const generado = await this.generarBorrador({ ...input, firmaExhibidorBase64: png.toString("base64") });
    return { docxUrl: generado.docxUrl, pdfUrl: generado.pdfUrl, nombre: generado.nombre };
  }

  /** Valida cuotas y calcula importes/plan (montos siempre desde el precio en BD). */
  private calcularPlan(
    neto: number,
    cuotas?: CuotaSolicitada[],
    opciones?: {
      permitirPersonalizado?: boolean;
      configCuotas?: ConfigCuotasEmpresa | null;
      modalidadPersistida?: string;
      /** Plan por monto (stands y auspicios): el monto sin IGV de cada cuota manda y el porcentaje es informativo. */
      porMonto?: { moneda: string };
    },
  ): {
    importes: ReturnType<typeof calcularImportes>;
    plan: ReturnType<typeof planCuotasConFechas>;
    porcentajes: number[];
    modalidad: string;
  } {
    if (!(neto > 0)) {
      throw new DomainError("El stand no tiene un precio configurado; contacta a Facturacion del IIMP.", API_ERROR_CODES.CONFLICT, 409);
    }
    const importes = calcularImportes(neto);
    const porcentajes = (cuotas ?? []).map((c) => c.porcentaje);
    const fechas = (cuotas ?? []).map((c) => c.fechaVencimiento);
    if (porcentajes.length === 0) {
      throw new DomainError("Configura las cuotas de pago antes de generar el contrato.", API_ERROR_CODES.VALIDATION, 400);
    }

    const programadas = (cuotas ?? []).map((c) => ({ porcentaje: c.porcentaje, fechaVencimiento: c.fechaVencimiento }));
    const permitirPersonalizado = opciones?.permitirPersonalizado === true;
    const configCuotas = opciones?.configCuotas ?? null;
    const usaConfigEmpresa = !permitirPersonalizado && configCuotasValida(configCuotas);
    /*
     * En modo personalizado (admin o snapshot persistido) el maximo no es 3: el plan
     * persistido de una empresa puede tener hasta 9 cuotas. Nunca se acepta mas que
     * el limite del IIMP.
     */
    const maxCuotas = permitirPersonalizado
      ? Math.min(
          MAX_CUOTAS_PERSONALIZADAS,
          Math.max(MAX_CUOTAS_PAGO, cuotas?.length ?? 0, configCuotas?.maxCuotas ?? 0),
        )
      : usaConfigEmpresa
        ? (configCuotas?.maxCuotas ?? MAX_CUOTAS_PAGO)
        : MAX_CUOTAS_PAGO;

    if (porcentajes.length > maxCuotas || !porcentajesValidos(porcentajes, maxCuotas)) {
      throw new DomainError(
        `Configuracion de cuotas invalida (maximo ${maxCuotas} cuotas que suman 100%).`,
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }

    if (!permitirPersonalizado) {
      if (usaConfigEmpresa) {
        if (!cuotasCoincidenConfig(programadas, configCuotas)) {
          throw new DomainError(
            "El cronograma no coincide con las cuotas y fechas configuradas por el IIMP para tu empresa.",
            API_ERROR_CODES.VALIDATION,
            400,
          );
        }
      } else if (!cronogramaValido(programadas)) {
        throw new DomainError(
          "Selecciona una modalidad de pago valida: 1 cuota (100%), 2 cuotas (50/50) o 3 cuotas (40/30/30), con las fechas vigentes del cronograma.",
          API_ERROR_CODES.VALIDATION,
          400,
        );
      }
    } else if (!fechasCuotasEstructuralmenteValidas(fechas)) {
      throw new DomainError("Las fechas del cronograma no son validas o no estan en orden.", API_ERROR_CODES.VALIDATION, 400);
    }

    const plan = opciones?.porMonto
      ? planPorMontoValidado(cuotas ?? [], importes.valorVenta, opciones.porMonto.moneda)
      : planCuotasConFechas(importes.total, porcentajes, fechas);
    if (plan.some((c) => c.monto < CUOTA_MONTO_MINIMO)) {
      throw new DomainError(`Cada cuota debe ser de al menos ${CUOTA_MONTO_MINIMO.toFixed(2)} en la moneda del contrato.`, API_ERROR_CODES.VALIDATION, 400);
    }
    /* En el plan por monto los porcentajes informativos los calcula el servidor desde los montos. */
    const porcentajesPlan = opciones?.porMonto ? plan.map((c) => c.porcentaje) : porcentajes;
    const modalidad = opciones?.modalidadPersistida
      ?? (usaConfigEmpresa ? MODOS_PAGO.PERSONALIZADO : modalidadDeCuotas(porcentajesPlan));
    return { importes, plan, porcentajes: porcentajesPlan, modalidad };
  }

  /** Detalle economico por stand para el Anexo 1 de Pabellones Internacionales. */
  private construirTablaEconomica(params: {
    stands: Array<{ standCode: string; tipoStand?: string | null; precio?: number }> | undefined;
    /** Auspicios: filas del Anexo con su importe ya expresado en la moneda del contrato. */
    auspicios?: Array<{ codAuspicio: number; nombre: string; importeContrato: number }>;
    plan?: PlanCuotasSolicitud | null;
    moneda: MonedaContrato;
    tipoCambio: number;
    netoLista: number;
    neto: number;
    igv: number;
    total: number;
    descuentoTipo: string;
    descuentoValor: number;
  }): TablaEconomicaData {
    const stands = params.stands ?? [];
    const aCentavos = (valor: number) => Math.round((valor + Number.EPSILON) * 100);
    const monto = (valor: number) => numberUtils.numero(redondear2(valor), { decimales: 2 });
    const filasBase = [
      ...stands.map((stand) => ({
        standCode: stand.standCode,
        tipo: labelTipoStand(stand.tipoStand) ?? "Stand",
        precioCents: aCentavos(convertirNeto(stand.precio ?? 0, params.moneda, params.tipoCambio)),
      })),
      ...(params.auspicios ?? []).map((auspicio) => ({
        standCode: auspicio.nombre,
        tipo: "Auspicio",
        precioCents: aCentavos(auspicio.importeContrato),
      })),
    ];
    const totalPrecioCents = filasBase.reduce((total, fila) => total + fila.precioCents, 0);
    const totalDescuentoCents = Math.max(0, aCentavos(redondear2(params.netoLista - params.neto)));
    const detallePorStand = new Map(
      (params.plan?.descuentosPorStand ?? [])
        .filter((detalle) => Boolean(detalle.standCode))
        .map((detalle) => [detalle.standCode as string, detalle]),
    );
    const descuentos = filasBase.map((fila) => {
      const detalle = detallePorStand.get(fila.standCode);
      if (detalle) return Math.min(fila.precioCents, Math.max(0, aCentavos(detalle.descuentoMonto)));
      if (totalDescuentoCents === 0 || totalPrecioCents === 0) return 0;
      return Math.min(fila.precioCents, Math.round((fila.precioCents * totalDescuentoCents) / totalPrecioCents));
    });
    const ajustarDescuentos = (delta: number) => {
      for (let index = descuentos.length - 1; index >= 0 && delta !== 0; index -= 1) {
        const precio = filasBase[index]?.precioCents ?? 0;
        const actual = descuentos[index] ?? 0;
        const capacidad = delta > 0 ? precio - actual : actual;
        const movimiento = Math.min(capacidad, Math.abs(delta));
        if (movimiento <= 0) continue;
        descuentos[index] = actual + (delta > 0 ? movimiento : -movimiento);
        delta += delta > 0 ? -movimiento : movimiento;
      }
    };
    ajustarDescuentos(totalDescuentoCents - descuentos.reduce((total, valor) => total + valor, 0));
    const netos = filasBase.map((fila, index) => Math.max(0, fila.precioCents - (descuentos[index] ?? 0)));
    const totalNetoCents = netos.reduce((total, valor) => total + valor, 0);
    const igvCents = aCentavos(params.igv);
    const igvPorFila = netos.map((neto) =>
      totalNetoCents > 0 ? Math.round((neto * igvCents) / totalNetoCents) : 0,
    );
    const ajusteIgv = igvCents - igvPorFila.reduce((total, valor) => total + valor, 0);
    if (igvPorFila.length > 0) {
      igvPorFila[igvPorFila.length - 1] = Math.max(0, (igvPorFila.at(-1) ?? 0) + ajusteIgv);
    }
    const filas = filasBase.map((fila, index) => {
      const detalle = detallePorStand.get(fila.standCode);
      const descuento = descuentos[index] ?? 0;
      const neto = netos[index] ?? 0;
      const final = neto + (igvPorFila[index] ?? 0);
      const porcentaje = detalle
        ? detalle.tipo === TIPOS_DESCUENTO.PORCENTAJE
          ? `${numberUtils.numero(detalle.porcentaje, { decimales: 2 })}%`
          : "-"
        : params.descuentoTipo === TIPOS_DESCUENTO.PORCENTAJE
          ? `${numberUtils.numero(params.descuentoValor, { decimales: 2 })}%`
          : "-";
      return {
        numero: String(index + 1),
        modulo: fila.standCode,
        tipo: fila.tipo,
        precio: monto(fila.precioCents / 100),
        descuento_porcentaje: porcentaje,
        descuento_monto: monto(descuento / 100),
        neto: monto(neto / 100),
        final: monto(final / 100),
      };
    });
    const componente = (esAuspicio: boolean): ComponenteEconomico => {
      let netoCents = 0;
      let igvCents = 0;
      filasBase.forEach((fila, index) => {
        if ((fila.tipo === "Auspicio") !== esAuspicio) return;
        netoCents += netos[index] ?? 0;
        igvCents += igvPorFila[index] ?? 0;
      });
      return { netoCents, igvCents, totalCents: netoCents + igvCents };
    };
    return {
      filas,
      total_precio: monto(params.netoLista),
      total_descuento: monto(totalDescuentoCents / 100),
      total_neto: monto(params.neto),
      total_final: monto(params.total),
      componentes: { auspicio: componente(true), exhibicion: componente(false) },
    };
  }

  /** Modulos del Anexo 1 + grupos por pabellon (items del plano para el recorte). */
  private async construirModulos(
    refs: Array<{ bloqueId: string; codigoComercial?: string | null; tipoStand: string | null; area?: number | null; pabellon: string | null }>,
  ): Promise<{
    modulos: Array<{ modulo: string; zona: string; tipo: string; metraje: string; frente: string; fondo: string }>;
    gruposPabellon: Map<string, { nombre: string; planoId: string; objetivos: string[]; items: PlanoItem[]; etiquetas: Record<string, string>; codigos: Record<string, string> }>;
  }> {
    const modulos: Array<{ modulo: string; zona: string; tipo: string; metraje: string; frente: string; fondo: string }> = [];
    const gruposPabellon = new Map<string, { nombre: string; planoId: string; objetivos: string[]; items: PlanoItem[]; etiquetas: Record<string, string>; codigos: Record<string, string> }>();
    const planosPorCodigo = new Map<string, Awaited<ReturnType<IPlanoRepository["detallePorCodigo"]>>>();
    for (const ref of refs) {
      const ubicacion = await this.planos.ubicacionDeBloque(ref.bloqueId);
      let frente = "";
      let fondo = "";
      let metraje = "";
      if (ubicacion) {
        const codigo = ubicacion.plano.codigo;
        if (!planosPorCodigo.has(codigo)) {
          planosPorCodigo.set(codigo, await this.planos.detallePorCodigo(codigo));
        }
        const plano = planosPorCodigo.get(codigo) ?? null;
        const tipo = plano?.tipos.find((t) => t.codigo === ubicacion.bloque.tipoCodigo);
        /* Frente y fondo: medidas del bloque en el plano 3D. */
        if (tipo) {
          frente = String(tipo.w);
          fondo = String(tipo.d);
          metraje = String(Math.round(tipo.w * tipo.d * 100) / 100);
        }
        if (plano) {
          const grupo = gruposPabellon.get(codigo) ?? {
            nombre: ubicacion.plano.nombre,
            planoId: plano.id,
            objetivos: [],
            items: construirItemsPlano(plano),
            etiquetas: Object.fromEntries(plano.tipos.map((t) => [t.codigo, t.label])),
            codigos: {} as Record<string, string>,
          };
          grupo.objetivos.push(ref.bloqueId);
          if (ref.codigoComercial) grupo.codigos[ref.bloqueId] = codigoComercialStand(ref.codigoComercial);
          gruposPabellon.set(codigo, grupo);
        }
      }
      /* Metraje: manda el area comercial (API del IIMP); el calculo del 3D solo es respaldo. */
      if (ref.area && ref.area > 0) metraje = String(Math.round(ref.area * 100) / 100);
      modulos.push({
        modulo: codigoComercialStand(ref.codigoComercial ?? ref.bloqueId),
        zona: ubicacion?.plano.nombre ?? ref.pabellon ?? "",
        tipo: ref.tipoStand ?? "",
        metraje,
        frente,
        fondo,
      });
    }
    return { modulos, gruposPabellon };
  }

  /** Render DOCX + PDF + upload (compartido por generar y generarBorrador). */
  private async renderContrato(params: {
    idioma: Idioma;
    empresa: Awaited<ReturnType<IEmpresaRepository["findById"]>>;
    empresaFallback: string | null;
    modulos: Array<{ modulo: string; zona: string; tipo: string; metraje: string; frente: string; fondo: string }>;
    gruposPabellon: Map<string, { nombre: string; planoId: string; objetivos: string[]; items: PlanoItem[]; etiquetas: Record<string, string>; codigos: Record<string, string> }>;
    importes: ReturnType<typeof calcularImportes>;
    plan: ReturnType<typeof planCuotasConFechas>;
    porcentajes: number[];
    modalidad: string;
    moneda: MonedaContrato;
    /** Plantilla del contrato; el borrador del flujo estandar no la envia (usa la estandar). */
    tipoContrato?: TipoContrato;
    /** Pais ISO alpha-2 del operador (clausulas). */
    pais?: string | null;
    /** Detalle economico por stand (Anexo 1 de Pabellones Internacionales). */
    tablaEconomica?: TablaEconomicaData;
    /** Auspicios del contrato de stands y auspicios (Anexo 1). */
    auspicios?: Array<{ nombre: string; tipo: string; importeContrato: number }>;
    /** true = el documento se genera para la firma, no como contrato previo. */
    esFirma?: boolean;
    firmaExhibidorBase64?: string;
    /** Datos del exhibidor capturados en el wizard (prioridad sobre la empresa local). */
    contrato?: DatosContrato | null;
    /** Empresa de facturacion que paga cuando el titular es la empresa solicitante (Anexo 2). */
    terceroPagador?: TerceroPagadorContrato | null;
    /** true = el cronograma del Anexo 2 muestra solo porcentaje y monto de cada cuota, sin su fecha de vencimiento. */
    ocultarFechasCuotas?: boolean;
    /** Sellos vectoriales (uno por firmante, principal primero). */
    sellosFirmantes?: SelloVectorialFirma[];
    /** true = estampar imagenes reales de firma (solo al firmar). */
    estamparFirmas?: boolean;
    base: string;
  }): Promise<ContratoGenerado> {
    const { idioma, empresa, modulos, gruposPabellon, importes, plan, firmaExhibidorBase64, base } = params;
    const tipoContrato = params.tipoContrato ?? TIPOS_CONTRATO.ESTANDAR;
    const formatoOperador = esContratoOperador(tipoContrato);
    const esCompleto = params.modalidad === MODOS_PAGO.COMPLETO;
    const esMitad = params.modalidad === MODOS_PAGO.CUOTAS;
    const esTresCuotas = params.modalidad === MODOS_PAGO.TRES_CUOTAS;
    const esPersonalizado = params.modalidad === MODOS_PAGO.PERSONALIZADO;
    const fechaCorta = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "");
    /* Acuerdo PERUMIN 38: en las solicitudes regulares nuevas el cliente no ve la fecha de vencimiento de cada cuota. */
    const mostrarFechaCuota = params.ocultarFechasCuotas !== true;
    const fechaCuota = (iso: string | null) => (mostrarFechaCuota ? fechaCorta(iso) : "");

    const hoy = dateUtils.now();
    const fechaFirma = `${String(hoy.getDate()).padStart(2, "0")}/${String(hoy.getMonth() + 1).padStart(2, "0")}/${hoy.getFullYear()}`;

    /* Copy insertado en el contrato: en ingles no debe filtrarse espanol. */
    const esContratoEn = idioma === IDIOMAS.EN;
    const mesesEs = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    const mesesEn = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const fechaFirmaTexto = esContratoEn
      ? `${String(hoy.getDate()).padStart(2, "0")} ${mesesEn[hoy.getMonth()]} ${hoy.getFullYear()}`
      : `${String(hoy.getDate()).padStart(2, "0")} de ${mesesEs[hoy.getMonth()]} de ${hoy.getFullYear()}`;
    const textoUbicacionGeneral = esContratoEn ? "General location - Pavilions map" : "Ubicacion general - Mapa de pabellones";
    const textoObjetoSocial = esContratoEn ? "activities related to its line of business" : "actividades propias de su giro comercial";
    const textoActividad = esContratoEn ? "exhibition of products and services" : "exhibicion de productos y servicios";
    const textoCargoRepresentante = esContratoEn ? "Legal Representative" : "Representante Legal";

    /*
     * Imagenes del Anexo 1: una por pabellon, generadas en el SERVIDOR con los mismos
     * datos del plano (util compartida con el portal) y rasterizadas con sharp.
     */
    const planosData: Array<{
      imagen_plano: string;
      pabellon: string;
      version: string;
      fecha: string;
      ancho: number;
      alto: number;
    }> = [];
    for (const grupo of gruposPabellon.values()) {
      try {
        const { svg, encontrado } = construirSvgRecorte(grupo.items, grupo.objetivos, {
          etiquetas: grupo.etiquetas,
          codigos: grupo.codigos,
          ...(formatoOperador ? { anchoSalida: ANCHO_SALIDA_OPERADOR } : {}),
        });
        if (!encontrado) continue;
        const png = await sharp(Buffer.from(svg)).png().toBuffer();
        const meta = await sharp(png).metadata();
        planosData.push({
          imagen_plano: png.toString("base64"),
          pabellon: grupo.nombre,
          version: "1",
          fecha: fechaFirma,
          ancho: meta.width ?? 0,
          alto: meta.height ?? 0,
        });
      } catch { /* imagen omitida: el contrato sigue siendo valido */ }
    }

    /*
     * Ubicacion general: el mapa macro del evento con la(s) seccion(es) de los
     * pabellones del contrato resaltadas (imagen previa a los recortes).
     */
    try {
      const hijosPorMacro = new Map<string, { macroId: string; planosHijoIds: string[] }>();
      for (const grupo of gruposPabellon.values()) {
        const macros = await this.planos.macrosQueContienen(grupo.planoId);
        const macro = macros[0];
        if (!macro) continue;
        const acc = hijosPorMacro.get(macro.id) ?? { macroId: macro.id, planosHijoIds: [] };
        acc.planosHijoIds.push(grupo.planoId);
        hijosPorMacro.set(macro.id, acc);
      }
      for (const { macroId, planosHijoIds } of hijosPorMacro.values()) {
        const macro = await this.planos.detalle(macroId);
        if (!macro) continue;
        const jpg = await renderizarMacroConSecciones(
          macro,
          planosHijoIds,
          formatoOperador ? { anchoSalida: ANCHO_SALIDA_OPERADOR } : undefined,
        );
        if (!jpg) continue;
        const meta = await sharp(jpg).metadata();
        planosData.unshift({
          imagen_plano: jpg.toString("base64"),
          pabellon: textoUbicacionGeneral,
          version: "1",
          fecha: fechaFirma,
          ancho: meta.width ?? 0,
          alto: meta.height ?? 0,
        });
      }
    } catch { /* imagen de ubicacion omitida: el contrato sigue siendo valido */ }

    const monto = (valor: number) => numberUtils.numero(valor, { decimales: 2 });

    /* Datos del cuerpo del contrato: wizard (prioridad) -> empresa local -> fallback. */
    const c = params.contrato;
    const razonSocial = c?.razonSocial?.trim() || empresa?.razonSocial || params.empresaFallback || "-";
    const ruc = c?.ruc?.trim() || empresa?.ruc || "-";
    const domicilioFiscal = c?.direccion?.trim() || empresa?.direccionFiscal || "-";
    const representanteLegal = empresa?.representanteLegalNombre?.trim() || c?.representante?.trim() || "-";
    const tipoDocumentoRepresentanteCode =
      empresa?.representanteLegalTipoDocumento ||
      c?.tipoDocumentoRepresentante?.trim() ||
      TIPOS_DOCUMENTO_PERSONA.DNI;
    const tipoDocumentoRepresentante =
      TIPOS_DOCUMENTO_PERSONA_LABELS[tipoDocumentoRepresentanteCode] ?? tipoDocumentoRepresentanteCode;
    const dniRepresentante = empresa?.representanteLegalDni?.trim() || c?.representanteDni?.trim() || "-";
    const partidaElectronica = empresa?.partidaElectronica?.trim() || c?.partidaElectronica?.trim() || "";
    const representantesAdicionales = (empresa?.representantesAdicionales ?? []).map((rep) => ({
      nombre: rep.nombre,
      tipoDocumento: TIPOS_DOCUMENTO_PERSONA_LABELS[rep.tipoDocumento] ?? rep.tipoDocumento,
      documento: rep.documento,
    }));
    /*
     * Redaccion validada por Legal: los representantes firman conjuntamente y
     * comparten la misma personeria/partida. No se usa "adicionalmente comparece";
     * EL EXHIBIDOR sigue siendo la empresa (singular) y cada firma se identifica
     * como EL EXHIBIDOR con el nombre de la persona debajo.
     */
    const clausulaRepresentantes = (() => {
      const identificacionPrincipal = esContratoEn
        ? `${representanteLegal}, identified with ${tipoDocumentoRepresentante} No. ${dniRepresentante}`
        : `${representanteLegal}, identificado con ${tipoDocumentoRepresentante} N.\u00b0 ${dniRepresentante}`;
      const identificaciones = [
        identificacionPrincipal,
        ...representantesAdicionales.map(
          (rep) => `${rep.nombre}, ${esContratoEn ? "identified with" : "identificado con"} ${rep.tipoDocumento} ${esContratoEn ? "No." : "N.\u00b0"} ${rep.documento}`,
        ),
      ];
      const union =
        identificaciones.length === 1
          ? identificaciones[0]
          : `${identificaciones.slice(0, -1).join(", ")} y ${identificaciones.at(-1)}`;
      const partida = partidaElectronica.trim();
      const tienePartida = partida !== "" && partida !== "-";
      const plural = identificaciones.length === 2 ? (esContratoEn ? "both" : "ambos") : (esContratoEn ? "all" : "todos");
      const poderes = !tienePartida
        ? ""
        : esContratoEn
          ? `, ${identificaciones.length > 1 ? plural + " with powers registered under the same" : "with powers registered under"} Electronic File No. ${partida} of the Registry of Legal Entities of Lima (if applicable)`
          : `, ${identificaciones.length > 1 ? plural + " con poderes inscritos en la misma" : "con poderes inscritos en la"} Partida Electr\u00f3nica N.\u00b0 ${partida} del Registro de Personas Jur\u00eddicas de Lima (si aplica)`;
      return `${union}${poderes}`;
    })();
    const firmasRepresentantes = await this.prepararFirmasRepresentantes(
      empresa?.representantesAdicionales ?? [],
      (params.sellosFirmantes ?? []).slice(1),
      params.estamparFirmas === true,
    );
    const firmasExhibidor = [
      {
        firma: firmaExhibidorBase64 ?? PNG_1PX_BASE64,
        nombre: esContratoEn ? "THE EXHIBITOR" : "EL EXHIBIDOR",
        cargo: representanteLegal !== "-" ? representanteLegal : "",
      },
      ...firmasRepresentantes.map((rep) => ({
        firma: rep.firma_representante,
        nombre: esContratoEn ? "THE EXHIBITOR" : "EL EXHIBIDOR",
        cargo: rep.nombre_representante,
      })),
    ];
    const firmasTabla = Array.from({ length: Math.ceil(firmasExhibidor.length / 2) }, (_, indice) => {
      const primera = firmasExhibidor[indice * 2];
      const segunda = firmasExhibidor[indice * 2 + 1];
      return {
        firma_iimp: PNG_1PX_BASE64,
        linea_iimp: indice === 0 ? "_____________________________" : "",
        nombre_iimp: indice === 0 ? "IIMP" : "",
        cargo_iimp: indice === 0
          ? `Gustavo Adolfo De Vinatea Bellatin\n${esContratoEn ? "General Manager" : "Gerente General"}`
          : "",
        firma_1: primera?.firma ?? PNG_1PX_BASE64,
        linea_1: primera ? "_____________________________" : "",
        nombre_1: primera?.nombre ?? "",
        cargo_1: primera?.cargo ?? "",
        firma_2: segunda?.firma ?? PNG_1PX_BASE64,
        linea_2: segunda ? "_____________________________" : "",
        nombre_2: segunda?.nombre ?? "",
        cargo_2: segunda?.cargo ?? "",
      };
    });
    const firmasDeclaracionFilas = Array.from(
      { length: Math.ceil(firmasExhibidor.length / 2) },
      (_, indice) => {
        const primera = firmasExhibidor[indice * 2];
        const segunda = firmasExhibidor[indice * 2 + 1];
        return {
          firma_1: primera?.firma ?? PNG_1PX_BASE64,
          linea_1: primera ? "_____________________________" : "",
          nombre_1: primera?.nombre ?? "",
          cargo_1: primera?.cargo ?? "",
          firma_2: segunda?.firma ?? PNG_1PX_BASE64,
          linea_2: segunda ? "_____________________________" : "",
          nombre_2: segunda?.nombre ?? "",
          cargo_2: segunda?.cargo ?? "",
        };
      },
    );

    const metrajeTotal = redondear2(
      modulos.reduce((total, modulo) => total + (Number.parseFloat(modulo.metraje) || 0), 0),
    );
    const pabellonesModulos = [...new Set(modulos.map((modulo) => modulo.zona.trim()).filter(Boolean))].join(", ");
    const tiposModulos = (() => {
      const conteo = new Map<string, number>();
      for (const modulo of modulos) {
        const tipo = labelTipoStand(modulo.tipo) ?? "Stand";
        const etiqueta = tipo.toLowerCase() === "preferencial"
          ? "Preferenciales"
          : tipo.toLowerCase() === "estandar" ? "standard" : tipo;
        conteo.set(etiqueta, (conteo.get(etiqueta) ?? 0) + 1);
      }
      return [...conteo.entries()].map(([tipo, cantidad]) => `${cantidad} stands ${tipo}`).join(" y ");
    })();
    const metrajeTexto = numberUtils.numero(metrajeTotal, { decimales: Number.isInteger(metrajeTotal) ? 0 : 2 });
    const paisOperador = nombrePais(params.pais) || params.pais || "-";

    /* Anexo 1 y 3 del contrato de stands y auspicios: importes y cuotas por componente. */
    const auspiciosAnexo = params.auspicios ?? [];
    const componentes = params.tablaEconomica?.componentes;
    /* Plan por monto: cada componente se reparte segun los montos (el porcentaje de 2 decimales es solo referencial). */
    const planPorMonto = plan.length > 0 && plan.every((c) => c.montoNeto !== undefined);
    const repartir = (totalCents: number) => planPorMonto
      ? repartirPorMontos(totalCents, plan.map((c) => c.monto))
      : repartirPorPorcentajes(totalCents, plan.map((c) => c.porcentaje));
    const cuotasPorComponente = (totalCents: number) =>
      repartir(totalCents).map((cents, indice) => ({
        numero: plan[indice]?.numero,
        porcentaje: porcentajeVisible(plan[indice]?.porcentaje ?? 0),
        monto: monto(cents / 100),
        fecha: fechaCuota(plan[indice]?.fechaVencimiento ?? null),
        mostrar_fecha: mostrarFechaCuota,
        simbolo: simboloMoneda(params.moneda),
      }));
    const montoCents = (cents: number | undefined) => monto((cents ?? 0) / 100);
    /* Con auspicios Y stands el pago va en un solo cronograma (una factura por cuota); con uno solo, el de ese componente. */
    const conAuspicios = auspiciosAnexo.length > 0;
    const conStands = modulos.length > 0;
    const totalUnicoCents = (componentes?.auspicio.totalCents ?? 0) + (componentes?.exhibicion.totalCents ?? 0);
    const data = {
      tiene_auspicios: conAuspicios,
      tiene_stands: conStands,
      cronograma_unico: conAuspicios && conStands,
      cronograma_auspicio: conAuspicios && !conStands,
      cronograma_exhibicion: conStands && !conAuspicios,
      total_unico: montoCents(totalUnicoCents),
      cuotas_unificadas: cuotasPorComponente(totalUnicoCents),
      categoria_auspicio: auspiciosAnexo.map((a) => a.nombre).join(", ") || "-",
      auspicios: auspiciosAnexo.map((a) => ({
        nombre_auspicio: a.nombre,
        tipo_auspicio: a.tipo,
        importe_auspicio: monto(a.importeContrato),
        simbolo_moneda: simboloMoneda(params.moneda),
      })),
      aus_neto: montoCents(componentes?.auspicio.netoCents),
      aus_igv: montoCents(componentes?.auspicio.igvCents),
      aus_total: montoCents(componentes?.auspicio.totalCents),
      exh_neto: montoCents(componentes?.exhibicion.netoCents),
      exh_igv: montoCents(componentes?.exhibicion.igvCents),
      exh_total: montoCents(componentes?.exhibicion.totalCents),
      cuotas_auspicio: cuotasPorComponente(componentes?.auspicio.totalCents ?? 0),
      cuotas_exhibicion: cuotasPorComponente(componentes?.exhibicion.totalCents ?? 0),
      /* Clausula de comunicaciones: contacto comercial de la reserva -> correo de la empresa -> facturacion. */
      correo_participante:
        c?.correoContacto?.trim() || empresa?.emailContacto?.trim() || empresa?.emailFacturacion?.trim() || "-",
      razon_social: razonSocial,
      ruc,
      domicilio_fiscal: domicilioFiscal,
      /* Tercero pagador (Anexo 2, punto 5): solo cuando el titular es la empresa solicitante. */
      tercero_pagador: Boolean(params.terceroPagador),
      pagador_razon_social: params.terceroPagador?.razonSocial ?? "",
      pagador_ruc: params.terceroPagador?.ruc ?? "",
      pagador_domicilio: params.terceroPagador?.domicilio ?? "",
      pagador_domicilio_texto: params.terceroPagador?.domicilio
        ? `${esContratoEn ? ", with fiscal address at" : ", con domicilio fiscal en"} ${params.terceroPagador.domicilio}`
        : "",
      representante_legal: representanteLegal,
      tipo_documento_representante: tipoDocumentoRepresentante,
      dni_representante: dniRepresentante,
      partida_electronica: partidaElectronica,
      representantes_adicionales: representantesAdicionales,
      representantes_clausula: clausulaRepresentantes,
      firmas_representantes: firmasRepresentantes,
      firmas_tabla: firmasTabla,
      firmas_declaracion_filas: firmasDeclaracionFilas,
      objeto_social: textoObjetoSocial,
      actividad: textoActividad,
      modulos,
      planos: planosData,
      tabla_economica: params.tablaEconomica?.filas ?? [],
      total_precio: params.tablaEconomica?.total_precio ?? "",
      total_descuento: params.tablaEconomica?.total_descuento ?? "",
      total_neto: params.tablaEconomica?.total_neto ?? "",
      total_final: params.tablaEconomica?.total_final ?? "",
      moneda: params.moneda,
      simbolo_moneda: simboloMoneda(params.moneda),
      moneda_codigo: etiquetaMoneda(params.moneda),
      cta_corriente: CUENTAS_CONTRATO[params.moneda].cuentaCorriente,
      cta_interbancaria: CUENTAS_CONTRATO[params.moneda].cuentaInterbancaria,
      cta_detraccion: CUENTAS_CONTRATO[params.moneda].cuentaDetraccion,
      tipo_cuenta: esContratoEn
        ? params.moneda
        : CUENTAS_CONTRATO[params.moneda].tipoCuenta,
      monto_total: monto(importes.total),
      valor_venta: monto(importes.valorVenta),
      igv: monto(importes.igv),
      precio_venta: monto(importes.total),
      sel_modalidad_1: esCompleto ? "X" : "",
      monto_modalidad_1: esCompleto ? monto(importes.total) : "",
      sel_modalidad_2: esMitad ? "X" : "",
      sel_modalidad_3: esTresCuotas ? "X" : "",
      sel_modalidad_4: esPersonalizado ? "X" : "",
      modalidad_pago: etiquetaModalidad(params.modalidad),
      cuotas_contrato: plan.map((c) => ({
        numero: c.numero,
        porcentaje: porcentajeVisible(c.porcentaje),
        monto: monto(c.monto),
        fecha: fechaCuota(c.fechaVencimiento),
        mostrar_fecha: mostrarFechaCuota,
        simbolo: simboloMoneda(params.moneda),
      })),
      firmante_nombre_cargo: [
        representanteLegal !== "-" ? `${representanteLegal} - ${textoCargoRepresentante}` : "",
        ...representantesAdicionales.map((rep) => `${rep.nombre} - ${textoCargoRepresentante}`),
      ].filter(Boolean).join("; "),
      /** Codigos comerciales de los stands (Anexo 4: asunto de zona maquinaria). */
      codigos_stands: modulos.map((m) => m.modulo).join(", "),
      es_firma: params.esFirma === true,
      firmante_empresa: razonSocial !== "-" ? razonSocial : "",
      firma_exhibidor: firmaExhibidorBase64 ?? PNG_1PX_BASE64,
      firmante_fecha: fechaFirmaTexto,
      pais_operador: paisOperador,
      area_total: metrajeTexto,
      metraje_total: metrajeTexto,
      cantidad_modulos: String(modulos.length),
      pabellones_modulos: pabellonesModulos || "-",
      tipos_modulos: tiposModulos || "-",
    };

    /* Render DOCX en el idioma resuelto (respaldo al español si falta la plantilla). */
    const plantillas = PLANTILLAS_POR_TIPO_CONTRATO[tipoContrato];
    const rutaPlantilla = path.join(process.cwd(), ...plantillas[idioma]);
    const rutaRespaldo = path.join(process.cwd(), ...plantillas[IDIOMAS.ES]);
    const plantilla = fs.readFileSync(fs.existsSync(rutaPlantilla) ? rutaPlantilla : rutaRespaldo);
    const zip = new PizZip(plantilla);
    const ANCHO_MAX_PLANO_CONTRATO = 700;
    const ALTO_MAX_PLANO_CONTRATO = 420;
    const imageModule = new ImageModule({
      centered: false,
      fileType: "docx",
      getImage: (valor: unknown) => Buffer.from(String(valor), "base64"),
      getSize: (_img: Buffer, valor: unknown, tagName: string) => {
        if (["firma_exhibidor", "firma_representante", "firma_iimp", "firma_1", "firma_2"].includes(tagName)) {
          return [150, 55];
        }
        if (tagName === "imagen_plano" && formatoOperador) {
          const plan = valor as { ancho?: unknown; alto?: unknown } | null;
          const ancho = Number(plan?.ancho ?? 0);
          const alto = Number(plan?.alto ?? 0);
          if (ancho > 0 && alto > 0) {
            const escala = Math.min(ANCHO_MAX_PLANO_CONTRATO / ancho, ALTO_MAX_PLANO_CONTRATO / alto);
            return [Math.round(ancho * escala), Math.round(alto * escala)];
          }
          return [ANCHO_MAX_PLANO_CONTRATO, ALTO_MAX_PLANO_CONTRATO];
        }
        return [520, 320];
      },
    });
    const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true, modules: [imageModule] });
    doc.render(data);
    /* Word rechaza el DOCX si las imagenes generadas comparten el mismo docPr id. */
    const salida = doc.getZip();
    const archivoXml = salida.file("word/document.xml");
    if (!archivoXml) {
      throw new DomainError("No se pudo preparar el contrato generado", API_ERROR_CODES.INTERNAL, 500);
    }
    let xmlSalida = archivoXml.asText();
    let docPrId = 1000;
    xmlSalida = xmlSalida.replace(
      /<wp:docPr\b([^>]*?)id="\d+"/g,
      (_match, atributos: string) => `<wp:docPr${atributos}id="${docPrId++}"`,
    );
    salida.file("word/document.xml", xmlSalida);
    const docxBuffer = salida.generate({ type: "nodebuffer", compression: "DEFLATE" }) as Buffer;

    const docxUrl = await this.storage.upload(
      docxBuffer,
      `${base}.docx`,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    const pdfBuffer = await this.generarPdfContrato(docxBuffer, idioma, tipoContrato);
    const pdfUrl = pdfBuffer ? await this.storage.upload(pdfBuffer, `${base}.pdf`, "application/pdf") : null;

    return { docxUrl, pdfUrl, nombre: base, pdfDisponible: pdfBuffer !== null };
  }

  /**
   * Firma digital del cliente (RF-12): estampa la imagen de firma de su perfil en el contrato
   * generado y devuelve las URLs del documento firmado (equivale a subir el contrato firmado).
   */
  async firmar(input: FirmarContratoInput): Promise<ContratoFirmado> {
    const detalle = await this.solicitudes.detalle(input.solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);

    const isAdmin =
      input.userPermissions.includes(PERMISSIONS.ADMIN_FULL) ||
      input.userPermissions.includes(PERMISSIONS.SOLICITUDES_UPLOAD);
    if (!isAdmin && detalle.userId !== input.userSub) {
      throw new DomainError("No puedes firmar el contrato de esta solicitud", API_ERROR_CODES.FORBIDDEN, 403);
    }
    if (!isAdmin && detalle.estadoSolicitud !== ESTADOS_SOLICITUD.PENDIENTE && !puedeClienteSubirDocumentos(detalle)) {
      throw new DomainError("La solicitud ya avanzo en el flujo; no puedes firmar el contrato.", API_ERROR_CODES.CONFLICT, 409);
    }

    /*
     * La firma digital solo aplica a contratos generados por el sistema (misma
     * plantilla/datos). Si el admin subio un PDF corregido como archivo, el cliente
     * debe descargarlo, firmarlo y subir su version.
     */
    if (!isAdmin) {
      const contratoVigente = detalle.docsAdjuntos
        .filter((d) => (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) &&
          d.userId === null && d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO)
        .sort((a, b) => (dateUtils.toMs(b.createdAt) ?? 0) - (dateUtils.toMs(a.createdAt) ?? 0))[0];
      if (contratoVigente && contratoVigente.origen !== ORIGENES_DOCUMENTO.GENERADO) {
        throw new DomainError(
          "El contrato corregido fue subido como archivo: descargalo, firmalo y sube tu version firmada.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
      /*
       * Si ya existe una firma manual vigente de la version actual, no se permite
       * firmar digitalmente otra vez: el cliente debe eliminar esa firma primero.
       */
      const firmadoVigente = detalle.docsAdjuntos
        .filter((d) => (!d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO) &&
          d.userId === input.userSub && d.categoria === TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO)
        .sort((a, b) => (dateUtils.toMs(b.createdAt) ?? 0) - (dateUtils.toMs(a.createdAt) ?? 0))[0];
      if (contratoVigente && firmadoVigente &&
        dateUtils.isSameOrAfter(firmadoVigente.createdAt, contratoVigente.createdAt)) {
        throw new DomainError(
          "Ya tienes un contrato firmado vigente para esta version. Elimina esa firma si deseas firmar digitalmente.",
          API_ERROR_CODES.CONFLICT,
          409,
        );
      }
    }

    const emailFirmante = input.userEmail ?? detalle.email;
    const perfil = emailFirmante ? await this.auth.findPerfilByEmail(emailFirmante) : null;
    const sellos = input.sellosVectoriales ?? [];
    const capturasCompletas = sellos.length > 0 && sellos.every((s) => s.esSello || s.imagen);
    if (!capturasCompletas) {
      if (!perfil?.firmaUrl) {
        throw new DomainError("Antes de firmar digitalmente, sube tu firma (imagen) en tu Perfil.", API_ERROR_CODES.VALIDATION, 409);
      }
      const empresaFirmanteId = detalle.contratoEmpresaId
        ?? (emailFirmante ? await this.auth.findEmpresaIdDeUsuario(emailFirmante).catch(() => null) : null);
      const empresaFirmante = empresaFirmanteId ? await this.empresas.findById(empresaFirmanteId) : null;
      const representantesSinFirma = (empresaFirmante?.representantesAdicionales ?? []).filter((rep) => !rep.firmaUrl);
      if (representantesSinFirma.length > 0) {
        throw new DomainError(
          `Antes de firmar, sube la firma digital de: ${representantesSinFirma.map((rep) => rep.nombre).join(", ")}.`,
          API_ERROR_CODES.VALIDATION,
          409,
        );
      }
    }

    const base64DeImagen = (imagen: string) => {
      const coma = imagen.indexOf(",");
      return coma >= 0 ? imagen.slice(coma + 1) : imagen;
    };

    let firmaPrincipal = PNG_1PX_BASE64;
    if (sellos[0]?.esSello) {
      firmaPrincipal = PNG_1PX_BASE64;
    } else if (sellos[0]?.imagen) {
      const capturada = await sharp(Buffer.from(base64DeImagen(sellos[0].imagen), "base64"))
        .resize({ width: 480, withoutEnlargement: true })
        .png()
        .toBuffer();
      firmaPrincipal = capturada.toString("base64");
    } else if (perfil?.firmaUrl) {
      const imagen = await this.leerImagenFirma(perfil.firmaUrl);
      const png = await sharp(imagen).resize({ width: 480, withoutEnlargement: true }).png().toBuffer();
      firmaPrincipal = png.toString("base64");
    }

    const generado = await this.generar({
      solicitudId: input.solicitudId,
      idioma: input.idioma,
      firmaExhibidorBase64: firmaPrincipal,
      contrato: input.contrato,
      sellosFirmantes: sellos,
      estamparFirmas: true,
      esFirma: true,
      userEmail: input.userEmail,
      userSub: input.userSub,
      userPermissions: input.userPermissions,
      registrarContrato: false,
    });

    let pdfUrl = generado.pdfUrl;
    if (sellos.some((s) => s.esSello) && generado.pdfUrl) {
      const pdfBytes = await this.leerImagenFirma(generado.pdfUrl);
      const pdfVectorial = await this.estamparSellosVectoriales(pdfBytes, sellos);
      if (pdfVectorial) {
        pdfUrl = await this.storage.upload(pdfVectorial, `${generado.nombre}.pdf`, "application/pdf");
      }
    }
    return { docxUrl: generado.docxUrl, pdfUrl, nombre: generado.nombre };
  }

  /**
   * Estampa los sellos digitales como texto y rectangulo VECTORIAL encima del PDF
   * firmado (nitidez de texto nativo, sin raster). Las coordenadas vienen en puntos
   * PDF desde la deteccion de zonas que hace la vista de firma.
   */
  private async estamparSellosVectoriales(
    pdfBytes: Buffer,
    sellos: SelloVectorialFirma[],
  ): Promise<Buffer | null> {
    try {
      const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
      const colorSello = rgb(0.106, 0.212, 0.365);
      const colorFecha = rgb(0.278, 0.345, 0.412);

      for (const sello of sellos) {
        if (!sello.esSello) continue;
        for (const seccion of sello.secciones) {
          const page = doc.getPage(seccion.pagina - 1);
          if (!page) continue;
          const x = seccion.x;
          const y = seccion.y;
          const w = seccion.w;
          const h = seccion.h;
          const centro = x + w / 2;

          page.drawRectangle({
            x,
            y,
            width: w,
            height: h,
            borderColor: colorSello,
            borderWidth: 1.4,
          });

          const dibujarLinea = (texto: string, size: number, baseY: number, bold: boolean) => {
            const fuente = bold ? fontBold : font;
            const maxWidth = Math.max(10, w - 8);
            let tamano = size;
            const anchoBase = fuente.widthOfTextAtSize(texto, tamano);
            if (anchoBase > maxWidth) {
              tamano = size * (maxWidth / anchoBase);
            }
            const ancho = fuente.widthOfTextAtSize(texto, tamano);
            page.drawText(texto, {
              x: centro - ancho / 2,
              y: baseY,
              size: tamano,
              font: fuente,
              color: bold ? colorSello : colorFecha,
            });
          };

          dibujarLinea("Firmado digitalmente por", 6.5, y + h - 10, false);
          dibujarLinea((sello.nombres || "-").trim().toUpperCase(), 8, y + h - 20, true);
          dibujarLinea((sello.apellidos || "-").trim().toUpperCase(), 8, y + h - 29, true);
          dibujarLinea(sello.fecha || dateUtils.formatDateTime(dateUtils.now()), 6, y + h - 38.5, false);
        }
      }

      const salida = await doc.save();
      return Buffer.from(salida);
    } catch {
      return null;
    }
  }

  /** Prepara la imagen de firma de cada representante adicional para la plantilla. */
  private async prepararFirmasRepresentantes(
    representantes: EmpresaRepresentanteAdicionalEntity[],
    sellosAdicionales: SelloVectorialFirma[] = [],
    estamparFirmas = false,
  ): Promise<Array<{ nombre_representante: string; firma_representante: string }>> {
    return Promise.all(representantes.map(async (rep, index) => {
      const sello = sellosAdicionales[index];
      if (!estamparFirmas || sello?.esSello) {
        return { nombre_representante: rep.nombre, firma_representante: PNG_1PX_BASE64 };
      }
      if (sello?.imagen) {
        const coma = sello.imagen.indexOf(",");
        const base64 = coma >= 0 ? sello.imagen.slice(coma + 1) : sello.imagen;
        const capturada = await sharp(Buffer.from(base64, "base64"))
          .resize({ width: 480, withoutEnlargement: true })
          .png()
          .toBuffer();
        return { nombre_representante: rep.nombre, firma_representante: capturada.toString("base64") };
      }
      if (!rep.firmaUrl) {
        return { nombre_representante: rep.nombre, firma_representante: PNG_1PX_BASE64 };
      }
      const imagen = await this.leerImagenFirma(rep.firmaUrl);
      const png = await sharp(imagen).resize({ width: 480, withoutEnlargement: true }).png().toBuffer();
      return { nombre_representante: rep.nombre, firma_representante: png.toString("base64") };
    }));
  }

  /** Lee la imagen de firma del storage (`/uploads/*`: S3 o volumen local) o remota. */
  private async leerImagenFirma(url: string): Promise<Buffer> {
    if (url.startsWith("/uploads/")) {
      const archivo = await this.storage.read(url.replace(/^\/uploads\//, "")).catch(() => null);
      if (archivo) return archivo.bytes;
      /* Compatibilidad pre-migracion a S3: archivo aun en el volumen local. */
      try {
        return fs.readFileSync(path.join(process.cwd(), "public", url));
      } catch {
        throw new DomainError("No se pudo leer tu firma digital", API_ERROR_CODES.INTERNAL, 500);
      }
    }
    const res = await fetch(url);
    if (!res.ok) throw new DomainError("No se pudo leer tu firma digital", API_ERROR_CODES.INTERNAL, 500);
    return Buffer.from(await res.arrayBuffer());
  }

  /** DOCX -> PDF con los anexos fijos al final (Fichas de Reglamento y Fichas IPD); null si no hay conversor. */
  private async generarPdfContrato(docx: Buffer, idioma: Idioma, tipoContrato: TipoContrato = TIPOS_CONTRATO.ESTANDAR): Promise<Buffer | null> {
    const pdf = await this.convertirPdf(docx);
    if (!pdf) return null;
    const anexos = tipoContrato === TIPOS_CONTRATO.OPERADOR_AUSPICIOS ? ANEXOS_PDF_CONTRATO_AUSPICIOS[idioma] : ANEXOS_PDF_CONTRATO[idioma];
    return concatenarAnexosPdf(pdf, anexos).catch(() => pdf);
  }

  /** Convierte DOCX a PDF: LibreOffice (soffice) o, en Windows, Microsoft Word; null si no hay conversor. */
  private async convertirPdf(docx: Buffer): Promise<Buffer | null> {
    await adquirirTurnoConversion();
    try {
      const inPath = path.join(os.tmpdir(), `contrato-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.docx`);
      try {
        fs.writeFileSync(inPath, docx);
        const porSoffice = await this.convertirConSoffice(inPath);
        if (porSoffice) return porSoffice;
        if (process.platform === "win32") {
          const porWord = await this.convertirConWord(inPath);
          if (porWord) return porWord;
        }
        console.warn("[contratos] PDF no generado: instala LibreOffice (o MS Word en Windows) o define SOFFICE_PATH.");
        return null;
      } finally {
        fs.rmSync(inPath, { force: true });
      }
    } finally {
      liberarTurnoConversion();
    }
  }

  /** LibreOffice headless (`soffice --convert-to pdf`). */
  private convertirConSoffice(inPath: string): Promise<Buffer | null> {
    return new Promise((resolve) => {
      const outPath = inPath.replace(/\.docx$/, ".pdf");
      /* El usuario del contenedor no tiene HOME escribible: sin un perfil propio,
       * LibreOffice no inicia y la conversion devuelve null (contrato solo DOCX). */
      const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "lo-profile-"));
      const profileUrl = pathToFileURL(profileDir).href;
      const limpiar = () => {
        fs.rmSync(profileDir, { recursive: true, force: true });
      };
      const proc = spawn(
        this.resolverSoffice(),
        [`-env:UserInstallation=${profileUrl}`, "--headless", "--convert-to", "pdf", "--outdir", os.tmpdir(), inPath],
        { stdio: "ignore" },
      );
      let terminado = false;
      const finalizar = (buf: Buffer | null) => {
        if (terminado) return;
        terminado = true;
        clearTimeout(timer);
        limpiar();
        resolve(buf);
      };
      const timer = setTimeout(() => {
        proc.kill();
        finalizar(null);
      }, CONVERSION_PDF_TIMEOUT_MS);
      proc.on("error", () => finalizar(null));
      proc.on("close", (code) => {
        if (code === 0 && fs.existsSync(outPath)) {
          const buf = fs.readFileSync(outPath);
          fs.rmSync(outPath, { force: true });
          finalizar(buf);
        } else {
          finalizar(null);
        }
      });
    });
  }

  /** Fallback en Windows: convierte con Microsoft Word (COM, preserva el formato del DOCX). */
  private convertirConWord(inPath: string): Promise<Buffer | null> {
    return new Promise((resolve) => {
      /* Ruta .pdf limpia: Word no siempre exporta bien a un archivo ".docx.pdf". */
      const outPath = path.join(os.tmpdir(), `contrato-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`);
      const scriptPath = path.join(os.tmpdir(), `word-pdf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.ps1`);
      const script = [
        "param([string]$inPath, [string]$outPath)",
        "$ErrorActionPreference = 'Stop'",
        "$word = New-Object -ComObject Word.Application",
        "$word.Visible = $false",
        "$word.DisplayAlerts = 0",
        "try {",
        "  $doc = $word.Documents.Open($inPath, $false, $true)",
        "  try { $doc.ExportAsFixedFormat($outPath, 17) }",
        "  catch { $doc.SaveAs2($outPath, 17) }",
        "  $doc.Close($false)",
        "} finally { $word.Quit() }",
      ].join("\n");
      fs.writeFileSync(scriptPath, script, "utf8");
      let stderr = "";
      const terminar = (buf: Buffer | null) => {
        fs.rmSync(scriptPath, { force: true });
        fs.rmSync(outPath, { force: true });
        resolve(buf);
      };
      const proc = spawn(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", scriptPath, "-inPath", inPath, "-outPath", outPath],
        { stdio: ["ignore", "ignore", "pipe"], windowsHide: true },
      );
      proc.stderr?.on("data", (chunk: Buffer) => {
        stderr = `${stderr}${chunk.toString("utf8")}`.slice(-2000);
      });
      const timeout = setTimeout(() => {
        console.warn(`[contratos] Word no termino la conversion PDF en ${CONVERSION_PDF_TIMEOUT_MS} ms.`);
        proc.kill();
        terminar(null);
      }, CONVERSION_PDF_TIMEOUT_MS);
      proc.on("error", (error) => {
        clearTimeout(timeout);
        console.warn(`[contratos] No se pudo ejecutar PowerShell/Word: ${error.message}`);
        terminar(null);
      });
      proc.on("close", (code) => {
        clearTimeout(timeout);
        const buf = code === 0 && fs.existsSync(outPath) ? fs.readFileSync(outPath) : null;
        if (!buf && stderr.trim()) {
          console.warn(`[contratos] Word no genero el PDF (codigo ${code}): ${stderr.trim()}`);
        }
        terminar(buf);
      });
    });
  }

  /** Ubica el binario de LibreOffice (PATH, SOFFICE_PATH o rutas tipicas por SO). */
  private resolverSoffice(): string {
    const candidatos = [
      process.env.SOFFICE_PATH,
      "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
      "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
      "/Applications/LibreOffice.app/Contents/MacOS/soffice",
      "/usr/bin/soffice",
      "/usr/local/bin/soffice",
    ].filter((c): c is string => Boolean(c));
    for (const candidato of candidatos) {
      if (fs.existsSync(candidato)) return candidato;
    }
    return "soffice";
  }
}

/** Items del plano (bloques activos con dimensiones del tipo) para el recorte SVG. */
function construirItemsPlano(plano: PlanoEntity): PlanoItem[] {
  const dims: Record<string, { w: number; d: number; h: number; color: string }> = {};
  for (const tipo of plano.tipos) {
    if (tipo.flgActivo === false) continue;
    dims[tipo.codigo] = { w: tipo.w, d: tipo.d, h: tipo.h, color: tipo.color };
  }
  return plano.bloques
    .filter((b) => b.flgActivo !== false)
    .map((b) => ({
      id: b.bloqueId,
      dim: dims[b.tipoCodigo] ?? { w: 2, d: 2, h: 2.4, color: "#94a3b8" },
      type: b.tipoCodigo,
      x: b.x,
      z: b.z,
      rotY: b.rotY ?? 0,
    }));
}
