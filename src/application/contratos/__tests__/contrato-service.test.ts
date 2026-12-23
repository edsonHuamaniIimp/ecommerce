import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import PizZip from "pizzip";
import { ContratoApplicationService } from "../contrato-service";
import type { ISolicitudesRepository } from "@/domain/ports/solicitudes-repository";
import type { IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { IPlanoRepository } from "@/domain/ports/plano-repository";
import type { IGessRepository } from "@/domain/ports/gess-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { StorageAdapter } from "@/lib/server/storage";
import type { SolicitudRow, RevisionEntity, ReevaluacionEntity } from "@/domain/models/entities";
import type { EmpresaEntity } from "@/domain/models/empresa";
import { PERMISSIONS, MODOS_CUOTAS, MODOS_PAGO, TIPOS_COMPROBANTE, TIPOS_CONTRATO } from "@/lib/shared/constants";
import { calcularCuotasPorMonto, cuotasPredeterminadas } from "@/lib/shared/utils/cuotas";
import { dateUtils } from "@/lib/shared/utils/date";

const HOY = "2026-10-19";

/** Cuotas validas de una modalidad fija para la fecha congelada de los tests. */
function cuotasFijas(cantidad: 1 | 2 | 3): Array<{ porcentaje: number; fechaVencimiento: string }> {
  return (cuotasPredeterminadas(cantidad, HOY) ?? []).map((c) => ({
    porcentaje: c.porcentaje,
    fechaVencimiento: c.fecha,
  }));
}

beforeEach(() => {
  vi.spyOn(dateUtils, "todayLimaInputValue").mockReturnValue(HOY);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/*
 * Los tests asumen "sin conversor PDF" (solo DOCX). En Windows el fallback con MS Word
 * haria la conversion real (lenta y dependiente de la maquina): se fija platform linux
 * para que la deteccion de LibreOffice/Word no aplique.
 */
Object.defineProperty(process, "platform", { value: "linux", configurable: true });

vi.mock("server-only", () => ({}));
vi.mock("@/application/idioma/resolver-idioma", () => ({
  resolverIdiomaDestinatario: vi.fn().mockResolvedValue("es"),
}));
vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400) {
      super(message);
      this.name = "DomainError";
    }
  },
}));

function solicitudRow(): SolicitudRow {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    gessStandId: "g1",
    standCode: "EXT-DER-03",
    standCodes: ["EXT-DER-03"],
    tipoStand: "ESTANDAR_01",
    medidas: null,
    precio: 2000,
    empresa: null,
    email: "contacto@minera.pe",
    userId: "user-1",
    bloqueId: "EXT-DER-03",
    estado: "en_evaluacion",
    estadoSolicitud: "pendiente",
    flgActivo: true,
    documentos: [],
    imagenes: [],
    docsAdjuntosCount: 0,
    clienteDocsAdjuntosCount: 0,
    docsAdminCount: 0,
    docsAdjuntos: [],
    contratoHabilitado: true,
    updatedAt: new Date("2026-10-03T00:00:00Z"),
    revisiones: [] as RevisionEntity[],
    reevaluaciones: [] as ReevaluacionEntity[],
    revisionAsociado: null,
    revisionLegal: null,
    tieneFacturacion: false,
    tipoFacturacion: null,
    facturacionId: null,
    sgcEstadoEnvio: null,
    sgcLifecycleStatus: null,
    sgcStage: null,
    sgcSubsanacionMotivo: null,
    sgcDocumentosEnviados: false,
    sgcEnabled: false,
  } as unknown as SolicitudRow;
}

function empresaEntity(): EmpresaEntity {
  return {
    id: "emp-1",
    ruc: "20601234567",
    razonSocial: "MINERA CORDILLERA S.A.C.",
    logoUrl: null,
    nombreComercial: null,
    direccionFiscal: "Av. Los Ingenieros 245, Lima",
    telefono: null,
    emailContacto: "contacto@minera.pe",
    emailFacturacion: null,
    representanteLegalNombre: "JORGE QUISPE RAMOS",
    representanteLegalDni: "45871233",
    partidaElectronica: "11014857",
    configCuotas: null,
    tipoComprobante: TIPOS_COMPROBANTE.FACTURA,
    sitioWeb: null,
    estado: "activa",
    cuentaCreada: true,
    primerAccesoCompletado: true,
    datosValidadosEn: null,
    creadoPor: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as EmpresaEntity;
}

function build(overrides: { detalle?: Partial<SolicitudRow>; empresa?: Partial<EmpresaEntity> } = {}) {
  const detalle = { ...solicitudRow(), ...overrides.detalle } as SolicitudRow;

  const solicitudes = {
    detalle: vi.fn().mockResolvedValue(detalle),
    crearDocumentoAdjunto: vi.fn().mockResolvedValue({}),
    guardarPlanCuotas: vi.fn().mockResolvedValue(undefined),
    upsertContratoSistema: vi.fn().mockResolvedValue(undefined),
  } as unknown as ISolicitudesRepository;
  const empresa = { ...empresaEntity(), ...overrides.empresa };
  const empresas = {
    findById: vi.fn().mockResolvedValue(empresa),
    findByRuc: vi.fn().mockResolvedValue(null),
  } as unknown as IEmpresaRepository;
  const planos = {
    ubicacionDeBloque: vi.fn().mockResolvedValue({
      plano: { id: "p1", codigo: "gess", nombre: "Pabellon GESS", tipo: "simple" },
      bloque: { bloqueId: "EXT-DER-03", tipoCodigo: "S", x: 18.5, z: -9.25, rotY: 0 },
      macro: null,
    }),
    /* Sin macros: la imagen de ubicacion general se omite en los tests. */
    macrosQueContienen: vi.fn().mockResolvedValue([]),
    detalle: vi.fn().mockResolvedValue(null),
    detallePorCodigo: vi.fn().mockResolvedValue({
      tipos: [{ codigo: "S", w: 3, d: 3, h: 2.4, color: "#FFD700", flgActivo: true }],
      bloques: [{ bloqueId: "EXT-DER-03", tipoCodigo: "S", x: 18.5, z: -9.25, rotY: 0, flgActivo: true }],
    }),
  } as unknown as IPlanoRepository;
  const auth = { findEmpresaIdDeUsuario: vi.fn().mockResolvedValue("emp-1"), findPerfilByEmail: vi.fn().mockResolvedValue({ firmaUrl: null }) } as unknown as IAuthRepository;
  const gess = { findById: vi.fn() } as unknown as IGessRepository;
  const storage = {
    upload: vi.fn(async (_buf: Buffer, filename: string) => `/uploads/${filename}`),
    read: vi.fn(async () => null),
  } as unknown as StorageAdapter;

  const svc = new ContratoApplicationService(solicitudes, empresas, planos, gess, auth, storage);
  return { svc, solicitudes, storage, auth, gess, empresas };
}

function textoDocx(buffer: Buffer): string {
  const zip = new PizZip(buffer);
  const xml = zip.file("word/document.xml")?.asText() ?? "";
  return (xml.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) ?? [])
    .map((t) => t.replace(/<[^>]+>/g, ""))
    .join("");
}

describe("ContratoApplicationService.generar (RF-11)", () => {
  it("genera el DOCX con datos de empresa, stand, IGV y lo adjunta como contrato", async () => {
    const { svc, solicitudes, storage } = build();

    const resultado = await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(2),
      userSub: "user-1",
      userPermissions: [],
    });

    expect(resultado.docxUrl).toMatch(/^\/uploads\/contrato-.*\.docx$/);
    expect(storage.upload).toHaveBeenCalledTimes(1); // sin soffice en local: solo DOCX

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("MINERA CORDILLERA S.A.C.");
    expect(texto).toContain("EXT-DER-03");
    expect(texto).toContain("360.00"); // IGV 18% de 2000
    expect(texto).toContain("2,360.00"); // total con factura
    expect(texto).toContain("Modalidad 2 X:");
    expect(texto).toContain("Cuota 1: 50% del total");
    expect(texto).toContain("Cuota 2: 50% del total");
    expect(texto).toContain("15/11/2026");
    expect(texto).toContain("15/06/2027");
    expect(texto).toContain("11014857"); // partida electronica
    /* Imagen del Anexo 1 generada en el servidor (sharp) + caption con version/fecha. */
    const zip = new PizZip(buffer);
    const media = Object.keys(zip.files).filter((n) => n.startsWith("word/media/"));
    expect(media.length).toBeGreaterThanOrEqual(1);
    expect(texto).toContain("Pabellon GESS - Version 1 -");

    expect(solicitudes.crearDocumentoAdjunto).not.toHaveBeenCalled();
    expect(solicitudes.upsertContratoSistema).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
      resultado.docxUrl,
      expect.stringContaining("50% / 50%"),
    );
    expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
      expect.objectContaining({ modalidad: MODOS_PAGO.CUOTAS }),
    );
  });

  it("flujo regular: genera y regenera siempre con la plantilla estandar (sin tipo ni tipo_contrato)", async () => {
    const { svc, storage } = build();
    const entrada = {
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(2),
      userSub: "user-1",
      userPermissions: [],
    };

    await svc.generar(entrada);
    await svc.generar(entrada);

    const docx = vi.mocked(storage.upload).mock.calls.filter(([, nombre]) => String(nombre).endsWith(".docx"));
    expect(docx).toHaveLength(2);
    for (const llamada of docx) {
      const texto = textoDocx(llamada[0] as Buffer);
      expect(texto).toContain("CONTRATO DE EXHIBICIÓN");
      expect(texto).not.toContain("CONTRATO DE PARTICIPACIÓN DEL OPERADOR INTERNACIONAL");
    }
  });

  it("usa el snapshot de facturacion cuando la empresa no tiene cuenta vinculada", async () => {
    const { svc, auth, solicitudes, storage } = build({
      detalle: {
        tipo: "reserva_empresa",
        pais: "NL",
        standsDetalle: [{
          standCode: "EXT-DER-03",
          bloqueId: "EXT-DER-03",
          planoId: null,
          planoCodigo: null,
          planoNombre: null,
          precio: 2000,
          tipoStand: "Preferencial",
        }],
      },
    });
    vi.mocked(auth.findEmpresaIdDeUsuario).mockResolvedValue(null);
    (solicitudes as unknown as { datosReservaIImp: ReturnType<typeof vi.fn> }).datosReservaIImp = vi.fn(async () => ({
      datosFacturacion: {
        razonSocial: "EMBAJADA REAL DE LOS PAISES BAJOS",
        tipoDocumento: "1",
        numeroDocumento: "08223908",
        direccion: "Calle de la Embajada 123",
        contacto: "GRONDEL HUGO JOHAN FREDERIK",
        email: "hugo.grondel@minbuza.nl",
        telefono: null,
        tipoComprobante: "01",
      },
    }));

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("EMBAJADA REAL DE LOS PAISES BAJOS");
    expect(texto).toContain("08223908");
    expect(texto).toContain("GRONDEL HUGO JOHAN FREDERIK");
    expect(texto).toContain("Calle de la Embajada 123");
  });

  it("la clausula de comunicaciones usa el correo del contacto comercial de la reserva", async () => {
    const { svc, storage, solicitudes } = build();
    (solicitudes as unknown as { datosReservaIImp: ReturnType<typeof vi.fn> }).datosReservaIImp = vi.fn(async () => ({
      datosFacturacion: {
        razonSocial: "MINERA ANDINA S.A.",
        tipoDocumento: "6",
        numeroDocumento: "20123456789",
        direccion: "Av. Lima 123",
        contacto: "LUIS JARA",
        email: "comercial@minera.pe",
        telefono: null,
        tipoComprobante: "01",
      },
    }));

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
      /* Quien regenera envia sus datos sin correo: se conserva el contacto comercial de la reserva. */
      contrato: { razonSocial: "MINERA ANDINA S.A." },
    });

    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toMatch(/EL EXHIBIDOR:\s*comercial@minera\.pe/);
  });

  it("sin contacto comercial en la reserva, la clausula usa el correo de la empresa", async () => {
    const { svc, storage } = build();

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toMatch(/EL EXHIBIDOR:\s*contacto@minera\.pe/);
  });

  it("prioriza al representante legal de la empresa sobre el contacto de facturacion", async () => {
    const { svc, storage, solicitudes } = build({
      empresa: {
        representanteLegalNombre: "PABLO ANTONIO LIRA DE LAS CASAS",
        representanteLegalDni: "09151975",
        partidaElectronica: "00344710",
      },
    });
    (solicitudes as unknown as { datosReservaIImp: ReturnType<typeof vi.fn> }).datosReservaIImp = vi.fn(async () => ({
      datosFacturacion: {
        razonSocial: "REPRESENTACIONES PERUVIAN TRADING S.A.",
        tipoDocumento: "6",
        numeroDocumento: "20107481436",
        direccion: "CAL. LOS JILGUEROS NRO 108 URB. LIMATAMBO",
        contacto: "BORIS SOTO REATEGUI",
        email: "plira@rptsa.com.pe",
        telefono: null,
        tipoComprobante: "factura",
      },
    }));

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("PABLO ANTONIO LIRA DE LAS CASAS");
    expect(texto).not.toContain("BORIS SOTO REATEGUI");
    expect(texto).toContain("09151975");
  });

  it("recupera la empresa por RUC cuando el correo de la reserva no está vinculado", async () => {
    const { svc, auth, solicitudes, storage, empresas } = build({
      detalle: {
        tipo: "reserva_empresa",
        email: "hugo.grondel@minbuza.nl",
        pais: "NL",
        standsDetalle: [{
          standCode: "211",
          bloqueId: "211",
          planoId: null,
          planoCodigo: null,
          planoNombre: null,
          precio: 2000,
          tipoStand: "Preferencial",
        }],
      },
    });
    vi.mocked(auth.findEmpresaIdDeUsuario).mockResolvedValue(null);
    vi.mocked(empresas.findByRuc).mockResolvedValue({
      ...empresaEntity(),
      ruc: "20461180494",
      razonSocial: "EMBAJADA REAL DE LOS PAISES BAJOS",
      representanteLegalNombre: "GRONDEL HUGO JOHAN FREDERIK",
      representanteLegalTipoDocumento: "4",
      representanteLegalDni: "06422025",
    } as never);
    (solicitudes as unknown as { datosReservaIImp: ReturnType<typeof vi.fn> }).datosReservaIImp = vi.fn(async () => ({
      datosFacturacion: {
        razonSocial: "EMBAJADA REAL DE LOS PAISES BAJOS",
        tipoDocumento: "6",
        numeroDocumento: "20461180494",
        direccion: "Av. Jose A. Larco 1301",
        contacto: "GRONDEL HUGO JOHAN FREDERIK",
        email: "hugo.grondel@minbuza.nl",
        telefono: null,
        tipoComprobante: "factura",
      },
    }));

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    expect(empresas.findByRuc).toHaveBeenCalledWith("20461180494");
    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("Carné de Extranjería N° 06422025");
  });

  it("agrega IGV 18% siempre (tambien en boleta) y con pago completo marca la Modalidad 1", async () => {
    const { svc, storage } = build();

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("Modalidad 1 X:");
    expect(texto).toContain("Cuota 1: 100% del total");
    expect(texto).toContain("15/11/2026");
    expect(texto).toContain("360.00");
  });

  it("usa la plantilla oficial del Operador Internacional para reserva_empresa", async () => {
    const { svc, storage } = build({
      detalle: {
        tipo: "reserva_empresa",
        pais: "CH",
        tipoStand: "Preferencial",
        standsDetalle: [{
          standCode: "EXT-DER-03",
          bloqueId: "EXT-DER-03",
          planoId: null,
          planoCodigo: null,
          planoNombre: null,
          precio: 2000,
          tipoStand: "Preferencial",
        }],
      },
    });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(3),
      userSub: "user-1",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("OPERADOR INTERNACIONAL");
    expect(texto).toContain("Suiza");
    expect(texto).toContain("2,360.00");
    expect(texto).toContain("9 m²");
    expect(texto).toContain("1 stands Preferencial");
    expect(texto).toContain("40% del costo total");
    expect(texto).toContain("30% del costo total");
    expect(texto).not.toContain("33% del costo total");
    expect(texto).toContain("Detalle económico por stand");
    expect(texto).toContain("2,000.00");
    expect(texto).toContain("2,360.00");
    expect(texto).toContain("JORGE QUISPE RAMOS");
    expect(texto).toContain("MINERA CORDILLERA S.A.C.");
    expect(texto).not.toContain("XX m²");
    expect(texto).not.toContain("XXXXXXXXX");
    expect(texto).not.toContain("ANEXO 3-A");
    expect(texto).not.toContain("DECLARACIÓN DE CUMPLIMIENTO DEL EXHIBIDOR");
  });

  it("respeta la plantilla estandar persistida en una reserva_empresa y la mantiene al regenerar", async () => {
    const { svc, storage } = build({
      detalle: {
        tipo: "reserva_empresa",
        tipoContrato: TIPOS_CONTRATO.ESTANDAR,
        pais: "CH",
        tipoStand: "Preferencial",
        standsDetalle: [{
          standCode: "EXT-DER-03",
          bloqueId: "EXT-DER-03",
          planoId: null,
          planoCodigo: null,
          planoNombre: null,
          precio: 2000,
          tipoStand: "Preferencial",
        }],
      },
    });
    const entrada = {
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(3),
      userSub: "user-1",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    };

    await svc.generar(entrada);
    /* Regenerar sin enviar el tipo: se vuelve a leer de la solicitud. */
    await svc.generar(entrada);

    for (const llamada of vi.mocked(storage.upload).mock.calls.filter(([, nombre]) => String(nombre).endsWith(".docx"))) {
      const texto = textoDocx(llamada[0] as Buffer);
      expect(texto).toContain("CONTRATO DE EXHIBICIÓN");
      expect(texto).not.toContain("CONTRATO DE PARTICIPACIÓN DEL OPERADOR INTERNACIONAL");
      expect(texto).not.toContain("Detalle económico por stand");
    }
  });

  it("genera el contrato P38 en soles con simbolo y cuentas PEN", async () => {
    const { svc, storage } = build({
      detalle: {
        tipo: "reserva_empresa",
        pais: "CH",
        moneda: "PEN",
        tipoCambio: 3.75,
        tipoStand: "Preferencial",
        standsDetalle: [{
          standCode: "EXT-DER-03",
          bloqueId: "EXT-DER-03",
          planoId: null,
          planoCodigo: null,
          planoNombre: null,
          precio: 2000,
          tipoStand: "Preferencial",
        }],
      },
    });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "user-1",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("S/ 8,850.00");
    expect(texto).toContain("S/ 7,500.00");
    expect(texto).not.toContain("Neto): US$");
    expect(texto).not.toContain("IGV (18%): US$");
    expect(texto).not.toContain("Total a Pagar): US$");
    expect(texto).toContain("Cuenta Corriente -S/");
    expect(texto).toContain("191-2654259-0-95");
    expect(texto).toContain("002-191-002654259095-50");
    expect(texto).toContain("Cuenta: Cuenta Corriente soles");
    expect(texto).toContain("000-00372668");
    expect(texto).not.toContain("191-2654294-1-59");
  });

  it("genera el cronograma P38 con cuotas configurables, no solo tres", async () => {
    const { svc, storage } = build({
      detalle: {
        tipo: "reserva_empresa",
        pais: "CH",
        tipoStand: "Preferencial",
        standsDetalle: [{
          standCode: "EXT-DER-03",
          bloqueId: "EXT-DER-03",
          planoId: null,
          planoCodigo: null,
          planoNombre: null,
          precio: 2000,
          tipoStand: "Preferencial",
        }],
      },
    });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: [
        { porcentaje: 25, fechaVencimiento: "2026-11-20" },
        { porcentaje: 25, fechaVencimiento: "2026-12-20" },
        { porcentaje: 25, fechaVencimiento: "2027-01-20" },
        { porcentaje: 25, fechaVencimiento: "2027-04-30" },
      ],
      userSub: "user-1",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("correspondiente a su cuota 1.");
    expect(texto).toContain("correspondiente a su cuota 4.");
    expect(texto).toContain("30/04/2027");
    expect(texto).not.toContain("correspondiente a su cuota 5.");
  });

  it("usa el tipo de documento real del representante legal en la plantilla", async () => {
    const { svc, storage } = build({
      detalle: {
        tipo: "reserva_empresa",
        pais: "NL",
        standsDetalle: [{
          standCode: "EXT-DER-03",
          bloqueId: "EXT-DER-03",
          planoId: null,
          planoCodigo: null,
          planoNombre: null,
          precio: 2000,
          tipoStand: "Preferencial",
        }],
      },
      empresa: {
        representanteLegalNombre: "GRONDEL HUGO JOHAN FREDERIK",
        representanteLegalTipoDocumento: "4",
        representanteLegalDni: "06422025",
      },
    });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "user-1",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("GRONDEL HUGO JOHAN FREDERIK");
    expect(texto).toContain("Carné de Extranjería N° 06422025");
  });

  it("con la modalidad de tres cuotas marca la Modalidad 3 e imprime el cronograma 40/30/30", async () => {
    const { svc, storage } = build();

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(3),
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("Modalidad 3 X:");
    expect(texto).toContain("Cuota 1: 40% del total");
    expect(texto).toContain("Cuota 3: 30% del total");
  });

  it("usa la Modalidad 4 con el cronograma configurado por el administrador", async () => {
    const configCuotas = {
      maxCuotas: 3,
      fechas: ["2026-11-15", "2027-02-15", "2027-06-15"],
      porcentajes: [50, 25, 25],
    };
    const { svc, storage, solicitudes } = build({ empresa: { configCuotas } });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: [
        { porcentaje: 50, fechaVencimiento: "2026-11-15" },
        { porcentaje: 25, fechaVencimiento: "2027-02-15" },
        { porcentaje: 25, fechaVencimiento: "2027-06-15" },
      ],
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("Modalidad 4 X:");
    expect(texto).toContain("Cuota 1: 50% del total");
    expect(texto).toContain("Cuota 2: 25% del total");
    expect(texto).toContain("15/02/2027");
    expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
      expect.objectContaining({ modalidad: MODOS_PAGO.PERSONALIZADO }),
    );
  });

  it("rechaza porcentajes distintos a los fijados por el administrador", async () => {
    const { svc, storage } = build({
      empresa: {
        configCuotas: {
          maxCuotas: 2,
          fechas: ["2026-11-20", "2027-06-15"],
          porcentajes: [60, 40],
        },
      },
    });

    await expect(
      svc.generar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        cuotas: [
          { porcentaje: 50, fechaVencimiento: "2026-11-20" },
          { porcentaje: 50, fechaVencimiento: "2027-06-15" },
        ],
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("acepta N cuotas en el cronograma personalizado (ejemplo: 4)", async () => {
    const fechas = ["2026-11-15", "2027-01-15", "2027-03-15", "2027-06-15"];
    const { svc, storage } = build({ empresa: { configCuotas: { maxCuotas: 4, fechas } } });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: fechas.map((fechaVencimiento) => ({ porcentaje: 25, fechaVencimiento })),
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("Modalidad 4 X:");
    expect(texto).toContain("Cuota 4: 25% del total");
    expect(texto).toContain("15/06/2027");
  });

  it("resuelve la configuracion desde el correo de sesion cuando el contacto es distinto", async () => {
    const fechas = ["2026-11-20", "2026-11-27", "2026-12-18", "2027-04-30"];
    const { svc, storage, auth } = build({
      detalle: { email: "contacto-distinto@empresa.pe" },
      empresa: { configCuotas: { maxCuotas: 4, fechas } },
    });
    vi.mocked(auth.findEmpresaIdDeUsuario).mockImplementation(async (email) =>
      email === "sesion@yura.pe" ? "emp-1" : null,
    );

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: fechas.map((fechaVencimiento) => ({ porcentaje: 25, fechaVencimiento })),
      userEmail: "sesion@yura.pe",
      userSub: "user-1",
      userPermissions: [],
    });

    expect(storage.upload).toHaveBeenCalled();
    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("Modalidad 4 X:");
    expect(texto).toContain("Cuota 4: 25% del total");
  });

  it("rechaza un plan distinto al cronograma configurado para la empresa", async () => {
    const { svc, storage } = build({
      empresa: { configCuotas: { maxCuotas: 2, fechas: ["2026-11-20", "2027-06-15"] } },
    });

    await expect(
      svc.generar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        cuotas: cuotasFijas(2),
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("regenera un contrato personalizado desde el snapshot y conserva la Modalidad 4", async () => {
    const plan = {
      modalidad: MODOS_PAGO.PERSONALIZADO,
      cuotas: [
        { numero: 1, porcentaje: 40, monto: 944, fechaVencimiento: "2026-11-15" },
        { numero: 2, porcentaje: 30, monto: 708, fechaVencimiento: "2027-02-15" },
        { numero: 3, porcentaje: 30, monto: 708, fechaVencimiento: "2027-06-15" },
      ],
    };
    const { svc, storage } = build({
      detalle: { planCuotas: plan } as never,
      empresa: { configCuotas: { maxCuotas: 3, fechas: ["2026-11-15", "2027-02-15", "2027-06-15"] } },
    });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("Modalidad 4 X:");
    expect(texto).toContain("Cuota 1: 40% del total");
    expect(texto).toContain("15/06/2027");
  });

  it("Anexo 1: cada modulo lleva el tipo de SU stand, no el del primer stand (tipos mezclados)", async () => {
    const stand = (standCode: string, tipoStand: string, precio: number, area: number) => ({
      standCode, bloqueId: `BLOQUE-${standCode}`, planoId: null, planoCodigo: null, planoNombre: null, precio, tipoStand, area,
    });
    const { svc, storage } = build({
      detalle: {
        gessStandId: null,
        /* El repositorio llena el tipo de la solicitud con el del PRIMER stand (aqui el 26). */
        tipoStand: "ESQUINERO 16MT2",
        precio: 29880,
        standCodes: ["26", "27", "25"],
        standsDetalle: [
          stand("26", "ESQUINERO 16MT2", 15000, 16),
          stand("27", "ESTÁNDAR 6MT2", 7440, 6),
          stand("25", "ESTÁNDAR 6MT2", 7440, 6),
        ],
      },
    });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "user-1",
      userPermissions: [],
    });

    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto.match(/ESQUINERO 16MT2/g) ?? []).toHaveLength(1);
    expect(texto.match(/ESTÁNDAR 6MT2/g) ?? []).toHaveLength(2);
    /* Metraje = area comercial; frente y fondo = bloque del plano 3D (mock 3 x 3). */
    expect(texto).toContain("ESQUINERO 16MT21633");
    expect(texto).toContain("ESTÁNDAR 6MT2633");
    expect(texto).toContain("35,258.40"); // 29,880 + IGV 18%
  });

  it("Anexo 1: sin area comercial el metraje cae al calculo del plano 3D (frente x fondo)", async () => {
    const { svc, storage } = build({
      detalle: {
        standsDetalle: [{
          standCode: "EXT-DER-03", bloqueId: "EXT-DER-03", planoId: null, planoCodigo: null, planoNombre: null,
          precio: 2000, tipoStand: "Preferencial", area: null,
        }],
      },
    });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "user-1",
      userPermissions: [],
    });

    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("Preferencial933"); // 3 x 3 del bloque del mock
  });

  it("permite al admin editar el descuento individual por stand y persiste el snapshot", async () => {
    const { svc, solicitudes } = build({
      detalle: {
        tipo: "reserva_empresa",
        precio: 1000,
        standsDetalle: [{
          standCode: "A-1",
          bloqueId: "A-1",
          planoId: null,
          planoCodigo: null,
          planoNombre: null,
          precio: 1000,
          tipoStand: "Estandar",
        }],
      },
    });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      descuentosPorStand: [{ standCode: "A-1", tipo: "porcentaje", valor: 10 }],
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
      expect.objectContaining({
        descuentoTipo: "por_stand",
        descuentoMonto: 100,
        netoDescontado: 900,
        total: 1062,
        descuentosPorStand: [
          expect.objectContaining({ standCode: "A-1", tipo: "porcentaje", valor: 10, neto: 900 }),
        ],
      }),
    );
  });

  it("rechaza a un usuario ajeno sin permisos", async () => {
    const { svc, storage } = build();

    await expect(
      svc.generar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        cuotas: cuotasFijas(1),
        userSub: "intruso",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("un admin puede generar el contrato de una solicitud ajena", async () => {
    const { svc, storage } = build();

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    expect(storage.upload).toHaveBeenCalledTimes(1);
  });

  /* ---------------- Robustez del flujo de dinero (RF-10/11) ---------------- */

  it("rechaza generar si el stand no tiene precio configurado", async () => {
    const { svc, storage } = build({ detalle: { precio: 0 } });

    await expect(
      svc.generar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        cuotas: cuotasFijas(1),
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("rechaza configuraciones con cuotas que redondean a menos del minimo", async () => {
    const { svc, storage } = build({ detalle: { precio: 0.02 } });

    await expect(
      svc.generar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        cuotas: [{ porcentaje: 33.33, fechaVencimiento: "2099-01-01" }, { porcentaje: 33.33, fechaVencimiento: "2099-02-01" }, { porcentaje: 33.34, fechaVencimiento: "2099-03-01" }],
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("defiende en el servicio una configuracion de cuotas invalida", async () => {
    const { svc } = build();

    await expect(
      svc.generar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        cuotas: [{ porcentaje: 50, fechaVencimiento: "2099-01-01" }, { porcentaje: 40, fechaVencimiento: "2099-02-01" }],
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("regenera el contrato usando el plan persistido cuando no se envian cuotas", async () => {
    const plan = {
      modalidad: MODOS_PAGO.PERSONALIZADO,
      cuotas: [
        { numero: 1, porcentaje: 25, monto: 590, fechaVencimiento: "2026-11-02" },
        { numero: 2, porcentaje: 35, monto: 826, fechaVencimiento: "2026-12-17" },
        { numero: 3, porcentaje: 40, monto: 944, fechaVencimiento: "2027-01-31" },
      ],
    };
    const { svc, solicitudes, storage } = build({ detalle: { planCuotas: plan } });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: undefined as unknown as Array<{ porcentaje: number; fechaVencimiento: string }>,
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    expect(textoDocx(buffer)).toContain("Modalidad 4 X:");
    expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
      expect.objectContaining({ modalidad: MODOS_PAGO.PERSONALIZADO }),
    );
  });

  it("bloquea al cliente regenerar cuando la solicitud ya avanzo", async () => {
    const { svc, storage } = build({ detalle: { estadoSolicitud: "en_proceso" } });

    await expect(
      svc.generar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        cuotas: cuotasFijas(1),
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("el admin si puede regenerar una solicitud avanzada", async () => {
    const { svc, storage } = build({ detalle: { estadoSolicitud: "en_proceso" } });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(2),
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    expect(storage.upload).toHaveBeenCalledTimes(1);
  });

  it("persiste el plan con las fechas fijas de la modalidad elegida", async () => {
    const { svc, solicitudes } = build();
    const cuotas = cuotasFijas(2);

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas,
      userSub: "user-1",
      userPermissions: [],
    });

    expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
      expect.objectContaining({
        cuotas: [
          expect.objectContaining({ numero: 1, porcentaje: 50, fechaVencimiento: cuotas[0]?.fechaVencimiento }),
          expect.objectContaining({ numero: 2, porcentaje: 50, fechaVencimiento: cuotas[1]?.fechaVencimiento }),
        ],
      }),
    );
  });

  it("rechaza fechas pasadas o desordenadas (defensa en el servicio)", async () => {
    const { svc, storage } = build();

    await expect(
      svc.generar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        cuotas: [{ porcentaje: 50, fechaVencimiento: "2020-01-01" }, { porcentaje: 50, fechaVencimiento: "2099-01-01" }],
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      svc.generar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        cuotas: [{ porcentaje: 50, fechaVencimiento: "2099-02-01" }, { porcentaje: 50, fechaVencimiento: "2099-01-01" }],
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 400 });

    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("genera el DOCX en ingles cuando el cliente tiene el idioma en (F3)", async () => {
    const { svc, storage } = build();

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      idioma: "en",
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("EXHIBITION CONTRACT");
    expect(texto).not.toContain("CONTRATO DE EXHIBICIÓN");
  });

  it("usa la plantilla en espanol por defecto cuando no se envia idioma", async () => {
    const { svc, storage } = build();

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    expect(textoDocx(buffer)).toContain("CONTRATO DE EXHIBICIÓN");
  });

  it("rechaza firmar digitalmente si el perfil no tiene firma (RF-12)", async () => {
    const { svc } = build();

    await expect(
      svc.firmar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("firma con la imagen del perfil y devuelve el contrato firmado (RF-12)", async () => {
    const PNG_1PX = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const { svc, storage, auth } = build({
      detalle: {
        planCuotas: {
          modalidad: "personalizado",
          cuotas: [{ numero: 1, porcentaje: 100, monto: 2360, fechaVencimiento: "2099-01-01" }],
        },
      } as never,
    });
    vi.mocked(auth.findPerfilByEmail).mockResolvedValue({ firmaUrl: "https://cdn.test/firma.png" } as never);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => PNG_1PX }));

    const firmado = await svc.firmar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      userSub: "user-1",
      userPermissions: [],
    });

    expect(firmado.docxUrl).toContain(".docx");
    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const zip = new PizZip(buffer);
    const media = Object.keys(zip.files).filter((f) => f.startsWith("word/media/"));
    expect(media.length).toBeGreaterThanOrEqual(2);
    /* Tres columnas de firma: IIMP, exhibidor principal y adicional. */
    const xml = zip.file("word/document.xml")?.asText() ?? "";
    expect(xml).toContain("<w:tbl>");
    expect(xml).toContain('w:w="3000"');
    expect(xml).toContain('w:w="3200"');
    const docPrIds = [...xml.matchAll(/<wp:docPr\b[^>]*id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(docPrIds).size).toBe(docPrIds.length);
    /*
     * El Anexo 4 (Reglamento) trae imagenes ancladas propias del IIMP: la firma no debe
     * AGREGAR imagenes flotantes, por eso se compara el conteo contra la plantilla.
     */
    const plantilla = fs.readFileSync(path.join(process.cwd(), "plantillas", "contrato-perumin38-tags.docx"));
    const xmlPlantilla = new PizZip(plantilla).file("word/document.xml")?.asText() ?? "";
    const contarAnclas = (texto: string) => (texto.match(/<wp:anchor/g) ?? []).length;
    expect(contarAnclas(xml)).toBe(contarAnclas(xmlPlantilla));
    vi.unstubAllGlobals();
  });

  it("firma con la imagen de cada representante adicional", async () => {
    const PNG_1PX = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const { svc, storage, auth } = build({
      detalle: {
        planCuotas: {
          modalidad: "personalizado",
          cuotas: [{ numero: 1, porcentaje: 100, monto: 2360, fechaVencimiento: "2099-01-01" }],
        },
      } as never,
      empresa: {
        representantesAdicionales: [{
          id: "rep-1",
          nombre: "ANA PEREZ",
          tipoDocumento: "1",
          documento: "45871233",
          correo: "ana@empresa.pe",
          celular: "+51999888777",
          direccion: "Av. Arequipa 1250",
          firmaUrl: "https://cdn.test/firma-ana.png",
          orden: 0,
        }],
      } as never,
    });
    vi.mocked(auth.findPerfilByEmail).mockResolvedValue({ firmaUrl: "https://cdn.test/firma.png" } as never);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => PNG_1PX }));

    await svc.firmar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("ANA PEREZ");
    expect(texto).toContain("EL EXHIBIDOR");
    expect(texto).not.toContain("Representante legal adicional");
    const media = Object.keys(new PizZip(buffer).files).filter((f) => f.startsWith("word/media/"));
    expect(media.length).toBeGreaterThanOrEqual(3);
    vi.unstubAllGlobals();
  });

  it("bloquea la firma si falta la firma de un representante adicional", async () => {
    const { svc, auth } = build({
      empresa: {
        representantesAdicionales: [{
          id: "rep-1",
          nombre: "ANA PEREZ",
          tipoDocumento: "1",
          documento: "45871233",
          correo: "ana@empresa.pe",
          celular: "+51999888777",
          direccion: "Av. Arequipa 1250",
          firmaUrl: null,
          orden: 0,
        }],
      } as never,
    });
    vi.mocked(auth.findPerfilByEmail).mockResolvedValue({ firmaUrl: "https://cdn.test/firma.png" } as never);

    await expect(svc.firmar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      userSub: "user-1",
      userPermissions: [],
    })).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("ANA PEREZ"),
    });
  });

  it("firma digitalmente un contrato con 4 cuotas persistidas sin revalidar contra el maximo estandar", async () => {
    const PNG_1PX = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const fechas = ["2026-11-20", "2026-11-27", "2026-12-18", "2027-04-30"];
    const { svc, storage, auth } = build({
      detalle: {
        planCuotas: {
          modalidad: MODOS_PAGO.PERSONALIZADO,
          cuotas: fechas.map((fechaVencimiento, i) => ({
            numero: i + 1,
            porcentaje: 25,
            monto: 590,
            fechaVencimiento,
          })),
        },
      } as never,
      empresa: { configCuotas: { maxCuotas: 4, fechas } },
    });
    vi.mocked(auth.findPerfilByEmail).mockResolvedValue({ firmaUrl: "https://cdn.test/firma.png" } as never);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => PNG_1PX }));

    const firmado = await svc.firmar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      userSub: "user-1",
      userPermissions: [],
    });

    expect(firmado.docxUrl).toContain(".docx");
    expect(storage.upload).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("permite firmar digitalmente cuando la solicitud esta observada", async () => {
    const PNG_1PX = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const { svc, storage, auth, solicitudes } = build({
      detalle: {
        estadoSolicitud: "observado",
        planCuotas: {
          modalidad: "personalizado",
          cuotas: [{ numero: 1, porcentaje: 100, monto: 2360, fechaVencimiento: "2099-01-01" }],
        },
      } as never,
    });
    vi.mocked(auth.findPerfilByEmail).mockResolvedValue({ firmaUrl: "https://cdn.test/firma.png" } as never);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => PNG_1PX }));

    const firmado = await svc.firmar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      userSub: "user-1",
      userPermissions: [],
    });

    expect(firmado.docxUrl).toContain(".docx");
    expect(storage.upload).toHaveBeenCalled();
    /* La firma no debe sobrescribir la version corregida del admin. */
    expect(solicitudes.upsertContratoSistema).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("no permite firmar digitalmente si el contrato corregido fue subido como archivo", async () => {
    const { svc } = build({
      detalle: {
        estadoSolicitud: "observado",
        docsAdjuntos: [{
          id: "contrato-1",
          url: "/uploads/contrato.pdf",
          nombre: "contrato.pdf",
          userId: null,
          uploadedBy: "admin@iimp.org.pe",
          categoria: "contrato",
          requisito: null,
          origen: "personalizado",
          estado: "activo",
          createdAt: new Date("2026-10-19T00:00:00Z"),
        }],
      } as never,
    });

    await expect(
      svc.firmar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("subido como archivo"),
    });
  });

  it("no permite firmar digitalmente si ya existe una firma manual vigente", async () => {
    const { svc } = build({
      detalle: {
        estadoSolicitud: "observado",
        docsAdjuntos: [
          {
            id: "contrato-1",
            url: "/uploads/contrato.pdf",
            nombre: "contrato.pdf",
            userId: null,
            uploadedBy: "sistema",
            categoria: "contrato",
            requisito: null,
            origen: "generado",
            estado: "activo",
            createdAt: new Date("2026-10-19T00:00:00Z"),
          },
          {
            id: "firmado-1",
            url: "/uploads/firmado.pdf",
            nombre: "firmado.pdf",
            userId: "user-1",
            uploadedBy: "user-1",
            categoria: "contrato_firmado",
            requisito: null,
            origen: null,
            estado: "activo",
            createdAt: new Date("2026-10-19T01:00:00Z"),
          },
        ],
      } as never,
    });

    await expect(
      svc.firmar({
        solicitudId: "11111111-1111-4111-8111-111111111111",
        userSub: "user-1",
        userPermissions: [],
      }),
    ).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("firmado vigente"),
    });
  });

  it("las plantillas de contrato no conservan restos del formulario de montos (S/. y guiones bajos)", () => {
    for (const archivo of ["contrato-perumin38-tags.docx", "contrato-perumin38-tags-en.docx"]) {
      const plantilla = fs.readFileSync(path.join(process.cwd(), "plantillas", archivo));
      const xml = new PizZip(plantilla).file("word/document.xml")?.asText() ?? "";
      expect(xml).not.toContain("S/.");
      expect(xml).not.toMatch(/\{[a-z_]+\}_/);
      expect(xml).not.toMatch(/_ *\{[a-z_]+\}/);
      expect(xml).not.toMatch(/US\$\s*\/\s*\{/);
    }
  });

  it("la clausula de comunicaciones del contrato regular completa el correo del exhibidor", () => {
    const etiquetas: Record<string, string> = {
      "contrato-perumin38-tags.docx": "EL EXHIBIDOR:",
      "contrato-perumin38-tags-en.docx": "THE EXHIBITOR:",
    };
    for (const [archivo, etiqueta] of Object.entries(etiquetas)) {
      const plantilla = fs.readFileSync(path.join(process.cwd(), "plantillas", archivo));
      const xml = new PizZip(plantilla).file("word/document.xml")?.asText() ?? "";
      const texto = xml.split("</w:p>").join("\n").replace(/<[^>]+>/g, "");
      const despuesDelIimp = texto.slice(texto.indexOf("extemin@iimp.org.pe"));
      expect(despuesDelIimp).toMatch(new RegExp(`${etiqueta.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{correo_participante\\}`));
    }
  });

  it("genera el borrador SIN crear ni persistir la solicitud (wizard, paso Contrato)", async () => {
    const { svc, solicitudes, storage, gess } = build();
    vi.mocked(gess.findById).mockResolvedValue({
      id: "g1",
      eventoId: "ev-1",
      standApiId: "EXT-DER-03",
      standCode: "EXT-DER-03",
      tipoStand: "ESTANDAR_01",
      medidas: null,
      estado: "disponible",
      empresa: null,
      bloqueId: "EXT-DER-03",
    } as never);

    const out = await svc.generarBorrador({
      standIds: ["g1"],
      cuotas: cuotasFijas(1),
      email: "contacto@minera.pe",
    });

    expect(out.docxUrl).toContain(".docx");
    expect(storage.upload).toHaveBeenCalled();
    expect(solicitudes.upsertContratoSistema).not.toHaveBeenCalled();
    expect(solicitudes.guardarPlanCuotas).not.toHaveBeenCalled();
  });

  it("firmarBorrador exige firma cargada en el perfil", async () => {
    const { svc } = build();

    await expect(
      svc.firmarBorrador({
        standIds: ["g1"],
        cuotas: cuotasFijas(1),
        email: "contacto@minera.pe",
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("incluye representantes adicionales en el contrato", async () => {
    const { svc, storage, gess } = build({
      empresa: {
        representantesAdicionales: [
          {
            id: "rep-1",
            nombre: "ANA PEREZ",
            tipoDocumento: "1",
            documento: "45871233",
            correo: "ana@empresa.pe",
            celular: "+51999888777",
            direccion: "Av. Arequipa 1250",
            orden: 0,
          },
          {
            id: "rep-2",
            nombre: "LUIS GOMEZ",
            tipoDocumento: "1",
            documento: "45871234",
            correo: "luis@empresa.pe",
            celular: "+51999888778",
            direccion: "Av. Arequipa 1250",
            orden: 1,
          },
        ],
      } as never,
    });
    vi.mocked(gess.findById).mockResolvedValue({
      id: "g1",
      eventoId: "ev-1",
      standApiId: "EXT-DER-03",
      standCode: "EXT-DER-03",
      tipoStand: "ESTANDAR_01",
      medidas: null,
      estado: "disponible",
      empresa: null,
      bloqueId: "EXT-DER-03",
    } as never);

    await svc.generarBorrador({
      standIds: ["g1"],
      cuotas: cuotasFijas(1),
      email: "contacto@minera.pe",
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("debidamente representada por");
    expect(texto).toContain("ANA PEREZ");
    expect(texto).toContain("45871233");
    expect(texto).toContain("y LUIS GOMEZ");
    expect(texto).toContain("45871234");
    expect(texto).not.toContain("comparecen y firman como representantes legales");
    expect(texto).toContain("Lima,");
  });
  it("genera el borrador con 4 cuotas configuradas por la empresa (caso YURA)", async () => {
    const fechas = ["2026-11-20", "2026-11-27", "2026-12-18", "2027-04-30"];
    const { svc, storage, gess } = build({
      empresa: { configCuotas: { maxCuotas: 4, fechas } },
    });
    vi.mocked(gess.findById).mockResolvedValue({
      id: "g1",
      eventoId: "ev-1",
      standApiId: "INT-IZQ-A1",
      standCode: "INT-IZQ-A1",
      tipoStand: "ESTANDAR_01",
      medidas: null,
      estado: "disponible",
      empresa: null,
      bloqueId: "INT-IZQ-A1",
    } as never);

    await svc.generarBorrador({
      standIds: ["g1"],
      cuotas: fechas.map((fechaVencimiento) => ({ porcentaje: 25, fechaVencimiento })),
      email: "contacto@minera.pe",
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("Modalidad 4 X:");
    expect(texto).toContain("Cuota 4: 25% del total");
    /* El borrador es de una solicitud regular nueva: sin fechas de vencimiento visibles (acuerdo PERUMIN 38). */
    expect(texto).not.toContain("30/04/2027");
    expect(texto).not.toContain("- vence:");
  });
});

describe("ContratoApplicationService.generar — el cliente no modifica cuotas", () => {
  const SOLICITUD = "11111111-1111-4111-8111-111111111111";
  const planGuardado = {
    modalidad: "personalizado",
    cuotas: [{ numero: 1, porcentaje: 100, monto: 2360, fechaVencimiento: "2099-01-01" }],
  };

  it("con plan guardado, el cliente regenera con ese plan aunque envie otras cuotas", async () => {
    const { svc, solicitudes } = build({ detalle: { planCuotas: planGuardado } as never });

    await svc.generar({ solicitudId: SOLICITUD, cuotas: cuotasFijas(2), userSub: "user-1", userPermissions: [] });

    expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(
      SOLICITUD,
      expect.objectContaining({
        cuotas: [expect.objectContaining({ porcentaje: 100, fechaVencimiento: "2099-01-01" })],
      }),
    );
  });

  it("con la facturacion creada nadie cambia cuotas desde el contrato (ni admin)", async () => {
    const { svc, solicitudes } = build({ detalle: { planCuotas: planGuardado, tieneFacturacion: true } as never });

    await expect(
      svc.generar({ solicitudId: SOLICITUD, cuotas: cuotasFijas(2), userSub: "admin-1", userPermissions: [PERMISSIONS.ADMIN_FULL] }),
    ).rejects.toMatchObject({ status: 409 });
    expect(solicitudes.guardarPlanCuotas).not.toHaveBeenCalled();
  });

  it("con la facturacion creada, el admin si regenera el contrato sin tocar las cuotas", async () => {
    const { svc, solicitudes } = build({ detalle: { planCuotas: planGuardado, tieneFacturacion: true } as never });

    await svc.generar({ solicitudId: SOLICITUD, userSub: "admin-1", userPermissions: [PERMISSIONS.ADMIN_FULL] });

    expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(
      SOLICITUD,
      expect.objectContaining({ cuotas: [expect.objectContaining({ porcentaje: 100 })] }),
    );
  });
});

describe("ContratoApplicationService.generar — fechas de cuotas ocultas al cliente (acuerdo PERUMIN 38)", () => {
  const SOLICITUD = "11111111-1111-4111-8111-111111111111";
  const planGuardado = {
    modalidad: "cuotas",
    cuotas: [
      { numero: 1, porcentaje: 50, monto: 1180, fechaVencimiento: "2099-01-15" },
      { numero: 2, porcentaje: 50, monto: 1180, fechaVencimiento: "2099-03-15" },
    ],
  };

  it("la solicitud marcada muestra en el Anexo 2 solo porcentaje y monto de cada cuota", async () => {
    const { svc, storage, solicitudes } = build({ detalle: { planCuotas: planGuardado, ocultarFechasCuotas: true } as never });

    await svc.generar({ solicitudId: SOLICITUD, userSub: "user-1", userPermissions: [] });

    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("Cuota 1: 50% del total");
    expect(texto).toContain("Cuota 2: 50% del total");
    expect(texto).not.toContain("15/01/2099");
    expect(texto).not.toContain("15/03/2099");
    expect(texto).not.toContain("- vence:");
    /* Las fechas se conservan para la administracion. */
    expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(
      SOLICITUD,
      expect.objectContaining({ cuotas: [expect.objectContaining({ fechaVencimiento: "2099-01-15" }), expect.objectContaining({ fechaVencimiento: "2099-03-15" })] }),
    );
  });

  it("las solicitudes anteriores (sin la marca) siguen mostrando la fecha de cada cuota", async () => {
    const { svc, storage } = build({ detalle: { planCuotas: planGuardado } as never });

    await svc.generar({ solicitudId: SOLICITUD, userSub: "user-1", userPermissions: [] });

    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("- vence: 15/01/2099");
    expect(texto).toContain("- vence: 15/03/2099");
  });
});

describe("ContratoApplicationService.generar — contrato posterior", () => {
  it("permite al cliente generar la primera plantilla al enviar (pendiente y sin contrato previo)", async () => {
    const { svc } = build({
      detalle: {
        contratoHabilitado: false,
        docsAdminCount: 0,
        docsAdjuntos: [],
      },
    });

    await expect(svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(2),
      userSub: "user-1",
      userPermissions: [],
    })).resolves.toBeDefined();
  });

  it("bloquea al cliente re-firmar hasta que el revisor regenere y habilite el contrato", async () => {
    const { svc } = build({
      detalle: {
        contratoHabilitado: false,
        docsAdminCount: 1,
        estadoSolicitud: "observado",
        docsAdjuntos: [
          { categoria: "contrato", userId: null, estado: "activo", createdAt: new Date("2026-10-13T14:28:39Z") },
          { categoria: "contrato_firmado", userId: "user-1", estado: "observado", createdAt: new Date("2026-10-13T14:37:12Z") },
        ] as never,
      },
    });

    await expect(svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(2),
      userSub: "user-1",
      userPermissions: [],
    })).rejects.toMatchObject({ status: 409 });
  });

  it("bloquea al cliente regenerar cuando ya existe contrato y el revisor no habilito la firma", async () => {
    const { svc } = build({
      detalle: {
        contratoHabilitado: false,
        docsAdminCount: 1,
        docsAdjuntos: [],
      },
    });

    await expect(svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(2),
      userSub: "user-1",
      userPermissions: [],
    })).rejects.toMatchObject({ status: 409 });
  });

  it("genera el contrato en soles usando el tipo de cambio y las cuentas PEN", async () => {
    const { svc, storage, solicitudes } = build({
      detalle: {
        moneda: "PEN",
        tipoCambio: 3.75,
      },
    });

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      userSub: "user-1",
      userPermissions: [],
    });

    const buffer = vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer;
    const texto = textoDocx(buffer);
    expect(texto).toContain("S/ 8,850.00");
    expect(texto).toContain("S/ 7,500.00");
    expect(texto).toContain("191-2654259-0-95");
    expect(texto).toContain("002-191-002654259095-50");
    expect(texto).toContain("000-00372668");
    expect(texto).not.toContain("000-00-372668");
    expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(
      "11111111-1111-4111-8111-111111111111",
      expect.objectContaining({ moneda: "PEN", tipoCambio: 3.75 }),
    );
  });
});

describe("ContratoApplicationService.generar — cuotas por monto sin IGV (stands y auspicios)", () => {
  /* Excel del cliente: 146,120.00 sin IGV repartido en 48,500 / 48,810 / 48,810. */
  const NETOS = [48500, 48810, 48810];
  const FECHAS = ["2026-11-15", "2027-01-15", "2027-03-15"];
  const TOTAL_CON_IGV = 172421.6;
  const MONTOS = [57230, 57595.8, 57595.8];
  const porMonto = calcularCuotasPorMonto(NETOS, 146120);
  const cuotasPorMonto = porMonto.porcentajes.map((porcentaje, i) => ({ porcentaje, fechaVencimiento: FECHAS[i] as string, montoNeto: NETOS[i] as number }));
  const solicitudId = "11111111-1111-4111-8111-111111111111";
  const detalleAuspicio = (tipo: string) => ({
    tipo,
    precio: 100000,
    standsDetalle: [{ standCode: "A-1", bloqueId: "A-1", planoId: null, planoCodigo: null, planoNombre: null, precio: 100000, tipoStand: "Estandar" }],
    auspicios: [{ codAuspicio: 5, nombre: "EFECTIVO - ORO", tipo: "EFECTIVO", importeContrato: 46120 }],
  } as unknown as Partial<SolicitudRow>);

  it("el monto sin IGV manda: plan con los montos exactos, porcentaje de 2 decimales y modo monto", async () => {
    const { svc, solicitudes } = build({ detalle: detalleAuspicio("reserva_empresa_auspicio") });

    await svc.generar({ solicitudId, cuotas: cuotasPorMonto, userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] });

    const guardado = vi.mocked(solicitudes.guardarPlanCuotas).mock.calls[0]?.[1];
    expect(guardado?.total).toBe(TOTAL_CON_IGV);
    expect(guardado?.modoCuotas).toBe(MODOS_CUOTAS.MONTO);
    expect(guardado?.cuotas.map((c) => c.monto)).toEqual(MONTOS);
    expect(guardado?.cuotas.map((c) => c.montoNeto)).toEqual(NETOS);
    expect(guardado?.cuotas.map((c) => c.porcentaje)).toEqual([33.19, 33.4, 33.41]);
    expect(guardado?.cuotas.reduce((s, c) => s + Math.round(c.monto * 100), 0)).toBe(Math.round(TOTAL_CON_IGV * 100));
  });

  it("regenerar sin enviar cuotas conserva el plan por monto persistido (montos y modo)", async () => {
    const { svc, solicitudes } = build({
      detalle: {
        ...detalleAuspicio("reserva_empresa_auspicio"),
        planCuotas: {
          modalidad: MODOS_PAGO.PERSONALIZADO,
          modoCuotas: MODOS_CUOTAS.MONTO,
          cuotas: cuotasPorMonto.map((c, i) => ({ numero: i + 1, porcentaje: c.porcentaje, monto: MONTOS[i] as number, montoNeto: c.montoNeto, fechaVencimiento: c.fechaVencimiento })),
        },
      },
    });

    await svc.generar({ solicitudId, userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] });

    const guardado = vi.mocked(solicitudes.guardarPlanCuotas).mock.calls[0]?.[1];
    expect(guardado?.cuotas.map((c) => c.monto)).toEqual(MONTOS);
    expect(guardado?.modoCuotas).toBe(MODOS_CUOTAS.MONTO);
  });

  it("plan guardado por la version anterior (porcentajes de 8 decimales, caso QA): regenerar no mueve los montos", async () => {
    const { svc, solicitudes } = build({
      detalle: {
        ...detalleAuspicio("reserva_empresa_auspicio"),
        planCuotas: {
          modalidad: MODOS_PAGO.PERSONALIZADO,
          cuotas: [33.19189707, 33.40405146, 33.40405147].map((porcentaje, i) => ({ numero: i + 1, porcentaje, monto: MONTOS[i] as number, fechaVencimiento: FECHAS[i] as string })),
        },
      },
    });

    await svc.generar({ solicitudId, userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] });

    const guardado = vi.mocked(solicitudes.guardarPlanCuotas).mock.calls[0]?.[1];
    expect(guardado?.cuotas.map((c) => c.monto)).toEqual(MONTOS);
  });

  it("stands y auspicios por porcentaje (como antes): plan por porcentaje de 2 decimales, sin modo monto", async () => {
    const { svc, solicitudes } = build({ detalle: detalleAuspicio("reserva_empresa_auspicio") });
    const cuotas = [33.19, 33.4, 33.41].map((porcentaje, i) => ({ porcentaje, fechaVencimiento: FECHAS[i] as string }));

    await svc.generar({ solicitudId, cuotas, userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] });

    const guardado = vi.mocked(solicitudes.guardarPlanCuotas).mock.calls[0]?.[1];
    expect(guardado?.total).toBe(TOTAL_CON_IGV);
    expect(guardado?.modoCuotas).toBeUndefined();
    expect(guardado?.cuotas.map((c) => c.porcentaje)).toEqual([33.19, 33.4, 33.41]);
    expect(guardado?.cuotas.every((c) => c.montoNeto === undefined)).toBe(true);
    expect(guardado?.cuotas.reduce((s, c) => s + Math.round(c.monto * 100), 0)).toBe(Math.round(TOTAL_CON_IGV * 100));
  });

  it("stands y auspicios: montos sin IGV que no suman el neto o mezcla con y sin monto, 400 sin guardar nada", async () => {
    const descuadre = cuotasPorMonto.map((c, i) => (i === 2 ? { ...c, montoNeto: 48811 } : c));
    const mezcla = cuotasPorMonto.map((c, i) => (i === 1 ? { porcentaje: c.porcentaje, fechaVencimiento: c.fechaVencimiento } : c));
    for (const cuotas of [descuadre, mezcla]) {
      const { svc, solicitudes, storage } = build({ detalle: detalleAuspicio("reserva_empresa_auspicio") });
      await expect(svc.generar({ solicitudId, cuotas, userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] })).rejects.toMatchObject({ status: 400 });
      expect(solicitudes.guardarPlanCuotas).not.toHaveBeenCalled();
      expect(storage.upload).not.toHaveBeenCalled();
    }
  });

  it("solicitudes regulares y de pabellones: siguen por porcentaje (2 decimales); el monto sin IGV se rechaza", async () => {
    const ochoDecimales = [33.19189707, 33.40405146, 33.40405147].map((porcentaje, i) => ({ porcentaje, fechaVencimiento: FECHAS[i] as string }));
    for (const tipo of [undefined, "reserva_empresa"]) {
      for (const cuotas of [cuotasPorMonto, ochoDecimales]) {
        const { svc, solicitudes, storage } = build({ detalle: tipo ? { tipo } : {} });
        await expect(svc.generar({ solicitudId, cuotas, userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] })).rejects.toMatchObject({ status: 400 });
        expect(solicitudes.guardarPlanCuotas).not.toHaveBeenCalled();
        expect(storage.upload).not.toHaveBeenCalled();
      }
    }
  });
});

describe("ContratoApplicationService: titular del contrato (caso especial)", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const datosFacturacionPagador = {
    razonSocial: "BINARIX S.A.C.",
    tipoDocumento: "6",
    numeroDocumento: "20547481675",
    direccion: "Cal. Contralmirante Montero 411",
    contacto: "ANDREA CORNEJO",
    email: "pagos@cliente.pe",
    telefono: null,
    tipoComprobante: "01",
  };

  function conFacturacion(solicitudes: ISolicitudesRepository) {
    (solicitudes as unknown as { datosReservaIImp: ReturnType<typeof vi.fn> }).datosReservaIImp = vi.fn(async () => ({
      datosFacturacion: datosFacturacionPagador,
    }));
  }

  it("por defecto el contrato sale a nombre de la empresa de facturacion y sin tercero pagador", async () => {
    const { svc, storage, solicitudes } = build();
    conFacturacion(solicitudes);

    await svc.generar({ solicitudId: ID, cuotas: cuotasFijas(1), userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] });

    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("BINARIX S.A.C.");
    expect(texto).not.toContain("no es parte del presente Contrato");
    expect(texto).not.toContain("{#tercero_pagador}");
  });

  it("titular solicitante: usa la empresa de la cuenta y menciona a la de facturacion como tercero pagador", async () => {
    const { svc, storage, solicitudes } = build({ detalle: { contratoTitular: "solicitante" } });
    conFacturacion(solicitudes);

    await svc.generar({ solicitudId: ID, cuotas: cuotasFijas(1), userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] });

    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("MINERA CORDILLERA S.A.C.");
    expect(texto).toContain("20601234567");
    expect(texto).toContain("Av. Los Ingenieros 245, Lima");
    expect(texto).toContain("JORGE QUISPE RAMOS");
    expect(texto).toContain(
      "el pago de la contraprestación será efectuado por BINARIX S.A.C., con RUC/RUT/TaxID, o equivalente N° 20547481675, con domicilio fiscal en Cal. Contralmirante Montero 411",
    );
    expect(texto).toContain("BINARIX S.A.C. no es parte del presente Contrato");
    /* BINARIX solo aparece en el parrafo del tercero pagador (dos menciones). */
    expect(texto.split("BINARIX S.A.C.").length - 1).toBe(2);
  });

  it("titular solicitante sin datos completos en el perfil: 409 indicando que completar", async () => {
    const { svc, solicitudes } = build({
      detalle: { contratoTitular: "solicitante" },
      empresa: { direccionFiscal: null, representanteLegalDni: null },
    });
    conFacturacion(solicitudes);

    await expect(
      svc.generar({ solicitudId: ID, cuotas: cuotasFijas(1), userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] }),
    ).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("Perfil > Empresa y representante"),
    });
  });

  it("consultarTitular: lista ambas empresas y permite elegir la solicitante", async () => {
    const { svc, solicitudes } = build();
    conFacturacion(solicitudes);

    const info = await svc.consultarTitular({ solicitudId: ID, userPermissions: [PERMISSIONS.ADMIN_FULL] });

    expect(info).toMatchObject({
      titular: "facturacion",
      facturacion: { razonSocial: "BINARIX S.A.C.", ruc: "20547481675" },
      solicitante: { razonSocial: "MINERA CORDILLERA S.A.C.", ruc: "20601234567", faltantes: [] },
      motivoNoEditable: null,
      motivoNoSolicitante: null,
    });
  });

  it("consultarTitular: misma empresa (mismo RUC) no permite elegir la solicitante", async () => {
    const { svc, solicitudes } = build();
    (solicitudes as unknown as { datosReservaIImp: ReturnType<typeof vi.fn> }).datosReservaIImp = vi.fn(async () => ({
      datosFacturacion: { ...datosFacturacionPagador, numeroDocumento: "20601234567" },
    }));

    const info = await svc.consultarTitular({ solicitudId: ID, userPermissions: [PERMISSIONS.ADMIN_FULL] });

    expect(info.motivoNoSolicitante).toBe("misma_empresa");
  });

  it("cambiarTitular: solo administrador", async () => {
    const { svc } = build();

    await expect(
      svc.cambiarTitular({ solicitudId: ID, titular: "solicitante", actor: "x", userSub: "u", userPermissions: [] }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("cambiarTitular: guarda el titular y regenera el contrato a nombre de la solicitante", async () => {
    /* Regenera con el plan de cuotas ya guardado (sin enviar cuotas). */
    const planCuotas = {
      modalidad: "personalizado",
      cuotas: [{ numero: 1, porcentaje: 100, monto: 2360, fechaVencimiento: "2099-01-01" }],
    } as unknown as SolicitudRow["planCuotas"];
    const { svc, solicitudes, storage } = build({ detalle: { planCuotas } });
    conFacturacion(solicitudes);
    (solicitudes as unknown as { guardarContratoTitular: ReturnType<typeof vi.fn> }).guardarContratoTitular = vi.fn(
      async (_id: string, titular: string | null) => {
        vi.mocked(solicitudes.detalle).mockResolvedValue({ ...solicitudRow(), planCuotas, contratoTitular: titular } as SolicitudRow);
      },
    );

    const resultado = await svc.cambiarTitular({
      solicitudId: ID,
      titular: "solicitante",
      actor: "admin@iimp.org.pe",
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    expect(solicitudes.guardarContratoTitular).toHaveBeenCalledWith(ID, "solicitante", "admin@iimp.org.pe");
    expect(resultado.titular).toBe("solicitante");
    expect(resultado.contrato?.docxUrl).toMatch(/\.docx$/);
    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("BINARIX S.A.C. no es parte del presente Contrato");
  });

  it("cambiarTitular: si la regeneracion falla, vuelve al titular anterior", async () => {
    const { svc, solicitudes } = build({ empresa: { partidaElectronica: null } });
    conFacturacion(solicitudes);
    const guardar = vi.fn(async (_id: string, titular: string | null) => {
      vi.mocked(solicitudes.detalle).mockResolvedValue({ ...solicitudRow(), contratoTitular: titular } as SolicitudRow);
    });
    (solicitudes as unknown as { guardarContratoTitular: ReturnType<typeof vi.fn> }).guardarContratoTitular = guardar;
    vi.spyOn(svc, "generar").mockRejectedValueOnce(new Error("fallo de plantilla"));

    await expect(
      svc.cambiarTitular({ solicitudId: ID, titular: "solicitante", actor: "a", userSub: "u", userPermissions: [PERMISSIONS.ADMIN_FULL] }),
    ).rejects.toThrow("fallo de plantilla");
    expect(guardar).toHaveBeenNthCalledWith(1, ID, "solicitante", "a");
    expect(guardar).toHaveBeenNthCalledWith(2, ID, null, "a");
  });

  it("cambiarTitular: con el contrato firmado no se puede cambiar", async () => {
    const { svc, solicitudes } = build({
      detalle: {
        docsAdjuntos: [
          { id: "d0", url: "/c.pdf", nombre: "contrato.pdf", categoria: "contrato", estado: "activo", userId: null, createdAt: "2026-12-01T10:00:00Z", origen: "generado" },
          { id: "d1", url: "/f.pdf", nombre: "firmado.pdf", categoria: "contrato_firmado", estado: "activo", userId: "user-1", createdAt: "2026-12-02T10:00:00Z", origen: "cliente" },
        ] as unknown as SolicitudRow["docsAdjuntos"],
      },
    });
    conFacturacion(solicitudes);

    await expect(
      svc.cambiarTitular({ solicitudId: ID, titular: "solicitante", actor: "a", userSub: "u", userPermissions: [PERMISSIONS.ADMIN_FULL] }),
    ).rejects.toMatchObject({ status: 409 });
  });
});

describe("ContratoApplicationService: tercero pagador en ingles", () => {
  it("el contrato en ingles menciona al tercero pagador", async () => {
    const { svc, storage, solicitudes } = build({ detalle: { contratoTitular: "solicitante" } });
    (solicitudes as unknown as { datosReservaIImp: ReturnType<typeof vi.fn> }).datosReservaIImp = vi.fn(async () => ({
      datosFacturacion: {
        razonSocial: "BINARIX S.A.C.",
        tipoDocumento: "6",
        numeroDocumento: "20547481675",
        direccion: "Cal. Contralmirante Montero 411",
        contacto: "ANDREA CORNEJO",
        email: "pagos@cliente.pe",
        telefono: null,
        tipoComprobante: "01",
      },
    }));

    await svc.generar({
      solicitudId: "11111111-1111-4111-8111-111111111111",
      cuotas: cuotasFijas(1),
      idioma: "en",
      userSub: "admin",
      userPermissions: [PERMISSIONS.ADMIN_FULL],
    });

    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("MINERA CORDILLERA S.A.C.");
    expect(texto).toContain(
      "the payment of the consideration shall be made by BINARIX S.A.C., with RUC/RUT/TaxID or equivalent No. 20547481675, with fiscal address at Cal. Contralmirante Montero 411",
    );
    expect(texto).toContain("BINARIX S.A.C. is not a party to this Contract");
  });
});

describe("ContratoApplicationService.prepararCambioCuotas (Editar cuotas en Solicitudes)", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const planCuotas = {
    modalidad: "cuotas",
    total: 2360,
    cuotas: [
      { numero: 1, porcentaje: 50, monto: 1180, fechaVencimiento: "2027-01-15" },
      { numero: 2, porcentaje: 50, monto: 1180, fechaVencimiento: "2027-03-15" },
    ],
  } as unknown as SolicitudRow["planCuotas"];
  const base = { solicitudId: ID, totalVigente: 2360, conContrato: true, userSub: "aso", userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO] };
  const tresCuotas = [
    { porcentaje: 20, fechaVencimiento: "2027-01-20" },
    { porcentaje: 30, fechaVencimiento: "2027-02-20" },
    { porcentaje: 50, fechaVencimiento: "2027-04-20" },
  ];

  it("genera el contrato con cuotas y fechas libres (tambien el Asociado) sin guardar nada", async () => {
    const { svc, solicitudes, storage } = build({ detalle: { planCuotas } });

    const { plan, contrato } = await svc.prepararCambioCuotas({ ...base, cuotas: tresCuotas });

    expect(plan.cuotas).toEqual([
      { numero: 1, porcentaje: 20, monto: 472, fechaVencimiento: "2027-01-20" },
      { numero: 2, porcentaje: 30, monto: 708, fechaVencimiento: "2027-02-20" },
      { numero: 3, porcentaje: 50, monto: 1180, fechaVencimiento: "2027-04-20" },
    ]);
    expect(plan.total).toBe(2360);
    expect(contrato?.nombre).toContain("(20% / 30% / 50%)");
    expect(storage.upload).toHaveBeenCalled();
    const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    expect(texto).toContain("472.00");
    expect(texto).toContain("708.00");
    expect(solicitudes.guardarPlanCuotas).not.toHaveBeenCalled();
    expect(solicitudes.upsertContratoSistema).not.toHaveBeenCalled();
  });

  it("con la solicitud ya en Facturacion (sin movimientos, lo comprueba quien llama) tambien se puede", async () => {
    const { svc } = build({ detalle: { planCuotas, tieneFacturacion: true } });
    const { plan } = await svc.prepararCambioCuotas({ ...base, cuotas: tresCuotas });
    expect(plan.cuotas.map((c) => c.monto)).toEqual([472, 708, 1180]);
  });

  describe("pabellon con montos exactos (los de la orden de compra)", () => {
    const pabellon = {
      tipo: "reserva_empresa",
      precio: 32359.2,
      tieneFacturacion: true,
      standsDetalle: [{ standCode: "177", bloqueId: "177", planoId: null, planoCodigo: null, planoNombre: null, precio: 32359.2, tipoStand: "Preferencial" }],
      planCuotas: {
        modalidad: "personalizado",
        total: 38183.86,
        cuotas: [
          { numero: 1, porcentaje: 66.19, monto: 25273.9, fechaVencimiento: "2026-12-24" },
          { numero: 2, porcentaje: 33.81, monto: 12909.96, fechaVencimiento: "2027-07-15" },
        ],
      },
    } as unknown as Partial<SolicitudRow>;
    const exactas = [
      { numero: 1, porcentaje: 59.57, monto: 22745.69, montoNeto: 19276.01, fechaVencimiento: "2026-12-24" },
      { numero: 2, porcentaje: 40.43, monto: 15438.17, montoNeto: 13083.19, fechaVencimiento: "2027-07-15" },
    ];
    const entrada = { ...base, totalVigente: 38183.86, userPermissions: [PERMISSIONS.ADMIN_FULL] };

    it("el plan y el contrato dicen esos montos", async () => {
      const { svc, storage } = build({ detalle: pabellon });
      const { plan, contrato } = await svc.prepararCambioCuotas({
        ...entrada,
        cuotas: exactas.map(({ porcentaje, fechaVencimiento, monto }) => ({ porcentaje, fechaVencimiento, montoConIgv: monto })),
      });
      expect(plan).toMatchObject({ modoCuotas: MODOS_CUOTAS.MONTO, total: 38183.86, cuotas: exactas });
      expect(contrato?.nombre).toContain("59.57% / 40.43%");
      const texto = textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
      expect(texto).toContain("22,745.69");
      expect(texto).toContain("15,438.17");
      expect(texto).not.toContain("22,746.13");
    });

    it("al regenerar el contrato despues, los montos no cambian", async () => {
      const guardado = { ...pabellon.planCuotas, modoCuotas: MODOS_CUOTAS.MONTO, cuotas: exactas };
      const { svc, solicitudes } = build({ detalle: { ...pabellon, planCuotas: guardado } as never });
      await svc.generar({ solicitudId: ID, userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] });
      expect(solicitudes.guardarPlanCuotas).toHaveBeenCalledWith(ID, expect.objectContaining({ modoCuotas: MODOS_CUOTAS.MONTO, cuotas: exactas }));
    });

    it("si no suman el total: 400", async () => {
      const { svc } = build({ detalle: pabellon });
      await expect(
        svc.prepararCambioCuotas({
          ...entrada,
          cuotas: [
            { porcentaje: 59.57, fechaVencimiento: "2026-12-24", montoConIgv: 22745.69 },
            { porcentaje: 40.43, fechaVencimiento: "2027-07-15", montoConIgv: 15438.16 },
          ],
        }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  it("sin contrato previo solo calcula el plan", async () => {
    const { svc, storage } = build({ detalle: { planCuotas } });
    const { plan, contrato } = await svc.prepararCambioCuotas({ ...base, conContrato: false, cuotas: tresCuotas });
    expect(plan.cuotas).toHaveLength(3);
    expect(contrato).toBeNull();
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("si el precio del stand cambio y el total ya no es el del plan: 409 antes de generar", async () => {
    const { svc, storage } = build({ detalle: { planCuotas, precio: 2500 } });
    await expect(svc.prepararCambioCuotas({ ...base, cuotas: tresCuotas })).rejects.toMatchObject({ status: 409 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("con las fechas ocultas al cliente, cambiar solo fechas deja el mismo texto en el contrato", async () => {
    const generarCon = async (fechas: [string, string]) => {
      const { svc, storage } = build({ detalle: { planCuotas, ocultarFechasCuotas: true } });
      await svc.prepararCambioCuotas({ ...base, cuotas: fechas.map((fechaVencimiento) => ({ porcentaje: 50, fechaVencimiento })) });
      return textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);
    };
    expect(await generarCon(["2027-01-20", "2027-04-20"])).toBe(await generarCon(["2027-02-10", "2027-05-10"]));
  });

  it("el Asociado sigue limitado a las modalidades fijas fuera de este cambio", async () => {
    const { svc } = build({ detalle: { planCuotas } });
    await expect(
      svc.generar({ solicitudId: ID, cuotas: tresCuotas, userSub: "aso", userPermissions: [PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO] }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("ContratoApplicationService: pabellones con empresa del contrato y empresa que factura", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const firma = { ...empresaEntity(), id: "emp-firma", razonSocial: "OPERADOR DEMO GMBH", ruc: "DE811907980", tipoDocumento: "0", pais: "DE", emailContacto: "firma@operador.de", representanteLegalNombre: "HANS DEMO" } as unknown as EmpresaEntity;
  const facturacion = {
    razonSocial: "PAGADORA DEMO S.A.C.", tipoDocumento: "6", numeroDocumento: "20547481675", direccion: "Av. Pagadora 411", contacto: "ANA DEMO",
    email: "pagos@pagadora.pe", telefono: null, tipoComprobante: "factura",
  } as never;
  const pabellon = {
    tipo: "reserva_empresa", pais: "PE", tipoStand: "Preferencial",
    planCuotas: { modalidad: "cuotas", total: 2360, cuotas: [{ numero: 1, porcentaje: 100, monto: 2360, fechaVencimiento: "2027-01-15" }] },
    standsDetalle: [{ standCode: "EXT-DER-03", bloqueId: "EXT-DER-03", planoId: null, planoCodigo: null, planoNombre: null, precio: 2000, tipoStand: "Preferencial" }],
  } as unknown as Partial<SolicitudRow>;
  const admin = { solicitudId: ID, userSub: "admin", userPermissions: [PERMISSIONS.ADMIN_FULL] };
  const PAGADOR = "el pago de la contraprestación será efectuado por PAGADORA DEMO S.A.C.";
  const textoGenerado = (storage: StorageAdapter) => textoDocx(vi.mocked(storage.upload).mock.calls[0]?.[0] as Buffer);

  function conEmpresas(detalle: Partial<SolicitudRow> = {}) {
    const m = build({ detalle: { ...pabellon, ...detalle } });
    vi.mocked(m.empresas.findById).mockImplementation(async (id) => (id === firma.id ? firma : empresaEntity()));
    (m.solicitudes as unknown as { datosReservaIImp: unknown }).datosReservaIImp = vi.fn(async () => ({ datosFacturacion: facturacion }));
    return m;
  }

  it("prepararConEmpresas: firma una, la otra figura solo como quien paga, y no guarda nada", async () => {
    const { svc, storage, solicitudes } = conEmpresas();
    const doc = await svc.prepararConEmpresas({ ...admin, empresas: { contrato: firma, facturacion, distintas: true } });
    expect(doc.url).toContain("/uploads/");
    const texto = textoGenerado(storage);
    expect(texto).toContain("OPERADOR DEMO GMBH");
    expect(texto).toContain("HANS DEMO");
    expect(texto).toContain("Alemania");
    expect(texto).toContain(PAGADOR);
    expect(texto).toContain("N° 20547481675, con domicilio fiscal en Av. Pagadora 411, a cuyo nombre EL IIMP emitirá los comprobantes de pago");
    expect(texto).toContain("PAGADORA DEMO S.A.C. no es parte del presente Contrato");
    expect(solicitudes.guardarPlanCuotas).not.toHaveBeenCalled();
    expect(solicitudes.upsertContratoSistema).not.toHaveBeenCalled();
  });

  it("quien llama ya comprobo el permiso: Facturacion genera el mismo contrato, pero no por la ruta general", async () => {
    const { svc, storage } = conEmpresas();
    const facturacionPi = { solicitudId: ID, userSub: "conta", userPermissions: [PERMISSIONS.FACTURACION_VIEW] };
    await svc.prepararConEmpresas({ ...facturacionPi, empresas: { contrato: firma, facturacion, distintas: true } });
    expect(textoGenerado(storage)).toContain(PAGADOR);
    await expect(svc.generar(facturacionPi)).rejects.toMatchObject({ status: 403 });
  });

  it("la misma empresa firma y factura: sin parrafo de quien paga", async () => {
    const { svc, storage } = conEmpresas();
    await svc.prepararConEmpresas({ ...admin, empresas: { contrato: firma, facturacion, distintas: false } });
    const texto = textoGenerado(storage);
    expect(texto).toContain("OPERADOR DEMO GMBH");
    expect(texto).not.toContain("PAGADORA DEMO");
    expect(texto).not.toContain("tercero_pagador");
  });

  it("si cambio el precio del stand: 409 antes de generar", async () => {
    const { svc, storage } = conEmpresas({ precio: 2500, standsDetalle: undefined } as never);
    await expect(svc.prepararConEmpresas({ ...admin, empresas: { contrato: firma, facturacion, distintas: true } })).rejects.toMatchObject({ status: 409 });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it("al regenerar despues (Editar, Revisar o firmar) se mantienen las empresas guardadas", async () => {
    const { svc, storage } = conEmpresas({ contratoEmpresaId: firma.id, facturacionEmpresaId: "emp-1" });
    await svc.generar(admin);
    const texto = textoGenerado(storage);
    expect(texto).toContain("OPERADOR DEMO GMBH");
    expect(texto).toContain(PAGADOR);
  });

  it("al cambiar representantes en la ficha: un pabellon ya firmado conserva su contrato; sin firmar se genera", async () => {
    const contrato = { id: "c", categoria: "contrato", userId: null, estado: "activo", createdAt: "2026-10-01T00:00:00Z" };
    const firmado = { ...contrato, id: "f", categoria: "contrato_firmado", createdAt: "2026-10-02T00:00:00Z" };
    const regenerar = async (docsAdjuntos: unknown[]) => {
      const m = conEmpresas({ docsAdjuntos } as never);
      Object.assign(m.solicitudes, { listarIdsPorEmpresa: vi.fn(async () => [ID]), habilitarContrato: vi.fn(async () => undefined), crearAlertaReserva: vi.fn(async () => undefined) });
      const total = await m.svc.regenerarPorCambioRepresentantes("emp-1");
      return { total, guardados: vi.mocked(m.solicitudes.upsertContratoSistema).mock.calls.length };
    };
    expect(await regenerar([contrato, firmado])).toEqual({ total: 0, guardados: 0 });
    expect(await regenerar([contrato])).toEqual({ total: 1, guardados: 1 });
  });

  it("un pabellon sin empresas elegidas y una regular con esos ids no cambian", async () => {
    const normal = conEmpresas();
    await normal.svc.generar(admin);
    expect(textoGenerado(normal.storage)).not.toContain("será efectuado por");
    const regular = conEmpresas({ tipo: null, contratoEmpresaId: firma.id, facturacionEmpresaId: "emp-1" });
    await regular.svc.generar(admin);
    expect(textoGenerado(regular.storage)).not.toContain("OPERADOR DEMO GMBH");
  });
});
