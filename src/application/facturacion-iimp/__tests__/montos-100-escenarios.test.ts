/**
 * 100 escenarios de montos, de punta a punta, para las dos pantallas que tocan las cuotas:
 *
 * - /dashboard/solicitud-auspicios + /dashboard/facturacion-auspicios (stands y/o auspicios, cuotas por MONTO sin IGV):
 *   resumen del wizard = calculo del servidor; el editor (misma logica que la pantalla) fija los montos tecleados; el
 *   servidor crea el plan con esos montos al centavo (porcentaje con 2 decimales, informativo); "Editar reserva" sin
 *   cambios no mueve nada; Facturacion valida el plan; el modal "Solicitar factura" reparte cada cuota por concepto; y el
 *   envio/lectura del SIE se arma sin errores, con Porcentaje ENTERO (el SIE rechaza decimales) y la base exacta.
 *
 * - /dashboard/reservar-empresa (pabellones internacionales, cuotas por PORCENTAJE): todo sigue igual que antes. Las
 *   cuotas que viajan al SIE son identicas a las de la version anterior (copia literal del algoritmo previo).
 *
 * Los escenarios salen de un PRNG determinista: siempre son los mismos 100.
 */
import { describe, expect, it, vi } from "vitest";
import {
  MAX_CUOTAS_PERSONALIZADAS,
  MODOS_CUOTAS,
  MONEDAS,
  TIPOS_DESCUENTO,
  TIPOS_SOLICITUD,
  type TipoDescuentoGlobal,
} from "@/lib/shared/constants";
import type { PlanCuotasSolicitud } from "@/domain/models/entities";
import type { ReservaIimpCuotaInput } from "@/domain/ports/reserva-iimp-client";
import type { IFacturacionRepository } from "@/domain/ports/facturacion-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { IPersonaClient } from "@/domain/ports/persona-client";
import type { IConsultaDocumentoClient } from "@/domain/ports/consulta-documento-client";
import type { IReservaIimpClient } from "@/domain/ports/reserva-iimp-client";
import { aplicarDescuentoMonto, aplicarDescuentoNeto, calcularImportes, redondear2 } from "@/lib/shared/utils/importes";
import { convertirImporteEntreMonedas, convertirNeto, type MonedaContrato } from "@/lib/shared/utils/moneda";
import {
  calcularCuotasPorMonto,
  fechasCuotasEstructuralmenteValidas,
  planCuotasConFechas,
  porcentajesEquitativos,
  porcentajesValidos,
  sumarPorcentajes,
  tieneDecimalesMaximos,
  validarPlanFacturacion,
} from "@/lib/shared/utils/cuotas";
import { calcularResumenSolicitudAuspicios } from "@/lib/shared/utils/resumen-solicitud-auspicios";
import { repartirCuotaPorConcepto, validarFacturaCuota } from "@/lib/shared/utils/division-factura-cuota";
import { crearCuotaFilaInicial, validarFilasCuotas, type CuotaFila } from "@/components/shared/cuotas-editor-filas";
import { dateUtils } from "@/lib/shared/utils/date";
import { agregarCuotaEnFilas, cambiarNetoEnFilas, filasAlAbrir } from "@/components/shared/cuotas-editor-montos-logica";
import { generarContratoSchema } from "@/validators/contratos.validator";
import { reservaAdminAuspicioSchema, reservaAdminSchema } from "@/validators/reserva.validator";
import { planPorMontoSiCorresponde, planPorMontoValidado } from "@/application/contratos/cuotas-por-monto";
import { extensionAuspicios, extensionReserva, pesosConceptosAuspicios } from "../extension-reserva-iimp";
import { SolicitarFacturaApplicationService } from "../solicitar-factura-service";

vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400) {
      super(message);
      this.name = "DomainError";
    }
  },
}));
vi.mock("@/lib/server/email", () => ({ enviarEmailPlantilla: vi.fn(async () => true), sendEmail: vi.fn(async () => true) }));

/* ------------------------------------------------------------------ escenarios ------------------------------------------------------------------ */

function prng(semilla: number): () => number {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Estrategia = "redondos" | "centavos" | "iguales" | "decenas";

interface Escenario {
  id: number;
  nombre: string;
  moneda: MonedaContrato;
  tipoCambio: number | null;
  /** Precio de lista de cada stand, en USD. */
  standsUsd: number[];
  auspicios: Array<{ importe: number; moneda: MonedaContrato }>;
  descuento: { tipo: TipoDescuentoGlobal; valor: number } | null;
  cuotas: number;
  estrategia: Estrategia;
}

const TIPOS_CAMBIO = [3.35, 3.5, 3.75, 3.812];
const ESTRATEGIAS: Estrategia[] = ["redondos", "centavos", "iguales", "decenas"];
const centavos = (v: number) => Math.round(v * 100) / 100;

function generarEscenarios(opciones: { semilla: number; minimo: number; maximo: number; cantidad: number; idInicial: number; casoReal: boolean }): Escenario[] {
  const azar = prng(opciones.semilla);
  /* Neto de lista log-uniforme entre el minimo y el maximo (contratos reales de stands y auspicios). */
  const escala = () => Math.exp(Math.log(opciones.minimo) + azar() * (Math.log(opciones.maximo) - Math.log(opciones.minimo)));
  const lista: Escenario[] = [];
  for (let i = 0; i < opciones.cantidad; i += 1) {
    const moneda: MonedaContrato = i % 4 === 3 ? MONEDAS.PEN : MONEDAS.USD;
    const tipoCambio = moneda === MONEDAS.PEN ? (TIPOS_CAMBIO[i % TIPOS_CAMBIO.length] as number) : null;
    const composicion = i % 3; // 0 solo auspicios, 1 stands + auspicios, 2 solo stands
    const total = escala();
    const nStands = composicion === 0 ? 0 : 1 + Math.floor(azar() * 6);
    const nAuspicios = composicion === 2 ? 0 : 1 + Math.floor(azar() * 4);
    const partes = nStands + nAuspicios;
    const standsUsd = Array.from({ length: nStands }, () => centavos((total / partes) * (0.5 + azar())));
    const auspicios = Array.from({ length: nAuspicios }, (_, k) => ({
      importe: centavos((total / partes) * (0.5 + azar())),
      /* Auspicios en la moneda de la solicitud, y algunos en la otra (se convierten como en el servidor). */
      moneda: (k === 1 && moneda === MONEDAS.PEN ? MONEDAS.USD : moneda) as MonedaContrato,
    }));
    const d = i % 5;
    const descuento: Escenario["descuento"] = d === 2
      ? { tipo: TIPOS_DESCUENTO.PORCENTAJE, valor: Math.round((0.5 + azar() * 29.5) * 100) / 100 }
      : d === 3
        ? { tipo: TIPOS_DESCUENTO.MONTO, valor: centavos(total * 0.3 * azar()) }
        : null;
    lista.push({
      id: opciones.idInicial + i,
      nombre: "",
      moneda,
      tipoCambio,
      standsUsd,
      auspicios,
      descuento,
      cuotas: 1 + (i % MAX_CUOTAS_PERSONALIZADAS),
      estrategia: ESTRATEGIAS[Math.floor(i / 3) % ESTRATEGIAS.length] as Estrategia,
    });
  }
  /* El caso real del cliente: 146,120.00 en 3 cuotas de 48,500 / 48,810 / 48,810. */
  if (opciones.casoReal) {
    lista[0] = { ...lista[0] as Escenario, moneda: MONEDAS.USD, tipoCambio: null, standsUsd: [], auspicios: [{ importe: 146120, moneda: MONEDAS.USD }], descuento: null, cuotas: 3 };
  }
  return lista.map((e) => ({
    ...e,
    nombre: `#${e.id} ${e.moneda} ${e.standsUsd.length} stands + ${e.auspicios.length} auspicios, ${e.descuento ? e.descuento.tipo : "sin descuento"}, ${e.cuotas} cuota(s) ${e.estrategia}`,
  }));
}

const ESCENARIOS = generarEscenarios({ semilla: 20261203, minimo: 1_000, maximo: 900_000, cantidad: 100, idInicial: 1, casoReal: true });
/* Contratos de mas de un millon: el flujo de las pantallas debe cuadrar igual; el SIE se mide aparte (ver abajo). */
const ESCENARIOS_ALTOS = generarEscenarios({ semilla: 7_777_777, minimo: 1_000_000, maximo: 9_900_000, cantidad: 20, idInicial: 101, casoReal: false });
/* Vencimientos mensuales desde el mes siguiente (relativos a hoy: la prueba no caduca). */
const FECHAS = Array.from({ length: MAX_CUOTAS_PERSONALIZADAS }, (_, k) => dateUtils.inputValue(dateUtils.addMonths(new Date(), k + 1)));

/** Montos sin IGV que el usuario reparte (en centavos): suman exactamente el neto y cada uno es >= 1.00 (o el neto si es una cuota). */
function netosPactadosC(netoC: number, n: number, estrategia: Estrategia, id: number): number[] {
  if (n === 1) return [netoC];
  if (id === 1) return [4_850_000, 4_881_000, 4_881_000];
  const azar = prng(id * 7919);
  const pesos = Array.from({ length: n }, () => 0.5 + azar());
  const suma = pesos.reduce((a, b) => a + b, 0);
  const paso = estrategia === "redondos" ? 100_00 : estrategia === "decenas" ? 10_00 : 1;
  const partes: number[] = [];
  let acumulado = 0;
  for (let k = 0; k < n - 1; k += 1) {
    const ideal = estrategia === "iguales" ? netoC / n : (netoC * (pesos[k] as number)) / suma;
    const parte = Math.max(100, Math.floor(ideal / paso) * paso || 100);
    partes.push(parte);
    acumulado += parte;
  }
  partes.push(netoC - acumulado);
  return partes;
}

/* ------------------------------------------------------------------ mismos calculos que el servidor ------------------------------------------------------------------ */

/** Lo que `ReservaApplicationService` calcula al crear la solicitud (neto de lista, descuento, importes). */
function calculoServidor(e: Escenario) {
  const auspiciosContrato = e.auspicios.map((a) => convertirImporteEntreMonedas(a.importe, a.moneda, e.moneda, e.tipoCambio ?? 3.75));
  const netoAuspicios = redondear2(auspiciosContrato.reduce((s, a) => s + a, 0));
  const netoUsd = e.standsUsd.reduce((s, p) => s + p, 0);
  const netoLista = redondear2(convertirNeto(netoUsd, e.moneda, e.tipoCambio) + netoAuspicios);
  const neto = e.descuento?.tipo === TIPOS_DESCUENTO.MONTO
    ? aplicarDescuentoMonto(netoLista, e.descuento.valor)
    : aplicarDescuentoNeto(netoLista, e.descuento?.valor ?? 0);
  return { auspiciosContrato, netoLista, neto, importes: calcularImportes(neto) };
}

/** Algoritmo de `cuotasDeReserva` ANTERIOR a este cambio (copia literal): porcentajes enteros, la ultima absorbe. */
function cuotasDeReservaAnterior(cuotasPlan: Array<{ porcentaje: number; fechaVencimiento: string | null }>): ReservaIimpCuotaInput[] {
  const porcentajes = cuotasPlan.map((c) => Math.round(c.porcentaje));
  if (porcentajes.some((p) => p <= 0)) throw new Error("Los porcentajes de las cuotas deben ser enteros positivos");
  const ultimoIdx = porcentajes.length - 1;
  const ultimoAjustado = (porcentajes[ultimoIdx] ?? 0) + (100 - porcentajes.reduce((s, p) => s + p, 0));
  if (ultimoAjustado <= 0) throw new Error("No se pudo ajustar el plan de cuotas a porcentajes enteros");
  porcentajes[ultimoIdx] = ultimoAjustado;
  return cuotasPlan.map((c, i) => ({ porcentaje: porcentajes[i] ?? 1, fecha: (c.fechaVencimiento ?? "").slice(0, 10) }));
}

const servicioFactura = new SolicitarFacturaApplicationService(
  {} as IFacturacionRepository, {} as ISolicitudesRepository, {} as IAuthRepository, {} as IEmpresaRepository,
  {} as IReservaIimpClient, {} as IPersonaClient, {} as IConsultaDocumentoClient,
);
const cuotasDeReserva = (tipoSolicitud: string | null, plan: PlanCuotasSolicitud): ReservaIimpCuotaInput[] =>
  (servicioFactura as unknown as { cuotasDeReserva: (d: unknown) => ReservaIimpCuotaInput[] }).cuotasDeReserva({ tipoSolicitud, planCuotas: plan });

const aC = (v: number | string) => Math.round(Number(v) * 100);
const UUID = "11111111-1111-4111-8111-111111111111";

/* ------------------------------------------------------------------ stands y auspicios ------------------------------------------------------------------ */

/** Recorre el flujo completo de stands y auspicios para un escenario: todo debe pasar y cuadrar al centavo. */
function verificarAuspicios(e: Escenario): void {
    const servidor = calculoServidor(e);
    const total = servidor.importes.total;
    const montoNeto = servidor.importes.valorVenta;

    /* 1. Wizard: el resumen que ve el usuario es el calculo del servidor. */
    const resumen = calcularResumenSolicitudAuspicios({
      netoStandsUsd: e.standsUsd.reduce((s, p) => s + p, 0),
      auspicios: e.auspicios,
      moneda: e.moneda,
      tipoCambio: e.tipoCambio ?? 3.75,
      descuento: e.descuento,
    });
    expect(resumen.neto).toBe(servidor.neto);
    expect(resumen.importes.total).toBe(total);

    /* 2. Editor por monto (misma logica que la pantalla): agrega las cuotas y teclea los montos sin IGV pactados. */
    const pactados = netosPactadosC(aC(montoNeto), e.cuotas, e.estrategia, e.id).map((c) => (c / 100).toFixed(2));
    let filas: CuotaFila[] = filasAlAbrir(crearCuotaFilaInicial(total), montoNeto);
    for (let k = 1; k < e.cuotas; k += 1) filas = agregarCuotaEnFilas(filas, montoNeto);
    for (let k = 0; k < e.cuotas - 1; k += 1) filas = cambiarNetoEnFilas(filas, k, pactados[k] as string, montoNeto);
    filas = filas.map((fila, k) => ({ ...fila, fecha: FECHAS[k] as string }));
    /* La ultima cuota recibe sola lo que falta, y todo cuadra. */
    expect(filas.map((f) => f.neto)).toEqual(pactados);
    expect(validarFilasCuotas(filas, montoNeto)).toBe(true);
    /* Cada cuota es su neto + su IGV; solo la ultima puede ajustar centavos del redondeo del IGV. */
    filas.slice(0, -1).forEach((f) => expect(aC(f.monto)).toBe(aC(calcularImportes(Number(f.neto)).total)));
    expect(filas.every((f) => tieneDecimalesMaximos(Number(f.porcentaje), 2))).toBe(true);
    const montosPantalla = filas.map((f) => aC(f.monto));

    /* 3. Alta (POST reserva con auspicios): el validador acepta y el servidor arma el plan por monto con los mismos montos. */
    const cuotasEnviadas = filas.map((f) => ({ porcentaje: Number(f.porcentaje), fechaVencimiento: f.fecha, montoNeto: Number(f.neto) }));
    const alta = reservaAdminAuspicioSchema.safeParse({
      eventoId: UUID,
      empresaRuc: "20601234567",
      standIds: e.standsUsd.map((_, k) => `stand-${k}`),
      auspicios: e.auspicios.map((a, k) => ({ tipoEvento: 1, codigoEvento: 1, codAuspicio: k + 1, nombre: `Auspicio ${k + 1}`, tipo: "ORO", importe: a.importe, moneda: a.moneda })),
      moneda: e.moneda,
      ...(e.descuento?.tipo === TIPOS_DESCUENTO.MONTO ? { descuentoMonto: e.descuento.valor } : {}),
      ...(e.descuento?.tipo === TIPOS_DESCUENTO.PORCENTAJE ? { descuentoPorcentaje: e.descuento.valor } : {}),
      cuotas: cuotasEnviadas,
    });
    expect(alta.success).toBe(true);
    const porcentajes = cuotasEnviadas.map((c) => c.porcentaje);
    expect(porcentajesValidos(porcentajes, MAX_CUOTAS_PERSONALIZADAS)).toBe(true);
    expect(fechasCuotasEstructuralmenteValidas(cuotasEnviadas.map((c) => c.fechaVencimiento))).toBe(true);
    const porMonto = planPorMontoSiCorresponde(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, cuotasEnviadas, montoNeto, e.moneda);
    expect(porMonto?.modoCuotas).toBe(MODOS_CUOTAS.MONTO);
    const planServidor = porMonto?.cuotas ?? [];
    expect(planServidor.map((c) => aC(c.monto))).toEqual(montosPantalla);
    expect(planServidor.map((c) => c.porcentaje)).toEqual(porcentajes);
    expect(planServidor.map((c) => (c.montoNeto ?? 0).toFixed(2))).toEqual(pactados);
    expect(planServidor.reduce((s, c) => s + aC(c.monto), 0)).toBe(aC(total));
    expect(planServidor.every((c) => c.monto > 0)).toBe(true);

    const plan: PlanCuotasSolicitud = {
      modalidad: "personalizado",
      modoCuotas: MODOS_CUOTAS.MONTO,
      cuotas: planServidor,
      moneda: e.moneda,
      tipoCambio: e.tipoCambio ?? 1,
      descuentoTipo: e.descuento?.tipo ?? TIPOS_DESCUENTO.PORCENTAJE,
      descuentoValor: e.descuento?.valor ?? 0,
      descuentoPorcentaje: e.descuento?.tipo === TIPOS_DESCUENTO.PORCENTAJE ? e.descuento.valor : 0,
      netoLista: servidor.netoLista,
      descuentoMonto: redondear2(servidor.netoLista - servidor.neto),
      netoDescontado: servidor.neto,
      igv: servidor.importes.igv,
      total,
    };

    /* 4. "Editar reserva (3 pasos)": abrir y guardar sin cambios no mueve ni un centavo; el validador lo acepta. */
    /* Mismas filas que arma `filasDesdePlan` del wizard (con el monto sin IGV guardado). */
    const filasPlan: CuotaFila[] = planServidor.map((c) => ({
      fecha: c.fechaVencimiento ?? "",
      porcentaje: String(c.porcentaje),
      monto: c.monto.toFixed(2),
      ...(c.montoNeto !== undefined ? { neto: c.montoNeto.toFixed(2) } : {}),
    }));
    const reabiertas = filasAlAbrir(filasPlan, montoNeto);
    expect(reabiertas.map((f) => Number(f.porcentaje))).toEqual(porcentajes);
    expect(reabiertas.map((f) => aC(f.monto))).toEqual(montosPantalla);
    expect(reabiertas.map((f) => f.neto)).toEqual(pactados);
    expect(validarFilasCuotas(reabiertas, montoNeto)).toBe(true);
    /* Misma condicion que habilita "Guardar" en EditarReservaEmpresaWizard. */
    const porcentajesFilas = reabiertas.map((f) => Number(f.porcentaje) || 0);
    expect(
      reabiertas.length > 0 &&
      porcentajesValidos(porcentajesFilas, reabiertas.length) &&
      sumarPorcentajes(porcentajesFilas) === 100 &&
      calcularCuotasPorMonto(reabiertas.map((f) => Number(f.neto)), montoNeto).cuadra &&
      reabiertas.every((f) => f.fecha.trim() !== ""),
    ).toBe(true);
    const cuotasRegeneradas = reabiertas.map((f) => ({ porcentaje: Number(f.porcentaje), fechaVencimiento: f.fecha, montoNeto: Number(f.neto) }));
    expect(generarContratoSchema.safeParse({ solicitudId: UUID, cuotas: cuotasRegeneradas }).success).toBe(true);
    /* Regenerar el contrato recalcula desde los montos sin IGV guardados: mismos montos. */
    expect(planPorMontoValidado(cuotasRegeneradas, montoNeto, e.moneda).map((c) => aC(c.monto))).toEqual(montosPantalla);

    /* 5. Facturacion: el plan pasa la validacion con que se crea la orden de cobro. */
    expect(aC(validarPlanFacturacion(plan))).toBe(aC(total));

    /* 6. Modal "Solicitar factura": cada cuota se reparte por concepto y la factura suma exactamente la cuota. */
    const auspiciosPlan = e.auspicios.map((_, k) => ({ codAuspicio: k + 1, nombre: `Auspicio ${k + 1}`, tipo: "ORO", importeContrato: servidor.auspiciosContrato[k] as number }));
    const pesos = pesosConceptosAuspicios({ plan, auspicios: auspiciosPlan, cantidadStands: e.standsUsd.length });
    const divisionesPorCuota = new Map<number, Array<{ concepto: string; monto: number; descripcion: string | null }>>();
    planServidor.forEach((cuota) => {
      const lineas = repartirCuotaPorConcepto(cuota.monto, pesos);
      expect(lineas.length).toBeGreaterThan(0);
      expect(validarFacturaCuota(cuota.monto, lineas)).toBeNull();
      expect(lineas.reduce((s, l) => s + aC(l.monto), 0)).toBe(aC(cuota.monto));
      divisionesPorCuota.set(cuota.numero, lineas.map((l) => ({ concepto: l.concepto, monto: l.monto, descripcion: null })));
    });

    /* 7. SIE (envio con la bandera encendida y lectura de la solicitud vigente): se arma sin errores y cuadra. */
    const cuotasSie = cuotasDeReserva(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, plan);
    /* El SIE rechaza decimales ("Cuotas[n].Porcentaje debe ser un entero mayor que 0"). */
    expect(cuotasSie.reduce((s, c) => s + c.porcentaje, 0)).toBe(100);
    expect(cuotasSie.every((c) => Number.isInteger(c.porcentaje) && c.porcentaje > 0)).toBe(true);
    const stands = e.standsUsd.map((precioUsd, k) => ({ codigo: `S${k + 1}`, standCode: `S${k + 1}`, precioUsd }));
    const armarSie = (cuotas: ReservaIimpCuotaInput[], lecturaSie: boolean) => extensionAuspicios({
      moneda: e.moneda,
      tipoCambio: e.tipoCambio,
      plan,
      cuotas,
      cantidadStands: e.standsUsd.length,
      stands,
      auspicios: auspiciosPlan,
      divisionesPorCuota,
      requisitos: null,
      origen: null,
      ahora: new Date("2027-01-01T00:00:00Z"),
      lecturaSie,
      tipoCambioEvento: 3.75,
    });
    const comprobarSie = (r: ReturnType<typeof extensionAuspicios>) => {
      const cuotasR = r.cuotas ?? [];
      expect(cuotasR).toHaveLength(e.cuotas);
      expect(cuotasR.map((c) => aC(c.monto ?? 0))).toEqual(montosPantalla);
      /* La base que se factura en cada cuota es exactamente el monto sin IGV pactado. */
      expect(cuotasR.map((c) => (aC(c.baseImponible ?? 0) / 100).toFixed(2))).toEqual(pactados);
      expect(cuotasR.reduce((s, c) => s + aC(c.monto ?? 0), 0)).toBe(aC(r.comercial?.total ?? 0));
      expect(cuotasR.reduce((s, c) => s + aC(c.baseImponible ?? 0), 0)).toBe(aC(r.comercial?.baseImponible ?? 0));
      for (const c of cuotasR) {
        expect(aC(c.baseImponible ?? 0) + aC(c.igv ?? 0)).toBe(aC(c.monto ?? 0));
        expect((c.conceptos ?? []).reduce((s, l) => s + aC(l.monto), 0)).toBe(aC(c.monto ?? 0));
        expect((c.conceptos ?? []).reduce((s, l) => s + aC(l.baseImponible), 0)).toBe(aC(c.baseImponible ?? 0));
      }
      expect(aC(r.comercial?.total ?? 0)).toBe(aC(total));
    };
    for (const lecturaSie of [false, true]) {
      const r = armarSie(cuotasSie, lecturaSie);
      comprobarSie(r);
      expect((r.cuotas ?? []).map((c) => c.porcentaje)).toEqual(cuotasSie.map((c) => c.porcentaje));
    }
}

describe("stands y auspicios (solicitud-auspicios + facturacion-auspicios): 100 escenarios de montos", () => {
  it("hay 100 escenarios distintos con todas las combinaciones", () => {
    expect(ESCENARIOS).toHaveLength(100);
    expect(new Set(ESCENARIOS.map((e) => JSON.stringify([e.standsUsd, e.auspicios, e.descuento]))).size).toBe(100);
    expect(new Set(ESCENARIOS.map((e) => e.moneda))).toEqual(new Set([MONEDAS.USD, MONEDAS.PEN]));
    expect(new Set(ESCENARIOS.map((e) => e.cuotas)).size).toBe(MAX_CUOTAS_PERSONALIZADAS);
    expect(new Set(ESCENARIOS.map((e) => e.descuento?.tipo ?? "ninguno"))).toEqual(new Set(["ninguno", TIPOS_DESCUENTO.PORCENTAJE, TIPOS_DESCUENTO.MONTO]));
    expect(new Set(ESCENARIOS.map((e) => e.estrategia))).toEqual(new Set(ESTRATEGIAS));
    expect(ESCENARIOS.some((e) => e.standsUsd.length === 0)).toBe(true);
    expect(ESCENARIOS.some((e) => e.auspicios.length === 0)).toBe(true);
    expect(ESCENARIOS.some((e) => e.standsUsd.length > 0 && e.auspicios.length > 0)).toBe(true);
    const netos = ESCENARIOS.map((e) => calculoServidor(e).neto);
    expect(Math.min(...netos)).toBeLessThan(5_000);
    expect(Math.max(...netos)).toBeGreaterThan(500_000);
  });

  it.each(ESCENARIOS)("$nombre", (e) => {
    verificarAuspicios(e);
  });
});

describe("stands y auspicios por encima de 1 millon: mismo flujo, todo cuadra", () => {
  it.each(ESCENARIOS_ALTOS)("$nombre", (e) => {
    verificarAuspicios(e);
  });
});

/* ------------------------------------------------------------------ pabellones internacionales ------------------------------------------------------------------ */

/** Porcentajes que se usan en reservar-empresa: modalidades fijas, equitativos de 2 decimales y personalizados de 2 decimales. */
function porcentajesPi(e: Escenario): number[] {
  const n = e.cuotas;
  const tipo = e.id % 3;
  if (n === 1) return [100];
  if (tipo === 0 && n === 2) return [50, 50];
  if (tipo === 0 && n === 3) return [40, 30, 30];
  if (tipo === 0 || tipo === 1) return porcentajesEquitativos(n);
  /* Personalizado de 2 decimales que suma 100. */
  const azar = prng(e.id * 104729);
  const pesos = Array.from({ length: n }, () => 0.5 + azar());
  const suma = pesos.reduce((a, b) => a + b, 0);
  const p = pesos.slice(0, -1).map((w) => Math.floor((w / suma) * 10000) / 100);
  p.push(redondear2(100 - p.reduce((a, b) => a + b, 0)));
  return p;
}

describe("pabellones internacionales (reservar-empresa): 100 escenarios, mismo comportamiento que antes", () => {
  const ESCENARIOS_PI = ESCENARIOS.map((e) => {
    const standsUsd = e.standsUsd.length > 0 ? e.standsUsd : [e.auspicios[0]?.importe ?? 1000];
    const plan = porcentajesPi(e).join(" / ");
    return { ...e, auspicios: [], standsUsd, nombre: `#${e.id} ${e.moneda} ${standsUsd.length} stands, ${e.descuento ? e.descuento.tipo : "sin descuento"}, ${plan} %` };
  });

  it.each(ESCENARIOS_PI)("$nombre", (e) => {
    const porcentajes = porcentajesPi(e);
    const servidor = calculoServidor(e);
    const total = servidor.importes.total;

    /* 1. Editor por porcentaje (el de siempre) acepta el cronograma. */
    const filas: CuotaFila[] = porcentajes.map((p, k) => ({ fecha: FECHAS[k] as string, porcentaje: String(p), monto: "" }));
    expect(validarFilasCuotas(filas)).toBe(true);

    /* 2. Alta (POST reserva administrativa): el validador acepta. */
    const alta = reservaAdminSchema.safeParse({
      eventoId: UUID,
      empresaRuc: "20601234567",
      standIds: e.standsUsd.map((_, k) => `stand-${k}`),
      moneda: e.moneda,
      ...(e.descuento?.tipo === TIPOS_DESCUENTO.MONTO ? { descuentoMonto: e.descuento.valor } : {}),
      ...(e.descuento?.tipo === TIPOS_DESCUENTO.PORCENTAJE ? { descuentoPorcentaje: e.descuento.valor } : {}),
      cuotas: porcentajes.map((porcentaje, k) => ({ porcentaje, fechaVencimiento: FECHAS[k] })),
    });
    expect(alta.success).toBe(true);

    /* 3. Plan del servidor: suma exacta y pasa la validacion de Facturacion. */
    const plan = planCuotasConFechas(total, porcentajes, FECHAS.slice(0, e.cuotas));
    expect(plan.reduce((s, c) => s + aC(c.monto), 0)).toBe(aC(total));
    expect(aC(validarPlanFacturacion({ cuotas: plan }))).toBe(aC(total));

    /* 4. Contrato: 2 decimales se aceptan como siempre (el limite de 2 decimales sigue vigente para pabellones). */
    expect(generarContratoSchema.safeParse({ solicitudId: UUID, cuotas: porcentajes.map((porcentaje, k) => ({ porcentaje, fechaVencimiento: FECHAS[k] })) }).success).toBe(true);
    expect(porcentajes.every((p) => tieneDecimalesMaximos(p, 2))).toBe(true);

    /* 5. SIE: las cuotas que viajan son IDENTICAS a las de la version anterior. */
    const planSolicitud: PlanCuotasSolicitud = {
      modalidad: "personalizado",
      cuotas: plan,
      moneda: e.moneda,
      tipoCambio: e.tipoCambio ?? 1,
      descuentoTipo: e.descuento?.tipo ?? TIPOS_DESCUENTO.PORCENTAJE,
      descuentoValor: e.descuento?.valor ?? 0,
      netoLista: servidor.netoLista,
      descuentoMonto: redondear2(servidor.netoLista - servidor.neto),
      netoDescontado: servidor.neto,
      igv: servidor.importes.igv,
      total,
    };
    const ahora = cuotasDeReserva(TIPOS_SOLICITUD.RESERVA_EMPRESA, planSolicitud);
    expect(ahora).toEqual(cuotasDeReservaAnterior(plan));
    expect(ahora.every((c) => Number.isInteger(c.porcentaje))).toBe(true);

    /* Con porcentajes enteros el envio al SIE se arma y cuadra (igual que antes). */
    if (porcentajes.every((p) => Number.isInteger(p))) {
      const stands = e.standsUsd.map((precioUsd, k) => ({ codigo: `S${k + 1}`, standCode: `S${k + 1}`, precioUsd }));
      const r = extensionReserva({
        moneda: e.moneda,
        tipoCambio: e.tipoCambio,
        plan: planSolicitud,
        cuotas: ahora,
        stands,
        interna: true,
        requisitos: null,
        origen: null,
        ahora: new Date("2027-01-01T00:00:00Z"),
      });
      const cuotasR = r.cuotas ?? [];
      expect(cuotasR.reduce((s, c) => s + aC(c.monto ?? 0), 0)).toBe(aC(total));
      expect(cuotasR.reduce((s, c) => s + aC(c.baseImponible ?? 0), 0)).toBe(aC(r.comercial?.baseImponible ?? 0));
    }
  });
});
