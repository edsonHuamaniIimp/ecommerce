import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SolicitudRow } from "@/domain/models/entities";
import {
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_PAGO_SOLICITUD,
  ESTADOS_SOLICITUD,
  ORIGENES_DOCUMENTO,
  PERMISSIONS,
  RESULTADOS_APROBACION,
  REVISION_AREAS,
  TIPOS_DOCUMENTO_SOLICITUD,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { EditarCuotasSolicitudApplicationService } from "../editar-cuotas-solicitud-service";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400) {
      super(message);
    }
  },
}));

const ID = "11111111-1111-4111-8111-111111111111";
const HOY = "2026-12-21";
const ADMIN = { sub: "admin", email: "admin@iimp.org.pe", permisos: [PERMISSIONS.ADMIN_FULL] };
const ASOCIADO = { sub: "aso", email: "aso@iimp.org.pe", permisos: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO] };
const CONTRATO = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, userId: null, origen: ORIGENES_DOCUMENTO.GENERADO, estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO };
const FIRMADO = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO, userId: "cliente", estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO };

const PLAN = {
  modalidad: "cuotas",
  moneda: "USD",
  total: 1000,
  cuotas: [
    { numero: 1, porcentaje: 50, monto: 500, fechaVencimiento: "2027-01-15" },
    { numero: 2, porcentaje: 50, monto: 500, fechaVencimiento: "2027-03-15" },
  ],
};

function build(cambios: Record<string, unknown> = {}, resultado: Record<string, unknown> = {}) {
  const detalle = {
    id: ID,
    tipo: null,
    flgActivo: true,
    userId: "cliente",
    standCode: "A-1",
    standCodes: ["A-1"],
    moneda: "USD",
    estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
    estadoPago: null,
    tieneFacturacion: false,
    revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.PENDIENTE }],
    sgcEstadoEnvio: null,
    sgcLifecycleStatus: null,
    sgcDocumentosEnviados: false,
    docsAdjuntos: [CONTRATO, FIRMADO],
    planCuotas: PLAN,
    ...cambios,
  } as unknown as SolicitudRow;
  const repo = {
    detalle: vi.fn(async (): Promise<SolicitudRow | null> => detalle),
    versionesCuotas: vi.fn(async () => []),
    cronogramaFacturacion: vi.fn(async (): Promise<unknown> => null),
    aplicarEdicionCuotas: vi.fn(async () => ({
      versionVigente: 2,
      firmasReemplazadas: 1,
      firmaHabilitada: true,
      facturacionActualizada: false,
      ...resultado,
    })),
    crearAlertaReserva: vi.fn(async () => undefined),
  };
  const contratos = {
    prepararCambioCuotas: vi.fn(async (input: { cuotas: Array<{ porcentaje: number; fechaVencimiento: string }>; conContrato: boolean }) => ({
      plan: {
        ...PLAN,
        modalidad: "personalizado",
        cuotas: input.cuotas.map((c, i) => ({ numero: i + 1, porcentaje: c.porcentaje, monto: c.porcentaje * 10, fechaVencimiento: c.fechaVencimiento })),
      },
      contrato: input.conContrato ? { url: "/uploads/nuevo.pdf", nombre: "Contrato nuevo.pdf" } : null,
    })),
  };
  const svc = new EditarCuotasSolicitudApplicationService(repo as never, contratos as never);
  return { svc, repo, contratos };
}

const TRES = [
  { numero: 1, monto: 300, fechaVencimiento: "2027-01-15" },
  { numero: 2, monto: 300, fechaVencimiento: "2027-02-15" },
  { numero: 3, monto: 400, fechaVencimiento: "2027-04-15" },
];
const body = (cuotas = TRES, motivo = "La empresa pidió 3 cuotas") => ({ solicitudId: ID, cuotas, motivo });

beforeEach(() => {
  vi.spyOn(dateUtils, "todayLimaInputValue").mockReturnValue(HOY);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("EditarCuotasSolicitudApplicationService.aplicar", () => {
  it("regenera el contrato con las cuotas nuevas y guarda todo junto", async () => {
    const { svc, repo, contratos } = build();

    const resultado = await svc.aplicar(body(), ASOCIADO);

    expect(contratos.prepararCambioCuotas).toHaveBeenCalledWith(
      expect.objectContaining({
        solicitudId: ID,
        totalVigente: 1000,
        conContrato: true,
        userPermissions: ASOCIADO.permisos,
        cuotas: [
          { porcentaje: 30, fechaVencimiento: "2027-01-15" },
          { porcentaje: 30, fechaVencimiento: "2027-02-15" },
          { porcentaje: 40, fechaVencimiento: "2027-04-15" },
        ],
      }),
    );
    expect(repo.aplicarEdicionCuotas).toHaveBeenCalledWith(
      ID,
      expect.objectContaining({
        anteriores: PLAN.cuotas.map(({ numero, monto, fechaVencimiento }) => ({ numero, monto, fechaVencimiento })),
        nuevas: TRES,
        contrato: { url: "/uploads/nuevo.pdf", nombre: "Contrato nuevo.pdf" },
        motivo: "La empresa pidió 3 cuotas",
        actor: "aso@iimp.org.pe",
      }),
    );
    expect(resultado).toMatchObject({ versionVigente: 2, contratoRegenerado: true, requiereNuevaFirma: true });
    expect(resultado.cambios).toContain("Cuota 3: nueva por 400.00 al 2027-04-15");
  });

  it("avisa al cliente en la campana cuando puede firmar el contrato nuevo", async () => {
    const { svc, repo } = build();
    await svc.aplicar(body(), ADMIN);
    expect(repo.crearAlertaReserva).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "cliente", solicitudId: ID, clave: "contrato-cuotas-actualizadas", datos: { stands: "A-1" } }),
    );
  });

  it("no avisa si la firma aun no esta habilitada", async () => {
    const { svc, repo } = build({ docsAdjuntos: [CONTRATO] }, { firmasReemplazadas: 0, firmaHabilitada: false });
    const resultado = await svc.aplicar(body(), ADMIN);
    expect(resultado.requiereNuevaFirma).toBe(false);
    expect(repo.crearAlertaReserva).not.toHaveBeenCalled();
  });

  it("sin contrato solo guarda el cronograma", async () => {
    const { svc, repo, contratos } = build({ docsAdjuntos: [] }, { firmasReemplazadas: 0 });
    const resultado = await svc.aplicar(body(), ADMIN);
    expect(contratos.prepararCambioCuotas).toHaveBeenCalledWith(expect.objectContaining({ conContrato: false }));
    expect(repo.aplicarEdicionCuotas).toHaveBeenCalledWith(ID, expect.objectContaining({ contrato: null }));
    expect(resultado.contratoRegenerado).toBe(false);
    expect(repo.crearAlertaReserva).not.toHaveBeenCalled();
  });

  it("si la generacion del contrato falla no guarda nada", async () => {
    const { svc, repo, contratos } = build();
    contratos.prepararCambioCuotas.mockRejectedValueOnce(new Error("fallo de plantilla"));
    await expect(svc.aplicar(body(), ADMIN)).rejects.toThrow("fallo de plantilla");
    expect(repo.aplicarEdicionCuotas).not.toHaveBeenCalled();
    expect(repo.crearAlertaReserva).not.toHaveBeenCalled();
  });

  it.each([
    ["aprobada por el Asociado", { revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO }] }, "aprobada por el Asociado"],
    ["en el SGC", { sgcEstadoEnvio: "creado" }, "ya está en el SGC"],
    ["en Facturacion sin saber sus movimientos", { tieneFacturacion: true }, "movimientos en Facturación"],
    ["en Facturacion con movimientos", { tieneFacturacion: true, facturacionConMovimiento: true }, "movimientos en Facturación"],
    [
      "en Facturacion y pagada",
      { tieneFacturacion: true, facturacionConMovimiento: false, estadoPago: ESTADOS_PAGO_SOLICITUD.PAGADO },
      "movimientos en Facturación",
    ],
    ["administrativa", { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA }, "Editar reserva"],
  ])("%s: 409 y no toca nada", async (_caso, cambios, mensaje) => {
    const { svc, repo, contratos } = build(cambios);
    await expect(svc.aplicar(body(), ADMIN)).rejects.toMatchObject({ status: 409, message: expect.stringContaining(mensaje) });
    expect(contratos.prepararCambioCuotas).not.toHaveBeenCalled();
    expect(repo.aplicarEdicionCuotas).not.toHaveBeenCalled();
  });

  it.each([
    ["no suma el total", [{ numero: 1, monto: 900, fechaVencimiento: "2027-01-15" }], "deben sumar el total"],
    ["fecha nueva pasada", [{ numero: 1, monto: 1000, fechaVencimiento: "2026-12-01" }], "no puede vencer antes de hoy"],
    [
      "porcentaje con decimales",
      [{ numero: 1, monto: 333.3, fechaVencimiento: "2027-01-15" }, { numero: 2, monto: 666.7, fechaVencimiento: "2027-03-15" }],
      "porcentaje entero",
    ],
    ["sin cambios", PLAN.cuotas.map(({ numero, monto, fechaVencimiento }) => ({ numero, monto, fechaVencimiento })), "No hay cambios"],
  ])("%s: 400", async (_caso, cuotas, mensaje) => {
    const { svc, repo } = build();
    await expect(svc.aplicar(body(cuotas), ADMIN)).rejects.toMatchObject({ status: 400, message: expect.stringContaining(mensaje) });
    expect(repo.aplicarEdicionCuotas).not.toHaveBeenCalled();
  });

  it("pabellon en Facturacion sin movimientos: pasa el monto exacto al contrato", async () => {
    const plan = {
      ...PLAN,
      total: 38183.86,
      cuotas: [
        { numero: 1, porcentaje: 66.19, monto: 25273.9, fechaVencimiento: "2026-12-24" },
        { numero: 2, porcentaje: 33.81, monto: 12909.96, fechaVencimiento: "2027-07-15" },
      ],
    };
    const { svc, repo, contratos } = build({
      tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA,
      tieneFacturacion: true,
      facturacionConMovimiento: false,
      estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO,
      revisiones: [],
      docsAdjuntos: [CONTRATO],
      userId: null,
      planCuotas: plan,
    });
    repo.cronogramaFacturacion.mockResolvedValue({ total: 38183.86, cuotas: plan.cuotas.map(({ numero, monto, fechaVencimiento }) => ({ numero, monto, fechaVencimiento })) });

    const edicion = await svc.obtener(ID, ADMIN);
    expect(edicion).toMatchObject({ editable: true, porcentajeEntero: false, sieExigePorcentajeEntero: true, actualizaFacturacion: true });

    await svc.aplicar(
      body([{ numero: 1, monto: 22745.69, fechaVencimiento: "2026-12-24" }, { numero: 2, monto: 15438.17, fechaVencimiento: "2027-07-15" }]),
      ADMIN,
    );
    expect(contratos.prepararCambioCuotas).toHaveBeenCalledWith(
      expect.objectContaining({
        totalVigente: 38183.86,
        conContrato: true,
        cuotas: [
          { porcentaje: 59.57, fechaVencimiento: "2026-12-24", montoConIgv: 22745.69 },
          { porcentaje: 40.43, fechaVencimiento: "2027-07-15", montoConIgv: 15438.17 },
        ],
      }),
    );
    expect(repo.aplicarEdicionCuotas).toHaveBeenCalledTimes(1);
  });

  it("exige motivo", async () => {
    const { svc } = build();
    await expect(svc.aplicar(body(TRES, "  no "), ADMIN)).rejects.toMatchObject({ status: 400 });
  });

  it("sin permiso de administrador o Asociado: 403", async () => {
    const { svc, repo } = build();
    const legal = { sub: "l", email: null, permisos: [PERMISSIONS.SOLICITUDES_REVIEW_LEGAL] };
    await expect(svc.aplicar(body(), legal)).rejects.toMatchObject({ status: 403 });
    await expect(svc.obtener(ID, legal)).rejects.toMatchObject({ status: 403 });
    expect(repo.detalle).not.toHaveBeenCalled();
  });
});

describe("EditarCuotasSolicitudApplicationService.obtener", () => {
  it("devuelve el cronograma, el historial y el efecto en el contrato", async () => {
    const { svc, repo } = build();
    repo.versionesCuotas.mockResolvedValueOnce([
      { id: "v1", version: 1, cuotasAnteriores: [{ numero: 1, monto: 1000, fechaVencimiento: "2027-01-15" }], cuotasNuevas: [{ numero: 1, monto: 1000, fechaVencimiento: "2027-02-15" }], total: 1000, motivo: "m", createdBy: "x", createdAt: "2026-12-20T00:00:00.000Z" },
    ] as never);

    const r = await svc.obtener(ID, ADMIN);

    expect(r).toMatchObject({
      solicitudId: ID,
      moneda: "USD",
      total: 1000,
      versionVigente: 2,
      editable: true,
      motivoNoEditable: null,
      porcentajeEntero: true,
      contrato: { regenera: true, firmado: true, subidoComoArchivo: false },
      actualizaFacturacion: false,
    });
    expect(r.cuotas).toHaveLength(2);
    expect(r.cuotas.every((c) => c.bloqueo === null)).toBe(true);
    expect(r.versiones[0]?.cambios).toEqual(["Cuota 1: vencimiento 2027-01-15 → 2027-02-15"]);
  });

  it("fuera de la ventana responde no editable con el motivo; un plan antiguo sin total suma sus cuotas", async () => {
    const { svc } = build({ tieneFacturacion: true, planCuotas: { ...PLAN, total: undefined } });
    const r = await svc.obtener(ID, ADMIN);
    expect(r.editable).toBe(false);
    expect(r.motivoNoEditable).toContain("movimientos en Facturación");
    expect(r.total).toBe(1000);
  });

  it("404 si la solicitud no existe", async () => {
    const { svc, repo } = build();
    repo.detalle.mockResolvedValueOnce(null);
    await expect(svc.obtener(ID, ADMIN)).rejects.toMatchObject({ status: 404 });
  });
});

describe("EditarCuotasSolicitudApplicationService en Facturacion sin movimientos", () => {
  /** Facturacion anticipada sin facturas ni pagos: una cuota (vencida) de 1000. */
  const EN_FACTURACION = {
    tieneFacturacion: true,
    facturacionConMovimiento: false,
    estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO,
    planCuotas: { ...PLAN, cuotas: [{ numero: 1, porcentaje: 100, monto: 1000, fechaVencimiento: "2026-11-15" }] },
  };
  const CRONOGRAMA = { facturacionId: "fact-1", total: 1000, cuotas: [{ numero: 1, monto: 1000, fechaVencimiento: "2026-11-15" }] };
  const DOS = [
    { numero: 1, monto: 500, fechaVencimiento: "2027-01-15" },
    { numero: 2, monto: 500, fechaVencimiento: "2027-03-15" },
  ];

  it("obtener: editable, parte de las cuotas de Facturacion y avisa que tambien las reemplaza", async () => {
    const { svc, repo } = build(EN_FACTURACION);
    repo.cronogramaFacturacion.mockResolvedValueOnce(CRONOGRAMA);

    const r = await svc.obtener(ID, ADMIN);

    expect(repo.cronogramaFacturacion).toHaveBeenCalledWith(ID);
    expect(r).toMatchObject({ editable: true, motivoNoEditable: null, actualizaFacturacion: true, total: 1000 });
    expect(r.cuotas.map(({ numero, monto, fechaVencimiento }) => ({ numero, monto, fechaVencimiento }))).toEqual(CRONOGRAMA.cuotas);
  });

  it("aplicar: regenera el contrato y guarda con el cronograma de Facturacion como anterior", async () => {
    const { svc, repo, contratos } = build(EN_FACTURACION, { facturacionActualizada: true });
    repo.cronogramaFacturacion.mockResolvedValueOnce(CRONOGRAMA);

    const resultado = await svc.aplicar(body(DOS, "La empresa pidió pagar en dos cuotas"), ADMIN);

    expect(contratos.prepararCambioCuotas).toHaveBeenCalledWith(
      expect.objectContaining({
        totalVigente: 1000,
        cuotas: [
          { porcentaje: 50, fechaVencimiento: "2027-01-15" },
          { porcentaje: 50, fechaVencimiento: "2027-03-15" },
        ],
      }),
    );
    expect(repo.aplicarEdicionCuotas).toHaveBeenCalledWith(ID, expect.objectContaining({ anteriores: CRONOGRAMA.cuotas, nuevas: DOS }));
    expect(resultado).toMatchObject({ contratoRegenerado: true, facturacionActualizada: true });
  });

  it("si el total de Facturacion no coincide con el de la solicitud: 409 y no toca nada", async () => {
    const { svc, repo, contratos } = build(EN_FACTURACION);
    repo.cronogramaFacturacion.mockResolvedValue({ ...CRONOGRAMA, total: 1200 });

    await expect(svc.aplicar(body(DOS), ADMIN)).rejects.toMatchObject({ status: 409, message: expect.stringContaining("no coincide") });
    expect((await svc.obtener(ID, ADMIN)).editable).toBe(false);
    expect(contratos.prepararCambioCuotas).not.toHaveBeenCalled();
    expect(repo.aplicarEdicionCuotas).not.toHaveBeenCalled();
  });

  it("sin cronograma de Facturacion (p. ej. dos activas) parte del plan de la solicitud", async () => {
    const { svc, repo } = build({ ...EN_FACTURACION, planCuotas: PLAN });

    await svc.aplicar(body(), ADMIN);

    expect(repo.aplicarEdicionCuotas).toHaveBeenCalledWith(
      ID,
      expect.objectContaining({ anteriores: PLAN.cuotas.map(({ numero, monto, fechaVencimiento }) => ({ numero, monto, fechaVencimiento })) }),
    );
  });

  it.each([
    ["aprobada por el Asociado", { revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO }] }, "aprobada por el Asociado"],
    ["en el SGC", { sgcEstadoEnvio: "creado" }, "ya está en el SGC"],
  ])("en Facturacion pero %s: 409", async (_caso, cambios, mensaje) => {
    const { svc, repo } = build({ ...EN_FACTURACION, ...cambios });
    repo.cronogramaFacturacion.mockResolvedValueOnce(CRONOGRAMA);
    await expect(svc.aplicar(body(DOS), ADMIN)).rejects.toMatchObject({ status: 409, message: expect.stringContaining(mensaje) });
    expect(repo.aplicarEdicionCuotas).not.toHaveBeenCalled();
  });
});
