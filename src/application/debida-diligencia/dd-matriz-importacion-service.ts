import { DomainError } from "@/domain/errors/domain-error";
import type { IDdMatrizEvaluacionRepository } from "@/domain/ports/dd-matriz-evaluacion-repository";
import type { IDdMatrizImportacionRepository } from "@/domain/ports/dd-matriz-importacion-repository";
import type { IDebidaDiligenciaRepository } from "@/domain/ports/debida-diligencia-repository";
import type { EmpresaInput } from "@/domain/models/empresa";
import type {
  DdMatrizImportConsultaEmpresa,
  DdMatrizImportDecision,
  DdMatrizImportEmpresaPlan,
  DdMatrizImportEvento,
  DdMatrizImportFallida,
  DdMatrizImportLectura,
  DdMatrizImportResultado,
  DdMatrizImportSimulacion,
  DdMatrizImportTotales,
} from "@/domain/models/dd-matriz-importacion";
import {
  API_ERROR_CODES,
  DD_EVENTO_TODOS,
  DD_MATRIZ_IMPORT_ACCIONES,
  DD_MATRIZ_IMPORT_CONFLICTOS,
  DD_MATRIZ_IMPORT_DATO_ACCIONES,
  DD_MATRIZ_IMPORT_DECISIONES,
  DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_MATRIZ_IMPORT_VINCULO_ACCIONES,
  PERMISSIONS,
  TIPOS_DOCUMENTO_EMPRESA,
} from "@/lib/shared/constants";
import { tienePermiso } from "@/lib/shared/utils/permisos";
import { dateUtils } from "@/lib/shared/utils/date";
import { esRucPeruano, paisFijadoPorDocumento } from "@/lib/shared/utils/documento-empresa";
import type { DdSession } from "@/application/debida-diligencia/debida-diligencia-service";
import {
  agruparPorDocumento,
  datoDecision,
  planificarImportacion,
} from "@/application/debida-diligencia/dd-matriz-importacion-plan";
import {
  cambiosImportacion,
  historialImportacion,
  sinCambios,
} from "@/application/debida-diligencia/dd-matriz-importacion-cambios";

export interface DdMatrizImportSimularEntrada {
  eventoId: string;
  archivo: string;
  hash: string;
  lectura: DdMatrizImportLectura;
  /** Lo que el usuario decidio en cada empresa (conflictos, empresas e items desmarcados). */
  decisiones?: DdMatrizImportDecision[];
}

export interface DdMatrizImportAplicarEntrada extends DdMatrizImportSimularEntrada {
  /** Hash del archivo que se reviso: si el Excel cambio, hay que revisarlo de nuevo. */
  hashRevisado: string;
}

/** Alta de la empresa cuando el RUC aun no existe (sin sincronizar con la fuente). */
export interface DdMatrizImportEmpresas {
  crearSiNoExiste(input: EmpresaInput, creadoPor: string | null): Promise<{ empresa: { id: string }; creada: boolean }>;
}

const GRABAN: readonly string[] = [DD_MATRIZ_IMPORT_ACCIONES.CREAR, DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR];

function contarTotales(lectura: DdMatrizImportLectura, empresas: DdMatrizImportEmpresaPlan[]): DdMatrizImportTotales {
  const porAccion = (accion: string) => empresas.filter((empresa) => empresa.accion === accion).length;
  const activas = empresas.filter((empresa) => GRABAN.includes(empresa.accion));
  const vinculos = activas.flatMap((empresa) => empresa.vinculos).filter((vinculo) => !vinculo.excluido);
  const datos = [
    ...activas.flatMap((empresa) => empresa.datos).filter((dato) => !dato.excluido),
    ...vinculos.flatMap((vinculo) => vinculo.datos),
  ];
  const documentos = activas.flatMap((empresa) => empresa.documentos).filter((documento) => !documento.excluido);
  return {
    filas: lectura.filas.length + lectura.errores.length,
    empresas: empresas.length,
    crear: porAccion(DD_MATRIZ_IMPORT_ACCIONES.CREAR),
    completar: porAccion(DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR),
    sinCambios: porAccion(DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS),
    omitir: porAccion(DD_MATRIZ_IMPORT_ACCIONES.OMITIR),
    noImportar: porAccion(DD_MATRIZ_IMPORT_ACCIONES.NO_IMPORTAR),
    conflictos: empresas.filter((empresa) => empresa.conflictos.length > 0).length,
    pendientes: empresas.filter((empresa) => empresa.pendiente).length,
    vinculosNuevos: vinculos.filter((vinculo) => vinculo.accion === DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO).length,
    vinculosCompletar: vinculos.filter((vinculo) => vinculo.accion === DD_MATRIZ_IMPORT_VINCULO_ACCIONES.COMPLETAR).length,
    documentosNuevos: documentos.filter((documento) => documento.accion === DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO).length,
    datosCompletar: datos.filter((dato) => dato.accion === DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR).length,
    diferencias: datos.filter((dato) => dato.accion === DD_MATRIZ_IMPORT_DATO_ACCIONES.DIFERENCIA).length,
    errores: lectura.errores.length,
  };
}

/** Codigo siguiente del mismo correlativo: DD-2026-0141 -> DD-2026-0142. */
export function codigoSiguiente(codigo: string): string {
  const partes = /^(.*?)(\d+)$/.exec(codigo);
  if (!partes) throw new Error(`Codigo de DD sin correlativo: ${codigo}`);
  const [, prefijo = "", numero = ""] = partes;
  return `${prefijo}${String(Number(numero) + 1).padStart(numero.length, "0")}`;
}

const mensajeError = (error: unknown): string =>
  error instanceof DomainError ? error.message : DD_MATRIZ_IMPORT_MENSAJES.ERROR_GRABAR;

/**
 * Importacion de DD desde el Excel de respuestas del formulario (Google Forms): datos de la
 * empresa, representante, beneficiarios y links de los documentos base. No importa conclusiones:
 * listas, bloques y resultado final se registran en la matriz. No envia correos.
 */
export class DdMatrizImportacionApplicationService {
  constructor(
    private readonly repo: IDdMatrizImportacionRepository,
    private readonly matriz: Pick<IDdMatrizEvaluacionRepository, "sincronizarEvento">,
    private readonly codigos: Pick<IDebidaDiligenciaRepository, "siguienteCodigo">,
    private readonly empresas: DdMatrizImportEmpresas,
  ) {}

  /** Se llama antes de leer el archivo, para no procesar Excel de quien no puede importar. */
  autorizar(session: DdSession): void {
    this.exigirPermiso(session);
  }

  private exigirPermiso(session: DdSession): void {
    if (!tienePermiso(session, PERMISSIONS.DD_IMPORTAR)) {
      throw new DomainError(DD_MATRIZ_IMPORT_MENSAJES.SIN_PERMISO, API_ERROR_CODES.FORBIDDEN, 403);
    }
  }

  /** Plan de la importacion contra lo que hoy existe en el evento (no escribe en la DD). */
  private async planificar(
    session: DdSession,
    entrada: DdMatrizImportSimularEntrada,
  ): Promise<{ evento: DdMatrizImportEvento; empresas: DdMatrizImportEmpresaPlan[] }> {
    this.exigirPermiso(session);
    if (!entrada.eventoId || entrada.eventoId === DD_EVENTO_TODOS) {
      throw new DomainError(DD_MATRIZ_IMPORT_MENSAJES.EVENTO_REQUERIDO, API_ERROR_CODES.VALIDATION, 400);
    }
    const evento = await this.repo.findEvento(entrada.eventoId);
    if (!evento) throw new DomainError(DD_MATRIZ_IMPORT_MENSAJES.EVENTO_NO_EXISTE, API_ERROR_CODES.NOT_FOUND, 404);

    /* Igual que al abrir la matriz: crea los vinculos automaticos que falten para comparar con ellos. */
    await this.matriz.sincronizarEvento(evento.id, session.email);

    const decisiones = new Map((entrada.decisiones ?? []).map((decision) => [decision.documento, decision]));
    const consultas: DdMatrizImportConsultaEmpresa[] = [...agruparPorDocumento(entrada.lectura.filas).entries()].map(
      ([documento, respuestas]) => ({
        documento,
        razonSocial: [...respuestas].sort((a, b) => (b.fecha?.getTime() ?? 0) - (a.fecha?.getTime() ?? 0))[0]?.razonSocial ?? "",
      }),
    );
    /* Empresas registradas que el usuario eligio para un identificador que no existe. */
    const elegidas = new Map<string, string>();
    for (const decision of decisiones.values()) {
      const empresaId = datoDecision(
        decision.opciones[DD_MATRIZ_IMPORT_CONFLICTOS.EMPRESA_PARECIDA],
        DD_MATRIZ_IMPORT_DECISIONES.USAR_EMPRESA,
      );
      if (empresaId) elegidas.set(decision.documento, empresaId);
    }
    const contextos = new Map(
      (await this.repo.contextos(evento.id, consultas, elegidas)).map((contexto) => [contexto.documento, contexto]),
    );
    return { evento, empresas: planificarImportacion(entrada.lectura.filas, contextos, decisiones) };
  }

  /** Simula la importacion: dice que se crea, que se completa y que se omite, sin escribir. */
  async simular(session: DdSession, entrada: DdMatrizImportSimularEntrada): Promise<DdMatrizImportSimulacion> {
    const { evento, empresas } = await this.planificar(session, entrada);
    return {
      archivo: entrada.archivo,
      hash: entrada.hash,
      evento,
      totales: contarTotales(entrada.lectura, empresas),
      columnasFaltantes: entrada.lectura.columnasFaltantes,
      errores: entrada.lectura.errores,
      empresas,
    };
  }

  /**
   * Aplica la importacion con el mismo plan de la simulacion (recalculado al grabar): crea las DD
   * nuevas en Documentacion recibida (y la empresa si no existe) y completa las existentes sin
   * pisar. Cada empresa se graba aparte: si una falla, el resto sigue y se informa.
   */
  async aplicar(session: DdSession, entrada: DdMatrizImportAplicarEntrada): Promise<DdMatrizImportResultado> {
    this.exigirPermiso(session);
    if (!entrada.hashRevisado) {
      throw new DomainError(DD_MATRIZ_IMPORT_MENSAJES.REVISION_REQUERIDA, API_ERROR_CODES.VALIDATION, 400);
    }
    if (entrada.hashRevisado !== entrada.hash) {
      throw new DomainError(DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_CAMBIO, API_ERROR_CODES.CONFLICT, 409);
    }
    const { evento, empresas } = await this.planificar(session, entrada);
    /* Al grabar se recalcula el plan: si aparecio un conflicto sin decidir, se vuelve a revisar. */
    if (empresas.some((empresa) => empresa.pendiente)) {
      throw new DomainError(DD_MATRIZ_IMPORT_MENSAJES.PLAN_CAMBIO, API_ERROR_CODES.CONFLICT, 409);
    }
    const porGrabar = empresas.filter((empresa) => GRABAN.includes(empresa.accion));
    if (porGrabar.length === 0) {
      throw new DomainError(DD_MATRIZ_IMPORT_MENSAJES.NADA_QUE_APLICAR, API_ERROR_CODES.VALIDATION, 400);
    }

    const loteId = await this.repo.crearLote({
      archivo: entrada.archivo,
      hash: entrada.hash,
      eventoId: evento.id,
      usuario: session.email,
      total: empresas.length,
      errores: entrada.lectura.errores,
      decisiones: (entrada.decisiones ?? []).filter(
        (decision) => Object.keys(decision.opciones).length > 0 || !decision.incluir || decision.excluir.length > 0,
      ),
    });
    const lote = { id: loteId, archivo: entrada.archivo };
    const anio = String(dateUtils.currentYear());
    let codigo: string | null = null;
    const nuevoCodigo = async (refrescar = false): Promise<string> => {
      codigo = codigo && !refrescar ? codigoSiguiente(codigo) : await this.codigos.siguienteCodigo(anio);
      return codigo;
    };

    const resultado: DdMatrizImportResultado = {
      loteId,
      archivo: entrada.archivo,
      evento,
      creadas: 0,
      completadas: 0,
      sinCambios: empresas.filter((empresa) => empresa.accion === DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS).length,
      omitidas: empresas.filter((empresa) => empresa.accion === DD_MATRIZ_IMPORT_ACCIONES.OMITIR).length,
      noImportadas: empresas.filter((empresa) => empresa.accion === DD_MATRIZ_IMPORT_ACCIONES.NO_IMPORTAR).length,
      vinculosNuevos: 0,
      documentosNuevos: 0,
      datosCompletados: 0,
      errores: entrada.lectura.errores,
      fallidas: [],
    };
    const fallar = (plan: DdMatrizImportEmpresaPlan, error: unknown): DdMatrizImportFallida => ({
      fila: plan.filas[0] ?? 0,
      documento: plan.documento,
      razonSocial: plan.razonSocial,
      mensaje: mensajeError(error),
    });

    for (const plan of porGrabar) {
      const cambios = cambiosImportacion(plan);
      const historial = historialImportacion(plan, cambios, lote);
      try {
        if (plan.accion === DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR && plan.expedienteId) {
          if (sinCambios(cambios)) {
            resultado.sinCambios += 1;
            continue;
          }
          await this.repo.completarExpediente({
            expedienteId: plan.expedienteId,
            usuario: session.email,
            cambios,
            historial,
          });
          resultado.completadas += 1;
        } else {
          const empresaId = plan.empresaId ?? (await this.altaEmpresa(plan, session.email));
          const datos = {
            empresaId,
            eventoId: evento.id,
            loteId,
            usuario: session.email,
            fechaEnvio: plan.fecha ?? dateUtils.now(),
            cambios,
            historial,
          };
          try {
            await this.repo.crearExpediente({ ...datos, codigo: await nuevoCodigo() });
          } catch {
            /* Otro usuario pudo tomar el mismo correlativo en paralelo: se reintenta con uno fresco. */
            await this.repo.crearExpediente({ ...datos, codigo: await nuevoCodigo(true) });
          }
          resultado.creadas += 1;
        }
        resultado.vinculosNuevos += cambios.resumen.vinculos;
        resultado.documentosNuevos += cambios.resumen.documentos;
        resultado.datosCompletados += cambios.resumen.datos;
      } catch (error) {
        resultado.fallidas.push(fallar(plan, error));
      }
    }

    await this.repo.cerrarLote(loteId, {
      importados: resultado.creadas,
      actualizados: resultado.completadas,
      omitidos: resultado.sinCambios + resultado.omitidas + resultado.noImportadas + resultado.fallidas.length,
      errores: [
        ...entrada.lectura.errores,
        ...resultado.fallidas.map(({ fila, documento, mensaje }) => ({ fila, documento, mensaje })),
      ],
    });
    /* Crea en la matriz los vinculos (empresa, representante, beneficiarios) de lo grabado. */
    await this.matriz.sincronizarEvento(evento.id, session.email);
    return resultado;
  }

  /** Crea la empresa del RUC nuevo, con el pais que fija el documento o el del formulario. */
  private async altaEmpresa(plan: DdMatrizImportEmpresaPlan, usuario: string): Promise<string> {
    const { empresa } = await this.empresas.crearSiNoExiste(
      {
        ruc: plan.documento,
        tipoDocumento: esRucPeruano(plan.documento) ? TIPOS_DOCUMENTO_EMPRESA.RUC : TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO,
        /* El lector ya dejo fuera la razon social que no cabe; si aun asi no cabe, la BD la rechaza. */
        razonSocial: plan.respuesta.razonSocial.trim(),
        pais: paisFijadoPorDocumento(plan.documento) ?? plan.respuesta.pais,
      },
      usuario,
    );
    return empresa.id;
  }
}
