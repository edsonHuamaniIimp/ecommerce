import { DD_MATRIZ_IMPORT_ACCIONES, DD_MATRIZ_IMPORT_DATO_ACCIONES, DD_MATRIZ_IMPORT_VINCULO_ACCIONES } from "@/lib/shared/constants";
import type {
  DdMatrizImportacionDecisionDTO,
  DdMatrizImportacionEmpresaDTO,
} from "@/types/dto/debida-diligencia";

/** Opcion elegida por empresa (documento) y tipo de conflicto. */
export type DdImportElecciones = Record<string, Record<string, string>>;

/** Lo desmarcado en "Que se importa": empresas completas e items por empresa. */
export interface DdImportSeleccion {
  excluidas: string[];
  items: Record<string, string[]>;
}

/** Resumen de lo que se grabaria con la seleccion actual. */
export interface DdImportResumen {
  crear: number;
  completar: number;
  sinCambios: number;
  omitir: number;
  noImportar: number;
  vinculos: number;
  documentos: number;
  datos: number;
}

export const SELECCION_VACIA: DdImportSeleccion = { excluidas: [], items: {} };

const GRABAN: readonly string[] = [DD_MATRIZ_IMPORT_ACCIONES.CREAR, DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR];

const resuelto = (empresa: DdMatrizImportacionEmpresaDTO, tipo: string, elecciones: DdImportElecciones): boolean => {
  const valor = elecciones[empresa.documento]?.[tipo];
  return Boolean(valor) && (empresa.conflictos.find((c) => c.tipo === tipo)?.opciones.some((o) => o.valor === valor) ?? false);
};

/** Decisiones del asistente: elecciones de los conflictos y seleccion de empresas e items. */
export const ddImportDecisiones = {
  /** true si la empresa se graba en el plan (se crea o se completa). */
  graba(empresa: DdMatrizImportacionEmpresaDTO): boolean {
    return GRABAN.includes(empresa.accion);
  },

  /** Las elecciones validas que devolvio el servidor: lo invalido vuelve a quedar pendiente. */
  desdeSimulacion(empresas: DdMatrizImportacionEmpresaDTO[]): DdImportElecciones {
    const elecciones: DdImportElecciones = {};
    for (const empresa of empresas) {
      for (const conflicto of empresa.conflictos) {
        if (!conflicto.elegida) continue;
        elecciones[empresa.documento] = { ...elecciones[empresa.documento], [conflicto.tipo]: conflicto.elegida };
      }
    }
    return elecciones;
  },

  /** Conflictos de la simulacion y cuantos tienen una opcion valida elegida. */
  progreso(empresas: DdMatrizImportacionEmpresaDTO[], elecciones: DdImportElecciones): { total: number; resueltos: number } {
    let total = 0;
    let resueltos = 0;
    for (const empresa of empresas) {
      for (const conflicto of empresa.conflictos) {
        total += 1;
        if (resuelto(empresa, conflicto.tipo, elecciones)) resueltos += 1;
      }
    }
    return { total, resueltos };
  },

  /** true si todos los conflictos de la empresa tienen una opcion valida elegida. */
  empresaResuelta(empresa: DdMatrizImportacionEmpresaDTO, elecciones: DdImportElecciones): boolean {
    return empresa.conflictos.every((conflicto) => resuelto(empresa, conflicto.tipo, elecciones));
  },

  /** Elige la recomendada en los conflictos pendientes que tienen una. */
  conRecomendadas(
    empresas: DdMatrizImportacionEmpresaDTO[],
    elecciones: DdImportElecciones,
    tipo?: string,
  ): { elecciones: DdImportElecciones; aplicadas: number } {
    const nuevas: DdImportElecciones = { ...elecciones };
    let aplicadas = 0;
    for (const empresa of empresas) {
      for (const conflicto of empresa.conflictos) {
        if (tipo && conflicto.tipo !== tipo) continue;
        if (!conflicto.recomendada || resuelto(empresa, conflicto.tipo, nuevas)) continue;
        nuevas[empresa.documento] = { ...nuevas[empresa.documento], [conflicto.tipo]: conflicto.recomendada };
        aplicadas += 1;
      }
    }
    return { elecciones: nuevas, aplicadas };
  },

  /** Claves de los items de la empresa que se pueden desmarcar. */
  itemsMarcables(empresa: DdMatrizImportacionEmpresaDTO): string[] {
    return [...empresa.datos, ...empresa.vinculos, ...empresa.documentos]
      .map((item) => item.clave)
      .filter((clave): clave is string => Boolean(clave));
  },

  /** Decisiones para simular o aplicar: solo las empresas con algo decidido o desmarcado. */
  armar(
    empresas: DdMatrizImportacionEmpresaDTO[],
    elecciones: DdImportElecciones,
    seleccion: DdImportSeleccion = SELECCION_VACIA,
  ): DdMatrizImportacionDecisionDTO[] {
    const decisiones: DdMatrizImportacionDecisionDTO[] = [];
    for (const empresa of empresas) {
      const opciones = elecciones[empresa.documento] ?? {};
      const incluir = !seleccion.excluidas.includes(empresa.documento);
      const marcables = new Set(ddImportDecisiones.itemsMarcables(empresa));
      const excluir = (seleccion.items[empresa.documento] ?? []).filter((clave) => marcables.has(clave));
      if (Object.keys(opciones).length === 0 && incluir && excluir.length === 0) continue;
      decisiones.push({ documento: empresa.documento, opciones: { ...opciones }, incluir, excluir });
    }
    return decisiones;
  },

  /** Lo que se grabaria con la seleccion, sin volver a consultar al servidor. */
  resumen(empresas: DdMatrizImportacionEmpresaDTO[], seleccion: DdImportSeleccion = SELECCION_VACIA): DdImportResumen {
    const resumen: DdImportResumen = {
      crear: 0,
      completar: 0,
      sinCambios: 0,
      omitir: 0,
      noImportar: 0,
      vinculos: 0,
      documentos: 0,
      datos: 0,
    };
    for (const empresa of empresas) {
      if (empresa.accion === DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS) resumen.sinCambios += 1;
      else if (empresa.accion === DD_MATRIZ_IMPORT_ACCIONES.OMITIR) resumen.omitir += 1;
      else if (!ddImportDecisiones.graba(empresa) || seleccion.excluidas.includes(empresa.documento)) resumen.noImportar += 1;
      if (!ddImportDecisiones.graba(empresa) || seleccion.excluidas.includes(empresa.documento)) continue;

      const fuera = new Set(seleccion.items[empresa.documento] ?? []);
      const marcado = (item: { clave: string | null }) => item.clave !== null && !fuera.has(item.clave);
      const vinculos = empresa.vinculos.filter(marcado);
      const datos =
        empresa.datos.filter((dato) => marcado(dato) && dato.accion === DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR).length +
        vinculos
          .flatMap((vinculo) => vinculo.datos)
          .filter((dato) => dato.accion === DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR).length;
      const nuevos = vinculos.filter((vinculo) => vinculo.accion === DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO).length;
      const documentos = empresa.documentos.filter(marcado).length;
      const algo = datos + vinculos.length + documentos > 0;
      if (empresa.accion === DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR && !algo) {
        resumen.sinCambios += 1;
        continue;
      }
      if (empresa.accion === DD_MATRIZ_IMPORT_ACCIONES.CREAR) resumen.crear += 1;
      else resumen.completar += 1;
      resumen.vinculos += nuevos;
      resumen.documentos += documentos;
      resumen.datos += datos;
    }
    return resumen;
  },
};
