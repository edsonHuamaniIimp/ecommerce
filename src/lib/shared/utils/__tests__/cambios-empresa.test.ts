import { describe, expect, it } from "vitest";
import { AUDITORIA_VALOR_ARCHIVO, ESTADOS_EMPRESA, TIPOS_COMPROBANTE, TIPOS_DOCUMENTO_EMPRESA } from "@/lib/shared/constants";
import type { EmpresaEntity, EmpresaRepresentanteAdicionalEntity } from "@/domain/models/empresa";
import { cambiosEmpresa } from "../cambios-empresa";

function empresa(extra: Partial<EmpresaEntity> = {}): EmpresaEntity {
  return {
    id: "emp-1",
    ruc: "20601234567",
    tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
    razonSocial: "Minera Cordillera S.A.C.",
    tipoComprobante: TIPOS_COMPROBANTE.FACTURA,
    estado: ESTADOS_EMPRESA.ACTIVA,
    representantesAdicionales: [],
    ...extra,
  } as EmpresaEntity;
}

const rep = (extra: Partial<EmpresaRepresentanteAdicionalEntity> = {}): EmpresaRepresentanteAdicionalEntity => ({
  id: "rep-1",
  nombre: "Ana Torres",
  tipoDocumento: "1",
  documento: "45871233",
  correo: "ana@minera.pe",
  celular: null,
  direccion: null,
  firmaUrl: null,
  orden: 0,
  ...extra,
});

describe("cambiosEmpresa", () => {
  it("vacios y null son equivalentes; espacios no cuentan como cambio", () => {
    expect(cambiosEmpresa(empresa({ telefono: null, sitioWeb: "" }), empresa({ telefono: "", sitioWeb: null, razonSocial: " Minera Cordillera S.A.C. " }))).toEqual([]);
  });

  it("fechas se comparan y registran como yyyy-mm-dd", () => {
    const cambios = cambiosEmpresa(
      empresa({ inicioOperaciones: new Date("2020-01-15T00:00:00Z") }),
      empresa({ inicioOperaciones: new Date("2021-03-01T00:00:00Z") }),
    );
    expect(cambios).toEqual([{ campo: "inicioOperaciones", anterior: "2020-01-15", nuevo: "2021-03-01" }]);
  });

  it("textos base64 o demasiado largos se reemplazan por el marcador de archivo", () => {
    const cambios = cambiosEmpresa(empresa({ nombreFriso: "Friso" }), empresa({ nombreFriso: "data:text/plain;base64,AAAA" }));
    expect(cambios).toEqual([{ campo: "nombreFriso", anterior: "Friso", nuevo: AUDITORIA_VALOR_ARCHIVO }]);
  });

  it("representantes adicionales: resumen legible sin firma", () => {
    const cambios = cambiosEmpresa(empresa({ representantesAdicionales: [rep()] }), empresa({ representantesAdicionales: [rep(), rep({ id: "rep-2", nombre: "Luis Rojas", documento: "40000001", correo: null })] }));
    expect(cambios).toEqual([{
      campo: "representantesAdicionales",
      anterior: ["Ana Torres (1 45871233) · ana@minera.pe"],
      nuevo: ["Ana Torres (1 45871233) · ana@minera.pe", "Luis Rojas (1 40000001)"],
    }]);
  });

  it("si solo cambia la firma, se marca sin exponer la URL", () => {
    const cambios = cambiosEmpresa(
      empresa({ representantesAdicionales: [rep({ firmaUrl: "/uploads/firma-1.png" })] }),
      empresa({ representantesAdicionales: [rep({ firmaUrl: "/uploads/firma-2.png" })] }),
    );
    expect(cambios).toEqual([{ campo: "representantesAdicionales.firmas", anterior: [AUDITORIA_VALOR_ARCHIVO], nuevo: [AUDITORIA_VALOR_ARCHIVO] }]);
    expect(JSON.stringify(cambios)).not.toContain("uploads");
  });
});
