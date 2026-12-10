import { describe, expect, it, vi } from "vitest";
import { EditarCuotasFacturacionApplicationService } from "../editar-cuotas-facturacion-service";
import { BLOQUEOS_CUOTA_EDICION, ESTADOS_CUOTA, ESTADOS_FACTURACION, TIPOS_SOLICITUD } from "@/lib/shared/constants";
import type { FacturacionCuotaVersionRow, FacturacionRow } from "@/domain/ports/facturacion-repository";

function cuota(numero: number, monto: number, fecha: string, extra: Partial<FacturacionRow["cuotas"][number]> = {}) {
  return {
    id: `c-${numero}`,
    numero,
    monto,
    fechaVencimiento: `${fecha}T00:00:00.000Z`,
    estado: ESTADOS_CUOTA.PENDIENTE,
    comprobante: null,
    comprobanteFiscal: null,
    ...extra,
  } as FacturacionRow["cuotas"][number];
}

function facturacion(parcial: Partial<FacturacionRow> = {}): FacturacionRow {
  return {
    id: "fac-1",
    solicitudId: "sol-1",
    tipo: "manual",
    estado: ESTADOS_FACTURACION.PENDIENTE,
    montoTotal: 100000,
    moneda: "USD",
    iimpContrato: null,
    tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO,
    cuotas: [
      cuota(1, 50000, "2027-01-15", { estado: ESTADOS_CUOTA.PAGADO }),
      cuota(2, 50000, "2027-03-15"),
    ],
    ...parcial,
  } as FacturacionRow;
}

function crear(fact: FacturacionRow | null = facturacion(), versiones: FacturacionCuotaVersionRow[] = []) {
  const repo = {
    detalle: vi.fn().mockResolvedValue(fact),
    versionesCuotas: vi.fn().mockResolvedValue(versiones),
    aplicarEdicionCuotas: vi.fn().mockResolvedValue(versiones.length + 2),
    findFacturacionIdPorSolicitud: vi.fn().mockResolvedValue(fact?.id ?? null),
  };
  return { repo, service: new EditarCuotasFacturacionApplicationService(repo) };
}

const CUOTA_1 = { numero: 1, monto: 50000, fechaVencimiento: "2027-01-15" };
const ADENDAS = [{ nombre: "Adenda 1.pdf", url: "https://archivos/adenda-1.pdf" }];

describe("EditarCuotasFacturacionApplicationService.obtener", () => {
  it("devuelve el cronograma vigente, las cuotas fijas y la version 1 si no hubo cambios", async () => {
    const { service } = crear();
    const r = await service.obtener("fac-1");
    expect(r.editable).toBe(true);
    expect(r.versionVigente).toBe(1);
    expect(r.cuotas.map((c) => [c.numero, c.fechaVencimiento, c.bloqueo])).toEqual([
      [1, "2027-01-15", BLOQUEOS_CUOTA_EDICION.PAGADA],
      [2, "2027-03-15", null],
    ]);
  });

  it("no es editable si la solicitud ya esta registrada en el SIE", async () => {
    const { service } = crear(facturacion({ iimpContrato: "0000000077" }));
    const r = await service.obtener("fac-1");
    expect(r.editable).toBe(false);
    expect(r.motivoNoEditable).toMatch(/SIE/);
  });

  it("stands regulares y stands y auspicios; pabellones no; 404 si no existe", async () => {
    await expect(crear(facturacion({ tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA })).service.obtener("fac-1")).rejects.toMatchObject({ status: 400 });
    await expect(crear(null).service.obtener("fac-1")).rejects.toMatchObject({ status: 404 });
    expect((await crear(facturacion({ tipoSolicitud: null })).service.obtener("fac-1")).porcentajeEntero).toBe(true);
    expect((await crear().service.obtener("fac-1")).porcentajeEntero).toBe(false);
  });
});

describe("stands regulares: porcentajes enteros para el SIE", () => {
  const regular = () => crear(facturacion({ tipoSolicitud: null }));

  it("acepta cuotas que son porcentajes enteros del total", async () => {
    const { service, repo } = regular();
    await service.aplicar(
      {
        facturacionId: "fac-1",
        cuotas: [CUOTA_1, { numero: 2, monto: 25000, fechaVencimiento: "2027-04-15" }, { numero: 3, monto: 25000, fechaVencimiento: "2027-05-15" }],
        motivo: "La empresa pidió fraccionar el saldo",
        adendas: ADENDAS,
      },
      "x",
    );
    expect(repo.aplicarEdicionCuotas).toHaveBeenCalledTimes(1);
  });

  it("rechaza una cuota que no es un porcentaje entero (aunque en auspicios si se acepta)", async () => {
    const cuotas = [CUOTA_1, { numero: 2, monto: 25550.5, fechaVencimiento: "2027-04-15" }, { numero: 3, monto: 24449.5, fechaVencimiento: "2027-05-15" }];
    const body = { facturacionId: "fac-1", cuotas, motivo: "ajuste de montos", adendas: ADENDAS };
    await expect(regular().service.aplicar(body, "x")).rejects.toThrow(/porcentaje entero/);
    await expect(crear().service.aplicar(body, "x")).resolves.toMatchObject({ versionVigente: 2 });
  });
});

describe("EditarCuotasFacturacionApplicationService.aplicar", () => {
  it("guarda la version nueva con la anterior y el motivo", async () => {
    const { service, repo } = crear();
    const r = await service.aplicar(
      {
        facturacionId: "fac-1",
        cuotas: [CUOTA_1, { numero: 2, monto: 25000, fechaVencimiento: "2027-04-15" }, { numero: 3, monto: 25000, fechaVencimiento: "2027-05-15" }],
        motivo: "La empresa pidió fraccionar el saldo",
        adendas: ADENDAS,
      },
      "facturacion@iimp.org.pe",
    );
    expect(r.versionVigente).toBe(2);
    expect(r.cambios).toContain("Cuota 3: nueva por 25000.00 al 2027-05-15");
    const [id, edicion, actor] = repo.aplicarEdicionCuotas.mock.calls[0]!;
    expect(id).toBe("fac-1");
    expect(actor).toBe("facturacion@iimp.org.pe");
    expect(edicion.anteriores.map((c: { fechaVencimiento: string }) => c.fechaVencimiento)).toEqual(["2027-01-15", "2027-03-15"]);
    expect(edicion.nuevas).toHaveLength(3);
    expect(edicion.detalle).toMatch(/Motivo: La empresa pidió fraccionar el saldo$/);
    expect(edicion.documentos).toEqual([{ tipo: "adenda", nombre: "Adenda 1.pdf", url: "https://archivos/adenda-1.pdf" }]);
  });

  it("rechaza tocar la cuota pagada", async () => {
    const { service, repo } = crear();
    await expect(service.aplicar(
      { facturacionId: "fac-1", cuotas: [{ ...CUOTA_1, monto: 40000 }, { numero: 2, monto: 60000, fechaVencimiento: "2027-03-15" }], motivo: "ajuste de montos", adendas: ADENDAS },
      "x",
    )).rejects.toMatchObject({ status: 400 });
    expect(repo.aplicarEdicionCuotas).not.toHaveBeenCalled();
  });

  it("rechaza sin cambios, sin motivo o si ya esta en el SIE", async () => {
    const { service } = crear();
    await expect(service.aplicar(
      { facturacionId: "fac-1", cuotas: [CUOTA_1, { numero: 2, monto: 50000, fechaVencimiento: "2027-03-15" }], motivo: "sin cambios reales", adendas: ADENDAS },
      "x",
    )).rejects.toThrow(/No hay cambios/);
    await expect(service.aplicar(
      { facturacionId: "fac-1", cuotas: [CUOTA_1, { numero: 2, monto: 50000, fechaVencimiento: "2027-04-15" }], motivo: "  ", adendas: ADENDAS },
      "x",
    )).rejects.toMatchObject({ status: 400 });
    await expect(crear(facturacion({ iimpContrato: "77" })).service.aplicar(
      { facturacionId: "fac-1", cuotas: [CUOTA_1, { numero: 2, monto: 50000, fechaVencimiento: "2027-04-15" }], motivo: "mover fecha", adendas: ADENDAS },
      "x",
    )).rejects.toMatchObject({ status: 409 });
  });
});

describe("adendas obligatorias", () => {
  it("rechaza el cambio sin adenda", async () => {
    const { service, repo } = crear();
    await expect(service.aplicar(
      { facturacionId: "fac-1", cuotas: [CUOTA_1, { numero: 2, monto: 50000, fechaVencimiento: "2027-04-15" }], motivo: "mover fecha", adendas: [] },
      "x",
    )).rejects.toThrow(/adenda/);
    expect(repo.aplicarEdicionCuotas).not.toHaveBeenCalled();
  });
});

describe("versionesDeSolicitud", () => {
  it("lista los cambios de la facturacion de la solicitud con lo que cambio", async () => {
    const version: FacturacionCuotaVersionRow = {
      id: "v1",
      version: 1,
      cuotasAnteriores: [{ numero: 1, monto: 100000, fechaVencimiento: "2027-01-15" }],
      cuotasNuevas: [{ numero: 1, monto: 100000, fechaVencimiento: "2027-02-15" }],
      documentos: [{ tipo: "adenda", nombre: "Adenda.pdf", url: "u" }],
      total: 100000,
      motivo: "mover fecha",
      createdBy: "x",
      createdAt: "2026-12-08T10:00:00.000Z",
    };
    const { service } = crear(facturacion(), [version]);
    const r = await service.versionesDeSolicitud("sol-1");
    expect(r[0]).toMatchObject({ version: 1, versionNueva: 2, cambios: ["Cuota 1: vencimiento 2027-01-15 → 2027-02-15"] });
  });
});
