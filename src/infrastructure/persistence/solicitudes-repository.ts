import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/server/db";
import type { CronogramaFacturacionSolicitud, EdicionCuotasSolicitudData, EdicionCuotasSolicitudResultado, ISolicitudesRepository, OpcionesOrdenPago, PaisConteo, SolicitudCuotaVersionRow, SolicitudesListParams, SolicitudesPaginatedResult } from "@/domain/ports/solicitudes-repository";
import { CUOTA_CON_MOVIMIENTO } from "@/infrastructure/persistence/facturacion-movimientos";
import type { SolicitudRow, RevisionEntity, RevisionHistorialEntity, ReevaluacionEntity, PlanCuotasSolicitud, DatosFacturacionSolicitud } from "@/domain/models/entities";
import type { SolicitudAuspicioEntity, SolicitudAuspicioInput } from "@/domain/models/solicitud-auspicio";
import type { EmpresasContratoPersistir } from "@/domain/models/empresas-contrato";
import { DomainError } from "@/domain/errors/domain-error";
import { ACCIONES_FACTURACION, ADMIN_USER_ID, API_ERROR_CODES, MENSAJE_ORDEN_PAGO_SOLICITUD_DADA_DE_BAJA, MOTIVOS_EDICION_CUOTAS_SOLICITUD, MOTIVOS_EDICION_CUOTAS_SOLICITUD_MENSAJES, MOTIVOS_EMPRESAS_CONTRATO, MOTIVOS_EMPRESAS_CONTRATO_MENSAJES, REVISION_AREAS, RESULTADOS_APROBACION, ESTADOS_SOLICITUD, ESTADOS_REVISION, ESTADOS_REEVALUACION, ESTADOS_CIERRE_SGC, ESTADOS_CUOTA, ESTADOS_STAND, ESTADOS_DOCUMENTO_SOLICITUD, ESTADOS_PAGO_SOLICITUD, ESTADOS_FACTURACION, ESTADOS_FACTURACION_PROGRAMADA_ACTIVOS, IDIOMAS, ORIGEN_EDICION_CUOTAS_SOLICITUDES, IIMP_NUMERO_SOLICITUD_PREFIJO, MODOS_PAGO, TIPOS_FACTURACION, TIPOS_DOCUMENTO_SOLICITUD, TIPOS_SOLICITUD, ORIGENES_DOCUMENTO, MONEDAS, SGC_LIFECYCLE_STATUSES, SOLICITUDES_FILTRO_CONTRATO, SOLICITUDES_FILTRO_SGC, SOLICITUDES_FILTRO_TIPO, normalizarCategorias, type ContratoTitular, type MotivoEmpresasContrato, type MotivoEdicionCuotasSolicitud, type SolicitudesFiltroTipo } from "@/lib/shared/constants";
import { esContratoTitular } from "@/lib/shared/utils/contrato-titular";
import { admiteEmpresasContrato, contratoPabellonFirmado } from "@/lib/shared/utils/empresas-contrato";
import { getAppUrl } from "@/lib/server/app-url";
import { getAlertaPlantilla } from "@/lib/shared/alert-templates";
import { observadaPorArea } from "@/lib/shared/utils/revision-areas";
import { estadoSolicitudConSgc } from "@/lib/shared/utils/estado-solicitud";
import { isSgcEnabled } from "@/lib/server/sgc-config";
import { resolverPrecioStand } from "@/lib/shared/utils/precio-stand";
import { areaComercialStand } from "@/lib/shared/utils/tipo-stand";
import { sumarMontos } from "@/lib/shared/utils/importes";
import { validarPlanFacturacion } from "@/lib/shared/utils/cuotas";
import { cambiosCronograma, mismaCuota, mismoCronograma, planConCuotasVigentes, type CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";
import { convertirNeto, simboloMoneda } from "@/lib/shared/utils/moneda";
import { documentoDesdeEmailProvisional } from "@/lib/shared/utils/email";
import { usuariosDeEmpresa } from "@/infrastructure/persistence/empresa-usuarios";
import { dateUtils } from "@/lib/shared/utils/date";
import { nombreCompleto } from "@/lib/shared/utils/nombre";
import { codigoComercialStand } from "@/lib/shared/utils/stand-codigo";
import { esCodigoSolicitud, prefijoIdDesdeCodigo } from "@/lib/shared/utils/codigo-solicitud";
import { esSolicitudAdministrativa, esSolicitudConAuspicios, rutaBandejaSolicitud } from "@/lib/shared/utils/tipo-solicitud";

type SolicitudConRelaciones = Prisma.SolicitudGetPayload<{
  include: {
    gessStand: true;
    revisiones: true;
    reevaluaciones: true;
    docsAdjuntos: true;
    facturaciones: { include: { _count: { select: { cuotas: true } } } };
    sgcExpediente: { include: { _count: { select: { documentos: true } } } };
    _count: { select: { docsAdjuntos: true; facturacionesProgramadas: true; facturacionIntentos: true } };
  };
}>;

/** Por facturacion: cuantas cuotas ya tienen movimiento (decide si el cronograma aun cambia desde Solicitudes). */
const FACTURACION_CON_CONTEO_MOVIMIENTO = {
  _count: { select: { cuotas: { where: CUOTA_CON_MOVIMIENTO } } },
} satisfies Prisma.FacturacionInclude;

/** Facturas programadas que aun pueden ejecutarse: cuentan como factura ya pedida. */
const PROGRAMADAS_ACTIVAS = { where: { estado: { in: [...ESTADOS_FACTURACION_PROGRAMADA_ACTIVOS] } } };

/**
 * La facturacion activa ya tiene movimientos: una cuota pagada, con voucher, con factura pedida o emitida, una factura
 * programada o intentada (aunque el SIE la rechazara), el registro en el SIE, la facturacion cerrada o mas de una
 * activa. Con alguno, las cuotas ya no se cambian desde Solicitudes.
 */
function conMovimientoEnFacturacion(row: SolicitudConRelaciones): boolean {
  const activas = row.facturaciones.filter((f) => f.flgActivo);
  return (
    activas.length > 1 ||
    activas.some((f) => f.estado !== ESTADOS_FACTURACION.PENDIENTE || f._count.cuotas > 0) ||
    row._count.facturacionesProgramadas > 0 ||
    row._count.facturacionIntentos > 0 ||
    Boolean(row.iimpContrato)
  );
}

/** Cuota guardada (facturacion_cuota) en la forma del cronograma: monto numerico y fecha AAAA-MM-DD. */
function aCuotaCronograma(c: { numero: number; monto: Prisma.Decimal | number; fechaVencimiento: Date | null }): CuotaCronograma {
  return {
    numero: c.numero,
    monto: Number(c.monto),
    fechaVencimiento: c.fechaVencimiento ? c.fechaVencimiento.toISOString().slice(0, 10) : null,
  };
}

/** La facturacion activa ya tiene movimientos: sus cuotas no se cambian desde Solicitudes. */
const FACTURACION_CON_MOVIMIENTO = Symbol("facturacion-con-movimiento");

/** Facturacion activa sin movimientos, con sus cuotas ya bloqueadas (FOR UPDATE) dentro de la transaccion. */
interface FacturacionSinMovimiento {
  id: string;
  cuotas: Array<{ id: string; numero: number; monto: Prisma.Decimal; fechaVencimiento: Date | null }>;
}

/**
 * Dentro de la transaccion de "Editar cuotas" (Solicitudes): `null` si la solicitud no esta en Facturacion; la
 * facturacion con sus cuotas bloqueadas si no tiene ningun movimiento; `FACTURACION_CON_MOVIMIENTO` si ya lo tiene.
 * Se lee con el lock puesto: entre la vista previa y el guardado el cliente pudo pagar o pedir su factura.
 */
async function facturacionSinMovimientoBloqueada(
  tx: Prisma.TransactionClient,
  solicitudId: string,
  actual: { estadoPago: string | null; iimpContrato: string | null; facturaciones: Array<{ id: string }> },
): Promise<FacturacionSinMovimiento | null | typeof FACTURACION_CON_MOVIMIENTO> {
  const id = actual.facturaciones[0]?.id;
  if (!id) return actual.estadoPago ? FACTURACION_CON_MOVIMIENTO : null;
  if (actual.facturaciones.length > 1 || actual.iimpContrato || actual.estadoPago === ESTADOS_PAGO_SOLICITUD.PAGADO) {
    return FACTURACION_CON_MOVIMIENTO;
  }
  /* Igual que "Editar cuotas" de Facturacion: el lock de las cuotas detiene, hasta el commit, el pago, el voucher y
     la solicitud de factura de esas cuotas. */
  await tx.$queryRaw`SELECT id FROM facturacion WHERE id = ${id} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM facturacion_cuota WHERE facturacion_id = ${id} FOR UPDATE`;
  const facturacion = await tx.facturacion.findUnique({
    where: { id },
    select: {
      estado: true,
      cuotas: { orderBy: { numero: "asc" }, select: { id: true, numero: true, monto: true, fechaVencimiento: true } },
      _count: { select: { cuotas: { where: CUOTA_CON_MOVIMIENTO } } },
    },
  });
  if (!facturacion || facturacion.estado !== ESTADOS_FACTURACION.PENDIENTE || facturacion._count.cuotas > 0) {
    return FACTURACION_CON_MOVIMIENTO;
  }
  const programadas = await tx.facturacionProgramada.count({
    where: { solicitudId, estado: { in: [...ESTADOS_FACTURACION_PROGRAMADA_ACTIVOS] } },
  });
  const intentos = await tx.facturacionSolicitudIntento.count({ where: { solicitudId } });
  if (programadas > 0 || intentos > 0) return FACTURACION_CON_MOVIMIENTO;
  return { id, cuotas: facturacion.cuotas };
}

/**
 * Deja las cuotas de la facturacion iguales al cronograma nuevo: cambia monto y fecha por numero, agrega las nuevas y
 * quita las que sobran. Solo se usa sin movimientos (ninguna cuota pagada, con voucher, factura pedida o programada).
 */
async function reemplazarCuotasFacturacion(
  tx: Prisma.TransactionClient,
  facturacion: FacturacionSinMovimiento,
  nuevas: CuotaCronograma[],
): Promise<void> {
  const fecha = (c: CuotaCronograma) => (c.fechaVencimiento ? dateUtils.toDate(c.fechaVencimiento) : null);
  const porNumero = new Map(nuevas.map((c) => [c.numero, c]));
  for (const vigente of facturacion.cuotas) {
    const nueva = porNumero.get(vigente.numero);
    if (!nueva) {
      await tx.facturacionCuota.delete({ where: { id: vigente.id } });
      continue;
    }
    if (mismaCuota(aCuotaCronograma(vigente), nueva)) continue;
    await tx.facturacionCuota.update({ where: { id: vigente.id }, data: { monto: nueva.monto, fechaVencimiento: fecha(nueva) } });
  }
  const existentes = new Set(facturacion.cuotas.map((c) => c.numero));
  for (const nueva of nuevas.filter((c) => !existentes.has(c.numero))) {
    await tx.facturacionCuota.create({
      data: { facturacionId: facturacion.id, numero: nueva.numero, monto: nueva.monto, fechaVencimiento: fecha(nueva) },
    });
  }
}

interface RevisionRow {
  id: string;
  solicitudId: string;
  area: string;
  estado: string;
  comentario: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function mapRevision(r: RevisionRow): RevisionEntity {
  return {
    id: r.id,
    solicitudId: r.solicitudId,
    area: r.area,
    estado: r.estado,
    comentario: r.comentario,
    createdBy: r.createdBy,
    updatedBy: r.updatedBy,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    estadoAnterior: null,
    fuePrimeraRevision: false,
  };
}

function motivoWebhookSgc(payload: Prisma.JsonValue): string {
  const data = (payload as { data?: { reason?: unknown } } | null)?.data;
  return typeof data?.reason === "string" && data.reason.trim()
    ? data.reason.trim().slice(0, 500)
    : "Evento recibido del SGC";
}

async function listarAuspiciosDe(solicitudId: string): Promise<SolicitudAuspicioEntity[]> {
  const rows = await prisma.solicitudAuspicio.findMany({
    where: { solicitudId, flgActivo: true },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    solicitudId: r.solicitudId,
    tipoEvento: r.tipoEvento,
    codigoEvento: r.codigoEvento,
    codAuspicio: r.codAuspicio,
    nombre: r.nombre,
    tipo: r.tipo,
    importe: Number(r.importe),
    moneda: r.moneda,
    importeContrato: Number(r.importeContrato),
    kbsEstado: r.kbsEstado,
    kbsReferencia: r.kbsReferencia,
    kbsEnviadoAt: r.kbsEnviadoAt,
    kbsError: r.kbsError,
  }));
}

/**
 * Plan con el que se arma el envio al SIE. Si Facturacion edito el cronograma (hay versiones en
 * facturacion_cuota_version), las cuotas vigentes son las de facturacion_cuota; si no, el plan de la solicitud.
 * El plan guardado en la solicitud no se modifica (configuracion original de la etapa de revision).
 */
async function planCuotasVigente(solicitudId: string, plan: PlanCuotasSolicitud | null): Promise<PlanCuotasSolicitud | null> {
  if (!plan) return plan;
  const facturacion = await prisma.facturacion.findFirst({
    where: { solicitudId, flgActivo: true },
    select: {
      cuotas: { orderBy: { numero: "asc" }, select: { numero: true, monto: true, fechaVencimiento: true } },
      _count: { select: { versionesCuotas: true } },
    },
  });
  if (!facturacion || facturacion._count.versionesCuotas === 0 || facturacion.cuotas.length === 0) return plan;
  return planConCuotasVigentes(
    plan,
    facturacion.cuotas.map((c) => ({
      numero: c.numero,
      monto: Number(c.monto),
      fechaVencimiento: c.fechaVencimiento ? c.fechaVencimiento.toISOString().slice(0, 10) : null,
    })),
  );
}

/** Registra el contrato generado por el sistema (ver `upsertContratoSistema`), dentro o fuera de una transaccion. */
async function registrarContratoSistema(
  cliente: Pick<Prisma.TransactionClient, "solicitudDocumento">,
  solicitudId: string,
  url: string,
  nombre: string,
): Promise<void> {
  const existente = await cliente.solicitudDocumento.findFirst({
    where: { solicitudId, categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, uploadedBy: "sistema", flgActivo: true },
    select: { id: true, estado: true },
    orderBy: { createdAt: "desc" },
  });
  if (existente) {
    /*
     * Si el contrato fue observado (o reemplazado), NO se sobrescribe: se conserva
     * como historial (`reemplazado`) y se crea una version nueva activa para que
     * el cliente la firme. Nunca se elimina el contrato anterior.
     */
    if (existente.estado === ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO || existente.estado === ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO) {
      await cliente.solicitudDocumento.update({
        where: { id: existente.id },
        data: { estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO },
      });
      await cliente.solicitudDocumento.create({
        data: {
          solicitudId,
          url,
          nombre,
          uploadedBy: "sistema",
          userId: null,
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
          origen: ORIGENES_DOCUMENTO.GENERADO,
        },
      });
      return;
    }
    await cliente.solicitudDocumento.update({
      where: { id: existente.id },
      data: { url, nombre, origen: ORIGENES_DOCUMENTO.GENERADO, createdAt: dateUtils.now() },
    });
    return;
  }
  await cliente.solicitudDocumento.create({
    data: {
      solicitudId,
      url,
      nombre,
      uploadedBy: "sistema",
      userId: null,
      categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
      origen: ORIGENES_DOCUMENTO.GENERADO,
    },
  });
}

/** true = Facturacion ya cargo el comprobante de alguna cuota de la solicitud. */
async function tieneComprobanteCuota(db: Pick<typeof prisma, "facturacionCuota">, solicitudId: string): Promise<boolean> {
  const cargadas = await db.facturacionCuota.count({
    where: { facturacion: { solicitudId, flgActivo: true }, comprobanteFiscal: { not: null } },
  });
  return cargadas > 0;
}

async function mapRow(row: SolicitudConRelaciones): Promise<SolicitudRow> {
  const solicitudId = row.id;
  const gessStandId = row.gessStandId;
  const revisiones = row.revisiones.map(mapRevision);
  const reevaluaciones = row.reevaluaciones.map((r) => ({
    id: r.id,
    solicitudId: r.solicitudId,
    estado: r.estado,
    motivo: r.motivo,
    documentos: r.documentos,
    createdBy: r.createdBy,
    updatedBy: r.updatedBy,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));

  let eventoId: string | null = null;
  let standCode = "";
  let standCodes: string[] = [];
  let standsDetalle: Array<{
    standCode: string;
    bloqueId: string | null;
    planoId: string | null;
    planoCodigo: string | null;
    planoNombre: string | null;
    precio?: number;
    tipoStand?: string | null;
    area?: number | null;
  }> = [];
  let tipoStand: string | null = null;
  let medidas: string | null = null;
  let empresa: string | null = null;
  let bloqueId: string | null = null;
  let pabellon: string | null = null;
  let ubicacion: string | null = null;
  let estado: string | null = null;
  let imagenes: unknown = [];
  let documentos: unknown = [];
  let documentosCategorias: Record<string, string> = {};
  let standApiId: string | null = null;
  let empresaMontajistaId: string | null = null;
  let empresaMontajistaNombre: string | null = null;
  /* Precio de la reserva (USD): del stand simple o la suma de los stands de la reserva multiple. */
  let precio = 0;

  if (gessStandId) {
    const stand = row.gessStand;
    if (stand) {
      /* El cliente ve el codigo comercial; el prefijo tecnico "BLOQUE-" del plano se omite. */
      eventoId = stand.eventoId ?? null;
      standCode = codigoComercialStand(stand.standCode);
      standCodes = [standCode];
      standsDetalle = [{
        standCode,
        bloqueId: stand.bloqueId,
        planoId: null,
        planoCodigo: null,
        planoNombre: null,
        precio: resolverPrecioStand(stand),
        tipoStand: stand.tipoStand,
        area: areaComercialStand(stand),
      }];
      standApiId = stand.standApiId;
      empresaMontajistaId = stand.montajistaId;
      empresaMontajistaNombre = stand.montajistaNombre;
      tipoStand = stand.tipoStand;
      medidas = stand.medidas;
      precio = resolverPrecioStand(stand);
      empresa = stand.empresa;
      bloqueId = stand.bloqueId;
      pabellon = stand.pabellon;
      ubicacion = stand.ubicacion;
      estado = stand.estado;
      imagenes = stand.imagenes ?? [];
      documentos = Array.isArray(row.documentos) && row.documentos.length > 0 ? row.documentos : stand.documentos ?? [];
      documentosCategorias = normalizarCategorias(stand.documentosCategorias);
    }
  } else {
    const stands = await prisma.solicitudStand.findMany({
      where: { solicitudId },
      include: { gessStand: true },
    });
    standCodes = stands.map((s) => codigoComercialStand(s.gessStand.standCode));
    standsDetalle = stands.map((s) => ({
      standCode: codigoComercialStand(s.gessStand.standCode),
      bloqueId: s.gessStand.bloqueId,
      planoId: null,
      planoCodigo: null,
      planoNombre: null,
      precio: resolverPrecioStand(s.gessStand),
      tipoStand: s.gessStand.tipoStand,
      area: areaComercialStand(s.gessStand),
    }));
    /* Plano (pabellon) de cada bloque, para agrupar ubicaciones por pabellon. */
    const bloquesReserva = standsDetalle.map((s) => s.bloqueId).filter((v): v is string => Boolean(v));
    if (bloquesReserva.length > 0) {
      const bloquesPlano = await prisma.planoBloque.findMany({
        where: { bloqueId: { in: bloquesReserva } },
        select: { bloqueId: true, plano: { select: { id: true, codigo: true, nombre: true } } },
        orderBy: { plano: { updatedAt: "desc" } },
      });
      const planoPorBloque = new Map<string, { id: string; codigo: string; nombre: string }>();
      for (const b of bloquesPlano) {
        if (!planoPorBloque.has(b.bloqueId) && b.plano) planoPorBloque.set(b.bloqueId, b.plano);
      }
      standsDetalle = standsDetalle.map((s) => {
        const p = s.bloqueId ? (planoPorBloque.get(s.bloqueId) ?? null) : null;
        return { ...s, planoId: p?.id ?? null, planoCodigo: p?.codigo ?? null, planoNombre: p?.nombre ?? null };
      });
    }
    standCode = standCodes.join(", ");
    precio = stands.reduce((sum, s) => sum + resolverPrecioStand(s.gessStand), 0);
    const firstStand = stands[0];
    if (firstStand) {
      const first = firstStand.gessStand;
      eventoId = first.eventoId ?? null;
      tipoStand = first.tipoStand;
      medidas = first.medidas;
      estado = first.estado;
      bloqueId = first.bloqueId;
      pabellon = first.pabellon;
      ubicacion = first.ubicacion;
      imagenes = first.imagenes ?? [];
      documentosCategorias = normalizarCategorias(first.documentosCategorias);
      standApiId = first.standApiId;
      empresaMontajistaId = first.montajistaId;
      empresaMontajistaNombre = first.montajistaNombre;
    }
    documentos = row.documentos ?? [];
  }

    const docsList = row.docsAdjuntos.map((d) => ({
      id: d.id,
      url: d.url,
      nombre: d.nombre,
      userId: d.userId,
      uploadedBy: d.uploadedBy,
      categoria: d.categoria,
      requisito: d.requisito,
      origen: d.origen,
      estado: d.estado,
      motivoObservacion: d.motivoObservacion,
      observadoPor: d.observadoPor,
      observadoAt: d.observadoAt,
      sgcObservationId: d.sgcObservationId,
      sgcDocumentId: d.sgcDocumentId,
      sgcTitle: d.sgcTitle,
      sgcPieceId: d.sgcPieceId,
      createdAt: d.createdAt,
    }));

    /*
     * Observaciones por documento del SGC (campo OPCIONAL; la integracion puede no enviarlo).
     * Se mapea `documentId` del SGC -> archivo (tabla sgc_documento) -> documento local
     * (mismo nombre canonico) para que el cliente vea exactamente que corregir.
     */
    type ObservacionFila = {
      observationId?: string | null; documentId?: string | null; versionId?: string | null;
      versionNumber?: number | null; documentoLocalId?: string | null;
      categoria?: string | null; requisito?: string | null; nombre?: string | null; title?: string | null;
      message: string; severity?: string | null; status?: string | null;
      requiresDocumentChange?: boolean | null; requiresNewDocument?: boolean | null;
      expectedDocuments?: number | null; expectedDocumentTitles?: string[] | null;
      pieces?: Array<{ id: string; title: string; acceptedDocumentId?: string | null }> | null;
      documentsMissing?: number | null; documentIds?: string[] | null;
      resolvedAt?: string | null; createdBy?: string | null; createdAt?: string | null;
    };
    const obsRaw = (row.sgcExpediente?.observaciones as Array<Record<string, unknown>> | null) ?? null;
    let sgcObservaciones: ObservacionFila[] = [];
    if (row.sgcExpediente && Array.isArray(obsRaw) && obsRaw.length > 0) {      const sgcDocs = await prisma.sgcDocumento.findMany({
        where: { sgcExpedienteId: row.sgcExpediente.id },
        select: { documentId: true, fileName: true },
      });
      const archivoPorDocumentId = new Map(sgcDocs.map((d) => [d.documentId, d.fileName]));
      sgcObservaciones = obsRaw
        .map((o) => {
          const documentId = typeof o.documentId === "string" ? o.documentId : null;
          const fileName = documentId ? archivoPorDocumentId.get(documentId) ?? null : null;
          /*
           * Si el documento local tiene varias versiones, se prefiere la vigente (`activo`)
           * del mismo requisito/categoria; si no, se usa la que coincide por nombre.
           */
          const activo = (d: (typeof docsList)[number]) => !d.estado || d.estado === ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO;
          const porNombre = fileName ? docsList.find((d) => d.nombre === fileName) : undefined;
          const reemplazoActivo =
            porNombre && !activo(porNombre)
              ? docsList.find(
                  (d) =>
                    activo(d) &&
                    (d.requisito ?? null) === (porNombre.requisito ?? null) &&
                    (d.categoria ?? null) === (porNombre.categoria ?? null),
                )
              : undefined;
          const local = reemplazoActivo ?? porNombre;
          return {
            observationId: typeof o.observationId === "string" ? o.observationId : null,
            documentId,
            versionId: typeof o.versionId === "string" ? o.versionId : null,
            versionNumber: typeof o.versionNumber === "number" ? o.versionNumber : null,
            documentoLocalId: local?.id ?? null,
            categoria: local?.categoria ?? (typeof o.category === "string" ? o.category : null),
            requisito: local?.requisito ?? null,
            nombre: local?.nombre ?? null,
            title: typeof o.title === "string" ? o.title : null,
            message: typeof o.message === "string" ? o.message : "",
            severity: typeof o.severity === "string" ? o.severity : null,
            status: typeof o.status === "string" ? o.status : null,
            requiresDocumentChange: typeof o.requiresDocumentChange === "boolean" ? o.requiresDocumentChange : null,
            requiresNewDocument: typeof o.requiresNewDocument === "boolean" ? o.requiresNewDocument : null,
            expectedDocuments: typeof o.expectedDocuments === "number" ? o.expectedDocuments : null,
            expectedDocumentTitles: Array.isArray(o.expectedDocumentTitles)
              ? o.expectedDocumentTitles.filter((title): title is string => typeof title === "string")
              : null,
            pieces: Array.isArray(o.pieces)
              ? (o.pieces as Array<{ id: string; title: string; acceptedDocumentId?: string | null }>)
              : null,
            documentsMissing: typeof o.documentsMissing === "number" ? o.documentsMissing : null,
            documentIds: Array.isArray(o.documentIds)
              ? o.documentIds.filter((id): id is string => typeof id === "string")
              : null,
            resolvedAt: typeof o.resolvedAt === "string" ? o.resolvedAt : null,
            createdBy: typeof o.createdBy === "string" ? o.createdBy : null,
            createdAt: typeof o.createdAt === "string" ? o.createdAt : null,
          };
        })
        .filter((o) => o.message.length > 0);
    }

    let sgcSubsanacionReenviadaAt: string | null = null;
    if (
      row.sgcExpediente &&
      (row.sgcExpediente.lifecycleStatus === SGC_LIFECYCLE_STATUSES.OBSERVED ||
        row.sgcExpediente.lifecycleStatus === SGC_LIFECYCLE_STATUSES.REJECTED)
    ) {
      const ultima = await prisma.sgcSubsanacion.findFirst({
        where: { sgcExpedienteId: row.sgcExpediente.id, estado: "reenviado" },
        orderBy: { reenviadoAt: "desc" },
        select: { reenviadoAt: true },
      });
      sgcSubsanacionReenviadaAt = ultima?.reenviadoAt ? ultima.reenviadoAt.toISOString() : null;
    }

    // Empresa vinculada y nombre del usuario solicitante (user_role)
    const solicitudUserId = row.userId;
    let nombreUsuario: string | null = null;
    let paisEmpresa: string | null = null;
    let rucCuenta: string | null = null;
    let ruc: string | null = (row.datosFacturacion as { numeroDocumento?: string | null } | null)?.numeroDocumento?.trim() || null;
    if (solicitudUserId) {
      const userRole = await prisma.userRole.findFirst({
        where: { userId: solicitudUserId },
        select: { nombreEmpresa: true, nombre: true, apellidos: true, empresaId: true },
      });
      if (!empresa && userRole?.nombreEmpresa) empresa = userRole.nombreEmpresa;
      if (userRole?.empresaId) {
        const empresaVinculada = await prisma.empresa.findUnique({
          where: { id: userRole.empresaId },
          select: { pais: true, ruc: true },
        });
        paisEmpresa = empresaVinculada?.pais ?? null;
        rucCuenta = empresaVinculada?.ruc?.trim() || null;
        if (!ruc) ruc = empresaVinculada?.ruc?.trim() || null;
      }
      nombreUsuario = nombreCompleto(userRole?.nombre, userRole?.apellidos);
    }

    /*
     * Cuentas provisionales (`acceso-<ruc>@acceso.iimp`): si el usuario ya no existe
     * en user_role o el stand no trae empresa, se resuelve la ficha por el documento
     * embebido en el correo (razon social y representante legal).
     */
    if (!empresa || !nombreUsuario || !ruc) {
      const documento = documentoDesdeEmailProvisional(row.email);
      if (documento && !ruc) ruc = documento;
      if (documento && (!empresa || !nombreUsuario)) {
        const empresaProvisional = await prisma.empresa.findFirst({
          where: { ruc: documento },
          select: { razonSocial: true, representanteLegalNombre: true, pais: true },
        });
        if (!empresa && empresaProvisional?.razonSocial) empresa = empresaProvisional.razonSocial;
        if (!paisEmpresa) paisEmpresa = empresaProvisional?.pais ?? null;
        if (!nombreUsuario) nombreUsuario = empresaProvisional?.representanteLegalNombre ?? null;
      }
    }

    /* Pabellones con dos empresas: la bandeja muestra a la que firma el contrato (la otra solo recibe la factura). */
    if (row.contratoEmpresaId) {
      const empresaContrato = await prisma.empresa.findUnique({
        where: { id: row.contratoEmpresaId },
        select: { razonSocial: true, ruc: true, pais: true, representanteLegalNombre: true },
      });
      if (empresaContrato) {
        empresa = empresaContrato.razonSocial;
        ruc = empresaContrato.ruc;
        paisEmpresa = empresaContrato.pais;
        if (!nombreUsuario) nombreUsuario = empresaContrato.representanteLegalNombre;
      }
    }

    /* Auspicios (referencia a KBServicios): solo el tipo con auspicios los tiene. Si no hay stands, el evento sale de ellos. */
    let auspicios: SolicitudAuspicioEntity[] | undefined;
    if (esSolicitudConAuspicios(row.tipo)) {
      auspicios = await listarAuspiciosDe(solicitudId);
      const primero = auspicios[0];
      if (!eventoId && primero) {
        const evento = await prisma.evento.findFirst({
          where: { tipoEvento: primero.tipoEvento, codigoEvento: primero.codigoEvento },
          select: { id: true },
        });
        eventoId = evento?.id ?? null;
      }
    }

    return {
    id: solicitudId,
    eventoId,
    auspicios,
    gessStandId,
    standCode,
    standCodes,
    standsDetalle,
    tipoStand,
    medidas,
    empresa,
    pais: paisEmpresa,
    ruc,
    email: row.email,
    userId: row.userId,
    tipo: row.tipo ?? null,
    tipoContrato: row.tipoContrato ?? null,
    nombreUsuario,
    standApiId,
    bloqueId,
    pabellon,
    ubicacion,
    precio,
    moneda: row.moneda ?? "USD",
    tipoCambio: row.tipoCambio ?? null,
    documentosCategorias,
    empresaMontajistaId,
    empresaMontajistaNombre,
    estado,
    estadoPago: row.estadoPago ?? null,
    recortePlanoUrl: row.recortePlanoUrl ?? null,
    planCuotas: (row.planCuotas ?? null) as PlanCuotasSolicitud | null,
    iimpContrato: row.iimpContrato ?? null,
    iimpCuentaCorriente: row.iimpCuentaCorriente ?? null,
    iimpClienteCodigo: row.iimpClienteCodigo ?? null,
    iimpReserva: (row.iimpReserva ?? null) as unknown,
    iimpReservaAt: row.iimpReservaAt ?? null,
    estadoSolicitud: estadoSolicitudConSgc(row.estado, revisiones, row.sgcExpediente, isSgcEnabled()),
    flgActivo: row.flgActivo,
    contratoHabilitado: row.contratoHabilitado,
    documentos,
    imagenes,
    docsAdjuntosCount: row._count.docsAdjuntos,
    clienteDocsAdjuntosCount: docsList.filter((d) => d.userId === row.userId).length,
    docsAdminCount: docsList.filter((d) => d.userId === null).length,
    docsAdjuntos: docsList,
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
    revisiones,
    reevaluaciones,
    revisionAsociado: revisiones.find((r) => r.area === REVISION_AREAS.ASOCIADO) ?? null,
    revisionLegal: revisiones.find((r) => r.area === REVISION_AREAS.LEGAL) ?? null,
    tieneFacturacion: row.facturaciones.length > 0,
    facturacionConMovimiento: conMovimientoEnFacturacion(row),
    tipoFacturacion: row.facturaciones[0]?.tipo ?? null,
    facturacionId: row.facturaciones[0]?.id ?? null,
    facturacionAnticipadaAt: row.facturacionAnticipadaAt ?? null,
    facturacionAnticipadaPor: row.facturacionAnticipadaPor ?? null,
    contratoTitular: esContratoTitular(row.contratoTitular) ? row.contratoTitular : null,
    rucCuenta,
    contratoEmpresaId: row.contratoEmpresaId ?? null,
    facturacionEmpresaId: row.facturacionEmpresaId ?? null,
    ocultarFechasCuotas: row.ocultarFechasCuotas === true,
    sgcEstadoEnvio: row.sgcExpediente?.estadoEnvio ?? null,
    sgcLifecycleStatus: row.sgcExpediente?.lifecycleStatus ?? null,
    sgcStage: row.sgcExpediente?.stage ?? null,
    sgcLastSyncedAt: row.sgcExpediente?.lastSyncedAt ?? null,
    sgcDevolucionMotivo: row.sgcExpediente?.devolucionMotivo ?? null,
    sgcDevolucionRequiereCambio: row.sgcExpediente?.devolucionRequiereCambio ?? null,
    sgcSubsanacionMotivo: row.sgcExpediente?.subsanacionMotivo ?? null,
    sgcSubsanacionModo: row.sgcExpediente?.subsanacionModo ?? null,
    sgcSubsanacionReenviadaAt,
    sgcObservaciones,
    sgcDocumentosEnviados: (row.sgcExpediente?._count?.documentos ?? 0) > 0,
    sgcAprobadoSinEnvio: row.sgcExpediente?.bypassAprobado === true && !row.sgcExpediente.contractId,
    sgcEnabled: isSgcEnabled(),
    sgcVinculo: row.sgcVinculoContractId
      ? {
          contractId: row.sgcVinculoContractId,
          codigo: row.sgcVinculoCodigo ?? null,
          vinculadoAt: row.sgcVinculoAt ?? null,
          vinculadoPor: row.sgcVinculoPor ?? null,
          aproboRevision: row.sgcVinculoAprobo,
        }
      : null,
  };
}

/** Inicio/fin del dia en hora de Peru (UTC-5, sin horario de verano). */
/** Condicion SQL por bandeja (tipo de solicitud) para consultas crudas; sin tipo no filtra. */
function filtroSqlDeTipo(tipo: SolicitudesFiltroTipo | undefined): Prisma.Sql {
  if (tipo === SOLICITUDES_FILTRO_TIPO.REGULAR) return Prisma.sql`AND s.tipo IS NULL`;
  if (tipo === SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA) return Prisma.sql`AND s.tipo = ${TIPOS_SOLICITUD.RESERVA_EMPRESA}`;
  if (tipo === SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO) return Prisma.sql`AND s.tipo = ${TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO}`;
  return Prisma.empty;
}

function inicioDiaLima(fecha: string): Date {
  return dateUtils.toDate(`${fecha}T00:00:00.000-05:00`) ?? dateUtils.now();
}

function finDiaLima(fecha: string): Date {
  return dateUtils.toDate(`${fecha}T23:59:59.999-05:00`) ?? dateUtils.now();
}

export class SolicitudesPrismaRepository implements ISolicitudesRepository {
  async paisesConteo(params: { eventoId: string; incluirInactivas?: boolean; tipo?: SolicitudesFiltroTipo }): Promise<PaisConteo[]> {
    const filtroActivo = params.incluirInactivas ? Prisma.empty : Prisma.sql`AND s.flg_activo = true`;
    const filtroTipo = filtroSqlDeTipo(params.tipo);
    const filtroEvento = Prisma.sql`AND (
      EXISTS (SELECT 1 FROM gess_stand gs_evento WHERE gs_evento.id = s.gess_stand_id AND gs_evento.evento_id = ${params.eventoId})
      OR EXISTS (
        SELECT 1
        FROM solicitud_auspicio sa_evento
        JOIN evento ev_ausp ON ev_ausp.tipo_evento = sa_evento.tipo_evento AND ev_ausp.codigo_evento = sa_evento.codigo_evento
        WHERE sa_evento.solicitud_id = s.id AND sa_evento.flg_activo = true AND ev_ausp.id = ${params.eventoId}
      )
      OR EXISTS (
        SELECT 1
        FROM solicitud_stand ss_evento
        JOIN gess_stand gs_evento2 ON gs_evento2.id = ss_evento.gess_stand_id
        WHERE ss_evento.solicitud_id = s.id AND gs_evento2.evento_id = ${params.eventoId}
      )
    )`;

    return prisma.$queryRaw<PaisConteo[]>(Prisma.sql`
      WITH sol_base AS (
        SELECT
          s.id,
          COALESCE(
            s.contrato_empresa_id,
            (SELECT ur.empresa_id FROM user_role ur WHERE ur.user_id = s.user_id AND ur.empresa_id IS NOT NULL LIMIT 1)
          ) AS empresa_id
        FROM solicitud s
        WHERE true ${filtroActivo} ${filtroEvento} ${filtroTipo}
      )
      SELECT
        e.pais,
        COUNT(DISTINCT sb.id)::int AS solicitudes
      FROM sol_base sb
      LEFT JOIN empresa e ON e.id = sb.empresa_id
      GROUP BY e.pais
      ORDER BY solicitudes DESC, e.pais ASC NULLS LAST
    `);
  }

  async listar(params: SolicitudesListParams): Promise<SolicitudesPaginatedResult> {
    /* Excluye las bajas logicas (`flgActivo = false`) en TODOS los listados. */
    const and: Record<string, unknown>[] = [{ flgActivo: true }];
    if (params.eventoId) {
      /* Una solicitud solo de auspicios no tiene stands: se enlaza al evento por su referencia en KBServicios. */
      const eventoRef = await prisma.evento.findUnique({
        where: { id: params.eventoId },
        select: { tipoEvento: true, codigoEvento: true },
      });
      and.push({
        OR: [
          { gessStand: { eventoId: params.eventoId } },
          { stands: { some: { gessStand: { eventoId: params.eventoId } } } },
          ...(eventoRef
            ? [{ auspicios: { some: { flgActivo: true, tipoEvento: eventoRef.tipoEvento, codigoEvento: eventoRef.codigoEvento } } }]
            : []),
        ],
      });
    }
    if (params.userId) {
      and.push({ userId: params.userId });
    }
    if (params.tipo === SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA) {
      and.push({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA });
    } else if (params.tipo === SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO) {
      and.push({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO });
    } else if (params.tipo === SOLICITUDES_FILTRO_TIPO.REGULAR) {
      and.push({ tipo: null });
    }
    if (params.empresaId) {
      /* "Ver como": incluye a todos los usuarios vinculados a la empresa. */
      const { userIds, emails } = await usuariosDeEmpresa(params.empresaId);
      and.push(
        userIds.length > 0 || emails.length > 0
          ? {
              OR: [
                ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
                ...(emails.length > 0 ? [{ email: { in: emails } }] : []),
              ],
            }
          : { id: "__sin_empresa__" },
      );
    }
    if (params.search) {
      const q = params.search;
      /* La empresa/usuario puede venir de user_role (fallback cuando el stand no la trae). */
      const usuarios = await prisma.userRole.findMany({
        where: {
          OR: [
            { nombreEmpresa: { contains: q, mode: "insensitive" } },
            { nombre: { contains: q, mode: "insensitive" } },
            { apellidos: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        },
        select: { userId: true },
        take: 500,
      });
      const userIds = usuarios.map((u) => u.userId);
      and.push({
        OR: [
          /* Codigo corto de la solicitud (prefijo del id, el mismo del Exportar). */
          ...(esCodigoSolicitud(q) ? [{ id: { startsWith: prefijoIdDesdeCodigo(q) } }] : []),
          { email: { contains: q, mode: "insensitive" } },
          { iimpContrato: { contains: q, mode: "insensitive" } },
          { iimpClienteCodigo: { contains: q, mode: "insensitive" } },
          ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
          { contratoEmpresa: { is: { razonSocial: { contains: q, mode: "insensitive" } } } },
          { facturacionEmpresa: { is: { razonSocial: { contains: q, mode: "insensitive" } } } },
          { gessStand: { is: { OR: [{ empresa: { contains: q, mode: "insensitive" } }, { standCode: { contains: q, mode: "insensitive" } }] } } },
          { stands: { some: { gessStand: { OR: [{ empresa: { contains: q, mode: "insensitive" } }, { standCode: { contains: q, mode: "insensitive" } }] } } } },
        ],
      });
    }
    if (params.empresa) {
      const q = params.empresa;
      const usuarios = await prisma.userRole.findMany({
        where: { nombreEmpresa: { contains: q, mode: "insensitive" } },
        select: { userId: true },
        take: 500,
      });
      const userIds = usuarios.map((u) => u.userId);
      and.push({
        OR: [
          ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
          { contratoEmpresa: { is: { razonSocial: { contains: q, mode: "insensitive" } } } },
          { gessStand: { is: { empresa: { contains: q, mode: "insensitive" } } } },
          { stands: { some: { gessStand: { empresa: { contains: q, mode: "insensitive" } } } } },
        ],
      });
    }
    if (params.standCode) {
      const q = params.standCode;
      and.push({
        OR: [
          { gessStand: { is: { standCode: { contains: q, mode: "insensitive" } } } },
          { stands: { some: { gessStand: { standCode: { contains: q, mode: "insensitive" } } } } },
        ],
      });
    }
    if (params.pais) {
      const empresasPais = await prisma.empresa.findMany({
        where: { pais: params.pais },
        select: { id: true, sieCode: true, ruc: true },
      });
      const empresaIds = empresasPais.map((e) => e.id);
      const referencias = [...new Set([
        ...empresaIds,
        ...empresasPais.map((e) => e.sieCode).filter((v): v is string => Boolean(v)),
        ...empresasPais.map((e) => e.ruc).filter((v): v is string => Boolean(v)),
      ])];
      const usuarios = referencias.length > 0
        ? await prisma.userRole.findMany({
            where: {
              OR: [
                { empresaId: { in: empresaIds } },
                { idEmpresa: { in: referencias } },
              ],
            },
            select: { userId: true },
          })
        : [];
      const userIds = [...new Set(usuarios.map((u) => u.userId).filter(Boolean))];
      const provisionales = empresasPais
        .map((e) => e.ruc)
        .filter((ruc): ruc is string => Boolean(ruc))
        .map((ruc) => ({
          email: { startsWith: `acceso-${ruc.toLowerCase()}@acceso.iimp` },
        }));
      const porEmpresaContrato = empresaIds.length > 0 ? [{ contratoEmpresaId: { in: empresaIds } }] : [];
      /* Con dos empresas manda el pais de la que firma, no el de la cuenta. */
      const porCuenta = [...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []), ...provisionales]
        .map((filtro) => ({ contratoEmpresaId: null, ...filtro }));
      and.push(
        porCuenta.length > 0 || porEmpresaContrato.length > 0
          ? { OR: [...porCuenta, ...porEmpresaContrato] }
          : { id: "__sin_pais__" },
      );
    }
    if (params.areaPendiente) {
      and.push({ revisiones: { some: { area: params.areaPendiente, estado: ESTADOS_REVISION.PENDIENTE } } });
    }
    if (params.docsObservados) {
      and.push({ docsAdjuntos: { some: { flgActivo: true, estado: ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO } } });
    }
    if (params.moneda) {
      and.push({ moneda: params.moneda });
    }
    if (params.sgc === SOLICITUDES_FILTRO_SGC.CON) {
      and.push({ sgcExpediente: { isNot: null } });
    } else if (params.sgc === SOLICITUDES_FILTRO_SGC.SIN) {
      and.push({ sgcExpediente: { is: null } });
    } else if (params.sgc === SOLICITUDES_FILTRO_SGC.OBSERVADO) {
      and.push({ sgcExpediente: { is: { lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED } } });
    } else if (params.sgc === SOLICITUDES_FILTRO_SGC.RECHAZADO) {
      and.push({ sgcExpediente: { is: { lifecycleStatus: SGC_LIFECYCLE_STATUSES.REJECTED } } });
    }
    if (params.contrato === SOLICITUDES_FILTRO_CONTRATO.SIN_GENERADO) {
      and.push({
        docsAdjuntos: {
          none: {
            flgActivo: true,
            categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
            estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          },
        },
      });
    } else if (params.contrato === SOLICITUDES_FILTRO_CONTRATO.SIN_FIRMADO) {
      and.push({
        docsAdjuntos: {
          none: {
            flgActivo: true,
            categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
            estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          },
        },
      });
    }
    if (params.desde || params.hasta) {
      and.push({
        createdAt: {
          ...(params.desde ? { gte: inicioDiaLima(params.desde) } : {}),
          ...(params.hasta ? { lte: finDiaLima(params.hasta) } : {}),
        },
      });
    }
    const where = { AND: and };
    const orderBy = { updatedAt: params.orden === "antiguos" ? ("asc" as const) : ("desc" as const) };
    const skip = (params.page - 1) * params.perPage;
    const include = {
      gessStand: true,
      revisiones: true,
      reevaluaciones: { orderBy: { createdAt: "desc" as const } },
      docsAdjuntos: { where: { flgActivo: true } },
      facturaciones: { where: { flgActivo: true }, include: FACTURACION_CON_CONTEO_MOVIMIENTO },
      sgcExpediente: { include: { _count: { select: { documentos: true } } } },
      _count: { select: { docsAdjuntos: { where: { flgActivo: true } }, facturacionesProgramadas: PROGRAMADAS_ACTIVAS, facturacionIntentos: true } },
    } satisfies Prisma.SolicitudInclude;

    /*
     * El estado es calculado (revisiones), no una columna: si se filtra por estado se
     * resuelven primero los IDs que cumplen y luego se hidrata solo la pagina pedida.
     */
    if (params.estado || params.observadoPor) {
      const lite = await prisma.solicitud.findMany({
        where: where as never,
        select: {
          id: true,
          estado: true,
          revisiones: { select: { area: true, estado: true } },
          sgcExpediente: { select: { lifecycleStatus: true, devolucionRequiereCambio: true } },
        },
        orderBy,
      });
      const ids = lite
        .filter((r) => {
          const estado = estadoSolicitudConSgc(
            r.estado,
            r.revisiones as unknown as RevisionEntity[],
            r.sgcExpediente,
            isSgcEnabled(),
          );
          if (params.estado && estado !== params.estado) return false;
          if (!params.observadoPor) return true;
          return observadaPorArea(
            {
              revisiones: r.revisiones as unknown as Array<{ area: string; estado?: string | null }>,
              sgcLifecycleStatus: r.sgcExpediente?.lifecycleStatus,
              sgcDevolucionRequiereCambio: r.sgcExpediente?.devolucionRequiereCambio,
            },
            params.observadoPor,
          );
        })
        .map((r) => r.id);
      const total = ids.length;
      const pageIds = ids.slice(skip, skip + params.perPage);
      const rows = pageIds.length
        ? await prisma.solicitud.findMany({ where: { id: { in: pageIds } }, include })
        : [];
      const rowsById = new Map(rows.map((r) => [r.id, r]));
      const data = await Promise.all(
        pageIds.map((id) => rowsById.get(id)).filter((r): r is NonNullable<typeof r> => Boolean(r)).map((r) => mapRow(r)),
      );
      return {
        data,
        total,
        page: params.page,
        perPage: params.perPage,
        totalPages: Math.ceil(total / params.perPage),
      };
    }

    const [total, rows] = await Promise.all([
      prisma.solicitud.count({ where: where as never }),
      prisma.solicitud.findMany({
        where: where as never,
        include,
        orderBy,
        skip,
        take: params.perPage,
      }),
    ]);

    const data = await Promise.all(rows.map((r) => mapRow(r)));

    return {
      data,
      total,
      page: params.page,
      perPage: params.perPage,
      totalPages: Math.ceil(total / params.perPage),
    };
  }

  async listarIdsPorEmpresa(
    empresaId: string,
    ruc: string | null,
    sieCode: string | null,
  ): Promise<string[]> {
    const { userIds, emails } = await usuariosDeEmpresa(empresaId);
    const referencias = [ruc, sieCode].filter((v): v is string => Boolean(v));
    const provisionales = ruc ? [{ email: { startsWith: `acceso-${ruc.toLowerCase()}@acceso.iimp` } }] : [];
    const filas = await prisma.solicitud.findMany({
      where: {
        flgActivo: true,
        OR: [
          ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
          ...(emails.length > 0 ? [{ email: { in: emails } }] : []),
          ...provisionales,
          { contratoEmpresaId: empresaId },
          ...(referencias.length > 0
            ? [
                { gessStand: { is: { empresa: { in: referencias } } } },
                { stands: { some: { gessStand: { empresa: { in: referencias } } } } },
              ]
            : []),
        ],
      },
      select: { id: true },
    });
    return filas.map((fila) => fila.id);
  }

  async listarPorIds(ids: string[]): Promise<SolicitudRow[]> {
    const unicos = [...new Set(ids.filter(Boolean))];
    if (unicos.length === 0) return [];
    const rows = await prisma.solicitud.findMany({
      where: { id: { in: unicos } },
      include: {
        gessStand: true,
        revisiones: true,
        reevaluaciones: { orderBy: { createdAt: "desc" } },
        docsAdjuntos: { where: { flgActivo: true } },
        facturaciones: { where: { flgActivo: true }, include: FACTURACION_CON_CONTEO_MOVIMIENTO },
        sgcExpediente: { include: { _count: { select: { documentos: true } } } },
        _count: { select: { docsAdjuntos: { where: { flgActivo: true } }, facturacionesProgramadas: PROGRAMADAS_ACTIVAS, facturacionIntentos: true } },
      },
    });
    const porId = new Map(rows.map((r) => [r.id, r]));
    return Promise.all(
      unicos.map((id) => porId.get(id)).filter((r): r is NonNullable<typeof r> => Boolean(r)).map((r) => mapRow(r)),
    );
  }

  async detalle(solicitudId: string): Promise<SolicitudRow | null> {
    const row = await prisma.solicitud.findUnique({
      where: { id: solicitudId },
      include: {
        gessStand: true,
        revisiones: true,
        reevaluaciones: { orderBy: { createdAt: "desc" } },
        docsAdjuntos: { where: { flgActivo: true } },
        /* Igual que la bandeja: una facturacion dada de baja no cuenta (ni para "en Facturacion" ni para su enlace). */
        facturaciones: { where: { flgActivo: true }, include: FACTURACION_CON_CONTEO_MOVIMIENTO },
        sgcExpediente: { include: { _count: { select: { documentos: true } } } },
        _count: { select: { docsAdjuntos: { where: { flgActivo: true } }, facturacionesProgramadas: PROGRAMADAS_ACTIVAS, facturacionIntentos: true } },
      },
    });
    if (!row) return null;
    const detalle = await mapRow(row);
    return admiteEmpresasContrato(row.tipo)
      ? { ...detalle, tieneComprobanteCuota: await tieneComprobanteCuota(prisma, solicitudId) }
      : detalle;
  }

  async crearOActualizarRevision(data: {
    solicitudId: string;
    area: string;
    estado: string;
    comentario?: string;
    reviewerEmail: string;
  }): Promise<RevisionEntity> {
    const existing = await prisma.revision.findUnique({
      where: { solicitudId_area: { solicitudId: data.solicitudId, area: data.area } },
    });

    if (existing) {
      await prisma.revisionHistorial.create({
        data: {
          solicitudId: existing.solicitudId,
          area: existing.area,
          estadoAnterior: existing.estado,
          comentarioAnterior: existing.comentario,
          motivo: existing.estado !== data.estado ? `cambio a ${data.estado}` : "actualizo justificacion",
          createdBy: data.reviewerEmail,
        },
      });

      const updated = await prisma.revision.update({
        where: { id: existing.id },
        data: {
          estado: data.estado,
          comentario: data.comentario ?? null,
          updatedBy: data.reviewerEmail,
        },
      });
      const result = mapRevision(updated);
      result.estadoAnterior = existing.estado;
      result.fuePrimeraRevision = existing.estado === RESULTADOS_APROBACION.PENDIENTE;
      return result;
    }

    const created = await prisma.revision.create({
      data: {
        solicitudId: data.solicitudId,
        area: data.area,
        estado: data.estado,
        comentario: data.comentario ?? null,
        createdBy: data.reviewerEmail,
        updatedBy: data.reviewerEmail,
      },
    });
    const result = mapRevision(created);
    result.estadoAnterior = null;
    result.fuePrimeraRevision = true;
    return result;
  }

  async touchAuditoria(solicitudId: string, actor: string | null, ip: string | null): Promise<void> {
    await prisma.solicitud.update({
      where: { id: solicitudId },
      data: { updatedBy: actor, updatedIp: ip },
    });
  }

  async crearRevisionInicial(solicitudId: string, area: string): Promise<RevisionEntity> {
    const created = await prisma.revision.create({
      data: { solicitudId, area, estado: ESTADOS_REVISION.PENDIENTE },
    });
    const result = mapRevision(created);
    result.estadoAnterior = null;
    result.fuePrimeraRevision = false;
    return result;
  }

  async crearSolicitud(
    standIds: string[],
    userId?: string,
    email?: string,
    datosFacturacion?: DatosFacturacionSolicitud | null,
    auditoria?: { actor?: string | null; ip?: string | null },
    moneda?: { moneda: string; tipoCambio: number | null },
    tipo?: string | null,
    tipoContrato?: string | null,
    ocultarFechasCuotas?: boolean,
  ): Promise<string> {
    const created = await prisma.solicitud.create({
      data: {
        ocultarFechasCuotas: ocultarFechasCuotas === true,
        gessStandId: standIds.length === 1 ? standIds[0] : null,
        userId: userId ?? null,
        email: email ?? null,
        tipo: tipo ?? null,
        tipoContrato: tipoContrato ?? null,
        datosFacturacion: (datosFacturacion ?? undefined) as never,
        moneda: moneda?.moneda ?? "USD",
        tipoCambio: moneda?.tipoCambio ?? 1,
        createdBy: auditoria?.actor ?? null,
        updatedBy: auditoria?.actor ?? null,
        createdIp: auditoria?.ip ?? null,
        updatedIp: auditoria?.ip ?? null,
      },
    });

    if (standIds.length > 1) {
      for (const standId of standIds) {
        await prisma.solicitudStand.create({
          data: { solicitudId: created.id, gessStandId: standId },
        });
      }
    }

    return created.id;
  }

  async guardarAuspicios(solicitudId: string, auspicios: SolicitudAuspicioInput[]): Promise<void> {
    if (auspicios.length === 0) return;
    await prisma.solicitudAuspicio.createMany({
      data: auspicios.map((a) => ({
        solicitudId,
        tipoEvento: a.tipoEvento,
        codigoEvento: a.codigoEvento,
        codAuspicio: a.codAuspicio,
        nombre: a.nombre,
        tipo: a.tipo,
        importe: a.importe,
        moneda: a.moneda,
        importeContrato: a.importeContrato,
      })),
    });
  }

  listarAuspicios(solicitudId: string): Promise<SolicitudAuspicioEntity[]> {
    return listarAuspiciosDe(solicitudId);
  }

  /**
   * Contexto de una alerta: evento de la solicitud (via su stand) y empresa del destinatario.
   * Sin solicitud ni empresa devuelve nulls (alertas legacy / de sistema).
   */
  private async contextoAlerta(solicitudId: string | null | undefined, userId: string | null): Promise<{ eventoId: string | null; empresaId: string | null }> {
    const [solicitud, cuenta] = await Promise.all([
      solicitudId
        ? prisma.solicitud.findUnique({ where: { id: solicitudId }, select: { gessStand: { select: { eventoId: true } }, stands: { take: 1, select: { gessStand: { select: { eventoId: true } } } }, auspicios: { where: { flgActivo: true }, take: 1, select: { tipoEvento: true, codigoEvento: true } } } })
        : Promise.resolve(null),
      userId && userId !== ADMIN_USER_ID
        ? prisma.userRole.findFirst({ where: { userId, empresaId: { not: null } }, select: { empresaId: true } })
        : Promise.resolve(null),
    ]);
    let eventoId = solicitud?.gessStand?.eventoId ?? solicitud?.stands[0]?.gessStand.eventoId ?? null;
    const auspicio = solicitud?.auspicios?.[0];
    if (!eventoId && auspicio) {
      const evento = await prisma.evento.findFirst({
        where: { tipoEvento: auspicio.tipoEvento, codigoEvento: auspicio.codigoEvento },
        select: { id: true },
      });
      eventoId = evento?.id ?? null;
    }
    return { eventoId, empresaId: cuenta?.empresaId ?? null };
  }

  /**
   * Crea la alerta salvo que ya exista una igual SIN LEER para el mismo destinatario
   * (mismo tipo, clave, mensaje y solicitud): evita el spam por reintentos de webhook/sync.
   */
  private async crearAlertaUnica(data: {
    userId: string;
    tipo: string;
    titulo: string;
    mensaje: string;
    clave: string;
    datos: unknown;
    url?: string;
    solicitudId?: string | null;
    eventoId: string | null;
    empresaId: string | null;
  }): Promise<void> {
    const repetida = await prisma.alerta.findFirst({
      where: {
        userId: data.userId,
        tipo: data.tipo,
        clave: data.clave,
        mensaje: data.mensaje,
        solicitudId: data.solicitudId ?? null,
        leida: false,
      },
      select: { id: true },
    });
    if (repetida) return;
    await prisma.alerta.create({
      data: {
        userId: data.userId,
        tipo: data.tipo,
        titulo: data.titulo,
        mensaje: data.mensaje,
        clave: data.clave,
        datos: data.datos as never,
        url: data.url,
        solicitudId: data.solicitudId ?? null,
        eventoId: data.eventoId,
        empresaId: data.empresaId,
      },
    });
  }

  async crearAlertaReserva(data: { userId: string; tipo: string; clave: string; datos: unknown; url?: string; solicitudId?: string }): Promise<void> {
    const { titulo, mensaje } = getAlertaPlantilla(data.clave as never, IDIOMAS.ES, data.datos as never) ?? { titulo: "", mensaje: "" };
    const contexto = await this.contextoAlerta(data.solicitudId, data.userId);
    await this.crearAlertaUnica({ ...data, titulo, mensaje, ...contexto });
  }

  async crearReevaluacion(solicitudId: string, estado: string, motivo: string | null, documentos: unknown, createdBy: string): Promise<ReevaluacionEntity> {
    const created = await prisma.reevaluacion.create({
      data: { solicitudId, estado, motivo, documentos: documentos ?? [], createdBy, updatedBy: createdBy },
    });
    return { id: created.id, solicitudId: created.solicitudId, estado: created.estado, motivo: created.motivo, documentos: created.documentos, createdBy: created.createdBy, updatedBy: created.updatedBy, createdAt: created.createdAt, updatedAt: created.updatedAt };
  }

  async tieneReevaluacionPendiente(solicitudId: string): Promise<boolean> {
    const exist = await prisma.reevaluacion.findFirst({ where: { solicitudId, estado: ESTADOS_REEVALUACION.PENDIENTE } });
    return !!exist;
  }

  async atenderReevaluacionAprobacion(reevaluacionId: string, reviewerEmail: string): Promise<void> {
    const reevaluacion = await prisma.reevaluacion.findUnique({ where: { id: reevaluacionId } });
    if (!reevaluacion) throw new Error("NOT_FOUND");

    const revisiones = await prisma.revision.findMany({ where: { solicitudId: reevaluacion.solicitudId } });
    for (const rev of revisiones) {
      await prisma.revisionHistorial.create({
        data: { solicitudId: rev.solicitudId, area: rev.area, estadoAnterior: rev.estado, comentarioAnterior: rev.comentario, motivo: "aprobacion de re-evaluacion", createdBy: reviewerEmail },
      });
      await prisma.revision.update({ where: { id: rev.id }, data: { estado: ESTADOS_REVISION.PENDIENTE, comentario: null, updatedBy: reviewerEmail } });
    }
    await prisma.reevaluacion.update({ where: { id: reevaluacionId }, data: { estado: ESTADOS_REEVALUACION.APROBADO, updatedBy: reviewerEmail } });

    if (reevaluacion.documentos && Array.isArray(reevaluacion.documentos) && reevaluacion.documentos.length > 0) {
      await prisma.solicitud.update({ where: { id: reevaluacion.solicitudId }, data: { documentos: reevaluacion.documentos as never } });
    }
  }

  async atenderReevaluacionRechazo(reevaluacionId: string, reviewerEmail: string): Promise<void> {
    const reevaluacion = await prisma.reevaluacion.findUnique({ where: { id: reevaluacionId } });
    if (!reevaluacion) throw new Error("NOT_FOUND");

    await prisma.reevaluacion.update({ where: { id: reevaluacionId }, data: { estado: ESTADOS_REEVALUACION.RECHAZADO, updatedBy: reviewerEmail } });

    const solicitud = await prisma.solicitud.findUnique({ where: { id: reevaluacion.solicitudId }, select: { gessStandId: true } });
    if (solicitud?.gessStandId) {
      await this.liberarStandGess(solicitud.gessStandId);
    } else {
      const stands = await prisma.solicitudStand.findMany({ where: { solicitudId: reevaluacion.solicitudId }, select: { gessStandId: true } });
      for (const s of stands) {
        await this.liberarStandGess(s.gessStandId);
      }
    }
    await prisma.revision.deleteMany({ where: { solicitudId: reevaluacion.solicitudId } });
  }

  async darDeBajaSolicitud(solicitudId: string, autor: string): Promise<void> {
    const solicitud = await prisma.solicitud.findUnique({ where: { id: solicitudId }, select: { gessStandId: true, flgActivo: true } });
    if (!solicitud || !solicitud.flgActivo) throw new Error("NOT_FOUND");

    /*
     * La orden de pago cae con la solicitud si no tiene movimientos: sin pagos, comprobantes ni factura
     * solicitada. Con movimientos sigue activa y visible en Facturacion.
     */
    await prisma.$transaction(async (tx) => {
      await tx.solicitud.update({ where: { id: solicitudId }, data: { flgActivo: false } });
      const sinMovimientos = await tx.facturacion.findMany({
        where: {
          solicitudId,
          flgActivo: true,
          estado: { not: ESTADOS_FACTURACION.PAGADO },
          cuotas: { none: CUOTA_CON_MOVIMIENTO },
        },
        select: { id: true },
      });
      if (sinMovimientos.length === 0) return;
      await tx.facturacion.updateMany({ where: { id: { in: sinMovimientos.map((f) => f.id) } }, data: { flgActivo: false } });
      await tx.facturacionHistorial.createMany({
        data: sinMovimientos.map((f) => ({
          facturacionId: f.id,
          accion: ACCIONES_FACTURACION.ELIMINAR,
          detalle: "Registro dado de baja junto con su solicitud",
          createdBy: autor,
        })),
      });
    });

    if (solicitud.gessStandId) {
      await this.liberarStandGess(solicitud.gessStandId);
    } else {
      const stands = await prisma.solicitudStand.findMany({ where: { solicitudId }, select: { gessStandId: true } });
      for (const s of stands) {
        await this.liberarStandGess(s.gessStandId);
      }
    }
  }

  /**
   * Devuelve un stand liberado a su estado correcto segun jerarquia: si conserva
   * snapshot de pre-reserva vuelve a `pre_reservado` (la pre-reserva revive al
   * caerse la solicitud); si no, a `disponible` como siempre.
   */
  private async liberarStandGess(gessStandId: string): Promise<void> {
    const stand = await prisma.gessStand.findUnique({
      where: { id: gessStandId },
      select: { preReservaAt: true, preReservaRazonSocial: true, preReservaTitulo: true },
    });
    const conPreReserva = Boolean(stand && (stand.preReservaAt || stand.preReservaRazonSocial || stand.preReservaTitulo));
    await prisma.gessStand.update({
      where: { id: gessStandId },
      data: { estado: conPreReserva ? ESTADOS_STAND.PRE_RESERVADO : ESTADOS_STAND.DISPONIBLE },
    });
  }

  async marcarOrdenPago(solicitudId: string, opciones?: OpcionesOrdenPago): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const sol = await tx.solicitud.findUnique({
        where: { id: solicitudId },
        select: { gessStandId: true, planCuotas: true, moneda: true, tipoCambio: true, estadoPago: true, flgActivo: true, tipo: true },
      });
      if (!sol) throw new Error("Solicitud no encontrada");
      /*
       * Una solicitud dada de baja (baja logica) nunca recibe orden de pago: la automatica (SGC tardio,
       * contrato firmado) se omite con un aviso y la manual ("Generar orden de pago") se rechaza.
       */
      if (!sol.flgActivo) {
        if (opciones?.automatica) {
          console.warn("[facturacion] Orden de pago automatica omitida: la solicitud esta dada de baja", { solicitudId });
          return;
        }
        throw new DomainError(MENSAJE_ORDEN_PAGO_SOLICITUD_DADA_DE_BAJA, API_ERROR_CODES.CONFLICT, 409);
      }
      /* Un pago confirmado es terminal para el estado de pago. */
      if (sol.estadoPago === ESTADOS_PAGO_SOLICITUD.PAGADO) return;

      /*
       * La orden automatica (aprobacion del SGC, bypass, contrato firmado) solo CREA la Facturacion en el
       * flujo regular, y solo la primera vez. Pabellones internacionales y auspicios/stands nacen con su
       * Facturacion al registrarse: la aprobacion solo actualiza la activa y nunca crea otra. Tampoco se
       * recrea la que Facturacion dio de baja (antes `findFirst` activa + `create` generaba un registro
       * nuevo). Recrearla queda en manos de "Generar orden de pago".
       */
      if (opciones?.automatica) {
        const facturaciones = await tx.facturacion.findMany({ where: { solicitudId }, select: { flgActivo: true } });
        const sinFacturacionActiva = !facturaciones.some((f) => f.flgActivo);
        if (sinFacturacionActiva && (esSolicitudAdministrativa(sol.tipo) || facturaciones.length > 0)) {
          console.warn("[facturacion] Orden de pago automatica omitida: no crea la Facturacion de una reserva administrativa ni recrea una dada de baja", { solicitudId, tipo: sol.tipo });
          return;
        }
      }

      const stands = sol.gessStandId
        ? await tx.gessStand.findMany({ where: { id: sol.gessStandId } })
        : await tx.solicitudStand.findMany({ where: { solicitudId }, include: { gessStand: true } }).then((rows) => rows.map((row) => row.gessStand));

      /*
       * RF-10: el plan de pagos es la fuente de verdad de Facturacion. Sus montos
       * YA incluyen IGV; se valida contra sus porcentajes antes de emitir la orden.
       * Sin plan (legacy/manual) se calcula el total con IGV desde los stands.
       */
      const plan = sol.planCuotas as
        | { modalidad?: string; cuotas?: Array<{ numero: number; porcentaje?: number; monto: number; fechaVencimiento: string | null }>; moneda?: string; tipoCambio?: number | null }
        | null;
      const cuotasPlan = plan?.cuotas ?? [];
      const moneda = plan?.moneda ?? sol.moneda ?? MONEDAS.USD;
      const tipoCambio = plan?.tipoCambio ?? sol.tipoCambio ?? 1;
      const montoBaseUsd = sumarMontos(stands.map((stand) => ({ monto: resolverPrecioStand(stand) })));
      const montoTotal = cuotasPlan.length > 0
        ? validarPlanFacturacion(plan)
        : convertirNeto(montoBaseUsd, moneda, tipoCambio);

      const monedaFacturacion = simboloMoneda(moneda);
      const existing = await tx.facturacion.findFirst({ where: { solicitudId, flgActivo: true } });
      if (existing?.estado === ESTADOS_FACTURACION.PAGADO) return;
      await tx.solicitud.update({
        where: { id: solicitudId },
        data: {
          estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO,
          /* Facturacion anticipada: la marca nace junto con la Facturacion (atomico). */
          ...(opciones?.anticipadaPor
            ? { facturacionAnticipadaAt: new Date(), facturacionAnticipadaPor: opciones.anticipadaPor }
            : {}),
        },
      });
      const facturacion = existing
        ? await tx.facturacion.update({ where: { id: existing.id }, data: { montoTotal, moneda: monedaFacturacion } })
        : await tx.facturacion.create({
            data: { solicitudId, tipo: TIPOS_FACTURACION.MANUAL, montoTotal, moneda: monedaFacturacion },
          });

      /*
       * Si Facturacion ya edito el cronograma (hay versiones), sus cuotas mandan: la orden de pago no las vuelve a
       * alinear con el plan original de la solicitud (lo pisaria).
       */
      const cronogramaEditado = (await tx.facturacionCuotaVersion.count({ where: { facturacionId: facturacion.id } })) > 0;

      /*
       * Las cuotas pagadas se conservan; se exige que coincidan con el plan.
       * Las pendientes se alinean y se verifica que la suma final sea exacta.
       */
      if (cuotasPlan.length > 0 && !cronogramaEditado) {
        const modoPago = plan?.modalidad === MODOS_PAGO.COMPLETO ? "completo" : "cuotas";
        await tx.facturacion.update({ where: { id: facturacion.id }, data: { modoPago } });

        const existentes = await tx.facturacionCuota.findMany({ where: { facturacionId: facturacion.id } });
        const numerosPlan = new Set(cuotasPlan.map((cuota) => cuota.numero));
        if (existentes.some((cuota) => !numerosPlan.has(cuota.numero))) {
          throw new Error("La facturacion tiene cuotas que no pertenecen al plan del contrato");
        }

        for (const cuota of cuotasPlan) {
          const fecha = cuota.fechaVencimiento ? dateUtils.toDate(cuota.fechaVencimiento) : null;
          const existente = existentes.find((item) => item.numero === cuota.numero);
          if (existente) {
            if (existente.estado === ESTADOS_CUOTA.PAGADO && Math.abs(Number(existente.monto) - cuota.monto) > 0.005) {
              throw new Error(`La cuota pagada ${cuota.numero} no coincide con el plan del contrato`);
            }
            if (existente.estado === ESTADOS_CUOTA.PENDIENTE) {
              await tx.facturacionCuota.update({
                where: { id: existente.id },
                data: { monto: cuota.monto, fechaVencimiento: fecha },
              });
            }
          } else {
            await tx.facturacionCuota.create({
              data: { facturacionId: facturacion.id, numero: cuota.numero, monto: cuota.monto, fechaVencimiento: fecha },
            });
          }
        }

        const finales = await tx.facturacionCuota.findMany({ where: { facturacionId: facturacion.id } });
        if (finales.length !== cuotasPlan.length) {
          throw new Error("La facturacion no tiene exactamente las cuotas del plan");
        }
        if (Math.abs(sumarMontos(finales.map((cuota) => ({ monto: Number(cuota.monto) }))) - montoTotal) > 0.005) {
          throw new Error("La suma de cuotas de la facturacion no coincide con el total del contrato");
        }
      }
    });
  }

  async obtenerHistorial(solicitudId: string): Promise<{
    revisiones: RevisionEntity[];
    historial: RevisionHistorialEntity[];
    sgcEventos: Array<{ id: string; tipo: string; detalle: string; actor: string | null; createdAt: Date }>;
  }> {
    const [revisiones, historial, sgcExpediente] = await Promise.all([
      prisma.revision.findMany({
        where: { solicitudId },
        select: { area: true, estado: true, comentario: true, createdBy: true, updatedBy: true, createdAt: true, updatedAt: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.revisionHistorial.findMany({
        where: { solicitudId },
        select: { area: true, estadoAnterior: true, comentarioAnterior: true, motivo: true, createdBy: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.sgcExpediente.findUnique({
        where: { solicitudId },
        select: { id: true, contractId: true },
      }),
    ]);

    const [subsanaciones, webhooks, cierres] = sgcExpediente
      ? await Promise.all([
        prisma.sgcSubsanacion.findMany({
          where: { sgcExpedienteId: sgcExpediente.id },
          orderBy: { declaradoAt: "asc" },
        }),
        sgcExpediente.contractId
          ? prisma.sgcWebhookEvento.findMany({
            where: { resourceId: sgcExpediente.contractId },
            orderBy: { createdAt: "asc" },
          })
          : Promise.resolve([]),
        prisma.sgcCierreForzado.findMany({
          where: { sgcExpedienteId: sgcExpediente.id, estado: ESTADOS_CIERRE_SGC.CERRADO },
          orderBy: { createdAt: "asc" },
        }),
      ])
      : [[], [], []];

    const sgcEventos = [
      ...subsanaciones.flatMap((s) => [
        {
          id: `${s.id}:declarada`,
          tipo: "subsanacion_declarada",
          detalle: `Ronda ${s.ronda}: ${s.motivo}${s.modo ? ` · ${s.modo}` : ""}`,
          actor: s.declaradoPor,
          createdAt: s.declaradoAt,
        },
        ...(s.reenviadoAt
          ? [{
            id: `${s.id}:reenviada`,
            tipo: "subsanacion_reenviada",
            detalle: `Ronda ${s.ronda} reenviada al SGC`,
            actor: s.reenviadoPor,
            createdAt: s.reenviadoAt,
          }]
          : []),
      ]),
      ...webhooks.map((w) => ({
        id: w.id,
        tipo: w.eventType,
        detalle: motivoWebhookSgc(w.payload),
        actor: "SGC",
        createdAt: w.createdAt,
      })),
      ...cierres.map((c) => ({
        id: c.id,
        tipo: "cierre_contrato_firmado",
        detalle: `Contrato firmado por el cliente y Gerencia: ${c.nombre}`,
        actor: c.solicitadoPor,
        createdAt: c.cerradoAt ?? c.createdAt,
      })),
    ].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    return {
      revisiones: revisiones.map((r) => ({
        id: r.createdAt?.toISOString() ?? "",
        solicitudId,
        area: r.area,
        estado: r.estado,
        comentario: r.comentario,
        createdBy: r.createdBy,
        updatedBy: r.updatedBy,
        createdAt: r.createdAt ?? dateUtils.now(),
        updatedAt: r.updatedAt ?? dateUtils.now(),
        estadoAnterior: null,
        fuePrimeraRevision: false,
      })),
      historial: historial.map((h) => ({
        id: h.createdAt.toISOString(),
        solicitudId,
        area: h.area,
        estadoAnterior: h.estadoAnterior,
        comentarioAnterior: h.comentarioAnterior,
        motivo: h.motivo,
        createdBy: h.createdBy,
        createdAt: h.createdAt,
      })),
      sgcEventos,
    };
  }

  async crearDocumentoAdjunto(solicitudId: string, url: string, nombre: string, userId: string | null, email: string, categoria?: string | null, requisito?: string | null, sha256?: string | null, sgc?: { observationId?: string | null; documentId?: string | null; title?: string | null; pieceId?: string | null }, origen?: string | null): Promise<Record<string, unknown>> {
    const doc = await prisma.solicitudDocumento.create({
      data: {
        solicitudId,
        url,
        nombre,
        uploadedBy: email,
        userId,
        categoria: categoria ?? null,
        requisito: requisito ?? null,
        sha256: sha256 ?? null,
        origen: origen ?? null,
        sgcObservationId: sgc?.observationId ?? null,
        sgcDocumentId: sgc?.documentId ?? null,
        sgcTitle: sgc?.title ?? null,
        sgcPieceId: sgc?.pieceId ?? null,
      },
    });
    return { ...doc };
  }

  async findDocumento(docId: string) {
    const doc = await prisma.solicitudDocumento.findUnique({ where: { id: docId }, select: { id: true, userId: true, solicitudId: true, createdAt: true, estado: true, flgActivo: true, categoria: true, origen: true } });
    return doc ?? null;
  }

  async findDocumentoPorHashEnOtraSolicitud(sha256: string, solicitudId: string) {
    const doc = await prisma.solicitudDocumento.findFirst({
      where: { sha256, flgActivo: true, solicitudId: { not: solicitudId } },
      select: { solicitudId: true },
    });
    return doc ?? null;
  }

  /** Marca documentos como observados (baja logica por estado, con motivo y auditoria). */
  async observarDocumentos(solicitudId: string, docIds: string[], motivo: string, observadoPor: string): Promise<number> {
    const r = await prisma.solicitudDocumento.updateMany({
      where: {
        solicitudId,
        id: { in: docIds },
        flgActivo: true,
        estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
      },
      data: {
        estado: ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO,
        motivoObservacion: motivo,
        observadoPor,
        observadoAt: dateUtils.now(),
      },
    });
    return r.count;
  }

  /**
   * Marca como reemplazados los documentos ACTIVOS del cliente con la misma categoria/requisito.
   * Nunca toca archivos vinculados a una observacion o pieza del SGC: esos solo se
   * reemplazan por otra correccion de la misma observacion/pieza.
   */
  async marcarDocumentosReemplazados(solicitudId: string, userId: string, categoria: string | null, requisito: string | null): Promise<void> {
    await prisma.solicitudDocumento.updateMany({
      where: {
        solicitudId,
        userId,
        flgActivo: true,
        estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
        categoria: categoria ?? null,
        requisito: requisito ?? null,
        sgcObservationId: null,
        sgcDocumentId: null,
        sgcTitle: null,
        sgcPieceId: null,
      },
      data: { estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO },
    });
  }

  /** Marca como reemplazados (historial) los documentos indicados. */
  async marcarDocumentosReemplazadosPorIds(solicitudId: string, docIds: string[]): Promise<void> {
    if (docIds.length === 0) return;
    await prisma.solicitudDocumento.updateMany({
      where: { solicitudId, id: { in: docIds }, flgActivo: true },
      data: { estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO },
    });
  }

  async eliminarDocumento(docId: string) {
    await prisma.solicitudDocumento.update({ where: { id: docId }, data: { flgActivo: false } });
  }

  async crearAlertaRevision(data: { rol: string; solicitudId: string; clave: string; datos: unknown }) {
    /* La alerta abre la bandeja del tipo de la solicitud (regular, PI o stands y auspicios). */
    const solicitud = await prisma.solicitud.findUnique({ where: { id: data.solicitudId }, select: { tipo: true } });
    await this.crearAlertaParaRol({
      rol: data.rol,
      tipo: "revision_pendiente",
      clave: data.clave,
      datos: data.datos,
      url: `${getAppUrl()}${rutaBandejaSolicitud(solicitud?.tipo, data.solicitudId)}`,
      solicitudId: data.solicitudId,
    });
  }

  async crearAlertaRol(data: { rol: string; tipo: string; clave: string; datos: unknown; url: string; solicitudId?: string }) {
    await this.crearAlertaParaRol(data);
  }

  /** Alerta para cada usuario del rol, con el evento de la solicitud y sin duplicar las no leidas. */
  private async crearAlertaParaRol(data: { rol: string; tipo: string; clave: string; datos: unknown; url: string; solicitudId?: string }) {
    const usuarios = await prisma.userRole.findMany({
      where: { role: { nombre: data.rol } },
      select: { userId: true },
    });
    const render = getAlertaPlantilla(data.clave as never, IDIOMAS.ES, data.datos as never) ?? { titulo: "", mensaje: "" };
    const { eventoId } = await this.contextoAlerta(data.solicitudId, null);
    for (const u of new Set(usuarios.map((x) => x.userId))) {
      await this.crearAlertaUnica({
        userId: u,
        tipo: data.tipo,
        titulo: render.titulo,
        mensaje: render.mensaje,
        clave: data.clave,
        datos: data.datos,
        url: data.url,
        solicitudId: data.solicitudId ?? null,
        eventoId,
        empresaId: null,
      });
    }
  }

  async findNombreUsuario(userId: string): Promise<string | null> {
    const u = await prisma.userRole.findFirst({
      where: { userId },
      select: { nombre: true, apellidos: true },
    });
    if (!u?.nombre) return null;
    return [u.nombre, u.apellidos].filter(Boolean).join(" ") || u.nombre;
  }

  /** RF-08: persiste la URL de la imagen del recorte del pabellon de la solicitud. */
  async guardarRecortePlano(solicitudId: string, url: string): Promise<void> {
    await prisma.solicitud.update({
      where: { id: solicitudId },
      data: { recortePlanoUrl: url },
    });
  }

  /** Habilita la firma del contrato posterior sin generar ni modificar documentos. */
  async habilitarContrato(solicitudId: string): Promise<void> {
    await prisma.solicitud.update({
      where: { id: solicitudId },
      data: { contratoHabilitado: true },
    });
  }

  /** Titular del contrato (null = empresa de facturacion, por defecto) y quien lo eligio. */
  async guardarContratoTitular(solicitudId: string, titular: ContratoTitular | null, actor: string | null): Promise<void> {
    await prisma.solicitud.update({
      where: { id: solicitudId },
      data: { contratoTitular: titular, contratoTitularPor: actor, contratoTitularAt: new Date() },
    });
  }

  /** RF-10/11: snapshot del plan de cuotas configurado por el cliente. */
  async guardarPlanCuotas(solicitudId: string, plan: PlanCuotasSolicitud): Promise<void> {
    await prisma.solicitud.update({
      where: { id: solicitudId },
      data: { planCuotas: plan as never },
    });
  }

  async versionesCuotas(solicitudId: string): Promise<SolicitudCuotaVersionRow[]> {
    const rows = await prisma.solicitudCuotaVersion.findMany({ where: { solicitudId }, orderBy: { version: "asc" } });
    return rows.map((r) => ({
      id: r.id,
      version: r.version,
      cuotasAnteriores: (r.cuotasAnteriores ?? []) as unknown as CuotaCronograma[],
      cuotasNuevas: (r.cuotasNuevas ?? []) as unknown as CuotaCronograma[],
      total: Number(r.total),
      motivo: r.motivo,
      createdBy: r.createdBy,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async cronogramaFacturacion(solicitudId: string): Promise<CronogramaFacturacionSolicitud | null> {
    const facturaciones = await prisma.facturacion.findMany({
      where: { solicitudId, flgActivo: true },
      take: 2,
      select: {
        id: true,
        montoTotal: true,
        cuotas: { orderBy: { numero: "asc" }, select: { numero: true, monto: true, fechaVencimiento: true } },
      },
    });
    const [facturacion] = facturaciones;
    if (!facturacion || facturaciones.length > 1) return null;
    return {
      facturacionId: facturacion.id,
      total: Number(facturacion.montoTotal),
      cuotas: facturacion.cuotas.map(aCuotaCronograma),
    };
  }

  async aplicarEdicionCuotas(solicitudId: string, data: EdicionCuotasSolicitudData): Promise<EdicionCuotasSolicitudResultado> {
    return prisma.$transaction(async (tx) => {
      /* Dos cambios a la vez sobre la misma solicitud se ordenan: el segundo ve el cronograma del primero. */
      await tx.$queryRaw`SELECT id FROM solicitud WHERE id = ${solicitudId} FOR UPDATE`;
      const actual = await tx.solicitud.findUnique({
        where: { id: solicitudId },
        select: {
          planCuotas: true,
          flgActivo: true,
          estadoPago: true,
          iimpContrato: true,
          contratoHabilitado: true,
          revisiones: { where: { area: REVISION_AREAS.ASOCIADO }, select: { estado: true } },
          sgcExpediente: { select: { id: true } },
          facturaciones: { where: { flgActivo: true }, select: { id: true } },
        },
      });
      if (!actual) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);

      /* Mientras se generaba el contrato la solicitud pudo avanzar: se vuelve a mirar antes de escribir. */
      const rechazar = (motivo: MotivoEdicionCuotasSolicitud): never => {
        throw new DomainError(MOTIVOS_EDICION_CUOTAS_SOLICITUD_MENSAJES[motivo], API_ERROR_CODES.CONFLICT, 409);
      };
      if (!actual.flgActivo) rechazar(MOTIVOS_EDICION_CUOTAS_SOLICITUD.DADA_DE_BAJA);
      const facturacion = await facturacionSinMovimientoBloqueada(tx, solicitudId, actual);
      if (facturacion === FACTURACION_CON_MOVIMIENTO) rechazar(MOTIVOS_EDICION_CUOTAS_SOLICITUD.EN_FACTURACION);
      if (actual.revisiones.some((r) => r.estado === RESULTADOS_APROBACION.APROBADO)) {
        rechazar(MOTIVOS_EDICION_CUOTAS_SOLICITUD.APROBADA_ASOCIADO);
      }
      if (actual.sgcExpediente) rechazar(MOTIVOS_EDICION_CUOTAS_SOLICITUD.EN_SGC);
      const facturacionEditable = facturacion === FACTURACION_CON_MOVIMIENTO ? null : facturacion;
      /* En Facturacion manda su cronograma (lo que ve el cliente); si no, el plan de la solicitud. */
      const planActual = (actual.planCuotas ?? null) as PlanCuotasSolicitud | null;
      const cronogramaActual =
        facturacionEditable && facturacionEditable.cuotas.length > 0
          ? facturacionEditable.cuotas.map(aCuotaCronograma)
          : (planActual?.cuotas ?? []);
      if (!mismoCronograma(cronogramaActual, data.anteriores)) {
        throw new DomainError("Las cuotas cambiaron mientras editabas. Vuelve a abrir el editor.", API_ERROR_CODES.CONFLICT, 409);
      }

      /* La firma anterior es de otro cronograma: queda como historial y no viaja al SGC. */
      const firmas = await tx.solicitudDocumento.updateMany({
        where: {
          solicitudId,
          flgActivo: true,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
        },
        data: { estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO },
      });
      if (data.contrato) {
        await tx.solicitudDocumento.updateMany({
          where: {
            solicitudId,
            flgActivo: true,
            userId: null,
            estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
            categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
          },
          data: { estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO },
        });
        await tx.solicitudDocumento.create({
          data: {
            solicitudId,
            url: data.contrato.url,
            nombre: data.contrato.nombre,
            uploadedBy: "sistema",
            userId: null,
            categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
            origen: ORIGENES_DOCUMENTO.GENERADO,
          },
        });
      }

      const firmaHabilitada = actual.contratoHabilitado || firmas.count > 0;
      await tx.solicitud.update({
        where: { id: solicitudId },
        data: { planCuotas: data.plan as never, contratoHabilitado: firmaHabilitada, updatedBy: data.actor },
      });

      const ultima = await tx.solicitudCuotaVersion.findFirst({
        where: { solicitudId },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      const version = (ultima?.version ?? 0) + 1;
      await tx.solicitudCuotaVersion.create({
        data: {
          solicitudId,
          version,
          cuotasAnteriores: data.anteriores as never,
          cuotasNuevas: data.nuevas as never,
          total: data.plan.total ?? 0,
          motivo: data.motivo,
          createdBy: data.actor,
        },
      });

      /* En Facturacion sin movimientos: sus cuotas (Mis pagos y el envio al SIE) quedan iguales al plan nuevo. */
      if (facturacionEditable) {
        await reemplazarCuotasFacturacion(tx, facturacionEditable, data.nuevas);
        const cambios = cambiosCronograma(cronogramaActual, data.nuevas).join("; ") || "sin cambios de montos ni fechas";
        await tx.facturacionHistorial.create({
          data: {
            facturacionId: facturacionEditable.id,
            accion: ACCIONES_FACTURACION.EDITAR_CUOTAS,
            detalle: `Cuotas cambiadas desde Solicitudes (sin facturas ni pagos): ${cambios}. Motivo: ${data.motivo}`.slice(0, 500),
            metadata: { origen: ORIGEN_EDICION_CUOTAS_SOLICITUDES, versionSolicitud: version, motivo: data.motivo } as never,
            createdBy: data.actor,
          },
        });
      }
      return {
        versionVigente: version + 1,
        firmasReemplazadas: firmas.count,
        firmaHabilitada,
        facturacionActualizada: facturacionEditable !== null,
      };
    });
  }

  async cambiarMonedaSolicitud(
    solicitudId: string,
    data: {
      moneda: string;
      tipoCambio: number;
      plan: PlanCuotasSolicitud;
      actor: string | null;
    },
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.solicitud.update({
        where: { id: solicitudId },
        data: {
          moneda: data.moneda,
          tipoCambio: data.tipoCambio,
          planCuotas: data.plan as never,
          contratoHabilitado: false,
          estado: ESTADOS_SOLICITUD.PENDIENTE,
          updatedBy: data.actor,
        },
      });

      await tx.solicitudDocumento.updateMany({
        where: {
          solicitudId,
          flgActivo: true,
          estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
          categoria: {
            in: [
              TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
              TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
            ],
          },
        },
        data: { estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO },
      });

      await tx.revision.updateMany({
        where: { solicitudId },
        data: {
          estado: RESULTADOS_APROBACION.PENDIENTE,
          comentario: null,
          updatedBy: data.actor,
        },
      });
    });
  }

  /**
   * RF-11: un unico contrato generado por el sistema por solicitud (idempotente).
   * Si ya existe uno vigente lo actualiza (refrescando `createdAt`: una regeneracion cuenta
   * como correccion posterior al ultimo firmado del cliente); si no, lo crea como
   * `categoria = contrato` con `origen = generado`.
   */
  async upsertContratoSistema(solicitudId: string, url: string, nombre: string): Promise<void> {
    await registrarContratoSistema(prisma, solicitudId, url, nombre);
  }

  async guardarReservaIImp(solicitudId: string, data: {
    contrato: string;
    cuentaCorriente: string;
    clienteCodigo: string | null;
    reserva: unknown;
    at: Date;
    requisitos: unknown | null;
  }): Promise<void> {
    await prisma.solicitud.update({
      where: { id: solicitudId },
      data: {
        iimpContrato: data.contrato,
        iimpCuentaCorriente: data.cuentaCorriente,
        iimpClienteCodigo: data.clienteCodigo,
        iimpReserva: data.reserva as never,
        iimpReservaAt: data.at,
        requisitosFacturacion: (data.requisitos ?? null) as never,
      },
    });
  }

  async actualizarRequisitosFacturacion(solicitudId: string, requisitos: unknown): Promise<void> {
    await prisma.solicitud.update({
      where: { id: solicitudId },
      data: { requisitosFacturacion: (requisitos ?? null) as never },
    });
  }

  async actualizarDatosFacturacion(
    solicitudId: string,
    datos: DatosFacturacionSolicitud,
    opciones: { email?: string | null; actor?: string | null },
  ): Promise<void> {
    await prisma.solicitud.update({
      where: { id: solicitudId },
      data: {
        datosFacturacion: datos as never,
        ...(opciones.email ? { email: opciones.email } : {}),
        updatedBy: opciones.actor ?? null,
      },
    });
  }

  async guardarEmpresasContrato(solicitudId: string, datos: EmpresasContratoPersistir, actor: string | null): Promise<void> {
    await prisma.$transaction(async (tx) => {
      /* Dos cambios a la vez se ordenan y el contrato tarda en generarse: se vuelve a mirar antes de escribir. */
      await tx.$queryRaw`SELECT id FROM solicitud WHERE id = ${solicitudId} FOR UPDATE`;
      const actual = await tx.solicitud.findUnique({
        where: { id: solicitudId },
        select: {
          flgActivo: true,
          iimpContrato: true,
          contratoEmpresaId: true,
          facturacionEmpresaId: true,
          gessStandId: true,
          stands: { select: { gessStandId: true } },
          docsAdjuntos: { where: { flgActivo: true }, select: { categoria: true, userId: true, estado: true, createdAt: true } },
        },
      });
      if (!actual) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
      const rechazar = (motivo: MotivoEmpresasContrato): never => {
        throw new DomainError(MOTIVOS_EMPRESAS_CONTRATO_MENSAJES[motivo], API_ERROR_CODES.CONFLICT, 409);
      };
      if (!actual.flgActivo) rechazar(MOTIVOS_EMPRESAS_CONTRATO.DADA_DE_BAJA);
      if (datos.cambiaFacturacion && actual.iimpContrato) rechazar(MOTIVOS_EMPRESAS_CONTRATO.REGISTRADA_EN_SIE);
      if (datos.cambiaFacturacion && (await tieneComprobanteCuota(tx, solicitudId))) rechazar(MOTIVOS_EMPRESAS_CONTRATO.COMPROBANTE_CARGADO);
      if (datos.contrato && contratoPabellonFirmado(actual.docsAdjuntos)) rechazar(MOTIVOS_EMPRESAS_CONTRATO.CONTRATO_FIRMADO);
      if (
        actual.contratoEmpresaId !== datos.previo.contratoEmpresaId ||
        actual.facturacionEmpresaId !== datos.previo.facturacionEmpresaId
      ) {
        throw new DomainError("Otra persona cambió las empresas de la solicitud. Vuelve a abrirla.", API_ERROR_CODES.CONFLICT, 409);
      }

      await tx.solicitud.update({
        where: { id: solicitudId },
        data: {
          contratoEmpresaId: datos.contratoEmpresaId,
          facturacionEmpresaId: datos.facturacionEmpresaId,
          datosFacturacion: datos.datosFacturacion as never,
          ...(datos.contacto ? { email: datos.contacto.email, userId: datos.contacto.userId } : {}),
          updatedBy: actor,
        },
      });
      if (datos.contacto) {
        const standIds = [actual.gessStandId, ...actual.stands.map((s) => s.gessStandId)].filter((id): id is string => Boolean(id));
        await tx.gessStand.updateMany({
          where: { id: { in: standIds } },
          data: { email: datos.contacto.email, userId: datos.contacto.userId },
        });
      }
      if (datos.contrato) await registrarContratoSistema(tx, solicitudId, datos.contrato.url, datos.contrato.nombre);
    });
  }

  async datosReservaIImp(solicitudId: string) {
    const row = await prisma.solicitud.findUnique({
      where: { id: solicitudId },
      include: {
        gessStand: { select: { eventoId: true, standApiId: true, standCode: true, medidas: true, tipoStand: true, rawData: true } },
        stands: { include: { gessStand: { select: { eventoId: true, standApiId: true, standCode: true, medidas: true, tipoStand: true, rawData: true } } } },
        auspicios: { where: { flgActivo: true }, take: 1, select: { tipoEvento: true, codigoEvento: true } },
      },
    });
    if (!row) return null;
    const gessStands = row.gessStand ? [row.gessStand] : row.stands.map((s) => s.gessStand).filter((s): s is NonNullable<typeof s> => s !== null);
    const eventoId = gessStands[0]?.eventoId ?? null;
    const auspicioRef = row.auspicios[0];
    const evento = eventoId
      ? await prisma.evento.findUnique({ where: { id: eventoId }, select: { tipoEvento: true, codigoEvento: true, tipoCambio: true } })
      : auspicioRef
        ? await prisma.evento.findFirst({ where: { tipoEvento: auspicioRef.tipoEvento, codigoEvento: auspicioRef.codigoEvento }, select: { tipoEvento: true, codigoEvento: true, tipoCambio: true } })
        : null;
    return {
      iimpContrato: row.iimpContrato ?? null,
      iimpCuentaCorriente: row.iimpCuentaCorriente ?? null,
      email: row.email ?? null,
      moneda: row.moneda ?? MONEDAS.USD,
      tipoCambio: row.tipoCambio ?? null,
      tipoEvento: evento?.tipoEvento ?? null,
      codigoEvento: evento?.codigoEvento ?? null,
      tipoCambioEvento: evento?.tipoCambio ?? null,
      stands: gessStands.map((s) => s.standApiId ?? s.standCode).filter(Boolean),
      tipoSolicitud: row.tipo ?? null,
      auspicios: row.tipo === TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO ? await listarAuspiciosDe(solicitudId) : [],
      standsPrecio: gessStands
        .map((s) => ({ codigo: s.standApiId ?? s.standCode, standCode: s.standCode, precioUsd: resolverPrecioStand(s) }))
        .filter((s) => Boolean(s.codigo)),
      planCuotas: await planCuotasVigente(solicitudId, (row.planCuotas ?? null) as PlanCuotasSolicitud | null),
      datosFacturacion: (row.datosFacturacion ?? null) as DatosFacturacionSolicitud | null,
      requisitosFacturacion: (row.requisitosFacturacion ?? null) as unknown,
      facturacionEmpresaId: row.facturacionEmpresaId ?? null,
    };
  }

  /** Id de la solicitud ACTIVA cuyo `NumeroSolicitud` del IIMP coincide (el numero es determinista del id). */
  async findSolicitudIdPorNumeroIImp(numeroSolicitud: string): Promise<string | null> {
    const limpio = numeroSolicitud.trim();
    if (!limpio) return null;
    const resto = limpio.startsWith(IIMP_NUMERO_SOLICITUD_PREFIJO) ? limpio.slice(IIMP_NUMERO_SOLICITUD_PREFIJO.length) : limpio;
    if (!resto) return null;
    const rows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM solicitud WHERE flg_activo = true AND replace(id, '-', '') LIKE ${resto + "%"} LIMIT 1
    `;
    return rows[0]?.id ?? null;
  }

  /** Id de la solicitud ACTIVA registrada en el IIMP con ese contrato. */
  async findSolicitudIdPorContrato(contrato: string): Promise<string | null> {
    const limpio = contrato.trim();
    if (!limpio) return null;
    const row = await prisma.solicitud.findFirst({ where: { iimpContrato: limpio, flgActivo: true }, select: { id: true } });
    return row?.id ?? null;
  }
}
