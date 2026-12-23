import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_URL, MENSAJE_SIE_NO_DISPONIBLE_CLIENTE, OPERACIONES_INTENTO_FACTURA, TIPOS_DOCUMENTO_PERSONA } from "@/lib/shared/constants";
import { SolicitarFacturaApplicationService } from "../solicitar-factura-service";
import type { IFacturacionRepository, FacturacionRow } from "@/domain/ports/facturacion-repository";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { IPersonaClient } from "@/domain/ports/persona-client";
import type { IConsultaDocumentoClient } from "@/domain/ports/consulta-documento-client";
import type { IReservaIimpClient, ReservaIimpArchivoInput, ReservaIimpResponse } from "@/domain/ports/reserva-iimp-client";
import { ReservaIimpClient } from "@/infrastructure/external/reserva-iimp-client";
import type { EmpresaEntity } from "@/domain/models/empresa";
import { DomainError } from "@/lib/server/router";
import type { RegistrarIntentoFacturaData } from "@/domain/ports/facturacion-intento-repository";
import { repartirCuotaPorConcepto } from "@/lib/shared/utils/division-factura-cuota";
import { pesosConceptosAuspicios } from "../extension-reserva-iimp";
import { planCuotasConFechas } from "@/lib/shared/utils/cuotas";

vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400, public readonly detalle?: unknown) {
      super(message);
      this.name = "DomainError";
    }
  },
}));

vi.mock("@/lib/server/email", () => ({
  enviarEmailPlantilla: vi.fn(async () => true),
  sendEmail: vi.fn(async () => true),
}));

const ident = { userId: "u1", email: "cliente@empresa.com" };

/** Requisito del flujo: OC + HES para solicitar la factura. */
const ADJUNTO_OC: ReservaIimpArchivoInput = { tipo: "OC", link: "https://web.iimp.org/archivos/oc-1.pdf", nombre: "OC 1" };
const ADJUNTO_HES: ReservaIimpArchivoInput = { tipo: "HES", link: "https://web.iimp.org/archivos/hes-1.pdf", nombre: "HES 1" };
const ADJUNTOS: ReservaIimpArchivoInput[] = [ADJUNTO_OC, ADJUNTO_HES];

const empresa = {
  id: "emp-1",
  ruc: "20100171814",
  razonSocial: "HIDROSTAL S.A.",
  nombreComercial: "HIDROSTAL",
  direccionFiscal: "CAL. PORTADA DEL SOL 722",
  telefono: "51-1-3191000",
  sitioWeb: "https://www.hidrostal.com.pe",
  emailContacto: "contacto@hidrostal.com.pe",
  emailFacturacion: "facturacion@hidrostal.com.pe",
  representanteLegalNombre: "Manuel Mendieta",
  representanteLegalDni: "10295079",
  tipoComprobante: "factura",
} as unknown as EmpresaEntity;

const factRow = {
  id: "f1",
  solicitudId: "s1",
  cuotas: [{ id: "c1", numero: 1 }],
} as unknown as FacturacionRow;

/** Snapshot del paso 1 del wizard (fuente del payload). */
const snapshotFactura = {
  tipoComprobante: "factura",
  tipoDocumento: "RUC",
  numeroDocumento: "20100171814",
  razonSocial: "HIDROSTAL S.A.",
  direccion: "CAL. PORTADA DEL SOL 722",
  telefono: "51-1-3191000",
  contacto: "Manuel Mendieta",
  email: "cliente@empresa.com",
};

const snapshotBoleta = {
  tipoComprobante: "boleta",
  tipoDocumento: "DNI",
  numeroDocumento: "48570568",
  razonSocial: "",
  direccion: "MOTUPE",
  telefono: "918874873",
  contacto: "EDSON JORDAN HUAMANI",
  email: "cliente@empresa.com",
};

const datosBase = {
  iimpContrato: null,
  email: "cliente@empresa.com",
  tipoEvento: 2,
  codigoEvento: 19,
  stands: ["01", "21"],
  planCuotas: {
    modalidad: "cuotas",
    cuotas: [
      { numero: 1, porcentaje: 40, monto: 3696, fechaVencimiento: "2026-12-01T00:00:00.000Z" },
      { numero: 2, porcentaje: 60, monto: 5544, fechaVencimiento: "2027-01-15T00:00:00.000Z" },
    ],
  },
  datosFacturacion: snapshotFactura,
} as unknown as NonNullable<Awaited<ReturnType<ISolicitudesRepository["datosReservaIImp"]>>>;

const respuesta = {
  numeroSolicitud: "CTRS-s1",
  contrato: "0000000001",
  cuentaCorriente: 1,
  cliente: { tipo: "E", codigo: "E0000001153", nombre: "HIDROSTAL S.A.", tipDocumento: "6", numDocumento: "20100171814" },
  moneda: "USD",
  stands: [],
  cuotas: [
    { cuota: 1, porcentaje: "40", fecha: "2026-12-01", baseImponible: "3696.00", igv: "665.28", total: "4361.28", documento: { tipoDocumento: "01", serie: "FRS1", numero: 1, fechaEmision: "2026-10-05", tipoCambio: "3.442", igv: "665.28", total: "4361.28" } },
    { cuota: 2, porcentaje: "60", fecha: "2027-01-15", baseImponible: "5544.00", igv: "997.92", total: "6541.92", documento: null },
  ],
  archivos: [],
  baseImponible: "9240.00",
  igv: "1663.20",
  total: "10903.20",
} as ReservaIimpResponse;

const persona = {
  nombres: "EDSON JORDAN",
  apellido_paterno: "HUAMANI",
  apellido_materno: "ÑAHUIN",
  correo: "edson@persona.pe",
  celular: "918874873",
};

function mocks() {
  const facturacion = {
    esPropietarioDeCuota: vi.fn(async () => true),
    facturacionDeCuota: vi.fn(async () => factRow),
    guardarDocumentoIImp: vi.fn(async () => {}),
  } as unknown as IFacturacionRepository;
  const solicitudes = {
    datosReservaIImp: vi.fn(async () => datosBase),
    guardarReservaIImp: vi.fn(async () => {}),
    actualizarRequisitosFacturacion: vi.fn(async () => {}),
  } as unknown as ISolicitudesRepository;
  const auth = { findEmpresaIdDeUsuario: vi.fn(async () => "emp-1") } as unknown as IAuthRepository;
  const empresas = { findById: vi.fn(async () => empresa) } as unknown as IEmpresaRepository;
  const reserva = {
    reservar: vi.fn(async () => respuesta),
    agregarArchivos: vi.fn(async () => []),
    armarCuerpo: vi.fn((input: Parameters<IReservaIimpClient["armarCuerpo"]>[0]) => new ReservaIimpClient().armarCuerpo(input)),
  } as unknown as IReservaIimpClient;
  const personas = {
    buscarPorDocumento: vi.fn(async () => persona),
    listarPaises: vi.fn(async () => [
      { codigo: 5, nombre: "ALEMANIA" },
      { codigo: 39, nombre: "CHILE" },
      { codigo: 81, nombre: "ITALIA" },
      { codigo: 75, nombre: "PERU" },
    ]),
  } as unknown as IPersonaClient;
  const consultaDocumento = { consultarDni: vi.fn(async () => null) } as unknown as IConsultaDocumentoClient;
  return { facturacion, solicitudes, auth, empresas, reserva, personas, consultaDocumento };
}

function servicio(m: ReturnType<typeof mocks>) {
  return new SolicitarFacturaApplicationService(m.facturacion, m.solicitudes, m.auth, m.empresas, m.reserva, m.personas, m.consultaDocumento);
}

describe("SolicitarFacturaApplicationService", () => {
  it("arma la factura desde el snapshot del wizard y persiste contrato, cuenta y documento", async () => {
    const m = mocks();
    const r = await servicio(m).solicitar("c1", ident, ADJUNTOS);

    expect(m.reserva.reservar).toHaveBeenCalledWith(expect.objectContaining({
      numeroSolicitud: "CTRS-s1",
      tipEvCod: 2,
      evenCod: 19,
      stands: ["01", "21"],
      tipoFacturacion: "01",
      tipDocFacturacion: "6",
      numDocFacturacion: "20100171814",
      razonSocial: "HIDROSTAL S.A.",
      dirFacturacion: "CAL. PORTADA DEL SOL 722",
      cuotas: [
        { porcentaje: 40, fecha: "2026-12-01" },
        { porcentaje: 60, fecha: "2027-01-15" },
      ],
    }));
    expect(m.solicitudes.guardarReservaIImp).toHaveBeenCalledWith("s1", expect.objectContaining({
      contrato: "0000000001",
      cuentaCorriente: "1",
      clienteCodigo: "E0000001153",
    }));
    expect(m.facturacion.guardarDocumentoIImp).toHaveBeenCalledWith("f1", 1, expect.objectContaining({ serie: "FRS1", numero: 1 }), expect.any(Date));
    expect(r).toMatchObject({ numeroSolicitud: "CTRS-s1", contrato: "0000000001", cuentaCorriente: 1 });
    expect(r.documento?.serie).toBe("FRS1");
  });

  it("permite solicitar sin OC/HES: la declaracion de requisitos es referencial", async () => {
    const m = mocks();
    await expect(servicio(m).solicitar("c1", ident)).resolves.toMatchObject({ numeroSolicitud: "CTRS-s1" });
    expect(m.solicitudes.guardarReservaIImp).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ requisitos: null }));
  });

  it("rechaza una declaracion de requisitos vacia (400)", async () => {
    const m = mocks();
    await expect(servicio(m).solicitar("c1", ident, [], {})).rejects.toMatchObject({ status: 400 });
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });

  it("rechaza solicitar la cuota 2 fuera de la ventana de 30 dias (409)", async () => {
    const m = mocks();
    vi.mocked(m.facturacion.facturacionDeCuota).mockResolvedValue({
      ...factRow,
      cuotas: [
        { id: "c1", numero: 1, fechaVencimiento: "2026-11-15" },
        { id: "c2", numero: 2, fechaVencimiento: "2099-01-01" },
      ],
    } as never);

    await expect(servicio(m).solicitar("c2", ident, [], { ninguna: true })).rejects.toMatchObject({ status: 409 });
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });

  it("Facturacion anticipada sin aprobacion del SGC: registra la reserva en el SIE como cualquier solicitud", async () => {
    const m = mocks();
    vi.mocked(m.facturacion.facturacionDeCuota).mockResolvedValue({ ...factRow, pendienteAprobacionLegal: true } as never);

    await expect(servicio(m).solicitar("c1", ident, [], { ninguna: true }))
      .resolves.toMatchObject({ numeroSolicitud: "CTRS-s1" });
    expect(m.reserva.reservar).toHaveBeenCalled();
  });

  it("permite solicitar la cuota 1 aunque su fecha este lejos", async () => {
    const m = mocks();
    vi.mocked(m.facturacion.facturacionDeCuota).mockResolvedValue({
      ...factRow,
      cuotas: [{ id: "c1", numero: 1, fechaVencimiento: "2099-01-01" }],
    } as never);

    await expect(servicio(m).solicitar("c1", ident, [], { ninguna: true }))
      .resolves.toMatchObject({ numeroSolicitud: "CTRS-s1" });
  });

  it("envia la descripcion de la factura como TextoLibre de la cuota de origen", async () => {
    const m = mocks();
    await servicio(m).solicitar("c1", ident, [], { ninguna: true, descripcionFactura: "OC 4501 - 1ra cuota" });

    const payload = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(payload?.cuotas[0]).toEqual(expect.objectContaining({ textoLibre: "OC 4501 - 1ra cuota" }));
    expect(payload?.cuotas[1]?.textoLibre).toBeUndefined();
  });

  it("rechaza una descripcion de factura de mas de 100 caracteres (400)", async () => {
    const m = mocks();
    await expect(
      servicio(m).solicitar("c1", ident, [], { ninguna: true, descripcionFactura: "x".repeat(101) }),
    ).rejects.toMatchObject({ status: 400 });
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });

  it("Facturacion registra la solicitud en nombre del cliente", async () => {
    const m = mocks();
    const r = await servicio(m).solicitarComoStaff("c1", [], { ninguna: true });

    expect(m.reserva.reservar).toHaveBeenCalled();
    expect(m.solicitudes.guardarReservaIImp).toHaveBeenCalled();
    expect(r.numeroSolicitud).toBe("CTRS-s1");
  });

  it("Facturacion completa requisitos en nombre del cliente", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      iimpContrato: "0000000008",
      iimpCuentaCorriente: "8",
      requisitosFacturacion: { oc: false, hes: false, plataforma: false, valorizacion: false, otros: null, ninguna: false, cuota: 1 },
    } as never);

    await servicio(m).completarRequisitosComoStaff("c1", [], { ninguna: true });

    expect(m.solicitudes.actualizarRequisitosFacturacion).toHaveBeenCalledWith("s1", expect.objectContaining({ ninguna: true }));
  });

  it("completa requisitos de una solicitud ya enviada y sube documentos a la cuenta", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      iimpContrato: "0000000008",
      iimpCuentaCorriente: "8",
      requisitosFacturacion: { oc: false, hes: false, plataforma: false, valorizacion: false, otros: null, ninguna: false, cuota: 1 },
    } as never);

    await servicio(m).completarRequisitos(
      "c1",
      ident,
      [{ tipo: "OC", cuota: 1, link: "https://web.iimp.org/archivos/oc-1.pdf" }],
      { oc: true },
    );

    expect(m.reserva.reservar).not.toHaveBeenCalled();
    expect(m.reserva.agregarArchivos).toHaveBeenCalledWith({
      numeroSolicitud: "CTRS-s1",
      archivos: [expect.objectContaining({ tipo: "OC", cuota: 1 })],
    });
    expect(m.solicitudes.actualizarRequisitosFacturacion).toHaveBeenCalledWith(
      "s1",
      expect.objectContaining({ oc: true, cuota: 1 }),
    );
  });

  it("no permite completar requisitos si la reserva aun no se registro (409)", async () => {
    const m = mocks();
    await expect(servicio(m).completarRequisitos("c1", ident, [], { ninguna: true })).rejects.toMatchObject({ status: 409 });
    expect(m.solicitudes.actualizarRequisitosFacturacion).not.toHaveBeenCalled();
  });

  it("no permite sobrescribir requisitos ya declarados (409)", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      iimpContrato: "0000000008",
      iimpCuentaCorriente: "8",
      requisitosFacturacion: { oc: true, cuota: 1 },
    } as never);

    await expect(servicio(m).completarRequisitos("c1", ident, [], { hes: true })).rejects.toMatchObject({ status: 409 });
    expect(m.solicitudes.actualizarRequisitosFacturacion).not.toHaveBeenCalled();
  });

  it("rechaza completar sin declarar ningun requisito (400)", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      iimpContrato: "0000000008",
      iimpCuentaCorriente: "8",
      requisitosFacturacion: { oc: false, hes: false, plataforma: false, valorizacion: false, otros: null, ninguna: false, cuota: 1 },
    } as never);

    await expect(servicio(m).completarRequisitos("c1", ident, [], {})).rejects.toMatchObject({ status: 400 });
    expect(m.solicitudes.actualizarRequisitosFacturacion).not.toHaveBeenCalled();
  });

  it("acepta la OC y la HES asociadas a la primera cuota", async () => {
    const m = mocks();
    await expect(servicio(m).solicitar("c1", ident, [
      { tipo: "OC", cuota: 1, link: "https://web.iimp.org/archivos/oc-1.pdf" },
      { tipo: "HES", cuota: 1, link: "https://web.iimp.org/archivos/hes-1.pdf" },
    ])).resolves.toMatchObject({ numeroSolicitud: "CTRS-s1" });
  });

  it("empresa extranjera (no domiciliada): TipDocFacturacion 0, documento alfanumerico y pais", async () => {
    const m = mocks();
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, ruc: "76123456K", tipoDocumento: "0", pais: "CL", razonSocial: "EMPRESA CHILE SPA" } as unknown as EmpresaEntity);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoDocumento: "0", numeroDocumento: "76.123.456-K", razonSocial: "EMPRESA CHILE SPA" },
    } as typeof datosBase);
    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    const enviado = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(enviado).toMatchObject({ tipoFacturacion: "03", tipDocFacturacion: "0", numDocFacturacion: "76123456K", razonSocial: "EMPRESA CHILE SPA", pais: 39 });
    expect(enviado?.contactos.contrato).not.toHaveProperty("tipoDocumento");
  });

  it("boleta de empresa extranjera: va a la EMPRESA (03, tipo 0, razon social y pais), no a su representante", async () => {
    const m = mocks();
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, ruc: "DE119360948", tipoDocumento: "0", pais: "DE", razonSocial: "MESSE DUSSELDORF GMBH", representanteLegalNombre: "BERLEMANN, MARIUS" } as unknown as EmpresaEntity);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoComprobante: "boleta", tipoDocumento: "0", numeroDocumento: "DE119360948", razonSocial: "MESSE DUSSELDORF GMBH", contacto: "BERLEMANN, MARIUS" },
    } as typeof datosBase);
    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    const enviado = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(enviado).toMatchObject({ tipoFacturacion: "03", tipDocFacturacion: "0", numDocFacturacion: "DE119360948", razonSocial: "MESSE DUSSELDORF GMBH", pais: 5 });
    expect(enviado).not.toHaveProperty("nombresFact");
    expect(enviado).not.toHaveProperty("apellidoPaternoFact");
    expect(m.personas.buscarPorDocumento).not.toHaveBeenCalled();
  });

  it("empresa extranjera: el pais viaja como codigo numerico del catalogo del SIE (Alemania = 5), no como ISO", async () => {
    const m = mocks();
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, ruc: "DE119360948", tipoDocumento: "0", pais: "DE", razonSocial: "MESSE DUSSELDORF GMBH" } as unknown as EmpresaEntity);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoComprobante: "boleta", tipoDocumento: "0", numeroDocumento: "DE119360948", razonSocial: "MESSE DUSSELDORF GMBH" },
    } as typeof datosBase);
    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    const enviado = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(enviado?.pais).toBe(5);
    expect(typeof enviado?.pais).toBe("number");
  });

  it("empresa extranjera con IVA de 11 digitos (p. ej. Italia): NO se confunde con un RUC peruano", async () => {
    const m = mocks();
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, ruc: "IT02416280390", tipoDocumento: "0", pais: "IT", razonSocial: "DIEMME FILTRATION SRL" } as unknown as EmpresaEntity);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoComprobante: "boleta", tipoDocumento: "0", numeroDocumento: "IT02416280390", razonSocial: "DIEMME FILTRATION SRL" },
    } as typeof datosBase);
    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    expect(vi.mocked(m.reserva.reservar).mock.calls[0]?.[0]).toMatchObject({
      tipoFacturacion: "03",
      tipDocFacturacion: "0",
      numDocFacturacion: "IT02416280390",
      razonSocial: "DIEMME FILTRATION SRL",
      pais: 81,
    });
  });

  it("empresa extranjera: si el pais no figura en el catalogo del SIE no se envia y se explica", async () => {
    const m = mocks();
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, ruc: "JP123456789", tipoDocumento: "0", pais: "JP", razonSocial: "EMPRESA JAPON KK" } as unknown as EmpresaEntity);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoComprobante: "boleta", tipoDocumento: "0", numeroDocumento: "JP123456789", razonSocial: "EMPRESA JAPON KK" },
    } as typeof datosBase);

    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toThrow(/JP.*catalogo del SIE/);
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });

  it("empresa extranjera: si el catalogo de paises no responde no se envia al SIE", async () => {
    const m = mocks();
    vi.mocked(m.personas.listarPaises).mockRejectedValue(new Error("timeout"));
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, ruc: "DE119360948", tipoDocumento: "0", pais: "DE", razonSocial: "MESSE DUSSELDORF GMBH" } as unknown as EmpresaEntity);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoComprobante: "boleta", tipoDocumento: "0", numeroDocumento: "DE119360948", razonSocial: "MESSE DUSSELDORF GMBH" },
    } as typeof datosBase);

    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toThrow(/catalogo de paises/);
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });

  it("boleta de empresa extranjera: si el correo de la solicitud no tiene usuario, la empresa se ubica por su documento", async () => {
    const m = mocks();
    vi.mocked(m.auth.findEmpresaIdDeUsuario).mockResolvedValue(null);
    (m.empresas as unknown as { findByRuc: unknown }).findByRuc = vi.fn(async () => ({ ...empresa, ruc: "699035009", tipoDocumento: "0", pais: "CL", razonSocial: "ITALIAN TRADE AGENCY - ICE AGENCIA" }));
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoComprobante: "boleta", tipoDocumento: "0", numeroDocumento: "699035009", razonSocial: "ITALIAN TRADE AGENCY - ICE AGENCIA" },
    } as typeof datosBase);
    await servicio(m).solicitar("c1", ident, ADJUNTOS);
    expect(vi.mocked(m.reserva.reservar).mock.calls[0]?.[0]).toMatchObject({ tipoFacturacion: "03", tipDocFacturacion: "0", pais: 39 });
  });

  it("empresa extranjera sin pais: 400 antes de llamar al SIE", async () => {
    const m = mocks();
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, ruc: "76123456K", tipoDocumento: "0", pais: "" } as unknown as EmpresaEntity);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoDocumento: "0", numeroDocumento: "76123456K" },
    } as typeof datosBase);
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toMatchObject({ status: 400 });
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });

  it("RUC peruano invalido sigue siendo rechazado (no se trata como extranjera)", async () => {
    const m = mocks();
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, ruc: "123" } as unknown as EmpresaEntity);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoDocumento: "RUC", numeroDocumento: "123" },
    } as typeof datosBase);
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toMatchObject({ status: 400 });
  });

  describe("bitacora de solicitudes fallidas", () => {
    const REQ = { oc: true, descripcionFactura: "L-07 - CUOTA 1" };

    function conBitacora(m: ReturnType<typeof mocks>) {
      const intentos = { registrarFallo: vi.fn(async (_d: RegistrarIntentoFacturaData) => {}) };
      const s = new SolicitarFacturaApplicationService(m.facturacion, m.solicitudes, m.auth, m.empresas, m.reserva, m.personas, m.consultaDocumento, false, intentos);
      return { s, intentos };
    }

    it("si el SIE falla con 500, guarda lo declarado, el payload y el identificador; el cliente ve el mensaje amable (503)", async () => {
      const m = mocks();
      vi.mocked(m.reserva.reservar).mockRejectedValue(new DomainError("Error del API de reserva del IIMP (5d71cefe)", "INTERNAL", 502, { httpStatus: 500, cuerpo: { identificador: "5d71cefe" } }));
      const { s, intentos } = conBitacora(m);
      await expect(s.solicitar("c1", ident, ADJUNTOS, REQ)).rejects.toMatchObject({ status: 503, code: "SERVICE_UNAVAILABLE", message: MENSAJE_SIE_NO_DISPONIBLE_CLIENTE });

      expect(intentos.registrarFallo).toHaveBeenCalledTimes(1);
      const dato = vi.mocked(intentos.registrarFallo).mock.calls[0]?.[0];
      expect(dato).toMatchObject({ solicitudId: "s1", cuotaId: "c1", origen: "cliente", resultado: "error_sie", httpStatus: 500, identificadorSie: "5d71cefe", mensaje: "Error del API de reserva del IIMP (5d71cefe)" });
      expect(dato?.requisitos).toMatchObject({ oc: true, descripcionFactura: "L-07 - CUOTA 1" });
      expect(dato?.archivos).toEqual(expect.any(Array));
      expect(dato?.payload).toMatchObject({ numeroSolicitud: expect.any(String), stands: expect.any(Array) });
    });

    it("Facturacion que la programo: origen programada y actor", async () => {
      const m = mocks();
      vi.mocked(m.reserva.reservar).mockRejectedValue(new DomainError("SIE caido", "INTERNAL", 502));
      const { s, intentos } = conBitacora(m);
      await expect(s.solicitar("c1", ident, ADJUNTOS, REQ, { registradoPor: "admin@iimp.org.pe", programadaPara: "2026-11-25T15:00:00.000Z" })).rejects.toBeDefined();
      expect(vi.mocked(intentos.registrarFallo).mock.calls[0]?.[0]).toMatchObject({ origen: "programada", actor: "admin@iimp.org.pe" });
    });

    it("una validacion local (antes de armar el envio) no se guarda", async () => {
      const m = mocks();
      const { s, intentos } = conBitacora(m);
      await expect(s.solicitar("c1", ident, ADJUNTOS, { oc: false })).rejects.toMatchObject({ status: 400 });
      expect(intentos.registrarFallo).not.toHaveBeenCalled();
    });

    it("si todo sale bien no guarda nada", async () => {
      const m = mocks();
      const { s, intentos } = conBitacora(m);
      await s.solicitar("c1", ident, ADJUNTOS, REQ);
      expect(intentos.registrarFallo).not.toHaveBeenCalled();
    });

    it("si la bitacora misma falla, el error original sigue llegando a Facturacion", async () => {
      const m = mocks();
      vi.mocked(m.reserva.reservar).mockRejectedValue(new DomainError("Error del API de reserva del IIMP (abc)", "INTERNAL", 502));
      const { s, intentos } = conBitacora(m);
      vi.mocked(intentos.registrarFallo).mockRejectedValue(new Error("db caida"));
      await expect(s.solicitar("c1", ident, ADJUNTOS, REQ, { registradoPor: "admin@iimp.org.pe" })).rejects.toMatchObject({ message: "Error del API de reserva del IIMP (abc)" });
    });

    it("si la bitacora misma falla, el cliente igual recibe el mensaje amable", async () => {
      const m = mocks();
      vi.mocked(m.reserva.reservar).mockRejectedValue(new DomainError("Error del API de reserva del IIMP (abc)", "INTERNAL", 502));
      const { s, intentos } = conBitacora(m);
      vi.mocked(intentos.registrarFallo).mockRejectedValue(new Error("db caida"));
      await expect(s.solicitar("c1", ident, ADJUNTOS, REQ)).rejects.toMatchObject({ status: 503, message: MENSAJE_SIE_NO_DISPONIBLE_CLIENTE });
    });

    it("Facturacion ve el error real del SIE (sin tipo de cambio) y la bitacora lo guarda", async () => {
      const m = mocks();
      const mensaje = "No hay tipo de cambio del dia (ni en el IIMP ni en SAP) para la cuenta corriente. No se reservo ninguno.";
      vi.mocked(m.reserva.reservar).mockRejectedValue(new DomainError(mensaje, "CONFLICT", 409, { httpStatus: 409, cuerpo: { codigo: "CONFLICTO", mensaje } }));
      const { s, intentos } = conBitacora(m);
      await expect(s.solicitar("c1", ident, ADJUNTOS, REQ, { registradoPor: "admin@iimp.org.pe" })).rejects.toMatchObject({ status: 409, message: mensaje });
      expect(vi.mocked(intentos.registrarFallo).mock.calls[0]?.[0]).toMatchObject({ origen: "staff", actor: "admin@iimp.org.pe", httpStatus: 409, mensaje });
    });

    it("sin conexion con el SIE: guarda la causa de red y el tiempo de espera; el cliente ve el mensaje amable", async () => {
      const m = mocks();
      const caida = Object.assign(new TypeError("fetch failed"), {
        cause: Object.assign(new Error("connect ECONNREFUSED 10.0.0.1:8443"), { code: "ECONNREFUSED" }),
      });
      vi.mocked(m.reserva.reservar).mockRejectedValue(caida);
      const { s, intentos } = conBitacora(m);
      await expect(s.solicitar("c1", ident, ADJUNTOS, REQ)).rejects.toMatchObject({ status: 503, message: MENSAJE_SIE_NO_DISPONIBLE_CLIENTE });
      const dato = vi.mocked(intentos.registrarFallo).mock.calls[0]?.[0];
      expect(dato).toMatchObject({ resultado: "error_sie", httpStatus: null });
      expect(dato?.mensaje).toMatch(/^fetch failed · causa: ECONNREFUSED: connect ECONNREFUSED 10\.0\.0\.1:8443 · sin respuesta tras \d+\.\d s$/);
    });

    it("sin conexion con el SIE: Facturacion ve 'No se pudo conectar con el SIE' con la causa", async () => {
      const m = mocks();
      const caida = Object.assign(new TypeError("fetch failed"), {
        cause: Object.assign(new Error("Connect Timeout Error"), { code: "UND_ERR_CONNECT_TIMEOUT" }),
      });
      vi.mocked(m.reserva.reservar).mockRejectedValue(caida);
      const { s } = conBitacora(m);
      await expect(s.solicitar("c1", ident, ADJUNTOS, REQ, { registradoPor: "admin@iimp.org.pe" })).rejects.toMatchObject({
        status: 502,
        message: "No se pudo conectar con el SIE (UND_ERR_CONNECT_TIMEOUT: Connect Timeout Error). Intenta nuevamente en unos minutos.",
      });
    });

    it("si el SIE registro pero falla el guardado local: error_posterior y el cliente ve el mensaje amable", async () => {
      const m = mocks();
      vi.mocked(m.solicitudes.guardarReservaIImp).mockRejectedValue(new Error("db caida"));
      const { s, intentos } = conBitacora(m);
      await expect(s.solicitar("c1", ident, ADJUNTOS, REQ)).rejects.toMatchObject({ status: 503 });
      expect(vi.mocked(intentos.registrarFallo).mock.calls[0]?.[0]).toMatchObject({ resultado: "error_posterior", mensaje: "db caida" });
    });
  });

  describe("completar requisitos con fallo del SIE", () => {
    function conContrato(m: ReturnType<typeof mocks>) {
      vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({ ...datosBase, iimpContrato: "0000000001", iimpCuentaCorriente: "1", requisitosFacturacion: null } as typeof datosBase);
      vi.mocked(m.reserva.agregarArchivos).mockRejectedValue(new DomainError("Error del API de archivos del IIMP (f00)", "INTERNAL", 502, { httpStatus: 500, cuerpo: { identificador: "f00" } }));
      const intentos = { registrarFallo: vi.fn(async (_d: RegistrarIntentoFacturaData) => {}) };
      const s = new SolicitarFacturaApplicationService(m.facturacion, m.solicitudes, m.auth, m.empresas, m.reserva, m.personas, m.consultaDocumento, false, intentos);
      return { s, intentos };
    }

    it("el cliente ve el mensaje amable y la bitacora guarda la operacion completar requisitos", async () => {
      const m = mocks();
      const { s, intentos } = conContrato(m);
      await expect(s.completarRequisitos("c1", ident, ADJUNTOS, { oc: true })).rejects.toMatchObject({ status: 503, message: MENSAJE_SIE_NO_DISPONIBLE_CLIENTE });
      const dato = vi.mocked(intentos.registrarFallo).mock.calls[0]?.[0];
      expect(dato).toMatchObject({ origen: "cliente", actor: ident.email, resultado: "error_sie", httpStatus: 500, identificadorSie: "f00" });
      expect(dato?.payload).toMatchObject({ operacion: OPERACIONES_INTENTO_FACTURA.COMPLETAR_REQUISITOS });
      expect(m.solicitudes.actualizarRequisitosFacturacion).not.toHaveBeenCalled();
    });

    it("Facturacion ve el error real del SIE", async () => {
      const m = mocks();
      const { s, intentos } = conContrato(m);
      await expect(s.completarRequisitosComoStaff("c1", ADJUNTOS, { oc: true })).rejects.toMatchObject({ status: 502, message: "Error del API de archivos del IIMP (f00)" });
      expect(vi.mocked(intentos.registrarFallo).mock.calls[0]?.[0]).toMatchObject({ origen: "staff" });
    });
  });

  describe("correo que viaja al SIE", () => {
    const correosEnviados = (m: ReturnType<typeof mocks>) => {
      const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
      return { contrato: input?.contactos.contrato.email, pagos: input?.contactos.pagos.email };
    };
    const conPerfil = (m: ReturnType<typeof mocks>, perfil: { email: string; notificationEmail: string | null } | null) => {
      (m.auth as unknown as { findPerfilByEmail: unknown }).findPerfilByEmail = vi.fn(async () => perfil);
    };

    it("1) el responsable de pagos de la empresa manda sobre todo lo demas", async () => {
      const m = mocks();
      vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, responsablePagosEmail: "pagos@hidrostal.com.pe" } as unknown as EmpresaEntity);
      conPerfil(m, { email: "cliente@empresa.com", notificationEmail: "notif@cliente.com" });
      await servicio(m).solicitar("c1", ident, ADJUNTOS);
      expect(correosEnviados(m)).toEqual({ contrato: "pagos@hidrostal.com.pe", pagos: "pagos@hidrostal.com.pe" });
    });

    it("2) sin responsable de pagos: correo de facturacion de la empresa (no el del paso 1 de la reserva)", async () => {
      const m = mocks();
      await servicio(m).solicitar("c1", ident, ADJUNTOS);
      expect(correosEnviados(m)).toEqual({ contrato: "facturacion@hidrostal.com.pe", pagos: "facturacion@hidrostal.com.pe" });
    });

    it("3) sin correos de facturacion: el de notificaciones que el cliente eligio en su perfil", async () => {
      const m = mocks();
      vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, emailFacturacion: null, responsablePagosEmail: null } as unknown as EmpresaEntity);
      conPerfil(m, { email: "cliente@empresa.com", notificationEmail: "notif@cliente.com" });
      await servicio(m).solicitar("c1", ident, ADJUNTOS);
      expect(correosEnviados(m)).toEqual({ contrato: "notif@cliente.com", pagos: "notif@cliente.com" });
    });

    it("3) si el cliente no eligio otro, se usa su correo de acceso", async () => {
      const m = mocks();
      vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, emailFacturacion: null } as unknown as EmpresaEntity);
      conPerfil(m, { email: "acceso@cliente.com", notificationEmail: null });
      await servicio(m).solicitar("c1", ident, ADJUNTOS);
      expect(correosEnviados(m).pagos).toBe("acceso@cliente.com");
    });

    it("sin ninguno de los tres: no se bloquea, recurre al correo de la solicitud", async () => {
      const m = mocks();
      vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, emailFacturacion: null } as unknown as EmpresaEntity);
      conPerfil(m, null);
      await servicio(m).solicitar("c1", ident, ADJUNTOS);
      expect(correosEnviados(m).pagos).toBe("cliente@empresa.com");
    });
  });

  it("pabellon con dos empresas: factura a la elegida y su correo nunca es el de la que firma el contrato", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase, email: "firma@otra.com", facturacionEmpresaId: "emp-factura", datosFacturacion: { ...snapshotFactura, email: "pagadora@empresa.com" },
    } as never);
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, emailFacturacion: null, responsablePagosEmail: null } as unknown as EmpresaEntity);
    (m.auth as unknown as { findPerfilByEmail: unknown }).findPerfilByEmail = vi.fn(async () => ({ email: "firma@otra.com", notificationEmail: null }));
    await servicio(m).solicitar("c1", ident, ADJUNTOS);
    expect(m.empresas.findById).toHaveBeenCalledWith("emp-factura");
    expect(vi.mocked(m.reserva.reservar).mock.calls[0]?.[0].contactos.pagos.email).toBe("pagadora@empresa.com");
  });

  describe("tope de stands por operacion", () => {
    const conStands = (m: ReturnType<typeof mocks>, n: number) => {
      const stands = Array.from({ length: n }, (_, i) => String(i + 1));
      vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({ ...datosBase, stands } as typeof datosBase);
    };

    it("una solicitud de 80 stands (pabellon) se envia al SIE", async () => {
      const m = mocks();
      conStands(m, 80);
      await servicio(m).solicitar("c1", ident, ADJUNTOS);
      expect(vi.mocked(m.reserva.reservar).mock.calls[0]?.[0].stands).toHaveLength(80);
    });

    it("mas de 100 stands se rechaza antes de llamar al SIE", async () => {
      const m = mocks();
      conStands(m, 101);
      await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toMatchObject({ status: 400, message: expect.stringContaining("100") });
      expect(m.reserva.reservar).not.toHaveBeenCalled();
    });
  });

  it("factura sin empresa vinculada: el snapshot alcanza", async () => {
    const m = mocks();
    vi.mocked(m.auth.findEmpresaIdDeUsuario).mockResolvedValue(null);
    const r = await servicio(m).solicitar("c1", ident, ADJUNTOS);

    expect(m.reserva.reservar).toHaveBeenCalledWith(expect.objectContaining({
      razonSocial: "HIDROSTAL S.A.",
      numDocFacturacion: "20100171814",
      dirFacturacion: "CAL. PORTADA DEL SOL 722",
    }));
    expect(r.contrato).toBe("0000000001");
  });

  it("boleta a persona natural: completa nombres/apellidos desde servicio-persona", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({ ...datosBase, datosFacturacion: snapshotBoleta } as never);
    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    expect(m.personas.buscarPorDocumento).toHaveBeenCalledWith("48570568", TIPOS_DOCUMENTO_PERSONA.DNI);
    expect(m.reserva.reservar).toHaveBeenCalledWith(expect.objectContaining({
      tipoFacturacion: "03",
      tipDocFacturacion: "1",
      numDocFacturacion: "48570568",
      apellidoPaternoFact: "HUAMANI",
      apellidoMaternoFact: "ÑAHUIN",
      nombresFact: "EDSON JORDAN",
      dirFacturacion: "MOTUPE",
    }));
    const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(input?.razonSocial).toBeUndefined();
  });

  it("boleta sin datos en el padron de personas: 400", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({ ...datosBase, datosFacturacion: snapshotBoleta } as never);
    vi.mocked(m.personas.buscarPorDocumento).mockResolvedValue(null);
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toMatchObject({ status: 400 });
  });

  it("boleta sin datos en el padron: completa desde RENIEC (respaldo)", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({ ...datosBase, datosFacturacion: snapshotBoleta } as never);
    vi.mocked(m.personas.buscarPorDocumento).mockResolvedValue(null);
    vi.mocked(m.consultaDocumento.consultarDni).mockResolvedValue({
      nombres: "ENRIQUE",
      apellidoPaterno: "VILLAFANA",
      apellidoMaterno: "IZAGUIRRE",
      nombreCompleto: "ENRIQUE VILLAFANA IZAGUIRRE",
    });
    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    expect(m.consultaDocumento.consultarDni).toHaveBeenCalledWith("48570568");
    expect(m.reserva.reservar).toHaveBeenCalledWith(expect.objectContaining({
      tipoFacturacion: "03",
      tipDocFacturacion: "1",
      numDocFacturacion: "48570568",
      apellidoPaternoFact: "VILLAFANA",
      apellidoMaternoFact: "IZAGUIRRE",
      nombresFact: "ENRIQUE",
    }));
  });

  it("comprobante ausente o invalido: 400 (no asume factura en silencio)", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, tipoComprobante: "" },
    } as never);
    vi.mocked(m.auth.findEmpresaIdDeUsuario).mockResolvedValue(null);
    vi.mocked(m.empresas.findById).mockResolvedValue(null);
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toMatchObject({ status: 400 });
  });

  it("ajusta porcentajes a enteros que suman 100 (el ultimo absorbe el redondeo)", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      planCuotas: {
        modalidad: "cuotas",
        cuotas: [
          { numero: 1, porcentaje: 33.33, monto: 1, fechaVencimiento: "2026-12-01T00:00:00.000Z" },
          { numero: 2, porcentaje: 33.33, monto: 1, fechaVencimiento: "2027-01-15T00:00:00.000Z" },
          { numero: 3, porcentaje: 33.34, monto: 1, fechaVencimiento: "2027-02-15T00:00:00.000Z" },
        ],
      },
    } as never);
    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    expect(m.reserva.reservar).toHaveBeenCalledWith(expect.objectContaining({
      cuotas: [
        { porcentaje: 33, fecha: "2026-12-01" },
        { porcentaje: 33, fecha: "2027-01-15" },
        { porcentaje: 34, fecha: "2027-02-15" },
      ],
    }));
  });

  it("no repite la reserva si ya tiene contrato IIMP", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({ ...datosBase, iimpContrato: "0000000009" } as never);
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toMatchObject({ status: 409 });
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });

  it("sin snapshot ni empresa vinculada: 400 (solicitudes viejas)", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({ ...datosBase, datosFacturacion: null } as never);
    vi.mocked(m.auth.findEmpresaIdDeUsuario).mockResolvedValue(null);
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toMatchObject({ status: 400 });
  });

  it("solicitud vieja sin snapshot: usa la empresa vinculada como respaldo", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({ ...datosBase, datosFacturacion: null } as never);
    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    expect(m.reserva.reservar).toHaveBeenCalledWith(expect.objectContaining({
      tipoFacturacion: "01",
      numDocFacturacion: "20100171814",
      razonSocial: "HIDROSTAL S.A.",
      dirFacturacion: "CAL. PORTADA DEL SOL 722",
    }));
  });

  it("propaga el 409 del IIMP (stand tomado) a Facturacion sin persistir", async () => {
    const m = mocks();
    vi.mocked(m.reserva.reservar).mockRejectedValue(Object.assign(new Error("Stands ya reservados: 01"), { status: 409 }));
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS, null, { registradoPor: "admin@iimp.org.pe" })).rejects.toMatchObject({ status: 409 });
    expect(m.solicitudes.guardarReservaIImp).not.toHaveBeenCalled();
  });

  it("al cliente, el 409 del IIMP llega como el mensaje amable (503) sin persistir", async () => {
    const m = mocks();
    vi.mocked(m.reserva.reservar).mockRejectedValue(Object.assign(new Error("Stands ya reservados: 01"), { status: 409 }));
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toMatchObject({ status: 503, message: MENSAJE_SIE_NO_DISPONIBLE_CLIENTE });
    expect(m.solicitudes.guardarReservaIImp).not.toHaveBeenCalled();
  });

  it("exige direccion fiscal en la solicitud", async () => {
    const m = mocks();
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosBase,
      datosFacturacion: { ...snapshotFactura, direccion: null },
    } as never);
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, direccionFiscal: null } as EmpresaEntity);
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS)).rejects.toMatchObject({ status: 400 });
  });

  it("usa un NumeroSolicitud determinista de la solicitud (max 30 chars)", async () => {
    const m = mocks();
    vi.mocked(m.facturacion.facturacionDeCuota).mockResolvedValue({
      id: "f1",
      solicitudId: "0f8a1b2c-3d4e-5f60-7182-93040a5b6c7d",
      cuotas: [{ id: "c1", numero: 1 }],
    } as unknown as FacturacionRow);

    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(input?.numeroSolicitud).toBe("CTRS-0f8a1b2c3d4e5f60718293040");
    expect(input?.numeroSolicitud.length).toBeLessThanOrEqual(30);
  });

  it("respuesta v2 sin comprobante: no persiste documento y el resultado lo refleja", async () => {
    const m = mocks();
    vi.mocked(m.reserva.reservar).mockResolvedValue({
      ...respuesta,
      cuotas: respuesta.cuotas.map((c) => ({ ...c, documento: null })),
    });

    const r = await servicio(m).solicitar("c1", ident, ADJUNTOS);

    expect(m.facturacion.guardarDocumentoIImp).not.toHaveBeenCalled();
    expect(r.documento).toBeNull();
  });

  it("envía la OC y la HES de la cuenta corriente", async () => {
    const m = mocks();
    await servicio(m).solicitar("c1", ident, ADJUNTOS);

    expect(m.reserva.reservar).toHaveBeenCalledWith(expect.objectContaining({
      archivos: ADJUNTOS,
    }));
  });

  it("rechaza archivos invalidos antes de llamar al IIMP (400)", async () => {
    const m = mocks();
    /* Tipo desconocido. */
    await expect(servicio(m).solicitar("c1", ident, [{ tipo: "OTRO", link: "https://x/a.pdf" }])).rejects.toMatchObject({ status: 400 });
    /* Detraccion sin numero de cuota. */
    await expect(servicio(m).solicitar("c1", ident, [ADJUNTO_OC, { tipo: "DETRACCION", link: "https://x/a.pdf" }])).rejects.toMatchObject({ status: 400 });
    /* Link que no es http(s). */
    await expect(servicio(m).solicitar("c1", ident, [{ tipo: "OC", link: "ftp://x/a.pdf" }, ADJUNTO_HES])).rejects.toMatchObject({ status: 400 });
    /* Cuota fuera del rango del plan (2 cuotas). */
    await expect(servicio(m).solicitar("c1", ident, [ADJUNTO_OC, ADJUNTO_HES, { tipo: "DIFERENCIA", cuota: 5, link: "https://x/a.pdf" }])).rejects.toMatchObject({ status: 400 });
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });

  it("normaliza links relativos /uploads a URL absoluta antes de enviarlos al IIMP", async () => {
    const m = mocks();
    await servicio(m).solicitar("c1", ident, [
      { tipo: "OC", cuota: 1, link: "/uploads/1791940172580.pdf", nombre: "OC 1" },
      ADJUNTO_HES,
    ]);

    const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(input?.archivos?.[0]?.link).toBe(`${APP_URL}/uploads/1791940172580.pdf`);
  });

  it("descarta los elementos sin link y valida el requisito con los restantes (v3)", async () => {
    const m = mocks();
    await servicio(m).solicitar("c1", ident, [{ tipo: "OC", link: "   " }, ...ADJUNTOS]);

    const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(input?.archivos).toEqual(ADJUNTOS);
  });
});

describe("SolicitarFacturaApplicationService.requisitos de facturacion", () => {
  it("permite solicitar sin OC/HES cuando el cliente declara ninguna de las anteriores", async () => {
    const m = mocks();
    await expect(servicio(m).solicitar("c1", ident, [], { ninguna: true })).resolves.toMatchObject({ numeroSolicitud: "CTRS-s1" });
    expect(m.solicitudes.guardarReservaIImp).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      requisitos: expect.objectContaining({ ninguna: true, cuota: 1 }),
    }));
  });

  it("guarda la declaracion de requisitos con la cuota de origen", async () => {
    const m = mocks();
    await servicio(m).solicitar("c1", ident, ADJUNTOS, {
      oc: true, hes: true, plataforma: true, plataformaNombre: "SAP Ariba", plataformaUrl: "https://ariba.example.com",
      valorizacion: true, otros: "Carta de conformidad",
    });
    expect(m.solicitudes.guardarReservaIImp).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      requisitos: {
        oc: true, hes: true, plataforma: true, plataformaNombre: "SAP Ariba", plataformaUrl: "https://ariba.example.com",
        valorizacion: true, otros: "Carta de conformidad", ninguna: false, descripcionFactura: null, cuota: 1,
      },
    }));
  });

  it("rechaza un enlace de plataforma que no es http(s) (400)", async () => {
    const m = mocks();
    await expect(servicio(m).solicitar("c1", ident, ADJUNTOS, { plataforma: true, plataformaUrl: "ftp://x/a" })).rejects.toMatchObject({ status: 400 });
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });
});

describe("SolicitarFacturaApplicationService.consultarVigente (API de lectura para el SIE)", () => {
  const solicitudId = "672ea54e-c291-423d-9627-1bd5ac25a303";
  const planUsd = {
    modalidad: "cuotas",
    cuotas: [
      { numero: 1, porcentaje: 20, monto: 4361.28, fechaVencimiento: "2026-12-25T00:00:00.000Z" },
      { numero: 2, porcentaje: 80, monto: 17445.12, fechaVencimiento: "2027-06-15T00:00:00.000Z" },
    ],
    moneda: "USD",
    tipoCambio: 1,
    netoLista: 18480,
    descuentoMonto: 0,
    netoDescontado: 18480,
    igv: 3326.4,
    total: 21806.4,
  };
  const datosUsd = {
    ...datosBase,
    iimpContrato: "0000000045",
    iimpCuentaCorriente: "45",
    moneda: "USD",
    tipoCambio: 1,
    tipoCambioEvento: 3.496,
    stands: ["184", "185"],
    standsPrecio: [{ codigo: "184", standCode: "184", precioUsd: 9240 }, { codigo: "185", standCode: "185", precioUsd: 9240 }],
    planCuotas: planUsd,
    datosFacturacion: { ...snapshotFactura, tipoComprobante: "boleta", tipoDocumento: "0", numeroDocumento: "84245291", razonSocial: "Portwest UC", email: "eduardo@portwest.com" },
  } as unknown as typeof datosBase;

  function conLectura(m: ReturnType<typeof mocks>) {
    (m.solicitudes as unknown as { findSolicitudIdPorNumeroIImp: unknown }).findSolicitudIdPorNumeroIImp = vi.fn(async () => solicitudId);
    (m.solicitudes as unknown as { findSolicitudIdPorContrato: unknown }).findSolicitudIdPorContrato = vi.fn(async () => solicitudId);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue(datosUsd);
    vi.mocked(m.empresas.findById).mockResolvedValue({ ...empresa, razonSocial: "Portwest UC", ruc: "84245291", tipoDocumento: "0", pais: "IE", emailFacturacion: "eduardo@portwest.com" } as unknown as EmpresaEntity);
    vi.mocked(m.personas.listarPaises).mockResolvedValue([{ codigo: 134, nombre: "IRLANDA" }]);
    return servicio(m);
  }

  it("devuelve el body de la reserva en PascalCase con la EMPRESA y los campos completos aun en USD sin descuento", async () => {
    const m = mocks();
    const r = await conLectura(m).consultarVigente({ numeroSolicitud: "CTRS-672ea54ec291423d96271bd5a" });

    expect(r.Version).toMatch(/^[0-9a-f]{16}$/);
    expect(r).toMatchObject({
      NumeroSolicitud: "CTRS-672ea54ec291423d96271bd5a",
      TipEvCod: 2,
      EvenCod: 19,
      Stands: ["184", "185"],
      Moneda: "USD",
      TipoFacturacion: "03",
      TipDocFacturacion: "0",
      NumDocFacturacion: "84245291",
      RazonSocial: "Portwest UC",
      Pais: 134,
      Modalidad: "cuotas",
    });
    expect(r.Comercial).toMatchObject({ TipoDescuento: "NINGUNO", SumaLista: "18480.00", DescuentoTotal: "0.00", BaseImponible: "18480.00", TasaIgv: "18.00", Igv: "3326.40", Total: "21806.40" });
    expect(r.StandsDetalle).toHaveLength(2);
    expect(r.StandsDetalle).toEqual(expect.arrayContaining([expect.objectContaining({ Numero: "184", PrecioLista: "9240.00", PrecioNeto: "9240.00" })]));
    const cuotas = r.Cuotas as Array<Record<string, unknown>>;
    expect(cuotas).toHaveLength(2);
    expect(cuotas[0]).toMatchObject({ Porcentaje: 20, Fecha: "2026-12-25", BaseImponible: "3696.00", Igv: "665.28", Monto: "4361.28" });
    expect(r.Contactos).toMatchObject({ Pagos: expect.objectContaining({ Email: "eduardo@portwest.com" }) });
  });

  it("stands y auspicios: devuelve auspicios, detalle de stands y la factura por concepto de la cuota ya solicitada", async () => {
    const m = mocks();
    const servicioLectura = conLectura(m);
    const planAus = {
      ...planUsd,
      netoLista: 18000,
      netoDescontado: 18000,
      igv: 3240,
      total: 21240,
      cuotas: [
        { numero: 1, porcentaje: 50, monto: 10620, fechaVencimiento: "2026-12-25T00:00:00.000Z" },
        { numero: 2, porcentaje: 50, monto: 10620, fechaVencimiento: "2027-06-15T00:00:00.000Z" },
      ],
    };
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({
      ...datosUsd,
      tipoSolicitud: "reserva_empresa_auspicio",
      standsPrecio: [{ codigo: "184", standCode: "184", precioUsd: 5000 }, { codigo: "185", standCode: "185", precioUsd: 5000 }],
      auspicios: [{ codAuspicio: 1, nombre: "Oro", tipo: "Oro", importe: 8000, moneda: "USD", importeContrato: 8000 }],
      planCuotas: planAus,
    } as unknown as typeof datosBase);
    const fac = m.facturacion as unknown as Record<string, unknown>;
    fac.findFacturacionIdPorSolicitud = vi.fn(async () => "f1");
    fac.detalle = vi.fn(async () => ({ id: "f1", cuotas: [{ id: "c1", numero: 1 }, { id: "c2", numero: 2 }] }));
    fac.divisionesDeCuota = vi.fn(async (cuotaId: string) => cuotaId === "c1"
      ? [{ id: "d1", numero: 1, concepto: "exhibicion", monto: 5900, descripcion: "Texto", estado: "pendiente_sie", lote: 1 }, { id: "d2", numero: 2, concepto: "auspicio", monto: 4720, descripcion: null, estado: "pendiente_sie", lote: 1 }]
      : []);

    const a = await servicioLectura.consultarVigente({ contrato: "0000000045" });
    const b = await servicioLectura.consultarVigente({ contrato: "0000000045" });
    expect(a).toMatchObject({ TipoEnvio: "STANDS_Y_AUSPICIOS", TipoCambio: "3.4960" });
    expect(a.Auspicios).toEqual([expect.objectContaining({ Codigo: 1, BaseImponible: "8000.00", Monto: "9440.00" })]);
    expect(a.StandsDetalle).toHaveLength(2);
    const cuotas = a.Cuotas as Array<Record<string, unknown>>;
    expect(cuotas[0]?.Conceptos).toEqual([
      expect.objectContaining({ Item: 1, Concepto: "EXHIBICION", Monto: "5900.00" }),
      expect.objectContaining({ Item: 2, Concepto: "AUSPICIO", Monto: "4720.00" }),
    ]);
    expect(cuotas[1]?.Conceptos).toBeUndefined();
    expect(a).not.toHaveProperty("Origen");
    expect(b.Version).toBe(a.Version);
  });

  it("en USD el TipoCambio es el real del evento, nunca 1", async () => {
    const m = mocks();
    const r = await conLectura(m).consultarVigente({ contrato: "0000000045" });
    expect(r.TipoCambio).toBe("3.4960");
  });

  it("en USD sin tipo de cambio en el evento: 400 explicado", async () => {
    const m = mocks();
    const servicioLectura = conLectura(m);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue({ ...datosUsd, tipoCambioEvento: null } as typeof datosBase);
    await expect(servicioLectura.consultarVigente({ contrato: "0000000045" })).rejects.toMatchObject({ status: 400 });
  });

  it("no envia ni modifica nada y no trae Archivos, Requisitos, Origen ni el documento del representante", async () => {
    const m = mocks();
    const r = await conLectura(m).consultarVigente({ contrato: "0000000045" });
    expect(m.reserva.reservar).not.toHaveBeenCalled();
    expect(m.solicitudes.guardarReservaIImp).not.toHaveBeenCalled();
    expect(r).not.toHaveProperty("Archivos");
    expect(r).not.toHaveProperty("Requisitos");
    expect(r).not.toHaveProperty("Origen");
    /* Empresa extranjera: el contacto viaja sin documento (igual que en la reserva). */
    expect(JSON.stringify(r)).not.toMatch(/P17000238|NumDocumento|TipoDocumento/);
  });

  it("Version solo cambia cuando cambian los datos vigentes", async () => {
    const m1 = mocks();
    const a = await conLectura(m1).consultarVigente({ contrato: "x" });
    const m2 = mocks();
    const b = await conLectura(m2).consultarVigente({ contrato: "x" });
    expect(a.Version).toBe(b.Version);

    const m3 = mocks();
    const servicioLectura = conLectura(m3);
    vi.mocked(m3.empresas.findById).mockResolvedValue({ ...empresa, razonSocial: "Portwest UC", ruc: "84245291", tipoDocumento: "0", pais: "IE", emailFacturacion: "otro@portwest.com" } as unknown as EmpresaEntity);
    const c = await servicioLectura.consultarVigente({ contrato: "x" });
    expect(c.Version).not.toBe(a.Version);
  });

  it("sin numeroSolicitud ni contrato: 400; solicitud inexistente: 404", async () => {
    const m = mocks();
    await expect(servicio(m).consultarVigente({})).rejects.toMatchObject({ status: 400 });

    const m2 = mocks();
    (m2.solicitudes as unknown as { findSolicitudIdPorNumeroIImp: unknown }).findSolicitudIdPorNumeroIImp = vi.fn(async () => null);
    await expect(servicio(m2).consultarVigente({ numeroSolicitud: "CTRS-nada" })).rejects.toMatchObject({ status: 404 });
  });
});

describe("SolicitarFacturaApplicationService: stands y auspicios (envio al SIE, reparto y correos en copia)", () => {
  const planAus = {
    modalidad: "cuotas",
    cuotas: [
      { numero: 1, porcentaje: 50, monto: 10620, fechaVencimiento: "2026-12-01T00:00:00.000Z" },
      { numero: 2, porcentaje: 50, monto: 10620, fechaVencimiento: "2027-01-15T00:00:00.000Z" },
    ],
    moneda: "USD",
    tipoCambio: 1,
    netoLista: 18000,
    descuentoMonto: 0,
    netoDescontado: 18000,
    igv: 3240,
    total: 21240,
  };
  const datosAus = (iimpContrato: string | null) => ({
    ...datosBase,
    iimpContrato,
    iimpCuentaCorriente: iimpContrato ? "45" : null,
    moneda: "USD",
    tipoCambio: 1,
    tipoCambioEvento: 3.496,
    tipoSolicitud: "reserva_empresa_auspicio",
    stands: ["184", "185"],
    standsPrecio: [{ codigo: "184", standCode: "184", precioUsd: 5000 }, { codigo: "185", standCode: "185", precioUsd: 5000 }],
    auspicios: [{ codAuspicio: 5, nombre: "EFECTIVO - ORO", tipo: "EFECTIVO", importe: 8000, moneda: "USD", importeContrato: 8000 }],
    planCuotas: planAus,
  }) as unknown as typeof datosBase;
  const lineasOk = [{ concepto: "exhibicion", monto: 5900 }, { concepto: "auspicio", monto: 4720 }];

  function armar(iimpContrato: string | null) {
    const m = mocks();
    const fac = m.facturacion as unknown as Record<string, unknown>;
    fac.facturacionDeCuota = vi.fn(async () => ({
      id: "f1",
      solicitudId: "s1",
      tipoSolicitud: "reserva_empresa_auspicio",
      cuotas: [
        { id: "c1", numero: 1, monto: 10620, estado: "pendiente", comprobanteFiscal: null, fechaVencimiento: "2026-12-01T00:00:00.000Z" },
        { id: "c2", numero: 2, monto: 10620, estado: "pendiente", comprobanteFiscal: null, fechaVencimiento: "2027-01-15T00:00:00.000Z" },
      ],
    }));
    fac.divisionesDeCuota = vi.fn(async () => []);
    fac.agregarDocumentosCuota = vi.fn(async () => 1);
    vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue(datosAus(iimpContrato));
    (m.reserva as unknown as Record<string, unknown>).registrarDocumentosCuota = vi.fn(async () => ({ cuota: 1, estado: "PROGRAMADA", fecha: "2026-12-01" }));
    return { m, servicio: servicio(m), fac };
  }
  const solicitar = (s: SolicitarFacturaApplicationService, lineas = lineasOk, copias: string[] = []) =>
    s.solicitar("c1", ident, [], { ninguna: true }, { registradoPor: "ventas@iimp.org.pe" }, lineas, copias);

  afterEach(() => { delete process.env.SIE_AUSPICIOS_HABILITADO; });

  it("rechaza un reparto que no es proporcional al peso de cada concepto (el SIE lo rechaza con 400)", async () => {
    const { servicio: s, m } = armar(null);
    await expect(solicitar(s, [{ concepto: "exhibicion", monto: 5000 }, { concepto: "auspicio", monto: 5620 }])).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/repartirse segun el peso/) });
    expect(m.reserva.reservar).not.toHaveBeenCalled();
  });

  it("con el envio apagado registra en la web y guarda los correos en copia en el historial", async () => {
    const { servicio: s, m } = armar(null);
    await expect(solicitar(s, lineasOk, ["sandy@iimp.org.pe"])).resolves.toMatchObject({ soloRegistrada: true });
    expect(m.solicitudes.actualizarRequisitosFacturacion).toHaveBeenCalledWith("s1", expect.objectContaining({
      historial: [expect.objectContaining({ correosCopia: ["sandy@iimp.org.pe"] })],
    }));
  });

  it("con el envio encendido y sin contrato: reserva con los conceptos de la cuota y los correos en copia", async () => {
    process.env.SIE_AUSPICIOS_HABILITADO = "true";
    const { servicio: s, m, fac } = armar(null);
    await solicitar(s, lineasOk, ["sandy@iimp.org.pe", "mabel@iimp.org.pe"]);
    const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(input?.tipoEnvio).toBe("STANDS_Y_AUSPICIOS");
    expect(input?.correosCopia).toEqual(["sandy@iimp.org.pe", "mabel@iimp.org.pe"]);
    expect(input?.cuotas[0]?.conceptos?.map((c) => [c.concepto, c.monto])).toEqual([["EXHIBICION", "5900.00"], ["AUSPICIO", "4720.00"]]);
    expect(input?.cuotas[1]?.conceptos).toBeUndefined();
    expect(fac.agregarDocumentosCuota).toHaveBeenCalledWith("c1", lineasOk, "enviado", "ventas@iimp.org.pe");
  });

  it("el texto libre es uno solo: el \"Descripcion de mi factura\" del modal va a la cuota y a la primera linea", async () => {
    process.env.SIE_AUSPICIOS_HABILITADO = "true";
    const { servicio: s, m, fac } = armar(null);
    await s.solicitar("c1", ident, [], { ninguna: true, descripcionFactura: "Auspicios PERUMIN 38" }, { registradoPor: "ventas@iimp.org.pe" }, lineasOk);
    const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
    expect(input?.cuotas[0]?.textoLibre).toBe("Auspicios PERUMIN 38");
    expect(fac.agregarDocumentosCuota).toHaveBeenCalledWith("c1", [{ ...lineasOk[0], descripcion: "Auspicios PERUMIN 38" }, lineasOk[1]], "enviado", "ventas@iimp.org.pe");
  });

  /*
   * Caso QA (03-dic-2026): 172,421.60 US$ en 3 cuotas fijadas por monto (48,500 / 48,810 / 48,810 sin IGV sobre 146,120).
   * El SIE exige Porcentaje ENTERO ("Cuotas[1].Porcentaje debe ser un entero mayor que 0"). Desde el 03-12-2026 valida
   * `RESERVA_EMPRESA_AUSPICIO` por monto (Base + Igv = Monto y sumas del contrato): el Porcentaje entero es referencial y
   * las cuotas se envian con sus importes exactos, aunque no sean un % entero del neto.
   */
  describe("plan por monto con el envio al SIE encendido (caso QA 172,421.60)", () => {
    const comunes = {
      modalidad: "personalizado",
      moneda: "USD",
      tipoCambio: 1,
      netoLista: 146120,
      descuentoMonto: 0,
      netoDescontado: 146120,
      igv: 26301.6,
      total: 172421.6,
    };
    const fechas = ["2026-12-15T00:00:00.000Z", "2027-02-15T00:00:00.000Z", "2027-04-15T00:00:00.000Z"];
    const montos = [57230, 57595.8, 57595.8];
    const planes = {
      "guardado con 8 decimales (version anterior)": {
        ...comunes,
        cuotas: [33.19189707, 33.40405146, 33.40405147].map((porcentaje, i) => ({ numero: i + 1, porcentaje, monto: montos[i]!, fechaVencimiento: fechas[i]! })),
      },
      "por monto (2 decimales referenciales)": {
        ...comunes,
        modoCuotas: "monto",
        cuotas: [33.19, 33.4, 33.41].map((porcentaje, i) => ({ numero: i + 1, porcentaje, monto: montos[i]!, montoNeto: [48500, 48810, 48810][i]!, fechaVencimiento: fechas[i]! })),
      },
    };

    /** Arma el servicio con la solicitud de QA (3 stands + 1 auspicio) y el plan indicado. */
    function armarQa(planQa: Record<string, unknown>, montosPlan: number[], iimpContrato: string | null = null) {
      process.env.SIE_AUSPICIOS_HABILITADO = "true";
      const m = mocks();
      const fac = m.facturacion as unknown as Record<string, unknown>;
      fac.facturacionDeCuota = vi.fn(async () => ({
        id: "f1",
        solicitudId: "s1",
        tipoSolicitud: "reserva_empresa_auspicio",
        cuotas: montosPlan.map((monto, i) => ({ id: `c${i + 1}`, numero: i + 1, monto, estado: "pendiente", comprobanteFiscal: null, fechaVencimiento: fechas[i] })),
      }));
      fac.divisionesDeCuota = vi.fn(async () => []);
      fac.agregarDocumentosCuota = vi.fn(async () => 1);
      const datosQa = {
        ...datosBase,
        iimpContrato,
        iimpCuentaCorriente: iimpContrato ? "45" : null,
        moneda: "USD",
        tipoCambio: 1,
        tipoCambioEvento: 3.496,
        tipoSolicitud: "reserva_empresa_auspicio",
        stands: ["E-104", "E-103", "E-102"],
        standsPrecio: ["E-104", "E-103", "E-102"].map((codigo) => ({ codigo, standCode: codigo, precioUsd: 32040 })),
        auspicios: [{ codAuspicio: 5, nombre: "M-05", tipo: "EFECTIVO", importe: 50000, moneda: "USD", importeContrato: 50000 }],
        planCuotas: planQa,
      } as unknown as typeof datosBase;
      vi.mocked(m.solicitudes.datosReservaIImp).mockResolvedValue(datosQa);
      (m.reserva as unknown as Record<string, unknown>).registrarDocumentosCuota = vi.fn(async () => ({ cuota: 1, estado: "PROGRAMADA", fecha: "2026-12-15" }));
      /* Reparto de la cuota 1 por peso de concepto: stands 96,120 y auspicio 50,000 sobre 146,120. */
      const lineas = repartirCuotaPorConcepto(montosPlan[0]!, pesosConceptosAuspicios({ plan: planQa as never, auspicios: [{ importeContrato: 50000 }] as never, cantidadStands: 3 }));
      return { m, fac, lineas };
    }

    for (const [nombre, planQa] of Object.entries(planes)) {
      it(`${nombre}: se envia al SIE con Porcentaje entero referencial (33/33/34) y los importes exactos`, async () => {
        const { m, fac, lineas } = armarQa(planQa, montos);

        const r = await solicitar(servicio(m), lineas, ["sandy@iimp.org.pe"]);

        expect(r.soloRegistrada).toBeUndefined();
        const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
        expect(input?.cuotas.map((c) => [c.porcentaje, c.baseImponible, c.igv, c.monto])).toEqual([
          [33, "48500.00", "8730.00", "57230.00"],
          [33, "48810.00", "8785.80", "57595.80"],
          [34, "48810.00", "8785.80", "57595.80"],
        ]);
        expect(input?.comercial).toMatchObject({ baseImponible: "146120.00", igv: "26301.60", total: "172421.60" });
        expect(input?.correosCopia).toEqual(["sandy@iimp.org.pe"]);
        /* La factura de la cuota queda enviada con sus lineas por concepto y el monto pactado intacto (57,230.00). */
        expect(fac.agregarDocumentosCuota).toHaveBeenCalledWith("c1", lineas, "enviado", "ventas@iimp.org.pe");
        expect(lineas.reduce((s, l) => s + Math.round(l.monto * 100), 0)).toBe(5723000);
      });
    }

    it("plan por monto que SI es un % entero del neto (33/33/34 = 48,219.60 / 48,219.60 / 49,680.80): se envia al SIE", async () => {
      const netos = [48219.6, 48219.6, 49680.8];
      const montosEnteros = [56899.13, 56899.13, 58623.34];
      const planEntero = {
        ...comunes,
        modoCuotas: "monto",
        cuotas: [33, 33, 34].map((porcentaje, i) => ({ numero: i + 1, porcentaje, monto: montosEnteros[i]!, montoNeto: netos[i]!, fechaVencimiento: fechas[i]! })),
      };
      const { m, lineas } = armarQa(planEntero, montosEnteros);

      const r = await solicitar(servicio(m), lineas);

      expect(r.soloRegistrada).toBeUndefined();
      const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
      expect(input?.cuotas.map((c) => [c.porcentaje, c.baseImponible, c.monto])).toEqual([
        [33, "48219.60", "56899.13"],
        [33, "48219.60", "56899.13"],
        [34, "49680.80", "58623.34"],
      ]);
      expect(input?.comercial).toMatchObject({ baseImponible: "146120.00", total: "172421.60" });
    });

    /* Paso 4 por porcentaje (como antes): el monto de cada cuota sale del porcentaje sobre el total con IGV. */
    const planPorPorcentaje = (porcentajes: number[]) => {
      const cuotas = planCuotasConFechas(comunes.total, porcentajes, fechas).map((c, i) => ({ ...c, numero: i + 1 }));
      return { plan: { ...comunes, cuotas }, montosPlan: cuotas.map((c) => c.monto) };
    };

    it("plan por porcentaje con decimales (33.19 / 33.40 / 33.41): se envia al SIE con Porcentaje entero 33/33/34", async () => {
      const { plan, montosPlan } = planPorPorcentaje([33.19, 33.4, 33.41]);
      const { m, fac, lineas } = armarQa(plan, montosPlan);

      const r = await solicitar(servicio(m), lineas);

      expect(r.soloRegistrada).toBeUndefined();
      const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
      expect(input?.cuotas.map((c) => c.porcentaje)).toEqual([33, 33, 34]);
      expect(input?.cuotas.map((c) => c.monto)).toEqual(montosPlan.map((monto) => monto.toFixed(2)));
      expect(fac.agregarDocumentosCuota).toHaveBeenCalledWith("c1", lineas, "enviado", "ventas@iimp.org.pe");
    });

    it("plan por porcentaje entero (33 / 33 / 34): se envia al SIE como antes", async () => {
      const { plan, montosPlan } = planPorPorcentaje([33, 33, 34]);
      const { m, lineas } = armarQa(plan, montosPlan);

      const r = await solicitar(servicio(m), lineas);

      expect(r.soloRegistrada).toBeUndefined();
      const input = vi.mocked(m.reserva.reservar).mock.calls[0]?.[0];
      expect(input?.cuotas.map((c) => [c.porcentaje, c.baseImponible])).toEqual([
        [33, "48219.60"],
        [33, "48219.60"],
        [34, "49680.80"],
      ]);
      expect(input?.comercial).toMatchObject({ baseImponible: "146120.00", total: "172421.60" });
    });

    it("con el envio apagado el motivo es el de siempre (integracion no habilitada)", async () => {
      const { m, lineas } = armarQa(planes["por monto (2 decimales referenciales)"], montos);
      delete process.env.SIE_AUSPICIOS_HABILITADO;
      await expect(solicitar(servicio(m), lineas)).resolves.toMatchObject({ soloRegistrada: true, motivoPendiente: "envio_deshabilitado" });
      expect(m.reserva.reservar).not.toHaveBeenCalled();
    });
  });

  it("con el contrato ya registrado: la factura de la cuota va por POST /stands/documentos, sin reservar de nuevo", async () => {
    process.env.SIE_AUSPICIOS_HABILITADO = "true";
    const { servicio: s, m, fac } = armar("0000000045");
    const r = await solicitar(s, lineasOk, ["sandy@iimp.org.pe"]);
    expect(m.reserva.reservar).not.toHaveBeenCalled();
    expect((m.reserva as unknown as { registrarDocumentosCuota: ReturnType<typeof vi.fn> }).registrarDocumentosCuota).toHaveBeenCalledWith(expect.objectContaining({
      cuota: 1,
      conceptos: [expect.objectContaining({ item: 1, concepto: "EXHIBICION", monto: "5900.00" }), expect.objectContaining({ item: 2, concepto: "AUSPICIO", monto: "4720.00" })],
      correosCopia: ["sandy@iimp.org.pe"],
    }));
    expect(fac.agregarDocumentosCuota).toHaveBeenCalledWith("c1", lineasOk, "enviado", "ventas@iimp.org.pe");
    expect(r).toMatchObject({ contrato: "0000000045", lote: 1 });
  });
});
