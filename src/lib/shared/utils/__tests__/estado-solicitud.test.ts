import { describe, expect, it } from "vitest";
import { ESTADOS_REVISION, ESTADOS_SOLICITUD, SGC_LIFECYCLE_STATUSES } from "@/lib/shared/constants";
import { estadoSolicitudConSgc, solicitudRechazada } from "../estado-solicitud";

describe("estadoSolicitudConSgc", () => {
  it("calcula aprobado aunque la columna persistida sea null", () => {
    expect(
      estadoSolicitudConSgc(
        null,
        [{ area: "asociado", estado: ESTADOS_REVISION.APROBADO }],
        null,
        true,
      ),
    ).toBe(ESTADOS_SOLICITUD.APROBADO);
  });

  it("calcula pendiente cuando la revision aun no fue respondida", () => {
    expect(
      estadoSolicitudConSgc(
        null,
        [{ area: "asociado", estado: ESTADOS_REVISION.PENDIENTE }],
        null,
        true,
      ),
    ).toBe(ESTADOS_SOLICITUD.PENDIENTE);
  });

  it("respeta el estado persistido de pago", () => {
    expect(
      estadoSolicitudConSgc(
        ESTADOS_SOLICITUD.PENDIENTE_PAGO,
        [{ area: "asociado", estado: ESTADOS_REVISION.APROBADO }],
        null,
        true,
      ),
    ).toBe(ESTADOS_SOLICITUD.PENDIENTE_PAGO);
  });

  it("prioriza una devolucion del SGC sobre el estado calculado", () => {
    expect(
      estadoSolicitudConSgc(
        null,
        [{ area: "asociado", estado: ESTADOS_REVISION.APROBADO }],
        { lifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED, devolucionRequiereCambio: true },
        true,
      ),
    ).toBe(ESTADOS_SOLICITUD.OBSERVADO);
  });
});

describe("solicitudRechazada (codigos de solicitud por stand en pre-reservas)", () => {
  const ASOCIADO_RECHAZADO = [{ area: "asociado", estado: ESTADOS_REVISION.RECHAZADO }];

  it("rechazada por revision aunque solicitud.estado sea null", () => {
    expect(solicitudRechazada(null, ASOCIADO_RECHAZADO, null, true)).toBe(true);
  });

  it("rechazo del SGC sin subsanacion cuenta como rechazada", () => {
    expect(solicitudRechazada(null, [], { lifecycleStatus: SGC_LIFECYCLE_STATUSES.REJECTED, devolucionRequiereCambio: false }, true)).toBe(true);
  });

  it("rechazo del SGC que pide cambios es observada, no rechazada", () => {
    expect(solicitudRechazada(null, [], { lifecycleStatus: SGC_LIFECYCLE_STATUSES.REJECTED, devolucionRequiereCambio: true }, true)).toBe(false);
  });

  it("con estado de pago nunca cuenta como rechazada", () => {
    expect(solicitudRechazada(ESTADOS_SOLICITUD.PAGADO, ASOCIADO_RECHAZADO, null, true)).toBe(false);
    expect(solicitudRechazada(ESTADOS_SOLICITUD.PENDIENTE_PAGO, ASOCIADO_RECHAZADO, null, true)).toBe(false);
  });

  it("pendiente o aprobada no es rechazada", () => {
    expect(solicitudRechazada(null, [], null, true)).toBe(false);
    expect(solicitudRechazada(null, [{ area: "asociado", estado: ESTADOS_REVISION.APROBADO }], null, true)).toBe(false);
  });
});
