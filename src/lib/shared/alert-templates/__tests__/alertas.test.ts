import { describe, expect, it } from "vitest";
import { ALERTA_CLAVES, getAlertaPlantilla, localizarAlerta } from "../index";

describe("alert-templates (campana es/en)", () => {
  it("renderiza la nueva solicitud en espanol e ingles", () => {
    const es = getAlertaPlantilla(ALERTA_CLAVES.NUEVA_SOLICITUD_REVISION, "es", { stands: "A-1, A-2" });
    expect(es?.titulo).toBe("Nueva solicitud para revision");
    expect(es?.mensaje).toContain("A-1, A-2");

    const en = getAlertaPlantilla(ALERTA_CLAVES.NUEVA_SOLICITUD_REVISION, "en", { stands: "A-1, A-2" });
    expect(en?.titulo).toBe("New request for review");
    expect(en?.mensaje).toContain("A-1, A-2");
  });

  it("interpola el total y traduce el area del turno", () => {
    const multiple = getAlertaPlantilla(ALERTA_CLAVES.SOLICITUD_MULTIPLE_CLIENTE, "es", { total: 3, stands: "A" });
    expect(multiple?.mensaje).toContain("3 stands");

    const en = getAlertaPlantilla(ALERTA_CLAVES.TURNO_REVISION, "en", { area: "asociado", stands: "A" });
    expect(en?.titulo).toBe("Review turn - Associate");

    const es = getAlertaPlantilla(ALERTA_CLAVES.TURNO_REVISION, "es", { area: "asociado", stands: "A" });
    expect(es?.titulo).toBe("Turno de revision - Asociado");
  });

  it("idioma invalido o nulo cae a espanol", () => {
    const es = getAlertaPlantilla(ALERTA_CLAVES.REVISION_COMPLETADA, "es", { stands: "A" });
    expect(getAlertaPlantilla(ALERTA_CLAVES.REVISION_COMPLETADA, null, { stands: "A" })).toEqual(es);
    expect(getAlertaPlantilla(ALERTA_CLAVES.REVISION_COMPLETADA, "pt", { stands: "A" })).toEqual(es);
  });

  it("contrato actualizado por cambio de cuotas: pide firmar sin mencionar fechas ni montos", () => {
    const es = getAlertaPlantilla(ALERTA_CLAVES.CONTRATO_CUOTAS_ACTUALIZADAS, "es", { stands: "A-1" });
    expect(es?.mensaje).toContain("A-1");
    expect(es?.mensaje).toContain("fírmalo");
    expect(getAlertaPlantilla(ALERTA_CLAVES.CONTRATO_CUOTAS_ACTUALIZADAS, "en", { stands: "A-1" })?.mensaje).toContain("sign it");
  });

  it("localizarAlerta usa la plantilla y cae al texto guardado (legacy)", () => {
    const fila = { clave: ALERTA_CLAVES.CONTRATO_FIRMADO_SUBIDO, datos: { stands: "B-1" }, titulo: "x", mensaje: "y" };
    expect(localizarAlerta(fila, "en").titulo).toBe("Signed contract uploaded");
    expect(localizarAlerta(fila, "es").mensaje).toContain("B-1");

    const legacy = { clave: null, datos: null, titulo: "Viejo", mensaje: "Texto" };
    expect(localizarAlerta(legacy, "en")).toEqual({ titulo: "Viejo", mensaje: "Texto" });

    const desconocida = { clave: "clave-inexistente", datos: {}, titulo: "Guardado", mensaje: "Guardado" };
    expect(localizarAlerta(desconocida, "en")).toEqual({ titulo: "Guardado", mensaje: "Guardado" });
  });
});

describe("alerta de rechazo del SGC (D8)", () => {
  it("dice que el area legal rechazo e incluye el motivo, sin listar documentos", () => {
    const es = getAlertaPlantilla(ALERTA_CLAVES.SGC_RECHAZADO, "es", { stands: "836", motivo: "La empresa no cuenta con RUC activo." });
    expect(es?.titulo).toBe("Solicitud rechazada por el área legal");
    expect(es?.mensaje).toContain("rechazó la solicitud 836");
    expect(es?.mensaje).toContain("Motivo: La empresa no cuenta con RUC activo.");
    expect(es?.mensaje).not.toContain("Documentos de la solicitud");
    const sinMotivo = getAlertaPlantilla(ALERTA_CLAVES.SGC_RECHAZADO, "en", { stands: "836", motivo: null });
    expect(sinMotivo?.mensaje).not.toContain("Reason:");
  });
});

describe("alerta de rechazo: puntuacion del motivo", () => {
  it("agrega punto si el motivo libre no termina en puntuacion", () => {
    const es = getAlertaPlantilla(ALERTA_CLAVES.SGC_RECHAZADO, "es", { stands: "836", motivo: "Falta RUC activo" });
    expect(es?.mensaje).toContain("Motivo: Falta RUC activo. Corrige");
  });
});
