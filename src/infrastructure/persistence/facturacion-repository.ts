import { esSolicitudAdministrativa } from "@/lib/shared/utils/tipo-solicitud";
import 'server-only';
import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/server/db";
import { usuariosDeEmpresa } from "@/infrastructure/persistence/empresa-usuarios";
import { CUOTA_CON_MOVIMIENTO } from "@/infrastructure/persistence/facturacion-movimientos";
import { ACCIONES_FACTURACION, API_ERROR_CODES, AUTORES_SISTEMA, BAJA_FACTURACION_TEXTOS, ESTADOS_FACTURACION, ESTADOS_FACTURACION_PROGRAMADA_ACTIVOS, ESTADOS_CUOTA, ESTADOS_PAGO_EXTERNO, ESTADOS_PAGO_SOLICITUD, ESTADOS_REVISION, REQUERIMIENTOS_FACTURACION, VISTA_FACTURACION_TIPO } from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { pendienteAprobacionLegal } from "@/lib/shared/utils/facturacion-anticipada";
import { DomainError } from "@/domain/errors/domain-error";
import { bloqueoCuota, mensajeCuotaFija, mismaCuota, mismoCronograma, type CuotaCronograma, type DocumentoEdicionCuotas } from "@/lib/shared/utils/edicion-cuotas";
import type { DivisionFacturaCuota } from "@/lib/shared/utils/division-factura-cuota";
import type {
  BajaFacturacionResultado,
  IFacturacionRepository,
  FacturacionRow,
  FacturacionListParams,
  FacturacionListResult,
  FacturacionClienteParams,
  ClienteIdent,
  DatosComprobanteFiscal,
  DivisionFacturaCuotaRow,
  RecordatorioCandidatoRow,
  SolicitudSinOrdenPagoRow,
  FacturacionCuotaVersionRow,
} from "@/domain/ports/facturacion-repository";

/** Forma cruda (Prisma) de una facturacion con cuotas + solicitud. */
interface FacturacionRaw {
  id: string;
  solicitudId: string;
  tipo: string;
  estado: string;
  montoTotal: unknown;
  moneda: string;
  modoPago: string;
  createdAt: Date;
  cuotas: Array<{
    /** Documentos ya pedidos de la cuota (stands y auspicios). */
    divisiones?: Array<{ monto: unknown }>;
    id: string;
    numero: number;
    monto: unknown;
    fechaVencimiento: Date | null;
    estado: string;
    comprobante: string | null;
    comprobanteFiscal: string | null;
    comprobanteFiscalTipo: string | null;
    comprobanteFiscalNumero: string | null;
    comprobanteFiscalAt: Date | null;
    comprobanteFiscalBy: string | null;
    documentoSieFechaEmision: Date | null;
    iimpDocumento: unknown | null;
    iimpJustificacion: string | null;
  iimpEmitidaAt: Date | null;
    createdAt: Date;
  }>;
  solicitud: {
    tipo: string | null;
    email: string | null;
    userId: string | null;
    /** Plan de cuotas definido por el cliente al reservar (null = no aplica). */
    planCuotas: unknown | null;
    iimpContrato: string | null;
    iimpCuentaCorriente: string | null;
    datosFacturacion: unknown | null;
    requisitosFacturacion: unknown | null;
    /** Facturacion anticipada (alquiler regular): cobra antes de la aprobacion del SGC. */
    facturacionAnticipadaAt: Date | null;
    /** Acuerdo PERUMIN 38: el cliente no ve las fechas de vencimiento de las cuotas. */
    ocultarFechasCuotas: boolean;
    /** Pabellones: empresa que recibe la factura cuando es distinta de la que firma el contrato. */
    facturacionEmpresa?: { razonSocial: string } | null;
    sgcExpediente: { lifecycleStatus: string | null } | null;
    gessStand: { standCode: string; empresa: string | null } | null;
    stands: Array<{ gessStand: { standCode: string; empresa: string | null } | null }>;
  };
}

const SOLICITUD_SELECT = {
  tipo: true,
  email: true,
  userId: true,
  planCuotas: true,
  iimpContrato: true,
  iimpCuentaCorriente: true,
  datosFacturacion: true,
  requisitosFacturacion: true,
  facturacionAnticipadaAt: true,
  ocultarFechasCuotas: true,
  facturacionEmpresa: { select: { razonSocial: true } },
  sgcExpediente: { select: { lifecycleStatus: true } },
  gessStand: { select: { standCode: true, empresa: true } },
  stands: { include: { gessStand: { select: { standCode: true, empresa: true } } } },
};

const INCLUDE = {
  cuotas: { orderBy: { numero: "asc" as const }, include: { divisiones: { select: { monto: true } } } },
  solicitud: { select: SOLICITUD_SELECT },
};

function empresaDeSolicitud(
  r: FacturacionRaw,
  empresasPorUsuario: ReadonlyMap<string, string>,
): string | null {
  /* Pabellones con dos empresas: la cuenta es de la que firma el contrato; aqui va la que recibe la factura. */
  const elegida = r.solicitud.facturacionEmpresa?.razonSocial.trim();
  if (elegida) return elegida;
  /* Reserva interna: en una boleta la razon social guardada es la persona (titular); la bandeja
     muestra la empresa a la que pertenece la solicitud, no al titular del comprobante. */
  if (esSolicitudAdministrativa(r.solicitud.tipo) && r.solicitud.userId) {
    const deEmpresa = empresasPorUsuario.get(r.solicitud.userId)?.trim();
    if (deEmpresa) return deEmpresa;
  }
  const snapshot = (r.solicitud.datosFacturacion as { razonSocial?: string | null } | null)?.razonSocial?.trim();
  if (snapshot) return snapshot;
  if (r.solicitud.userId) {
    const deEmpresa = empresasPorUsuario.get(r.solicitud.userId)?.trim();
    if (deEmpresa) return deEmpresa;
  }
  return (
    r.solicitud.gessStand?.empresa?.trim()
    ?? r.solicitud.stands.map((s) => s.gessStand?.empresa?.trim()).find((empresa): empresa is string => Boolean(empresa))
    ?? null
  );
}

function toRow(r: FacturacionRaw, empresasPorUsuario: ReadonlyMap<string, string> = new Map()): FacturacionRow {
  return {
    id: r.id,
    solicitudId: r.solicitudId,
    tipo: r.tipo,
    estado: r.estado,
    montoTotal: Number(r.montoTotal),
    moneda: r.moneda,
    modoPago: r.modoPago,
    planCliente: r.solicitud.planCuotas !== null && r.solicitud.planCuotas !== undefined,
    standCode: r.solicitud.gessStand?.standCode ?? (r.solicitud.stands.map((s) => s.gessStand?.standCode).filter((c): c is string => Boolean(c)).join(", ") || "—"),
    /* Pabellones con dos empresas: el correo de la solicitud es de la que firma el contrato, no de la que paga. */
    correoSolicitante:
      (r.solicitud.facturacionEmpresa ? (r.solicitud.datosFacturacion as { email?: string | null } | null)?.email?.trim() : null)
      || r.solicitud.email,
    empresaFacturacion: empresaDeSolicitud(r, empresasPorUsuario),
    requisitos: (r.solicitud.requisitosFacturacion as FacturacionRow["requisitos"]) ?? null,
    iimpContrato: r.solicitud.iimpContrato ?? null,
    iimpCuentaCorriente: r.solicitud.iimpCuentaCorriente ?? null,
    tipoSolicitud: r.solicitud.tipo ?? null,
    ocultarFechasCuotas: r.solicitud.ocultarFechasCuotas === true,
    facturacionAnticipada: r.solicitud.facturacionAnticipadaAt !== null,
    pendienteAprobacionLegal: pendienteAprobacionLegal({
      facturacionAnticipadaAt: r.solicitud.facturacionAnticipadaAt,
      sgcLifecycleStatus: r.solicitud.sgcExpediente?.lifecycleStatus ?? null,
    }),
    comprobanteSolicitado: (r.solicitud.datosFacturacion as { tipoComprobante?: string | null } | null)?.tipoComprobante ?? null,
    tipoDocumentoFacturacion: (r.solicitud.datosFacturacion as { tipoDocumento?: string | null } | null)?.tipoDocumento ?? null,
    rucFacturacion: (r.solicitud.datosFacturacion as { numeroDocumento?: string | null } | null)?.numeroDocumento?.trim() || null,
    createdAt: r.createdAt.toISOString(),
    cuotas: r.cuotas.map((c) => ({
      id: c.id, numero: c.numero, monto: Number(c.monto),
      fechaVencimiento: c.fechaVencimiento?.toISOString() ?? null, estado: c.estado,
      comprobante: c.comprobante,
      comprobanteFiscal: c.comprobanteFiscal && c.comprobanteFiscalTipo && c.comprobanteFiscalNumero
        ? {
            tipo: c.comprobanteFiscalTipo,
            numero: c.comprobanteFiscalNumero,
            url: c.comprobanteFiscal,
            at: (c.comprobanteFiscalAt ?? c.createdAt).toISOString(),
            by: c.comprobanteFiscalBy,
          }
        : null,
      documentoSie: c.comprobanteFiscal && !(c.comprobanteFiscalTipo && c.comprobanteFiscalNumero) ? c.comprobanteFiscal : null,
      documentoSieAnulado: !c.comprobanteFiscal && c.comprobanteFiscalAt !== null && c.comprobanteFiscalBy === AUTORES_SISTEMA.IIMP,
      documentoSieJustificacion: c.iimpJustificacion ?? null,
      documentoSieFechaEmision: c.documentoSieFechaEmision ? c.documentoSieFechaEmision.toISOString().slice(0, 10) : null,
      iimpDocumento: (c.iimpDocumento ?? null) as FacturacionRow["cuotas"][number]["iimpDocumento"],
      montoSolicitado: Math.round((c.divisiones ?? []).reduce((total, d) => total + Number(d.monto), 0) * 100) / 100,
    })),
  };
}

/**
 * Al dar de baja la facturacion de un alquiler regular sin movimientos, la solicitud deja de figurar en Facturacion:
 * se limpia su estado de pago y la marca de facturacion anticipada, y vuelve a su etapa de revision. Si tiene pagos,
 * vouchers, facturas (pedidas, programadas, intentadas o emitidas), registro en el SIE u otra facturacion activa, se
 * queda como esta. La orden de pago automatica sigue sin recrear una facturacion dada de baja: vuelve a Facturacion con
 * "Facturacion anticipada" o "Generar orden de pago".
 */
async function liberarSolicitudSinFacturacion(
  tx: Prisma.TransactionClient,
  facturacion: { id: string; solicitudId: string; estado: string; cuotasConMovimiento: number },
): Promise<boolean> {
  if (facturacion.estado === ESTADOS_FACTURACION.PAGADO || facturacion.cuotasConMovimiento > 0) return false;
  const solicitud = await tx.solicitud.findUnique({
    where: { id: facturacion.solicitudId },
    select: { tipo: true, flgActivo: true, estadoPago: true, iimpContrato: true },
  });
  if (
    !solicitud ||
    !solicitud.flgActivo ||
    esSolicitudAdministrativa(solicitud.tipo) ||
    solicitud.iimpContrato ||
    solicitud.estadoPago !== ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO
  ) {
    return false;
  }
  const otrasActivas = await tx.facturacion.count({
    where: { solicitudId: facturacion.solicitudId, flgActivo: true, id: { not: facturacion.id } },
  });
  const programadas = await tx.facturacionProgramada.count({
    where: { solicitudId: facturacion.solicitudId, estado: { in: [...ESTADOS_FACTURACION_PROGRAMADA_ACTIVOS] } },
  });
  const intentos = await tx.facturacionSolicitudIntento.count({ where: { solicitudId: facturacion.solicitudId } });
  if (otrasActivas > 0 || programadas > 0 || intentos > 0) return false;
  const liberada = await tx.solicitud.updateMany({
    where: { id: facturacion.solicitudId, estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO, iimpContrato: null },
    data: { estadoPago: null, facturacionAnticipadaAt: null, facturacionAnticipadaPor: null },
  });
  return liberada.count > 0;
}

/** OR de propiedad (userId / email) para filtrar facturaciones del cliente. */
function identOr(ident: ClienteIdent): Record<string, unknown>[] {
  const or: Record<string, unknown>[] = [];
  if (ident.userId) or.push({ userId: ident.userId });
  if (ident.email) or.push({ email: ident.email });
  // Sin identidad no se expone nada.
  return or.length > 0 ? or : [{ id: "__sin_identidad__" }];
}

/** Filtro de solicitud por evento: stand unico, varios stands o auspicios (par tipo/codigo de KBServicios). */
async function condicionEventoSolicitud(eventoId: string): Promise<Record<string, unknown>> {
  const evento = await prisma.evento.findUnique({
    where: { id: eventoId },
    select: { tipoEvento: true, codigoEvento: true },
  });
  return {
    OR: [
      { gessStand: { eventoId } },
      { stands: { some: { gessStand: { eventoId } } } },
      ...(evento
        ? [{ auspicios: { some: { tipoEvento: evento.tipoEvento, codigoEvento: evento.codigoEvento, flgActivo: true } } }]
        : []),
    ],
  };
}

export class FacturacionPrismaRepository implements IFacturacionRepository {
  async listarSinOrdenPago(params: Pick<FacturacionListParams, "eventoId" | "vista">): Promise<SolicitudSinOrdenPagoRow[]> {
    const condiciones: Record<string, unknown>[] = [
      { flgActivo: true },
      { tipo: VISTA_FACTURACION_TIPO[params.vista] },
      /* Sin orden de pago: ninguna facturacion activa. */
      { facturaciones: { none: { flgActivo: true } } },
      /* Aprobada: tiene revisiones y ninguna quedo distinta de aprobado. */
      { revisiones: { some: {} } },
      { revisiones: { none: { estado: { not: ESTADOS_REVISION.APROBADO } } } },
    ];
    if (params.eventoId) condiciones.push(await condicionEventoSolicitud(params.eventoId));
    const rows = await prisma.solicitud.findMany({
      where: { AND: condiciones } as never,
      select: {
        id: true,
        email: true,
        moneda: true,
        createdAt: true,
        datosFacturacion: true,
        gessStand: { select: { standCode: true, empresa: true } },
        stands: { select: { gessStand: { select: { standCode: true, empresa: true } } } },
      },
      orderBy: { createdAt: "asc" },
    });
    return rows.map((r) => {
      const snapshot = r.datosFacturacion as { razonSocial?: string | null; numeroDocumento?: string | null } | null;
      const codigos = r.gessStand ? [r.gessStand.standCode] : r.stands.map((s) => s.gessStand.standCode);
      const empresaStand = r.gessStand?.empresa ?? r.stands.map((s) => s.gessStand.empresa).find(Boolean) ?? null;
      return {
        solicitudId: r.id,
        empresa: snapshot?.razonSocial?.trim() || empresaStand?.trim() || null,
        ruc: snapshot?.numeroDocumento?.trim() || null,
        standCode: codigos.join(", ") || "—",
        correo: r.email,
        moneda: r.moneda,
        createdAt: r.createdAt.toISOString(),
      };
    });
  }

  async listar(params: FacturacionListParams): Promise<FacturacionListResult> {
    const where: Record<string, unknown> = {
      flgActivo: true,
      /* Solicitud dada de baja: su orden de pago no se lista, salvo que tenga movimientos (pagos, comprobantes o factura solicitada). */
      OR: [
        { solicitud: { flgActivo: true } },
        { estado: ESTADOS_FACTURACION.PAGADO },
        { cuotas: { some: CUOTA_CON_MOVIMIENTO } },
      ],
    };
    if (params.estado) where.estado = params.estado;
    if (params.tipo) where.tipo = params.tipo;

    /* Requerimiento de facturacion: estado de la solicitud y documentos de las cuotas. */
    if (params.requerimiento === REQUERIMIENTOS_FACTURACION.CON_FACTURA) {
      where.cuotas = { some: { comprobanteFiscal: { not: null } } };
    } else if (params.requerimiento === REQUERIMIENTOS_FACTURACION.SIN_FACTURA) {
      where.cuotas = { none: { comprobanteFiscal: { not: null } } };
    } else if (params.requerimiento === REQUERIMIENTOS_FACTURACION.CON_SOLICITUD_SIN_FACTURA) {
      where.cuotas = { none: { comprobanteFiscal: { not: null } } };
    } else if (params.requerimiento === REQUERIMIENTOS_FACTURACION.ANULADA) {
      where.cuotas = {
        some: {
          comprobanteFiscal: null,
          comprobanteFiscalAt: { not: null },
          comprobanteFiscalBy: AUTORES_SISTEMA.IIMP,
        },
      };
    }

    const condicionesSolicitud: Record<string, unknown>[] = [];
    if (params.eventoId) condicionesSolicitud.push(await condicionEventoSolicitud(params.eventoId));
    /* Sin solicitud de factura: la reserva aun no se registro en el IIMP. */
    if (params.requerimiento === REQUERIMIENTOS_FACTURACION.SIN_SOLICITUD) {
      condicionesSolicitud.push({ iimpContrato: null });
    }
    /* Solicitud enviada (reserva registrada) pendiente de que se genere la factura. */
    if (params.requerimiento === REQUERIMIENTOS_FACTURACION.CON_SOLICITUD_SIN_FACTURA) {
      condicionesSolicitud.push({ iimpContrato: { not: null } });
    }
    /* La vista declara el tipo de solicitud: cada vista lista un solo tipo (regular = tipo null). */
    condicionesSolicitud.push({ tipo: VISTA_FACTURACION_TIPO[params.vista] });
    const busqueda = params.search?.trim();
    if (busqueda) {
      /* Cuentas cuya empresa/RUC coincide: cubre razon social y RUC del portal. */
      const cuentas = await prisma.userRole.findMany({
        where: {
          OR: [
            { ruc: { contains: busqueda, mode: "insensitive" } },
            { nombreEmpresa: { contains: busqueda, mode: "insensitive" } },
          ],
        },
        select: { email: true },
        take: 500,
      });
      const emailsPorEmpresa = cuentas.map((c) => c.email).filter((e): e is string => Boolean(e));

      condicionesSolicitud.push({
        OR: [
          { email: { contains: busqueda, mode: "insensitive" } },
          { iimpContrato: { contains: busqueda, mode: "insensitive" } },
          { gessStand: { standCode: { contains: busqueda, mode: "insensitive" } } },
          { stands: { some: { gessStand: { standCode: { contains: busqueda, mode: "insensitive" } } } } },
          /* La empresa puede venir del catalogo GESS o del snapshot de facturacion. */
          { gessStand: { empresa: { contains: busqueda, mode: "insensitive" } } },
          { stands: { some: { gessStand: { empresa: { contains: busqueda, mode: "insensitive" } } } } },
          { datosFacturacion: { path: ["razonSocial"], string_contains: busqueda } },
          /* RUC/DNI capturado en el snapshot de facturacion de la reserva. */
          { datosFacturacion: { path: ["numeroDocumento"], string_contains: busqueda } },
          ...(emailsPorEmpresa.length > 0 ? [{ email: { in: emailsPorEmpresa } }] : []),
        ],
      });
    }
    if (condicionesSolicitud.length === 1) where.solicitud = condicionesSolicitud[0];
    if (condicionesSolicitud.length > 1) where.solicitud = { AND: condicionesSolicitud };

    return this.paginar(where, params);
  }

  async listarPorCliente(params: FacturacionClienteParams): Promise<FacturacionListResult> {
    /* Todos los eventos: ocultar por evento activo dejaba al cliente sin ver planes pendientes de otros eventos. */
    let solicitudWhere: Record<string, unknown> = { flgActivo: true, OR: identOr(params) };
    if (params.empresaId) {
      /* "Ver como": incluye a todos los usuarios vinculados a la empresa. */
      const { userIds, emails } = await usuariosDeEmpresa(params.empresaId);
      solicitudWhere =
        userIds.length > 0 || emails.length > 0
          ? {
              flgActivo: true,
              OR: [
                ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
                ...(emails.length > 0 ? [{ email: { in: emails } }] : []),
              ],
            }
          : { flgActivo: true, id: "__sin_empresa__" };
    }
    const where: Record<string, unknown> = { flgActivo: true, solicitud: solicitudWhere };
    return this.paginar(where, params);
  }

  /** Razon social de la ficha vinculada al usuario de la solicitud. */
  private async empresasPorUsuario(rows: FacturacionRaw[]): Promise<Map<string, string>> {
    const userIds = [...new Set(rows.map((r) => r.solicitud.userId).filter((id): id is string => Boolean(id)))];
    if (userIds.length === 0) return new Map();
    const usuarios = await prisma.userRole.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, empresa: { select: { razonSocial: true } } },
    });
    return new Map(
      usuarios
        .map((u) => [u.userId, u.empresa?.razonSocial ?? ""] as const)
        .filter(([, razonSocial]) => Boolean(razonSocial)),
    );
  }

  private async paginar(where: Record<string, unknown>, params: { page: number; perPage: number }): Promise<FacturacionListResult> {
    const [rows, total] = await Promise.all([
      prisma.facturacion.findMany({
        where: where as never,
        include: INCLUDE,
        orderBy: { createdAt: "desc" },
        skip: (params.page - 1) * params.perPage,
        take: params.perPage,
      }),
      prisma.facturacion.count({ where: where as never }),
    ]);
    const rawRows = rows as unknown as FacturacionRaw[];
    const empresas = await this.empresasPorUsuario(rawRows);
    return { data: rawRows.map((r) => toRow(r, empresas)), total };
  }

  async detalle(id: string): Promise<FacturacionRow | null> {
    const r = await prisma.facturacion.findUnique({ where: { id }, include: INCLUDE });
    if (!r) return null;
    const raw = r as unknown as FacturacionRaw;
    const empresas = await this.empresasPorUsuario([raw]);
    return toRow(raw, empresas);
  }

  async agregarCuota(facturacionId: string, monto: number, fechaVencimiento: string | null, createdBy: string) {
    const last = await prisma.facturacionCuota.findFirst({ where: { facturacionId }, orderBy: { numero: "desc" } });
    const numero = (last?.numero ?? 0) + 1;
    await prisma.facturacionCuota.create({
      data: { facturacionId, numero, monto, fechaVencimiento: fechaVencimiento ? new Date(fechaVencimiento) : null },
    });
    await prisma.facturacionHistorial.create({
      data: { facturacionId, accion: ACCIONES_FACTURACION.AGREGAR_CUOTA, detalle: `Cuota #${numero} agregada por ${monto.toFixed(2)}`, createdBy },
    });
  }

  async adjuntarVoucher(cuotaId: string, comprobante: string, createdBy: string) {
    const prev = await prisma.facturacionCuota.findUnique({ where: { id: cuotaId }, select: { facturacionId: true, numero: true } });
    if (!prev) return;
    await prisma.facturacionCuota.update({ where: { id: cuotaId }, data: { comprobante } });
    await prisma.facturacionHistorial.create({
      data: { facturacionId: prev.facturacionId, accion: ACCIONES_FACTURACION.ADJUNTAR_VOUCHER, detalle: `Voucher adjuntado a la cuota #${prev.numero}`, createdBy },
    });
  }

  async pagarCuota(cuotaId: string, createdBy: string, comprobante: string | null) {
    const cuota = await prisma.facturacionCuota.update({
      where: { id: cuotaId },
      data: { estado: ESTADOS_CUOTA.PAGADO, comprobante },
    });
    await prisma.facturacionHistorial.create({
      data: { facturacionId: cuota.facturacionId, accion: ACCIONES_FACTURACION.PAGAR_CUOTA, detalle: `Cuota #${cuota.numero} marcada como pagada`, createdBy },
    });
    await this.cerrarFacturacionSiCompleta(cuota.facturacionId, createdBy);
  }

  /** Cierra facturacion y solicitud cuando no quedan cuotas pendientes. */
  private async cerrarFacturacionSiCompleta(facturacionId: string, createdBy: string) {
    const pendientes = await prisma.facturacionCuota.count({
      where: { facturacionId, estado: ESTADOS_CUOTA.PENDIENTE },
    });
    if (pendientes > 0) return;
    await prisma.facturacion.update({ where: { id: facturacionId }, data: { estado: ESTADOS_FACTURACION.PAGADO } });
    const facturacion = await prisma.facturacion.findUnique({ where: { id: facturacionId }, select: { solicitudId: true } });
    if (facturacion) {
      await prisma.solicitud.update({ where: { id: facturacion.solicitudId }, data: { estadoPago: ESTADOS_PAGO_SOLICITUD.PAGADO } });
    }
    await prisma.facturacionHistorial.create({
      data: { facturacionId, accion: ACCIONES_FACTURACION.ACTUALIZAR, detalle: "Facturacion marcada como pagada (todas las cuotas pagadas)", createdBy },
    });
  }

  async findFacturacionIdPorSolicitud(solicitudId: string): Promise<string | null> {
    const facturacion = await prisma.facturacion.findFirst({
      where: { solicitudId, flgActivo: true },
      select: { id: true },
    });
    return facturacion?.id ?? null;
  }

  /**
   * Notificacion del sistema de facturacion externo: guarda el nombre del documento
   * en la cuota segun el estado notificado.
   * - `0` PAGADA: la cuota pasa a pagada (y cierra facturacion/solicitud si no quedan pendientes).
   * - `1` PENDIENTE: solo registra el documento.
   * - `2` ANULADA: limpia el documento de la cuota (vuelve a pendiente de documento).
   */
  async registrarNotificacionFactura(cuotaId: string, data: { documento: string; estadoPago: import("@/lib/shared/constants").EstadoPagoExterno; fechaEmision?: string | null; justificacion?: string | null }, createdBy: string) {
    const anterior = await prisma.facturacionCuota.findUnique({
      where: { id: cuotaId },
      select: { comprobanteFiscal: true },
    });
    if (!anterior) return;

    const anulada = data.estadoPago === ESTADOS_PAGO_EXTERNO.ANULADA;
    const cuota = await prisma.facturacionCuota.update({
      where: { id: cuotaId },
      data: {
        comprobanteFiscal: anulada ? null : data.documento,
        comprobanteFiscalAt: new Date(),
        comprobanteFiscalBy: createdBy,
        ...(anulada
          ? { documentoSieFechaEmision: null }
          : data.fechaEmision
            ? { documentoSieFechaEmision: dateUtils.toDate(data.fechaEmision) }
            : {}),
        iimpJustificacion: anulada ? (data.justificacion ?? null) : null,
        ...(data.estadoPago === ESTADOS_PAGO_EXTERNO.PAGADA ? { estado: ESTADOS_CUOTA.PAGADO } : {}),
      },
    });
    await prisma.facturacionHistorial.create({
      data: {
        facturacionId: cuota.facturacionId,
        accion: ACCIONES_FACTURACION.DOCUMENTO_IIMP,
        detalle: anulada
          ? `Documento '${anterior.comprobanteFiscal ?? data.documento}' anulado o rechazado desde el sistema de facturacion (estado 2)${data.justificacion ? `: ${data.justificacion}` : ""}`
          : `Documento '${data.documento}' registrado desde el sistema de facturacion (estado ${data.estadoPago})${data.fechaEmision ? `, emitido el ${data.fechaEmision}` : ""}${data.justificacion ? `: ${data.justificacion}` : ""}`,
        createdBy,
      },
    });
    if (data.estadoPago === ESTADOS_PAGO_EXTERNO.PAGADA) {
      await this.cerrarFacturacionSiCompleta(cuota.facturacionId, createdBy);
    }
  }
  async adjuntarComprobanteFiscal(cuotaId: string, data: DatosComprobanteFiscal, createdBy: string) {
    const cuota = await prisma.facturacionCuota.update({
      where: { id: cuotaId },
      data: {
        comprobanteFiscal: data.url,
        comprobanteFiscalTipo: data.tipo,
        comprobanteFiscalNumero: data.numero,
        comprobanteFiscalAt: new Date(),
        comprobanteFiscalBy: createdBy,
      },
    });
    await prisma.facturacionHistorial.create({
      data: {
        facturacionId: cuota.facturacionId,
        accion: ACCIONES_FACTURACION.ADJUNTAR_COMPROBANTE,
        detalle: `Comprobante fiscal (${data.tipo} ${data.numero}) adjuntado a la cuota #${cuota.numero}`,
        createdBy,
      },
    });
  }

  /** Guarda el documento fiscal emitido por el IIMP en la cuota con ese numero. */
  async guardarDocumentoIImp(facturacionId: string, numero: number, documento: unknown, emitidaAt: Date) {
    const cuota = await prisma.facturacionCuota.findFirst({ where: { facturacionId, numero } });
    if (!cuota) return;
    await prisma.facturacionCuota.update({
      where: { id: cuota.id },
      data: { iimpDocumento: documento as never, iimpEmitidaAt: emitidaAt },
    });
    await prisma.facturacionHistorial.create({
      data: {
        facturacionId,
        accion: ACCIONES_FACTURACION.DOCUMENTO_IIMP,
        detalle: `Documento fiscal del IIMP guardado en la cuota #${numero}`,
        createdBy: AUTORES_SISTEMA.IIMP,
      },
    });
  }

  async actualizar(id: string, data: { tipo?: string; modoPago?: string }, createdBy: string) {
    const prev = await prisma.facturacion.findUnique({ where: { id }, select: { tipo: true, modoPago: true } });
    await prisma.facturacion.update({ where: { id }, data });
    if (data.tipo && prev?.tipo !== data.tipo) {
      await prisma.facturacionHistorial.create({
        data: { facturacionId: id, accion: ACCIONES_FACTURACION.ACTUALIZAR, detalle: `Tipo de pago cambiado de "${prev?.tipo}" a "${data.tipo}"`, createdBy },
      });
    }
    if (data.modoPago && prev?.modoPago !== data.modoPago) {
      await prisma.facturacionHistorial.create({
        data: { facturacionId: id, accion: ACCIONES_FACTURACION.ACTUALIZAR, detalle: `Modo de pago cambiado de "${prev?.modoPago}" a "${data.modoPago}"`, createdBy },
      });
    }
  }

  async eliminar(id: string, createdBy: string): Promise<BajaFacturacionResultado> {
    return prisma.$transaction(async (tx) => {
      /* Igual que "Editar cuotas": el lock detiene, hasta el commit, el pago, el voucher y la solicitud de factura. */
      await tx.$queryRaw`SELECT id FROM facturacion WHERE id = ${id} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM facturacion_cuota WHERE facturacion_id = ${id} FOR UPDATE`;
      const facturacion = await tx.facturacion.update({
        where: { id },
        data: { flgActivo: false },
        select: { id: true, solicitudId: true, estado: true, _count: { select: { cuotas: { where: CUOTA_CON_MOVIMIENTO } } } },
      });
      const solicitudLiberada = await liberarSolicitudSinFacturacion(tx, {
        id: facturacion.id,
        solicitudId: facturacion.solicitudId,
        estado: facturacion.estado,
        cuotasConMovimiento: facturacion._count.cuotas,
      });
      await tx.facturacionHistorial.create({
        data: {
          facturacionId: id,
          accion: ACCIONES_FACTURACION.ELIMINAR,
          detalle: solicitudLiberada ? BAJA_FACTURACION_TEXTOS.SOLICITUD_LIBERADA : BAJA_FACTURACION_TEXTOS.DADA_DE_BAJA,
          createdBy,
        },
      });
      return { solicitudLiberada };
    });
  }

  async eliminarCuota(cuotaId: string, createdBy: string) {
    const cuota = await prisma.facturacionCuota.findUnique({ where: { id: cuotaId }, select: { facturacionId: true, numero: true } });
    if (!cuota) return;
    await prisma.facturacionCuota.delete({ where: { id: cuotaId } });
    await prisma.facturacionHistorial.create({
      data: { facturacionId: cuota.facturacionId, accion: ACCIONES_FACTURACION.ELIMINAR_CUOTA, detalle: `Cuota #${cuota.numero} eliminada`, createdBy },
    });
    // Renumera secuencialmente (1..n) las cuotas restantes.
    const restantes = await prisma.facturacionCuota.findMany({
      where: { facturacionId: cuota.facturacionId },
      orderBy: { numero: "asc" },
      select: { id: true, numero: true },
    });
    await Promise.all(
      restantes.map((c, i) => (c.numero === i + 1 ? null : prisma.facturacionCuota.update({ where: { id: c.id }, data: { numero: i + 1 } }))),
    );
  }

  /**
   * Candidatos para el boton "Notificar" de la bandeja: facturaciones en proceso
   * con cuotas pendientes, su empresa/correo y la declaracion de requisitos.
   * La verificacion de documentos en el IIMP la hace el servicio de aplicacion.
   */
  async listarCandidatosRecordatorio(): Promise<RecordatorioCandidatoRow[]> {
    const rows = await prisma.facturacion.findMany({
      where: { flgActivo: true, estado: ESTADOS_FACTURACION.PENDIENTE },
      include: INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    /* Incluye la Facturacion anticipada: se factura en el SIE aunque el SGC aun no apruebe. */
    const rawRows = rows as unknown as FacturacionRaw[];
    const empresas = await this.empresasPorUsuario(rawRows);
    return rawRows.map((r) => {
      const row = toRow(r, empresas);
      const pendientes = row.cuotas.filter((c) => c.estado !== ESTADOS_CUOTA.PAGADO);
      const snapshotEmail = (r.solicitud.datosFacturacion as { email?: string | null } | null)?.email?.trim() || null;
      return {
        facturacionId: row.id,
        solicitudId: row.solicitudId,
        tipoSolicitud: row.tipoSolicitud,
        standCode: row.standCode,
        empresa: row.empresaFacturacion,
        email: snapshotEmail ?? row.correoSolicitante,
        moneda: row.moneda,
        cuotasPendientes: pendientes.length,
        montoPendiente: pendientes.reduce((total, c) => total + c.monto, 0),
        requisitos: row.requisitos,
        iimpContrato: row.iimpContrato,
        iimpCuentaCorriente: row.iimpCuentaCorriente,
      };
    });
  }

  async registrarNotificacionRecordatorio(facturacionId: string, detalle: string, createdBy: string): Promise<void> {
    await prisma.facturacionHistorial.create({
      data: { facturacionId, accion: ACCIONES_FACTURACION.NOTIFICAR_RECORDATORIO, detalle, createdBy },
    });
  }

  async esPropietario(facturacionId: string, ident: ClienteIdent): Promise<boolean> {    const f = await prisma.facturacion.findUnique({
      where: { id: facturacionId },
      select: { solicitud: { select: { flgActivo: true, userId: true, email: true } } },
    });
    // Solo solicitudes vigentes (no bajas logicas).
    if (!f || !f.solicitud.flgActivo) return false;
    return this.coincide(f.solicitud, ident);
  }

  async esPropietarioDeCuota(cuotaId: string, ident: ClienteIdent): Promise<boolean> {
    const c = await prisma.facturacionCuota.findUnique({ where: { id: cuotaId }, select: { facturacionId: true } });
    if (!c) return false;
    return this.esPropietario(c.facturacionId, ident);
  }

  async facturacionDeCuota(cuotaId: string): Promise<FacturacionRow | null> {
    const c = await prisma.facturacionCuota.findUnique({ where: { id: cuotaId }, select: { facturacionId: true } });
    if (!c) return null;
    return this.detalle(c.facturacionId);
  }

  async divisionesDeCuota(cuotaId: string): Promise<DivisionFacturaCuotaRow[]> {
    const rows = await prisma.facturacionCuotaDivision.findMany({ where: { cuotaId }, orderBy: { numero: "asc" } });
    return rows.map((r) => ({
      id: r.id,
      numero: r.numero,
      concepto: r.concepto,
      monto: Number(r.monto),
      descripcion: r.descripcion,
      estado: r.estado,
      lote: r.lote,
    }));
  }

  async agregarDocumentosCuota(cuotaId: string, lineas: DivisionFacturaCuota[], estado: string, createdBy: string): Promise<number> {
    const cuota = await prisma.facturacionCuota.findUnique({ where: { id: cuotaId }, select: { facturacionId: true, numero: true } });
    if (!cuota) throw new Error("Cuota no encontrada");
    const lote = 1;
    await prisma.$transaction(async (tx) => {
      /* La cuota se factura una sola vez: la unicidad (cuota, numero) tambien cubre dos solicitudes simultaneas. */
      if ((await tx.facturacionCuotaDivision.count({ where: { cuotaId } })) > 0) throw new Error("La factura de esta cuota ya fue solicitada");
      /* El texto libre es uno solo por factura: viaja en la primera linea. */
      const texto = lineas.find((l) => l.descripcion?.trim())?.descripcion?.trim() || null;
      await tx.facturacionCuotaDivision.createMany({
        data: lineas.map((l, indice) => ({
          cuotaId,
          numero: indice + 1,
          concepto: String(l.concepto),
          monto: l.monto,
          descripcion: indice === 0 ? texto : null,
          estado,
          lote,
          createdBy,
        })),
      });
      const resumen = lineas.map((l) => `${l.concepto} ${Number(l.monto).toFixed(2)}`).join(", ");
      await tx.facturacionHistorial.create({
        data: {
          facturacionId: cuota.facturacionId,
          accion: ACCIONES_FACTURACION.DIVIDIR_CUOTA,
          detalle: `Cuota #${cuota.numero}: solicitud de factura con ${lineas.length} linea(s) por concepto: ${resumen}`,
          createdBy,
        },
      });
    });
    return lote;
  }

  async versionesCuotas(facturacionId: string): Promise<FacturacionCuotaVersionRow[]> {
    const rows = await prisma.facturacionCuotaVersion.findMany({ where: { facturacionId }, orderBy: { version: "asc" } });
    return rows.map((r) => ({
      id: r.id,
      version: r.version,
      cuotasAnteriores: (r.cuotasAnteriores ?? []) as unknown as CuotaCronograma[],
      cuotasNuevas: (r.cuotasNuevas ?? []) as unknown as CuotaCronograma[],
      documentos: (Array.isArray(r.documentos) ? r.documentos : []) as unknown as DocumentoEdicionCuotas[],
      total: Number(r.total),
      motivo: r.motivo,
      createdBy: r.createdBy,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async aplicarEdicionCuotas(
    facturacionId: string,
    data: { anteriores: CuotaCronograma[]; nuevas: CuotaCronograma[]; total: number; motivo: string; detalle: string; documentos: DocumentoEdicionCuotas[] },
    createdBy: string,
  ): Promise<number> {
    return prisma.$transaction(async (tx) => {
      /*
       * Dos ediciones a la vez sobre la misma facturacion se ordenan (la segunda ve el cronograma de la primera y choca
       * con el bloqueo optimista). Bloquear tambien las cuotas detiene, hasta el commit, el pago, el comprobante y la
       * solicitud de factura de esas cuotas (la division toma un lock de llave foranea sobre su cuota).
       */
      await tx.$queryRaw`SELECT id FROM facturacion WHERE id = ${facturacionId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM facturacion_cuota WHERE facturacion_id = ${facturacionId} FOR UPDATE`;
      const vigentes = await tx.facturacionCuota.findMany({
        where: { facturacionId },
        orderBy: { numero: "asc" },
        select: {
          id: true,
          numero: true,
          monto: true,
          fechaVencimiento: true,
          estado: true,
          comprobanteFiscal: true,
          iimpDocumento: true,
          divisiones: { select: { monto: true } },
        },
      });
      /* Mismo criterio que el editor (bloqueoCuota), leido ya con el lock: entre la vista previa y el guardado una cuota
         pudo pagarse, facturarse o pedir su factura. */
      const bloqueoDe = (cuota: (typeof vigentes)[number]) =>
        bloqueoCuota({
          estado: cuota.estado,
          comprobanteFiscal: cuota.comprobanteFiscal,
          iimpDocumento: cuota.iimpDocumento,
          montoSolicitado: cuota.divisiones.reduce((total, d) => total + Number(d.monto), 0),
        });
      const cronograma: CuotaCronograma[] = vigentes.map((c) => ({
        numero: c.numero,
        monto: Number(c.monto),
        fechaVencimiento: c.fechaVencimiento ? c.fechaVencimiento.toISOString().slice(0, 10) : null,
        estado: c.estado,
      }));
      /* Bloqueo optimista: si otro usuario (o el SIE) cambio el cronograma desde la vista previa, no se pisa. */
      if (!mismoCronograma(cronograma, data.anteriores)) {
        throw new DomainError("Las cuotas cambiaron mientras editabas. Vuelve a abrir el editor.", API_ERROR_CODES.CONFLICT, 409);
      }

      const nuevasPorNumero = new Map(data.nuevas.map((c) => [c.numero, c]));
      for (const vigente of vigentes) {
        const nueva = nuevasPorNumero.get(vigente.numero);
        const bloqueo = bloqueoDe(vigente);
        if (!nueva) {
          if (bloqueo) throw new DomainError(mensajeCuotaFija(vigente.numero, bloqueo), API_ERROR_CODES.CONFLICT, 409);
          if (vigente.estado !== ESTADOS_CUOTA.PENDIENTE || vigente.divisiones.length > 0) {
            throw new DomainError(`La cuota ${vigente.numero} ya avanzó y no se puede quitar.`, API_ERROR_CODES.CONFLICT, 409);
          }
          /* La factura programada apunta a la cuota por id (sin FK): quitarla dejaria al cron sin cuota que facturar. */
          const programadas = await tx.facturacionProgramada.count({
            where: { cuotaId: vigente.id, estado: { in: [...ESTADOS_FACTURACION_PROGRAMADA_ACTIVOS] } },
          });
          if (programadas > 0) {
            throw new DomainError(
              `La cuota ${vigente.numero} tiene una solicitud de factura programada; cancélala antes de quitar la cuota.`,
              API_ERROR_CODES.CONFLICT,
              409,
            );
          }
          await tx.facturacionCuota.delete({ where: { id: vigente.id } });
          continue;
        }
        const anterior = cronograma.find((c) => c.numero === vigente.numero);
        if (anterior && mismaCuota(anterior, nueva)) continue;
        if (bloqueo) throw new DomainError(mensajeCuotaFija(vigente.numero, bloqueo), API_ERROR_CODES.CONFLICT, 409);
        await tx.facturacionCuota.update({
          where: { id: vigente.id },
          data: { monto: nueva.monto, fechaVencimiento: nueva.fechaVencimiento ? dateUtils.toDate(nueva.fechaVencimiento) : null },
        });
      }
      const numerosVigentes = new Set(vigentes.map((c) => c.numero));
      for (const nueva of data.nuevas.filter((c) => !numerosVigentes.has(c.numero))) {
        await tx.facturacionCuota.create({
          data: {
            facturacionId,
            numero: nueva.numero,
            monto: nueva.monto,
            fechaVencimiento: nueva.fechaVencimiento ? dateUtils.toDate(nueva.fechaVencimiento) : null,
          },
        });
      }

      const ultima = await tx.facturacionCuotaVersion.findFirst({ where: { facturacionId }, orderBy: { version: "desc" }, select: { version: true } });
      const version = (ultima?.version ?? 0) + 1;
      await tx.facturacionCuotaVersion.create({
        data: {
          facturacionId,
          version,
          cuotasAnteriores: cronograma as never,
          cuotasNuevas: data.nuevas.map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: c.fechaVencimiento, estado: c.estado ?? ESTADOS_CUOTA.PENDIENTE })) as never,
          total: data.total,
          motivo: data.motivo,
          documentos: data.documentos.map((d) => ({ tipo: d.tipo, nombre: d.nombre, url: d.url })) as never,
          createdBy,
        },
      });
      await tx.facturacionHistorial.create({
        data: {
          facturacionId,
          accion: ACCIONES_FACTURACION.EDITAR_CUOTAS,
          detalle: `Cuotas: versión ${version} → ${version + 1}. ${data.detalle}`.slice(0, 500),
          metadata: { version, motivo: data.motivo, documentos: data.documentos.map((d) => ({ tipo: d.tipo, nombre: d.nombre, url: d.url })) } as never,
          createdBy,
        },
      });
      return version + 1;
    });
  }

  private coincide(solicitud: { userId: string | null; email: string | null }, ident: ClienteIdent): boolean {
    const porUser = Boolean(ident.userId) && solicitud.userId === ident.userId;
    const porEmail = Boolean(ident.email) && solicitud.email === ident.email;
    return porUser || porEmail;
  }
}

export const facturacionRepo = new FacturacionPrismaRepository();
