import { describe, expect, it } from "vitest";
import {
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_PAGO_SOLICITUD,
  ESTADOS_SOLICITUD,
  MOTIVOS_EDICION_CUOTAS_SOLICITUD as MOTIVOS,
  MOTIVOS_EDICION_CUOTAS_SOLICITUD_MENSAJES,
  ORIGENES_DOCUMENTO,
  PERMISSIONS,
  RESULTADOS_APROBACION,
  REVISION_AREAS,
  TIPOS_DOCUMENTO_SOLICITUD,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";
import {
  cuotasNuevasParaContrato,
  efectoContratoEdicionCuotas,
  facturacionSinMovimiento,
  mensajeTotalFacturacionDistinto,
  motivoNoEditarCuotasSolicitud,
  porcentajesCronogramaSolicitud,
  puedeEditarCuotasSolicitud,
  type SolicitudEdicionCuotasLike,
} from "../edicion-cuotas-solicitud";

const asociado = (estado: string) => [{ area: REVISION_AREAS.ASOCIADO, estado }];

function solicitud(cambios: Partial<SolicitudEdicionCuotasLike> = {}): SolicitudEdicionCuotasLike {
  return {
    tipo: null,
    flgActivo: true,
    estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
    revisiones: asociado(RESULTADOS_APROBACION.PENDIENTE),
    sgcEstadoEnvio: null,
    sgcLifecycleStatus: null,
    sgcDocumentosEnviados: false,
    tieneFacturacion: false,
    estadoPago: null,
    planCuotas: { cuotas: [{}] },
    ...cambios,
  };
}

describe("cuotasNuevasParaContrato", () => {
  const TOTAL = 38183.86;
  const FECHAS = ["2026-12-24", "2027-07-15"];
  const plan = (montos: number[]) => montos.map((monto, i) => ({ numero: i + 1, monto, fechaVencimiento: FECHAS[i] ?? null }));
  const vigentes = [{ numero: 1, monto: 25273.9, porcentaje: 66.19 }, { numero: 2, monto: 12909.96, porcentaje: 33.81 }];

  it("pabellon: el monto que no sale de ningun porcentaje viaja exacto, con el porcentaje informativo", () => {
    expect(cuotasNuevasParaContrato({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA, vigentes, nuevas: plan([22745.69, 15438.17]), total: TOTAL })).toEqual([
      { porcentaje: 59.57, fechaVencimiento: "2026-12-24", montoConIgv: 22745.69 },
      { porcentaje: 40.43, fechaVencimiento: "2027-07-15", montoConIgv: 15438.17 },
    ]);
  });

  it("pabellon: si el monto sale del porcentaje, el plan sigue por porcentaje (60/40 lo acepta el SIE)", () => {
    expect(cuotasNuevasParaContrato({ tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA, vigentes, nuevas: plan([22910.32, 15273.54]), total: TOTAL })).toEqual([
      { porcentaje: 60, fechaVencimiento: "2026-12-24" },
      { porcentaje: 40, fechaVencimiento: "2027-07-15" },
    ]);
  });

  it("regular: nunca por monto", () => {
    const cuotas = cuotasNuevasParaContrato({ tipo: null, vigentes, nuevas: plan([22745.69, 15438.17]), total: TOTAL });
    expect(cuotas.map((c) => c.porcentaje)).toEqual([60, 40]);
    expect(cuotas.every((c) => c.montoConIgv === undefined)).toBe(true);
  });
});

describe("motivoNoEditarCuotasSolicitud", () => {
  it("pabellon en Facturacion sin movimientos: se puede", () => {
    expect(
      motivoNoEditarCuotasSolicitud(
        solicitud({
          tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA,
          tieneFacturacion: true,
          facturacionConMovimiento: false,
          estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO,
        }),
      ),
    ).toBeNull();
  });

  it("regular pendiente del Asociado, fuera del SGC y con cronograma: se puede", () => {
    expect(motivoNoEditarCuotasSolicitud(solicitud())).toBeNull();
    expect(motivoNoEditarCuotasSolicitud(solicitud({ estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO }))).toBeNull();
  });

  it.each([
    ["pabellon que no esta en Facturacion", { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA }, MOTIVOS.NO_REGULAR],
    [
      "pabellon con movimientos en Facturacion",
      { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA, tieneFacturacion: true, facturacionConMovimiento: true },
      MOTIVOS.EN_FACTURACION,
    ],
    [
      "pabellon aprobado por el Asociado",
      {
        tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA,
        tieneFacturacion: true,
        facturacionConMovimiento: false,
        revisiones: asociado(RESULTADOS_APROBACION.APROBADO),
      },
      MOTIVOS.APROBADA_ASOCIADO,
    ],
    [
      "stands y auspicios en Facturacion sin movimientos",
      { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO, tieneFacturacion: true, facturacionConMovimiento: false },
      MOTIVOS.NO_REGULAR,
    ],
    ["stands y auspicios", { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO }, MOTIVOS.NO_REGULAR],
    ["dada de baja", { flgActivo: false }, MOTIVOS.DADA_DE_BAJA],
    ["rechazada", { estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO }, MOTIVOS.RECHAZADA],
    ["aprobada por el Asociado", { revisiones: asociado(RESULTADOS_APROBACION.APROBADO) }, MOTIVOS.APROBADA_ASOCIADO],
    ["con expediente en el SGC", { sgcEstadoEnvio: "creado" }, MOTIVOS.EN_SGC],
    ["vinculada a mano al SGC", { sgcVinculo: { contractId: "c" } }, MOTIVOS.EN_SGC],
    ["con facturacion sin saber si tiene movimientos", { tieneFacturacion: true }, MOTIVOS.EN_FACTURACION],
    ["con facturacion con movimientos", { tieneFacturacion: true, facturacionConMovimiento: true }, MOTIVOS.EN_FACTURACION],
    [
      "con facturacion sin movimientos pero pagada",
      { tieneFacturacion: true, facturacionConMovimiento: false, estadoPago: ESTADOS_PAGO_SOLICITUD.PAGADO },
      MOTIVOS.EN_FACTURACION,
    ],
    ["en pagado", { tieneFacturacion: true, facturacionConMovimiento: false, estadoSolicitud: ESTADOS_SOLICITUD.PAGADO }, MOTIVOS.EN_FACTURACION],
    ["con estado de pago", { estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO }, MOTIVOS.EN_FACTURACION],
    ["en pendiente de pago", { estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE_PAGO }, MOTIVOS.EN_FACTURACION],
    ["sin cronograma", { planCuotas: null }, MOTIVOS.SIN_CRONOGRAMA],
  ])("%s: no se puede", (_caso, cambios, motivo) => {
    expect(motivoNoEditarCuotasSolicitud(solicitud(cambios as Partial<SolicitudEdicionCuotasLike>))).toBe(motivo);
    expect(MOTIVOS_EDICION_CUOTAS_SOLICITUD_MENSAJES[motivo]).toBeTruthy();
  });

  it("facturacion anticipada (aprobada, en el SGC y ya en Facturacion): manda a Facturacion", () => {
    const anticipada = solicitud({ revisiones: asociado(RESULTADOS_APROBACION.APROBADO), sgcEstadoEnvio: "enviado", tieneFacturacion: true });
    expect(motivoNoEditarCuotasSolicitud(anticipada)).toBe(MOTIVOS.EN_FACTURACION);
  });

  it("en Facturacion sin facturas ni pagos (anticipada, pendiente del Asociado): se puede", () => {
    const enFacturacion = {
      tieneFacturacion: true,
      facturacionConMovimiento: false,
      estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO,
    } satisfies Partial<SolicitudEdicionCuotasLike>;
    expect(motivoNoEditarCuotasSolicitud(solicitud(enFacturacion))).toBeNull();
    expect(motivoNoEditarCuotasSolicitud(solicitud({ ...enFacturacion, estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE_PAGO }))).toBeNull();
    expect(facturacionSinMovimiento(solicitud(enFacturacion))).toBe(true);
  });

  it("en Facturacion sin movimientos pero aprobada por el Asociado o en el SGC: sigue bloqueada por eso", () => {
    const enFacturacion = { tieneFacturacion: true, facturacionConMovimiento: false };
    expect(motivoNoEditarCuotasSolicitud(solicitud({ ...enFacturacion, revisiones: asociado(RESULTADOS_APROBACION.APROBADO) }))).toBe(
      MOTIVOS.APROBADA_ASOCIADO,
    );
    expect(motivoNoEditarCuotasSolicitud(solicitud({ ...enFacturacion, sgcEstadoEnvio: "enviado" }))).toBe(MOTIVOS.EN_SGC);
  });

  it("estado de pago sin cobranza creada: no se sabe que hay en Facturacion", () => {
    const s = solicitud({ estadoPago: ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO, facturacionConMovimiento: false });
    expect(facturacionSinMovimiento(s)).toBe(false);
    expect(motivoNoEditarCuotasSolicitud(s)).toBe(MOTIVOS.EN_FACTURACION);
  });
});

describe("mensajeTotalFacturacionDistinto", () => {
  it("muestra ambos totales con 2 decimales", () => {
    expect(mensajeTotalFacturacionDistinto(1200, 1000)).toBe(
      "El total de Facturación (1200.00) no coincide con el de la solicitud (1000.00): cambia las cuotas desde Facturación.",
    );
  });
});

describe("puedeEditarCuotasSolicitud", () => {
  it("administrador y revisor Asociado; nadie mas", () => {
    expect(puedeEditarCuotasSolicitud([PERMISSIONS.ADMIN_FULL])).toBe(true);
    expect(puedeEditarCuotasSolicitud([PERMISSIONS.SOLICITUDES_UPLOAD])).toBe(true);
    expect(puedeEditarCuotasSolicitud([PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO])).toBe(true);
    expect(puedeEditarCuotasSolicitud([PERMISSIONS.SOLICITUDES_REVIEW_LEGAL, PERMISSIONS.FACTURACION_VIEW])).toBe(false);
    expect(puedeEditarCuotasSolicitud([])).toBe(false);
  });
});

describe("efectoContratoEdicionCuotas", () => {
  const contrato = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, userId: null, origen: ORIGENES_DOCUMENTO.GENERADO };
  const firmado = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO, userId: "u" };

  it("sin contrato no regenera", () => {
    expect(efectoContratoEdicionCuotas([])).toEqual({ regenera: false, firmado: false, subidoComoArchivo: false });
    expect(efectoContratoEdicionCuotas([{ categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO, userId: "u" }]).regenera).toBe(false);
  });

  it("con contrato generado regenera; con firma vigente, pide una nueva", () => {
    expect(efectoContratoEdicionCuotas([contrato])).toEqual({ regenera: true, firmado: false, subidoComoArchivo: false });
    expect(efectoContratoEdicionCuotas([contrato, firmado])).toEqual({ regenera: true, firmado: true, subidoComoArchivo: false });
  });

  it("una firma reemplazada es historial y no cuenta", () => {
    expect(efectoContratoEdicionCuotas([contrato, { ...firmado, estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO }]).firmado).toBe(false);
  });

  it("avisa cuando el contrato vigente se subio como archivo", () => {
    expect(efectoContratoEdicionCuotas([{ ...contrato, origen: ORIGENES_DOCUMENTO.PERSONALIZADO }]).subidoComoArchivo).toBe(true);
  });
});

describe("porcentajesCronogramaSolicitud", () => {
  const vigentes = [
    { numero: 1, monto: 500, porcentaje: 50 },
    { numero: 2, monto: 500, porcentaje: 50 },
  ];
  const cuota = (numero: number, monto: number) => ({ numero, monto, fechaVencimiento: "2027-03-01" });

  it("cuotas nuevas: porcentajes enteros que suman 100", () => {
    expect(porcentajesCronogramaSolicitud(vigentes, [cuota(1, 300), cuota(2, 300), cuota(3, 400)], 1000)).toEqual([30, 30, 40]);
  });

  it("si el monto no cambia conserva el porcentaje guardado (planes antiguos con decimales)", () => {
    const antiguos = [
      { numero: 1, monto: 333.3, porcentaje: 33.33 },
      { numero: 2, monto: 333.3, porcentaje: 33.33 },
      { numero: 3, monto: 333.4, porcentaje: 33.34 },
    ];
    expect(porcentajesCronogramaSolicitud(antiguos, [cuota(1, 333.3), cuota(2, 333.3), cuota(3, 333.4)], 1000)).toEqual([33.33, 33.33, 33.34]);
  });

  it("la ultima cuota recibe lo que falta para 100", () => {
    const total = 7611.35;
    const porcentajes = porcentajesCronogramaSolicitud([], [cuota(1, 2511.75), cuota(2, 2511.75), cuota(3, 2587.85)], total);
    expect(porcentajes).toEqual([33, 33, 34]);
  });
});
