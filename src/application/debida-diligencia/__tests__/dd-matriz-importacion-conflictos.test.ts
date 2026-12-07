import { describe, expect, it } from "vitest";
import { planificarImportacion } from "../dd-matriz-importacion-plan";
import { cambiosImportacion, historialImportacion } from "../dd-matriz-importacion-cambios";
import {
  DD_DOCUMENTOS,
  DD_ESTADOS,
  DD_MATRIZ_IMPORT_ACCIONES,
  DD_MATRIZ_IMPORT_CLAVES,
  DD_MATRIZ_IMPORT_COINCIDENCIAS,
  DD_MATRIZ_IMPORT_CONFLICTOS,
  DD_MATRIZ_IMPORT_DECISIONES,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_MATRIZ_TIPOS_VINCULO,
  DD_ORIGENES,
  DD_TIPOS_DOCUMENTO_VINCULO,
  DD_TIPOS_VINCULO_PERSONA,
  DD_VINCULOS,
} from "@/lib/shared/constants";
import type {
  DdMatrizImportCandidato,
  DdMatrizImportContexto,
  DdMatrizImportDdOtroEvento,
  DdMatrizImportDecision,
  DdMatrizImportExpedienteActual,
  DdMatrizImportRespuesta,
} from "@/domain/models/dd-matriz-importacion";

/* Datos ficticios. */
const RUC = "20100023456";
const OTRO_RUC = "20100023457";
const AHORA = new Date("2026-12-06T12:00:00.000Z");
const C = DD_MATRIZ_IMPORT_CONFLICTOS;
const D = DD_MATRIZ_IMPORT_DECISIONES;
const A = DD_MATRIZ_IMPORT_ACCIONES;

function respuesta(parcial: Partial<DdMatrizImportRespuesta> = {}): DdMatrizImportRespuesta {
  return {
    fila: 2,
    fecha: new Date("2026-10-01T22:00:00.000Z"),
    documentoEmpresa: RUC,
    razonSocial: "MINERA ANDINA S.A.C.",
    aceptaDatos: true,
    aceptaVerificacion: true,
    tiposRelacion: [DD_VINCULOS.EXHIBIDOR],
    tipoRelacionOtro: null,
    pais: "PE",
    paisTexto: "Perú",
    actividadEconomica: "Servicios de consultoría",
    actividadEconomicaOtro: null,
    representante: { nombre: "JUAN PEREZ GOMEZ", documento: "07300026", tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI, nacionalidad: "Peruana" },
    beneficiarios: [
      {
        nombre: "ANA TORRES RIOS",
        documento: "41234567",
        tipoDocumento: DD_TIPOS_DOCUMENTO_VINCULO.DNI,
        nacionalidad: "PERUANA",
        porcentaje: 60,
        rol: DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
      },
    ],
    beneficiariosNoLeidos: [],
    documentos: [
      { tipo: DD_DOCUMENTOS.FICHA_RUC, url: "https://drive.google.com/open?id=ficha" },
      { tipo: DD_DOCUMENTOS.PODERES, url: "https://drive.google.com/open?id=poderes" },
    ],
    email: "contacto@andina.test",
    avisos: [],
    ...parcial,
  };
}

function expediente(parcial: Partial<DdMatrizImportExpedienteActual> = {}): DdMatrizImportExpedienteActual {
  return {
    id: "exp-1",
    codigo: "DD-2026-0107",
    estado: DD_ESTADOS.EN_REVISION,
    origen: DD_ORIGENES.IMPORTADO,
    paisConstitucion: null,
    actividadEconomica: null,
    actividadEconomicaOtro: null,
    tiposRelacion: [],
    tipoRelacionOtro: null,
    email: null,
    aceptaDatos: false,
    aceptaVerificacion: false,
    representante: null,
    vinculos: [],
    documentos: [],
    ...parcial,
  };
}

const EMPRESA = { id: "emp-1", razonSocial: "MINERA ANDINA S.A.C.", pais: "PE" };

/** Empresa registrada con el mismo identificador. */
const exacta = (parcial: Partial<DdMatrizImportContexto> = {}): DdMatrizImportContexto => ({
  documento: RUC,
  empresa: EMPRESA,
  coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.EXACTA,
  candidatos: [],
  expediente: null,
  otrasDd: [],
  ...parcial,
});

/** Identificador que no existe, con candidatas parecidas. */
const nueva = (candidatos: DdMatrizImportCandidato[], documento = RUC): DdMatrizImportContexto => ({
  documento,
  empresa: null,
  coincidencia: null,
  candidatos,
  expediente: null,
  otrasDd: [],
});

const candidato = (id: string, coincidencia: DdMatrizImportCandidato["coincidencia"]): DdMatrizImportCandidato => ({
  id,
  documento: coincidencia === DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO ? "0020100023456" : "20999888777",
  razonSocial: `EMPRESA ${id}`,
  pais: "PE",
  coincidencia,
});

const decision = (opciones: DdMatrizImportDecision["opciones"], parcial: Partial<DdMatrizImportDecision> = {}, documento = RUC) =>
  new Map([[documento, { documento, opciones, incluir: true, excluir: [], ...parcial }]]);

const plan = (contexto: DdMatrizImportContexto | null, decisiones?: Map<string, DdMatrizImportDecision>, filas = [respuesta()]) => {
  const contextos = new Map(contexto ? [[contexto.documento, contexto]] : []);
  const [resultado] = planificarImportacion(filas, contextos, decisiones, AHORA);
  if (!resultado) throw new Error("sin plan");
  return resultado;
};

describe("RUC repetido en el Excel", () => {
  const antigua = respuesta({ fila: 3, fecha: new Date("2026-09-01T15:00:00.000Z"), tiposRelacion: [DD_VINCULOS.PROVEEDOR] });
  const reciente = respuesta({ fila: 9, fecha: new Date("2026-10-15T15:00:00.000Z") });

  it("combinar usa todas las filas y resuelve el conflicto", () => {
    const resultado = plan(null, decision({ [C.RESPUESTA_REPETIDA]: D.COMBINAR }), [reciente, antigua]);
    expect(resultado.filas).toEqual([3, 9]);
    expect(resultado.pendiente).toBe(false);
    expect(resultado.conflictos[0]?.elegida).toBe(D.COMBINAR);
  });

  it("usar una fila deja solo esa respuesta y lo avisa", () => {
    const resultado = plan(null, decision({ [C.RESPUESTA_REPETIDA]: "usar_fila:3" }), [reciente, antigua]);
    expect(resultado.filas).toEqual([3]);
    expect(resultado.respuesta.tiposRelacion).toEqual([DD_VINCULOS.PROVEEDOR]);
    expect(resultado.advertencias).toContain(`${DD_MATRIZ_IMPORT_MENSAJES.RESPUESTA_ELEGIDA} (fila 3)`);
    expect(resultado.pendiente).toBe(false);
  });

  it("una fila que no esta en el grupo no vale: queda pendiente", () => {
    const resultado = plan(null, decision({ [C.RESPUESTA_REPETIDA]: "usar_fila:99" }), [reciente, antigua]);
    expect(resultado.conflictos[0]?.elegida).toBeNull();
    expect(resultado.pendiente).toBe(true);
    expect(resultado.filas).toEqual([3, 9]);
  });
});

describe("posible empresa duplicada", () => {
  it("con una sola candidata por documento la recomienda; sigue pendiente hasta decidir", () => {
    const resultado = plan(nueva([candidato("emp-9", DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO)]));
    expect(resultado.accion).toBe(A.CREAR);
    expect(resultado.pendiente).toBe(true);
    expect(resultado.conflictos).toEqual([
      expect.objectContaining({ tipo: C.EMPRESA_PARECIDA, recomendada: "usar_empresa:emp-9", elegida: null }),
    ]);
    expect(resultado.conflictos[0]?.opciones.map((opcion) => opcion.valor)).toEqual([
      "usar_empresa:emp-9",
      D.CREAR_EMPRESA,
      D.NO_IMPORTAR,
    ]);
  });

  it("solo por razon social no recomienda: el usuario elige", () => {
    const resultado = plan(nueva([candidato("emp-8", DD_MATRIZ_IMPORT_COINCIDENCIAS.RAZON_SOCIAL)]));
    expect(resultado.conflictos[0]?.recomendada).toBeNull();
  });

  it("crear empresa nueva o no importar", () => {
    const candidatas = [candidato("emp-9", DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO)];
    const crear = plan(nueva(candidatas), decision({ [C.EMPRESA_PARECIDA]: D.CREAR_EMPRESA }));
    expect(crear).toMatchObject({ accion: A.CREAR, empresaId: null, pendiente: false });
    const noImportar = plan(nueva(candidatas), decision({ [C.EMPRESA_PARECIDA]: D.NO_IMPORTAR }));
    expect(noImportar).toMatchObject({ accion: A.NO_IMPORTAR, motivo: DD_MATRIZ_IMPORT_MENSAJES.NO_IMPORTAR, pendiente: false });
  });

  it("usar la empresa elegida la toma como registrada", () => {
    const contexto: DdMatrizImportContexto = {
      ...nueva([candidato("emp-9", DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO)]),
      empresa: { id: "emp-9", razonSocial: "MINERA ANDINA S.A.C.", pais: "PE" },
      coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.ELEGIDA,
    };
    const resultado = plan(contexto, decision({ [C.EMPRESA_PARECIDA]: "usar_empresa:emp-9" }));
    expect(resultado).toMatchObject({
      empresaId: "emp-9",
      coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.ELEGIDA,
      accion: A.CREAR,
      pendiente: false,
    });
  });

  it("dos respuestas no pueden usar la misma empresa registrada", () => {
    const parecida = candidato("emp-1", DD_MATRIZ_IMPORT_COINCIDENCIAS.DOCUMENTO);
    const contextos = new Map<string, DdMatrizImportContexto>([
      [RUC, exacta()],
      [OTRO_RUC, { ...nueva([parecida], OTRO_RUC), empresa: EMPRESA, coincidencia: DD_MATRIZ_IMPORT_COINCIDENCIAS.ELEGIDA }],
    ]);
    const planes = planificarImportacion(
      [respuesta(), respuesta({ fila: 3, documentoEmpresa: OTRO_RUC })],
      contextos,
      decision({ [C.EMPRESA_PARECIDA]: "usar_empresa:emp-1" }, {}, OTRO_RUC),
      AHORA,
    );
    expect(planes[0]?.pendiente).toBe(false);
    expect(planes[1]?.pendiente).toBe(true);
    expect(planes[1]?.conflictos[0]?.elegida).toBeNull();
    expect(planes[1]?.advertencias).toContain(DD_MATRIZ_IMPORT_MENSAJES.EMPRESA_YA_ELEGIDA);
  });
});

describe("DD del portal en curso y DD cerrada", () => {
  const portal = exacta({ expediente: expediente({ origen: DD_ORIGENES.FLUJO_REGULAR, estado: DD_ESTADOS.BORRADOR }) });

  it("completar igual la completa sin cambiar el estado; esperar la omite", () => {
    expect(plan(portal, decision({ [C.PORTAL_EN_CURSO]: D.COMPLETAR }))).toMatchObject({ accion: A.COMPLETAR, pendiente: false });
    expect(plan(portal, decision({ [C.PORTAL_EN_CURSO]: D.OMITIR }))).toMatchObject({
      accion: A.OMITIR,
      motivo: DD_MATRIZ_IMPORT_MENSAJES.PORTAL_EN_CURSO,
      pendiente: false,
    });
  });

  it("sin nada que agregar se omite sin preguntar", () => {
    const fila = respuesta({ beneficiarios: [], documentos: [], representante: null, email: null, aceptaDatos: false, aceptaVerificacion: false, tiposRelacion: [], actividadEconomica: null, pais: null, paisTexto: null });
    const resultado = plan(portal, undefined, [fila]);
    expect(resultado).toMatchObject({ accion: A.OMITIR, conflictos: [], pendiente: false });
  });

  it("DD cerrada con datos que faltan: no tocar (recomendada) o completar", () => {
    for (const estado of [DD_ESTADOS.APROBADA, DD_ESTADOS.RECHAZADA]) {
      const cerrada = exacta({ expediente: expediente({ estado }) });
      const sinDecidir = plan(cerrada);
      expect(sinDecidir.conflictos).toEqual([
        expect.objectContaining({ tipo: C.DD_CERRADA, recomendada: D.NO_TOCAR, elegida: null }),
      ]);
      expect(plan(cerrada, decision({ [C.DD_CERRADA]: D.NO_TOCAR }))).toMatchObject({
        accion: A.NO_IMPORTAR,
        motivo: DD_MATRIZ_IMPORT_MENSAJES.NO_TOCAR,
      });
      expect(plan(cerrada, decision({ [C.DD_CERRADA]: D.COMPLETAR }))).toMatchObject({ accion: A.COMPLETAR, pendiente: false });
    }
  });

  it("DD en tramite se completa sin preguntar", () => {
    expect(plan(exacta({ expediente: expediente() }))).toMatchObject({ accion: A.COMPLETAR, conflictos: [], pendiente: false });
  });
});

describe("DD en otro evento", () => {
  const otra = (parcial: Partial<DdMatrizImportDdOtroEvento>): DdMatrizImportDdOtroEvento => ({
    codigo: "DD-2026-0050",
    estado: DD_ESTADOS.EN_REVISION,
    eventoLabel: "PROEXPLO 2026",
    fechaVencimiento: null,
    fechaAprobacion: null,
    ...parcial,
  });

  it("en tramite en otro evento: recomienda crear la DD aqui", () => {
    const resultado = plan(exacta({ otrasDd: [otra({})] }));
    expect(resultado.conflictos).toEqual([
      expect.objectContaining({ tipo: C.DD_OTRO_EVENTO, recomendada: D.CREAR_DD, elegida: null }),
    ]);
    expect(resultado.conflictos[0]?.mensaje).toContain("DD-2026-0050 · PROEXPLO 2026");
    expect(plan(exacta({ otrasDd: [otra({})] }), decision({ [C.DD_OTRO_EVENTO]: D.CREAR_DD }))).toMatchObject({
      accion: A.CREAR,
      pendiente: false,
    });
  });

  it("APTO vigente en otro evento: recomienda no importar", () => {
    const vigente = otra({ estado: DD_ESTADOS.APROBADA, fechaVencimiento: new Date("2027-08-01T00:00:00.000Z") });
    expect(plan(exacta({ otrasDd: [vigente] })).conflictos[0]?.recomendada).toBe(D.NO_IMPORTAR);
    expect(plan(exacta({ otrasDd: [vigente] }), decision({ [C.DD_OTRO_EVENTO]: D.NO_IMPORTAR }))).toMatchObject({
      accion: A.NO_IMPORTAR,
      motivo: DD_MATRIZ_IMPORT_MENSAJES.NO_IMPORTAR,
    });
  });

  it("vencida o NO APTO en otro evento solo se informa", () => {
    for (const anterior of [
      otra({ estado: DD_ESTADOS.APROBADA, fechaVencimiento: new Date("2026-01-01T00:00:00.000Z") }),
      otra({ estado: DD_ESTADOS.RECHAZADA }),
    ]) {
      const resultado = plan(exacta({ otrasDd: [anterior] }));
      expect(resultado).toMatchObject({ accion: A.CREAR, conflictos: [], pendiente: false });
      expect(resultado.advertencias.some((aviso) => aviso.startsWith(DD_MATRIZ_IMPORT_MENSAJES.DD_OTRO_EVENTO_INFO))).toBe(true);
    }
  });
});

describe("que se importa: empresas e items desmarcados", () => {
  const DOC_FICHA = `${DD_MATRIZ_IMPORT_CLAVES.DOCUMENTO}:${DD_DOCUMENTOS.FICHA_RUC}`;
  const REPRESENTANTE = `${DD_MATRIZ_IMPORT_CLAVES.VINCULO}:${DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE}`;

  it("cada item que se graba tiene clave; lo ya cargado no", () => {
    const resultado = plan(exacta({ expediente: expediente({ documentos: [DD_DOCUMENTOS.PODERES] }) }));
    expect(resultado.documentos.map((documento) => documento.clave)).toEqual([DOC_FICHA, null]);
    expect(resultado.vinculos[0]?.clave).toBe(REPRESENTANTE);
    expect(resultado.vinculos[1]?.clave).toBe(`${DD_MATRIZ_IMPORT_CLAVES.VINCULO}:${DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO}:41234567`);
    expect(resultado.datos.every((dato) => dato.clave?.startsWith(`${DD_MATRIZ_IMPORT_CLAVES.DATO}:`))).toBe(true);
  });

  it("los items desmarcados no se graban y quedan en el historial", () => {
    const beneficiario = `${DD_MATRIZ_IMPORT_CLAVES.VINCULO}:${DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO}:41234567`;
    const email = `${DD_MATRIZ_IMPORT_CLAVES.DATO}:email`;
    const resultado = plan(null, decision({}, { excluir: [DOC_FICHA, REPRESENTANTE, beneficiario, email] }));
    expect(resultado.accion).toBe(A.CREAR);
    const cambios = cambiosImportacion(resultado);
    expect(cambios.documentos.map((documento) => documento.tipo)).toEqual([DD_DOCUMENTOS.PODERES]);
    expect(cambios.beneficiarios).toEqual([]);
    expect(cambios.expediente).not.toHaveProperty("representanteNombre");
    expect(cambios.expediente).not.toHaveProperty("emailRepresentante");
    const historial = historialImportacion(resultado, cambios, { id: "lote-1", archivo: "respuestas.xlsx" });
    expect(historial.metadata.desmarcados).toEqual(expect.arrayContaining([DOC_FICHA, REPRESENTANTE, beneficiario, email]));
  });

  it("empresa desmarcada no se importa; una DD con todo desmarcado queda sin cambios", () => {
    expect(plan(null, decision({}, { incluir: false }))).toMatchObject({
      accion: A.NO_IMPORTAR,
      motivo: DD_MATRIZ_IMPORT_MENSAJES.DESMARCADA,
    });
    const completar = plan(exacta({ expediente: expediente() }));
    const todas = [...completar.datos, ...completar.vinculos, ...completar.documentos]
      .map((item) => item.clave)
      .filter((clave): clave is string => clave !== null);
    expect(plan(exacta({ expediente: expediente() }), decision({}, { excluir: todas }))).toMatchObject({
      accion: A.SIN_CAMBIOS,
      motivo: DD_MATRIZ_IMPORT_MENSAJES.NADA_MARCADO,
    });
  });

  it("el historial guarda lo decidido en cada conflicto", () => {
    const cerrada = exacta({ expediente: expediente({ estado: DD_ESTADOS.APROBADA }) });
    const resultado = plan(cerrada, decision({ [C.DD_CERRADA]: D.COMPLETAR }));
    const historial = historialImportacion(resultado, cambiosImportacion(resultado), { id: "lote-1", archivo: "r.xlsx" });
    expect(historial.metadata.decisiones).toEqual({ [C.DD_CERRADA]: D.COMPLETAR });
  });
});
