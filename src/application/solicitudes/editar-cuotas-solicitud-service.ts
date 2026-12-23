import type { SolicitudRow } from "@/domain/models/entities";
import type { CronogramaFacturacionSolicitud, ISolicitudesRepository, SolicitudCuotaVersionRow } from "@/domain/ports/solicitudes-repository";
import type { ContratoApplicationService } from "@/application/contratos/contrato-service";
import { DomainError } from "@/lib/server/router";
import { ALERTA_CLAVES } from "@/lib/shared/alert-templates";
import {
  API_ERROR_CODES,
  ESTADOS_CUOTA,
  MAX_MOTIVO_EDICION_CUOTAS,
  MIN_MOTIVO_EDICION_CUOTAS,
  MOTIVOS_EDICION_CUOTAS_SOLICITUD_MENSAJES,
  TOLERANCIA_TOTAL_CUOTAS,
} from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { cambiosCronograma, fechaCuota, mismoCronograma, validarCronogramaNuevo, type CuotaCronograma } from "@/lib/shared/utils/edicion-cuotas";
import {
  cuotasNuevasParaContrato,
  efectoContratoEdicionCuotas,
  mensajeTotalFacturacionDistinto,
  motivoNoEditarCuotasSolicitud,
  puedeEditarCuotasSolicitud,
} from "@/lib/shared/utils/edicion-cuotas-solicitud";
import { sumarMontos } from "@/lib/shared/utils/importes";
import { cuotasConPorcentajeEntero, sieExigePorcentajeEntero } from "@/lib/shared/utils/tipo-solicitud";
import type { VersionCuotasDTO } from "@/types/dto/facturacion";
import type { EditarCuotasSolicitudRequestDTO } from "@/types/dto/solicitudes/editar-cuotas-solicitud-request.dto";
import type {
  EdicionCuotasSolicitudResponseDTO,
  EditarCuotasSolicitudResponseDTO,
} from "@/types/dto/solicitudes/editar-cuotas-solicitud-response.dto";

type Repo = Pick<ISolicitudesRepository, "detalle" | "versionesCuotas" | "cronogramaFacturacion" | "aplicarEdicionCuotas" | "crearAlertaReserva">;
type Contratos = Pick<ContratoApplicationService, "prepararCambioCuotas">;

/** Quien pide la operacion. */
export interface ActorEdicionCuotas {
  sub: string;
  email: string | null;
  permisos: string[];
}

function aVersionDTO(v: SolicitudCuotaVersionRow): VersionCuotasDTO {
  return {
    id: v.id,
    version: v.version,
    versionNueva: v.version + 1,
    cuotasAnteriores: v.cuotasAnteriores,
    cuotasNuevas: v.cuotasNuevas,
    documentos: [],
    total: v.total,
    motivo: v.motivo,
    createdBy: v.createdBy,
    createdAt: v.createdAt,
    cambios: cambiosCronograma(v.cuotasAnteriores, v.cuotasNuevas),
  };
}

/**
 * "Editar cuotas" de la bandeja de Solicitudes (stands regulares y pabellones): cambia fechas y montos del plan de la solicitud
 * antes de que apruebe el Asociado, sin adenda. El total no cambia, la solicitud conserva su estado y no pasa a
 * Facturacion. El contrato se regenera con las cuotas nuevas; si ya estaba firmado, esa firma pasa al historial y se
 * necesita una nueva, para que contrato y Facturacion digan lo mismo. Si la solicitud ya esta en Facturacion pero sin
 * movimientos (ninguna factura solicitada o emitida, pago ni voucher), parte de las cuotas de Facturacion y tambien las
 * reemplaza; con movimientos se cambian alli (`EditarCuotasFacturacionApplicationService`, con adenda). Los pabellones
 * nacen en Facturacion y admiten el monto exacto de cada cuota (p. ej. el de la orden de compra del operador).
 */
export class EditarCuotasSolicitudApplicationService {
  constructor(
    private readonly repo: Repo,
    private readonly contratos: Contratos,
  ) {}

  async obtener(solicitudId: string, actor: ActorEdicionCuotas): Promise<EdicionCuotasSolicitudResponseDTO> {
    const detalle = await this.cargar(solicitudId, actor);
    const [versiones, facturacion] = await Promise.all([this.repo.versionesCuotas(solicitudId), this.facturacionDe(detalle)]);
    const motivo = this.motivoBloqueo(detalle, facturacion);
    const vigentes = this.cuotasVigentes(detalle, facturacion);
    return {
      solicitudId,
      moneda: detalle.planCuotas?.moneda ?? detalle.moneda ?? "",
      total: this.total(detalle),
      versionVigente: (versiones.at(-1)?.version ?? 0) + 1,
      editable: motivo === null,
      motivoNoEditable: motivo,
      porcentajeEntero: cuotasConPorcentajeEntero(detalle.tipo),
      sieExigePorcentajeEntero: sieExigePorcentajeEntero(detalle.tipo),
      cuotas: vigentes.map((c) => ({ ...c, estado: ESTADOS_CUOTA.PENDIENTE, bloqueo: null })),
      versiones: versiones.map(aVersionDTO),
      contrato: efectoContratoEdicionCuotas(detalle.docsAdjuntos),
      actualizaFacturacion: facturacion !== null,
    };
  }

  /** Cambios hechos desde Solicitudes (linea de tiempo de la solicitud). */
  async versiones(solicitudId: string): Promise<VersionCuotasDTO[]> {
    return (await this.repo.versionesCuotas(solicitudId)).map(aVersionDTO);
  }

  async aplicar(body: EditarCuotasSolicitudRequestDTO, actor: ActorEdicionCuotas): Promise<EditarCuotasSolicitudResponseDTO> {
    const detalle = await this.cargar(body.solicitudId, actor);
    const facturacion = await this.facturacionDe(detalle);
    const motivoBloqueo = this.motivoBloqueo(detalle, facturacion);
    if (motivoBloqueo) throw new DomainError(motivoBloqueo, API_ERROR_CODES.CONFLICT, 409);

    const motivo = body.motivo.trim();
    if (motivo.length < MIN_MOTIVO_EDICION_CUOTAS || motivo.length > MAX_MOTIVO_EDICION_CUOTAS) {
      throw new DomainError(
        `Indica el motivo del cambio (entre ${MIN_MOTIVO_EDICION_CUOTAS} y ${MAX_MOTIVO_EDICION_CUOTAS} caracteres).`,
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }

    const total = this.total(detalle);
    const anteriores = this.cuotasVigentes(detalle, facturacion);
    const nuevas: CuotaCronograma[] = [...body.cuotas]
      .sort((a, b) => a.numero - b.numero)
      .map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: fechaCuota(c.fechaVencimiento) }));
    const error = validarCronogramaNuevo({
      vigentes: anteriores.map((c) => ({ ...c, bloqueo: null })),
      nuevas,
      total,
      hoy: dateUtils.todayLimaInputValue(),
      porcentajeEntero: cuotasConPorcentajeEntero(detalle.tipo),
    });
    if (error) throw new DomainError(error, API_ERROR_CODES.VALIDATION, 400);
    if (mismoCronograma(anteriores, nuevas)) {
      throw new DomainError("No hay cambios en las cuotas.", API_ERROR_CODES.VALIDATION, 400);
    }

    /* Los montos definitivos los calcula el servidor: del porcentaje o, en pabellones, el monto exacto tecleado. */
    const cuotas = cuotasNuevasParaContrato({
      tipo: detalle.tipo,
      vigentes: (detalle.planCuotas?.cuotas ?? []).map((c) => ({ numero: c.numero, monto: c.monto, porcentaje: c.porcentaje })),
      nuevas,
      total,
    });
    const efecto = efectoContratoEdicionCuotas(detalle.docsAdjuntos);
    const { plan, contrato } = await this.contratos.prepararCambioCuotas({
      solicitudId: body.solicitudId,
      cuotas,
      totalVigente: total,
      conContrato: efecto.regenera,
      userEmail: actor.email ?? undefined,
      userSub: actor.sub,
      userPermissions: actor.permisos,
    });

    const definitivas: CuotaCronograma[] = plan.cuotas.map(({ numero, monto, fechaVencimiento }) => ({ numero, monto, fechaVencimiento }));
    const resultado = await this.repo.aplicarEdicionCuotas(body.solicitudId, {
      anteriores,
      nuevas: definitivas,
      plan,
      contrato,
      motivo,
      actor: actor.email ?? actor.sub,
    });

    /* Aviso en la campana del cliente solo si puede firmar ese contrato. No se envia correo. */
    if (contrato && resultado.firmaHabilitada && detalle.userId) {
      await this.repo
        .crearAlertaReserva({
          userId: detalle.userId,
          solicitudId: body.solicitudId,
          tipo: "reserva",
          clave: ALERTA_CLAVES.CONTRATO_CUOTAS_ACTUALIZADAS,
          datos: { stands: detalle.standCodes.join(", ") || detalle.standCode || body.solicitudId },
          url: "/dashboard/mis-solicitudes",
        })
        .catch(() => undefined);
    }

    return {
      versionVigente: resultado.versionVigente,
      cambios: cambiosCronograma(anteriores, definitivas),
      contratoRegenerado: contrato !== null,
      requiereNuevaFirma: resultado.firmasReemplazadas > 0,
      facturacionActualizada: resultado.facturacionActualizada,
    };
  }

  private async cargar(solicitudId: string, actor: ActorEdicionCuotas): Promise<SolicitudRow> {
    if (!puedeEditarCuotasSolicitud(actor.permisos)) {
      throw new DomainError("Solo el administrador o el Asociado pueden cambiar las cuotas de la solicitud.", API_ERROR_CODES.FORBIDDEN, 403);
    }
    const detalle = await this.repo.detalle(solicitudId);
    if (!detalle) throw new DomainError("Solicitud no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    return detalle;
  }

  /** Cronograma de Facturacion cuando la solicitud ya paso alli; null si no paso. */
  private async facturacionDe(detalle: SolicitudRow): Promise<CronogramaFacturacionSolicitud | null> {
    if (!detalle.tieneFacturacion) return null;
    return this.repo.cronogramaFacturacion(detalle.id);
  }

  /** Por que no se puede editar, en lenguaje de usuario; null si se puede. */
  private motivoBloqueo(detalle: SolicitudRow, facturacion: CronogramaFacturacionSolicitud | null): string | null {
    const motivo = motivoNoEditarCuotasSolicitud(detalle);
    if (motivo) return MOTIVOS_EDICION_CUOTAS_SOLICITUD_MENSAJES[motivo];
    const total = this.total(detalle);
    if (facturacion && Math.abs(facturacion.total - total) > TOLERANCIA_TOTAL_CUOTAS) {
      return mensajeTotalFacturacionDistinto(facturacion.total, total);
    }
    return null;
  }

  /** Cuotas vigentes: las de Facturacion si ya paso alli (lo que ve el cliente); si no (o no tiene cuotas), las del plan. */
  private cuotasVigentes(detalle: SolicitudRow, facturacion: CronogramaFacturacionSolicitud | null): CuotaCronograma[] {
    if (facturacion && facturacion.cuotas.length > 0) {
      return [...facturacion.cuotas].sort((a, b) => a.numero - b.numero);
    }
    return [...(detalle.planCuotas?.cuotas ?? [])]
      .sort((a, b) => a.numero - b.numero)
      .map((c) => ({ numero: c.numero, monto: c.monto, fechaVencimiento: fechaCuota(c.fechaVencimiento) }));
  }

  /** Total del plan; los planes antiguos no lo guardaban y se suma de sus cuotas. */
  private total(detalle: SolicitudRow): number {
    return detalle.planCuotas?.total ?? sumarMontos(detalle.planCuotas?.cuotas ?? []);
  }
}
