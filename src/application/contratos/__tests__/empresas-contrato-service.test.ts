import { describe, expect, it, vi } from "vitest";
import {
  ESTADOS_DOCUMENTO_SOLICITUD,
  ESTADOS_EMPRESA,
  MOTIVOS_EMPRESAS_CONTRATO,
  MOTIVOS_EMPRESAS_CONTRATO_MENSAJES,
  PERMISSIONS,
  ROLES_EMPRESA_CONTRATO,
  TIPOS_COMPROBANTE,
  TIPOS_DOCUMENTO_EMPRESA,
  TIPOS_DOCUMENTO_PERSONA,
  TIPOS_DOCUMENTO_SOLICITUD,
  TIPOS_SOLICITUD,
} from "@/lib/shared/constants";
import type { EmpresaEntity } from "@/domain/models/empresa";
import type { DatosFacturacionSolicitud, SolicitudRow } from "@/domain/models/entities";
import type { EmpresasContratoPersistir } from "@/domain/models/empresas-contrato";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400) {
      super(message);
    }
  },
}));

import { EmpresasContratoApplicationService } from "../empresas-contrato-service";

const { CONTRATO, FACTURACION } = ROLES_EMPRESA_CONTRATO;
const ID = "11111111-1111-4111-8111-111111111111";
const ADMIN = { sub: "admin", email: "admin@demo.pe", permisos: [PERMISSIONS.ADMIN_FULL] };
const CONTABILIDAD = { sub: "conta", email: "conta@demo.pe", permisos: [PERMISSIONS.FACTURACION_VIEW] };
const AUDITORIA = { email: "conta@demo.pe", ip: null, userAgent: null, metodo: "POST", ruta: "/api/facturacion/empresas-contrato/ficha" };

const ficha = (id: string, extra: Partial<EmpresaEntity> = {}): EmpresaEntity =>
  ({
    id,
    ruc: "20100171814",
    tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
    razonSocial: `EMPRESA ${id.toUpperCase()} S.A.C.`,
    pais: "PE",
    direccionFiscal: "Av. Demo 100, Lima",
    telefono: "999999999",
    emailContacto: `contacto@${id}.pe`,
    emailFacturacion: `facturas@${id}.pe`,
    responsablePagosEmail: null,
    representanteCorreo: null,
    representanteUserId: null,
    representanteLegalNombre: "ANA DEMO",
    representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
    representanteLegalDni: "45871233",
    estado: ESTADOS_EMPRESA.ACTIVA,
    ...extra,
  }) as unknown as EmpresaEntity;

const uno = ficha("uno");
const dos = ficha("dos", { ruc: "20547481675", representanteUserId: "user-dos" });
const extranjera = ficha("ext", { ruc: "DE811907980", tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, pais: "DE" });

const snapshot = (e: EmpresaEntity, extra: Partial<DatosFacturacionSolicitud> = {}): DatosFacturacionSolicitud => ({
  tipoComprobante: TIPOS_COMPROBANTE.FACTURA,
  tipoDocumento: e.tipoDocumento,
  numeroDocumento: e.ruc,
  razonSocial: e.razonSocial,
  direccion: e.direccionFiscal,
  telefono: e.telefono,
  contacto: e.representanteLegalNombre,
  email: e.emailFacturacion ?? "",
  representanteTipoDocumento: e.representanteLegalTipoDocumento,
  ...extra,
});

const doc = (categoria: string, createdAt: string) => ({ categoria, createdAt, userId: null, estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO });
const contrato = doc(TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, "2026-12-01T10:00:00Z");
const firmado = doc(TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO, "2026-12-02T10:00:00Z");

/** Servicio sobre una solicitud en memoria: guardar cambia lo que devuelve la siguiente lectura. */
function crear(opciones: { solicitud?: Record<string, unknown>; datos?: DatosFacturacionSolicitud | null; fichas?: EmpresaEntity[] } = {}) {
  let fila = {
    id: ID, tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA, flgActivo: true, iimpContrato: null, email: "contacto@uno.pe", userId: null,
    contratoEmpresaId: null, facturacionEmpresaId: null, docsAdjuntos: [contrato], ...opciones.solicitud,
  } as unknown as SolicitudRow;
  let datos = opciones.datos === undefined ? snapshot(uno) : opciones.datos;
  const fichas = opciones.fichas ?? [uno, dos, extranjera];
  const guardarEmpresasContrato = vi.fn(async (_id: string, cambio: EmpresasContratoPersistir) => {
    fila = { ...fila, contratoEmpresaId: cambio.contratoEmpresaId, facturacionEmpresaId: cambio.facturacionEmpresaId } as SolicitudRow;
    datos = cambio.datosFacturacion;
  });
  const prepararConEmpresas = vi.fn(async () => ({ url: "/uploads/contrato.pdf", nombre: "Contrato nuevo.pdf" }));
  const listar = vi.fn(async () => ({ data: fichas, total: fichas.length, page: 1, perPage: 10 }));
  const actualizarFicha = vi.fn(async (id: string, cambios: object) => ({ ...fichas.find((f) => f.id === id), ...cambios }) as EmpresaEntity);
  const servicio = new EmpresasContratoApplicationService(
    { detalle: vi.fn(async () => fila), datosReservaIImp: vi.fn(async () => ({ datosFacturacion: datos })), guardarEmpresasContrato } as never,
    {
      findById: vi.fn(async (id: string) => fichas.find((f) => f.id === id) ?? null),
      findByRuc: vi.fn(async (ruc: string) => fichas.find((f) => f.ruc === ruc) ?? null),
    } as never,
    { findEmpresaIdPorUserId: vi.fn(async () => null), findEmpresaIdDeUsuario: vi.fn(async () => null) } as never,
    { prepararConEmpresas } as never,
    { listar, actualizar: actualizarFicha } as never,
  );
  return { servicio, guardarEmpresasContrato, prepararConEmpresas, listar, actualizarFicha };
}

const guardado = (m: ReturnType<typeof crear>): EmpresasContratoPersistir => {
  const llamada = m.guardarEmpresasContrato.mock.calls[0];
  if (!llamada) throw new Error("No se guardo nada");
  return llamada[1];
};
const distintas = { contratoEmpresaId: "uno", facturacionEmpresaId: "dos" };

describe("EmpresasContratoApplicationService (pabellones)", () => {
  it("por defecto es la misma empresa y consultar no cambia nada", async () => {
    const m = crear();
    const r = await m.servicio.consultar(ID, ADMIN.permisos);
    expect(r).toMatchObject({ mismaEmpresa: true, contratoFirmado: false, registradaEnSie: false, motivoNoModificar: null });
    expect(r.contrato).toMatchObject({ id: "uno", faltantes: [], motivoNoCambiar: null });
    expect(r.facturacion).toMatchObject({ id: "uno", correo: "facturas@uno.pe", faltantes: [], motivoNoCambiar: null });
    expect(m.guardarEmpresasContrato).not.toHaveBeenCalled();
  });

  it("ni el Asociado ni otro rol sin Facturacion consulta, busca, cambia o corrige", async () => {
    const m = crear();
    const asociado = { ...ADMIN, permisos: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO] };
    await expect(m.servicio.consultar(ID, asociado.permisos)).rejects.toMatchObject({ status: 403 });
    await expect(m.servicio.cambiar({ solicitudId: ID, rol: CONTRATO, empresaId: "dos" }, asociado)).rejects.toMatchObject({ status: 403 });
    await expect(m.servicio.actualizarDatos({ solicitudId: ID, rol: CONTRATO }, asociado)).rejects.toMatchObject({ status: 403 });
    await expect(m.servicio.buscar("demo", asociado.permisos)).rejects.toMatchObject({ status: 403 });
    await expect(m.servicio.ficha({ solicitudId: ID, rol: CONTRATO, empresaId: "uno" }, asociado.permisos)).rejects.toMatchObject({ status: 403 });
    await expect(m.servicio.corregirFicha({ solicitudId: ID, rol: CONTRATO, empresaId: "uno", datos: {} }, asociado, AUDITORIA)).rejects.toMatchObject({ status: 403 });
    expect(m.actualizarFicha).not.toHaveBeenCalled();
  });

  it("Facturacion consulta, cambia y lleva los datos igual que el administrador", async () => {
    const m = crear();
    await m.servicio.consultar(ID, CONTABILIDAD.permisos);
    const r = await m.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "dos" }, CONTABILIDAD);
    expect(r).toMatchObject({ mismaEmpresa: false, facturacion: { id: "dos" }, contratoGenerado: "Contrato nuevo.pdf" });
    await expect(m.servicio.actualizarDatos({ solicitudId: ID, rol: FACTURACION }, CONTABILIDAD)).resolves.toMatchObject({ contratoGenerado: "Contrato nuevo.pdf" });
  });

  it("buscar: solo empresas activas y solo lo necesario para elegir", async () => {
    const m = crear();
    const r = await m.servicio.buscar("empresa", CONTABILIDAD.permisos);
    expect(m.listar).toHaveBeenCalledWith({ page: 1, perPage: 10, search: "empresa", estado: ESTADOS_EMPRESA.ACTIVA });
    expect(Object.keys(r[0] ?? {}).sort()).toEqual(["id", "razonSocial", "ruc", "sieCode", "tipoDocumento"]);
  });

  it("la ficha trae solo los datos del formulario, sin cuenta ni configuracion de la empresa", async () => {
    const m = crear({ fichas: [ficha("uno", { cuentaEmail: "acceso@uno.pe", representanteUserId: "user-uno" } as never), dos] });
    const r = await m.servicio.ficha({ solicitudId: ID, rol: FACTURACION, empresaId: "uno" }, CONTABILIDAD.permisos);
    expect(r).toMatchObject({ id: "uno", emailFacturacion: "facturas@uno.pe" });
    for (const campo of ["cuentaEmail", "representanteUserId", "configCuotas", "representantesAdicionales", "sieCode", "estado"]) expect(r).not.toHaveProperty(campo);
  });

  it("corregir la que factura: guarda solo sus campos; los del representante no pasan", async () => {
    const m = crear();
    const datos = { telefono: "988888888", correo: "nuevo@uno.pe", representanteNombre: "OTRO", partidaElectronica: "123" };
    await m.servicio.corregirFicha({ solicitudId: ID, rol: FACTURACION, empresaId: "uno", datos }, CONTABILIDAD, AUDITORIA);
    expect(m.actualizarFicha).toHaveBeenCalledExactlyOnceWith("uno", { telefono: "988888888", emailFacturacion: "nuevo@uno.pe" }, AUDITORIA);
    expect(m.guardarEmpresasContrato).not.toHaveBeenCalled();
  });

  it("corregir con la boleta a nombre del representante: tambien sus datos", async () => {
    const m = crear({ datos: snapshot(uno, { tipoComprobante: TIPOS_COMPROBANTE.BOLETA }) });
    await m.servicio.corregirFicha({ solicitudId: ID, rol: FACTURACION, empresaId: "uno", datos: { representanteNombre: "EVA DEMO" } }, CONTABILIDAD, AUDITORIA);
    expect(m.actualizarFicha.mock.calls[0]?.[1]).toMatchObject({ representanteLegalNombre: "EVA DEMO", representanteLegalDni: "45871233" });
  });

  it("corregir: sin cambios no guarda; con un dato invalido responde 400 y dice cual", async () => {
    const m = crear();
    await m.servicio.corregirFicha({ solicitudId: ID, rol: FACTURACION, empresaId: "uno", datos: {} }, CONTABILIDAD, AUDITORIA);
    await expect(m.servicio.corregirFicha({ solicitudId: ID, rol: FACTURACION, empresaId: "uno", datos: { correo: "malo" } }, CONTABILIDAD, AUDITORIA))
      .rejects.toMatchObject({ status: 400, message: expect.stringContaining("Correo") });
    expect(m.actualizarFicha).not.toHaveBeenCalled();
  });

  it("otra empresa: se corrige mientras se elige; con el rol ya fijo, inactiva o fuera de pabellones, no", async () => {
    const pedido = { solicitudId: ID, rol: FACTURACION, empresaId: "dos", datos: { telefono: "988888888" } };
    const libre = crear();
    await libre.servicio.corregirFicha(pedido, CONTABILIDAD, AUDITORIA);
    expect(libre.actualizarFicha).toHaveBeenCalledOnce();

    const cerradas = [
      crear({ solicitud: { docsAdjuntos: [contrato, firmado] } }),
      crear({ solicitud: { tipo: null } }),
      crear({ fichas: [uno, ficha("dos", { estado: ESTADOS_EMPRESA.INACTIVA })] }),
    ];
    for (const m of cerradas) {
      await expect(m.servicio.corregirFicha(pedido, CONTABILIDAD, AUDITORIA)).rejects.toMatchObject({ status: 409 });
      await expect(m.servicio.ficha(pedido, CONTABILIDAD.permisos)).rejects.toMatchObject({ status: 409 });
      expect(m.actualizarFicha).not.toHaveBeenCalled();
    }
  });

  it("cambiar la que factura: datos y comprobante de la nueva, contrato nuevo y el contacto de la que firma igual", async () => {
    const m = crear();
    const r = await m.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "dos" }, ADMIN);
    expect(guardado(m)).toMatchObject({
      previo: { contratoEmpresaId: null, facturacionEmpresaId: null },
      contratoEmpresaId: "uno",
      facturacionEmpresaId: "dos",
      cambiaFacturacion: true,
      contacto: null,
      contrato: { nombre: "Contrato nuevo.pdf" },
      datosFacturacion: { numeroDocumento: dos.ruc, razonSocial: dos.razonSocial, email: "facturas@dos.pe", tipoComprobante: TIPOS_COMPROBANTE.FACTURA },
    });
    expect(m.prepararConEmpresas).toHaveBeenCalledWith(expect.objectContaining({ empresas: expect.objectContaining({ contrato: uno, distintas: true }) }));
    expect(r).toMatchObject({ mismaEmpresa: false, contratoGenerado: "Contrato nuevo.pdf", contrato: { id: "uno" }, facturacion: { id: "dos" } });
  });

  it("la que factura es extranjera: boleta a la empresa", async () => {
    const m = crear();
    await m.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "ext" }, ADMIN);
    expect(guardado(m).datosFacturacion).toMatchObject({ tipoComprobante: TIPOS_COMPROBANTE.BOLETA, numeroDocumento: "DE811907980", razonSocial: extranjera.razonSocial });
  });

  it("la que factura es extranjera sin pais: avisa antes, porque el SIE rechazaria la factura", async () => {
    const m = crear({ fichas: [uno, { ...extranjera, pais: "PE" }] });
    await expect(m.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "ext" }, ADMIN))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining(`${extranjera.razonSocial}: país`) });
    expect(m.guardarEmpresasContrato).not.toHaveBeenCalled();
  });

  it("basta el correo del responsable de pagos para facturar", async () => {
    const m = crear({ fichas: [uno, { ...dos, emailContacto: null, emailFacturacion: null, responsablePagosEmail: "pagos@dos.pe" }] });
    await m.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "dos" }, ADMIN);
    expect(guardado(m).datosFacturacion).toMatchObject({ email: "pagos@dos.pe" });
  });

  it("cambiar la del contrato: la facturacion no se toca y la solicitud pasa al contacto y la cuenta de la que firma", async () => {
    const m = crear();
    await m.servicio.cambiar({ solicitudId: ID, rol: CONTRATO, empresaId: "dos" }, ADMIN);
    expect(guardado(m)).toMatchObject({
      contratoEmpresaId: "dos",
      facturacionEmpresaId: "uno",
      cambiaFacturacion: false,
      datosFacturacion: snapshot(uno),
      contacto: { email: "contacto@dos.pe", userId: "user-dos" },
    });
  });

  it("volver a la misma empresa deja la solicitud como al inicio (sin empresas guardadas)", async () => {
    const m = crear({ solicitud: distintas, datos: snapshot(dos) });
    const r = await m.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "uno" }, ADMIN);
    expect(guardado(m)).toMatchObject({ previo: distintas, contratoEmpresaId: null, facturacionEmpresaId: null, datosFacturacion: { numeroDocumento: uno.ruc } });
    expect(m.prepararConEmpresas).toHaveBeenCalledWith(expect.objectContaining({ empresas: expect.objectContaining({ distintas: false }) }));
    expect(r.mismaEmpresa).toBe(true);
  });

  it("elegir la que ya esta no genera ni guarda nada", async () => {
    const m = crear();
    const r = await m.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "uno" }, ADMIN);
    expect(r.contratoGenerado).toBeNull();
    expect(m.prepararConEmpresas).not.toHaveBeenCalled();
    expect(m.guardarEmpresasContrato).not.toHaveBeenCalled();
  });

  it.each([
    ["contrato firmado", { docsAdjuntos: [contrato, firmado] }, CONTRATO, MOTIVOS_EMPRESAS_CONTRATO.CONTRATO_FIRMADO],
    ["registrada en el SIE", { iimpContrato: "0000000077" }, FACTURACION, MOTIVOS_EMPRESAS_CONTRATO.REGISTRADA_EN_SIE],
    ["dada de baja", { flgActivo: false }, CONTRATO, MOTIVOS_EMPRESAS_CONTRATO.DADA_DE_BAJA],
    ["regular", { tipo: null }, CONTRATO, MOTIVOS_EMPRESAS_CONTRATO.NO_ES_PABELLON],
  ])("no deja cambiar la empresa: %s", async (_caso, solicitud, rol, motivo) => {
    const m = crear({ solicitud });
    await expect(m.servicio.cambiar({ solicitudId: ID, rol, empresaId: "dos" }, ADMIN))
      .rejects.toMatchObject({ status: 409, message: MOTIVOS_EMPRESAS_CONTRATO_MENSAJES[motivo] });
    expect(m.guardarEmpresasContrato).not.toHaveBeenCalled();
  });

  it("si faltan datos en la ficha dice de que empresa y cuales, y no genera ni guarda", async () => {
    const m = crear({ fichas: [uno, { ...dos, direccionFiscal: "--" }] });
    await expect(m.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "dos" }, ADMIN))
      .rejects.toMatchObject({ status: 409, message: expect.stringMatching(/EMPRESA DOS S\.A\.C\.: direcci[oó]n/i) });
    expect(m.prepararConEmpresas).not.toHaveBeenCalled();
    expect(m.guardarEmpresasContrato).not.toHaveBeenCalled();
  });

  it("para facturar no exige representante legal; para firmar si", async () => {
    const sinRepresentante = { ...dos, representanteLegalNombre: null, representanteLegalDni: null } as EmpresaEntity;
    const factura = crear({ fichas: [uno, sinRepresentante] });
    await factura.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "dos" }, ADMIN);
    expect(factura.guardarEmpresasContrato).toHaveBeenCalledTimes(1);
    const firma = crear({ fichas: [uno, sinRepresentante] });
    await expect(firma.servicio.cambiar({ solicitudId: ID, rol: CONTRATO, empresaId: "dos" }, ADMIN))
      .rejects.toMatchObject({ status: 409, message: expect.stringContaining("del representante legal") });
  });

  it("la empresa elegida debe existir y estar activa", async () => {
    const m = crear({ fichas: [uno, { ...dos, estado: ESTADOS_EMPRESA.INACTIVA }] });
    await expect(m.servicio.cambiar({ solicitudId: ID, rol: CONTRATO, empresaId: "nadie" }, ADMIN)).rejects.toMatchObject({ status: 404 });
    await expect(m.servicio.cambiar({ solicitudId: ID, rol: CONTRATO, empresaId: "dos" }, ADMIN)).rejects.toMatchObject({ status: 409 });
  });

  it("si la generacion del contrato falla no se guarda nada", async () => {
    const m = crear();
    m.prepararConEmpresas.mockRejectedValueOnce(new Error("sin plantilla"));
    await expect(m.servicio.cambiar({ solicitudId: ID, rol: CONTRATO, empresaId: "dos" }, ADMIN)).rejects.toThrow("sin plantilla");
    expect(m.guardarEmpresasContrato).not.toHaveBeenCalled();
  });

  it("corregir datos sin firma: actualiza la facturacion, conserva el comprobante y genera el contrato", async () => {
    const m = crear({ datos: snapshot(uno, { direccion: "Direccion vieja", email: "viejo@uno.pe" }) });
    const r = await m.servicio.actualizarDatos({ solicitudId: ID, rol: FACTURACION }, ADMIN);
    expect(guardado(m)).toMatchObject({ cambiaFacturacion: false, contacto: null, contratoEmpresaId: null, datosFacturacion: snapshot(uno) });
    expect(r.contratoGenerado).toBe("Contrato nuevo.pdf");
  });

  it("corregir datos con el contrato firmado y en el SIE: solo cambian los datos de facturacion", async () => {
    const m = crear({ solicitud: { ...distintas, iimpContrato: "0000000077", docsAdjuntos: [contrato, firmado] }, datos: snapshot(dos, { email: "viejo@dos.pe" }) });
    const r = await m.servicio.actualizarDatos({ solicitudId: ID, rol: FACTURACION }, ADMIN);
    expect(m.prepararConEmpresas).not.toHaveBeenCalled();
    expect(guardado(m)).toMatchObject({ ...distintas, contrato: null, cambiaFacturacion: false, datosFacturacion: { email: "facturas@dos.pe" } });
    expect(r.contratoGenerado).toBeNull();
  });

  it("dos empresas: corregir la del contrato no toca los datos de la que factura, y al reves no toca el contacto", async () => {
    const datos = snapshot(dos, { email: "propio@dos.pe" });
    const solicitud = { ...distintas, email: "viejo@uno.pe", userId: "user-uno" };
    const contratoCorregido = crear({ solicitud, datos });
    await contratoCorregido.servicio.actualizarDatos({ solicitudId: ID, rol: CONTRATO }, ADMIN);
    expect(guardado(contratoCorregido)).toMatchObject({ ...distintas, datosFacturacion: datos, contacto: { email: "contacto@uno.pe", userId: "user-uno" } });
    const facturaCorregida = crear({ solicitud, datos });
    await facturaCorregida.servicio.actualizarDatos({ solicitudId: ID, rol: FACTURACION }, ADMIN);
    expect(guardado(facturaCorregida)).toMatchObject({ ...distintas, datosFacturacion: { email: "facturas@dos.pe" }, contacto: null });
  });

  it("empresa sin ficha registrada: avisa y no permite cambiar solo una", async () => {
    const m = crear({ fichas: [dos] });
    const r = await m.servicio.consultar(ID, ADMIN.permisos);
    expect(r.contrato).toBeNull();
    expect(r.facturacion).toMatchObject({ id: null, razonSocial: uno.razonSocial, motivoNoCambiar: MOTIVOS_EMPRESAS_CONTRATO.SIN_FICHA });
    await expect(m.servicio.cambiar({ solicitudId: ID, rol: FACTURACION, empresaId: "dos" }, ADMIN)).rejects.toMatchObject({ status: 409 });
    await expect(m.servicio.actualizarDatos({ solicitudId: ID, rol: CONTRATO }, ADMIN)).rejects.toMatchObject({ status: 409 });
  });
});
