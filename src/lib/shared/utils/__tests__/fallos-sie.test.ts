import { describe, expect, it } from "vitest";
import { OPERACIONES_INTENTO_FACTURA, RESULTADOS_INTENTO_FACTURA, TIPOS_FALLO_SIE } from "@/lib/shared/constants";
import { causaTecnicaDeError, clasificarFalloSie, esErrorSinConexion, operacionDeIntento } from "../fallos-sie";

const SIE = RESULTADOS_INTENTO_FACTURA.ERROR_SIE;

describe("clasificarFalloSie", () => {
  it.each([
    // Casos reales de la bitacora de prod (dic-2026).
    [{ httpStatus: 409, mensaje: "No hay tipo de cambio del dia (ni en el IIMP ni en SAP) para la cuenta corriente. No se reservo ninguno." }, TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO],
    [{ httpStatus: null, mensaje: "fetch failed" }, TIPOS_FALLO_SIE.SIN_CONEXION],
    [{ httpStatus: null, mensaje: "fetch failed · causa: ECONNREFUSED: connect ECONNREFUSED 10.0.0.1:8443 · sin respuesta tras 0.2 s" }, TIPOS_FALLO_SIE.SIN_CONEXION],
    [{ httpStatus: 500, mensaje: "Error del API de reserva del IIMP (29cc80b2)" }, TIPOS_FALLO_SIE.ERROR_INTERNO],
    [{ httpStatus: 409, mensaje: "La solicitud CTRS-e1e0 ya tiene la reserva del evento 2/19 (cuenta corriente 46). No se reservo de nuevo." }, TIPOS_FALLO_SIE.CONFLICTO],
    [{ httpStatus: 400, mensaje: "El campo Pais no tiene un valor valido: debe ser un numero (se recibio «DE»)" }, TIPOS_FALLO_SIE.DATOS_RECHAZADOS],
    [{ httpStatus: 429, mensaje: "Demasiadas solicitudes" }, TIPOS_FALLO_SIE.SATURADO],
    [{ httpStatus: 401, mensaje: "Token invalido" }, TIPOS_FALLO_SIE.AUTENTICACION],
    [{ httpStatus: 502, mensaje: "Error del API de reserva del IIMP" }, TIPOS_FALLO_SIE.ERROR_INTERNO],
    [{ httpStatus: null, mensaje: "algo raro" }, TIPOS_FALLO_SIE.OTRO],
  ])("%o -> %s", (fallo, esperado) => {
    expect(clasificarFalloSie({ resultado: SIE, ...fallo })).toBe(esperado);
  });

  it("el SIE registro pero fallo el guardado local: guardado_local aunque el mensaje parezca de red", () => {
    expect(clasificarFalloSie({ resultado: RESULTADOS_INTENTO_FACTURA.ERROR_POSTERIOR, httpStatus: null, mensaje: "socket hang up" })).toBe(TIPOS_FALLO_SIE.GUARDADO_LOCAL);
  });
});

describe("causaTecnicaDeError", () => {
  it("lee el codigo y el mensaje de la causa de undici (fetch failed)", () => {
    const error = Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(new Error("connect ETIMEDOUT 190.1.1.1:8443"), { code: "ETIMEDOUT" }),
    });
    expect(causaTecnicaDeError(error)).toBe("ETIMEDOUT: connect ETIMEDOUT 190.1.1.1:8443");
  });

  it("sin causa devuelve null", () => {
    expect(causaTecnicaDeError(new Error("x"))).toBeNull();
    expect(causaTecnicaDeError("texto")).toBeNull();
  });
});

describe("esErrorSinConexion", () => {
  it("fetch failed, AbortError y TimeoutError son errores de conexion", () => {
    expect(esErrorSinConexion(new TypeError("fetch failed"))).toBe(true);
    expect(esErrorSinConexion(Object.assign(new Error("aborted"), { name: "AbortError" }))).toBe(true);
    expect(esErrorSinConexion(Object.assign(new Error("timeout"), { name: "TimeoutError" }))).toBe(true);
  });

  it("un error HTTP del SIE no es de conexion", () => {
    expect(esErrorSinConexion(Object.assign(new Error("Error del API de reserva del IIMP"), { status: 502 }))).toBe(false);
    expect(esErrorSinConexion(null)).toBe(false);
  });
});

describe("operacionDeIntento", () => {
  it("sin marca es solicitar factura; con marca, completar requisitos", () => {
    expect(operacionDeIntento({ numeroSolicitud: "CTRS-1", stands: ["1"] })).toBe(OPERACIONES_INTENTO_FACTURA.SOLICITAR_FACTURA);
    expect(operacionDeIntento(null)).toBe(OPERACIONES_INTENTO_FACTURA.SOLICITAR_FACTURA);
    expect(operacionDeIntento({ operacion: OPERACIONES_INTENTO_FACTURA.COMPLETAR_REQUISITOS })).toBe(OPERACIONES_INTENTO_FACTURA.COMPLETAR_REQUISITOS);
  });
});
