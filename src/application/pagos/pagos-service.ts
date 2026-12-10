import type { IFacturacionRepository, FacturacionListResult, FacturacionRow, ClienteIdent } from "@/domain/ports/facturacion-repository";
import { DomainError } from "@/lib/server/router";
import { API_ERROR_CODES } from "@/lib/shared/constants";
import { nombreFacturaIimp, urlDocumentoSie, urlFacturaIimp } from "@/lib/server/facturas-pdf";

/**
 * Vista de pagos del exhibidor (cliente). Aplica SIEMPRE validacion de propiedad:
 * solo opera sobre facturaciones cuya solicitud pertenece al usuario.
 */
export class PagosApplicationService {
  constructor(private readonly repo: IFacturacionRepository) {}

  async listar(
    ident: ClienteIdent,
    params: { page: number; perPage: number; empresaId?: string },
  ): Promise<FacturacionListResult> {
    return this.repo.listarPorCliente({ ...ident, ...params });
  }

  /** URL y nombre del comprobante fiscal de una cuota propia (o de cualquier empresa para staff). */
  async factura(
    cuotaId: string,
    ident: ClienteIdent,
    opciones?: { omitirPropiedad?: boolean },
  ): Promise<{ url: string; nombre: string }> {
    const { cuota } = opciones?.omitirPropiedad
      ? await this.cuotaPorId(cuotaId)
      : await this.cuotaPropia(cuotaId, ident);
    if (cuota.documentoSieAnulado) {
      throw new DomainError(
        "La factura de esta cuota fue anulada o rechazada por el IIMP",
        API_ERROR_CODES.CONFLICT,
        409,
      );
    }
    if (cuota.comprobanteFiscal?.url) {
      return {
        url: cuota.comprobanteFiscal.url,
        nombre: `${cuota.comprobanteFiscal.tipo}-${cuota.comprobanteFiscal.numero}.pdf`,
      };
    }
    if (cuota.iimpDocumento) {
      const url = urlFacturaIimp(cuota.iimpDocumento);
      if (!url) {
        throw new DomainError(
          "La descarga de facturas del IIMP no esta configurada",
          API_ERROR_CODES.SERVICE_UNAVAILABLE,
          503,
        );
      }
      return { url, nombre: nombreFacturaIimp(cuota.iimpDocumento) };
    }
    /* Documento notificado por el SIE (solo nombre): se resuelve contra el repositorio del IIMP. */
    if (cuota.documentoSie) {
      const url = urlDocumentoSie(cuota.documentoSie);
      if (!url) {
        throw new DomainError(
          "La descarga de facturas del IIMP no esta configurada",
          API_ERROR_CODES.SERVICE_UNAVAILABLE,
          503,
        );
      }
      return { url, nombre: cuota.documentoSie };
    }
    throw new DomainError(
      "La factura aun no fue emitida o publicada",
      API_ERROR_CODES.NOT_FOUND,
      404,
    );
  }

  async detalle(id: string, ident: ClienteIdent): Promise<FacturacionRow> {
    const row = await this.repo.detalle(id);
    if (!row) throw new DomainError("Facturacion no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    await this.exigirPropiedad(id, ident);
    return row;
  }

  /** Adjunta (o reemplaza) el voucher de pago del exhibidor en una cuota propia. */
  async adjuntarVoucher(cuotaId: string, comprobante: string, ident: ClienteIdent): Promise<void> {
    await this.cuotaPropia(cuotaId, ident);
    await this.repo.adjuntarVoucher(cuotaId, comprobante, this.autor(ident));
  }

  private async exigirPropiedad(facturacionId: string, ident: ClienteIdent): Promise<void> {
    if (!(await this.repo.esPropietario(facturacionId, ident))) {
      throw new DomainError("Sin acceso a esta facturacion", API_ERROR_CODES.FORBIDDEN, 403);
    }
  }

  /** Cuota propia (valida propiedad) junto con su facturacion. */
  private async cuotaPropia(cuotaId: string, ident: ClienteIdent): Promise<{ fact: FacturacionRow; cuota: FacturacionRow["cuotas"][number] }> {
    if (!(await this.repo.esPropietarioDeCuota(cuotaId, ident))) {
      throw new DomainError("Sin acceso a esta cuota", API_ERROR_CODES.FORBIDDEN, 403);
    }
    const fact = await this.repo.facturacionDeCuota(cuotaId);
    if (!fact) throw new DomainError("Cuota no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    const cuota = fact.cuotas.find((c) => c.id === cuotaId);
    if (!cuota) throw new DomainError("Cuota no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    return { fact, cuota };
  }

  /** Cuota por id sin validar propiedad (solo para staff con acceso a facturacion). */
  private async cuotaPorId(cuotaId: string): Promise<{ fact: FacturacionRow; cuota: FacturacionRow["cuotas"][number] }> {
    const fact = await this.repo.facturacionDeCuota(cuotaId);
    if (!fact) throw new DomainError("Cuota no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    const cuota = fact.cuotas.find((c) => c.id === cuotaId);
    if (!cuota) throw new DomainError("Cuota no encontrada", API_ERROR_CODES.NOT_FOUND, 404);
    return { fact, cuota };
  }

  private autor(ident: ClienteIdent): string {
    return ident.email ?? ident.userId ?? "cliente";
  }
}
