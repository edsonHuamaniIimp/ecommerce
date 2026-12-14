import { describe, expect, it, vi } from "vitest";
import { DebidaDiligenciaApplicationService } from "../debida-diligencia-service";
import { CONFIG_DEFAULT } from "../dd-configuracion-service";
import type { DdExpedienteEntity } from "@/domain/models/debida-diligencia";
import type { DdConfiguracionEntity } from "@/domain/models/dd-configuracion";
import type {
  DdConclusionMatrizCierre,
  IDebidaDiligenciaRepository,
} from "@/domain/ports/debida-diligencia-repository";
import type { IDdConfiguracionRepository } from "@/domain/ports/dd-configuracion-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IDebidaDiligenciaNotificacionPort } from "@/domain/ports/debida-diligencia-notificacion";
import type { IDebidaDiligenciaDocumentoValidator } from "@/domain/ports/debida-diligencia-documento-validator";
import {
  DD_ACCIONES_LEGAL,
  DD_CIERRE_AUTOMATICO,
  DD_CONFIG_CIERRE_ESTADOS,
  DD_ESTADOS,
  DD_HISTORIAL_TIPOS,
  DD_MATRIZ_RESULTADOS_FINALES,
  DD_MENSAJES,
} from "@/lib/shared/constants";

/** Miercoles 25/11/2026 06:00 Lima. Con 3 dias habiles, el limite es el viernes 20/11 06:00 Lima. */
const AHORA = new Date("2026-11-25T06:00:00-05:00");
const LIMITE = new Date("2026-11-20T06:00:00-05:00");
const ANTES = new Date("2026-11-10T10:00:00-05:00");
const RECIENTE = new Date("2026-11-24T10:00:00-05:00");

/**
 * Fila de empresa de la matriz; por defecto: SIG registro DOCUMENTACIÓN OBSERVADA en la matriz,
 * expediente Observado fuera de Legal y observado dentro del sistema.
 */
const conclusion = (expedienteId: string, parcial: Partial<DdConclusionMatrizCierre> = {}): DdConclusionMatrizCierre => ({
  expedienteId,
  resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
  finalFecha: ANTES,
  estadoExpediente: DD_ESTADOS.OBSERVADA,
  decisionLegal: null,
  fechaRevision: ANTES,
  observacionesRegistradas: 1,
  empresaConCuenta: true,
  ...parcial,
});

function montar(
  reglas: Partial<DdConfiguracionEntity>,
  filas: DdConclusionMatrizCierre[],
  relectura?: Record<string, DdConclusionMatrizCierre>,
) {
  const repo = {
    listarConclusionesMatrizCierre: vi.fn(async (params: { expedienteIds?: string[] }) => {
      if (!params.expedienteIds) return filas;
      return params.expedienteIds
        .map((id) => relectura?.[id] ?? filas.find((f) => f.expedienteId === id))
        .filter((f): f is DdConclusionMatrizCierre => Boolean(f));
    }),
    actualizarEstado: vi.fn(async (id: string) => ({ id, estado: DD_ESTADOS.RECHAZADA }) as unknown as DdExpedienteEntity),
    registrarHistorial: vi.fn().mockResolvedValue(undefined),
    registrarResultadoFinalMatriz: vi.fn().mockResolvedValue(undefined),
    registrarResultadoFinalVinculosAbiertos: vi.fn().mockResolvedValue(1),
  };
  const configuracion: Pick<IDdConfiguracionRepository, "obtener"> = {
    obtener: vi.fn().mockResolvedValue({ ...CONFIG_DEFAULT, plazoDiasHabiles: 3, ...reglas }),
  };
  const servicio = new DebidaDiligenciaApplicationService(
    repo as unknown as IDebidaDiligenciaRepository,
    {} as IAuthRepository,
    {} as IDebidaDiligenciaNotificacionPort,
    {} as IDebidaDiligenciaDocumentoValidator,
    configuracion as IDdConfiguracionRepository,
  );
  return { servicio, repo };
}

const SIN_RESPUESTA = { estadoCierreAutomatico: DD_CONFIG_CIERRE_ESTADOS.SIN_RESPUESTA };

describe("DebidaDiligenciaApplicationService.cerrarObservadasVencidas", () => {
  it("SIN RESPUESTA: registra SIN RESPUESTA en la matriz y cierra el expediente del cliente", async () => {
    const { servicio, repo } = montar(SIN_RESPUESTA, [conclusion("exp-1")]);
    const r = await servicio.cerrarObservadasVencidas({ ahora: AHORA });

    expect(repo.listarConclusionesMatrizCierre).toHaveBeenCalledWith({ limite: LIMITE, max: DD_CIERRE_AUTOMATICO.LOTE_MAX });
    expect(repo.registrarResultadoFinalMatriz).toHaveBeenCalledWith("exp-1", expect.objectContaining({
      resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA,
      actor: DD_CIERRE_AUTOMATICO.ACTOR,
    }));
    expect(repo.actualizarEstado).toHaveBeenCalledWith("exp-1", expect.objectContaining({
      estado: DD_ESTADOS.RECHAZADA,
      motivoRechazo: DD_MENSAJES.CIERRE_SIN_RESPUESTA,
      revisadoPor: DD_CIERRE_AUTOMATICO.ACTOR,
    }));
    expect(repo.registrarHistorial).toHaveBeenCalledWith("exp-1", expect.objectContaining({
      tipo: DD_HISTORIAL_TIPOS.RECHAZO,
      estado: DD_ESTADOS.RECHAZADA,
    }));
    expect(r).toMatchObject({ candidatos: 1, cerrados: ["exp-1"], errores: 0, simulado: false });
  });

  it("SIN RESPUESTA: los demas vinculos abiertos tambien quedan SIN RESPUESTA (no se ven NO APTO)", async () => {
    const { servicio, repo } = montar(SIN_RESPUESTA, [conclusion("exp-1")]);
    await servicio.cerrarObservadasVencidas({ ahora: AHORA });
    expect(repo.registrarResultadoFinalVinculosAbiertos).toHaveBeenCalledWith("exp-1", {
      resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA,
      comentario: DD_MENSAJES.CIERRE_SIN_RESPUESTA,
      actor: DD_CIERRE_AUTOMATICO.ACTOR,
      fecha: AHORA,
    });
  });

  it("simular no registra nada en los vinculos", async () => {
    const { servicio, repo } = montar(SIN_RESPUESTA, [conclusion("exp-1")]);
    await servicio.cerrarObservadasVencidas({ ahora: AHORA, simular: true });
    expect(repo.registrarResultadoFinalVinculosAbiertos).not.toHaveBeenCalled();
  });

  it("NO APTO: registra NO APTO en la matriz con el motivo de plazo vencido", async () => {
    const { servicio, repo } = montar({ estadoCierreAutomatico: DD_CONFIG_CIERRE_ESTADOS.NO_APTO }, [conclusion("exp-1")]);
    await servicio.cerrarObservadasVencidas({ ahora: AHORA });
    expect(repo.registrarResultadoFinalMatriz).toHaveBeenCalledWith("exp-1", expect.objectContaining({
      resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
    }));
    expect(repo.actualizarEstado).toHaveBeenCalledWith("exp-1", expect.objectContaining({
      motivoRechazo: DD_MENSAJES.CIERRE_PLAZO_VENCIDO,
    }));
    /* NO APTO ya se deriva del estado rechazada: solo la fila de empresa guarda la conclusion. */
    expect(repo.registrarResultadoFinalVinculosAbiertos).not.toHaveBeenCalled();
  });

  it("solo la DOCUMENTACIÓN OBSERVADA que SIG registro en la matriz, con el expediente Observado y el plazo vencido", async () => {
    const filas = [
      /* Guardada en la matriz: el plazo cuenta desde que se registro. */
      conclusion("guardada"),
      /* Guardada hace poco: aun dentro del plazo. */
      conclusion("reciente", { finalFecha: RECIENTE }),
      /* Expediente Observado pero SIG registro otra conclusion en la matriz. */
      conclusion("otra", { resultadoFinal: DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION }),
      /* Observada desde la bandeja DD: sin conclusion guardada en la matriz (solo deducida del estado). */
      conclusion("bandeja-dd", { resultadoFinal: null, finalFecha: null }),
      /* La matriz dice DOCUMENTACIÓN OBSERVADA pero el expediente esta en revision. */
      conclusion("en-revision", { estadoExpediente: DD_ESTADOS.EN_REVISION }),
    ];
    const { servicio } = montar(SIN_RESPUESTA, filas);
    const r = await servicio.cerrarObservadasVencidas({ ahora: AHORA });
    expect(r.cerrados).toEqual(["guardada"]);
  });

  it("nunca cierra un expediente en la etapa de Legal", async () => {
    const filas = [
      /* "Requiere DD reforzada": Observado por Legal, aparece en la bandeja de Legal. */
      conclusion("legal-reforzada", { decisionLegal: DD_ACCIONES_LEGAL.OBSERVAR }),
      /* En Legal (incluye Observado pendiente de Gerencia). */
      conclusion("en-legal", { estadoExpediente: DD_ESTADOS.EN_LEGAL, decisionLegal: DD_ACCIONES_LEGAL.RECHAZAR }),
      /* Legal ya resolvio y SIG observo despues en la matriz: si corre plazo. */
      conclusion("legal-resuelto", { decisionLegal: DD_ACCIONES_LEGAL.APROBAR }),
    ];
    const { servicio, repo } = montar(SIN_RESPUESTA, filas);
    const r = await servicio.cerrarObservadasVencidas({ ahora: AHORA });
    expect(r.cerrados).toEqual(["legal-resuelto"]);
    expect(repo.actualizarEstado).not.toHaveBeenCalledWith("legal-reforzada", expect.anything());
    expect(repo.actualizarEstado).not.toHaveBeenCalledWith("en-legal", expect.anything());
  });

  it("no cierra un importado del Excel en DOCUMENTACIÓN OBSERVADA sin observaciones en el sistema", async () => {
    const filas = [
      conclusion("importado", { observacionesRegistradas: 0 }),
      conclusion("observado-en-sistema"),
    ];
    const { servicio, repo } = montar(SIN_RESPUESTA, filas);
    const r = await servicio.cerrarObservadasVencidas({ ahora: AHORA });
    expect(r.cerrados).toEqual(["observado-en-sistema"]);
    expect(repo.actualizarEstado).not.toHaveBeenCalledWith("importado", expect.anything());
    expect(repo.registrarResultadoFinalMatriz).not.toHaveBeenCalledWith("importado", expect.anything());
  });

  it("no cierra un observado si la empresa no tiene cuenta activa para subsanar", async () => {
    const filas = [
      conclusion("sin-cuenta", { empresaConCuenta: false }),
      conclusion("con-cuenta"),
    ];
    const { servicio, repo } = montar(SIN_RESPUESTA, filas);
    const r = await servicio.cerrarObservadasVencidas({ ahora: AHORA });
    expect(r.cerrados).toEqual(["con-cuenta"]);
    expect(repo.actualizarEstado).not.toHaveBeenCalledWith("sin-cuenta", expect.anything());
    expect(repo.registrarResultadoFinalMatriz).not.toHaveBeenCalledWith("sin-cuenta", expect.anything());
  });

  it("DOCUMENTACIÓN OBSERVADA configurada: no consulta ni cierra nada", async () => {
    const { servicio, repo } = montar({ estadoCierreAutomatico: DD_CONFIG_CIERRE_ESTADOS.DOCUMENTACION_OBSERVADA }, [conclusion("exp-1")]);
    const r = await servicio.cerrarObservadasVencidas({ ahora: AHORA });
    expect(repo.listarConclusionesMatrizCierre).not.toHaveBeenCalled();
    expect(r.cerrados).toEqual([]);
  });

  it("si el cliente subsano antes del cierre (la matriz vuelve a EN REVISIÓN) no se cierra; al simular no cambia nada", async () => {
    const filas = [conclusion("exp-1"), conclusion("exp-2")];
    const subsanado = { "exp-2": conclusion("exp-2", { resultadoFinal: null, finalFecha: null, estadoExpediente: DD_ESTADOS.EN_REVISION }) };
    const { servicio, repo } = montar(SIN_RESPUESTA, filas, subsanado);
    const r = await servicio.cerrarObservadasVencidas({ ahora: AHORA, simular: true });
    expect(r).toMatchObject({ candidatos: 2, cerrados: ["exp-1"], simulado: true });
    expect(repo.actualizarEstado).not.toHaveBeenCalled();
    expect(repo.registrarResultadoFinalMatriz).not.toHaveBeenCalled();
    expect(repo.registrarHistorial).not.toHaveBeenCalled();
  });

  it("un error en un expediente no corta la corrida", async () => {
    const { servicio, repo } = montar(SIN_RESPUESTA, [conclusion("exp-1"), conclusion("exp-2")]);
    repo.actualizarEstado.mockRejectedValueOnce(new Error("bd caida"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await servicio.cerrarObservadasVencidas({ ahora: AHORA });
    expect(r).toMatchObject({ cerrados: ["exp-2"], errores: 1 });
  });
});
