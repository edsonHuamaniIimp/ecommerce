import { describe, expect, it } from "vitest";
import { ESTADOS_DOCUMENTO_SOLICITUD, ESTADOS_REEVALUACION, ESTADOS_SOLICITUD, REVISION_AREAS, SGC_ESTADO_ENVIO, SGC_LIFECYCLE_STATUSES, SGC_SUBSANACION_MODOS, SGC_SUBSANACION_SUGERENCIAS, TIPOS_DOCUMENTO_SOLICITUD, TIPOS_SOLICITUD } from "@/lib/shared/constants";
import {
  anexosBloqueantesFaltantes,
  anexosRequeridosFaltantes,
  claveDocumentoLogico,
  clienteGestionaAnexos,
  enObservacionAsociadoRegular,
  enVentanaAnexosPendiente,
  enVentanaContratoReserva,
  enVentanaDocumentosSgc,
  enVentanaLegalSgc,
  revisionLegalSgcPendiente,
  documentoCubreObservacionSgc,
  enVentanaSubsanacionSgc,
  esperandoContratoCorregidoSgc,
  faltanAnexosBloqueantes,
  hayContratoAdminNuevoParaFirmar,
  hayFirmadoPosteriorAlContratoCorregido,
  contratoClientePendienteFirma,
  contratoFirmadoPendienteReemplazo,
  puedeClienteSubirAnexosSgc,
  puedeClienteSubirDocumentos,
  rechazoEsperaFirmaCliente,
  requiereDocsReevaluacion,
  estadoCorreccionSgc,
  esObservacionSgcContrato,
  devolucionSgcSinDetalle,
  observacionContratoSgcPendiente,
  observacionesSgcSubsanadas,
  piezasObservacionSgc,
  sgcObservacionesAbiertas,
  textoArchivosPendientesSgc,
  textoObservacionSgc,
  tieneObservacionSgcAnexos,
  tieneObservacionSgcContrato,
} from "../solicitud-documentos";

const CLIENTE = "user-cliente";

const base = {
  estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE,
  standCodes: ["A-1", "A-2"],
  userId: CLIENTE,
  docsAdminCount: 0,
  clienteDocsAdjuntosCount: 0,
  reevaluaciones: [] as Array<{ estado: string }>,
  sgcEnabled: true,
  sgcEstadoEnvio: SGC_ESTADO_ENVIO.CREADO as string | null,
  sgcLifecycleStatus: null as string | null,
  sgcDocumentosEnviados: false,
  sgcSubsanacionModo: null as string | null,
  docsAdjuntos: [] as Array<{ id?: string | null; nombre?: string | null; categoria?: string | null; userId?: string | null; requisito?: string | null; estado?: string | null; createdAt?: string | Date | null }>,
  revisiones: [{ area: REVISION_AREAS.ASOCIADO }],
};

const devuelto = {
  ...base,
  sgcDocumentosEnviados: true,
  sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.OBSERVED as string | null,
};

describe("enVentanaLegalSgc", () => {
  it("permite subir cuando el expediente SGC existe y aun no se enviaron documentos", () => {
    expect(enVentanaLegalSgc(base)).toBe(true);
  });

  it("bloquea si la integracion SGC esta deshabilitada", () => {
    expect(enVentanaLegalSgc({ ...base, sgcEnabled: false })).toBe(false);
  });

  it("bloquea si aun no existe expediente SGC", () => {
    expect(enVentanaLegalSgc({ ...base, sgcEstadoEnvio: null })).toBe(false);
  });

  it("bloquea si ya se enviaron documentos al SGC", () => {
    expect(enVentanaLegalSgc({ ...base, sgcDocumentosEnviados: true })).toBe(false);
  });

  it("bloquea si la revision Legal sigue siendo local (legacy)", () => {
    expect(
      enVentanaLegalSgc({ ...base, revisiones: [...base.revisiones, { area: REVISION_AREAS.LEGAL }] }),
    ).toBe(false);
  });
});

describe("enVentanaContratoReserva", () => {
  const conContratoAdmin = { ...base, docsAdminCount: 1 };

  it("permite subir cuando el admin ya subio el contrato y la solicitud esta pendiente", () => {
    expect(enVentanaContratoReserva(conContratoAdmin)).toBe(true);
  });

  it("bloquea si aun no hay documento del admin", () => {
    expect(enVentanaContratoReserva(base)).toBe(false);
  });

  it("aplica tambien a reserva de un solo stand (envio inicial del wizard)", () => {
    expect(enVentanaContratoReserva({ ...conContratoAdmin, standCodes: ["A-1"] })).toBe(true);
  });

  it("no aplica si la solicitud no esta pendiente", () => {
    expect(enVentanaContratoReserva({ ...conContratoAdmin, estadoSolicitud: ESTADOS_SOLICITUD.APROBADO })).toBe(false);
  });
});

describe("hayContratoAdminNuevoParaFirmar", () => {
  const firmado = {
    categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
    userId: CLIENTE,
    createdAt: "2026-09-20T10:00:00Z",
  };

  it("true si el cliente aun no firmo ningun contrato", () => {
    expect(hayContratoAdminNuevoParaFirmar({ ...base, docsAdjuntos: [] })).toBe(true);
  });

  it("true si el contrato del admin es posterior al ultimo firmado", () => {
    const admin = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, userId: null, createdAt: "2026-09-30T10:00:00Z" };
    expect(hayContratoAdminNuevoParaFirmar({ ...base, docsAdjuntos: [firmado, admin] })).toBe(true);
  });

  it("false si el contrato del admin es anterior al ultimo firmado", () => {
    const admin = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, userId: null, createdAt: "2026-09-01T10:00:00Z" };
    expect(hayContratoAdminNuevoParaFirmar({ ...base, docsAdjuntos: [firmado, admin] })).toBe(false);
  });

  it("false si no hay contrato del admin", () => {
    expect(hayContratoAdminNuevoParaFirmar({ ...base, docsAdjuntos: [firmado] })).toBe(false);
  });
});

describe("contratoFirmadoPendienteReemplazo", () => {
  const observado = {
    categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
    userId: CLIENTE,
    estado: ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO,
    createdAt: "2026-10-01T10:00:00Z",
  };

  it("true si el contrato firmado observado aun no tiene reemplazo activo", () => {
    expect(contratoFirmadoPendienteReemplazo({ ...base, docsAdjuntos: [observado] })).toBe(true);
  });

  it("false si ya existe una firma activa posterior", () => {
    const nuevo = { ...observado, estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO, createdAt: "2026-10-02T10:00:00Z" };
    expect(contratoFirmadoPendienteReemplazo({ ...base, docsAdjuntos: [observado, nuevo] })).toBe(false);
  });

  it("false si el documento observado es un anexo", () => {
    const anexo = { ...observado, categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO };
    expect(contratoFirmadoPendienteReemplazo({ ...base, docsAdjuntos: [anexo] })).toBe(false);
  });
});

describe("hayFirmadoPosteriorAlContratoCorregido", () => {
  const admin = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, userId: null, createdAt: "2026-09-30T10:00:00Z" };
  const firmado = { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO, userId: CLIENTE, createdAt: "2026-09-20T10:00:00Z" };

  it("true si el cliente volvio a firmar despues del contrato corregido", () => {
    const firmadoNuevo = { ...firmado, createdAt: "2026-10-01T10:00:00Z" };
    expect(hayFirmadoPosteriorAlContratoCorregido({ ...base, docsAdjuntos: [admin, firmadoNuevo, firmado] })).toBe(true);
  });

  it("false si el contrato del admin es anterior al unico firmado (original, sin correccion)", () => {
    const adminOriginal = { ...admin, createdAt: "2026-09-01T10:00:00Z" };
    expect(hayFirmadoPosteriorAlContratoCorregido({ ...base, docsAdjuntos: [adminOriginal, firmado] })).toBe(false);
  });

  it("false si solo existe el firmado viejo (anterior a la correccion)", () => {
    expect(hayFirmadoPosteriorAlContratoCorregido({ ...base, docsAdjuntos: [admin, firmado] })).toBe(false);
  });

  it("false si el admin aun no subio el contrato corregido", () => {
    expect(hayFirmadoPosteriorAlContratoCorregido({ ...base, docsAdjuntos: [firmado] })).toBe(false);
  });

  it("false si el cliente nunca firmo", () => {
    expect(hayFirmadoPosteriorAlContratoCorregido({ ...base, docsAdjuntos: [admin] })).toBe(false);
  });
});

describe("subsanacion SGC segun el modo declarado por el admin", () => {
  const firmadoCliente = {
    categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
    userId: CLIENTE,
    createdAt: "2026-09-20T10:00:00Z",
  };
  const contratoAdminViejo = {
    categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
    userId: null,
    createdAt: "2026-09-10T10:00:00Z",
  };
  const mismoContrato = { ...devuelto, sgcSubsanacionModo: SGC_SUBSANACION_MODOS.MISMO_CONTRATO, docsAdjuntos: [firmadoCliente, contratoAdminViejo] };
  const nuevoContratoSinSubir = { ...devuelto, sgcSubsanacionModo: SGC_SUBSANACION_MODOS.NUEVO_CONTRATO, docsAdjuntos: [firmadoCliente, contratoAdminViejo] };

  it("permite firmar de inmediato con el modo 'mismo contrato'", () => {
    expect(enVentanaSubsanacionSgc(mismoContrato)).toBe(true);
    expect(esperandoContratoCorregidoSgc(mismoContrato)).toBe(false);
  });

  it("bloquea al cliente si el admin declaró 'nuevo contrato' y aun no lo subio", () => {
    expect(enVentanaSubsanacionSgc(nuevoContratoSinSubir)).toBe(false);
    expect(esperandoContratoCorregidoSgc(nuevoContratoSinSubir)).toBe(true);
    expect(puedeClienteSubirDocumentos(nuevoContratoSinSubir)).toBe(false);
  });

  it("habilita anexos aunque el contrato corregido aun no exista", () => {
    expect(enVentanaDocumentosSgc(nuevoContratoSinSubir)).toBe(true);
    expect(puedeClienteSubirAnexosSgc(nuevoContratoSinSubir)).toBe(true);
    expect(puedeClienteSubirDocumentos(nuevoContratoSinSubir)).toBe(false);
  });

  it("habilita al cliente cuando el admin ya subio el contrato corregido", () => {
    const conContratoNuevo = {
      ...nuevoContratoSinSubir,
      docsAdjuntos: [
        firmadoCliente,
        contratoAdminViejo,
        { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, userId: null, createdAt: "2026-09-30T10:00:00Z" },
      ],
    };
    expect(enVentanaSubsanacionSgc(conContratoNuevo)).toBe(true);
    expect(esperandoContratoCorregidoSgc(conContratoNuevo)).toBe(false);
    expect(puedeClienteSubirDocumentos(conContratoNuevo)).toBe(true);
  });

  it("mantiene el comportamiento anterior cuando no hay modo (legacy)", () => {
    expect(enVentanaSubsanacionSgc(devuelto)).toBe(true);
    expect(esperandoContratoCorregidoSgc(devuelto)).toBe(false);
  });

  it("infiere 'nuevo contrato' en declaraciones previas (motivo sugerido sin modo)", () => {
    const sugerencia = SGC_SUBSANACION_SUGERENCIAS.find((x) => x.modo === SGC_SUBSANACION_MODOS.NUEVO_CONTRATO);
    const legacy = {
      ...devuelto,
      sgcSubsanacionModo: null,
      sgcSubsanacionMotivo: sugerencia?.texto ?? null,
      docsAdjuntos: [firmadoCliente, contratoAdminViejo],
    };
    expect(esperandoContratoCorregidoSgc(legacy)).toBe(true);
    expect(enVentanaSubsanacionSgc(legacy)).toBe(false);
  });
});

describe("requiereDocsReevaluacion", () => {
  const rechazada = { ...base, estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO };

  it("aplica a reserva multiple rechazada sin documentos del cliente", () => {
    expect(requiereDocsReevaluacion(rechazada)).toBe(true);
  });

  it("no aplica a reserva simple", () => {
    expect(requiereDocsReevaluacion({ ...rechazada, standCodes: ["A-1"] })).toBe(false);
  });

  it("no aplica si el cliente ya adjunto documentos", () => {
    expect(requiereDocsReevaluacion({ ...rechazada, clienteDocsAdjuntosCount: 1 })).toBe(false);
  });

  it("no aplica si hay una re-evaluacion pendiente", () => {
    expect(
      requiereDocsReevaluacion({ ...rechazada, reevaluaciones: [{ estado: ESTADOS_REEVALUACION.PENDIENTE }] }),
    ).toBe(false);
  });
});

describe("puedeClienteSubirDocumentos", () => {
  it("permite en ventana Legal (SGC)", () => {
    expect(puedeClienteSubirDocumentos(base)).toBe(true);
  });

  it("permite subir el contrato de reserva multiple sin expediente SGC", () => {
    expect(
      puedeClienteSubirDocumentos({ ...base, sgcEnabled: false, sgcEstadoEnvio: null, docsAdminCount: 1 }),
    ).toBe(true);
  });

  it("permite preparar una re-evaluacion", () => {
    expect(puedeClienteSubirDocumentos({ ...base, estadoSolicitud: ESTADOS_SOLICITUD.RECHAZADO, sgcEstadoEnvio: null })).toBe(true);
  });

  it("bloquea si no esta en ventana ni prepara re-evaluacion", () => {
    expect(
      puedeClienteSubirDocumentos({ ...base, estadoSolicitud: ESTADOS_SOLICITUD.APROBADO, sgcEstadoEnvio: null, sgcDocumentosEnviados: true }),
    ).toBe(false);
  });

  it("permite subir versiones nuevas cuando la solicitud esta Observada", () => {
    expect(
      puedeClienteSubirDocumentos({ ...base, estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO, sgcEstadoEnvio: null }),
    ).toBe(true);
  });
});

describe("anexos requeridos (RF-13)", () => {
  const doc = (requisito: string | null, overrides: Partial<{ userId: string | null; categoria: string | null }> = {}) => ({
    requisito,
    userId: CLIENTE,
    categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
    ...overrides,
  });

  it("lista los tres requisitos cuando no hay documentos", () => {
    expect(anexosRequeridosFaltantes([])).toEqual(["ficha-ruc", "vigencia-poder", "dni-representante"]);
  });

  it("descuenta los requisitos ya cubiertos por documentos del cliente", () => {
    expect(anexosRequeridosFaltantes([doc("vigencia-poder")])).toEqual(["ficha-ruc", "dni-representante"]);
  });

  it("ignora el contrato firmado y los documentos del admin", () => {
    const docs = [
      doc("vigencia-poder", { categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO }),
      doc("dni-representante", { userId: null }),
    ];
    expect(anexosRequeridosFaltantes(docs)).toEqual(["ficha-ruc", "vigencia-poder", "dni-representante"]);
  });

  it("solo vigencia-poder y dni-representante bloquean (ficha-ruc no)", () => {
    expect(anexosBloqueantesFaltantes([doc("ficha-ruc")])).toEqual(["vigencia-poder", "dni-representante"]);
    expect(faltanAnexosBloqueantes([doc("ficha-ruc")])).toBe(true);
  });

  it("ignora documentos observados o reemplazados (deben subirse de nuevo)", () => {
    const docs = [
      { ...doc("ficha-ruc"), estado: ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO },
      { ...doc("vigencia-poder"), estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO },
      { ...doc("dni-representante"), estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO },
    ];
    expect(anexosRequeridosFaltantes(docs)).toEqual(["ficha-ruc", "vigencia-poder"]);
  });

  it("sin faltantes bloqueantes no bloquea el envio a Legal", () => {
    const docs = [doc("vigencia-poder"), doc("dni-representante")];
    expect(anexosBloqueantesFaltantes(docs)).toEqual([]);
    expect(faltanAnexosBloqueantes(docs)).toBe(false);
  });

  it("tolera docs sin requisito (otros anexos)", () => {
    expect(faltanAnexosBloqueantes([doc(null)])).toBe(true);
  });
});


describe("rechazoEsperaFirmaCliente", () => {
  const pendienteFirma = { ...base, contratoHabilitado: true };

  it("bloquea el rechazo de la reserva de pabellon internacional mientras el cliente no firma", () => {
    expect(rechazoEsperaFirmaCliente({ ...pendienteFirma, tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA })).toBe(true);
  });

  it("no bloquea el rechazo en stands y auspicios: el cliente firma en el SGC", () => {
    expect(rechazoEsperaFirmaCliente({ ...pendienteFirma, tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO })).toBe(false);
  });

  it("no bloquea si el contrato no espera firma o la solicitud es regular", () => {
    expect(rechazoEsperaFirmaCliente({ ...base, contratoHabilitado: false, tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA })).toBe(false);
    expect(rechazoEsperaFirmaCliente({ ...pendienteFirma, tipo: null })).toBe(false);
  });
});

describe("contratoClientePendienteFirma — contrato posterior", () => {
  const firmado = (createdAt: string) => ({
    userId: CLIENTE,
    categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
    requisito: null,
    estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
    createdAt,
  });

  const contratoAdmin = {
    userId: null,
    categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
    requisito: null,
    estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
    createdAt: "2026-10-18T10:00:00.000Z",
  };

  it("solo muestra la firma cuando el revisor la habilito", () => {
    expect(contratoClientePendienteFirma({
      ...base,
      contratoHabilitado: false,
    })).toBe(false);
    expect(contratoClientePendienteFirma({
      ...base,
      contratoHabilitado: true,
    })).toBe(true);
  });

  it("un contrato antiguo del admin no reemplaza el habilitador", () => {
    expect(contratoClientePendienteFirma({
      ...base,
      docsAdjuntos: [contratoAdmin],
      contratoHabilitado: false,
    })).toBe(false);
  });

  it("oculta la firma si el cliente ya firmo la version vigente", () => {
    expect(contratoClientePendienteFirma({
      ...base,
      contratoHabilitado: true,
      docsAdjuntos: [contratoAdmin, firmado("2026-10-19T10:00:00.000Z")],
    })).toBe(false);
  });

  it("no muestra la firma inicial en una observacion: se usa Subsanar", () => {
    expect(contratoClientePendienteFirma({
      ...base,
      estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO,
      contratoHabilitado: true,
      docsAdjuntos: [contratoAdmin, firmado("2026-10-17T10:00:00.000Z")],
    })).toBe(false);
    expect(contratoClientePendienteFirma({
      ...base,
      estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO,
      contratoHabilitado: true,
      docsAdjuntos: [contratoAdmin],
    })).toBe(false);
  });
});

describe("observaciones SGC por documento", () => {
  const obsAnexo = {
    observationId: "o1",
    documentId: "d1",
    documentoLocalId: "doc-dni",
    categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
    requisito: "dni-representante",
    nombre: "dni.pdf",
    title: "DNI o Pasaporte del Representante Legal",
    message: "Corrige el adjunto del DNI",
    status: "open",
    createdAt: "2026-11-03T21:51:29.930Z",
    requiresDocumentChange: true,
  };

  it("detecta observaciones abiertas y su tipo", () => {
    const s = {
      ...devuelto,
      sgcObservaciones: [obsAnexo, { ...obsAnexo, observationId: "o2", status: "resolved" }],
    };
    expect(sgcObservacionesAbiertas(s)).toHaveLength(1);
    expect(tieneObservacionSgcAnexos(s)).toBe(true);
    expect(tieneObservacionSgcContrato(s)).toBe(false);
  });

  it("no marca subsanada sin un documento posterior a la observacion", () => {
    const s = {
      ...devuelto,
      sgcObservaciones: [obsAnexo],
      docsAdjuntos: [{
        id: "doc-dni",
        userId: CLIENTE,
        categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
        requisito: "dni-representante",
        nombre: "dni.pdf",
        estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
        createdAt: "2026-11-03T21:42:00.000Z",
      }],
    };
    expect(observacionesSgcSubsanadas(s)).toBe(false);
  });

  it("marca subsanada con un reemplazo activo posterior", () => {
    const s = {
      ...devuelto,
      sgcObservaciones: [obsAnexo],
      docsAdjuntos: [{
        id: "doc-nuevo",
        userId: CLIENTE,
        categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
        requisito: "dni-representante",
        nombre: "dni-corregido.pdf",
        estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
        createdAt: "2026-11-03T22:10:00.000Z",
      }],
    };
    expect(observacionesSgcSubsanadas(s)).toBe(true);
  });

  it("una observacion de contrato exige firma posterior", () => {
    const obsContrato = {
      ...obsAnexo,
      categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
      requisito: null,
      nombre: "contrato.pdf",
      title: "Contrato",
    };
    const sinFirma = {
      ...devuelto,
      sgcObservaciones: [obsContrato],
      docsAdjuntos: [{
        id: "c1",
        userId: CLIENTE,
        categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO,
        estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
        createdAt: "2026-11-03T22:10:00.000Z",
      }],
    };
    expect(observacionesSgcSubsanadas(sinFirma)).toBe(false);

    const conFirma = {
      ...devuelto,
      sgcObservaciones: [obsContrato],
      docsAdjuntos: [{
        id: "f1",
        userId: CLIENTE,
        categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
        estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
        createdAt: "2026-11-03T22:10:00.000Z",
      }],
    };
    expect(observacionesSgcSubsanadas(conFirma)).toBe(true);
  });

  it("ignora observaciones administrativas sin cambio documental", () => {
    const s = { ...devuelto, sgcObservaciones: [{ ...obsAnexo, requiresDocumentChange: false }] };
    expect(observacionesSgcSubsanadas(s)).toBe(true);
  });
});

describe("estadoCorreccionSgc (v7: una observacion = un archivo)", () => {
  const obs = (id: string, extra: Record<string, unknown> = {}) => ({
    observationId: id,
    documentId: `doc-${id}`,
    requisito: `req-${id}`,
    title: `Documento ${id}`,
    message: `Corrige ${id}`,
    status: "open",
    createdAt: "2026-11-03T21:51:29.930Z",
    requiresDocumentChange: true,
    ...extra,
  });
  const doc = (id: string, requisito: string, createdAt: string) => ({
    id,
    userId: CLIENTE,
    categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
    requisito,
    nombre: `${id}.pdf`,
    estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
    createdAt,
  });

  it("exige un archivo por cada observacion abierta", () => {
    const s = {
      ...devuelto,
      sgcObservaciones: [obs("a"), obs("b")],
      docsAdjuntos: [doc("fa", "req-a", "2026-11-03T22:10:00.000Z")],
    };
    const r = estadoCorreccionSgc(s);
    expect(r.requeridos).toBe(2);
    expect(r.cubiertos).toBe(1);
    expect(r.faltantes).toHaveLength(1);
    expect(r.faltantes[0]?.tipo).toBe("version");
  });

  it("un faltante sin documentId exige un archivo nuevo, no reutiliza el mismo", () => {
    const faltante = (id: string) => obs(id, { documentId: null, requiresNewDocument: true, requisito: null });
    const s = {
      ...devuelto,
      sgcObservaciones: [faltante("a"), faltante("b")],
      docsAdjuntos: [doc("nuevo", "req-x", "2026-11-03T22:10:00.000Z")],
    };
    const r = estadoCorreccionSgc(s);
    expect(r.requeridos).toBe(2);
    expect(r.cubiertos).toBe(1);
    expect(r.faltantes[0]?.tipo).toBe("nuevo");
  });

  it("no cuenta observaciones administrativas ni resueltas", () => {
    const s = {
      ...devuelto,
      sgcObservaciones: [
        obs("admin", { requiresDocumentChange: false }),
        obs("resuelta", { status: "resolved" }),
      ],
      docsAdjuntos: [],
    };
    expect(estadoCorreccionSgc(s)).toEqual({ requeridos: 0, cubiertos: 0, faltantes: [] });
    expect(observacionesSgcSubsanadas(s)).toBe(true);
  });

  it("cubre un anexo arbitrario por observationId, no por ser posterior", () => {
    const observacion = obs("arbitraria", {
      documentId: null,
      requisito: null,
      title: "Vigencia de poder de Apoderado Clase A",
      requiresNewDocument: true,
    });
    const ajeno = {
      ...doc("ajeno", "req-x", "2026-11-03T22:10:00.000Z"),
      sgcObservationId: "otra-observacion",
      sgcTitle: "Otro documento",
    };
    const vinculado = {
      ...doc("vinculado", "req-x", "2026-11-03T22:20:00.000Z"),
      sgcObservationId: "arbitraria",
      sgcTitle: "Vigencia de poder de Apoderado Clase A",
    };

    const sinVinculo = { ...devuelto, sgcObservaciones: [observacion], docsAdjuntos: [ajeno] };
    expect(observacionesSgcSubsanadas(sinVinculo)).toBe(false);

    const conVinculo = { ...devuelto, sgcObservaciones: [observacion], docsAdjuntos: [ajeno, vinculado] };
    expect(observacionesSgcSubsanadas(conVinculo)).toBe(true);
  });

  it("exige la cantidad de archivos de una observacion agrupada", () => {
    const agrupada = obs("grupo", {
      documentId: null,
      requisito: null,
      title: "Vigencia y DNI del otro representante",
      requiresNewDocument: true,
      expectedDocuments: 2,
    });
    const primero = {
      ...doc("vigencia", "req-x", "2026-11-03T22:10:00.000Z"),
      sgcObservationId: "grupo",
    };
    const segundo = {
      ...doc("dni", "req-x", "2026-11-03T22:20:00.000Z"),
      sgcObservationId: "grupo",
    };

    expect(estadoCorreccionSgc({
      ...devuelto,
      sgcObservaciones: [agrupada],
      docsAdjuntos: [primero],
    })).toMatchObject({ requeridos: 2, cubiertos: 1, faltantes: [{ title: "Vigencia y DNI del otro representante" }] });

    const completo = estadoCorreccionSgc({
      ...devuelto,
      sgcObservaciones: [agrupada],
      docsAdjuntos: [primero, segundo],
    });
    expect(completo.requeridos).toBe(2);
    expect(completo.cubiertos).toBe(2);
    expect(completo.faltantes).toHaveLength(0);
  });

  it("reconoce un grupo sin observationId por los titulos esperados", () => {
    const agrupada = obs("grupo-sin-id", {
      observationId: null,
      documentId: null,
      requisito: null,
      title: "Documentos adicionales de nuevo representante",
      requiresNewDocument: true,
      expectedDocuments: 2,
      expectedDocumentTitles: ["Vigencia de poder", "DNI del representante"],
    });
    const primero = {
      ...doc("vigencia", "req-x", "2026-11-03T22:10:00.000Z"),
      sgcTitle: "Vigencia de poder",
    };
    const segundo = {
      ...doc("dni", "req-x", "2026-11-03T22:20:00.000Z"),
      sgcTitle: "DNI del representante",
    };

    const completo = estadoCorreccionSgc({
      ...devuelto,
      sgcObservaciones: [agrupada],
      docsAdjuntos: [primero, segundo],
    });
    expect(completo.requeridos).toBe(2);
    expect(completo.cubiertos).toBe(2);
    expect(completo.faltantes).toHaveLength(0);
  });

  it("valida las piezas aceptadas por el SGC y las pendientes", () => {
    const agrupada = obs("grupo-v11", {
      documentId: null,
      requisito: null,
      title: "Otro representante",
      requiresNewDocument: true,
      pieces: [
        { id: "piece-vigencia", title: "Vigencia", acceptedDocumentId: "doc-vigencia" },
        { id: "piece-dni", title: "DNI", acceptedDocumentId: null },
      ],
    });

    const parcial = estadoCorreccionSgc({
      ...devuelto,
      sgcObservaciones: [agrupada],
      docsAdjuntos: [],
    });
    expect(parcial).toMatchObject({ requeridos: 2, cubiertos: 1, faltantes: [{ title: "DNI", pieceId: "piece-dni" }] });

    const completo = estadoCorreccionSgc({
      ...devuelto,
      sgcObservaciones: [{
        ...agrupada,
        pieces: [
          { id: "piece-vigencia", title: "Vigencia", acceptedDocumentId: "doc-vigencia" },
          { id: "piece-dni", title: "DNI", acceptedDocumentId: "doc-dni" },
        ],
      }],
      docsAdjuntos: [],
    });
    expect(completo.requeridos).toBe(2);
    expect(completo.cubiertos).toBe(2);
    expect(completo.faltantes).toHaveLength(0);
  });

  /* Caso real (MOLY-COP): seis archivos de un lote quedaron con el mismo pieceId. */
  const grupoCuatro = obs("grupo-4", {
    documentId: null,
    requisito: null,
    title: "Se solicita documentos",
    requiresNewDocument: true,
    expectedDocuments: 4,
    pieces: [
      { id: "p1", title: "Vigencia A", acceptedDocumentId: null },
      { id: "p2", title: "DNI A", acceptedDocumentId: null },
      { id: "p3", title: "Vigencia B", acceptedDocumentId: null },
      { id: "p4", title: "DNI B", acceptedDocumentId: null },
    ],
  });
  const dePieza = (id: string, pieza: string, createdAt: string) => ({
    ...doc(id, "", createdAt),
    requisito: null,
    sgcObservationId: "grupo-4",
    sgcPieceId: pieza,
  });

  it("varios archivos en la misma pieza cubren una sola pieza", () => {
    const docs = Array.from({ length: 6 }, (_, i) =>
      dePieza(`lote-${i}`, "p1", `2026-11-23T19:17:0${i}.000Z`));
    const r = estadoCorreccionSgc({ ...devuelto, sgcObservaciones: [grupoCuatro], docsAdjuntos: docs });
    expect(r).toMatchObject({ requeridos: 4, cubiertos: 1 });
    expect(r.faltantes.map((f) => f.pieceId)).toEqual(["p2", "p3", "p4"]);
  });

  it("cada archivo vinculado a su pieza completa el grupo", () => {
    const docs = ["p1", "p2", "p3", "p4"].map((p, i) => dePieza(`d-${p}`, p, `2026-11-23T19:17:0${i}.000Z`));
    const r = estadoCorreccionSgc({ ...devuelto, sgcObservaciones: [grupoCuatro], docsAdjuntos: docs });
    expect(r).toMatchObject({ requeridos: 4, cubiertos: 4, faltantes: [] });
  });
});

describe("piezasObservacionSgc", () => {
  const observacion = {
    observationId: "g",
    title: "Grupo",
    message: "Falta adjuntar",
    status: "open",
    createdAt: "2026-11-20T17:57:22.000Z",
    pieces: [
      { id: "p1", title: "Vigencia", acceptedDocumentId: null },
      { id: "p2", title: "DNI", acceptedDocumentId: "acc-2" },
      { id: "p3", title: "Otro", acceptedDocumentId: null },
    ],
  };
  const archivo = (id: string, extra: Record<string, unknown>) => ({
    id,
    userId: CLIENTE,
    categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
    estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
    createdAt: "2026-11-23T19:00:00.000Z",
    ...extra,
  });

  it("vincula solo por sgcPieceId y elige el archivo mas reciente", () => {
    const piezas = piezasObservacionSgc({
      userId: CLIENTE,
      docsAdjuntos: [
        archivo("viejo", { sgcPieceId: "p1", createdAt: "2026-11-23T19:00:00.000Z" }),
        archivo("nuevo", { sgcPieceId: "p1", createdAt: "2026-11-23T19:05:00.000Z" }),
        /* Mismo titulo que la pieza 3 pero sin vinculo: no cuenta. */
        archivo("por-titulo", { sgcTitle: "Otro" }),
      ],
    }, observacion);
    expect(piezas.map((p) => [p.id, p.aceptada, p.documento?.id ?? null])).toEqual([
      ["p1", false, "nuevo"],
      ["p2", true, null],
      ["p3", false, null],
    ]);
  });

  it("ignora archivos anteriores a la observacion, inactivos o de otro usuario", () => {
    const piezas = piezasObservacionSgc({
      userId: CLIENTE,
      docsAdjuntos: [
        archivo("anterior", { sgcPieceId: "p1", createdAt: "2026-11-19T00:00:00.000Z" }),
        archivo("reemplazado", { sgcPieceId: "p1", estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO }),
        archivo("admin", { sgcPieceId: "p3", userId: null }),
      ],
    }, observacion);
    expect(piezas.every((p) => p.documento === null)).toBe(true);
  });

  it("devuelve vacio si la observacion no trae piezas", () => {
    expect(piezasObservacionSgc({ userId: CLIENTE, docsAdjuntos: [] }, { ...observacion, pieces: null })).toEqual([]);
  });
});
describe("esObservacionSgcContrato", () => {
  it("reconoce el contrato tanto con categoria como con category del contrato v11", () => {
    expect(esObservacionSgcContrato({ categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, message: "x" })).toBe(true);
    expect(esObservacionSgcContrato({ category: "contract", message: "x" })).toBe(true);
    expect(esObservacionSgcContrato({ category: "annex", message: "x" })).toBe(false);
  });
});

describe("estadoCorreccionSgc en faltantes con titulo", () => {
  it("no cubre un faltante con un anexo de otro titulo", () => {
    const obs = {
      title: "Falta agregar vigencia",
      message: "Falta agregar vigencia",
      category: "annex",
      documentId: null,
      requiresNewDocument: true,
      status: "open",
      createdAt: "2026-11-13T06:41:00.000Z",
    };
    const ajeno = {
      id: "doc-ajeno",
      nombre: "documento1.pdf",
      sgcTitle: "documento1",
      categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
      userId: CLIENTE,
      estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
      createdAt: "2026-11-13T07:00:00.000Z",
    };
    expect(estadoCorreccionSgc({ ...devuelto, sgcObservaciones: [obs], docsAdjuntos: [ajeno] }).faltantes).toHaveLength(1);
    expect(estadoCorreccionSgc({
      ...devuelto,
      sgcObservaciones: [obs],
      docsAdjuntos: [{ ...ajeno, sgcTitle: "Falta agregar vigencia" }],
    }).faltantes).toHaveLength(0);
  });
});

/* Caso ESAN: devolucion sin observaciones -> observacion implicita del contrato. El cliente
 * debe firmar de nuevo; una firma anterior a la devolucion no la cubre. */
describe("observacion implicita del contrato (devolucion sin observaciones)", () => {
  const implicita = {
    observationId: "devolucion-sin-obs-v5",
    documentId: "sgc-contrato",
    category: "contract",
    title: "Contrato de separación de stand v1",
    message: "El área legal devolvió el trámite sin detallar documentos: firma nuevamente el contrato y solicita una nueva revisión.",
    status: "open",
    requiresDocumentChange: true,
    createdAt: "2026-11-23T15:21:52.725Z",
  };
  const firmado = (id: string, createdAt: string) => ({
    id,
    userId: CLIENTE,
    categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO,
    requisito: null,
    estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO,
    createdAt,
  });

  it("una firma anterior a la devolucion no la cubre", () => {
    const s = { ...devuelto, sgcObservaciones: [implicita], docsAdjuntos: [firmado("viejo", "2026-11-19T21:38:18.000Z")] };
    expect(observacionContratoSgcPendiente(s)).toBe(true);
    expect(observacionesSgcSubsanadas(s)).toBe(false);
  });

  it("una firma posterior a la devolucion la cubre", () => {
    const s = { ...devuelto, sgcObservaciones: [implicita], docsAdjuntos: [firmado("nuevo", "2026-11-24T18:30:00.000Z")] };
    expect(observacionContratoSgcPendiente(s)).toBe(false);
    expect(observacionesSgcSubsanadas(s)).toBe(true);
  });
});

describe("devolucionSgcSinDetalle", () => {
  it("solo es true con la observacion implicita abierta", () => {
    const implicita = { observationId: "devolucion-sin-obs-v5", status: "open", message: "x" };
    expect(devolucionSgcSinDetalle({ sgcObservaciones: [implicita] })).toBe(true);
    expect(devolucionSgcSinDetalle({ sgcObservaciones: [{ ...implicita, status: "resolved" }] })).toBe(false);
    expect(devolucionSgcSinDetalle({ sgcObservaciones: [{ observationId: "obs-real", status: "open", message: "x" }] })).toBe(false);
    expect(devolucionSgcSinDetalle({ sgcObservaciones: null })).toBe(false);
  });
});

/* Linea de tiempo del contrato observado por el SGC (boton verde -> azul -> reenvio).
 * Verde: observacion de contrato pendiente y el admin aun no regenera (el modal bloquea la firma).
 * Azul: el admin regenero (contrato posterior al ultimo firmado).
 * Tras firmar: la observacion queda cubierta y el reenvio reconoce la firma. */
describe("contrato observado: verde -> azul -> firma reconocida", () => {
  const obs = {
    observationId: "obs-contrato",
    documentId: "sgc-contrato",
    category: "contract",
    title: "Contrato",
    message: "Corrige el contrato",
    status: "open",
    requiresDocumentChange: true,
    createdAt: "2026-11-23T15:21:52.000Z",
  };
  const admin = (createdAt: string) => ({ id: `adm-${createdAt}`, userId: null, categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, requisito: null, estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO, origen: "generado", createdAt });
  const firmado = (createdAt: string, extra: Record<string, unknown> = {}) => ({ id: `fir-${createdAt}`, userId: CLIENTE, categoria: TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO, requisito: null, estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO, createdAt, ...extra });
  const firmaVieja = firmado("2026-11-19T21:38:00.000Z");
  const adminViejo = admin("2026-11-19T21:35:00.000Z");
  const adminRegenerado = admin("2026-11-24T18:29:00.000Z");

  it("1) antes de regenerar: observacion pendiente y no hay contrato nuevo para firmar (verde, bloqueado)", () => {
    const s = { ...devuelto, sgcObservaciones: [obs], docsAdjuntos: [adminViejo, firmaVieja] };
    expect(observacionContratoSgcPendiente(s)).toBe(true);
    expect(hayContratoAdminNuevoParaFirmar(s)).toBe(false);
  });

  it("2) regenerado: hay contrato nuevo para firmar (azul) y la firma vieja no cuenta", () => {
    const s = { ...devuelto, sgcObservaciones: [obs], docsAdjuntos: [adminViejo, firmaVieja, adminRegenerado] };
    expect(hayContratoAdminNuevoParaFirmar(s)).toBe(true);
    expect(observacionContratoSgcPendiente(s)).toBe(true);
    expect(hayFirmadoPosteriorAlContratoCorregido(s)).toBe(false);
  });

  it("3) firmado tras regenerar: observacion cubierta y la firma corregida se reconoce para reenviar", () => {
    const nueva = firmado("2026-11-24T18:40:00.000Z", { sgcObservationId: "obs-contrato" });
    const s = { ...devuelto, sgcObservaciones: [obs], docsAdjuntos: [adminViejo, firmaVieja, adminRegenerado, nueva] };
    expect(observacionContratoSgcPendiente(s)).toBe(false);
    expect(hayContratoAdminNuevoParaFirmar(s)).toBe(false);
    expect(hayFirmadoPosteriorAlContratoCorregido(s)).toBe(true);
    expect(estadoCorreccionSgc(s).faltantes).toHaveLength(0);
  });
});

describe("revisionLegalSgcPendiente (N1: 'Aprobado' mientras Legal revisa)", () => {
  const base = {
    estadoSolicitud: ESTADOS_SOLICITUD.APROBADO,
    sgcEnabled: true,
    sgcEstadoEnvio: SGC_ESTADO_ENVIO.CREADO,
    sgcLifecycleStatus: "legal-review" as string | null,
    revisiones: [{ area: REVISION_AREAS.ASOCIADO }],
  };
  it("aprobada por el Asociado y con el SGC en revision: pendiente de Legal", () => {
    expect(revisionLegalSgcPendiente(base)).toBe(true);
    expect(revisionLegalSgcPendiente({ ...base, sgcLifecycleStatus: null })).toBe(true);
  });
  it("con el SGC aprobado (o bypass / firma completa P38) ya no esta pendiente", () => {
    expect(revisionLegalSgcPendiente({ ...base, sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.ACTIVE })).toBe(false);
    expect(revisionLegalSgcPendiente({ ...base, sgcLifecycleStatus: SGC_LIFECYCLE_STATUSES.FINALIZED })).toBe(false);
  });
  it("sin SGC habilitado, sin expediente, con Legal local u otro estado: no aplica", () => {
    expect(revisionLegalSgcPendiente({ ...base, sgcEnabled: false })).toBe(false);
    expect(revisionLegalSgcPendiente({ ...base, sgcEstadoEnvio: null })).toBe(false);
    expect(revisionLegalSgcPendiente({ ...base, revisiones: [...base.revisiones, { area: REVISION_AREAS.LEGAL }] })).toBe(false);
    expect(revisionLegalSgcPendiente({ ...base, estadoSolicitud: ESTADOS_SOLICITUD.PENDIENTE_PAGO })).toBe(false);
  });
});

describe("documentoCubreObservacionSgc (B7: el original observado no es su correccion)", () => {
  const obs = { observationId: "obs-v", documentId: "sgc-vig", title: "Vigencia de Poder", requisito: "vigencia-poder", createdAt: "2026-11-25T20:00:00.000Z" };
  const doc = (extra: Record<string, unknown>) => ({ userId: "u", categoria: "anexo", estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO, ...extra });
  it("el archivo original (anterior a la observacion) no la cubre aunque comparta documentId o requisito", () => {
    expect(documentoCubreObservacionSgc(doc({ sgcDocumentId: "sgc-vig", requisito: "vigencia-poder", createdAt: "2026-11-20T10:00:00.000Z" }), obs)).toBe(false);
  });
  it("una version subida despues de la observacion si la cubre", () => {
    expect(documentoCubreObservacionSgc(doc({ sgcDocumentId: "sgc-vig", createdAt: "2026-11-26T10:00:00.000Z" }), obs)).toBe(true);
    expect(documentoCubreObservacionSgc(doc({ requisito: "vigencia-poder", createdAt: "2026-11-26T10:00:00.000Z" }), obs)).toBe(true);
  });
  it("el vinculo explicito manda sobre la fecha; un vinculo a otra observacion nunca cubre", () => {
    expect(documentoCubreObservacionSgc(doc({ sgcObservationId: "obs-v", createdAt: "2026-11-20T10:00:00.000Z" }), obs)).toBe(true);
    expect(documentoCubreObservacionSgc(doc({ sgcObservationId: "obs-vieja", sgcDocumentId: "sgc-vig", createdAt: "2026-11-26T10:00:00.000Z" }), obs)).toBe(false);
  });
  it("sin fecha en la observacion no excluye por fecha; un documento no activo nunca cubre", () => {
    expect(documentoCubreObservacionSgc(doc({ sgcDocumentId: "sgc-vig", createdAt: "2026-11-20T10:00:00.000Z" }), { ...obs, createdAt: null })).toBe(true);
    expect(documentoCubreObservacionSgc(doc({ sgcDocumentId: "sgc-vig", estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO, createdAt: "2026-11-26T10:00:00.000Z" }), obs)).toBe(false);
  });
});

describe("textoObservacionSgc (D1: cuenta archivos, no observaciones)", () => {
  const OBS = "2026-11-25T10:00:00.000Z";
  const contrato = { observationId: "o-c", category: "contract", title: "Contrato", message: "Corrige el contrato", createdAt: OBS, documentId: "d-c" };
  const grupo = (n: number) => ({
    observationId: "o-g", category: "annex", title: "Se solicita documentos", message: "Falta adjuntar: Se solicita documentos.", createdAt: OBS,
    pieces: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, title: `Pieza ${i + 1}` })),
  });
  it("un grupo de 3 piezas son 3 documentos, no «un documento»", () => {
    expect(textoObservacionSgc({ ...devuelto, sgcObservaciones: [grupo(3)] })).toBe("El área legal pide 3 documentos. Súbelos y solicita una nueva revisión.");
  });
  it("un solo archivo usa singular", () => {
    expect(textoObservacionSgc({ ...devuelto, sgcObservaciones: [grupo(1)] })).toBe("El área legal pide 1 documento. Súbelo y solicita una nueva revisión.");
  });
  it("contrato + grupo nombra el contrato y cuenta solo los anexos", () => {
    expect(textoObservacionSgc({ ...devuelto, sgcObservaciones: [contrato, grupo(2)] })).toBe(
      "El área legal observó el contrato y pide 2 documentos. Revisa el detalle y solicita una nueva revisión.",
    );
  });
  it("solo contrato remite al comentario (el comentario puede pedir otro anexo)", () => {
    expect(textoObservacionSgc({ ...devuelto, sgcObservaciones: [contrato] })).toContain("Revisa el comentario");
  });
  it("«Te piden» respeta el plural", () => {
    expect(textoArchivosPendientesSgc(1, 0)).toBe("Te piden 1 archivo; llevas 0.");
    expect(textoArchivosPendientesSgc(3, 1)).toBe("Te piden 3 archivos; llevas 1.");
  });
});

describe("claveDocumentoLogico: que archivos son versiones del mismo documento", () => {
  const anexo = (nombre: string, extra: Record<string, string | null> = {}) => ({
    url: `/uploads/${nombre}`,
    nombre,
    categoria: TIPOS_DOCUMENTO_SOLICITUD.ANEXO,
    ...extra,
  });

  it("dos anexos adicionales distintos no son versiones uno del otro", () => {
    expect(claveDocumentoLogico(anexo("carta.pdf"))).not.toBe(claveDocumentoLogico(anexo("poder-especial.pdf")));
  });

  it("agrupa por requisito y por el titulo con el que el SGC pidio la correccion", () => {
    expect(claveDocumentoLogico(anexo("a.pdf", { requisito: "ficha_ruc" }))).toBe(claveDocumentoLogico(anexo("b.pdf", { requisito: "ficha_ruc" })));
    expect(claveDocumentoLogico(anexo("carta.pdf"))).toBe(claveDocumentoLogico(anexo("carta-a1-3f2c.pdf", { sgcTitle: "Carta" })));
  });

  it("las piezas de un mismo grupo del SGC son documentos separados", () => {
    expect(claveDocumentoLogico(anexo("a.pdf", { sgcTitle: "Documentos", sgcPieceId: "p1" }))).not.toBe(
      claveDocumentoLogico(anexo("b.pdf", { sgcTitle: "Documentos", sgcPieceId: "p2" })),
    );
  });

  it("los documentos antiguos sin tipo se muestran por separado", () => {
    expect(claveDocumentoLogico({ url: "/uploads/x.pdf", nombre: "x.pdf" })).toBe("documento:/uploads/x.pdf");
  });
});

describe("anexos del cliente en stands regulares (caso INDUSTRIAL AND MINING #CD95C6E3)", () => {
  const sinContrato = { ...base, sgcEstadoEnvio: null as string | null };

  it("pendiente sin contrato: puede subir o reemplazar sus anexos", () => {
    expect(enVentanaAnexosPendiente(sinContrato)).toBe(true);
    expect(clienteGestionaAnexos(sinContrato)).toBe(true);
  });

  it("pendiente con el contrato ya enviado: tambien puede", () => {
    expect(enVentanaAnexosPendiente({ ...sinContrato, docsAdminCount: 1, contratoHabilitado: true })).toBe(true);
  });

  it("cuando el Asociado ya respondio, la ventana se cierra", () => {
    expect(enVentanaAnexosPendiente({ ...sinContrato, estadoSolicitud: ESTADOS_SOLICITUD.EN_PROCESO })).toBe(false);
    expect(clienteGestionaAnexos({ ...sinContrato, estadoSolicitud: ESTADOS_SOLICITUD.APROBADO })).toBe(false);
  });

  it("observacion del Asociado: puede subir cualquier anexo, no solo los marcados", () => {
    const observada = { ...sinContrato, estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO };
    expect(enVentanaAnexosPendiente(observada)).toBe(false);
    expect(enObservacionAsociadoRegular(observada)).toBe(true);
    expect(clienteGestionaAnexos(observada)).toBe(true);
  });

  it("devolucion del SGC: sigue su propio flujo", () => {
    const devueltaSgc = { ...devuelto, estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO };
    expect(enObservacionAsociadoRegular(devueltaSgc)).toBe(false);
    expect(clienteGestionaAnexos(devueltaSgc)).toBe(false);
  });

  it("reservas administrativas: no cambian", () => {
    expect(enVentanaAnexosPendiente({ ...sinContrato, tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA })).toBe(false);
    expect(clienteGestionaAnexos({ ...sinContrato, estadoSolicitud: ESTADOS_SOLICITUD.OBSERVADO, tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO })).toBe(false);
  });
});
