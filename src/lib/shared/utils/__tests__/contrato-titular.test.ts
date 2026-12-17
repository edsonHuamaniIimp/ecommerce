import { describe, expect, it } from "vitest";
import { CONTRATO_TITULARES, MOTIVOS_CONTRATO_TITULAR, SGC_LIFECYCLE_STATUSES, TIPOS_CONTRATO } from "@/lib/shared/constants";
import {
  camposFaltantesEmpresaTitular,
  esContratoTitular,
  mensajeFaltantesEmpresaTitular,
  motivoNoCambiarTitular,
  rucTitularContrato,
  titularEfectivo,
  type SolicitudContratoTitularLike,
} from "../contrato-titular";

const base: SolicitudContratoTitularLike = {
  tipo: null,
  tipoContrato: null,
  flgActivo: true,
  sgcDocumentosEnviados: false,
  sgcLifecycleStatus: null,
  docsAdjuntos: [],
};

describe("contrato-titular", () => {
  it("por defecto el titular es la empresa de facturacion", () => {
    expect(titularEfectivo({ contratoTitular: null })).toBe(CONTRATO_TITULARES.FACTURACION);
    expect(titularEfectivo({ contratoTitular: "otro" })).toBe(CONTRATO_TITULARES.FACTURACION);
    expect(titularEfectivo({ contratoTitular: "solicitante" })).toBe(CONTRATO_TITULARES.SOLICITANTE);
    expect(esContratoTitular("solicitante")).toBe(true);
    expect(esContratoTitular("x")).toBe(false);
  });

  it("el RUC de la contraparte sigue al titular", () => {
    expect(rucTitularContrato({ contratoTitular: null, ruc: "20547481675", rucCuenta: "20555903546" })).toBe("20547481675");
    expect(rucTitularContrato({ contratoTitular: "solicitante", ruc: "20547481675", rucCuenta: "20555903546" })).toBe("20555903546");
  });

  it("lista los datos que faltan del perfil de empresa", () => {
    const faltantes = camposFaltantesEmpresaTitular({
      razonSocial: "FORD",
      ruc: "20555903546",
      direccionFiscal: " ",
      representanteLegalNombre: "MOLINA PICO, FRANCISCO",
      representanteLegalDni: null,
    });
    expect(faltantes).toEqual(["direccionFiscal", "representanteLegalDni"]);
    expect(mensajeFaltantesEmpresaTitular(faltantes)).toContain("Perfil > Empresa y representante");
  });

  it("se puede cambiar en una solicitud regular activa sin firma ni SGC", () => {
    expect(motivoNoCambiarTitular(base)).toBeNull();
  });

  it("no se cambia dada de baja ni fuera del contrato estandar", () => {
    expect(motivoNoCambiarTitular({ ...base, flgActivo: false })).toBe(MOTIVOS_CONTRATO_TITULAR.DADA_DE_BAJA);
    expect(motivoNoCambiarTitular({ ...base, tipoContrato: TIPOS_CONTRATO.OPERADOR_AUSPICIOS })).toBe(MOTIVOS_CONTRATO_TITULAR.PLANTILLA_NO_ESTANDAR);
  });

  it("no se cambia con la firma vigente del cliente", () => {
    const docsAdjuntos = [
      { categoria: "contrato", userId: null, estado: "activo", createdAt: "2026-12-01T10:00:00Z" },
      { categoria: "contrato_firmado", userId: "u1", estado: "activo", createdAt: "2026-12-02T10:00:00Z" },
    ];
    expect(motivoNoCambiarTitular({ ...base, docsAdjuntos })).toBe(MOTIVOS_CONTRATO_TITULAR.CONTRATO_FIRMADO);
  });

  it("con el contrato en el SGC solo se cambia si el SGC lo observa o rechaza", () => {
    expect(motivoNoCambiarTitular({ ...base, sgcDocumentosEnviados: true, sgcLifecycleStatus: "in_review" })).toBe(
      MOTIVOS_CONTRATO_TITULAR.CONTRATO_EN_SGC,
    );
    expect(
      motivoNoCambiarTitular({ ...base, sgcDocumentosEnviados: true, sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED }),
    ).toBeNull();
  });
});
