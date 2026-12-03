import { describe, expect, it } from "vitest";
import {
  ddMatrizEvaluacionExportarSchema,
  ddMatrizEvaluacionQuerySchema,
} from "@/validators/dd-matriz-evaluacion.validator";

describe("filtro Fecha de ingreso de la matriz DD", () => {
  it("la lista acepta fechas AAAA-MM-DD", () => {
    const resultado = ddMatrizEvaluacionQuerySchema.safeParse({
      fechaDesde: "2026-12-01",
      fechaHasta: "2026-12-03",
    });

    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.fechaDesde).toBe("2026-12-01");
      expect(resultado.data.fechaHasta).toBe("2026-12-03");
    }
  });

  it("la exportacion acepta fechas AAAA-MM-DD", () => {
    const resultado = ddMatrizEvaluacionExportarSchema.safeParse({
      fechaDesde: "2026-12-01",
      fechaHasta: "2026-12-03",
    });

    expect(resultado.success).toBe(true);
  });

  it("rechaza fechas fuera de formato", () => {
    expect(ddMatrizEvaluacionQuerySchema.safeParse({ fechaDesde: "03/12/2026" }).success).toBe(false);
    expect(ddMatrizEvaluacionQuerySchema.safeParse({ fechaHasta: "dddd-dd-dd" }).success).toBe(false);
    expect(ddMatrizEvaluacionExportarSchema.safeParse({ fechaDesde: "2026-12-3" }).success).toBe(false);
  });
});
