import type { IFacturacionRepository, FacturacionCuotaVersionRow, FacturacionRow } from "@/domain/ports/facturacion-repository";
import { DomainError } from "@/lib/server/router";
import {
  API_ERROR_CODES,
  ESTADOS_FACTURACION,
  MAX_ADENDAS_EDICION_CUOTAS,
  MAX_MOTIVO_EDICION_CUOTAS,
  MIN_ADENDAS_EDICION_CUOTAS,
  MIN_MOTIVO_EDICION_CUOTAS,
  TIPOS_DOCUMENTO_EDICION_CUOTAS,
} from "@/lib/shared/constants";
import { cuotasConPorcentajeEntero, editaCuotasDesdeFacturacion } from "@/lib/shared/utils/tipo-solicitud";
import { dateUtils } from "@/lib/shared/utils/date";
import {
  bloqueoCuota,
  cambiosCronograma,
  fechaCuota,
  mismoCronograma,
  validarCronogramaNuevo,
  type CuotaCronograma,
} from "@/lib/shared/utils/edicion-cuotas";
import type {
  CuotaEditableDTO,
  EdicionCuotasResponseDTO,
  EditarCuotasRequestDTO,
  EditarCuotasResponseDTO,
  VersionCuotasDTO,
} from "@/types/dto/facturacion";

type Repo = Pick<IFacturacionRepository, "detalle" | "versionesCuotas" | "aplicarEdicionCuotas" | "findFacturacionIdPorSolicitud">;

function aVersionDTO(v: FacturacionCuotaVersionRow): VersionCuotasDTO {
  return {
    id: v.id,
    version: v.version,
    versionNueva: v.version + 1,
    cuotasAnteriores: v.cuotasAnteriores,
    cuotasNuevas: v.cuotasNuevas,
    documentos: v.documentos,
    total: v.total,
    motivo: v.motivo,
    createdBy: v.createdBy,
    createdAt: v.createdAt,
    cambios: cambiosCronograma(v.cuotasAnteriores, v.cuotasNuevas),
  };
}

/** Por que el cronograma de esta facturacion no se puede editar; null si se puede. */
function motivoNoEditable(fact: FacturacionRow): string | null {
  if (fact.iimpContrato) {
    return "La solicitud ya está registrada en el SIE con este cronograma; el SIE aún no permite modificar sus cuotas.";
  }
  if (fact.estado === ESTADOS_FACTURACION.PAGADO) return "La facturación ya está pagada por completo.";
  if (fact.estado === ESTADOS_FACTURACION.ARCHIVADO || fact.estado === ESTADOS_FACTURACION.CANCELADO) {
    return "La facturación está archivada o cancelada.";
  }
  return null;
}

/**
 * "Editar cuotas" del lapiz de las bandejas de Facturacion de stands regulares y de stands y auspicios. El cronograma vigente vive en
 * `facturacion_cuota` y cambia aqui; cada cambio guarda la version anterior (historial visible en la solicitud). El plan
 * de la solicitud (`solicitud.plan_cuotas`) no se toca: es la configuracion original de la etapa de revision.
 */
export class EditarCuotasFacturacionApplicationService {
  constructor(private readonly repo: Repo) {}

  async obtener(facturacionId: string): Promise<EdicionCuotasResponseDTO> {
    const fact = await this.cargar(facturacionId);
    const versiones = await this.repo.versionesCuotas(facturacionId);
    const motivo = motivoNoEditable(fact);
    return {
      facturacionId: fact.id,
      solicitudId: fact.solicitudId,
      moneda: fact.moneda,
      total: fact.montoTotal,
      versionVigente: (versiones.at(-1)?.version ?? 0) + 1,
      editable: motivo === null,
      motivoNoEditable: motivo,
      porcentajeEntero: cuotasConPorcentajeEntero(fact.tipoSolicitud),
      cuotas: this.cuotasEditables(fact),
      versiones: versiones.map(aVersionDTO),
    };
  }

  /** Cambios de cuotas de la facturacion activa de una solicitud (linea de tiempo de la solicitud); vacio si no hay. */
  async versionesDeSolicitud(solicitudId: string): Promise<VersionCuotasDTO[]> {
    const facturacionId = await this.repo.findFacturacionIdPorSolicitud(solicitudId).catch(() => null);
    if (!facturacionId) return [];
    return (await this.repo.versionesCuotas(facturacionId)).map(aVersionDTO);
  }

  async aplicar(body: EditarCuotasRequestDTO, actor: string | null): Promise<EditarCuotasResponseDTO> {
    const fact = await this.cargar(body.facturacionId);
    const motivoBloqueo = motivoNoEditable(fact);
    if (motivoBloqueo) throw new DomainError(motivoBloqueo, API_ERROR_CODES.CONFLICT, 409);

    const motivo = body.motivo.trim();
    if (motivo.length < MIN_MOTIVO_EDICION_CUOTAS || motivo.length > MAX_MOTIVO_EDICION_CUOTAS) {
      throw new DomainError(
        `Indica el motivo del cambio (entre ${MIN_MOTIVO_EDICION_CUOTAS} y ${MAX_MOTIVO_EDICION_CUOTAS} caracteres).`,
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }

    const adendas = (body.adendas ?? []).filter((a) => a.nombre.trim() && a.url.trim());
    if (adendas.length < MIN_ADENDAS_EDICION_CUOTAS || adendas.length > MAX_ADENDAS_EDICION_CUOTAS) {
      throw new DomainError(
        `Sube la adenda que sustenta el cambio (entre ${MIN_ADENDAS_EDICION_CUOTAS} y ${MAX_ADENDAS_EDICION_CUOTAS} archivos).`,
        API_ERROR_CODES.VALIDATION,
        400,
      );
    }

    const vigentes = this.cuotasEditables(fact);
    const anteriores: CuotaCronograma[] = vigentes.map(({ numero, monto, fechaVencimiento, estado }) => ({ numero, monto, fechaVencimiento, estado }));
    const nuevas: CuotaCronograma[] = [...body.cuotas]
      .sort((a, b) => a.numero - b.numero)
      .map((c) => ({
        numero: c.numero,
        monto: c.monto,
        fechaVencimiento: fechaCuota(c.fechaVencimiento),
        estado: vigentes.find((v) => v.numero === c.numero)?.estado,
      }));

    const error = validarCronogramaNuevo({
      vigentes,
      nuevas,
      total: fact.montoTotal,
      hoy: dateUtils.todayLimaInputValue(),
      porcentajeEntero: cuotasConPorcentajeEntero(fact.tipoSolicitud),
    });
    if (error) throw new DomainError(error, API_ERROR_CODES.VALIDATION, 400);
    if (mismoCronograma(anteriores, nuevas)) {
      throw new DomainError("No hay cambios en las cuotas.", API_ERROR_CODES.VALIDATION, 400);
    }

    const cambios = cambiosCronograma(anteriores, nuevas);
    const versionVigente = await this.repo.aplicarEdicionCuotas(
      fact.id,
      {
        anteriores,
        nuevas,
        total: fact.montoTotal,
        motivo,
        detalle: `${cambios.join("; ")}. Motivo: ${motivo}`,
        documentos: adendas.map((a) => ({ tipo: TIPOS_DOCUMENTO_EDICION_CUOTAS.ADENDA, nombre: a.nombre.trim(), url: a.url.trim() })),
      },
      actor ?? "sistema",
    );
    return { versionVigente, cambios };
  }

  private async cargar(facturacionId: string): Promise<FacturacionRow> {
    const fact = await this.repo.detalle(facturacionId);
    if (!fact) throw new DomainError("Facturación no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    if (!editaCuotasDesdeFacturacion(fact.tipoSolicitud)) {
      throw new DomainError("Las cuotas de pabellones internacionales no se editan desde Facturación.", API_ERROR_CODES.VALIDATION, 400);
    }
    return fact;
  }

  private cuotasEditables(fact: FacturacionRow): CuotaEditableDTO[] {
    return [...fact.cuotas]
      .sort((a, b) => a.numero - b.numero)
      .map((c) => ({
        numero: c.numero,
        monto: c.monto,
        fechaVencimiento: fechaCuota(c.fechaVencimiento),
        estado: c.estado,
        bloqueo: bloqueoCuota(c),
      }));
  }
}
