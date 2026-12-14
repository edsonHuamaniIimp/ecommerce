import { describe, expect, it, vi } from "vitest";
import { DebidaDiligenciaApplicationService } from "../debida-diligencia-service";
import type { IDebidaDiligenciaRepository } from "@/domain/ports/debida-diligencia-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IDebidaDiligenciaNotificacionPort } from "@/domain/ports/debida-diligencia-notificacion";
import type { IDebidaDiligenciaDocumentoValidator } from "@/domain/ports/debida-diligencia-documento-validator";
import {
  DD_MATRIZ_CONCLUSIONES,
  DD_MATRIZ_RESULTADOS,
  DD_REPUTACION_ESTADOS,
  DD_REPUTACION_ORDEN,
  DD_REPUTACION_RESULTADOS,
  PERMISSIONS,
} from "@/lib/shared/constants";

const CASO = {
  derivadoPor: "sig@iimp.org.pe",
  vinculoId: "v-1",
  expedienteId: "exp-1",
  estadoAnterior: DD_REPUTACION_ESTADOS.EN_ANALISIS,
};

/** Vinculos derivados de la DD; por defecto todos cerrados por Comunicaciones. */
const resumen = (pendientes = 0) => ({
  codigo: "DD-2026-0001",
  razonSocial: "YURA S.A.",
  matrizEmpresaId: "fila-1",
  pendientes,
  casos: [
    { nombre: "YURA S.A.", tipo: "empresa", resultado: DD_REPUTACION_RESULTADOS.ACEPTADO },
    { nombre: "Ana Pérez", tipo: "representante", resultado: DD_REPUTACION_RESULTADOS.OBSERVADO },
  ],
});

const COMUNICACIONES = {
  email: "comunicaciones@iimp.org.pe",
  roles: [],
  permissions: [PERMISSIONS.DD_REPUTACION],
  eventoId: "evento-1",
};

const cierre = {
  id: "caso-1",
  resultado: DD_REPUTACION_RESULTADOS.OBSERVADO,
  comentario: "Antecedente registrado.",
  linkHallazgos: "https://ejemplo.pe/fuente",
  cerrar: true,
  notificar: false,
};

function crearServicio() {
  const repo = {
    actualizarReputacion: vi.fn().mockResolvedValue(CASO),
    actualizarDictamenMatriz: vi.fn().mockResolvedValue(undefined),
    iniciarReputacion: vi.fn().mockResolvedValue({
      estado: DD_REPUTACION_ESTADOS.EN_ANALISIS,
      vinculoId: "v-1",
    }),
    actualizarObservacionReputacion: vi.fn().mockResolvedValue(CASO),
    resumenReputacionExpediente: vi.fn().mockResolvedValue(resumen()),
    actualizarObservacionMatriz: vi.fn().mockResolvedValue(undefined),
    registrarAuditoria: vi.fn().mockResolvedValue(undefined),
    listarReputacion: vi.fn().mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      perPage: 10,
      totalPages: 0,
    }),
  } as unknown as IDebidaDiligenciaRepository;
  const notificaciones = {
    notificarLogistica: vi.fn(),
    notificarReputacionCompleta: vi.fn().mockResolvedValue(undefined),
  } as unknown as IDebidaDiligenciaNotificacionPort;
  const servicio = new DebidaDiligenciaApplicationService(
    repo,
    {} as IAuthRepository,
    notificaciones,
    {} as IDebidaDiligenciaDocumentoValidator,
  );
  return { servicio, repo, notificaciones };
}

describe("reputacionObservar - aviso a SIG", () => {
  it("al cerrar el último vínculo pendiente avisa una vez a SIG con todos los vínculos y su resultado", async () => {
    const { servicio, repo, notificaciones } = crearServicio();

    await servicio.reputacionObservar(cierre, COMUNICACIONES);

    expect(repo.resumenReputacionExpediente).toHaveBeenCalledWith("exp-1");
    expect(notificaciones.notificarReputacionCompleta).toHaveBeenCalledTimes(1);
    expect(notificaciones.notificarReputacionCompleta).toHaveBeenCalledWith({
      codigo: "DD-2026-0001",
      razonSocial: "YURA S.A.",
      revisor: "comunicaciones@iimp.org.pe",
      vinculos: [
        { nombre: "YURA S.A.", tipo: "empresa", resultado: "ACEPTADO" },
        { nombre: "Ana Pérez", tipo: "representante", resultado: "OBSERVADO" },
      ],
      ruta: "/dashboard/debida-diligencia/matriz/fila-1",
    });
  });

  it("no avisa mientras queden vínculos de la DD en Comunicaciones", async () => {
    const { servicio, repo, notificaciones } = crearServicio();
    (repo.resumenReputacionExpediente as ReturnType<typeof vi.fn>).mockResolvedValue(resumen(1));

    await servicio.reputacionObservar(cierre, COMUNICACIONES);

    expect(notificaciones.notificarReputacionCompleta).not.toHaveBeenCalled();
  });

  it("un borrador o volver a guardar un caso ya cerrado no avisa", async () => {
    const borrador = crearServicio();
    await borrador.servicio.reputacionObservar({ ...cierre, cerrar: false }, COMUNICACIONES);
    expect(borrador.repo.resumenReputacionExpediente).not.toHaveBeenCalled();
    expect(borrador.notificaciones.notificarReputacionCompleta).not.toHaveBeenCalled();

    const yaCerrado = crearServicio();
    (yaCerrado.repo.actualizarObservacionReputacion as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...CASO,
      estadoAnterior: DD_REPUTACION_ESTADOS.CERRADA,
    });
    await yaCerrado.servicio.reputacionObservar(cierre, COMUNICACIONES);
    expect(yaCerrado.notificaciones.notificarReputacionCompleta).not.toHaveBeenCalled();
  });

  it("si el aviso falla, el cierre de Comunicaciones se mantiene", async () => {
    const { servicio, repo } = crearServicio();
    (repo.resumenReputacionExpediente as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("bd caida"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(servicio.reputacionObservar(cierre, COMUNICACIONES)).resolves.toBeUndefined();
    expect(repo.actualizarObservacionMatriz).toHaveBeenCalled();
  });
});

describe("reputacionResolver", () => {
  it("refleja el dictamen en la fila de matriz del vínculo", async () => {
    const { servicio, repo } = crearServicio();

    await servicio.reputacionResolver(
      {
        id: "caso-1",
        resultado: DD_REPUTACION_RESULTADOS.SIN_HALLAZGOS,
        comentario: "Sin antecedentes.",
        linkHallazgos: null,
        cerrar: true,
        notificar: false,
      },
      {
        email: "comunicaciones@iimp.org.pe",
        roles: [],
        permissions: [PERMISSIONS.DD_REPUTACION],
        eventoId: "evento-1",
      },
    );

    expect(repo.actualizarDictamenMatriz).toHaveBeenCalledWith(
      "v-1",
      expect.objectContaining({
        resultado: DD_MATRIZ_RESULTADOS.ACEPTADO,
        conclusion: DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES,
        observaciones: "Sin antecedentes.",
        responsable: "comunicaciones@iimp.org.pe",
      }),
    );
  });

  it("marca el vínculo en revisión al comenzar la revisión", async () => {
    const { servicio, repo } = crearServicio();

    const resultado = await servicio.iniciarReputacion("caso-1", {
      email: "comunicaciones@iimp.org.pe",
      roles: [],
      permissions: [PERMISSIONS.DD_REPUTACION],
      eventoId: "evento-1",
    });

    expect(resultado.estado).toBe(DD_REPUTACION_ESTADOS.EN_ANALISIS);
    expect(repo.iniciarReputacion).toHaveBeenCalledWith(
      "caso-1",
      "comunicaciones@iimp.org.pe",
    );
  });

  it("guarda un borrador sin cerrar ni escribir en la matriz", async () => {
    const { servicio, repo } = crearServicio();

    await servicio.reputacionObservar(
      {
        id: "caso-1",
        resultado: DD_REPUTACION_RESULTADOS.ACEPTADO,
        comentario: "Se encontró una nota de prensa.",
        linkHallazgos: "https://ejemplo.pe/nota",
        cerrar: false,
        notificar: false,
      },
      {
        email: "comunicaciones@iimp.org.pe",
        roles: [],
        permissions: [PERMISSIONS.DD_REPUTACION],
        eventoId: "evento-1",
      },
    );

    expect(repo.actualizarObservacionReputacion).toHaveBeenCalledWith(
      "caso-1",
      expect.objectContaining({
        estado: DD_REPUTACION_ESTADOS.EN_ANALISIS,
        resultado: DD_REPUTACION_RESULTADOS.ACEPTADO,
        comentario: "Se encontró una nota de prensa.",
        linkHallazgos: "https://ejemplo.pe/nota",
      }),
    );
    expect(repo.actualizarObservacionMatriz).not.toHaveBeenCalled();
    expect(repo.actualizarDictamenMatriz).not.toHaveBeenCalled();
  });

  it("al guardar y cerrar refleja el resultado en la matriz", async () => {
    const { servicio, repo } = crearServicio();

    await servicio.reputacionObservar(
      {
        id: "caso-1",
        resultado: DD_REPUTACION_RESULTADOS.OBSERVADO,
        comentario: "Antecedente registrado.",
        linkHallazgos: "https://ejemplo.pe/fuente",
        cerrar: true,
        notificar: false,
      },
      {
        email: "comunicaciones@iimp.org.pe",
        roles: [],
        permissions: [PERMISSIONS.DD_REPUTACION],
        eventoId: "evento-1",
      },
    );

    expect(repo.actualizarObservacionReputacion).toHaveBeenCalledWith(
      "caso-1",
      expect.objectContaining({
        estado: DD_REPUTACION_ESTADOS.CERRADA,
        resultado: DD_REPUTACION_RESULTADOS.OBSERVADO,
      }),
    );
    expect(repo.actualizarObservacionMatriz).toHaveBeenCalledWith(
      "v-1",
      expect.objectContaining({
        resultado: DD_REPUTACION_RESULTADOS.OBSERVADO,
        observaciones: "Antecedente registrado.\nFuente: https://ejemplo.pe/fuente",
      }),
    );
  });

  it("guarda los términos OBSERVADO y REQUIERE DEBIDA DILIGENCIA en la matriz", async () => {
    const { servicio, repo } = crearServicio();
    const sesion = {
      email: "comunicaciones@iimp.org.pe",
      roles: [],
      permissions: [PERMISSIONS.DD_REPUTACION],
      eventoId: "evento-1",
    };

    await servicio.reputacionResolver(
      {
        id: "caso-1",
        resultado: DD_REPUTACION_RESULTADOS.OBSERVADO,
        comentario: "Antecedente registrado.",
        linkHallazgos: "https://ejemplo.pe/fuente",
        cerrar: false,
        notificar: false,
      },
      sesion,
    );
    expect(repo.actualizarDictamenMatriz).toHaveBeenLastCalledWith(
      "v-1",
      expect.objectContaining({
        resultado: DD_MATRIZ_RESULTADOS.OBSERVADO,
        conclusion: DD_MATRIZ_CONCLUSIONES.OBSERVADO,
      }),
    );

    await servicio.reputacionResolver(
      {
        id: "caso-1",
        resultado: DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA,
        comentario: "Requiere revisión adicional.",
        linkHallazgos: "https://ejemplo.pe/fuente",
        cerrar: false,
        notificar: false,
      },
      sesion,
    );
    expect(repo.actualizarDictamenMatriz).toHaveBeenLastCalledWith(
      "v-1",
      expect.objectContaining({
        resultado: DD_MATRIZ_RESULTADOS.OBSERVADO,
        conclusion: DD_MATRIZ_CONCLUSIONES.REQUIERE_DEBIDA_DILIGENCIA,
      }),
    );
  });
});

describe("reputacionListar", () => {
  it("traslada el rango de fechas y el orden al repositorio", async () => {
    const { servicio, repo } = crearServicio();

    await servicio.reputacionListar(
      {
        page: 2,
        perPage: 15,
        search: "  empresa  ",
        estado: "por_revisar",
        desde: "2026-01-01",
        hasta: "2026-01-31",
        orden: DD_REPUTACION_ORDEN.ANTIGUOS,
      },
      {
        email: "comunicaciones@iimp.org.pe",
        roles: [],
        permissions: [PERMISSIONS.DD_REPUTACION],
        eventoId: "evento-1",
      },
    );

    expect(repo.listarReputacion).toHaveBeenCalledWith({
      eventoId: "evento-1",
      page: 2,
      perPage: 15,
      search: "empresa",
      estado: "por_revisar",
      desde: "2026-01-01",
      hasta: "2026-01-31",
      orden: DD_REPUTACION_ORDEN.ANTIGUOS,
    });
  });
});
