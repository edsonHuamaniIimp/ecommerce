import { describe, expect, it } from "vitest";
import { ddImportDecisiones, SELECCION_VACIA } from "../dd-matriz-importacion-decisiones";
import { filasObservacionesImportacion } from "../dd-matriz-excel";
import {
  DD_MATRIZ_IMPORT_ACCIONES,
  DD_MATRIZ_IMPORT_CONFLICTOS,
  DD_MATRIZ_IMPORT_DATO_ACCIONES,
  DD_MATRIZ_IMPORT_DECISIONES,
  DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES,
  DD_MATRIZ_IMPORT_OBSERVACIONES,
  DD_MATRIZ_IMPORT_VINCULO_ACCIONES,
} from "@/lib/shared/constants";
import type {
  DdMatrizImportacionConflictoDTO,
  DdMatrizImportacionEmpresaDTO,
  DdMatrizImportacionSimulacionResponseDTO,
} from "@/types/dto/debida-diligencia";

/* Datos ficticios. */
const C = DD_MATRIZ_IMPORT_CONFLICTOS;
const D = DD_MATRIZ_IMPORT_DECISIONES;

const conflicto = (tipo: string, recomendada: string | null, elegida: string | null = null): DdMatrizImportacionConflictoDTO => ({
  tipo,
  titulo: tipo,
  mensaje: `Mensaje ${tipo}`,
  opciones: [
    { valor: D.COMBINAR, etiqueta: "Combinar", detalle: null },
    { valor: D.NO_IMPORTAR, etiqueta: "No importar", detalle: null },
    { valor: D.OMITIR, etiqueta: "Omitir", detalle: null },
  ],
  recomendada,
  elegida,
});

const empresa = (documento: string, parcial: Partial<DdMatrizImportacionEmpresaDTO> = {}): DdMatrizImportacionEmpresaDTO => ({
  documento,
  razonSocial: `EMPRESA ${documento}`,
  filas: [2],
  fecha: null,
  empresaExiste: false,
  coincidencia: null,
  expedienteCodigo: null,
  expedienteEstado: null,
  accion: DD_MATRIZ_IMPORT_ACCIONES.CREAR,
  motivo: null,
  datos: [
    { campo: "email", etiqueta: "Correo", actual: null, excel: "a@b.test", accion: DD_MATRIZ_IMPORT_DATO_ACCIONES.COMPLETAR, clave: "dato:email", excluido: false },
    { campo: "pais", etiqueta: "País", actual: "Chile", excel: "Perú", accion: DD_MATRIZ_IMPORT_DATO_ACCIONES.DIFERENCIA, clave: null, excluido: false },
  ],
  vinculos: [
    {
      tipo: "beneficiario",
      cargo: "Beneficiario final",
      nombre: "ANA TORRES",
      documento: "41234567",
      tipoDocumento: "DNI",
      nacionalidad: null,
      porcentaje: 60,
      accion: DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO,
      datos: [],
      clave: "vinculo:beneficiario:41234567",
      excluido: false,
    },
  ],
  documentos: [
    { tipo: "ficha_ruc", titulo: "Ficha RUC", url: "https://drive.google.com/x", accion: DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO, clave: "documento:ficha_ruc", excluido: false },
    { tipo: "poderes", titulo: "Poderes", url: "https://drive.google.com/y", accion: DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.YA_CARGADO, clave: null, excluido: false },
  ],
  advertencias: [],
  conflictos: [],
  pendiente: false,
  ...parcial,
});

describe("ddImportDecisiones: conflictos", () => {
  const empresas = [
    empresa("A", { conflictos: [conflicto(C.RESPUESTA_REPETIDA, D.COMBINAR), conflicto(C.DD_OTRO_EVENTO, null)] }),
    empresa("B", { conflictos: [conflicto(C.RESPUESTA_REPETIDA, D.COMBINAR, D.NO_IMPORTAR)] }),
  ];

  it("toma del servidor solo las elegidas validas", () => {
    expect(ddImportDecisiones.desdeSimulacion(empresas)).toEqual({ B: { [C.RESPUESTA_REPETIDA]: D.NO_IMPORTAR } });
  });

  it("progreso y empresa resuelta ignoran opciones que no existen", () => {
    const elecciones = { A: { [C.RESPUESTA_REPETIDA]: "inventada" }, B: { [C.RESPUESTA_REPETIDA]: D.NO_IMPORTAR } };
    expect(ddImportDecisiones.progreso(empresas, elecciones)).toEqual({ total: 3, resueltos: 1 });
    expect(ddImportDecisiones.empresaResuelta(empresas[1]!, elecciones)).toBe(true);
    expect(ddImportDecisiones.empresaResuelta(empresas[0]!, elecciones)).toBe(false);
  });

  it("usa la recomendada solo en lo pendiente y del tipo pedido", () => {
    const { elecciones, aplicadas } = ddImportDecisiones.conRecomendadas(
      empresas,
      { B: { [C.RESPUESTA_REPETIDA]: D.NO_IMPORTAR } },
      C.RESPUESTA_REPETIDA,
    );
    expect(aplicadas).toBe(1);
    expect(elecciones).toEqual({
      A: { [C.RESPUESTA_REPETIDA]: D.COMBINAR },
      B: { [C.RESPUESTA_REPETIDA]: D.NO_IMPORTAR },
    });
    /* Sin recomendada (DD en otro evento) queda para el usuario. */
    expect(ddImportDecisiones.conRecomendadas(empresas, elecciones).aplicadas).toBe(0);
  });
});

describe("ddImportDecisiones: seleccion", () => {
  const nueva = empresa("A");
  const completar = empresa("B", { accion: DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR, expedienteCodigo: "DD-2026-0001" });
  const omitida = empresa("C", { accion: DD_MATRIZ_IMPORT_ACCIONES.OMITIR });

  it("arma solo las empresas con algo decidido o desmarcado, sin claves desconocidas", () => {
    const decisiones = ddImportDecisiones.armar(
      [nueva, completar, omitida],
      { A: { [C.RESPUESTA_REPETIDA]: D.COMBINAR } },
      { excluidas: ["C"], items: { B: ["documento:ficha_ruc", "clave:inventada"] } },
    );
    expect(decisiones).toEqual([
      { documento: "A", opciones: { [C.RESPUESTA_REPETIDA]: D.COMBINAR }, incluir: true, excluir: [] },
      { documento: "B", opciones: {}, incluir: true, excluir: ["documento:ficha_ruc"] },
      { documento: "C", opciones: {}, incluir: false, excluir: [] },
    ]);
    expect(ddImportDecisiones.armar([nueva], {})).toEqual([]);
  });

  it("resume lo que se grabaria con la seleccion", () => {
    expect(ddImportDecisiones.resumen([nueva, completar, omitida], SELECCION_VACIA)).toEqual({
      crear: 1,
      completar: 1,
      sinCambios: 0,
      omitir: 1,
      noImportar: 0,
      vinculos: 2,
      documentos: 2,
      datos: 2,
    });
    expect(
      ddImportDecisiones.resumen([nueva, completar], {
        excluidas: ["A"],
        items: { B: ["documento:ficha_ruc", "dato:email"] },
      }),
    ).toMatchObject({ crear: 0, completar: 1, noImportar: 1, vinculos: 1, documentos: 0, datos: 0 });
  });

  it("una DD a completar con todo desmarcado cuenta como sin cambios", () => {
    const todo = ddImportDecisiones.itemsMarcables(completar);
    expect(todo).toEqual(["dato:email", "vinculo:beneficiario:41234567", "documento:ficha_ruc"]);
    expect(ddImportDecisiones.resumen([completar], { excluidas: [], items: { B: todo } })).toMatchObject({
      completar: 0,
      sinCambios: 1,
    });
  });
});

describe("filasObservacionesImportacion", () => {
  it("lista errores, decisiones y avisos por empresa", () => {
    const simulacion = {
      errores: [{ fila: 5, documento: "", mensaje: "Falta el identificador fiscal" }],
      empresas: [
        empresa("20100023456", {
          filas: [3, 7],
          conflictos: [{ ...conflicto(C.DD_OTRO_EVENTO, null), titulo: "DD en otro evento" }],
          advertencias: ["País no reconocido: Wakanda"],
        }),
      ],
    } as unknown as DdMatrizImportacionSimulacionResponseDTO;
    const { TIPOS } = DD_MATRIZ_IMPORT_OBSERVACIONES;
    expect(filasObservacionesImportacion(simulacion)).toEqual([
      { fila: 5, documento: "", empresa: "", tipo: TIPOS.ERROR, detalle: "Falta el identificador fiscal" },
      {
        fila: 3,
        documento: "20100023456",
        empresa: "EMPRESA 20100023456",
        tipo: TIPOS.DECISION,
        detalle: `DD en otro evento: Mensaje ${C.DD_OTRO_EVENTO}`,
      },
      { fila: 3, documento: "20100023456", empresa: "EMPRESA 20100023456", tipo: TIPOS.AVISO, detalle: "País no reconocido: Wakanda" },
    ]);
  });
});
