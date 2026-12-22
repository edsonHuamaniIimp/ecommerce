import { beforeEach, describe, expect, it, vi } from "vitest";

const enviarEmailPlantilla = vi.hoisted(() => vi.fn().mockResolvedValue(true));
vi.mock("@/lib/server/email", () => ({ enviarEmailPlantilla }));
vi.mock("@/application/idioma/resolver-idioma", () => ({ resolverIdiomaDestinatario: vi.fn().mockResolvedValue("es") }));

import { CerrarExpedienteSgcApplicationService, type ActorCierreSgc } from "@/application/sgc-integracion/cerrar-expediente-sgc-service";
import { SgcIntegracionApplicationService } from "@/application/sgc-integracion/sgc-integracion-service";
import type { SolicitudRow } from "@/domain/models/entities";
import { SgcApiError, type SgcCierreEntity, type SgcExpedienteDetalle, type SgcExpedienteEntity } from "@/domain/models/sgc";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { ISgcCierreRepository } from "@/domain/ports/sgc-cierre-repository";
import type { ISgcClient } from "@/domain/ports/sgc-client";
import type { ISgcRepository } from "@/domain/ports/sgc-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import {
  CIERRE_SGC_TEXTOS,
  ESTADOS_CIERRE_SGC,
  PERMISSIONS,
  RESULTADOS_APROBACION,
  REVISION_AREAS,
  SGC_APPROVAL_RESULT,
  SGC_DOCUMENT_CATEGORIES,
  SGC_ESTADO_ENVIO,
  SGC_LIFECYCLE_STATUSES,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";

const SOLICITUD = "11111111-1111-4111-8111-111111111111";
const DTO = { solicitudId: SOLICITUD, url: "/uploads/firmado.pdf", nombre: "contrato firmado.pdf", firmadoCliente: true, firmadoGerencia: true };
const ACTOR: ActorCierreSgc = { email: "asociado@iimp.test", permisos: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO] };
const PDF = new TextEncoder().encode("%PDF-1.7 contrato");
const HECHO = { completedAt: "2026-12-21T20:15:00.000Z", documentVersionId: "version-1", operatorEmail: ACTOR.email, sourceName: "STANDS" };

type Finalizacion = SgcExpedienteDetalle["forcedFinalization"];
const DISPONIBLE: Finalizacion = { available: true, reason: null, completed: null };
const HECHA: Finalizacion = { available: false, reason: "Ya", completed: HECHO };

function enSgc(forcedFinalization: Finalizacion, conContrato = true, lifecycleStatus: string | null = null): SgcExpedienteDetalle {
  return {
    contractId: "contrato-1",
    lifecycleStatus,
    documents: conContrato ? [{ documentId: "doc-1", category: SGC_DOCUMENT_CATEGORIES.CONTRACT, title: "Contrato", currentVersionId: "v0" }] : [],
    history: [],
    forcedFinalization,
  } as unknown as SgcExpedienteDetalle;
}

function armar(opciones: { solicitud?: Partial<SolicitudRow>; asociado?: string } = {}) {
  const detalle = {
    id: SOLICITUD,
    tipo: null,
    flgActivo: true,
    userId: "auth0|cliente",
    email: "cliente@empresa.test",
    empresa: "EMPRESA",
    standCode: "A-1",
    standCodes: ["A-1"],
    revisiones: [{ area: REVISION_AREAS.ASOCIADO, estado: opciones.asociado ?? RESULTADOS_APROBACION.APROBADO, comentario: null }],
    sgcEstadoEnvio: SGC_ESTADO_ENVIO.CREADO,
    sgcLifecycleStatus: null,
    estadoPago: null,
    ...opciones.solicitud,
  } as unknown as SolicitudRow;
  const expediente = {
    id: "exp-1",
    solicitudId: SOLICITUD,
    contractId: "contrato-1",
    lifecycleStatus: null,
    bypassAprobado: false,
    observaciones: null,
    devolucionRequiereCambio: null,
    devolucionMotivo: null,
  } as unknown as SgcExpedienteEntity;

  const solicitudes = {
    detalle: vi.fn().mockResolvedValue(detalle),
    crearOActualizarRevision: vi.fn().mockResolvedValue({}),
    findDocumentoPorHashEnOtraSolicitud: vi.fn().mockResolvedValue(null),
    findNombreUsuario: vi.fn().mockResolvedValue("Cliente"),
    marcarOrdenPago: vi.fn().mockResolvedValue(undefined),
  };
  const sgc = {
    findExpedientePorSolicitud: vi.fn().mockImplementation(async () => ({ ...expediente })),
    actualizarExpediente: vi.fn().mockImplementation(async (_id: string, cambios: Partial<SgcExpedienteEntity>) => Object.assign(expediente, cambios)),
  };
  let guardado: SgcCierreEntity | null = null;
  const cierres = {
    crear: vi.fn().mockImplementation(async (data: object) => {
      guardado = { id: "cierre-1", versionId: null, estado: ESTADOS_CIERRE_SGC.PENDIENTE, ultimoError: null, cerradoAt: null, createdAt: new Date(), ...data } as SgcCierreEntity;
      return { ...guardado };
    }),
    actualizar: vi.fn().mockImplementation(async (_id: string, data: object) => { Object.assign(guardado ?? {}, data); }),
    buscarPorVersion: vi.fn().mockImplementation(async (versionId: string) => (guardado?.versionId === versionId ? { ...guardado } : null)),
    completar: vi.fn().mockImplementation(async () => { Object.assign(guardado ?? {}, { estado: ESTADOS_CIERRE_SGC.CERRADO }); return true; }),
  };
  const client = {
    consultarExpediente: vi.fn().mockResolvedValue(enSgc(DISPONIBLE)),
    reservarSubidaCierre: vi.fn().mockResolvedValue({ uploadUrl: "https://s3.test/x", headers: { a: "b" }, documentId: "doc-1", versionId: "version-1", versionNumber: 2, expiresInSeconds: 300 }),
    transferirArchivo: vi.fn().mockResolvedValue(undefined),
    confirmarSubida: vi.fn().mockResolvedValue({ outcome: SGC_APPROVAL_RESULT.ACCEPTED, previewStatus: null }),
    forzarFinalizado: vi.fn().mockResolvedValue({ contractId: "contrato-1", status: "finalized", forced: true, ...HECHO }),
  };
  const documentos = { leer: vi.fn().mockResolvedValue({ bytes: PDF, mimeType: "application/pdf", fileName: "firmado.pdf" }) };
  const integracion = { estaHabilitado: vi.fn().mockReturnValue(true), subirContratoDeSolicitud: vi.fn().mockResolvedValue({ documentId: "doc-1" }) };
  const ddApto = vi.fn().mockResolvedValue(true);

  const servicio = new CerrarExpedienteSgcApplicationService(
    solicitudes as unknown as ISolicitudesRepository,
    sgc as unknown as ISgcRepository,
    cierres as unknown as ISgcCierreRepository,
    client as unknown as ISgcClient,
    documentos,
    integracion,
    {} as IAuthRepository,
  );
  return {
    servicio, solicitudes, sgc, cierres, client, documentos, integracion, ddApto, expediente,
    guardado: () => guardado,
    cerrar: (dto: Partial<typeof DTO> = {}, actor = ACTOR) => servicio.cerrar({ ...DTO, ...dto }, actor, ddApto),
  };
}

function sinTocarSgc(t: ReturnType<typeof armar>) {
  expect(t.cierres.crear).not.toHaveBeenCalled();
  expect(t.client.reservarSubidaCierre).not.toHaveBeenCalled();
  expect(t.client.forzarFinalizado).not.toHaveBeenCalled();
}

function sinAprobar(t: ReturnType<typeof armar>) {
  expect(t.cierres.completar).not.toHaveBeenCalled();
  expect(t.sgc.actualizarExpediente).not.toHaveBeenCalled();
  expect(t.solicitudes.crearOActualizarRevision).not.toHaveBeenCalled();
  expect(t.solicitudes.marcarOrdenPago).not.toHaveBeenCalled();
  expect(enviarEmailPlantilla).not.toHaveBeenCalled();
}

beforeEach(() => {
  enviarEmailPlantilla.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("CerrarExpedienteSgc: cierre correcto", () => {
  it("envia el PDF, cierra en el SGC y deja la solicitud aprobada, con su contrato y en Facturacion", async () => {
    const t = armar();
    await expect(t.cerrar()).resolves.toEqual({
      cerradoAt: HECHO.completedAt, archivo: DTO.nombre, yaEstabaCerrado: false, solicitudActualizada: true,
    });

    expect(t.client.reservarSubidaCierre).toHaveBeenCalledWith(
      "contrato-1",
      { fileName: DTO.nombre, sizeBytes: PDF.byteLength, checksumSha256: expect.stringMatching(/^[0-9a-f]{64}$/) },
      "stands/forzar/cierre-1/reserva",
    );
    expect(t.client.transferirArchivo).toHaveBeenCalledWith("https://s3.test/x", { a: "b" }, PDF);
    expect(t.client.forzarFinalizado).toHaveBeenCalledWith(
      "contrato-1", { documentVersionId: "version-1", operatorEmail: ACTOR.email }, "stands/forzar/cierre-1/cierre",
    );
    expect(t.cierres.completar).toHaveBeenCalledWith(
      expect.objectContaining({ id: "cierre-1", versionId: "version-1" }),
      { solicitudId: SOLICITUD, userId: "auth0|cliente", cerradoAt: new Date(HECHO.completedAt) },
    );
    expect(t.expediente.lifecycleStatus).toBe(SGC_LIFECYCLE_STATUSES.FINALIZED);
    expect(t.solicitudes.marcarOrdenPago).toHaveBeenCalledWith(SOLICITUD, { automatica: true });
    expect(enviarEmailPlantilla).toHaveBeenCalledTimes(1);
    /* El Asociado ya habia aprobado: se conserva su revision. */
    expect(t.solicitudes.crearOActualizarRevision).not.toHaveBeenCalled();
  });

  it("si la revision del Asociado volvio a pendiente, queda aprobada por quien cerro", async () => {
    const t = armar({ asociado: RESULTADOS_APROBACION.PENDIENTE });
    await t.cerrar();
    expect(t.solicitudes.crearOActualizarRevision).toHaveBeenCalledWith(
      expect.objectContaining({ area: REVISION_AREAS.ASOCIADO, estado: RESULTADOS_APROBACION.APROBADO, reviewerEmail: ACTOR.email }),
    );
  });

  it("sin contrato en el SGC, primero carga el de la solicitud", async () => {
    const t = armar();
    t.client.consultarExpediente
      .mockResolvedValueOnce(enSgc({ available: false, reason: "Sin contrato", completed: null }, false))
      .mockResolvedValueOnce(enSgc(DISPONIBLE));
    await t.cerrar();
    expect(t.integracion.subirContratoDeSolicitud).toHaveBeenCalledWith(SOLICITUD);
    expect(t.client.forzarFinalizado).toHaveBeenCalledTimes(1);
  });

  it("si el aviso del SGC llego antes, no repite el correo", async () => {
    const t = armar();
    t.client.forzarFinalizado.mockImplementation(async () => {
      t.expediente.lifecycleStatus = SGC_LIFECYCLE_STATUSES.FINALIZED;
      return { contractId: "contrato-1", status: "finalized", forced: true, ...HECHO };
    });
    await t.cerrar();
    expect(t.cierres.completar).toHaveBeenCalledTimes(1);
    expect(enviarEmailPlantilla).not.toHaveBeenCalled();
  });
});

describe("CerrarExpedienteSgc: validaciones (no llega al SGC)", () => {
  it.each([
    ["sin permiso", {}, { email: "x@y.test", permisos: [] }, 403],
    ["sin la firma del cliente", { firmadoCliente: false }, ACTOR, 400],
    ["sin la firma de Gerencia", { firmadoGerencia: false }, ACTOR, 400],
  ])("%s", async (_caso, dto, actor, status) => {
    const t = armar();
    await expect(t.cerrar(dto, actor)).rejects.toMatchObject({ status });
    sinTocarSgc(t);
  });

  it.each([
    ["pabellon", { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA }],
    ["auspicio", { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO }],
    ["dada de baja", { flgActivo: false }],
    ["ya aprobada", { sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE }],
    ["sin expediente", { sgcEstadoEnvio: null }],
  ])("%s: 409", async (_caso, solicitud) => {
    const t = armar({ solicitud: solicitud as Partial<SolicitudRow> });
    await expect(t.cerrar()).rejects.toMatchObject({ status: 409 });
    expect(t.client.consultarExpediente).not.toHaveBeenCalled();
    sinTocarSgc(t);
  });

  it("DD no APTA: 409 tambien para el administrador", async () => {
    const t = armar();
    t.ddApto.mockResolvedValue(false);
    await expect(t.cerrar({}, { email: "admin@iimp.test", permisos: [PERMISSIONS.ADMIN_FULL] }))
      .rejects.toMatchObject({ status: 409, message: CIERRE_SGC_TEXTOS.DD_NO_APTA });
    sinTocarSgc(t);
  });

  it("archivo que no es PDF, ilegible o de otra solicitud", async () => {
    const t = armar();
    t.documentos.leer.mockResolvedValueOnce({ bytes: new TextEncoder().encode("PK.."), mimeType: "application/pdf", fileName: "x.pdf" });
    await expect(t.cerrar()).rejects.toMatchObject({ status: 400, message: CIERRE_SGC_TEXTOS.PDF_INVALIDO });
    t.documentos.leer.mockRejectedValueOnce(new Error("no existe"));
    await expect(t.cerrar()).rejects.toMatchObject({ status: 400, message: CIERRE_SGC_TEXTOS.PDF_ILEGIBLE });
    t.solicitudes.findDocumentoPorHashEnOtraSolicitud.mockResolvedValueOnce({ solicitudId: "otra" });
    await expect(t.cerrar()).rejects.toMatchObject({ status: 409, message: CIERRE_SGC_TEXTOS.PDF_DE_OTRA_SOLICITUD });
    sinTocarSgc(t);
  });

  it("el SGC no lo admite: se muestra su motivo", async () => {
    const t = armar();
    t.client.consultarExpediente.mockResolvedValue(enSgc({ available: false, reason: "Hay firmas en curso.", completed: null }));
    await expect(t.cerrar()).rejects.toMatchObject({ status: 409, message: "Hay firmas en curso." });
    expect(t.integracion.subirContratoDeSolicitud).not.toHaveBeenCalled();
    sinTocarSgc(t);
  });

  it("el SGC ya lo aprobo por su flujo normal: 409", async () => {
    const t = armar();
    t.client.consultarExpediente.mockResolvedValue(enSgc({ available: false, reason: "Ya", completed: null }, true, SGC_LIFECYCLE_STATUSES.FINALIZED));
    await expect(t.cerrar()).rejects.toMatchObject({ status: 409 });
    sinTocarSgc(t);
  });

  it("ni el SGC ni la solicitud tienen contrato: 409", async () => {
    const t = armar();
    t.client.consultarExpediente.mockResolvedValue(enSgc({ available: false, reason: "Sin contrato", completed: null }, false));
    t.integracion.subirContratoDeSolicitud.mockResolvedValue(null);
    await expect(t.cerrar()).rejects.toMatchObject({ status: 409, message: CIERRE_SGC_TEXTOS.SIN_CONTRATO });
    sinTocarSgc(t);
  });
});

describe("CerrarExpedienteSgc: fallos a mitad", () => {
  it("si falla la subida o el SGC rechaza el PDF, no se cierra ni se aprueba nada", async () => {
    const t = armar();
    t.client.transferirArchivo.mockRejectedValueOnce(new Error("red"));
    await expect(t.cerrar()).rejects.toMatchObject({ status: 502, message: CIERRE_SGC_TEXTOS.SGC_NO_RESPONDE });
    expect(t.guardado()?.estado).toBe(ESTADOS_CIERRE_SGC.ERROR);

    t.client.confirmarSubida.mockResolvedValueOnce({ outcome: SGC_APPROVAL_RESULT.REJECTED });
    await expect(t.cerrar()).rejects.toMatchObject({ status: 422, message: CIERRE_SGC_TEXTOS.PDF_RECHAZADO });
    expect(t.client.forzarFinalizado).not.toHaveBeenCalled();
    sinAprobar(t);
  });

  it("el SGC rechaza el cierre: 409 con su motivo y nada aprobado", async () => {
    const t = armar();
    t.client.forzarFinalizado.mockRejectedValue(new SgcApiError('SGC 409: {"error":"Hay firmas en curso."}', 409));
    await expect(t.cerrar()).rejects.toMatchObject({ status: 409, message: "El SGC no permitió el cierre: Hay firmas en curso." });
    expect(t.guardado()?.estado).toBe(ESTADOS_CIERRE_SGC.ERROR);
    sinAprobar(t);
  });

  it("se corta la respuesta pero el SGC si cerro: se da por cerrado", async () => {
    const t = armar();
    t.client.forzarFinalizado.mockRejectedValue(new Error("aborted"));
    t.client.consultarExpediente.mockResolvedValueOnce(enSgc(DISPONIBLE)).mockResolvedValueOnce(enSgc(HECHA));
    await expect(t.cerrar()).resolves.toMatchObject({ yaEstabaCerrado: false, solicitudActualizada: true });
    expect(t.cierres.completar).toHaveBeenCalledTimes(1);
  });

  it("no se sabe si cerro: queda pendiente, sin aprobar, y se pide revisar", async () => {
    const t = armar();
    t.client.forzarFinalizado.mockRejectedValue(new Error("aborted"));
    await expect(t.cerrar()).rejects.toMatchObject({ status: 502, message: CIERRE_SGC_TEXTOS.SIN_CONFIRMAR });
    expect(t.guardado()?.estado).toBe(ESTADOS_CIERRE_SGC.PENDIENTE);
    expect(t.guardado()?.versionId).toBe("version-1");
    sinAprobar(t);
  });

  it("otra persona lo cerro a la vez con otro archivo: 409", async () => {
    const t = armar();
    t.client.forzarFinalizado.mockRejectedValue(new SgcApiError("SGC 409: {}", 409));
    t.client.consultarExpediente
      .mockResolvedValueOnce(enSgc(DISPONIBLE))
      .mockResolvedValueOnce(enSgc({ ...HECHA!, completed: { ...HECHO, documentVersionId: "otra" } }));
    await expect(t.cerrar()).rejects.toMatchObject({ status: 409, message: CIERRE_SGC_TEXTOS.OTRO_ARCHIVO });
    sinAprobar(t);
  });

  it("el SGC cerro y falla la BD: no es un error; al reintentar se completa sin volver a cerrar", async () => {
    const t = armar();
    t.cierres.completar.mockRejectedValueOnce(new Error("bd caida"));
    await expect(t.cerrar()).resolves.toMatchObject({ solicitudActualizada: false });
    expect(t.solicitudes.marcarOrdenPago).not.toHaveBeenCalled();

    t.client.consultarExpediente.mockResolvedValue(enSgc(HECHA));
    await expect(t.cerrar({ nombre: "otro.pdf" })).resolves.toMatchObject({
      yaEstabaCerrado: true, solicitudActualizada: true, archivo: DTO.nombre,
    });
    expect(t.client.forzarFinalizado).toHaveBeenCalledTimes(1);
    expect(t.solicitudes.marcarOrdenPago).toHaveBeenCalledTimes(1);
  });
});

describe("Sincronizacion: completa un cierre que quedo a medias", () => {
  function sincronizador(t: ReturnType<typeof armar>) {
    t.client.consultarExpediente.mockResolvedValue(enSgc(HECHA, true, SGC_LIFECYCLE_STATUSES.FINALIZED));
    return new SgcIntegracionApplicationService(
      t.solicitudes as unknown as ISolicitudesRepository,
      t.sgc as unknown as ISgcRepository,
      t.client as unknown as ISgcClient,
      t.documentos,
      { enabled: true, areaCode: "A", contractTypeCode: "T" },
      undefined,
      undefined,
      t.cierres as unknown as ISgcCierreRepository,
    );
  }

  it("al abrir la solicitud registra el contrato firmado y la orden de pago, una sola vez", async () => {
    const t = armar();
    t.client.forzarFinalizado.mockRejectedValue(new Error("aborted"));
    await expect(t.cerrar()).rejects.toMatchObject({ status: 502 });

    const sgc = sincronizador(t);
    await sgc.consultarExpediente(SOLICITUD);
    await sgc.consultarExpediente(SOLICITUD);
    expect(t.cierres.completar).toHaveBeenCalledTimes(1);
    expect(t.solicitudes.marcarOrdenPago).toHaveBeenCalledTimes(1);
  });

  it("un cierre hecho fuera de este sistema solo actualiza el estado", async () => {
    const t = armar();
    await sincronizador(t).consultarExpediente(SOLICITUD);
    expect(t.cierres.completar).not.toHaveBeenCalled();
    expect(t.expediente.lifecycleStatus).toBe(SGC_LIFECYCLE_STATUSES.FINALIZED);
  });

  it("un fallo al completar no rompe la lectura del expediente", async () => {
    const t = armar();
    t.cierres.buscarPorVersion.mockRejectedValue(new Error("bd caida"));
    await expect(sincronizador(t).consultarExpediente(SOLICITUD)).resolves.not.toBeNull();
    expect(t.solicitudes.marcarOrdenPago).toHaveBeenCalledTimes(1);
  });
});
