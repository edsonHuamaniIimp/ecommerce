import { describe, expect, it, vi } from "vitest";
import { TIPOS_SOLICITUD } from "@/lib/shared/constants";
import { SolicitarFacturaApplicationService } from "../solicitar-factura-service";
import type { IFacturacionRepository } from "@/domain/ports/facturacion-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { IPersonaClient } from "@/domain/ports/persona-client";
import type { IConsultaDocumentoClient } from "@/domain/ports/consulta-documento-client";
import type { IReservaIimpClient } from "@/domain/ports/reserva-iimp-client";

vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400) {
      super(message);
      this.name = "DomainError";
    }
  },
}));
vi.mock("@/lib/server/email", () => ({ enviarEmailPlantilla: vi.fn(async () => true), sendEmail: vi.fn(async () => true) }));

type Cuotas = Array<{ porcentaje: number; fecha: string }>;
const servicio = new SolicitarFacturaApplicationService(
  {} as IFacturacionRepository, {} as ISolicitudesRepository, {} as IAuthRepository, {} as IEmpresaRepository,
  {} as IReservaIimpClient, {} as IPersonaClient, {} as IConsultaDocumentoClient,
);
const cuotasDeReserva = (datos: { tipoSolicitud?: string | null; porcentajes: number[] }): Cuotas =>
  (servicio as unknown as { cuotasDeReserva: (d: unknown) => Cuotas }).cuotasDeReserva({
    tipoSolicitud: datos.tipoSolicitud,
    planCuotas: { cuotas: datos.porcentajes.map((porcentaje, i) => ({ porcentaje, fechaVencimiento: `2027-0${i + 1}-10` })) },
  });

/* Plan fijado por monto exacto: 48,500 / 48,810 / 48,810 sobre 146,120. */
const POR_MONTO = [33.19189707, 33.40405146, 33.40405147];

describe("cuotas que viajan al SIE", () => {
  it("planes con porcentajes enteros: igual que siempre, en cualquier tipo", () => {
    for (const tipoSolicitud of [null, TIPOS_SOLICITUD.RESERVA_EMPRESA, TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO]) {
      expect(cuotasDeReserva({ tipoSolicitud, porcentajes: [40, 30, 30] }).map((c) => c.porcentaje)).toEqual([40, 30, 30]);
    }
  });

  it("regular y pabellones: los porcentajes no enteros se redondean a enteros como siempre (sin cambios)", () => {
    for (const tipoSolicitud of [null, TIPOS_SOLICITUD.RESERVA_EMPRESA]) {
      const r = cuotasDeReserva({ tipoSolicitud, porcentajes: POR_MONTO }).map((c) => c.porcentaje);
      expect(r).toEqual([33, 33, 34]);
    }
  });

  it("stands y auspicios por monto: porcentajes con 6 decimales y la ultima cuadra el 100 %", () => {
    const r = cuotasDeReserva({ tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, porcentajes: POR_MONTO }).map((c) => c.porcentaje);
    expect(r).toEqual([33.191897, 33.404051, 33.404052]);
    expect(r.reduce((s, p) => s + p, 0)).toBeCloseTo(100, 6);
  });

  it("conserva las fechas de cada cuota", () => {
    const r = cuotasDeReserva({ tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, porcentajes: POR_MONTO });
    expect(r.map((c) => c.fecha)).toEqual(["2027-01-10", "2027-02-10", "2027-03-10"]);
  });
});
