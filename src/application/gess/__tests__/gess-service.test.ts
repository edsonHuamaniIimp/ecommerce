import { describe, it, expect, vi } from "vitest";
import { GessApplicationService } from "../gess-service";
import type { IGessRepository, GessPaginatedResult } from "@/domain/ports/gess-repository";
import type { IPlanogessClient } from "@/domain/ports/planogess-client";
import type { IPlanoRepository } from "@/domain/ports/plano-repository";
import type { ITipoStandImagenRepository } from "@/domain/ports/tipo-stand-imagen-repository";
import type { GessStandEntity, SolicitudRow } from "@/domain/models/entities";
import { ESTADOS_PAGO_SOLICITUD, ESTADOS_SOLICITUD, ETAPAS_SEGUIMIENTO_SOLICITUD, GESS_ESTADO_HISTORIAL_ORIGENES } from "@/lib/shared/constants";

vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400) {
      super(message);
      this.name = "DomainError";
    }
  },
}));

function stand(overrides: Partial<GessStandEntity> = {}): GessStandEntity {
  return {
    id: "g1", eventoId: "ev1", standApiId: "A-01", standCode: "A-01",
    tipoStand: "ESTANDAR_01", medidas: null, estado: "reservado", empresa: null,
    bloqueId: "A-01", email: null, userId: null, rawData: null,
    ...overrides,
  };
}

function pagina(data: GessStandEntity[]): GessPaginatedResult {
  return { data, total: data.length, page: 1, perPage: 10, totalPages: 1 };
}

function mockRepo(): IGessRepository {
  return {
    findAllPaginated: vi.fn(),
    tiposDistintos: vi.fn(),
    findByBloque: vi.fn(),
    findByStandApiId: vi.fn(),
    findById: vi.fn(),
    findByEvento: vi.fn().mockResolvedValue([]),
    datosEmpresaPorStands: vi.fn(),
    standsConSolicitudActiva: vi.fn().mockResolvedValue(new Set()),
    solicitudesActivasPorStands: vi.fn().mockResolvedValue(new Map()),
    registrarHistorialEstado: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    crearHold: vi.fn(),
    liberarHold: vi.fn(),
    validarHold: vi.fn(),
    countByEvento: vi.fn(),
  };
}

const api = {} as IPlanogessClient;
const planoRepo = {} as IPlanoRepository;

/** Catalogo de imagenes por tipo (RF-08) con `listar()` mockeable por prueba. */
function catalogoMock(filas: Array<{ tipo: string; imagenUrl: string }> = []): ITipoStandImagenRepository {
  return { listar: vi.fn().mockResolvedValue(filas), upsert: vi.fn(), eliminar: vi.fn() } as unknown as ITipoStandImagenRepository;
}
const catalogo = catalogoMock();

describe("GessApplicationService.listar (RF-09)", () => {
  it("resuelve los bloques del plano en el servidor cuando se filtra por planoCodigo", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([stand()]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(new Map());
    const plano = {
      detallePorCodigo: vi.fn().mockResolvedValue({
        bloques: [{ bloqueId: "BLOQUE-340" }, { bloqueId: "BLOQUE-341" }],
      }),
    } as unknown as IPlanoRepository;
    const svc = new GessApplicationService(repo, api, plano, catalogo);

    await svc.listar("ev1", { page: 1, perPage: 10, planoCodigo: "pab-22937" });

    expect(repo.findAllPaginated).toHaveBeenCalledWith(
      "ev1",
      expect.objectContaining({ planoCodigo: "pab-22937", bloqueIds: ["BLOQUE-340", "BLOQUE-341"] }),
    );
  });

  it("con conSolicitudes agrega los codigos cortos de las solicitudes vigentes de cada stand", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([stand(), stand({ id: "g2", standCode: "A-02", empresa: "X" })]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(new Map());
    vi.mocked(repo.solicitudesActivasPorStands).mockResolvedValue(
      new Map([["g1", ["e731b1a3-14b2-4609-91fc-1f1d27bb4d13", "7168c784-0000-4000-8000-000000000000"]]]),
    );
    const svc = new GessApplicationService(repo, api, planoRepo, catalogo);

    const r = await svc.listar("ev1", { page: 1, perPage: 10, conSolicitudes: true });

    expect(repo.findAllPaginated).toHaveBeenCalledWith("ev1", expect.not.objectContaining({ conSolicitudes: true }));
    expect(r.data[0]?.solicitudCodigos).toEqual(["E731B1A3", "7168C784"]);
    expect(r.data[1]?.solicitudCodigos).toEqual([]);
  });

  it("con conSolicitudes agrega la etapa de seguimiento de cada solicitud del stand", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([stand()]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(new Map());
    vi.mocked(repo.solicitudesActivasPorStands).mockResolvedValue(new Map([["g1", ["s-pagada", "s-facturacion"]]]));
    const fila = (id: string, extra: Record<string, unknown>) =>
      ({ id, estadoSolicitud: ESTADOS_SOLICITUD.EN_PROCESO, tieneFacturacion: false, revisiones: [], ...extra }) as unknown as SolicitudRow;
    const solicitudesRepo = {
      listarPorIds: vi.fn().mockResolvedValue([
        fila("s-facturacion", { tieneFacturacion: true }),
        fila("s-pagada", { estadoPago: ESTADOS_PAGO_SOLICITUD.PAGADO }),
      ]),
    };
    const svc = new GessApplicationService(repo, api, planoRepo, catalogo, undefined, solicitudesRepo);

    const r = await svc.listar("ev1", { page: 1, perPage: 10, conSolicitudes: true });

    expect(solicitudesRepo.listarPorIds).toHaveBeenCalledWith(["s-pagada", "s-facturacion"]);
    expect(r.data[0]?.solicitudEtapas).toEqual([ETAPAS_SEGUIMIENTO_SOLICITUD.PAGADA, ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION]);
  });

  it("sin conSolicitudes no consulta solicitudes por stand", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([stand()]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(new Map());
    const svc = new GessApplicationService(repo, api, planoRepo, catalogo);

    const r = await svc.listar("ev1", { page: 1, perPage: 10 });

    expect(repo.solicitudesActivasPorStands).not.toHaveBeenCalled();
    expect(r.data[0]?.solicitudCodigos).toBeUndefined();
  });

  it("completa la razon social de los stands reservados desde empresa de la cuenta", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([stand()]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(
      new Map([["g1", { razonSocial: "Minera Cordillera S.A.C.", logoUrl: null }]]),
    );
    const svc = new GessApplicationService(repo, api, planoRepo, catalogo);

    const r = await svc.listar("ev1", { page: 1, perPage: 10 });

    expect(repo.datosEmpresaPorStands).toHaveBeenCalledWith(["g1"]);
    expect(r.data[0]?.empresa).toBe("Minera Cordillera S.A.C.");
  });

  it("incluye el logo (usuario o empresa) del stand reservado", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([stand()]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(
      new Map([["g1", { razonSocial: "Gloria S.A.", logoUrl: "/uploads/logo-gloria.png" }]]),
    );
    const svc = new GessApplicationService(repo, api, planoRepo, catalogo);

    const r = await svc.listar("ev1", { page: 1, perPage: 10 });

    expect(r.data[0]?.empresaLogo).toBe("/uploads/logo-gloria.png");
  });

  it("no consulta datos de reserva si todos los stands ya tienen empresa", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([stand({ empresa: "Otra S.A.C." })]));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogo);

    const r = await svc.listar("ev1", { page: 1, perPage: 10 });

    expect(repo.datosEmpresaPorStands).not.toHaveBeenCalled();
    expect(r.data[0]?.empresa).toBe("Otra S.A.C.");
  });

  it("mantiene empresa null cuando no hay reserva local asociada", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([stand({ estado: "disponible" })]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(new Map());
    const svc = new GessApplicationService(repo, api, planoRepo, catalogo);

    const r = await svc.listar("ev1", { page: 1, perPage: 10 });

    expect(r.data[0]?.empresa).toBeNull();
  });

  it("solo consulta por los stands sin empresa", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([
      stand({ id: "g1", empresa: "Ya tiene" }),
      stand({ id: "g2" }),
    ]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(
      new Map([["g2", { razonSocial: "Nueva S.A.C.", logoUrl: null }]]),
    );
    const svc = new GessApplicationService(repo, api, planoRepo, catalogo);

    const r = await svc.listar("ev1", { page: 1, perPage: 10 });

    expect(repo.datosEmpresaPorStands).toHaveBeenCalledWith(["g2"]);
    expect(r.data[0]?.empresa).toBe("Ya tiene");
    expect(r.data[1]?.empresa).toBe("Nueva S.A.C.");
  });

  it("agrega la imagen referencial del tipo (RF-08) resolviendo alias", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([
      stand({ tipoStand: "ISLA" }),
      stand({ id: "g2", tipoStand: "ESTANDAR_02" }),
    ]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(new Map());
    const catalog = catalogoMock([
      { tipo: "ISLAS", imagenUrl: "/uploads/isla.png" },
      { tipo: "ESTANDAR_02", imagenUrl: "/uploads/estandar2.png" },
    ]);
    const svc = new GessApplicationService(repo, api, planoRepo, catalog);

    const r = await svc.listar("ev1", { page: 1, perPage: 10 });

    expect(r.data[0]?.tipoImagen).toBe("/uploads/isla.png");
    expect(r.data[1]?.tipoImagen).toBe("/uploads/estandar2.png");
  });

  it("deja tipoImagen null si el tipo no tiene imagen en el catalogo", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findAllPaginated).mockResolvedValue(pagina([stand({ tipoStand: "ALAMEDA" })]));
    vi.mocked(repo.datosEmpresaPorStands).mockResolvedValue(new Map());
    const catalog = catalogoMock([{ tipo: "ISLAS", imagenUrl: "/uploads/isla.png" }]);
    const svc = new GessApplicationService(repo, api, planoRepo, catalog);

    const r = await svc.listar("ev1", { page: 1, perPage: 10 });

    expect(r.data[0]?.tipoImagen).toBeNull();
  });
});

describe("GessApplicationService.sync (API real liststand)", () => {
  it("mapea precio, moneda, area, pabellon y estado del API", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findByStandApiId).mockResolvedValue(null);
    const apiListstand = {
      fetchStands: vi.fn().mockResolvedValue([
        { stand: "04", pabellon: "PABELLÓN 1", tipo: "ESQUINERO 16MT2", area: "16.00", precio: "15000.00", estado: "LIBRE", moneda: "USD" },
        { stand: "M-01", pabellon: "IPD EXTERIOR", tipo: "MAQUINARIA 100 MT2", area: "100.00", precio: "58200.00", estado: "RESERVADO", moneda: "USD" },
      ]),
    } as unknown as IPlanogessClient;
    const svc = new GessApplicationService(repo, apiListstand, planoRepo, catalogoMock());

    const r = await svc.sync("ev1", 2, 19);

    expect(r).toEqual({ creados: 2, actualizados: 0, total: 2 });
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      eventoId: "ev1",
      standApiId: "04",
      standCode: "04",
      tipoStand: "ESQUINERO 16MT2",
      medidas: "15000.00 USD",
      estado: "disponible",
      pabellon: "PABELLÓN 1",
    }));
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({
      standApiId: "M-01",
      medidas: "58200.00 USD",
      estado: "reservado",
      pabellon: "IPD EXTERIOR",
    }));
  });

  it("actualiza el stand existente sin duplicarlo", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findByStandApiId).mockResolvedValue(stand({ id: "g9", standApiId: "04", estado: "disponible" }));
    const apiListstand = {
      fetchStands: vi.fn().mockResolvedValue([
        { stand: "04", pabellon: "PABELLÓN 1", tipo: "ESQUINERO 16MT2", area: "16.00", precio: "16000.00", estado: "LIBRE", moneda: "USD" },
      ]),
    } as unknown as IPlanogessClient;
    const svc = new GessApplicationService(repo, apiListstand, planoRepo, catalogoMock());

    const r = await svc.sync("ev1", 2, 19);

    expect(r).toEqual({ creados: 0, actualizados: 1, total: 1 });
    expect(repo.update).toHaveBeenCalledWith("g9", expect.objectContaining({ medidas: "16000.00 USD", estado: "disponible" }));
    expect(repo.create).not.toHaveBeenCalled();
  });

  it("en re-importacion no pisa estado local ni empresa si el API dice LIBRE sin empresa", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findByStandApiId).mockResolvedValue(
      stand({ id: "g9", standApiId: "04", estado: "en_evaluacion", empresa: "Minera X S.A.C." }),
    );
    const apiListstand = {
      fetchStands: vi.fn().mockResolvedValue([
        { stand: "04", pabellon: "PABELLÓN 1", tipo: "ESQUINERO 16MT2", area: "16.00", precio: "16000.00", estado: "LIBRE", moneda: "USD" },
      ]),
    } as unknown as IPlanogessClient;
    const svc = new GessApplicationService(repo, apiListstand, planoRepo, catalogoMock());

    const r = await svc.sync("ev1", 2, 19);

    expect(r).toEqual({ creados: 0, actualizados: 1, total: 1 });
    const data = vi.mocked(repo.update).mock.calls[0]?.[1] as Record<string, unknown>;
    expect(data).not.toHaveProperty("estado");
    expect(data).not.toHaveProperty("empresa");
    expect(data).toEqual(expect.objectContaining({ medidas: "16000.00 USD", pabellon: "PABELLÓN 1" }));
    expect(repo.create).not.toHaveBeenCalled();
  });

  it("libera un reservado local sin solicitud activa si el API lo reporta libre", async () => {
    const repo = mockRepo();
    const local = stand({ id: "g9", standApiId: "103", estado: "reservado" });
    vi.mocked(repo.findByEvento).mockResolvedValue([local]);
    vi.mocked(repo.standsConSolicitudActiva).mockResolvedValue(new Set());
    const apiListstand = {
      fetchStands: vi.fn().mockResolvedValue([
        { stand: "103", pabellon: "PABELLON 1", tipo: "PREFERENCIAL", area: "16.00", precio: "9240.00", estado: "LIBRE", moneda: "USD" },
      ]),
    } as unknown as IPlanogessClient;
    const svc = new GessApplicationService(repo, apiListstand, planoRepo, catalogoMock());

    await svc.sync("ev1", 2, 19);

    expect(repo.standsConSolicitudActiva).toHaveBeenCalledWith(["g9"]);
    expect(repo.update).toHaveBeenCalledWith("g9", expect.objectContaining({ estado: "disponible" }));
    expect(repo.registrarHistorialEstado).toHaveBeenCalledWith(expect.objectContaining({
      eventoId: "ev1",
      gessStandId: "g9",
      standCode: "103",
      estadoAnterior: "reservado",
      estadoNuevo: "disponible",
      origen: GESS_ESTADO_HISTORIAL_ORIGENES.SYNC,
      syncBatchId: expect.any(String),
      actorEmail: null,
    }));
  });

  it("conserva un reservado local con solicitud activa si el API lo reporta libre", async () => {
    const repo = mockRepo();
    const local = stand({ id: "g9", standApiId: "104", estado: "reservado" });
    vi.mocked(repo.findByEvento).mockResolvedValue([local]);
    vi.mocked(repo.standsConSolicitudActiva).mockResolvedValue(new Set(["g9"]));
    const apiListstand = {
      fetchStands: vi.fn().mockResolvedValue([
        { stand: "104", pabellon: "PABELLON 1", tipo: "PREFERENCIAL", area: "16.00", precio: "9240.00", estado: "LIBRE", moneda: "USD" },
      ]),
    } as unknown as IPlanogessClient;
    const svc = new GessApplicationService(repo, apiListstand, planoRepo, catalogoMock());

    await svc.sync("ev1", 2, 19);

    expect(repo.standsConSolicitudActiva).toHaveBeenCalledWith(["g9"]);
    const data = vi.mocked(repo.update).mock.calls[0]?.[1] as Record<string, unknown>;
    expect(data.estado).toBeUndefined();
    expect(repo.registrarHistorialEstado).not.toHaveBeenCalled();
  });

  it("restaura reservado local con solicitud activa aunque la BD este disponible", async () => {
    const repo = mockRepo();
    const local = stand({ id: "g9", standApiId: "103", estado: "disponible" });
    vi.mocked(repo.findByEvento).mockResolvedValue([local]);
    vi.mocked(repo.standsConSolicitudActiva).mockResolvedValue(new Set(["g9"]));
    const apiListstand = {
      fetchStands: vi.fn().mockResolvedValue([
        { stand: "103", pabellon: "PABELLON 1", tipo: "PREFERENCIAL", area: "16.00", precio: "9240.00", estado: "LIBRE", moneda: "USD" },
      ]),
    } as unknown as IPlanogessClient;
    const svc = new GessApplicationService(repo, apiListstand, planoRepo, catalogoMock());

    await svc.sync("ev1", 2, 19);

    expect(repo.update).toHaveBeenCalledWith("g9", expect.objectContaining({ estado: "reservado" }));
    expect(repo.registrarHistorialEstado).toHaveBeenCalledWith(expect.objectContaining({
      estadoAnterior: "disponible",
      estadoNuevo: "reservado",
    }));
  });

  it("aplica RESERVADO del API aunque el local siga en evaluacion", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findByStandApiId).mockResolvedValue(stand({ id: "g9", standApiId: "04", estado: "en_evaluacion" }));
    const apiListstand = {
      fetchStands: vi.fn().mockResolvedValue([
        { stand: "04", pabellon: "PABELLÓN 1", tipo: "ESQUINERO 16MT2", area: "16.00", precio: "16000.00", estado: "RESERVADO", moneda: "USD" },
      ]),
    } as unknown as IPlanogessClient;
    const svc = new GessApplicationService(repo, apiListstand, planoRepo, catalogoMock());

    await svc.sync("ev1", 2, 19);

    expect(repo.update).toHaveBeenCalledWith("g9", expect.objectContaining({ estado: "reservado" }));
  });

  it("no pisa estado ni empresa de un stand pre_reservado en la re-importacion", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findByStandApiId).mockResolvedValue(stand({ id: "g10", standApiId: "05", estado: "pre_reservado", empresa: "GLORIA S.A." }));
    const apiListstand = {
      fetchStands: vi.fn().mockResolvedValue([
        { stand: "05", pabellon: "PABELLON 1", tipo: "ESQUINERO", area: "16.00", precio: "16000.00", estado: "LIBRE", moneda: "USD", empresa: "OTRA S.A." },
      ]),
    } as unknown as IPlanogessClient;
    const svc = new GessApplicationService(repo, apiListstand, planoRepo, catalogoMock());

    await svc.sync("ev1", 2, 19);

    const data = vi.mocked(repo.update).mock.calls[0]?.[1] as Record<string, unknown>;
    expect(data.estado).toBeUndefined();
    expect(data.empresa).toBeUndefined();
  });
});

describe("GessApplicationService pre-reservas", () => {
  it("pre-reserva stands disponibles con snapshot de empresa (todo o nada)", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById)
      .mockResolvedValueOnce(stand({ id: "g1", estado: "disponible" }))
      .mockResolvedValueOnce(stand({ id: "g2", standCode: "B-02", estado: "disponible" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    const r = await svc.preReservar(["g1", "g2"], { razonSocial: "GLORIA S.A.", ruc: "20100190797", sie: "E0000003804", logoUrl: "/uploads/gloria.png" }, "acuerdo comercial", "admin@iimp.org.pe");

    expect(r.preReservados).toBe(2);
    expect(repo.update).toHaveBeenCalledWith("g1", expect.objectContaining({
      estado: "pre_reservado",
      empresa: "GLORIA S.A.",
      preReservaRuc: "20100190797",
      preReservaSie: "E0000003804",
      preReservaLogoUrl: "/uploads/gloria.png",
      preReservaNota: "acuerdo comercial",
      preReservaPor: "admin@iimp.org.pe",
    }));
    expect(repo.update).toHaveBeenCalledTimes(2);
  });

  it("rechaza el lote completo si algun stand no esta disponible y no actualiza ninguno", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById)
      .mockResolvedValueOnce(stand({ id: "g1", estado: "disponible" }))
      .mockResolvedValueOnce(stand({ id: "g2", standCode: "B-02", estado: "reservado" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    await expect(svc.preReservar(["g1", "g2"], { razonSocial: "GLORIA S.A.", ruc: null, sie: null, logoUrl: null }, null, "admin"))
      .rejects.toMatchObject({ status: 409 });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it("rechaza pre-reservar un stand sin bloque 3D", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ id: "g1", estado: "disponible", bloqueId: null }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    await expect(svc.preReservar(["g1"], { razonSocial: "GLORIA S.A.", ruc: null, sie: null, logoUrl: null }, null, "admin"))
      .rejects.toMatchObject({ status: 409 });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it("rechaza pre-reservar un stand con precio comercial 0.00", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ id: "g1", estado: "disponible", medidas: "0.00 USD" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    await expect(svc.preReservar(["g1"], { razonSocial: "GLORIA S.A.", ruc: null, sie: null, logoUrl: null }, null, "admin"))
      .rejects.toMatchObject({ status: 409 });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it("exige razon social", async () => {
    const repo = mockRepo();
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());
    await expect(svc.preReservar(["g1"], { razonSocial: "  ", ruc: null, sie: null, logoUrl: null }, null, "admin"))
      .rejects.toMatchObject({ status: 400 });
  });

  it("pre-reserva por titulo libre cuando no hay empresa", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ id: "g1", estado: "disponible" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    const r = await svc.preReservar(["g1"], { titulo: "Reservado para auspicios" }, null, "admin@iimp.org.pe");

    expect(r.preReservados).toBe(1);
    expect(repo.update).toHaveBeenCalledWith("g1", expect.objectContaining({
      estado: "pre_reservado",
      /* La etiqueta visible (hover del plano) es el titulo. */
      empresa: "Reservado para auspicios",
      preReservaRazonSocial: null,
      preReservaTitulo: "Reservado para auspicios",
      preReservaRuc: null,
      preReservaSie: null,
    }));
  });

  it("cambia de empresa a titulo al editar la pre-reserva", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ id: "g1", estado: "pre_reservado", empresa: "GLORIA S.A." }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    await svc.actualizarPreReserva("g1", { razonSocial: null, titulo: "Bloqueo interno", ruc: null, sie: null, logoUrl: null, nota: null });

    expect(repo.update).toHaveBeenCalledWith("g1", expect.objectContaining({
      empresa: "Bloqueo interno",
      preReservaRazonSocial: null,
      preReservaTitulo: "Bloqueo interno",
      preReservaRuc: null,
      preReservaSie: null,
    }));
  });

  it("no edita sin empresa ni titulo", async () => {
    const repo = mockRepo();
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());
    await expect(svc.actualizarPreReserva("g1", { razonSocial: " ", titulo: "", ruc: null, sie: null, logoUrl: null, nota: null }))
      .rejects.toMatchObject({ status: 400 });
    expect(repo.findById).not.toHaveBeenCalled();
  });

  it("libera solo pre-reservas y limpia el snapshot", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ id: "g1", estado: "pre_reservado", empresa: "GLORIA S.A." }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    const r = await svc.liberarPreReserva(["g1"]);

    expect(r.liberados).toBe(1);
    expect(repo.update).toHaveBeenCalledWith("g1", expect.objectContaining({
      estado: "disponible",
      empresa: null,
      preReservaRazonSocial: null,
      preReservaRuc: null,
      preReservaSie: null,
      preReservaLogoUrl: null,
      preReservaNota: null,
      preReservaPor: null,
      preReservaAt: null,
    }));
  });

  it("no libera stands que no estan pre-reservados", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ id: "g1", estado: "reservado" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    await expect(svc.liberarPreReserva(["g1"])).rejects.toMatchObject({ status: 409 });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it("edita empresa, logo y nota de una pre-reserva vigente", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ id: "g1", estado: "pre_reservado" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    const r = await svc.actualizarPreReserva("g1", {
      razonSocial: "NUEVA EMPRESA S.A.", ruc: "20123456789", sie: "E0000009999", logoUrl: "/uploads/nuevo.png", nota: "nota editada",
    });

    expect(r.actualizado).toBe(true);
    expect(repo.update).toHaveBeenCalledWith("g1", expect.objectContaining({
      empresa: "NUEVA EMPRESA S.A.",
      preReservaLogoUrl: "/uploads/nuevo.png",
      preReservaNota: "nota editada",
    }));
  });

  it("no edita una pre-reserva inexistente o no vigente", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(null);
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    await expect(svc.actualizarPreReserva("g1", { razonSocial: "X", ruc: null, sie: null, logoUrl: null, nota: null }))
      .rejects.toMatchObject({ status: 404 });

    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ id: "g2", estado: "disponible" }));
    await expect(svc.actualizarPreReserva("g2", { razonSocial: "X", ruc: null, sie: null, logoUrl: null, nota: null }))
      .rejects.toMatchObject({ status: 409 });
  });
});

describe("GessApplicationService.vincular (bloque unico por evento)", () => {
  it("mapea el conflicto unico (bloque ya vinculado) a un error claro", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ medidas: "7440.00 USD" }));
    vi.mocked(repo.update).mockRejectedValueOnce(Object.assign(new Error("Unique constraint failed"), { code: "P2002" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    await expect(svc.vincular("g1", "E-102")).rejects.toThrow(/ya esta vinculado a otro stand/);
  });

  it("vincula sin error cuando no hay conflicto", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ medidas: "7440.00 USD" }));
    vi.mocked(repo.update).mockResolvedValueOnce(stand({ bloqueId: "E-102" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    const r = await svc.vincular("g1", "E-102");
    expect(r.bloqueId).toBe("E-102");
  });

  it("no vincula un stand con precio comercial 0.00", async () => {
    const repo = mockRepo();
    vi.mocked(repo.findById).mockResolvedValueOnce(stand({ medidas: "0.00 USD" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    await expect(svc.vincular("g1", "E-102")).rejects.toMatchObject({ status: 409 });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it("permite desvincular un stand sin validar precio", async () => {
    const repo = mockRepo();
    vi.mocked(repo.update).mockResolvedValueOnce(stand({ bloqueId: null, medidas: "0.00 USD" }));
    const svc = new GessApplicationService(repo, api, planoRepo, catalogoMock());

    await expect(svc.vincular("g1", null)).resolves.toMatchObject({ bloqueId: null });
    expect(repo.findById).not.toHaveBeenCalled();
  });
});
