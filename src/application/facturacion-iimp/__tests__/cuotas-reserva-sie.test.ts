import { describe, expect, it, vi } from "vitest";
import { MODOS_CUOTAS, TIPOS_SOLICITUD } from "@/lib/shared/constants";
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
const cuotasDeReserva = (datos: { tipoSolicitud?: string | null; porcentajes: number[]; modoCuotas?: string }): Cuotas =>
  (servicio as unknown as { cuotasDeReserva: (d: unknown) => Cuotas }).cuotasDeReserva({
    tipoSolicitud: datos.tipoSolicitud,
    planCuotas: { modoCuotas: datos.modoCuotas, cuotas: datos.porcentajes.map((porcentaje, i) => ({ porcentaje, fechaVencimiento: `2027-0${i + 1}-10` })) },
  });

/* Plan fijado por monto exacto: 48,500 / 48,810 / 48,810 sobre 146,120 (guardado con 8 decimales y con 2). */
const POR_MONTO_8 = [33.19189707, 33.40405146, 33.40405147];
const POR_MONTO_2 = [33.19, 33.4, 33.41];
const TODOS_LOS_TIPOS = [null, TIPOS_SOLICITUD.RESERVA_EMPRESA, TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO];

describe("cuotas que viajan al SIE", () => {
  it("planes con porcentajes enteros: igual que siempre, en cualquier tipo", () => {
    for (const tipoSolicitud of TODOS_LOS_TIPOS) {
      expect(cuotasDeReserva({ tipoSolicitud, porcentajes: [40, 30, 30] }).map((c) => c.porcentaje)).toEqual([40, 30, 30]);
    }
  });

  it("regular y pabellones: los porcentajes no enteros se redondean a enteros como siempre (sin cambios)", () => {
    for (const tipoSolicitud of [null, TIPOS_SOLICITUD.RESERVA_EMPRESA]) {
      const r = cuotasDeReserva({ tipoSolicitud, porcentajes: POR_MONTO_8 }).map((c) => c.porcentaje);
      expect(r).toEqual([33, 33, 34]);
    }
  });

  it("el SIE exige Porcentaje entero mayor que 0: nunca viaja un decimal, en ningun tipo (caso QA 172,421.60)", () => {
    for (const tipoSolicitud of TODOS_LOS_TIPOS) {
      for (const porcentajes of [POR_MONTO_8, POR_MONTO_2]) {
        const r = cuotasDeReserva({ tipoSolicitud, porcentajes }).map((c) => c.porcentaje);
        expect(r).toEqual([33, 33, 34]);
        expect(r.every((p) => Number.isInteger(p) && p > 0)).toBe(true);
        expect(r.reduce((s, p) => s + p, 0)).toBe(100);
      }
    }
  });

  it("pabellon por monto exacto: viaja el entero referencial (los importes van en la extension)", () => {
    const r = cuotasDeReserva({ tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA, porcentajes: [59.57, 40.43], modoCuotas: MODOS_CUOTAS.MONTO });
    expect(r.map((c) => c.porcentaje)).toEqual([60, 40]);
  });

  it("stands y auspicios: una cuota chica por monto (< 0.5 %) viaja con 1 y no rompe el envio", () => {
    const r = cuotasDeReserva({ tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, porcentajes: [0.07, 49.97, 49.96] }).map((c) => c.porcentaje);
    expect(r).toEqual([1, 50, 49]);
    const ultimaChica = cuotasDeReserva({ tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, porcentajes: [49.8, 49.8, 0.4] }).map((c) => c.porcentaje);
    expect(ultimaChica).toEqual([49, 50, 1]);
  });

  it("conserva las fechas de cada cuota", () => {
    const r = cuotasDeReserva({ tipoSolicitud: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, porcentajes: POR_MONTO_2 });
    expect(r.map((c) => c.fecha)).toEqual(["2027-01-10", "2027-02-10", "2027-03-10"]);
  });
});
