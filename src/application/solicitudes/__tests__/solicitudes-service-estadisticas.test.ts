import { describe, it, expect, vi } from "vitest";
import { SolicitudesApplicationService } from "../solicitudes-service";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { SolicitudRow } from "@/domain/models/entities";
import { ESTADOS_PAGO_SOLICITUD, ESTADOS_SOLICITUD, ETAPAS_SEGUIMIENTO_SOLICITUD, MONEDAS_SOLICITUD, SOLICITUDES_FILTRO_TIPO } from "@/lib/shared/constants";

vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {},
}));
vi.mock("@/lib/server/email", () => ({ sendEmail: vi.fn(), enviarEmailPlantilla: vi.fn() }));

const EVENTO = "11111111-1111-4111-8111-111111111111";

function fila(id: string, extra: Partial<SolicitudRow> = {}): SolicitudRow {
  return {
    id,
    estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
    standCodes: ["A-1"],
    userId: "u1",
    docsAdminCount: 0,
    clienteDocsAdjuntosCount: 0,
    reevaluaciones: [],
    sgcEnabled: false,
    sgcEstadoEnvio: null,
    sgcLifecycleStatus: null,
    sgcDocumentosEnviados: false,
    tieneFacturacion: false,
    estadoPago: null,
    revisiones: [],
    ...extra,
  } as unknown as SolicitudRow;
}

function pagina(data: SolicitudRow[], page: number, totalPages: number) {
  return { data, total: data.length, page, perPage: 500, totalPages };
}

describe("SolicitudesApplicationService.estadisticasEtapas (vista Estadisticas)", () => {
  it("recorre todas las paginas de la bandeja y cuenta por etapa con los mismos filtros", async () => {
    const listar = vi
      .fn()
      .mockResolvedValueOnce(pagina([fila("s1"), fila("s2", { tieneFacturacion: true })], 1, 2))
      .mockResolvedValueOnce(pagina([fila("s3", { estadoPago: ESTADOS_PAGO_SOLICITUD.PAGADO })], 2, 2));
    const service = new SolicitudesApplicationService({ listar } as unknown as ISolicitudesRepository);

    const r = await service.estadisticasEtapas({ eventoId: EVENTO, tipo: SOLICITUDES_FILTRO_TIPO.REGULAR, moneda: MONEDAS_SOLICITUD.PEN });

    expect(listar).toHaveBeenCalledTimes(2);
    expect(listar).toHaveBeenNthCalledWith(1, expect.objectContaining({ eventoId: EVENTO, tipo: SOLICITUDES_FILTRO_TIPO.REGULAR, moneda: MONEDAS_SOLICITUD.PEN, page: 1 }));
    expect(listar).toHaveBeenNthCalledWith(2, expect.objectContaining({ page: 2 }));
    expect(r.total).toBe(3);
    const conteo = Object.fromEntries(r.etapas.map((e) => [e.etapa, e.total]));
    expect(conteo[ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_ASOCIADO]).toBe(1);
    expect(conteo[ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION]).toBe(1);
    expect(conteo[ETAPAS_SEGUIMIENTO_SOLICITUD.PAGADA]).toBe(1);
  });
});
