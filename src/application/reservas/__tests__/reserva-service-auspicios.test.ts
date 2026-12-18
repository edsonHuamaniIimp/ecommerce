import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/server/email", () => ({
  sendEmail: vi.fn().mockResolvedValue(true),
  enviarEmailPlantilla: vi.fn().mockResolvedValue(true),
}));
vi.mock("@/lib/server/idioma", () => ({
  resolverIdiomaUsuario: vi.fn().mockResolvedValue("es"),
  resolverIdiomaPeticion: vi.fn().mockResolvedValue("es"),
}));

import { ReservaApplicationService } from "../reserva-service";
import type { IGessRepository } from "@/domain/ports/gess-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { IEventoRepository } from "@/domain/ports/evento-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import { TIPOS_CONTRATO, TIPOS_SOLICITUD } from "@/lib/shared/constants";

const AUSPICIO = {
  tipoEvento: 1,
  codigoEvento: 38,
  codAuspicio: 7,
  nombre: "Auspicio Oro",
  tipo: "Evento",
  importe: 1000,
  moneda: "USD" as const,
};
const BASE = {
  eventoId: "evt-1",
  empresaRuc: "20123456789",
  moneda: "USD",
  tipoComprobante: "factura",
  cuotas: [{ porcentaje: 100, fechaVencimiento: "2026-11-15" }],
  actorEmail: "admin@iimp.org.pe",
};
/** Stands y auspicios: cada cuota lleva su monto sin IGV (una sola cuota = todo el neto). */
const cuotaUnica = (montoNeto: number) => [{ porcentaje: 100, fechaVencimiento: "2026-11-15", montoNeto }];

function crearServicio(tipoCambio = 3.75) {
  const stand = {
    id: "g1",
    eventoId: "evt-1",
    standApiId: "g1",
    standCode: "A-1",
    tipoStand: null,
    medidas: "7440.00 USD",
    estado: "pre_reservado",
    empresa: null,
    bloqueId: "B-1",
    email: null,
    userId: null,
    rawData: null,
    preReservaRuc: "20123456789",
    preReservaSie: null,
    preReservaRazonSocial: "Empresa de Prueba S.A.C.",
  };
  const gessRepo = {
    findById: vi.fn(async (id: string) => (id === stand.id ? stand : null)),
    update: vi.fn(async () => ({})),
  } as unknown as IGessRepository;
  const solicitudesRepo = {
    crearSolicitud: vi.fn(async () => "sol-1"),
    marcarOrdenPago: vi.fn(async () => undefined),
    guardarPlanCuotas: vi.fn(async () => undefined),
    guardarAuspicios: vi.fn(async () => undefined),
    crearAlertaRevision: vi.fn(async () => undefined),
    crearAlertaReserva: vi.fn(async () => undefined),
    habilitarContrato: vi.fn(async () => undefined),
  } as unknown as ISolicitudesRepository;
  const authRepo = {
    findPerfilByEmail: vi.fn(async () => ({ empresa: { ruc: "20123456789", razonSocial: "Empresa de Prueba S.A.C." } })),
    findByEmail: vi.fn(async () => [{ userId: "user-rep" }]),
  } as unknown as IAuthRepository;
  const empresaRepo = {
    findByRuc: vi.fn(async () => ({
      ruc: "20123456789",
      estado: "activa",
      razonSocial: "Empresa de Prueba S.A.C.",
      tipoDocumento: "6",
      tipoComprobante: "01",
      direccionFiscal: "Av. Prueba 123",
      telefono: null,
      emailContacto: "representante@empresa.pe",
      representanteCorreo: "representante@empresa.pe",
      representanteLegalNombre: "Representante Legal",
      representanteLegalDni: "12345678",
      representanteUserId: "user-rep",
    })),
  } as unknown as IEmpresaRepository;
  const eventoRepo = {
    findById: vi.fn(async () => ({ tipoEvento: 1, codigoEvento: 38, tipoCambio })),
  } as unknown as IEventoRepository;
  const contratoService = { generar: vi.fn(async () => ({ docxUrl: "/c.docx", pdfUrl: null, nombre: "c" })) };
  const svc = new ReservaApplicationService(
    gessRepo,
    solicitudesRepo,
    authRepo,
    undefined,
    undefined,
    eventoRepo,
    empresaRepo,
    contratoService as never,
  );
  return { svc, solicitudesRepo, contratoService };
}

describe("ReservaApplicationService - solicitud con auspicios", () => {
  it("crea stands + auspicios con tipo y contrato propios y suma el neto al plan", async () => {
    const { svc, solicitudesRepo, contratoService } = crearServicio();
    const res = await svc.crearAdministrativaConAuspicios({ ...BASE, cuotas: cuotaUnica(8440), standIds: ["g1"], auspicios: [AUSPICIO] });

    expect(res.ok).toBe(true);
    expect(vi.mocked(solicitudesRepo.crearSolicitud).mock.calls[0]?.[6]).toBe(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO);
    expect(vi.mocked(solicitudesRepo.crearSolicitud).mock.calls[0]?.[7]).toBe(TIPOS_CONTRATO.OPERADOR_AUSPICIOS);
    /* Stands y auspicios siguen mostrando las fechas de sus cuotas al cliente. */
    expect(vi.mocked(solicitudesRepo.crearSolicitud).mock.calls[0]?.[8]).toBe(false);
    expect(solicitudesRepo.guardarAuspicios).toHaveBeenCalledWith("sol-1", [
      expect.objectContaining({ codAuspicio: 7, importe: 1000, importeContrato: 1000 }),
    ]);
    expect(solicitudesRepo.guardarPlanCuotas).toHaveBeenCalledWith(
      "sol-1",
      expect.objectContaining({ netoLista: 8440, netoDescontado: 8440 }),
    );
    expect(contratoService.generar).toHaveBeenCalledTimes(1);
    expect(solicitudesRepo.habilitarContrato).toHaveBeenCalledWith("sol-1");
    expect(solicitudesRepo.marcarOrdenPago).toHaveBeenCalledWith("sol-1");
  });

  it("permite una solicitud solo de auspicios, sin stands", async () => {
    const { svc, solicitudesRepo } = crearServicio();
    const res = await svc.crearAdministrativaConAuspicios({ ...BASE, cuotas: cuotaUnica(1000), standIds: [], auspicios: [AUSPICIO] });

    expect(res.ok).toBe(true);
    expect(vi.mocked(solicitudesRepo.crearSolicitud).mock.calls[0]?.[0]).toEqual([]);
    expect(solicitudesRepo.guardarPlanCuotas).toHaveBeenCalledWith("sol-1", expect.objectContaining({ netoLista: 1000 }));
  });

  it("convierte un auspicio en soles a USD con el tipo de cambio del evento", async () => {
    const { svc, solicitudesRepo } = crearServicio();
    await svc.crearAdministrativaConAuspicios({
      ...BASE,
      cuotas: cuotaUnica(1000),
      standIds: [],
      auspicios: [{ ...AUSPICIO, importe: 3750, moneda: "PEN" }],
    });

    expect(solicitudesRepo.guardarAuspicios).toHaveBeenCalledWith("sol-1", [
      expect.objectContaining({ importe: 3750, moneda: "PEN", importeContrato: 1000 }),
    ]);
  });

  it("el descuento global alcanza a los auspicios y el descuento por stand no", async () => {
    const global = crearServicio();
    await global.svc.crearAdministrativaConAuspicios({
      ...BASE,
      cuotas: cuotaUnica(7596),
      standIds: ["g1"],
      auspicios: [AUSPICIO],
      descuentoPorcentaje: 10,
    });
    expect(global.solicitudesRepo.guardarPlanCuotas).toHaveBeenCalledWith(
      "sol-1",
      expect.objectContaining({ netoLista: 8440, netoDescontado: 7596 }),
    );

    const porStand = crearServicio();
    await porStand.svc.crearAdministrativaConAuspicios({
      ...BASE,
      cuotas: cuotaUnica(7696),
      standIds: ["g1"],
      auspicios: [AUSPICIO],
      descuentosPorStand: [{ standId: "g1", tipo: "porcentaje", valor: 10 }],
    });
    expect(porStand.solicitudesRepo.guardarPlanCuotas).toHaveBeenCalledWith(
      "sol-1",
      expect.objectContaining({ netoLista: 8440, netoDescontado: 7696 }),
    );
  });

  it("rechaza solicitud vacia, auspicios repetidos, evento ajeno y descuento por stand sin stands", async () => {
    const { svc, solicitudesRepo } = crearServicio();
    await expect(svc.crearAdministrativaConAuspicios({ ...BASE, standIds: [], auspicios: [] }))
      .rejects.toThrow(/al menos un stand o un auspicio/i);
    await expect(svc.crearAdministrativaConAuspicios({ ...BASE, standIds: [], auspicios: [AUSPICIO, AUSPICIO] }))
      .rejects.toThrow(/repetidos/i);
    await expect(svc.crearAdministrativaConAuspicios({
      ...BASE,
      standIds: [],
      auspicios: [{ ...AUSPICIO, codigoEvento: 99 }],
    })).rejects.toThrow(/no pertenecen al evento/i);
    await expect(svc.crearAdministrativaConAuspicios({
      ...BASE,
      standIds: [],
      auspicios: [AUSPICIO],
      descuentosPorStand: [{ standId: "g1", tipo: "porcentaje", valor: 5 }],
    })).rejects.toThrow(/descuentos por stand/i);
    expect(solicitudesRepo.crearSolicitud).not.toHaveBeenCalled();
  });

  it("cuotas por monto sin IGV: plan con los montos exactos y modo monto; el contrato recibe los mismos montos", async () => {
    const { svc, solicitudesRepo, contratoService } = crearServicio();
    const cuotas = [
      { porcentaje: 47.39, fechaVencimiento: "2026-11-15", montoNeto: 4000 },
      { porcentaje: 52.61, fechaVencimiento: "2027-01-15", montoNeto: 4440 },
    ];
    await svc.crearAdministrativaConAuspicios({ ...BASE, cuotas, standIds: ["g1"], auspicios: [AUSPICIO] });

    expect(solicitudesRepo.guardarPlanCuotas).toHaveBeenCalledWith("sol-1", expect.objectContaining({
      modoCuotas: "monto",
      total: 9959.2,
      cuotas: [
        expect.objectContaining({ numero: 1, montoNeto: 4000, monto: 4720, porcentaje: 47.39 }),
        expect.objectContaining({ numero: 2, montoNeto: 4440, monto: 5239.2, porcentaje: 52.61 }),
      ],
    }));
    expect(contratoService.generar).toHaveBeenCalledWith(expect.objectContaining({ cuotas }));
  });

  it("cuotas por porcentaje (como antes): plan por porcentaje con 2 decimales y sin modo monto", async () => {
    const { svc, solicitudesRepo, contratoService } = crearServicio();
    const cuotas = [
      { porcentaje: 47.39, fechaVencimiento: "2026-11-15" },
      { porcentaje: 52.61, fechaVencimiento: "2027-01-15" },
    ];
    await svc.crearAdministrativaConAuspicios({ ...BASE, cuotas, standIds: ["g1"], auspicios: [AUSPICIO] });

    const plan = vi.mocked(solicitudesRepo.guardarPlanCuotas).mock.calls[0]?.[1];
    expect(plan?.modoCuotas).toBeUndefined();
    expect(plan?.total).toBe(9959.2);
    expect(plan?.cuotas.map((c) => c.porcentaje)).toEqual([47.39, 52.61]);
    expect(plan?.cuotas.every((c) => c.montoNeto === undefined)).toBe(true);
    expect(plan?.cuotas.reduce((s, c) => s + Math.round(c.monto * 100), 0)).toBe(995920);
    expect(contratoService.generar).toHaveBeenCalledWith(expect.objectContaining({ cuotas }));
  });

  it("montos sin IGV que no suman el neto o mezcla con y sin monto: 400 antes de tocar stands o crear la solicitud", async () => {
    const casos = [
      [{ porcentaje: 50, fechaVencimiento: "2026-11-15", montoNeto: 4000 }, { porcentaje: 50, fechaVencimiento: "2027-01-15", montoNeto: 4441 }],
      [{ porcentaje: 50, fechaVencimiento: "2026-11-15", montoNeto: 4000 }, { porcentaje: 50, fechaVencimiento: "2027-01-15" }],
    ];
    for (const cuotas of casos) {
      const { svc, solicitudesRepo } = crearServicio();
      await expect(svc.crearAdministrativaConAuspicios({ ...BASE, cuotas, standIds: ["g1"], auspicios: [AUSPICIO] }))
        .rejects.toMatchObject({ status: 400 });
      expect(solicitudesRepo.crearSolicitud).not.toHaveBeenCalled();
      expect(solicitudesRepo.guardarPlanCuotas).not.toHaveBeenCalled();
    }
  });

  it("el flujo reserva_empresa no admite auspicios", async () => {
    const { svc } = crearServicio();
    await expect(svc.crearAdministrativa({ ...BASE, standIds: ["g1"], auspicios: [AUSPICIO] }))
      .rejects.toThrow(/stands y auspicios/i);
  });
});

describe("ReservaApplicationService - tipo de contrato", () => {
  it("el tipo de contrato de auspicios no se puede elegir en el flujo de pabellones", async () => {
    const { svc } = crearServicio();
    await expect(svc.crearAdministrativa({ ...BASE, standIds: ["g1"], tipoContrato: TIPOS_CONTRATO.OPERADOR_AUSPICIOS }))
      .rejects.toThrow(/plantilla de contrato no es valida/i);
  });
});
