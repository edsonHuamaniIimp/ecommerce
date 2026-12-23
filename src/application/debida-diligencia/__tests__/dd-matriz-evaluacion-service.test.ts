import { describe, expect, it, vi } from "vitest";
import { DdMatrizEvaluacionApplicationService } from "../dd-matriz-evaluacion-service";
import type { DdMatrizAdjuntoEntity, DdMatrizVinculoEntity } from "@/domain/models/dd-matriz-evaluacion";
import type { IDdMatrizEvaluacionRepository } from "@/domain/ports/dd-matriz-evaluacion-repository";
import type { DdConfiguracionEntity } from "@/domain/models/dd-configuracion";
import { CONFIG_DEFAULT } from "../dd-configuracion-service";
import {
  DD_ACCIONES_LEGAL,
  DD_MATRIZ_ADJUNTO_CATEGORIAS,
  DD_MATRIZ_ADJUNTOS_MAX,
  DD_REPOSITORIO_IMPORT_MAX_ARCHIVOS,
  DD_MATRIZ_CRITERIO_PREFIJO,
  DD_ESTADOS,
  DD_EVENTO_TODOS,
  DD_MATRIZ_AMBITOS,
  DD_MATRIZ_CONCLUSIONES,
  DD_MATRIZ_EXPORT_MAX,
  DD_MATRIZ_ORIGENES,
  DD_MATRIZ_RESULTADOS,
  DD_MATRIZ_RESULTADOS_FINALES,
  DD_MATRIZ_TIPOS_VINCULO,
  DD_MENSAJES,
  PERMISSIONS,
  ROLES,
} from "@/lib/shared/constants";

const BLOQUE_VACIO = { fecha: null, responsable: null, resultado: null, observaciones: null, conclusion: null };
const REPUTACIONAL_APROBADO = {
  ...BLOQUE_VACIO,
  resultado: DD_MATRIZ_RESULTADOS.ACEPTADO,
  conclusion: DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES,
};

function vinculo(parcial: Partial<DdMatrizVinculoEntity> = {}): DdMatrizVinculoEntity {
  return {
    id: "v-1",
    tipo: DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE,
    refKey: "representante",
    origen: DD_MATRIZ_ORIGENES.AUTOMATICO,
    nombre: "JUAN PEREZ",
    tipoDocumento: "DNI",
    documento: "12345678",
    nacionalidad: "Peruana",
    cargo: "Representante legal",
    ambito: DD_MATRIZ_AMBITOS.NACIONAL,
    ambitoEditado: false,
    pais: "PE",
    paisEditado: false,
    identidadEditada: false,
    fechaInicioActividades: null,
    estadoContribuyente: null,
    direccionLegal: null,
    actividadEconomica: null,
    motivo: null,
    eventoProyecto: null,
    historialIimp: null,
    beneficioMutuo: null,
    listas: {},
    listasObservaciones: {},
    sig: { ...BLOQUE_VACIO },
    reputacional: { ...BLOQUE_VACIO },
    compliance: { ...BLOQUE_VACIO },
    resultadoFinal: null,
    finalFecha: null,
    finalPor: null,
    finalComentario: null,
    creadoPor: "sistema",
    actualizadoPor: null,
    createdAt: new Date("2026-10-01T00:00:00Z"),
    updatedAt: new Date("2026-10-01T00:00:00Z"),
    expediente: {
      expedienteId: "exp-1",
      eventoId: "evento-1",
      eventoLabel: "PERUMIN 2027",
      codigo: "DD-2026-0001",
      estado: "en_revision",
      empresaRazonSocial: "YURA S.A.",
      empresaTipoDocumento: "6",
      empresaRuc: "20100000001",
      empresaDireccionFiscal: null,
      empresaPais: "PE",
      paisConstitucion: "Perú",
      actividadEconomica: null,
      tipoRelacionComercial: ["exhibidor"],
      motivo: "Exhibidor",
      eventoProyecto: "PERUMIN",
      fechaIngreso: new Date("2026-10-01T00:00:00Z"),
      revisadoPor: null,
      fechaRevision: null,
    },
    ...parcial,
  };
}

function informe(): DdMatrizAdjuntoEntity {
  return {
    id: "a-1",
    vinculoId: "v-1",
    categoria: DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_INFORME,
    nombre: "informe.pdf",
    url: "/uploads/x.pdf",
    mimeType: "application/pdf",
    tamano: 10,
    creadoPor: "sig@iimp.org.pe",
    createdAt: new Date(),
  };
}

function crear(
  v: DdMatrizVinculoEntity,
  adjuntos: DdMatrizAdjuntoEntity[] = [],
  reglas?: Partial<DdConfiguracionEntity>,
) {
  const repo = {
    sincronizarEvento: vi.fn().mockResolvedValue(0),
    sincronizarTodosEventos: vi.fn().mockResolvedValue(0),
    listar: vi.fn(),
    listarParaExportar: vi.fn().mockResolvedValue([]),
    resumen: vi.fn(),
    findVinculo: vi.fn().mockResolvedValue(v),
    findVinculoEmpresa: vi.fn().mockResolvedValue(null),
    listarVinculosExpediente: vi.fn().mockResolvedValue([]),
    findEventoIdDeExpediente: vi.fn().mockResolvedValue("evento-1"),
    existeExpedienteEnEvento: vi.fn().mockResolvedValue(true),
    actualizarVinculo: vi.fn().mockImplementation(async (_id: string, cambios: Record<string, unknown>) => ({ ...v, ...cambios, sig: { ...v.sig, ...(cambios.sig as object) } })),
    crearVinculoManual: vi.fn(),
    eliminarVinculoManual: vi.fn(),
    listarAdjuntos: vi.fn().mockResolvedValue(adjuntos),
    findAdjunto: vi.fn(),
    crearAdjunto: vi.fn(),
    eliminarAdjunto: vi.fn(),
    iniciarRevisionSiRecibida: vi.fn().mockResolvedValue(false),
    registrarAuditoria: vi.fn().mockResolvedValue(undefined),
  } satisfies IDdMatrizEvaluacionRepository;
  const configuracion = reglas
    ? { obtener: vi.fn().mockResolvedValue({ ...CONFIG_DEFAULT, ...reglas }) }
    : undefined;
  return { repo, servicio: new DdMatrizEvaluacionApplicationService(repo, undefined, undefined, configuracion) };
}

function evidencia(codigo: string): DdMatrizAdjuntoEntity {
  return { ...informe(), id: `e-${codigo}`, categoria: `${DD_MATRIZ_CRITERIO_PREFIJO}${codigo}` as DdMatrizAdjuntoEntity["categoria"] };
}

const sesion = (permissions: string[], roles: string[] = []) => ({
  email: "usuario@iimp.org.pe",
  roles,
  permissions: [PERMISSIONS.DD_MATRIZ, ...permissions],
  eventoId: "evento-1",
});

describe("DdMatrizEvaluacionApplicationService", () => {
  it("rechaza a quien no tiene dd:matriz", async () => {
    const { servicio } = crear(vinculo());
    await expect(
      servicio.detalle({ email: "x", roles: [], permissions: [PERMISSIONS.DD_REVISION], eventoId: "e" }, "v-1"),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("listar exige evento y sincroniza antes de consultar", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.listar.mockResolvedValue({ data: [], total: 0 });
    await servicio.listar(sesion([]), { page: 1, perPage: 10 });
    expect(repo.sincronizarEvento).toHaveBeenCalledWith("evento-1", "usuario@iimp.org.pe");
    await expect(servicio.listar({ ...sesion([]), eventoId: undefined }, {})).rejects.toMatchObject({ status: 400 });
  });

  it("listar con todos los eventos sincroniza el universo y no filtra por evento", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.listar.mockResolvedValue({ data: [], total: 0 });
    await servicio.listar(sesion([]), { eventoId: DD_EVENTO_TODOS, page: 1, perPage: 10 });
    expect(repo.sincronizarTodosEventos).toHaveBeenCalledWith("usuario@iimp.org.pe");
    expect(repo.listar.mock.calls[0]?.[0].eventoId).toBeUndefined();
  });

  it("SIG: ACEPTADO fija SIN OBSERVACIONES por defecto (acepta formato de negocio)", async () => {
    const { servicio, repo } = crear(vinculo());
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", sig: { resultado: "ACEPTADO" } });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.sig?.resultado).toBe(DD_MATRIZ_RESULTADOS.ACEPTADO);
    expect(cambios?.sig?.conclusion).toBe(DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES);
    expect(cambios?.sig?.responsable).toBe("usuario@iimp.org.pe");
  });

  it("SIG: OBSERVADO sin observacion se rechaza", async () => {
    const { servicio } = crear(vinculo());
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        sig: { resultado: "observado", conclusion: "REQUIERE DEBIDA DILIGENCIA REFORZADA" },
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("sin dd:revision no se edita la seccion SIG", async () => {
    const { servicio } = crear(vinculo());
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_LEGAL]), { id: "v-1", sig: { resultado: "ACEPTADO" } }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("Compliance queda bloqueado sin informe de SIG", async () => {
    const bloqueado = vinculo({
      sig: { ...BLOQUE_VACIO, resultado: DD_MATRIZ_RESULTADOS.OBSERVADO, conclusion: DD_MATRIZ_CONCLUSIONES.REQUIERE_DD_REFORZADA },
    });
    const { servicio } = crear(bloqueado, []);
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_LEGAL]), { id: "v-1", compliance: { resultado: "ACEPTADO" } }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("Compliance se habilita con REQUIERE DD REFORZADA + informe adjunto", async () => {
    const habilitado = vinculo({
      sig: { ...BLOQUE_VACIO, resultado: DD_MATRIZ_RESULTADOS.OBSERVADO, conclusion: DD_MATRIZ_CONCLUSIONES.REQUIERE_DD_REFORZADA },
    });
    const { servicio, repo } = crear(habilitado, [informe()]);
    await servicio.guardar(sesion([PERMISSIONS.DD_LEGAL]), {
      id: "v-1",
      compliance: { resultado: "ACEPTADO", conclusion: "ACEPTADO CON OBSERVACIONES" },
    });
    expect(repo.actualizarVinculo.mock.calls[0]?.[1].compliance?.conclusion).toBe("aceptado_con_observaciones");
  });

  it("SIG puede importar evidencia de Compliance aunque la evaluacion siga bloqueada", async () => {
    const { servicio } = crear(vinculo());
    await expect(
      servicio.autorizarAdjunto(
        sesion([PERMISSIONS.DD_REVISION]),
        "v-1",
        DD_MATRIZ_ADJUNTO_CATEGORIAS.COMPLIANCE_SUSTENTO,
      ),
    ).resolves.toMatchObject({ id: "v-1" });
  });

  it("SIG define el resultado y la conclusion reputacional", async () => {
    const { servicio, repo } = crear(
      vinculo({ reputacional: { ...BLOQUE_VACIO, resultado: null, conclusion: null } }),
    );
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      reputacional: { resultado: "SIN OBSERVACIONES" },
    });
    expect(repo.actualizarVinculo.mock.calls[0]?.[1].reputacional).toMatchObject({
      resultado: "sin_observaciones",
      conclusion: "sin_observaciones",
    });

    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REPUTACION]), {
        id: "v-1",
        reputacional: { resultado: "OBSERVADO", observaciones: "Hallazgo" },
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("resultado final: lo registra SIG o Compliance y acepta variantes", async () => {
    const { servicio, repo } = crear(vinculo());
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", resultadoFinal: "APTO CON OBSERVACIONES", finalComentario: "Sustento interno" });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.resultadoFinal).toBe(DD_MATRIZ_RESULTADOS_FINALES.APTO_CON_OBSERVACIONES);
    expect(cambios?.finalPor).toBe("usuario@iimp.org.pe");

    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REPUTACION]), { id: "v-1", resultadoFinal: "APTO" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("resultado final SIN RESPUESTA cierra el expediente para que la empresa pueda presentar una nueva DD", async () => {
    const cerrar = vi.fn().mockResolvedValue(undefined);
    const empresa = { ...vinculo(), tipo: "empresa" } as DdMatrizVinculoEntity;
    const { repo } = crear(empresa);
    const servicio = new DdMatrizEvaluacionApplicationService(repo, undefined, cerrar);
    /* 1a lectura: la fila aun abierta; luego, ya con el resultado guardado. */
    repo.findVinculo
      .mockResolvedValueOnce(empresa)
      .mockResolvedValue({ ...empresa, resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA });
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", resultadoFinal: "sin_respuesta", finalComentario: "No respondio a la observacion" });
    expect(cerrar).toHaveBeenCalledTimes(1);
  });

  it("otros resultados finales no cierran el expediente por falta de respuesta", async () => {
    const cerrar = vi.fn().mockResolvedValue(undefined);
    const { repo } = crear(vinculo());
    const servicio = new DdMatrizEvaluacionApplicationService(repo, undefined, cerrar);
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", resultadoFinal: "apto_con_observaciones", finalComentario: "Sustento" });
    expect(cerrar).not.toHaveBeenCalled();
  });

  it("filas automaticas: SIG puede completar la identidad y queda marcada para la sincronizacion", async () => {
    const { servicio, repo } = crear(vinculo({ nacionalidad: null, cargo: null }));
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      identidad: { nacionalidad: "Chilena", cargo: "Apoderado" },
    });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.nacionalidad).toBe("Chilena");
    expect(cambios?.cargo).toBe("Apoderado");
    expect(cambios?.identidadEditada).toBe(true);
  });

  it("filas manuales: editar la identidad no marca identidadEditada", async () => {
    const { servicio, repo } = crear(vinculo({ origen: DD_MATRIZ_ORIGENES.MANUAL }));
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", identidad: { cargo: "Socio" } });
    expect(repo.actualizarVinculo.mock.calls[0]?.[1]).not.toHaveProperty("identidadEditada");
  });

  it("corregir solo el ambito no toca la identidad", async () => {
    const { servicio, repo } = crear(vinculo());
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      identidad: { ambito: DD_MATRIZ_AMBITOS.EXTRANJERO },
    });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.ambito).toBe(DD_MATRIZ_AMBITOS.EXTRANJERO);
    expect(cambios?.ambitoEditado).toBe(true);
    expect(cambios).not.toHaveProperty("identidadEditada");
  });

  it("bloque: fecha y responsable escritos a mano mandan; si no, hoy y quien guarda", async () => {
    const { servicio, repo } = crear(vinculo());
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      sig: { resultado: "ACEPTADO", fecha: "2026-10-19", responsable: "Gianella Neira" },
    });
    const manual = repo.actualizarVinculo.mock.calls[0]?.[1].sig;
    expect(manual?.fecha?.toISOString().slice(0, 10)).toBe("2026-10-19");
    expect(manual?.responsable).toBe("Gianella Neira");

    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", sig: { resultado: "ACEPTADO" } });
    const auto = repo.actualizarVinculo.mock.calls[1]?.[1].sig;
    expect(auto?.responsable).toBe("usuario@iimp.org.pe");
    expect(auto?.fecha).toBeInstanceOf(Date);
  });

  it("generales: actividad economica, motivo y evento se guardan (vacio los limpia)", async () => {
    const { servicio, repo } = crear(vinculo({ tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA }));
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      generales: { actividadEconomica: " 6202 - Consultoria ", motivo: "Exhibidor", eventoProyecto: "" },
    });
    const g = repo.actualizarVinculo.mock.calls[0]?.[1].generales;
    expect(g?.actividadEconomica).toBe("6202 - Consultoria");
    expect(g?.motivo).toBe("Exhibidor");
    expect(g?.eventoProyecto).toBeNull();
  });

  it("resultado final: quien registra y fecha escritos a mano prevalecen", async () => {
    const { servicio, repo } = crear(vinculo({ reputacional: REPUTACIONAL_APROBADO }));
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      resultadoFinal: "APTO",
      finalComentario: "Sustento interno",
      finalPor: "Jasmin Obregon",
      finalFecha: "2026-10-20",
    });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.finalPor).toBe("Jasmin Obregon");
    expect(cambios?.finalFecha?.toISOString().slice(0, 10)).toBe("2026-10-20");
  });

  it("guarda el comentario interno de la conclusion final", async () => {
    const { servicio, repo } = crear(vinculo());
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      resultadoFinal: "APTO CON OBSERVACIONES",
      finalComentario: "  Observación menor sustentada  ",
    });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.finalComentario).toBe("Observación menor sustentada");
  });

  it("exige comentario interno salvo en documentación observada y en revisión", async () => {
    const { servicio } = crear(vinculo());
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        resultadoFinal: "APTO",
      }),
    ).rejects.toMatchObject({ status: 400 });

    for (const resultadoFinal of [
      DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
      DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
    ]) {
      await expect(
        servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", resultadoFinal }),
      ).resolves.toBeDefined();
    }
  });

  it("exige comentario interno cuando el resultado final es NO APTO", async () => {
    const { servicio, repo } = crear(vinculo());
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
      }),
    ).rejects.toMatchObject({ status: 400 });

    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
      finalComentario: "Hallazgo crítico confirmado.",
    });
    expect(repo.actualizarVinculo.mock.calls[0]?.[1].finalComentario).toBe(
      "Hallazgo crítico confirmado.",
    );
  });

  it("no permite modificar un resultado final cerrado", async () => {
    const { servicio } = crear(
      vinculo({ resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO }),
    );
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
        finalComentario: "Intento de cambio.",
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  describe("APTO con hallazgos de Comunicaciones", () => {
    const REP_OBSERVADA = {
      ...BLOQUE_VACIO,
      resultado: DD_MATRIZ_RESULTADOS.OBSERVADO,
      conclusion: DD_MATRIZ_CONCLUSIONES.REQUIERE_DD_REFORZADA,
    };
    const guardarApto = (servicio: ReturnType<typeof crear>["servicio"]) =>
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO,
        finalComentario: "Sustento interno",
      });

    it("sin dictamen de Legal el APTO se bloquea (409)", async () => {
      const { servicio } = crear(vinculo({ reputacional: REP_OBSERVADA }));
      await expect(guardarApto(servicio)).rejects.toMatchObject({ status: 409 });
    });

    it("si Legal observo o rechazo el APTO sigue bloqueado", async () => {
      for (const decisionLegal of ["observar", "rechazar"]) {
        const base = vinculo({ reputacional: REP_OBSERVADA });
        const { servicio } = crear({ ...base, expediente: { ...base.expediente, decisionLegal } });
        await expect(guardarApto(servicio)).rejects.toMatchObject({ status: 409 });
      }
    });

    it("si Legal aprobo, SIG puede declarar APTO aunque Comunicaciones tenga hallazgos", async () => {
      const base = vinculo({ reputacional: REP_OBSERVADA });
      const { servicio, repo } = crear({ ...base, expediente: { ...base.expediente, decisionLegal: "aprobar" } });
      await guardarApto(servicio);
      expect(repo.actualizarVinculo.mock.calls[0]?.[1].resultadoFinal).toBe(DD_MATRIZ_RESULTADOS_FINALES.APTO);
    });
  });

  it("no permite registrar un final sobre un expediente legacy ya aprobado", async () => {
    const base = vinculo({ resultadoFinal: null });
    const { servicio } = crear({
      ...base,
      expediente: { ...base.expediente, estado: "aprobada" },
    });
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO,
        finalComentario: "Intento legacy.",
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("pais: SIG fija el pais (acepta nombre o ISO) y el pais decide el ambito", async () => {
    const { servicio, repo } = crear(vinculo());
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", identidad: { pais: "Chile" } });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.pais).toBe("CL");
    expect(cambios?.paisEditado).toBe(true);
    expect(cambios?.ambito).toBe(DD_MATRIZ_AMBITOS.EXTRANJERO);
    expect(cambios?.ambitoEditado).toBe(false);
  });

  it("pais: Peru deja el vinculo nacional y un pais desconocido se rechaza", async () => {
    const { servicio, repo } = crear(vinculo({ ambito: DD_MATRIZ_AMBITOS.EXTRANJERO, pais: "CL" }));
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", identidad: { pais: "PE" } });
    expect(repo.actualizarVinculo.mock.calls[0]?.[1].ambito).toBe(DD_MATRIZ_AMBITOS.NACIONAL);

    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", identidad: { pais: "Atlantida" } }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("pais: vaciarlo en una fila automatica deja que la sincronizacion lo recalcule", async () => {
    const { servicio, repo } = crear(vinculo({ pais: "CL", paisEditado: true }));
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", identidad: { pais: "" } });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.paisEditado).toBe(false);
    expect(cambios?.ambitoEditado).toBe(false);
    expect(cambios).not.toHaveProperty("pais");
    expect(repo.sincronizarEvento).toHaveBeenCalledWith("evento-1", "usuario@iimp.org.pe");
  });

  it("pais: vaciarlo en una fila manual lo deriva de su nacionalidad", async () => {
    const { servicio, repo } = crear(
      vinculo({ origen: DD_MATRIZ_ORIGENES.MANUAL, nacionalidad: "Chilena", pais: "PE", paisEditado: true }),
    );
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", identidad: { pais: "" } });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.pais).toBe("CL");
    expect(cambios?.ambito).toBe(DD_MATRIZ_AMBITOS.EXTRANJERO);
    expect(repo.sincronizarEvento).not.toHaveBeenCalled();
  });

  it("pais: si el mismo request fija el ambito, ese ambito manda", async () => {
    const { servicio, repo } = crear(vinculo());
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      identidad: { pais: "CL", ambito: DD_MATRIZ_AMBITOS.NACIONAL },
    });
    const cambios = repo.actualizarVinculo.mock.calls[0]?.[1];
    expect(cambios?.ambito).toBe(DD_MATRIZ_AMBITOS.NACIONAL);
    expect(cambios?.ambitoEditado).toBe(true);
  });

  it("vinculo manual: deriva pais y ambito desde la nacionalidad (gentilicio)", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.crearVinculoManual.mockResolvedValue(vinculo({ id: "v-nuevo", origen: DD_MATRIZ_ORIGENES.MANUAL }));
    await servicio.agregarVinculo(sesion([PERMISSIONS.DD_REVISION]), {
      expedienteId: "exp-1",
      tipo: DD_MATRIZ_TIPOS_VINCULO.VINCULADO,
      nombre: "ACME LTD",
      nacionalidad: "Chilena",
    });
    const alta = repo.crearVinculoManual.mock.calls[0]?.[0];
    expect(alta?.pais).toBe("CL");
    expect(alta?.ambito).toBe(DD_MATRIZ_AMBITOS.EXTRANJERO);
    expect(alta?.paisEditado).toBe(false);
  });

  it("listas: normaliza N.A y rechaza listas que no aplican al ambito", async () => {
    const { servicio, repo } = crear(vinculo());
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      listas: { conflicto_interes: "N.A.", peps_prp_persona: "no" },
    });
    expect(repo.actualizarVinculo.mock.calls[0]?.[1].listas).toEqual({ conflicto_interes: "na", peps_prp_persona: "no" });

    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", listas: { ofac: "no" } }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("observacion por criterio: 2000 en general y 20000 en OEFA, OSCE, INDECOPI, lavado y Otros", async () => {
    const sig = sesion([PERMISSIONS.DD_REVISION]);
    const larga = (n: number) => "a".repeat(n);
    const guardarObs = (vin: DdMatrizVinculoEntity, codigo: string, n: number) =>
      crear(vin).servicio.guardar(sig, { id: "v-1", listasObservaciones: { [codigo]: larga(n) } });
    const persona = vinculo();
    await expect(guardarObs(persona, "peps_prp_persona", 2000)).resolves.toBeDefined();
    await expect(guardarObs(persona, "peps_prp_persona", 2001)).rejects.toMatchObject({ status: 400 });
    for (const codigo of ["corrupcion_persona", "otros"]) {
      await expect(guardarObs(persona, codigo, 20000)).resolves.toBeDefined();
      await expect(guardarObs(persona, codigo, 20001)).rejects.toMatchObject({ status: 400 });
    }
    const empresa = vinculo({ tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA });
    for (const codigo of ["oefa", "osce", "indecopi", "corrupcion_empresa"]) {
      await expect(guardarObs(empresa, codigo, 20000)).resolves.toBeDefined();
      await expect(guardarObs(empresa, codigo, 20001)).rejects.toMatchObject({ status: 400 });
    }
  });

  it("observacion por criterio: vacio la limpia, rechaza criterios que no aplican y exige permiso", async () => {
    const { servicio, repo } = crear(vinculo({ listasObservaciones: { peps_prp_persona: "antigua" } }));
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      listasObservaciones: { peps_prp_persona: "   ", otros: " Nota " },
    });
    expect(repo.actualizarVinculo.mock.calls[0]?.[1].listasObservaciones).toEqual({ otros: "Nota" });
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", listasObservaciones: { ofac: "x" } }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      crear(vinculo()).servicio.guardar({ email: "doc@iimp.org.pe", roles: [], permissions: [PERMISSIONS.DD_INFORMES], eventoId: "evento-1" }, { id: "v-1", listasObservaciones: { otros: "x" } }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("listar y exportar pasan procedencia y vigencia, con el evento activo de la sesion", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.listar.mockResolvedValue({ data: [], total: 0 });
    await servicio.listar(sesion([]), { origen: "importado", vigencia: "por_vencer" });
    expect(repo.listar).toHaveBeenCalledWith(expect.objectContaining({ origen: "importado", vigencia: "por_vencer", eventoActivoId: "evento-1" }));
    await servicio.exportar(sesion([]), { origen: "flujo_regular", vigencia: "vencida" });
    expect(repo.listarParaExportar).toHaveBeenCalledWith(expect.objectContaining({ origen: "flujo_regular", vigencia: "vencida", eventoActivoId: "evento-1" }));
  });

  describe("Documentacion recibida", () => {
    const recibida = () => vinculo({ expediente: { ...vinculo().expediente, estado: DD_ESTADOS.DOCUMENTACION_RECIBIDA } });

    it("no deja registrar conclusiones de cierre hasta iniciar la revision", async () => {
      for (const resultadoFinal of [
        DD_MATRIZ_RESULTADOS_FINALES.APTO,
        DD_MATRIZ_RESULTADOS_FINALES.APTO_CON_OBSERVACIONES,
        DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
        DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA,
      ]) {
        const { servicio, repo } = crear(recibida());
        await expect(
          servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", resultadoFinal, finalComentario: "x" }),
        ).rejects.toMatchObject({ status: 409, message: DD_MENSAJES.REVISION_NO_INICIADA });
        expect(repo.actualizarVinculo).not.toHaveBeenCalled();
      }
    });

    it("EN REVISION se registra sin comentario interno e inicia la revision", async () => {
      const { servicio, repo } = crear(recibida());
      await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
      });
      expect(repo.actualizarVinculo.mock.calls[0]?.[1].resultadoFinal).toBe(DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION);
      expect(repo.iniciarRevisionSiRecibida).toHaveBeenCalledWith(
        "exp-1",
        "usuario@iimp.org.pe",
        expect.stringContaining("EN REVISIÓN"),
      );
    });

    it("DOCUMENTACION OBSERVADA se puede registrar desde Documentacion recibida", async () => {
      const { servicio, repo } = crear(recibida());
      await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
      });
      expect(repo.actualizarVinculo.mock.calls[0]?.[1].resultadoFinal).toBe(
        DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
      );
    });

    it("solo el comentario, sin conclusion, sigue bloqueado", async () => {
      const { servicio } = crear(recibida());
      await expect(
        servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", finalComentario: "x" }),
      ).rejects.toMatchObject({ status: 409, message: DD_MENSAJES.REVISION_NO_INICIADA });
    });

    it("guardar un borrador inicia la revision", async () => {
      const { servicio, repo } = crear(recibida());
      await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", borrador: true, listas: { peps_prp_persona: "no" } });
      expect(repo.iniciarRevisionSiRecibida).toHaveBeenCalledWith("exp-1", "usuario@iimp.org.pe", expect.stringContaining("borrador"));
    });

    it("guardar la evaluacion SIG y subir una evidencia tambien la inician", async () => {
      const a = crear(recibida());
      await a.servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", sig: { resultado: "ACEPTADO" } });
      expect(a.repo.iniciarRevisionSiRecibida).toHaveBeenCalled();
      const b = crear(recibida());
      b.repo.crearAdjunto.mockResolvedValue(informe());
      await b.servicio.registrarAdjunto(sesion([PERMISSIONS.DD_REVISION]), {
        vinculoId: "v-1", categoria: DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_INFORME, nombre: "x.pdf", url: "/u/x.pdf", mimeType: "application/pdf", tamano: 1,
      });
      expect(b.repo.iniciarRevisionSiRecibida).toHaveBeenCalledWith("exp-1", "usuario@iimp.org.pe", expect.stringContaining("evidencia"));
    });

    it("no se puede registrar Documentacion recibida a mano", async () => {
      const { servicio } = crear(vinculo());
      await expect(
        servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", resultadoFinal: "DOCUMENTACION RECIBIDA", finalComentario: "x" }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  describe("reglas de evaluación (Configuración DD)", () => {
    const s = sesion([PERMISSIONS.DD_REVISION]);

    it("exigir evidencia: un criterio SI sin evidencia no se guarda y nombra el criterio", async () => {
      const { servicio, repo } = crear(vinculo(), [], { exigirEvidencia: true });
      await expect(servicio.guardar(s, { id: "v-1", listas: { peps_prp_persona: "si" } })).rejects.toMatchObject({
        status: 400,
        message: expect.stringContaining(DD_MENSAJES.MATRIZ_EVIDENCIA_REQUERIDA),
      });
      expect(repo.actualizarVinculo).not.toHaveBeenCalled();
    });

    it("exigir evidencia: SI con evidencia del criterio y NO sin evidencia se guardan", async () => {
      const { servicio, repo } = crear(vinculo(), [evidencia("peps_prp_persona")], { exigirEvidencia: true });
      await servicio.guardar(s, { id: "v-1", listas: { peps_prp_persona: "si" }, listasObservaciones: { peps_prp_persona: "Coincidencia confirmada" } });
      expect(repo.actualizarVinculo).toHaveBeenCalledTimes(1);
    });

    it("N.A. exige evidencia solo si «Permitir N.A. sin evidencia» está apagada", async () => {
      const permite = crear(vinculo(), [], { exigirEvidencia: true, permitirNaSinEvidencia: true });
      await permite.servicio.guardar(s, { id: "v-1", listas: { peps_prp_persona: "N.A." } });
      expect(permite.repo.actualizarVinculo).toHaveBeenCalledTimes(1);

      const exige = crear(vinculo(), [], { exigirEvidencia: true, permitirNaSinEvidencia: false });
      await expect(exige.servicio.guardar(s, { id: "v-1", listas: { peps_prp_persona: "N.A." } })).rejects.toMatchObject({ status: 400 });
    });

    it("con la regla apagada, SI sin evidencia se guarda; el borrador nunca la exige", async () => {
      const apagada = crear(vinculo(), [], { exigirEvidencia: false });
      await apagada.servicio.guardar(s, { id: "v-1", listas: { peps_prp_persona: "si" }, listasObservaciones: { peps_prp_persona: "Sustento" } });
      expect(apagada.repo.actualizarVinculo).toHaveBeenCalledTimes(1);

      const borrador = crear(vinculo(), [], { exigirEvidencia: true });
      await borrador.servicio.guardar(s, { id: "v-1", borrador: true, listas: { peps_prp_persona: "si" } });
      expect(borrador.repo.actualizarVinculo).toHaveBeenCalledTimes(1);
    });

    it("observacion por criterio: un SI sin observacion no se guarda y nombra el criterio; el borrador no la exige", async () => {
      const sinObservacion = crear(vinculo(), [], { exigirEvidencia: false });
      await expect(sinObservacion.servicio.guardar(s, { id: "v-1", listas: { peps_prp_persona: "si" } })).rejects.toMatchObject({
        status: 400,
        message: expect.stringContaining(DD_MENSAJES.MATRIZ_OBSERVACION_CRITERIO_REQUERIDA),
      });
      expect(sinObservacion.repo.actualizarVinculo).not.toHaveBeenCalled();

      /* Tambien al borrar la observacion de un criterio que ya estaba en SI. */
      const yaEnSi = crear(vinculo({ listas: { peps_prp_persona: "si" }, listasObservaciones: { peps_prp_persona: "Texto" } }), [], { exigirEvidencia: false });
      await expect(yaEnSi.servicio.guardar(s, { id: "v-1", listasObservaciones: { peps_prp_persona: null } })).rejects.toMatchObject({ status: 400 });

      const borrador = crear(vinculo(), [], { exigirEvidencia: false });
      await borrador.servicio.guardar(s, { id: "v-1", borrador: true, listas: { peps_prp_persona: "si" } });
      expect(borrador.repo.actualizarVinculo).toHaveBeenCalledTimes(1);
    });

    it("resultado SIG OBSERVADO: exige la observacion de SIG aunque un criterio tenga hallazgo con observacion", async () => {
      const sinTexto = crear(vinculo(), [], { exigirEvidencia: false });
      await expect(
        sinTexto.servicio.guardar(s, {
          id: "v-1",
          listas: { peps_prp_persona: "si" },
          listasObservaciones: { peps_prp_persona: "Figura como PEP" },
          sig: { resultado: "OBSERVADO", conclusion: "REQUIERE DEBIDA DILIGENCIA REFORZADA" },
        }),
      ).rejects.toMatchObject({ status: 400, message: expect.stringContaining(DD_MENSAJES.MATRIZ_OBSERVACION_SIG_REQUERIDA) });
      expect(sinTexto.repo.actualizarVinculo).not.toHaveBeenCalled();

      const conTexto = crear(vinculo(), [], { exigirEvidencia: false });
      await conTexto.servicio.guardar(s, {
        id: "v-1",
        sig: { resultado: "OBSERVADO", observaciones: "  Informe interno de SIG  ", conclusion: "INFORME INTERNO SIG" },
      });
      const cambios = conTexto.repo.actualizarVinculo.mock.calls[0]?.[1] as {
        sig: { resultado: string; observaciones: string | null; conclusion: string };
      };
      expect(cambios.sig.resultado).toBe("observado");
      expect(cambios.sig.observaciones).toBe("Informe interno de SIG");
      expect(cambios.sig.conclusion).toBe(DD_MATRIZ_CONCLUSIONES.INFORME_INTERNO_SIG);
    });

    it("INFORME INTERNO SIG con ACEPTADO no se guarda", async () => {
      const aceptado = crear(vinculo(), [], { exigirEvidencia: false });
      await expect(
        aceptado.servicio.guardar(s, { id: "v-1", sig: { resultado: "ACEPTADO", conclusion: "INFORME INTERNO SIG" } }),
      ).rejects.toMatchObject({ status: 400, message: expect.stringContaining(DD_MENSAJES.MATRIZ_CONCLUSION_SIG_NO_CORRESPONDE) });
      expect(aceptado.repo.actualizarVinculo).not.toHaveBeenCalled();
    });

    it("borrador: un SIG guardado como OBSERVADO no puede quedarse sin observacion", async () => {
      const observado = () =>
        vinculo({ sig: { ...BLOQUE_VACIO, resultado: DD_MATRIZ_RESULTADOS.OBSERVADO, observaciones: "Texto", conclusion: DD_MATRIZ_CONCLUSIONES.INFORME_INTERNO_SIG } });
      const vacia = crear(observado(), [], { exigirEvidencia: false });
      await expect(
        vacia.servicio.guardar(s, { id: "v-1", borrador: true, sig: { observaciones: "  " } }),
      ).rejects.toMatchObject({ status: 400, message: expect.stringContaining(DD_MENSAJES.MATRIZ_OBSERVACION_SIG_REQUERIDA) });

      const conTexto = crear(observado(), [], { exigirEvidencia: false });
      await conTexto.servicio.guardar(s, { id: "v-1", borrador: true, sig: { observaciones: "Nuevo texto" } });
      expect(conTexto.repo.actualizarVinculo).toHaveBeenCalledTimes(1);
    });

    it("pregunta en positivo: central de riesgo en SI no exige observacion ni evidencia; en NO si", async () => {
      const si = crear(vinculo(), [], { exigirEvidencia: true });
      await si.servicio.guardar(s, { id: "v-1", listas: { central_riesgo_persona: "si", bancarizado_persona: "si" } });
      expect(si.repo.actualizarVinculo).toHaveBeenCalledTimes(1);

      const noSinObservacion = crear(vinculo(), [evidencia("central_riesgo_persona")], { exigirEvidencia: true });
      await expect(
        noSinObservacion.servicio.guardar(s, { id: "v-1", listas: { central_riesgo_persona: "no" } }),
      ).rejects.toMatchObject({ status: 400, message: expect.stringContaining("Cumple en central de riesgo (representante legal)") });

      const noSinEvidencia = crear(vinculo(), [], { exigirEvidencia: true });
      await expect(
        noSinEvidencia.servicio.guardar(s, {
          id: "v-1",
          listas: { central_riesgo_persona: "no" },
          listasObservaciones: { central_riesgo_persona: "Deuda vencida" },
        }),
      ).rejects.toMatchObject({ status: 400, message: expect.stringContaining(DD_MENSAJES.MATRIZ_EVIDENCIA_REQUERIDA) });
    });

    it("regla «Exigir observación en criterios con hallazgo» apagada: el hallazgo se guarda sin observacion", async () => {
      const apagada = crear(vinculo(), [], { exigirEvidencia: false, exigirObservacionCriterio: false });
      await apagada.servicio.guardar(s, { id: "v-1", listas: { peps_prp_persona: "si", central_riesgo_persona: "no" } });
      expect(apagada.repo.actualizarVinculo).toHaveBeenCalledTimes(1);
    });

    it("regla apagada: SIG OBSERVADO se guarda sin hallazgo en los criterios si trae la observacion de SIG", async () => {
      const sinHallazgo = crear(vinculo(), [], { exigirEvidencia: false, exigirObservacionCriterio: false });
      await sinHallazgo.servicio.guardar(s, {
        id: "v-1",
        listas: { peps_prp_persona: "no", central_riesgo_persona: "si" },
        sig: { resultado: "OBSERVADO", observaciones: "Motivo de SIG", conclusion: "REQUIERE DEBIDA DILIGENCIA REFORZADA" },
      });
      expect(sinHallazgo.repo.actualizarVinculo).toHaveBeenCalledTimes(1);
    });

    it("el detalle informa si rige la observacion obligatoria", async () => {
      const encendida = await crear(vinculo(), [], { exigirObservacionCriterio: true }).servicio.detalle(s, "v-1");
      expect(encendida.permisos.observacionCriterioObligatoria).toBe(true);
      const apagada = await crear(vinculo(), [], { exigirObservacionCriterio: false }).servicio.detalle(s, "v-1");
      expect(apagada.permisos.observacionCriterioObligatoria).toBe(false);
    });

    it("el asistente de IA solo se habilita con la regla encendida y para SIG", async () => {
      const apagado = await crear(vinculo(), [], { asistenteIaHabilitado: false }).servicio.detalle(s, "v-1");
      expect(apagado.permisos.usarAsistenteIa).toBe(false);
      const encendido = await crear(vinculo(), [], { asistenteIaHabilitado: true }).servicio.detalle(s, "v-1");
      expect(encendido.permisos.usarAsistenteIa).toBe(true);
      const sinSig = await crear(vinculo(), [], { asistenteIaHabilitado: true }).servicio.detalle(sesion([PERMISSIONS.DD_LEGAL]), "v-1");
      expect(sinSig.permisos.usarAsistenteIa).toBe(false);
    });
  });

  describe("guardado borrador", () => {
    it("guarda criterios, observaciones por criterio y texto SIG sin resultado, conclusion ni sello", async () => {
      const { servicio, repo } = crear(vinculo());
      await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        borrador: true,
        listas: { peps_prp_persona: "si" },
        listasObservaciones: { peps_prp_persona: "Pendiente de confirmar" },
        sig: { observaciones: "  avance  " },
      });
      const cambios = repo.actualizarVinculo.mock.calls[0]?.[1] as Record<string, unknown>;
      expect(cambios.listas).toEqual({ peps_prp_persona: "si" });
      expect(cambios.listasObservaciones).toEqual({ peps_prp_persona: "Pendiente de confirmar" });
      expect(cambios.sig).toEqual({ observaciones: "avance" });
    });

    it("no acepta resultado, conclusion ni otras secciones", async () => {
      const { servicio } = crear(vinculo());
      const s = sesion([PERMISSIONS.DD_REVISION]);
      await expect(servicio.guardar(s, { id: "v-1", borrador: true, sig: { resultado: "ACEPTADO" } })).rejects.toMatchObject({ status: 400 });
      await expect(servicio.guardar(s, { id: "v-1", borrador: true, sig: { conclusion: "SIN OBSERVACIONES" } })).rejects.toMatchObject({ status: 400 });
      await expect(servicio.guardar(s, { id: "v-1", borrador: true, resultadoFinal: "APTO" })).rejects.toMatchObject({ status: 400 });
    });

    it("no deja vacia la observacion de una evaluacion ya OBSERVADA", async () => {
      const { servicio } = crear(vinculo({ sig: { ...vinculo().sig, resultado: "observado", observaciones: "algo", conclusion: "requiere_dd_reforzada" } }));
      await expect(
        servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", borrador: true, sig: { observaciones: "  " } }),
      ).rejects.toMatchObject({ status: 400 });
    });

    it("exige el permiso de edicion", async () => {
      const { servicio } = crear(vinculo());
      await expect(
        servicio.guardar({ email: "x@iimp.org.pe", roles: [], permissions: [PERMISSIONS.DD_MATRIZ], eventoId: "evento-1" }, { id: "v-1", borrador: true, listas: { peps_prp_persona: "no" } }),
      ).rejects.toMatchObject({ status: 403 });
    });
  });

  it("no permite crear manualmente la fila de empresa", async () => {
    const { servicio } = crear(vinculo());
    await expect(
      servicio.agregarVinculo(sesion([PERMISSIONS.DD_REVISION]), {
        expedienteId: "exp-1",
        tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA,
        nombre: "X",
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("vinculoEmpresaDeExpediente sincroniza y devuelve el id de la fila de la empresa", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.findVinculoEmpresa.mockResolvedValue(vinculo({ id: "v-empresa", tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA }));
    const id = await servicio.vinculoEmpresaDeExpediente(sesion([]), "exp-1");
    expect(id).toBe("v-empresa");
    expect(repo.sincronizarEvento).toHaveBeenCalledWith("evento-1", "usuario@iimp.org.pe");
  });

  it("vinculoEmpresaDeExpediente sincroniza el evento del expediente cuando la bandeja esta en Todos", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.findEventoIdDeExpediente.mockResolvedValue("evento-2");
    repo.findVinculoEmpresa.mockResolvedValue(vinculo({ id: "v-otro-evento", tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA }));
    const id = await servicio.vinculoEmpresaDeExpediente(sesion([]), "exp-otro");
    expect(id).toBe("v-otro-evento");
    expect(repo.sincronizarEvento).toHaveBeenCalledWith("evento-2", "usuario@iimp.org.pe");
  });

  it("vinculoEmpresaDeExpediente: 404 si el expediente no esta en la matriz y 403 sin dd:matriz", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.findVinculoEmpresa.mockResolvedValue(null);
    await expect(servicio.vinculoEmpresaDeExpediente(sesion([]), "exp-x")).rejects.toMatchObject({ status: 404 });
    await expect(
      servicio.vinculoEmpresaDeExpediente({ email: "x", roles: [], permissions: [], eventoId: "e" }, "exp-1"),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("exportar: con ids ignora el resto, audita y exige dd:matriz y evento", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.listarParaExportar.mockResolvedValue([{ vinculo: vinculo(), empresa: null }]);
    const items = await servicio.exportar(sesion([]), { ids: ["v-1"], pais: "CL" });
    expect(items).toHaveLength(1);
    expect(repo.listarParaExportar).toHaveBeenCalledWith(expect.objectContaining({ eventoId: "evento-1", ids: ["v-1"] }));
    expect(repo.registrarAuditoria).toHaveBeenCalledWith("matriz_exportar", "evento-1", "usuario@iimp.org.pe", expect.stringContaining("selección"));

    await expect(
      servicio.exportar({ email: "x", roles: [], permissions: [], eventoId: "e" }, {}),
    ).rejects.toMatchObject({ status: 403 });
    await expect(servicio.exportar({ ...sesion([]), eventoId: undefined }, {})).rejects.toMatchObject({ status: 400 });
  });

  it("exportar: rechaza exportaciones por encima del maximo", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.listarParaExportar.mockResolvedValue(Array.from({ length: DD_MATRIZ_EXPORT_MAX + 1 }, () => ({ vinculo: vinculo(), empresa: null })));
    await expect(servicio.exportar(sesion([]), {})).rejects.toMatchObject({ status: 400 });
  });

  it("resumen: consulta los indicadores del evento activo y exige permiso", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.resumen.mockResolvedValue({ total: 3 });
    expect(await servicio.resumen(sesion([]))).toEqual({ total: 3 });
    expect(repo.resumen).toHaveBeenCalledWith("evento-1");
    await expect(servicio.resumen({ email: "x", roles: [], permissions: [], eventoId: "e" })).rejects.toMatchObject({ status: 403 });
  });

  it("bloquea APTO si Comunicaciones no tiene veredicto sin hallazgos", async () => {
    const { servicio } = crear(vinculo());
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
        id: "v-1",
        resultadoFinal: "APTO",
        finalComentario: "Intento de cierre sin Comunicaciones.",
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("bypass: con confirmacion explicita permite APTO sin Comunicaciones y lo deja en la auditoria", async () => {
    const { servicio, repo } = crear(vinculo());
    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-1",
      resultadoFinal: "APTO",
      finalComentario: "Cierre con sustento interno.",
      omitirValidacionComunicaciones: true,
    });
    expect((repo.actualizarVinculo.mock.calls[0]?.[1] as Record<string, unknown>).resultadoFinal).toBe("apto");
    const auditoria = repo.registrarAuditoria.mock.calls.find((llamada) => llamada[0] === "matriz_bypass_comunicaciones");
    expect(auditoria?.[2]).toBe("usuario@iimp.org.pe");
    expect(auditoria?.[3]).toContain("sin veredicto de Comunicaciones");
  });

  it("bypass: sin comentario interno sigue siendo rechazado y sin la marca sigue el 409", async () => {
    const { servicio } = crear(vinculo());
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", resultadoFinal: "APTO", omitirValidacionComunicaciones: true }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-1", resultadoFinal: "APTO", finalComentario: "x" }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("cierra la empresa como APTO cuando el ultimo vinculo tambien queda APTO", async () => {
    const empresa = vinculo({
      id: "v-empresa",
      tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA,
      resultadoFinal: null,
      sig: {
        ...BLOQUE_VACIO,
        resultado: DD_MATRIZ_RESULTADOS.ACEPTADO,
        conclusion: DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES,
      },
      reputacional: REPUTACIONAL_APROBADO,
    });
    const representante = vinculo({
      id: "v-rep",
      tipo: DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE,
      resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO,
      reputacional: REPUTACIONAL_APROBADO,
    });
    const beneficiario = vinculo({
      id: "v-ben",
      tipo: DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO,
      resultadoFinal: null,
      reputacional: REPUTACIONAL_APROBADO,
    });
    const { servicio, repo } = crear(beneficiario);
    repo.findVinculoEmpresa.mockResolvedValue(empresa);
    repo.listarVinculosExpediente.mockResolvedValue([
      empresa,
      representante,
      { ...beneficiario, resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO },
    ]);

    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-ben",
      resultadoFinal: "APTO",
      finalComentario: "Cierre del ultimo vinculo.",
    });

    const cierre = repo.actualizarVinculo.mock.calls.find(([id]) => id === "v-empresa")?.[1];
    expect(cierre).toMatchObject({
      resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO,
      finalPor: "usuario@iimp.org.pe",
      finalComentario: "Cierre automático: todos los vínculos quedaron APTO.",
    });
    expect(repo.registrarAuditoria).toHaveBeenCalledWith(
      "matriz_cierre_automatico",
      "DD-2026-0001",
      "usuario@iimp.org.pe",
      expect.any(String),
    );
  });

  it("no cierra la empresa automaticamente si algun vinculo no es APTO", async () => {
    const empresa = vinculo({
      id: "v-empresa",
      tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA,
      resultadoFinal: null,
    });
    const representante = vinculo({
      id: "v-rep",
      tipo: DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE,
      resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO_CON_OBSERVACIONES,
    });
    const beneficiario = vinculo({
      id: "v-ben",
      tipo: DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO,
      resultadoFinal: null,
      reputacional: REPUTACIONAL_APROBADO,
    });
    const { servicio, repo } = crear(beneficiario);
    repo.findVinculoEmpresa.mockResolvedValue(empresa);
    repo.listarVinculosExpediente.mockResolvedValue([
      empresa,
      representante,
      { ...beneficiario, resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO },
    ]);

    await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
      id: "v-ben",
      resultadoFinal: "APTO",
      finalComentario: "Cierre del ultimo vinculo.",
    });

    expect(repo.actualizarVinculo.mock.calls.some(([id]) => id === "v-empresa")).toBe(false);
  });

  describe("APTO con Legal sin cerrar", () => {
    const esperaCliente = { estado: DD_ESTADOS.OBSERVADA, decisionLegal: DD_ACCIONES_LEGAL.OBSERVAR };
    const pendienteGerencia = { estado: DD_ESTADOS.EN_LEGAL, decisionLegal: DD_ACCIONES_LEGAL.RECHAZAR };
    const conExpediente = (v: DdMatrizVinculoEntity, expediente: Partial<DdMatrizVinculoEntity["expediente"]>) => ({
      ...v,
      expediente: { ...v.expediente, ...expediente },
    });
    const conPuente = (v: DdMatrizVinculoEntity) => {
      const { repo } = crear(v);
      const aprobar = vi.fn().mockResolvedValue(undefined);
      return { repo, aprobar, servicio: new DdMatrizEvaluacionApplicationService(repo, aprobar) };
    };

    it.each([
      ["esperando la respuesta del cliente a Requiere DD reforzada", esperaCliente],
      ["en Legal con Observado pendiente de Gerencia", pendienteGerencia],
      ["en Legal sin decision", { estado: DD_ESTADOS.EN_LEGAL, decisionLegal: null }],
    ])("rechaza el APTO de la empresa %s sin guardar nada", async (_caso, expediente) => {
      const empresa = conExpediente(
        vinculo({ id: "v-empresa", tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA, reputacional: REPUTACIONAL_APROBADO }),
        expediente,
      );
      const { servicio, repo, aprobar } = conPuente(empresa);

      await expect(
        servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), {
          id: "v-empresa",
          resultadoFinal: "APTO",
          finalComentario: "Cierre",
          omitirValidacionComunicaciones: true,
        }),
      ).rejects.toThrow(DD_MENSAJES.APTO_LEGAL_PENDIENTE);
      expect(repo.actualizarVinculo).not.toHaveBeenCalled();
      expect(aprobar).not.toHaveBeenCalled();
    });

    it("rechaza el APTO de la empresa en un estado sin aprobacion (rechazada) sin guardar nada", async () => {
      const empresa = conExpediente(
        vinculo({
          id: "v-empresa",
          tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA,
          resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
          reputacional: REPUTACIONAL_APROBADO,
        }),
        { estado: DD_ESTADOS.RECHAZADA, decisionLegal: DD_ACCIONES_LEGAL.CONFORME },
      );
      const { servicio, repo, aprobar } = conPuente(empresa);

      await expect(
        servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-empresa", resultadoFinal: "APTO", finalComentario: "Cierre" }),
      ).rejects.toThrow(DD_MENSAJES.APTO_ESTADO_NO_PERMITIDO);
      expect(repo.actualizarVinculo).not.toHaveBeenCalled();
      expect(aprobar).not.toHaveBeenCalled();
    });

    it("el vinculo queda APTO pero la empresa no se cierra sola ni aprueba la DD", async () => {
      const empresa = conExpediente(
        vinculo({
          id: "v-empresa",
          tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA,
          sig: { ...BLOQUE_VACIO, resultado: DD_MATRIZ_RESULTADOS.ACEPTADO, conclusion: DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES },
          reputacional: REPUTACIONAL_APROBADO,
        }),
        esperaCliente,
      );
      const beneficiario = conExpediente(
        vinculo({ id: "v-ben", tipo: DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO, reputacional: REPUTACIONAL_APROBADO }),
        esperaCliente,
      );
      const { servicio, repo, aprobar } = conPuente(beneficiario);
      repo.findVinculoEmpresa.mockResolvedValue(empresa);
      repo.listarVinculosExpediente.mockResolvedValue([
        empresa,
        { ...beneficiario, resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO },
      ]);

      await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-ben", resultadoFinal: "APTO", finalComentario: "Sin hallazgos" });

      expect(repo.actualizarVinculo.mock.calls.map(([id]) => id)).toEqual(["v-ben"]);
      expect(aprobar).not.toHaveBeenCalled();
    });

    it("un APTO previo de la empresa no aprueba la DD ni falla al guardar otro vinculo mientras esta en Legal", async () => {
      const empresa = conExpediente(
        vinculo({ id: "v-empresa", tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA, resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO }),
        pendienteGerencia,
      );
      const representante = conExpediente(vinculo({ id: "v-rep", tipo: DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE }), pendienteGerencia);
      const { servicio, repo, aprobar } = conPuente(representante);
      repo.findVinculoEmpresa.mockResolvedValue(empresa);

      await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-rep", sig: { resultado: "ACEPTADO" } });

      expect(aprobar).not.toHaveBeenCalled();
    });

    it("control: en revision el APTO de la empresa aprueba la DD", async () => {
      const empresa = vinculo({ id: "v-empresa", tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA, reputacional: REPUTACIONAL_APROBADO });
      const { servicio, repo, aprobar } = conPuente(empresa);
      repo.findVinculo
        .mockResolvedValueOnce(empresa)
        .mockResolvedValue({ ...empresa, resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.APTO });

      await servicio.guardar(sesion([PERMISSIONS.DD_REVISION]), { id: "v-empresa", resultadoFinal: "APTO", finalComentario: "Cierre" });

      expect(aprobar).toHaveBeenCalledWith("exp-1", expect.anything());
    });
  });

  it("administrador accede a todo sin permisos explicitos", async () => {
    const { servicio } = crear(vinculo());
    const detalle = await servicio.detalle(
      { email: "a", roles: [ROLES.ADMIN], permissions: [], eventoId: "e" },
      "v-1",
    );
    expect(detalle.permisos.editarSig).toBe(true);
    expect(detalle.permisos.editarCompliance).toBe(false);
  });
});

describe("tope de adjuntos por vinculo", () => {
  const s = sesion([PERMISSIONS.DD_REVISION]);
  const oefa = `${DD_MATRIZ_CRITERIO_PREFIJO}oefa` as DdMatrizAdjuntoEntity["categoria"];
  const conAdjuntos = (cantidad: number) =>
    crear(vinculo(), Array.from({ length: cantidad }, (_, i) => ({ ...evidencia("oefa"), id: `e-${i}` }))).servicio;

  it("admite 107 resoluciones de OEFA sobre 7 adjuntos previos y una carga masiva de ese tamano", async () => {
    await expect(conAdjuntos(7 + 107 - 1).autorizarAdjunto(s, "v-1", oefa)).resolves.toBeDefined();
    expect(DD_REPOSITORIO_IMPORT_MAX_ARCHIVOS).toBeGreaterThanOrEqual(107);
  });

  it("acepta el ultimo cupo y rechaza el siguiente indicando cuantos hay", async () => {
    await expect(conAdjuntos(DD_MATRIZ_ADJUNTOS_MAX - 1).autorizarAdjunto(s, "v-1", oefa)).resolves.toBeDefined();
    await expect(conAdjuntos(DD_MATRIZ_ADJUNTOS_MAX).autorizarAdjunto(s, "v-1", oefa)).rejects.toMatchObject({
      status: 400,
      message: `El vínculo ya tiene ${DD_MATRIZ_ADJUNTOS_MAX} adjuntos, sumando todos los criterios. El máximo es ${DD_MATRIZ_ADJUNTOS_MAX}.`,
    });
  });
});

describe("permisos propios de Informes DD y Centro documental DD", () => {
  const solo = (permiso: string) => ({ email: "doc@iimp.org.pe", roles: [], permissions: [permiso], eventoId: "evento-1" });

  it("Informes DD puede leer (lista, detalle y abrir) pero no editar ni cargar evidencias", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.listar.mockResolvedValue({ data: [], total: 0 });
    repo.findVinculoEmpresa.mockResolvedValue(vinculo({ id: "v-emp", tipo: DD_MATRIZ_TIPOS_VINCULO.EMPRESA }));
    const s = solo(PERMISSIONS.DD_INFORMES);
    await expect(servicio.listar(s, { page: 1, perPage: 10 })).resolves.toBeDefined();
    await expect(servicio.detalle(s, "v-1")).resolves.toBeDefined();
    await expect(servicio.vinculoEmpresaDeExpediente(s, "exp-1")).resolves.toBeDefined();
    await expect(servicio.guardar(s, { id: "v-1", sig: { resultado: "ACEPTADO" } })).rejects.toMatchObject({ status: 403 });
    await expect(servicio.autorizarAdjunto(s, "v-1", DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_INFORME)).rejects.toMatchObject({ status: 403 });
    await expect(servicio.resumen(s)).rejects.toMatchObject({ status: 403 });
  });

  it("Centro documental DD lee y carga evidencias de cualquier categoria", async () => {
    const { servicio, repo } = crear(vinculo());
    repo.listar.mockResolvedValue({ data: [], total: 0 });
    const s = solo(PERMISSIONS.DD_REPOSITORIO);
    await expect(servicio.listar(s, { page: 1, perPage: 10 })).resolves.toBeDefined();
    await expect(servicio.autorizarAdjunto(s, "v-1", DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_INFORME)).resolves.toBeDefined();
    await expect(servicio.autorizarAdjunto(s, "v-1", DD_MATRIZ_ADJUNTO_CATEGORIAS.REPUTACIONAL_SUSTENTO)).resolves.toBeDefined();
    await expect(servicio.guardar(s, { id: "v-1", sig: { resultado: "ACEPTADO" } })).rejects.toMatchObject({ status: 403 });
  });

  it("Centro documental DD elimina solo las evidencias que subio", async () => {
    const propia = { ...informe(), id: "a-propia", creadoPor: "doc@iimp.org.pe" };
    const ajena = { ...informe(), id: "a-ajena", creadoPor: "otro@iimp.org.pe" };
    const { servicio, repo } = crear(vinculo(), [propia, ajena]);
    repo.findAdjunto.mockImplementation(async (id: string) => (id === "a-propia" ? propia : ajena));
    const s = solo(PERMISSIONS.DD_REPOSITORIO);
    await expect(servicio.eliminarAdjunto(s, "a-propia")).resolves.toBeUndefined();
    await expect(servicio.eliminarAdjunto(s, "a-ajena")).rejects.toMatchObject({ status: 403 });
  });

  it("sin ninguno de los permisos no hay acceso", async () => {
    const { servicio } = crear(vinculo());
    await expect(servicio.detalle(solo(PERMISSIONS.DD_REPUTACION), "v-1")).rejects.toMatchObject({ status: 403 });
  });
});
