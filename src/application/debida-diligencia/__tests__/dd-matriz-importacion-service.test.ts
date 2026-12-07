import { describe, expect, it, vi } from "vitest";
import { DdMatrizImportacionApplicationService, codigoSiguiente } from "../dd-matriz-importacion-service";
import {
  DD_DOCUMENTOS,
  DD_ESTADOS,
  DD_EVENTO_TODOS,
  DD_MATRIZ_IMPORT_COINCIDENCIAS,
  DD_MATRIZ_IMPORT_CONFLICTOS,
  DD_MATRIZ_IMPORT_DECISIONES,
  DD_ORIGENES,
  DD_MATRIZ_IMPORT_LARGOS,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_TIPOS_VINCULO_PERSONA,
  DD_VINCULOS,
  PERMISSIONS,
  ROLES,
  TIPOS_DOCUMENTO_EMPRESA,
} from "@/lib/shared/constants";
import { DomainError } from "@/domain/errors/domain-error";
import type { IDdMatrizImportacionRepository } from "@/domain/ports/dd-matriz-importacion-repository";
import type {
  DdMatrizImportContexto,
  DdMatrizImportExpedienteActual,
  DdMatrizImportLectura,
  DdMatrizImportRespuesta,
} from "@/domain/models/dd-matriz-importacion";
import type { DdSession } from "../debida-diligencia-service";

const SIG: DdSession = { email: "sig@iimp.test", roles: [ROLES.LOGISTICA], permissions: [PERMISSIONS.DD_MATRIZ, PERMISSIONS.DD_IMPORTAR] };
/* Contexto sin empresas parecidas ni DD en otros eventos. */
const NUEVA = { coincidencia: null, candidatos: [], otrasDd: [] };
const EXACTA = { coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.EXACTA, candidatos: [], otrasDd: [] };

const SIN_PERMISO: DdSession = { email: "x@iimp.test", roles: [ROLES.LOGISTICA], permissions: [PERMISSIONS.DD_MATRIZ] };

/* Datos ficticios. */
const LECTURA: DdMatrizImportLectura = {
  filas: [
    {
      fila: 2,
      fecha: new Date("2026-10-01T22:00:00.000Z"),
      documentoEmpresa: "20100023456",
      razonSocial: "MINERA ANDINA S.A.C.",
      aceptaDatos: true,
      aceptaVerificacion: false,
      tiposRelacion: [DD_VINCULOS.EXHIBIDOR],
      tipoRelacionOtro: null,
      pais: "PE",
      paisTexto: "Perú",
      actividadEconomica: null,
      actividadEconomicaOtro: null,
      representante: { nombre: "JUAN PEREZ GOMEZ", documento: "07300026", tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI, nacionalidad: null },
      beneficiarios: [
        {
          nombre: "ANA TORRES RIOS",
          documento: "41234567",
          tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI,
          nacionalidad: null,
          porcentaje: 100,
          rol: DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
        },
      ],
      beneficiariosNoLeidos: [],
      documentos: [{ tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha" }],
      email: null,
      avisos: [],
    },
  ],
  errores: [{ fila: 3, documento: "", mensaje: DD_MATRIZ_IMPORT_MENSAJES.FILA_SIN_DOCUMENTO }],
  columnasFaltantes: ["Correo electrónico"],
};

function servicio(repo: Partial<IDdMatrizImportacionRepository> = {}) {
  const sincronizarEvento = vi.fn().mockResolvedValue(0);
  const fake: IDdMatrizImportacionRepository = {
    findEvento: vi.fn().mockResolvedValue({ id: "ev-1", tipoEvento: 2, label: "PERUMIN 2027" }),
    contextos: vi.fn().mockResolvedValue([{ documento: "20100023456", empresa: null, expediente: null, ...NUEVA }]),
    crearLote: vi.fn().mockResolvedValue("lote-1"),
    cerrarLote: vi.fn().mockResolvedValue(undefined),
    crearExpediente: vi.fn().mockImplementation(async (datos: { codigo: string }) => ({ id: `dd-${datos.codigo}`, codigo: datos.codigo })),
    completarExpediente: vi.fn().mockResolvedValue(undefined),
    ...repo,
  };
  const siguienteCodigo = vi.fn().mockResolvedValue("DD-2026-0141");
  const crearSiNoExiste = vi.fn().mockResolvedValue({ empresa: { id: "emp-nueva" }, creada: true });
  return {
    app: new DdMatrizImportacionApplicationService(fake, { sincronizarEvento }, { siguienteCodigo }, { crearSiNoExiste }),
    fake,
    sincronizarEvento,
    siguienteCodigo,
    crearSiNoExiste,
  };
}

const entrada = (eventoId = "ev-1") => ({ eventoId, archivo: "respuestas.xlsx", hash: "abc", lectura: LECTURA });

describe("DdMatrizImportacionApplicationService.simular", () => {
  it("sin dd:importar responde 403 y no lee nada", async () => {
    const { app, fake } = servicio();
    await expect(app.simular(SIN_PERMISO, entrada())).rejects.toMatchObject({ status: 403, message: DD_MATRIZ_IMPORT_MENSAJES.SIN_PERMISO });
    expect(() => app.autorizar(SIN_PERMISO)).toThrow(DD_MATRIZ_IMPORT_MENSAJES.SIN_PERMISO);
    expect(fake.findEvento).not.toHaveBeenCalled();
  });

  it("el admin puede importar sin el permiso explicito", async () => {
    const { app } = servicio();
    await expect(app.simular({ ...SIN_PERMISO, roles: [ROLES.ADMIN] }, entrada())).resolves.toBeTruthy();
  });

  it("exige un evento concreto", async () => {
    const { app } = servicio();
    await expect(app.simular(SIG, entrada(DD_EVENTO_TODOS))).rejects.toMatchObject({ status: 400 });
    await expect(app.simular(SIG, entrada(""))).rejects.toMatchObject({ status: 400 });
  });

  it("evento inexistente responde 404", async () => {
    const { app } = servicio({ findEvento: vi.fn().mockResolvedValue(null) });
    await expect(app.simular(SIG, entrada())).rejects.toMatchObject({ status: 404 });
  });

  it("sincroniza la matriz del evento, consulta cada RUC una vez y cuenta los totales", async () => {
    const { app, fake, sincronizarEvento } = servicio();
    const simulacion = await app.simular(SIG, entrada());
    expect(sincronizarEvento).toHaveBeenCalledWith("ev-1", SIG.email);
    expect(fake.contextos).toHaveBeenCalledWith("ev-1", [{ documento: "20100023456", razonSocial: "MINERA ANDINA S.A.C." }], new Map());
    expect(simulacion.evento.label).toBe("PERUMIN 2027");
    expect(simulacion.columnasFaltantes).toEqual(["Correo electrónico"]);
    expect(simulacion.totales).toEqual({
      filas: 2,
      empresas: 1,
      crear: 1,
      completar: 0,
      sinCambios: 0,
      omitir: 0,
      noImportar: 0,
      conflictos: 0,
      pendientes: 0,
      vinculosNuevos: 2,
      vinculosCompletar: 0,
      documentosNuevos: 1,
      /* Pais, relacion y consentimiento de datos. */
      datosCompletar: 3,
      diferencias: 0,
      errores: 1,
    });
  });
});

const RESPUESTA = LECTURA.filas[0] as DdMatrizImportRespuesta;

/** DD ya registrada en el evento (flujo regular, ya enviada). */
const expedienteActual = (cambios: Partial<DdMatrizImportExpedienteActual> = {}): DdMatrizImportExpedienteActual => ({
  id: "dd-existente",
  codigo: "DD-2026-0007",
  estado: DD_ESTADOS.EN_REVISION,
  origen: DD_ORIGENES.FLUJO_REGULAR,
  paisConstitucion: "PE",
  actividadEconomica: null,
  actividadEconomicaOtro: null,
  tiposRelacion: [DD_VINCULOS.EXHIBIDOR],
  tipoRelacionOtro: null,
  email: "contacto@minera.test",
  aceptaDatos: true,
  aceptaVerificacion: false,
  representante: { nombre: "JUAN PEREZ GOMEZ", documento: null, tipoDocumento: null, nacionalidad: null },
  vinculos: [],
  documentos: [DD_DOCUMENTOS.FICHA_RUC],
  ...cambios,
});

const aplicarEntrada = (lectura: DdMatrizImportLectura = LECTURA, hashRevisado = "abc") => ({
  eventoId: "ev-1",
  archivo: "respuestas.xlsx",
  hash: "abc",
  hashRevisado,
  lectura,
});

/** Lectura con varias empresas (copias de la respuesta ficticia con otro RUC). */
const lecturaCon = (...documentos: string[]): DdMatrizImportLectura => ({
  filas: documentos.map((documento, indice) => ({ ...RESPUESTA, fila: indice + 2, documentoEmpresa: documento })),
  errores: [],
  columnasFaltantes: [],
});

const contextosNuevos = (...documentos: string[]): DdMatrizImportContexto[] =>
  documentos.map((documento) => ({ documento, empresa: null, expediente: null, ...NUEVA }));

describe("DdMatrizImportacionApplicationService.aplicar", () => {
  it("sin dd:importar responde 403 y no graba", async () => {
    const { app, fake } = servicio();
    await expect(app.aplicar(SIN_PERMISO, aplicarEntrada())).rejects.toMatchObject({ status: 403 });
    expect(fake.crearLote).not.toHaveBeenCalled();
  });

  it("exige haber revisado el mismo Excel", async () => {
    const { app, fake } = servicio();
    await expect(app.aplicar(SIG, aplicarEntrada(LECTURA, ""))).rejects.toMatchObject({
      status: 400,
      message: DD_MATRIZ_IMPORT_MENSAJES.REVISION_REQUERIDA,
    });
    await expect(app.aplicar(SIG, aplicarEntrada(LECTURA, "otro-hash"))).rejects.toMatchObject({
      status: 409,
      message: DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_CAMBIO,
    });
    expect(fake.crearLote).not.toHaveBeenCalled();
  });

  it("con un conflicto sin decidir responde 409; esperando al cliente no hay nada que grabar (400)", async () => {
    const { app, fake } = servicio({
      contextos: vi.fn().mockResolvedValue([
        {
          documento: "20100023456",
          empresa: { id: "emp-1", razonSocial: "MINERA ANDINA S.A.C.", pais: "PE" },
          ...EXACTA,
          expediente: expedienteActual({ estado: DD_ESTADOS.BORRADOR }),
        },
      ]),
    });
    await expect(app.aplicar(SIG, aplicarEntrada())).rejects.toMatchObject({
      status: 409,
      message: DD_MATRIZ_IMPORT_MENSAJES.PLAN_CAMBIO,
    });
    const esperar = [
      {
        documento: "20100023456",
        opciones: { [DD_MATRIZ_IMPORT_CONFLICTOS.PORTAL_EN_CURSO]: DD_MATRIZ_IMPORT_DECISIONES.OMITIR },
        incluir: true,
        excluir: [],
      },
    ];
    await expect(app.aplicar(SIG, { ...aplicarEntrada(), decisiones: esperar })).rejects.toMatchObject({
      status: 400,
      message: DD_MATRIZ_IMPORT_MENSAJES.NADA_QUE_APLICAR,
    });
    expect(fake.crearLote).not.toHaveBeenCalled();
  });

  it("crea la empresa y la DD en Documentacion recibida, con lote, historial y matriz sincronizada", async () => {
    const { app, fake, sincronizarEvento, siguienteCodigo, crearSiNoExiste } = servicio();
    const resultado = await app.aplicar(SIG, aplicarEntrada());

    expect(crearSiNoExiste).toHaveBeenCalledWith(
      { ruc: "20100023456", tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC, razonSocial: "MINERA ANDINA S.A.C.", pais: "PE" },
      SIG.email,
    );
    expect(siguienteCodigo).toHaveBeenCalledTimes(1);
    expect(fake.crearLote).toHaveBeenCalledWith({
      archivo: "respuestas.xlsx",
      hash: "abc",
      eventoId: "ev-1",
      usuario: SIG.email,
      total: 1,
      errores: LECTURA.errores,
      decisiones: [],
    });
    expect(fake.crearExpediente).toHaveBeenCalledWith(
      expect.objectContaining({
        empresaId: "emp-nueva",
        eventoId: "ev-1",
        codigo: "DD-2026-0141",
        loteId: "lote-1",
        usuario: SIG.email,
        fechaEnvio: RESPUESTA.fecha,
        historial: expect.objectContaining({ titulo: DD_MATRIZ_IMPORT_MENSAJES.HISTORIAL_TITULO }),
        cambios: expect.objectContaining({
          expediente: expect.objectContaining({ paisConstitucion: "PE", aceptaDatos: true, representanteNombre: "JUAN PEREZ GOMEZ" }),
          beneficiarios: [expect.objectContaining({ documento: "41234567", porcentaje: 100, nacionalidad: "" })],
          documentos: [expect.objectContaining({ tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha" })],
        }),
      }),
    );
    expect(fake.completarExpediente).not.toHaveBeenCalled();
    expect(fake.cerrarLote).toHaveBeenCalledWith("lote-1", {
      importados: 1,
      actualizados: 0,
      omitidos: 0,
      errores: LECTURA.errores,
    });
    /* Antes de planificar y despues de grabar, para que la matriz tenga los vinculos nuevos. */
    expect(sincronizarEvento).toHaveBeenCalledTimes(2);
    expect(resultado).toMatchObject({
      loteId: "lote-1",
      creadas: 1,
      completadas: 0,
      vinculosNuevos: 2,
      documentosNuevos: 1,
      datosCompletados: 3,
      fallidas: [],
    });
  });

  it("numera las DD nuevas en correlativo pidiendo el codigo una sola vez", async () => {
    const { app, fake, siguienteCodigo } = servicio({
      contextos: vi.fn().mockResolvedValue(contextosNuevos("20100023456", "20100023457", "20100023458")),
    });
    await app.aplicar(SIG, aplicarEntrada(lecturaCon("20100023456", "20100023457", "20100023458")));
    const codigos = vi.mocked(fake.crearExpediente).mock.calls.map(([datos]) => datos.codigo);
    expect(codigos).toEqual(["DD-2026-0141", "DD-2026-0142", "DD-2026-0143"]);
    expect(siguienteCodigo).toHaveBeenCalledTimes(1);
  });

  it("si el correlativo choca, reintenta una vez con un codigo fresco", async () => {
    const crearExpediente = vi
      .fn()
      .mockRejectedValueOnce(new Error("unique codigo"))
      .mockResolvedValue({ id: "dd-1", codigo: "DD-2026-0150" });
    const { app, siguienteCodigo } = servicio({ crearExpediente });
    siguienteCodigo.mockResolvedValueOnce("DD-2026-0141").mockResolvedValueOnce("DD-2026-0150");
    const resultado = await app.aplicar(SIG, aplicarEntrada());
    expect(crearExpediente.mock.calls.map(([datos]) => datos.codigo)).toEqual(["DD-2026-0141", "DD-2026-0150"]);
    expect(resultado.creadas).toBe(1);
    expect(resultado.fallidas).toEqual([]);
  });

  it("completa la DD existente sin crear empresa ni codigo", async () => {
    const { app, fake, crearSiNoExiste, siguienteCodigo } = servicio({
      contextos: vi.fn().mockResolvedValue([
        {
          documento: "20100023456",
          empresa: { id: "emp-1", razonSocial: "MINERA ANDINA S.A.C.", pais: "PE" },
          ...EXACTA,
          expediente: expedienteActual(),
        },
      ]),
    });
    const resultado = await app.aplicar(SIG, aplicarEntrada());
    expect(crearSiNoExiste).not.toHaveBeenCalled();
    expect(siguienteCodigo).not.toHaveBeenCalled();
    expect(fake.crearExpediente).not.toHaveBeenCalled();
    expect(fake.completarExpediente).toHaveBeenCalledWith(
      expect.objectContaining({
        expedienteId: "dd-existente",
        usuario: SIG.email,
        cambios: expect.objectContaining({
          /* Solo el documento del representante (estaba vacio); pais, relacion y correo ya estaban. */
          expediente: { representanteDocumento: "07300026", representanteTipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI },
          beneficiarios: [expect.objectContaining({ documento: "41234567" })],
          /* La ficha RUC ya estaba cargada. */
          documentos: [],
        }),
      }),
    );
    expect(resultado).toMatchObject({ creadas: 0, completadas: 1, vinculosNuevos: 1, documentosNuevos: 0, datosCompletados: 1 });
  });

  it("si una empresa falla, sigue con el resto y la informa", async () => {
    const crearExpediente = vi
      .fn()
      .mockResolvedValueOnce({ id: "dd-1", codigo: "DD-2026-0141" })
      .mockRejectedValueOnce(new DomainError("Dato invalido", "VALIDATION", 400))
      .mockRejectedValueOnce(new DomainError("Dato invalido", "VALIDATION", 400))
      .mockResolvedValueOnce({ id: "dd-3", codigo: "DD-2026-0143" });
    const { app, fake } = servicio({
      crearExpediente,
      contextos: vi.fn().mockResolvedValue(contextosNuevos("20100023456", "20100023457", "20100023458")),
    });
    const resultado = await app.aplicar(SIG, aplicarEntrada(lecturaCon("20100023456", "20100023457", "20100023458")));
    expect(resultado.creadas).toBe(2);
    expect(resultado.fallidas).toEqual([
      { fila: 3, documento: "20100023457", razonSocial: "MINERA ANDINA S.A.C.", mensaje: "Dato invalido" },
    ]);
    expect(fake.cerrarLote).toHaveBeenCalledWith(
      "lote-1",
      expect.objectContaining({ importados: 2, omitidos: 1, errores: [{ fila: 3, documento: "20100023457", mensaje: "Dato invalido" }] }),
    );
  });

  it("una empresa extranjera se crea como no domiciliada con el pais del formulario", async () => {
    const extranjera: DdMatrizImportRespuesta = { ...RESPUESTA, documentoEmpresa: "76123456K", pais: "CL", paisTexto: "Chile" };
    const { app, crearSiNoExiste } = servicio({ contextos: vi.fn().mockResolvedValue(contextosNuevos("76123456K")) });
    await app.aplicar(SIG, aplicarEntrada({ filas: [extranjera], errores: [], columnasFaltantes: [] }));
    expect(crearSiNoExiste).toHaveBeenCalledWith(
      expect.objectContaining({ ruc: "76123456K", tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, pais: "CL" }),
      SIG.email,
    );
  });

  it("no recorta la razon social de la empresa nueva: la que no cabe la deja fuera el lector", async () => {
    const justa: DdMatrizImportRespuesta = { ...RESPUESTA, razonSocial: "M".repeat(DD_MATRIZ_IMPORT_LARGOS.RAZON_SOCIAL) };
    const { app, crearSiNoExiste } = servicio();
    const resultado = await app.aplicar(SIG, aplicarEntrada({ filas: [justa], errores: [], columnasFaltantes: [] }));
    expect(crearSiNoExiste.mock.calls[0]?.[0].razonSocial).toBe(justa.razonSocial);
    expect(resultado.fallidas).toEqual([]);
  });
});

describe("decisiones del usuario", () => {
  const usarEmpresa = {
    documento: "20100023456",
    opciones: { [DD_MATRIZ_IMPORT_CONFLICTOS.EMPRESA_PARECIDA]: `${DD_MATRIZ_IMPORT_DECISIONES.USAR_EMPRESA}:emp-9` },
    incluir: true,
    excluir: [],
  };

  it("pide al repositorio la empresa registrada que el usuario eligio", async () => {
    const { app, fake } = servicio();
    await app.simular(SIG, { ...entrada(), decisiones: [usarEmpresa] });
    expect(fake.contextos).toHaveBeenCalledWith(
      "ev-1",
      [{ documento: "20100023456", razonSocial: "MINERA ANDINA S.A.C." }],
      new Map([["20100023456", "emp-9"]]),
    );
  });

  it("cuenta conflictos, pendientes y no importadas en los totales", async () => {
    const { app } = servicio({
      contextos: vi.fn().mockResolvedValue([
        {
          documento: "20100023456",
          empresa: null,
          expediente: null,
          coincidencia: null,
          candidatos: [
            { id: "emp-9", documento: "0020100023456", razonSocial: "MINERA ANDINA S.A.C.", pais: "PE", coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO },
          ],
          otrasDd: [],
        },
      ]),
    });
    const pendiente = await app.simular(SIG, entrada());
    expect(pendiente.totales).toMatchObject({ crear: 1, conflictos: 1, pendientes: 1, noImportar: 0 });
    const noImportar = await app.simular(SIG, {
      ...entrada(),
      decisiones: [{ ...usarEmpresa, opciones: { [DD_MATRIZ_IMPORT_CONFLICTOS.EMPRESA_PARECIDA]: DD_MATRIZ_IMPORT_DECISIONES.NO_IMPORTAR } }],
    });
    expect(noImportar.totales).toMatchObject({ crear: 0, conflictos: 1, pendientes: 0, noImportar: 1, vinculosNuevos: 0 });
  });

  it("guarda en el lote solo las decisiones que cambian algo y cuenta las no importadas", async () => {
    const { app, fake } = servicio({
      contextos: vi.fn().mockResolvedValue(contextosNuevos("20100023456", "20100023457")),
    });
    const desmarcada = { documento: "20100023457", opciones: {}, incluir: false, excluir: [] };
    const sinNada = { documento: "20100023456", opciones: {}, incluir: true, excluir: [] };
    const resultado = await app.aplicar(SIG, {
      ...aplicarEntrada(lecturaCon("20100023456", "20100023457")),
      decisiones: [sinNada, desmarcada],
    });
    expect(fake.crearLote).toHaveBeenCalledWith(expect.objectContaining({ decisiones: [desmarcada] }));
    expect(resultado).toMatchObject({ creadas: 1, noImportadas: 1 });
    expect(fake.crearExpediente).toHaveBeenCalledTimes(1);
    expect(fake.cerrarLote).toHaveBeenCalledWith("lote-1", expect.objectContaining({ importados: 1, omitidos: 1 }));
  });
});

describe("codigoSiguiente", () => {
  it("suma uno al correlativo y respeta los ceros", () => {
    expect(codigoSiguiente("DD-2026-0141")).toBe("DD-2026-0142");
    expect(codigoSiguiente("DD-2026-0999")).toBe("DD-2026-1000");
    expect(codigoSiguiente("DD-2026-9999")).toBe("DD-2026-10000");
  });
});
