import { describe, expect, it, vi } from "vitest";
import { SolicitudesApplicationService } from "../solicitudes-service";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { SolicitudRow } from "@/domain/models/entities";
import {
  ESTADOS_REVISION,
  FACTURACION_ANTICIPADA_TEXTOS,
  ESTADOS_SOLICITUD,
  MOTIVOS_FACTURACION_ANTICIPADA,
  MOTIVOS_FACTURACION_ANTICIPADA_MENSAJES,
  REVISION_AREAS,
  SGC_LIFECYCLE_STATUSES,
  TIPOS_DOCUMENTO_SOLICITUD,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";

function row(overrides: Record<string, unknown> = {}): SolicitudRow {
  return {
    id: "sol-1",
    tipo: null,
    email: "cliente@test.pe",
    empresa: "ACME",
    flgActivo: true,
    tieneFacturacion: false,
    estadoSolicitud: ESTADOS_SOLICITUD.APROBADO,
    sgcEnabled: true,
    sgcEstadoEnvio: "enviado",
    sgcLifecycleStatus: "legal-review",
    revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: ESTADOS_REVISION.APROBADO }],
    docsAdjuntos: [
      { id: "c1", categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, userId: null, createdAt: new Date("2026-12-01T10:00:00Z") },
      { id: "f1", categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO, userId: "u1", createdAt: new Date("2026-12-02T10:00:00Z") },
    ],
    ...overrides,
  } as unknown as SolicitudRow;
}

function build(filas: Record<string, SolicitudRow>) {
  const detalle = vi.fn(async (id: string) => filas[id] ?? null);
  const marcarOrdenPago = vi.fn(async () => undefined);
  const repo = { detalle, marcarOrdenPago } as unknown as ISolicitudesRepository;
  return { svc: new SolicitudesApplicationService(repo), marcarOrdenPago };
}

const apto = async () => true;

describe("SolicitudesApplicationService.pasarAFacturacionAnticipada", () => {
  it("crea la Facturacion marcando la solicitud como anticipada (sin tocar el SGC)", async () => {
    const { svc, marcarOrdenPago } = build({ "sol-1": row() });
    await svc.pasarAFacturacionAnticipada({ solicitudId: "sol-1", actor: "staff@iimp.pe", ddApto: apto });
    expect(marcarOrdenPago).toHaveBeenCalledWith("sol-1", { anticipadaPor: "staff@iimp.pe" });
  });

  it("solo exige DD APTA: Asociado pendiente, sin contrato firmado y sin envio al SGC tambien pasa", async () => {
    const { svc, marcarOrdenPago } = build({
      "sol-1": row({
        revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: ESTADOS_REVISION.PENDIENTE }],
        docsAdjuntos: [],
        sgcEstadoEnvio: null,
        sgcLifecycleStatus: null,
        estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
      }),
    });
    await svc.pasarAFacturacionAnticipada({ solicitudId: "sol-1", actor: "staff@iimp.pe", ddApto: apto });
    expect(marcarOrdenPago).toHaveBeenCalledWith("sol-1", { anticipadaPor: "staff@iimp.pe" });
  });

  it("rechaza con el motivo si no cumple (409) y no crea nada", async () => {
    const { svc, marcarOrdenPago } = build({ "sol-1": row({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA }) });
    await expect(svc.pasarAFacturacionAnticipada({ solicitudId: "sol-1", actor: "a", ddApto: apto }))
      .rejects.toMatchObject({ message: MOTIVOS_FACTURACION_ANTICIPADA_MENSAJES[MOTIVOS_FACTURACION_ANTICIPADA.NO_REGULAR], status: 409 });
    expect(marcarOrdenPago).not.toHaveBeenCalled();
  });

  it("DD no APTA: rechaza; la DD solo se consulta si lo demas cumple", async () => {
    const ddApto = vi.fn(async () => false);
    const { svc, marcarOrdenPago } = build({ "sol-1": row(), "sol-2": row({ id: "sol-2", tieneFacturacion: true }) });
    await expect(svc.pasarAFacturacionAnticipada({ solicitudId: "sol-1", actor: "a", ddApto }))
      .rejects.toMatchObject({ message: MOTIVOS_FACTURACION_ANTICIPADA_MENSAJES[MOTIVOS_FACTURACION_ANTICIPADA.DD_NO_APTA] });
    expect(ddApto).toHaveBeenCalledTimes(1);
    await expect(svc.pasarAFacturacionAnticipada({ solicitudId: "sol-2", actor: "a", ddApto })).rejects.toBeTruthy();
    expect(ddApto).toHaveBeenCalledTimes(1);
    expect(marcarOrdenPago).not.toHaveBeenCalled();
  });

  it("solicitud inexistente: 404", async () => {
    const { svc } = build({});
    await expect(svc.pasarAFacturacionAnticipada({ solicitudId: "x", actor: "a", ddApto: apto })).rejects.toMatchObject({ status: 404 });
  });
});

describe("SolicitudesApplicationService.pasarAFacturacionAnticipadaLote", () => {
  it("resuelve cada solicitud por separado, sin cortar el lote, y sin duplicados", async () => {
    const { svc, marcarOrdenPago } = build({
      "sol-1": row(),
      "sol-2": row({ id: "sol-2", sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE }),
      "sol-3": row({ id: "sol-3" }),
    });
    const resultados = await svc.pasarAFacturacionAnticipadaLote({
      solicitudIds: ["sol-1", "sol-2", "sol-3", "sol-1"],
      actor: "staff@iimp.pe",
      ddApto: apto,
    });
    expect(resultados).toEqual([
      { solicitudId: "sol-1", ok: true, mensaje: null },
      { solicitudId: "sol-2", ok: false, mensaje: MOTIVOS_FACTURACION_ANTICIPADA_MENSAJES[MOTIVOS_FACTURACION_ANTICIPADA.SGC_APROBADO] },
      { solicitudId: "sol-3", ok: true, mensaje: null },
    ]);
    expect(marcarOrdenPago).toHaveBeenCalledTimes(2);
  });

  it("un error inesperado del repositorio queda como fallo de esa solicitud", async () => {
    const { svc, marcarOrdenPago } = build({ "sol-1": row() });
    marcarOrdenPago.mockRejectedValueOnce(new Error("La facturacion tiene cuotas que no pertenecen al plan del contrato"));
    const resultados = await svc.pasarAFacturacionAnticipadaLote({ solicitudIds: ["sol-1"], actor: "a", ddApto: apto });
    expect(resultados).toEqual([
      { solicitudId: "sol-1", ok: false, mensaje: "La facturacion tiene cuotas que no pertenecen al plan del contrato" },
    ]);
  });

  it("un error tecnico (p. ej. de BD) no se muestra crudo: mensaje generico", async () => {
    const { svc, marcarOrdenPago } = build({ "sol-1": row() });
    class PrismaClientValidationError extends Error {}
    marcarOrdenPago.mockRejectedValueOnce(new PrismaClientValidationError("Invalid `tx.solicitud.update()` invocation"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const resultados = await svc.pasarAFacturacionAnticipadaLote({ solicitudIds: ["sol-1"], actor: "a", ddApto: apto });
    expect(resultados).toEqual([{ solicitudId: "sol-1", ok: false, mensaje: FACTURACION_ANTICIPADA_TEXTOS.ERROR }]);
    spy.mockRestore();
  });
});
