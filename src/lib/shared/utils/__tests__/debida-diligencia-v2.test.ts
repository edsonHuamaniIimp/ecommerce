import { describe, expect, it } from "vitest";
import {
  DD_MATRIZ_RESULTADOS_FINALES,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_TIPOS_VINCULO_PERSONA,
} from "@/lib/shared/constants";
import {
  calcularResultadoEmpresa,
  calcularVigenciaHasta,
  empresaBloqueadaPorRelaciones,
  esEmpresaVinculada,
  esRucPersonaJuridica,
  esVinculoDeclaradoEmpresa,
  etiquetaTipoDocumentoVinculo,
  normalizarTipoDocumentoVinculo,
  tiposDocumentoVinculo,
  validarDocumentoVinculo,
  porcentajeParticipacionValido,
  requierePorcentajeParticipacion,
  tipoDocumentoPredeterminadoVinculo,
  tipoDocumentoVinculoConConsulta,
} from "@/lib/shared/utils/debida-diligencia-v2";

describe("requierePorcentajeParticipacion", () => {
  it("exige porcentaje para beneficiario final y socio 10%", () => {
    expect(requierePorcentajeParticipacion(DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL)).toBe(true);
    expect(requierePorcentajeParticipacion(DD_TIPOS_VINCULO_PERSONA.SOCIO_10)).toBe(true);
  });

  it("no exige porcentaje para representante, apoderado, director ni gerente", () => {
    expect(requierePorcentajeParticipacion(DD_TIPOS_VINCULO_PERSONA.REPRESENTANTE_LEGAL)).toBe(false);
    expect(requierePorcentajeParticipacion(DD_TIPOS_VINCULO_PERSONA.APODERADO)).toBe(false);
    expect(requierePorcentajeParticipacion(DD_TIPOS_VINCULO_PERSONA.DIRECTOR)).toBe(false);
    expect(requierePorcentajeParticipacion(DD_TIPOS_VINCULO_PERSONA.GERENTE)).toBe(false);
  });

  it("devuelve false sin tipo de vínculo", () => {
    expect(requierePorcentajeParticipacion(null)).toBe(false);
    expect(requierePorcentajeParticipacion(undefined)).toBe(false);
  });
});

describe("porcentajeParticipacionValido", () => {
  it("acepta el mínimo de 10% para roles con porcentaje", () => {
    expect(porcentajeParticipacionValido(DD_TIPOS_VINCULO_PERSONA.SOCIO_10, 10)).toBe(true);
    expect(porcentajeParticipacionValido(DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL, 35.5)).toBe(true);
  });

  it("rechaza porcentaje menor al mínimo o ausente en roles con porcentaje", () => {
    expect(porcentajeParticipacionValido(DD_TIPOS_VINCULO_PERSONA.SOCIO_10, 9.99)).toBe(false);
    expect(porcentajeParticipacionValido(DD_TIPOS_VINCULO_PERSONA.SOCIO_10, null)).toBe(false);
    expect(porcentajeParticipacionValido(DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL, undefined)).toBe(false);
  });

  it("permite porcentaje opcional en roles sin exigencia", () => {
    expect(porcentajeParticipacionValido(DD_TIPOS_VINCULO_PERSONA.REPRESENTANTE_LEGAL, null)).toBe(true);
    expect(porcentajeParticipacionValido(DD_TIPOS_VINCULO_PERSONA.GERENTE, 5)).toBe(true);
  });

  it("rechaza porcentajes fuera de rango", () => {
    expect(porcentajeParticipacionValido(DD_TIPOS_VINCULO_PERSONA.GERENTE, 101)).toBe(false);
    expect(porcentajeParticipacionValido(DD_TIPOS_VINCULO_PERSONA.SOCIO_10, -1)).toBe(false);
  });
});

describe("tipo de documento del vínculo", () => {
  it("usa RUC fijo para empresa vinculada y DNI por defecto para personas", () => {
    expect(esEmpresaVinculada(DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA)).toBe(true);
    expect(esEmpresaVinculada(DD_TIPOS_VINCULO_PERSONA.GERENTE)).toBe(false);
    expect(
      tipoDocumentoPredeterminadoVinculo(DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA),
    ).toBe(DD_TIPOS_DOCUMENTO_VINCULO.RUC);
    expect(tipoDocumentoPredeterminadoVinculo(DD_TIPOS_VINCULO_PERSONA.GERENTE)).toBe(
      DD_TIPOS_DOCUMENTO_VINCULO.DNI,
    );
  });

  it("normaliza empresa a RUC y conserva el tipo declarado", () => {
    expect(
      normalizarTipoDocumentoVinculo(
        DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA,
        DD_TIPOS_DOCUMENTO_VINCULO.DNI,
      ),
    ).toBe(DD_TIPOS_DOCUMENTO_VINCULO.RUC);
    expect(
      normalizarTipoDocumentoVinculo(
        DD_TIPOS_VINCULO_PERSONA.GERENTE,
        DD_TIPOS_DOCUMENTO_VINCULO.RUC,
      ),
    ).toBe(DD_TIPOS_DOCUMENTO_VINCULO.RUC);
    expect(
      normalizarTipoDocumentoVinculo(
        DD_TIPOS_VINCULO_PERSONA.DIRECTOR,
        DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE,
      ),
    ).toBe(DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE);
  });

  it("infiere pasaporte para extranjeros sin tipo declarado", () => {
    expect(
      normalizarTipoDocumentoVinculo(DD_TIPOS_VINCULO_PERSONA.DIRECTOR, null, "Chile"),
    ).toBe(DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE);
    expect(
      normalizarTipoDocumentoVinculo(DD_TIPOS_VINCULO_PERSONA.DIRECTOR, null, "Perú"),
    ).toBe(DD_TIPOS_DOCUMENTO_VINCULO.DNI);
  });

  it("solo habilita consulta para DNI o RUC", () => {
    expect(
      tipoDocumentoVinculoConConsulta(
        DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA,
        DD_TIPOS_DOCUMENTO_VINCULO.RUC,
      ),
    ).toBe("RUC");
    expect(
      tipoDocumentoVinculoConConsulta(
        DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
        DD_TIPOS_DOCUMENTO_VINCULO.DNI,
      ),
    ).toBe("DNI");
    expect(
      tipoDocumentoVinculoConConsulta(
        DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
        DD_TIPOS_DOCUMENTO_VINCULO.CARNE_EXTRANJERIA,
      ),
    ).toBeNull();
    expect(
      tipoDocumentoVinculoConConsulta(
        DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
        DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE,
      ),
    ).toBeNull();
  });
});

describe("calcularVigenciaHasta", () => {
  it("suma 6 meses a la fecha de decisión sin mutar la original", () => {
    const decision = new Date("2026-01-15T00:00:00.000Z");
    const vigencia = calcularVigenciaHasta(decision);

    expect(vigencia.toISOString().slice(0, 10)).toBe("2026-07-15");
    expect(decision.toISOString().slice(0, 10)).toBe("2026-01-15");
  });

  it("respeta un número de meses distinto", () => {
    const decision = new Date("2026-03-01T00:00:00.000Z");
    expect(calcularVigenciaHasta(decision, 1).toISOString().slice(0, 10)).toBe("2026-04-01");
  });

  it("ajusta al último día del mes cuando el día no existe en el mes destino", () => {
    const decision = new Date("2026-01-31T00:00:00.000Z");
    expect(calcularVigenciaHasta(decision, 1).toISOString().slice(0, 10)).toBe("2026-02-28");
  });
});

describe("empresaBloqueadaPorRelaciones", () => {
  it("bloquea la empresa si alguna relación es NO APTO", () => {
    expect(
      empresaBloqueadaPorRelaciones([
        DD_MATRIZ_RESULTADOS_FINALES.APTO,
        DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
      ])
    ).toBe(true);
  });

  it("no bloquea si todas las relaciones son aptas o están en proceso", () => {
    expect(
      empresaBloqueadaPorRelaciones([
        DD_MATRIZ_RESULTADOS_FINALES.APTO,
        DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
        null,
      ])
    ).toBe(false);
  });
});

describe("calcularResultadoEmpresa", () => {
  it("prioriza NO APTO sobre cualquier otro resultado", () => {
    expect(
      calcularResultadoEmpresa([
        DD_MATRIZ_RESULTADOS_FINALES.APTO,
        DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
        DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
      ])
    ).toBe(DD_MATRIZ_RESULTADOS_FINALES.NO_APTO);
  });

  it("prioriza EN REVISIÓN sobre documentación observada y aptos", () => {
    expect(
      calcularResultadoEmpresa([
        DD_MATRIZ_RESULTADOS_FINALES.APTO_CON_OBSERVACIONES,
        DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
        DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
      ])
    ).toBe(DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION);
  });

  it("devuelve APTO cuando todas las relaciones son aptas", () => {
    expect(
      calcularResultadoEmpresa([
        DD_MATRIZ_RESULTADOS_FINALES.APTO,
        DD_MATRIZ_RESULTADOS_FINALES.APTO,
      ])
    ).toBe(DD_MATRIZ_RESULTADOS_FINALES.APTO);
  });

  it("devuelve null sin resultados", () => {
    expect(calcularResultadoEmpresa([null, undefined])).toBeNull();
  });
});

describe("empresa vinculada: RUC (Peru) o RUT (extranjera)", () => {
  const EV = DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA;
  it("peruana o sin nacionalidad usa RUC", () => {
    expect(normalizarTipoDocumentoVinculo(EV, null, "Perú")).toBe(DD_TIPOS_DOCUMENTO_VINCULO.RUC);
    expect(normalizarTipoDocumentoVinculo(EV, null, null)).toBe(DD_TIPOS_DOCUMENTO_VINCULO.RUC);
  });
  it("extranjera usa RUT aunque llegue RUC", () => {
    expect(normalizarTipoDocumentoVinculo(EV, "RUC", "Alemania")).toBe(DD_TIPOS_DOCUMENTO_VINCULO.RUT);
    expect(tipoDocumentoPredeterminadoVinculo(EV, "Chile")).toBe(DD_TIPOS_DOCUMENTO_VINCULO.RUT);
  });
});

describe("socio o accionista persona natural o empresa; RUC de personas peruanas", () => {
  const T = DD_TIPOS_DOCUMENTO_VINCULO;
  const V = DD_TIPOS_VINCULO_PERSONA;

  it("ofrece RUC a personas peruanas y RUT / No domiciliado solo al socio extranjero", () => {
    expect(tiposDocumentoVinculo(V.GERENTE, "Perú")).toEqual([T.DNI, T.CARNE_EXTRANJERIA, T.PASAPORTE, T.RUC]);
    expect(tiposDocumentoVinculo(V.GERENTE, "Chile")).toEqual([T.DNI, T.CARNE_EXTRANJERIA, T.PASAPORTE]);
    expect(tiposDocumentoVinculo(V.SOCIO_10, "Perú")).toEqual([T.DNI, T.CARNE_EXTRANJERIA, T.PASAPORTE, T.RUC]);
    expect(tiposDocumentoVinculo(V.SOCIO_10, "Chile")).toEqual([T.DNI, T.CARNE_EXTRANJERIA, T.PASAPORTE, T.RUT]);
    expect(tiposDocumentoVinculo(V.SOCIO_10, "")).toContain(T.RUC);
    expect(tiposDocumentoVinculo(V.EMPRESA_VINCULADA, "Chile")).toEqual([T.RUT]);
    expect(tiposDocumentoVinculo(V.EMPRESA_VINCULADA, "Perú")).toEqual([T.RUC]);
  });

  it("muestra RUT como RUT / No domiciliado sin cambiar el valor guardado", () => {
    expect(etiquetaTipoDocumentoVinculo(T.RUT)).toBe("RUT / No domiciliado");
    expect(etiquetaTipoDocumentoVinculo(T.DNI)).toBe("DNI");
    expect(etiquetaTipoDocumentoVinculo(null)).toBe("");
  });

  it("conserva RUT solo en el socio o accionista", () => {
    expect(normalizarTipoDocumentoVinculo(V.SOCIO_10, T.RUT, "Chile")).toBe(T.RUT);
    expect(normalizarTipoDocumentoVinculo(V.GERENTE, T.RUT, "Chile")).toBe(T.PASAPORTE);
  });

  it("consulta SUNAT el RUC de cualquier vínculo", () => {
    expect(tipoDocumentoVinculoConConsulta(V.SOCIO_10, T.RUC)).toBe("RUC");
    expect(tipoDocumentoVinculoConConsulta(V.GERENTE, T.RUC)).toBe("RUC");
    expect(tipoDocumentoVinculoConConsulta(V.SOCIO_10, T.RUT)).toBeNull();
  });

  it("el socio con RUC 20 o RUT es empresa; con RUC 10 es persona natural", () => {
    expect(esRucPersonaJuridica("20123456789")).toBe(true);
    expect(esRucPersonaJuridica("10123456789")).toBe(false);
    expect(esRucPersonaJuridica("2012345678")).toBe(false);
    expect(esVinculoDeclaradoEmpresa({ tipoVinculoPersona: V.SOCIO_10, tipoDocumento: T.RUC, documento: "20123456789" })).toBe(true);
    expect(esVinculoDeclaradoEmpresa({ tipoVinculoPersona: V.SOCIO_10, tipoDocumento: T.RUT, documento: "76999002K" })).toBe(true);
    expect(esVinculoDeclaradoEmpresa({ tipoVinculoPersona: V.SOCIO_10, tipoDocumento: T.RUC, documento: "10123456789" })).toBe(false);
    expect(esVinculoDeclaradoEmpresa({ tipoVinculoPersona: V.SOCIO_10, tipoDocumento: T.PASAPORTE, documento: "X1" })).toBe(false);
    expect(esVinculoDeclaradoEmpresa({ tipoVinculoPersona: V.EMPRESA_VINCULADA, tipoDocumento: T.RUC, documento: "" })).toBe(true);
    /* Los datos antiguos sin rol no cambian: un RUC 20 sin rol sigue como persona en la matriz. */
    expect(esVinculoDeclaradoEmpresa({ tipoVinculoPersona: null, tipoDocumento: T.RUC, documento: "20123456789" })).toBe(false);
  });

  it("valida tipo y número del documento según el rol", () => {
    const ok = (datos: Parameters<typeof validarDocumentoVinculo>[0]) => expect(validarDocumentoVinculo(datos)).toBeNull();
    ok({ tipoVinculoPersona: V.SOCIO_10, tipoDocumento: T.RUC, documento: "20123456789", nacionalidad: "Perú" });
    ok({ tipoVinculoPersona: V.SOCIO_10, tipoDocumento: T.RUT, documento: "76999002-K", nacionalidad: "Chile" });
    ok({ tipoVinculoPersona: V.DIRECTOR, tipoDocumento: T.RUC, documento: "10456789012", nacionalidad: "Perú" });
    ok({ tipoVinculoPersona: V.EMPRESA_VINCULADA, tipoDocumento: T.RUT, documento: "ABC123", nacionalidad: "Alemania" });
    expect(validarDocumentoVinculo({ tipoVinculoPersona: V.DIRECTOR, tipoDocumento: T.RUC, documento: "20123456789", nacionalidad: "Perú" }))
      .toContain("empieza con 20 es de una empresa");
    expect(validarDocumentoVinculo({ tipoVinculoPersona: V.SOCIO_10, tipoDocumento: T.RUC, documento: "123", nacionalidad: "Perú" }))
      .toBe("El RUC debe tener 11 dígitos.");
    expect(validarDocumentoVinculo({ tipoVinculoPersona: V.SOCIO_10, tipoDocumento: T.RUC, documento: "20123456789", nacionalidad: "Chile" }))
      .toContain("nacionalidad peruana");
    expect(validarDocumentoVinculo({ tipoVinculoPersona: V.APODERADO, tipoDocumento: T.RUT, documento: "76999002", nacionalidad: "Chile" }))
      .toContain("RUT / No domiciliado solo aplica");
    expect(validarDocumentoVinculo({ tipoVinculoPersona: V.EMPRESA_VINCULADA, tipoDocumento: T.RUC, documento: "20123456789", nacionalidad: "Chile" }))
      .toBe("La empresa vinculada debe identificarse con RUT / No domiciliado.");
    expect(validarDocumentoVinculo({ tipoVinculoPersona: V.GERENTE, tipoDocumento: T.DNI, documento: "1234", nacionalidad: "Perú" }))
      .toBe("El DNI debe tener 8 dígitos.");
  });
});
