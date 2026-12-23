import { describe, expect, it, vi } from "vitest";
import { API_ERROR_CODES, EMPRESA_DOCUMENTO_MENSAJES, ESTADOS_EMPRESA, ESTADOS_FILA_CARGA, MENSAJES_ALTA_EMPRESA, PERMISSIONS, TIPOS_COMPROBANTE, TIPOS_DOCUMENTO_EMPRESA, TIPOS_DOCUMENTO_PERSONA, UBIGEO_PAIS_PERU } from "@/lib/shared/constants";
import type { ActualizarEmpresaData, IEmpresaRepository } from "@/domain/ports/empresa-repository";
import type { IAuthRepository } from "@/domain/ports/auth-repository";
import type { IRoleRepository } from "@/domain/ports/role-repository";
import type { EmpresaApi, IEmpresaClient, NuevaEmpresaApi } from "@/domain/ports/empresa-client";
import type { IPersonaClient, NuevaPersonaApi, PersonaApi } from "@/domain/ports/persona-client";
import type { IConsultaDocumentoClient } from "@/domain/ports/consulta-documento-client";
import type {
  CrearEmpresaData,
  EmpresaEntity,
  EmpresasListParams,
  EmpresasPaginatedResult,
  FilaCargaEmpresa,
} from "@/domain/models/empresa";
import { EmpresaApplicationService } from "../empresa-service";

vi.mock("@/lib/server/router", () => ({
  DomainError: class DomainError extends Error {
    constructor(message: string, public readonly code: string, public readonly status = 400) {
      super(message);
      this.name = "DomainError";
    }
  },
}));

vi.mock("@/lib/server/email", () => ({
  sendEmail: vi.fn(async () => true),
  enviarEmailPlantilla: vi.fn(async () => true),
}));
vi.mock("@/lib/server/utils/password", () => ({
  hashPassword: (plano: string) => `hash:${plano}`,
  generarPasswordTemporal: () => "TempPass123",
}));
vi.mock("node:fs", () => ({
  default: {
    readFileSync: vi.fn(() => Buffer.from([0xff, 0xd8, 0xff, 0xe0])),
  },
}));

/** Repositorio falso en memoria para los tests del servicio. */
class FakeEmpresaRepo implements IEmpresaRepository {
  private items = new Map<string, EmpresaEntity>();
  private seq = 0;
  listarCalls: EmpresasListParams[] = [];

  seed(data: Partial<EmpresaEntity> & { ruc: string; razonSocial: string }): EmpresaEntity {
    const now = new Date("2026-09-30T12:00:00Z");
    const empresa: EmpresaEntity = {
      id: data.id ?? `emp-${++this.seq}`,
      ruc: data.ruc,
      tipoDocumento: data.tipoDocumento ?? TIPOS_DOCUMENTO_EMPRESA.RUC,
      pais: data.pais ?? "PE",
      sieCode: data.sieCode ?? null,
      razonSocial: data.razonSocial,
      logoUrl: data.logoUrl ?? null,
      nombreComercial: data.nombreComercial ?? null,
      direccionFiscal: data.direccionFiscal ?? null,
      inicioOperaciones: data.inicioOperaciones ?? null,
      telefono: data.telefono ?? null,
      emailContacto: data.emailContacto ?? null,
      emailFacturacion: data.emailFacturacion ?? null,
      representanteLegalNombre: data.representanteLegalNombre ?? null,
      representanteLegalTipoDocumento: data.representanteLegalTipoDocumento ?? TIPOS_DOCUMENTO_PERSONA.DNI,
      representanteLegalDni: data.representanteLegalDni ?? null,
      representanteCorreo: data.representanteCorreo ?? null,
      representanteCelular: data.representanteCelular ?? null,
      representanteDireccion: data.representanteDireccion ?? null,
      representanteSieCode: data.representanteSieCode ?? null,
      representanteUserId: data.representanteUserId ?? null,
      partidaElectronica: data.partidaElectronica ?? null,
      nombreFriso: data.nombreFriso ?? null,
      actividadEconomica: data.actividadEconomica ?? null,
      estadoContribuyente: data.estadoContribuyente ?? null,
      facturarANombre: data.facturarANombre ?? null,
      responsableExteminNombre: data.responsableExteminNombre ?? null,
      responsableExteminTelefono: data.responsableExteminTelefono ?? null,
      responsableExteminTipoDocumento: data.responsableExteminTipoDocumento ?? TIPOS_DOCUMENTO_PERSONA.DNI,
      responsableExteminDni: data.responsableExteminDni ?? null,
      responsableExteminEmail: data.responsableExteminEmail ?? null,
      responsablePagosNombre: data.responsablePagosNombre ?? null,
      responsablePagosTelefono: data.responsablePagosTelefono ?? null,
      responsablePagosTipoDocumento: data.responsablePagosTipoDocumento ?? TIPOS_DOCUMENTO_PERSONA.DNI,
      responsablePagosDni: data.responsablePagosDni ?? null,
      responsablePagosEmail: data.responsablePagosEmail ?? null,
      configCuotas: data.configCuotas ?? null,
      tipoComprobante: data.tipoComprobante ?? TIPOS_COMPROBANTE.FACTURA,
      sitioWeb: data.sitioWeb ?? null,
      representantesAdicionales: data.representantesAdicionales ?? [],
      estado: data.estado ?? ESTADOS_EMPRESA.ACTIVA,
      cuentaCreada: data.cuentaCreada ?? false,
      primerAccesoCompletado: data.primerAccesoCompletado ?? false,
      datosValidadosEn: data.datosValidadosEn ?? null,
      creadoPor: data.creadoPor ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.items.set(empresa.id, empresa);
    return empresa;
  }

  async listarPaginated(params: EmpresasListParams): Promise<EmpresasPaginatedResult> {
    this.listarCalls.push(params);
    const data = [...this.items.values()];
    return {
      data,
      total: data.length,
      page: params.page,
      perPage: params.perPage,
      totalPages: Math.max(1, Math.ceil(data.length / params.perPage)),
    };
  }

  async findById(id: string): Promise<EmpresaEntity | null> {
    return this.items.get(id) ?? null;
  }

  async findPaisesPendientes(limite = 50): Promise<EmpresaEntity[]> {
    return [...this.items.values()]
      .filter((empresa) => empresa.tipoDocumento === TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO && empresa.pais === "PE")
      .slice(0, limite);
  }

  async findByRuc(ruc: string): Promise<EmpresaEntity | null> {
    return [...this.items.values()].find((e) => e.ruc === ruc) ?? null;
  }

  async findBySieCode(sieCode: string): Promise<EmpresaEntity | null> {
    return [...this.items.values()].find((e) => e.sieCode === sieCode) ?? null;
  }

  async create(data: CrearEmpresaData): Promise<EmpresaEntity> {
    return this.seed(data);
  }

  async update(id: string, data: ActualizarEmpresaData): Promise<EmpresaEntity> {
    const actual = this.items.get(id);
    if (!actual) throw new Error("no existe");
    const actualizada = { ...actual, ...data, updatedAt: new Date("2026-09-30T13:00:00Z") } as EmpresaEntity;
    this.items.set(id, actualizada);
    return actualizada;
  }

  async replaceRepresentantesAdicionales(empresaId: string, representantes: Parameters<IEmpresaRepository["replaceRepresentantesAdicionales"]>[1]): Promise<void> {
    const actual = this.items.get(empresaId);
    if (!actual) return;
    this.items.set(empresaId, {...actual, representantesAdicionales: (representantes ?? []) as never });
  }
}

const INPUT_BASE = {
  ruc: "20601234567",
  razonSocial: "  Minera Cordillera S.A.C.  ",
  emailContacto: "contacto@mineracordillera.pe",
  emailFacturacion: "facturacion@mineracordillera.pe",
  representanteLegalNombre: "Jorge Quispe Ramos",
  representanteLegalDni: "45871233",
};

/** Repositorio de auth falso (solo lo que usa el servicio de empresas). */
function fakeAuthRepo(overrides: {
  existeEmail?: boolean;
  usuarioExistente?: boolean;
  rucExistente?: boolean;
  cuentaRuc?: { id: string; userId: string; email: string } | null;
  cuentaProvisional?: { id: string; userId: string; email: string } | null;
  cuentaEnOtraEmpresa?: { id: string; userId: string; email: string; empresaId: string } | null;
  empresaPortal?: { empresaId: string; primerAccesoCompletado: boolean } | null;
} = {}) {
  const llamadas = {
    creados: [] as unknown[],
    passwords: [] as string[],
    flags: [] as boolean[],
    emails: [] as Array<{ userId: string; email: string }>,
  };
  return {
    llamadas,
    existeEmail: vi.fn(async () => overrides.existeEmail ?? false),
    existeCuentaConRuc: vi.fn(async () => overrides.rucExistente ?? false),
    crearUsuario: vi.fn(async (data: unknown) => { llamadas.creados.push(data); }),
    findByEmail: vi.fn(async (email: string) => {
      if (overrides.cuentaProvisional && email === overrides.cuentaProvisional.email) return [overrides.cuentaProvisional];
      if (overrides.cuentaEnOtraEmpresa && email === overrides.cuentaEnOtraEmpresa.email) return [overrides.cuentaEnOtraEmpresa];
      return overrides.usuarioExistente ? [{ id: "ur-1", userId: "11111111-1111-4111-8111-111111111111", email: "cuenta@empresa.pe" }] : [];
    }),
    findByRuc: vi.fn(async () => (overrides.cuentaRuc ? [overrides.cuentaRuc] : [])),
    updatePerfil: vi.fn(async () => undefined),
    updatePassword: vi.fn(async (_id: string, password: string) => { llamadas.passwords.push(password); }),
    actualizarEmailCuenta: vi.fn(async (userId: string, email: string) => { llamadas.emails.push({ userId, email }); }),
    actualizarSieCodeDeEmpresa: vi.fn(async () => undefined),
    actualizarDatosUsuarioDeEmpresa: vi.fn(async () => undefined),
    marcarCambioPasswordRequerido: vi.fn(async (_email: string, requerido: boolean) => { llamadas.flags.push(requerido); }),
    estadoEmpresaPortal: vi.fn(async () => overrides.empresaPortal ?? null),
  };
}

/** Repositorio de roles falso (rol cliente fijo). */
function fakeRoleRepo() {
  return { findByNombre: vi.fn(async () => ({ id: "rol-cliente", nombre: "cliente", permisos: [] })) };
}

/** Cliente falso de personas de servicio-persona. */
function fakePersonaClient(overrides: { existente?: PersonaApi | null; creada?: PersonaApi | null } = {}) {
  return {
    buscarPorDocumento: vi.fn(async () => overrides.existente ?? null),
    buscarPersonas: vi.fn(async () => []),
    crearPersona: vi.fn(async (dto: NuevaPersonaApi) => overrides.creada ?? { sie_code: "P0000012345", ...dto }),
    actualizarPersona: vi.fn(async (sieCode: string, dto: NuevaPersonaApi) => ({ sie_code: sieCode, ...dto })),
    subirFoto: vi.fn(async () => undefined),
  };
}

/** Cliente falso de empresas de servicio-persona. */
function fakeEmpresaClient(overrides: { existente?: EmpresaApi | null; creada?: EmpresaApi | null } = {}) {
  return {
    buscarEmpresas: vi.fn(async () => []),
    buscarPorDocumento: vi.fn(async () => overrides.existente ?? null),
    crearEmpresa: vi.fn(async (dto: NuevaEmpresaApi) => overrides.creada ?? { sie_code: "E0000000123", ...dto }),
    actualizarEmpresa: vi.fn(async (sieCode: string, dto: NuevaEmpresaApi) => ({ sie_code: sieCode, ...dto })),
  };
}

/** Cliente falso de la consulta RENIEC (SUNAT/RENIEC externo). */
function fakeConsultaDocumento(overrides: { dni?: Record<string, unknown> | null } = {}) {
  return {
    consultarDni: vi.fn(async () => overrides.dni ?? null),
  };
}

function crearServicio(
  repo: IEmpresaRepository,
  auth: ReturnType<typeof fakeAuthRepo> = fakeAuthRepo(),
  roles: ReturnType<typeof fakeRoleRepo> = fakeRoleRepo(),
  personas: ReturnType<typeof fakePersonaClient> = fakePersonaClient(),
  empresas: ReturnType<typeof fakeEmpresaClient> = fakeEmpresaClient(),
  consultaDocumento: ReturnType<typeof fakeConsultaDocumento> = fakeConsultaDocumento(),
) {
  return new EmpresaApplicationService(
    repo,
    auth as unknown as IAuthRepository,
    roles as unknown as IRoleRepository,
    personas as unknown as IPersonaClient,
    empresas as unknown as IEmpresaClient,
    consultaDocumento as unknown as IConsultaDocumentoClient,
  );
}

describe("EmpresaApplicationService.crear", () => {
  it("crea la empresa normalizando datos y con defaults seguros", async () => {
    const repo = new FakeEmpresaRepo();
    const service = crearServicio(repo);

    const empresa = await service.crear(INPUT_BASE, "admin@iimp.org.pe");

    expect(empresa.razonSocial).toBe("Minera Cordillera S.A.C.");
    expect(empresa.ruc).toBe("20601234567");
    expect(empresa.tipoComprobante).toBe(TIPOS_COMPROBANTE.FACTURA);
    expect(empresa.estado).toBe(ESTADOS_EMPRESA.ACTIVA);
    expect(empresa.cuentaCreada).toBe(false);
    expect(empresa.primerAccesoCompletado).toBe(false);
    expect(empresa.creadoPor).toBe("admin@iimp.org.pe");
  });

  it("rechaza razon social vacia", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    await expect(service.crear({ ...INPUT_BASE, razonSocial: "   " }, null)).rejects.toMatchObject({
      status: 400,
    });
  });

  it("rechaza RUC que no tiene 11 digitos (cuando el tipo es RUC)", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    await expect(
      service.crear({ ...INPUT_BASE, tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC, ruc: "2060123456" }, null),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.crear({ ...INPUT_BASE, tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC, ruc: "2060123456A" }, null),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("crea una empresa no domiciliada (RUT) y la persiste con su tipo", async () => {
    const repo = new FakeEmpresaRepo();
    const service = crearServicio(repo);

    const creada = await service.crear(
      { ...INPUT_BASE, ruc: "fr48305461063", tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO },
      null,
    );

    expect(creada.ruc).toBe("FR48305461063");
    expect(creada.tipoDocumento).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
  });

  it("rechaza un RUC peruano registrado como RUT (quedaria extranjera y con boleta)", async () => {
    const repo = new FakeEmpresaRepo();
    const service = crearServicio(repo);

    await expect(
      service.crear({ ...INPUT_BASE, ruc: "20545481333", tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO }, null),
    ).rejects.toMatchObject({ status: 400, message: EMPRESA_DOCUMENTO_MENSAJES.RUC_PERUANO_COMO_RUT });
    expect(await repo.findByRuc("20545481333")).toBeNull();
  });

  it("rechaza RUC duplicado con 409", async () => {
    const repo = new FakeEmpresaRepo();
    repo.seed({ ruc: "20601234567", razonSocial: "Existente S.A.C." });
    const service = crearServicio(repo);

    await expect(service.crear(INPUT_BASE, null)).rejects.toMatchObject({
      status: 409,
      code: API_ERROR_CODES.CONFLICT,
    });
  });

  it("rechaza correos invalidos", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    await expect(
      service.crear({ ...INPUT_BASE, emailContacto: "correo-malo" }, null),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("rechaza tipo de comprobante invalido y acepta boleta", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    await expect(
      service.crear({ ...INPUT_BASE, tipoComprobante: "nota-credito" }, null),
    ).rejects.toMatchObject({ status: 400 });

    const empresa = await service.crear({ ...INPUT_BASE, tipoComprobante: TIPOS_COMPROBANTE.BOLETA }, null);
    expect(empresa.tipoComprobante).toBe(TIPOS_COMPROBANTE.BOLETA);
  });

  it("alimenta servicio-persona: guarda el sie_code de la empresa creada en la fuente", async () => {
    const repo = new FakeEmpresaRepo();
    const empresas = fakeEmpresaClient();
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient(), empresas);

    const empresa = await service.crear({ ...INPUT_BASE, direccionFiscal: "Av. Los Ingenieros 245", telefono: "+51987654321" }, null);

    expect(empresas.crearEmpresa).toHaveBeenCalledWith(expect.objectContaining({
      documento: "20601234567",
      id_tipo_documento: TIPOS_DOCUMENTO_EMPRESA.RUC,
      pais: UBIGEO_PAIS_PERU,
    }));
    expect(empresa.sieCode).toBe("E0000000123");
  });

  it("alimenta servicio-persona: reutiliza la empresa existente sin crearla", async () => {
    const repo = new FakeEmpresaRepo();
    const empresas = fakeEmpresaClient({
      existente: {
        sie_code: "E9",
        nombre: "Minera Cordillera S.A.C.",
        direccion: "Av. Los Ingenieros 245",
        correo: INPUT_BASE.emailContacto,
        telefono: "+51987654321",
      },
    });
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient(), empresas);

    const empresa = await service.crear({ ...INPUT_BASE, direccionFiscal: "Av. Los Ingenieros 245", telefono: "+51987654321" }, null);

    expect(empresas.crearEmpresa).not.toHaveBeenCalled();
    expect(empresas.actualizarEmpresa).not.toHaveBeenCalled();
    expect(empresa.sieCode).toBe("E9");
  });

  it("si la fuente falla, la ficha local se crea igual sin sie_code", async () => {
    const repo = new FakeEmpresaRepo();
    const empresas = fakeEmpresaClient();
    empresas.crearEmpresa.mockRejectedValueOnce(new Error("fuente no disponible"));
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient(), empresas);

    const empresa = await service.crear({ ...INPUT_BASE, direccionFiscal: "Av. Los Ingenieros 245", telefono: "+51987654321" }, null);

    expect(empresa.sieCode).toBeNull();
  });

  it("usa el sieCode del padron sin consultar ni crear en la fuente", async () => {
    const repo = new FakeEmpresaRepo();
    const empresas = fakeEmpresaClient();
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient(), empresas);

    const empresa = await service.crear({ ...INPUT_BASE, sieCode: "E0000003804", direccionFiscal: "Av. Los Ingenieros 245", telefono: "+51987654321" }, null);

    expect(empresas.buscarPorDocumento).not.toHaveBeenCalled();
    expect(empresas.crearEmpresa).not.toHaveBeenCalled();
    expect(empresa.sieCode).toBe("E0000003804");
  });

  it("guarda el pais ISO de la empresa y usa PE por defecto", async () => {
    const repo = new FakeEmpresaRepo();
    const service = crearServicio(repo);

    const conPais = await service.crear({ ...INPUT_BASE, pais: "us" }, null);
    const porDefecto = await service.crear({ ...INPUT_BASE, ruc: "20551122334", razonSocial: "Otra S.A.C." }, null);

    expect(conPais.pais).toBe("US");
    expect(porDefecto.pais).toBe("PE");
  });

  it("rechaza un pais que no sea codigo ISO de 2 letras", async () => {
    const repo = new FakeEmpresaRepo();
    const service = crearServicio(repo);

    await expect(service.crear({ ...INPUT_BASE, pais: "Peru" }, null)).rejects.toMatchObject({
      status: 400,
    });
  });

  it("asegura al representante: reutiliza (y actualiza si difiere) la persona existente por DNI", async () => {
    const repo = new FakeEmpresaRepo();
    const personas = fakePersonaClient({ existente: { sie_code: "P0000000009", documento: "45871233" } });
    const consulta = fakeConsultaDocumento({ dni: { apellidoPaterno: "QUISPE", apellidoMaterno: "RAMOS", nombres: "JORGE" } });
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), personas, fakeEmpresaClient({ existente: { sie_code: "E1" } }), consulta);

    await service.crear(INPUT_BASE, null);

    expect(consulta.consultarDni).toHaveBeenCalledWith("45871233");
    expect(personas.buscarPorDocumento).toHaveBeenCalledWith("45871233", TIPOS_DOCUMENTO_PERSONA.DNI);
    expect(personas.crearPersona).not.toHaveBeenCalled();
    expect(personas.actualizarPersona).toHaveBeenCalledWith("P0000000009", expect.objectContaining({
      apellido_paterno: "QUISPE",
      nombres: "JORGE",
    }));
  });

  it("asegura al representante: crea la persona con los datos de RENIEC si no existe", async () => {
    const repo = new FakeEmpresaRepo();
    const personas = fakePersonaClient();
    const consulta = fakeConsultaDocumento({ dni: { apellidoPaterno: "QUISPE", apellidoMaterno: "RAMOS", nombres: "JORGE" } });
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), personas, fakeEmpresaClient({ existente: { sie_code: "E1" } }), consulta);

    await service.crear(INPUT_BASE, null);

    expect(consulta.consultarDni).toHaveBeenCalledWith("45871233");
    expect(personas.crearPersona).toHaveBeenCalledWith(expect.objectContaining({
      apellido_paterno: "QUISPE",
      apellido_materno: "RAMOS",
      nombres: "JORGE",
      id_tipo_documento: TIPOS_DOCUMENTO_PERSONA.DNI,
      documento: "45871233",
    }));
  });

  it("guarda el sie_code del representante en la ficha al asegurarlo en la fuente", async () => {
    const repo = new FakeEmpresaRepo();
    const personas = fakePersonaClient();
    const consulta = fakeConsultaDocumento({ dni: { apellidoPaterno: "QUISPE", apellidoMaterno: "RAMOS", nombres: "JORGE" } });
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), personas, fakeEmpresaClient({ existente: { sie_code: "E1" } }), consulta);

    const empresa = await service.crear(INPUT_BASE, null);

    expect(empresa.representanteSieCode).toBe("P0000012345");
  });

  it("sube la foto del representante a la fuente (bytes) cuando hay imagen valida", async () => {
    const repo = new FakeEmpresaRepo();
    const personas = fakePersonaClient();
    const consulta = fakeConsultaDocumento({ dni: { apellidoPaterno: "QUISPE", apellidoMaterno: "RAMOS", nombres: "JORGE" } });
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), personas, fakeEmpresaClient({ existente: { sie_code: "E1" } }), consulta);

    await service.crear({ ...INPUT_BASE, representanteFotoUrl: "/uploads/rep.jpg" }, null);

    expect(personas.subirFoto).toHaveBeenCalledWith("P0000012345", expect.any(Buffer), "image/jpeg");
  });

  it("vincula al representante (usuario local) con la empresa como en perfil", async () => {
    const repo = new FakeEmpresaRepo();
    const auth = fakeAuthRepo({ usuarioExistente: true });
    const service = crearServicio(repo, auth, fakeRoleRepo(), fakePersonaClient(), fakeEmpresaClient({ existente: { sie_code: "E1" } }));

    const empresa = await service.crear(
      { ...INPUT_BASE, direccionFiscal: "Av. Los Ingenieros 245", telefono: "+51987654321", representanteCorreo: "rep@empresa.pe" },
      null,
    );

    expect(auth.findByEmail).toHaveBeenCalledWith("rep@empresa.pe");
    expect(empresa.representanteUserId).toBe("11111111-1111-4111-8111-111111111111");
    expect(auth.updatePerfil).toHaveBeenCalledWith("rep@empresa.pe", expect.objectContaining({
      idEmpresa: "E1",
      nombreEmpresa: "Minera Cordillera S.A.C.",
      empresaId: empresa.id,
    }));
  });

  it("sin avisos cuando la cuenta del representante no pertenece a otra empresa", async () => {
    const repo = new FakeEmpresaRepo();
    const auth = fakeAuthRepo({ usuarioExistente: true });
    const service = crearServicio(repo, auth, fakeRoleRepo(), fakePersonaClient(), fakeEmpresaClient({ existente: { sie_code: "E1" } }));

    const { empresa, avisos } = await service.crearConAvisos(
      { ...INPUT_BASE, direccionFiscal: "Av. Los Ingenieros 245", telefono: "+51987654321", representanteCorreo: "rep@empresa.pe" },
      null,
    );

    expect(avisos).toEqual([]);
    expect(empresa.representanteUserId).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("no mueve la cuenta del representante que ya pertenece a otra empresa y lo avisa", async () => {
    const repo = new FakeEmpresaRepo();
    const otra = repo.seed({ ruc: "20318171701", razonSocial: "J.CH.COMERCIAL S.A." });
    const auth = fakeAuthRepo({
      cuentaEnOtraEmpresa: { id: "ur-jch", userId: "user-jch", email: "rep@grupo.pe", empresaId: otra.id },
    });
    const service = crearServicio(repo, auth, fakeRoleRepo(), fakePersonaClient(), fakeEmpresaClient({ existente: { sie_code: "E1" } }));

    const { empresa, avisos } = await service.crearConAvisos(
      { ...INPUT_BASE, direccionFiscal: "Av. Los Ingenieros 245", telefono: "+51987654321", representanteCorreo: "rep@grupo.pe" },
      null,
    );

    expect(auth.updatePerfil).not.toHaveBeenCalled();
    expect(empresa.representanteUserId).toBeNull();
    expect(avisos).toEqual([
      MENSAJES_ALTA_EMPRESA.CUENTA_REPRESENTANTE_EN_OTRA_EMPRESA("rep@grupo.pe", "J.CH.COMERCIAL S.A. (20318171701)"),
    ]);
  });

  it("sin datos minimos (direccion/telefono) no consulta la fuente", async () => {
    const empresas = fakeEmpresaClient();
    const service = crearServicio(new FakeEmpresaRepo(), fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient(), empresas);

    await service.crear(INPUT_BASE, null);

    expect(empresas.buscarPorDocumento).not.toHaveBeenCalled();
    expect(empresas.crearEmpresa).not.toHaveBeenCalled();
  });
});

describe("EmpresaApplicationService.actualizar", () => {
  it("404 si la empresa no existe", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    await expect(service.actualizar("no-existe", { razonSocial: "X S.A.C." })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("actualiza solo los campos enviados", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({
      ruc: "20601234567",
      razonSocial: "Minera Cordillera S.A.C.",
      emailFacturacion: "viejo@mineracordillera.pe",
    });
    const service = crearServicio(repo);

    const empresa = await service.actualizar(creada.id, { emailFacturacion: "nuevo@mineracordillera.pe" });

    expect(empresa.emailFacturacion).toBe("nuevo@mineracordillera.pe");
    expect(empresa.razonSocial).toBe("Minera Cordillera S.A.C.");
  });

  it("no deja pasar a RUT una empresa con RUC peruano (con o sin documento en la edicion)", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20545481333", razonSocial: "ME ELECMETAL COMERCIAL PERU S.A.C" });
    const service = crearServicio(repo);

    await expect(
      service.actualizar(creada.id, { ruc: "20545481333", tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO }),
    ).rejects.toMatchObject({ status: 400, message: EMPRESA_DOCUMENTO_MENSAJES.RUC_PERUANO_COMO_RUT });
    await expect(
      service.actualizar(creada.id, { tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO }),
    ).rejects.toMatchObject({ status: 400, message: EMPRESA_DOCUMENTO_MENSAJES.RUC_PERUANO_COMO_RUT });
  });

  it("corrige a RUC una empresa con RUC peruano registrada como RUT", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({
      ruc: "20545481333",
      razonSocial: "ME ELECMETAL COMERCIAL PERU S.A.C",
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO,
    });
    const service = crearServicio(repo);

    const empresa = await service.actualizar(creada.id, { tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC });

    expect(empresa.tipoDocumento).toBe(TIPOS_DOCUMENTO_EMPRESA.RUC);
  });

  it("actualiza el pais de la empresa", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C." });
    const service = crearServicio(repo);

    const empresa = await service.actualizar(creada.id, { pais: "cl" });

    expect(empresa.pais).toBe("CL");
  });

  it("guarda representantes adicionales al actualizar la empresa", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C." });
    const service = crearServicio(repo);

    const empresa = await service.actualizar(creada.id, {
      representantesAdicionales: [{
        nombre: "Corinne Schirmer",
        tipoDocumento: TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
        documento: "49101193",
        correo: "Correo@correo.com",
        celular: "+51 987 654 321",
        direccion: "Av. Arequipa 1250, Lince",
      }],
    });

    expect(empresa.representantesAdicionales).toHaveLength(1);
    expect(empresa.representantesAdicionales?.[0]).toMatchObject({
      nombre: "Corinne Schirmer",
      documento: "49101193",
    });
  });

  it("actualiza el vinculo del representante al cambiar su correo", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C." });
    const service = crearServicio(repo, fakeAuthRepo({ usuarioExistente: true }));

    const empresa = await service.actualizar(creada.id, {
      representanteCorreo: "nuevo.representante@mineracordillera.pe",
    });

    expect(empresa.representanteUserId).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("conserva el vinculo si el correo nuevo no tiene cuenta pero la cuenta actual es de la misma empresa", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C.", representanteUserId: "user-prov" });
    const auth = fakeAuthRepo({
      cuentaRuc: { id: "ur-1", userId: "user-prov", email: "acceso-20601234567@acceso.iimp", empresaId: creada.id } as never,
    });
    const service = crearServicio(repo, auth);

    const empresa = await service.actualizar(creada.id, { representanteCorreo: "rep@mineracordillera.pe" });

    expect(empresa.representanteUserId).toBe("user-prov");
  });

  it("limpia el vinculo si el correo nuevo no tiene cuenta y la cuenta actual no es de la empresa", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C.", representanteUserId: "user-ajeno" });
    const service = crearServicio(repo, fakeAuthRepo());

    const empresa = await service.actualizar(creada.id, { representanteCorreo: "rep@mineracordillera.pe" });

    expect(empresa.representanteUserId).toBeNull();
  });

  it("rechaza cambiar el RUC al de otra empresa", async () => {
    const repo = new FakeEmpresaRepo();
    repo.seed({ ruc: "20601234567", razonSocial: "Uno S.A.C." });
    const dos = repo.seed({ ruc: "20551122334", razonSocial: "Dos S.A.C." });
    const service = crearServicio(repo);

    await expect(service.actualizar(dos.id, { ruc: "20601234567" })).rejects.toMatchObject({ status: 409 });
  });
});

describe("EmpresaApplicationService.configurarCuotas", () => {
  it("guarda y elimina el cronograma personalizado", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C." });
    const service = crearServicio(repo);
    const config = { maxCuotas: 2, fechas: ["2099-01-15", "2099-06-15"], porcentajes: [60, 40] };

    const conConfig = await service.configurarCuotas(creada.id, config);
    expect(conConfig.configCuotas).toEqual(config);

    const sinConfig = await service.configurarCuotas(creada.id, null);
    expect(sinConfig.configCuotas).toBeNull();
  });

  it("rechaza cantidades, fechas o porcentajes invalidos", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C." });
    const service = crearServicio(repo);

    await expect(
      service.configurarCuotas(creada.id, { maxCuotas: 2, fechas: ["2099-01-15"] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.configurarCuotas(creada.id, { maxCuotas: 2, fechas: ["2099-06-15", "2099-01-15"] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.configurarCuotas(creada.id, { maxCuotas: 1, fechas: ["2020-01-15"] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.configurarCuotas(creada.id, {
        maxCuotas: 2,
        fechas: ["2099-01-15", "2099-06-15"],
        porcentajes: [50, 40],
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("EmpresaApplicationService estados", () => {
  it("cambia a inactiva y rechaza estados invalidos", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C." });
    const service = crearServicio(repo);

    const inactiva = await service.cambiarEstado(creada.id, ESTADOS_EMPRESA.INACTIVA);
    expect(inactiva.estado).toBe(ESTADOS_EMPRESA.INACTIVA);

    await expect(service.cambiarEstado(creada.id, "borrada")).rejects.toMatchObject({ status: 400 });
  });

  it("marca cuenta creada y datos validados", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C." });
    const service = crearServicio(repo);

    const conCuenta = await service.marcarCuentaCreada(creada.id);
    expect(conCuenta.cuentaCreada).toBe(true);

    const validada = await service.marcarDatosValidados(creada.id);
    expect(validada.primerAccesoCompletado).toBe(true);
    expect(validada.datosValidadosEn).toBeInstanceOf(Date);
  });
});

describe("EmpresaApplicationService.listar", () => {
  it("delega la paginacion y busqueda al repositorio", async () => {
    const repo = new FakeEmpresaRepo();
    repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C." });
    const service = crearServicio(repo);

    const resultado = await service.listar({ page: 2, perPage: 10, search: "cordillera" });

    expect(resultado.total).toBe(1);
    expect(repo.listarCalls[0]).toEqual({ page: 2, perPage: 10, search: "cordillera" });
  });
});

describe("EmpresaApplicationService autorizacion (capa de aplicacion)", () => {
  it("autorizarLectura permite empresas:view y admin:full; rechaza sin permiso", () => {
    const service = crearServicio(new FakeEmpresaRepo());

    expect(() => service.autorizarLectura([PERMISSIONS.EMPRESAS_VIEW])).not.toThrow();
    expect(() => service.autorizarLectura([PERMISSIONS.ADMIN_FULL])).not.toThrow();
    expect(() => service.autorizarLectura([PERMISSIONS.PAGOS_VIEW])).toThrowError(
      expect.objectContaining({ status: 403 }),
    );
  });

  it("autorizarGestion permite empresas:manage y admin:full; rechaza view-only", () => {
    const service = crearServicio(new FakeEmpresaRepo());

    expect(() => service.autorizarGestion([PERMISSIONS.EMPRESAS_MANAGE])).not.toThrow();
    expect(() => service.autorizarGestion([PERMISSIONS.ADMIN_FULL])).not.toThrow();
    expect(() => service.autorizarGestion([PERMISSIONS.EMPRESAS_VIEW])).toThrowError(
      expect.objectContaining({ status: 403 }),
    );
  });
});

const FILA_BASE: FilaCargaEmpresa = {
  numero: 2,
  tipoDocumento: "",
  ruc: "20601234567",
  razonSocial: "Minera Cordillera S.A.C.",
  nombreComercial: "",
  direccionFiscal: "Av. Los Ingenieros 245, Lima",
  telefono: "",
  emailContacto: "contacto@mineracordillera.pe",
  emailFacturacion: "",
  representanteLegalNombre: "Jorge Quispe Ramos",
  representanteLegalDni: "45871233",
  tipoComprobante: "factura",
  sitioWeb: "",
};

describe("EmpresaApplicationService.importarCarga (carga masiva: solo empresas)", () => {
  it("completa desde servicio-persona sin crear empresas en la fuente (crea la ficha local)", async () => {
    const repo = new FakeEmpresaRepo();
    const personas = fakePersonaClient();
    const empresas = fakeEmpresaClient();
    const consulta = fakeConsultaDocumento();
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), personas, empresas, consulta);

    const r = await service.importarCarga([FILA_BASE], "admin@iimp.org.pe");

    expect(r.creadas).toBe(1);
    expect(empresas.buscarPorDocumento).toHaveBeenCalled();
    expect(empresas.crearEmpresa).not.toHaveBeenCalled();
    expect(personas.buscarPorDocumento).not.toHaveBeenCalled();
    expect(consulta.consultarDni).not.toHaveBeenCalled();
    const ficha = await repo.findByRuc("20601234567");
    expect(ficha?.sieCode).toBeNull();
  });
});

describe("EmpresaApplicationService.previsualizarCarga", () => {
  it("marca como lista una fila completa", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas, resumen } = await service.previsualizarCarga([FILA_BASE]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.LISTA);
    expect(resumen).toEqual({ listas: 1, advertencias: 0, errores: 0 });
  });

  it("marca error por razon social vacia y RUC invalido", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas, resumen } = await service.previsualizarCarga([
      { ...FILA_BASE, tipoDocumento: "RUC", razonSocial: "  ", ruc: "123" },
    ]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.ERROR);
    expect(filas[0]?.mensajes.join(" ")).toContain("Razon social obligatoria");
    expect(filas[0]?.mensajes.join(" ")).toContain("RUC invalido");
    expect(resumen.errores).toBe(1);
  });

  it("detecta duplicados dentro del archivo", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas } = await service.previsualizarCarga([
      FILA_BASE,
      { ...FILA_BASE, numero: 3, ruc: "206-01234567" },
    ]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.LISTA);
    expect(filas[1]?.estado).toBe(ESTADOS_FILA_CARGA.ERROR);
    expect(filas[1]?.mensajes.join(" ")).toContain("Duplicado en el archivo (fila 2)");
  });

  it("detecta RUC ya registrado en la base de datos (advertencia: se reutiliza)", async () => {
    const repo = new FakeEmpresaRepo();
    repo.seed({ ruc: "20601234567", razonSocial: "Existente S.A.C." });
    const service = crearServicio(repo);

    const { filas } = await service.previsualizarCarga([FILA_BASE]);
    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.ADVERTENCIA);
    expect(filas[0]?.mensajes.join(" ")).toContain("Documento ya registrado: Existente S.A.C.");
  });

  it("marca tieneCuenta cuando la empresa ya tiene cuenta de acceso (no se ofrece crearla)", async () => {
    const repo = new FakeEmpresaRepo();
    repo.seed({ ruc: "20601234567", razonSocial: "Existente S.A.C.", cuentaCreada: true });
    const service = crearServicio(repo);

    const { filas } = await service.previsualizarCarga([FILA_BASE]);

    expect(filas[0]?.tieneCuenta).toBe(true);
    expect(filas[0]?.mensajes.join(" ")).toContain("su cuenta de acceso ya existe");
  });

  it("solo con RUC: completa razon social y contacto desde servicio-persona", async () => {
    const repo = new FakeEmpresaRepo();
    const empresas = fakeEmpresaClient({
      existente: { sie_code: "E0000000999", nombre: "Fuente S.A.C.", direccion: "Av. Fuente 123", correo: "contacto@fuente.pe", telefono: "999888777" },
    });
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient(), empresas);

    const { filas } = await service.previsualizarCarga([{ ...FILA_BASE, razonSocial: "", direccionFiscal: "", telefono: "", emailContacto: "" }]);

    expect(filas[0]?.razonSocial).toBe("Fuente S.A.C.");
    expect(filas[0]?.direccionFiscal).toBe("Av. Fuente 123");
    expect(filas[0]?.telefono).toBe("999888777");
    expect(filas[0]?.emailContacto).toBe("contacto@fuente.pe");
    expect(filas[0]?.sieCode).toBe("E0000000999");
    expect(filas[0]?.mensajes.join(" ")).toContain("Completado desde servicio-persona");
    expect(filas[0]?.estado).not.toBe(ESTADOS_FILA_CARGA.ERROR);
  });

  it("advierte cuando faltan datos contractuales", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas, resumen } = await service.previsualizarCarga([
      { ...FILA_BASE, direccionFiscal: "", representanteLegalNombre: "", representanteLegalDni: "" },
    ]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.ADVERTENCIA);
    expect(filas[0]?.mensajes.join(" ")).toContain("Faltan datos contractuales");
    expect(resumen.advertencias).toBe(1);
  });

  it("marca error con tipo de comprobante invalido", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas } = await service.previsualizarCarga([{ ...FILA_BASE, tipoComprobante: "nota-credito" }]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.ERROR);
    expect(filas[0]?.mensajes.join(" ")).toContain("Tipo de comprobante invalido");
  });

  it("acepta un RUT no domiciliado (autodetectado) y lo marca con su tipo", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas } = await service.previsualizarCarga([
      { ...FILA_BASE, ruc: "FR48305461063", razonSocial: "RBL REI SAS" },
    ]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.LISTA);
    expect(filas[0]?.tipoDocumento).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
    expect(filas[0]?.ruc).toBe("FR48305461063");
  });

  it("advierte un documento numerico no-RUC sin tipo explicito", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas } = await service.previsualizarCarga([{ ...FILA_BASE, ruc: "1234567890" }]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.ADVERTENCIA);
    expect(filas[0]?.mensajes.join(" ")).toContain("se interpreto como RUT/no domiciliado");
    expect(filas[0]?.tipoDocumento).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
  });

  it("rechaza un tipo de documento desconocido", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas } = await service.previsualizarCarga([{ ...FILA_BASE, tipoDocumento: "PAS" }]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.ERROR);
    expect(filas[0]?.mensajes.join(" ")).toContain("Tipo de documento invalido");
  });

  it("el tipo explicito RUT fuerza no domiciliado aunque el documento sea numerico", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas } = await service.previsualizarCarga([
      { ...FILA_BASE, tipoDocumento: "RUT", ruc: "903200006", razonSocial: "Compania Electro Metalurgica S.A." },
    ]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.LISTA);
    expect(filas[0]?.tipoDocumento).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
  });

  it("marca con error un RUC peruano declarado RUT", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    const { filas } = await service.previsualizarCarga([
      { ...FILA_BASE, tipoDocumento: "RUT", ruc: "20604904995", razonSocial: "Antidesgaste Peru SAC" },
    ]);

    expect(filas[0]?.estado).toBe(ESTADOS_FILA_CARGA.ERROR);
    expect(filas[0]?.mensajes).toContain(EMPRESA_DOCUMENTO_MENSAJES.RUC_PERUANO_COMO_RUT);
  });

  it("rechaza archivo sin filas y con mas de 500 filas", async () => {
    const service = crearServicio(new FakeEmpresaRepo());
    await expect(service.previsualizarCarga([])).rejects.toMatchObject({ status: 400 });

    const muchas = Array.from({ length: 501 }, (_, i) => ({ ...FILA_BASE, numero: i + 2, ruc: `20601234${String(i).padStart(3, "0")}` }));
    await expect(service.previsualizarCarga(muchas)).rejects.toMatchObject({ status: 400 });
  });
});

describe("EmpresaApplicationService.importarCarga", () => {
  it("crea listas y advertencias, y omite las filas con error", async () => {
    const repo = new FakeEmpresaRepo();
    const service = crearServicio(repo);

    const resultado = await service.importarCarga(
      [
        FILA_BASE,
        { ...FILA_BASE, numero: 3, ruc: "20551122334", razonSocial: "Constructora Andina S.A.", representanteLegalNombre: "" },
        { ...FILA_BASE, numero: 4, tipoDocumento: "RUC", ruc: "20", razonSocial: "RUC Malo S.A.C." },
      ],
      "admin@iimp.org.pe",
    );

    expect(resultado).toEqual({ creadas: 2, omitidas: 1 });
    expect((await repo.findByRuc("20601234567"))?.razonSocial).toBe("Minera Cordillera S.A.C.");
    expect((await repo.findByRuc("20551122334"))?.creadoPor).toBe("admin@iimp.org.pe");
  });

  it("importa una empresa con RUT persistiendo su tipo de documento", async () => {
    const repo = new FakeEmpresaRepo();
    const service = crearServicio(repo);

    const resultado = await service.importarCarga(
      [{ ...FILA_BASE, ruc: "FR48305461063", tipoDocumento: "RUT", razonSocial: "RBL REI SAS" }],
      null,
    );

    expect(resultado.creadas).toBe(1);
    const ficha = await repo.findByRuc("FR48305461063");
    expect(ficha?.tipoDocumento).toBe(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO);
  });

  it("no vuelve a crear ni pisa una empresa ya registrada (se omite con su ficha intacta)", async () => {
    const repo = new FakeEmpresaRepo();
    repo.seed({ ruc: "20601234567", razonSocial: "Existente S.A.C." });
    const service = crearServicio(repo);

    const resultado = await service.importarCarga(
      [{ ...FILA_BASE, razonSocial: "Nombre Nuevo S.A.C." }],
      "admin@iimp.org.pe",
    );

    expect(resultado).toEqual({ creadas: 0, omitidas: 1 });
    const ficha = await repo.findByRuc("20601234567");
    expect(ficha?.razonSocial).toBe("Existente S.A.C.");
  });
});

describe("EmpresaApplicationService.crearCuenta", () => {
  const empresaBase = {
    ruc: "20601234567",
    razonSocial: "Minera Cordillera S.A.C.",
    emailContacto: "contacto@mineracordillera.pe",
    representanteLegalNombre: "Jorge Quispe Ramos",
    telefono: "999888777",
  };

  it("crea la cuenta SOLO con RUC (usuario provisional) sin enviar correo", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaBase);
    const auth = fakeAuthRepo();
    const service = crearServicio(repo, auth);

    const resultado = await service.crearCuenta(creada.id);

    expect(resultado.email).toBe("acceso-20601234567@acceso.iimp");
    expect(resultado.usuario).toBe("20601234567");
    expect(resultado.passwordTemporal).toBe("TempPass123");
    expect(resultado.emailEnviado).toBeNull();
    expect(auth.llamadas.creados).toHaveLength(1);
    const datos = auth.llamadas.creados[0] as Record<string, unknown>;
    expect(datos.userId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(datos.empresaId).toBe(creada.id);
    expect(datos.debeCambiarPassword).toBe(true);
    expect(datos.roleId).toBe("rol-cliente");
    expect((await repo.findById(creada.id))?.cuentaCreada).toBe(true);
  });

  it("crea la cuenta vinculada al representante legal (sie_code) y a la empresa (SIE)", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ...empresaBase, representanteLegalDni: "45871233", sieCode: "E0000000123" });
    const auth = fakeAuthRepo();
    const personas = fakePersonaClient();
    const consulta = fakeConsultaDocumento({ dni: { apellidoPaterno: "QUISPE", apellidoMaterno: "RAMOS", nombres: "JORGE" } });
    const service = crearServicio(repo, auth, fakeRoleRepo(), personas, fakeEmpresaClient(), consulta);

    await service.crearCuenta(creada.id);

    expect(personas.buscarPorDocumento).toHaveBeenCalledWith("45871233", TIPOS_DOCUMENTO_PERSONA.DNI);
    const datos = auth.llamadas.creados[0] as Record<string, unknown>;
    expect(datos.sieCode).toBe("P0000012345");
    expect(datos.idEmpresa).toBe("E0000000123");
    expect(datos.empresaId).toBe(creada.id);
    expect(datos.ruc).toBe("20601234567");
  });

  it("crea cuentas en lote por documento (crearCuentasPorDocumento): reporta creadas y omitidas", async () => {
    const repo = new FakeEmpresaRepo();
    repo.seed(empresaBase);
    const service = crearServicio(repo);

    const r = await service.crearCuentasPorDocumento([
      { tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC, documento: "20601234567" },
      { tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC, documento: "20123456789" },
    ]);

    expect(r.creadas).toBe(1);
    expect(r.omitidas).toBe(1);
    expect(r.resultados[0]?.usuario).toBe("20601234567");
    expect(r.resultados[0]?.passwordTemporal).toBe("TempPass123");
    expect(r.resultados[1]?.error).toContain("No existe la ficha local");
  });

  it("crea la cuenta de una empresa con RUT (usuario provisional con el documento)", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ...empresaBase, ruc: "FR48305461063", tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO });
    const auth = fakeAuthRepo();
    const service = crearServicio(repo, auth);

    const r = await service.crearCuentasPorDocumento([
      { tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, documento: "fr48305461063" },
    ]);

    expect(r.creadas).toBe(1);
    expect(r.resultados[0]?.usuario).toBe("FR48305461063");
    const datos = auth.llamadas.creados[0] as Record<string, unknown>;
    expect(datos.email).toBe("acceso-fr48305461063@acceso.iimp");
    expect(datos.ruc).toBe("FR48305461063");
    expect(datos.empresaId).toBe(creada.id);
  });

  it("recorta el telefono de la fuente a 20 caracteres (varchar de user_role)", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ...empresaBase, telefono: "51-1-012034200 Anx: 4263" });
    const auth = fakeAuthRepo();
    const service = crearServicio(repo, auth);

    await service.crearCuenta(creada.id);

    const datos = auth.llamadas.creados[0] as Record<string, unknown>;
    expect(datos.telefono).toBe("51-1-012034200 4263");
  });

  it("409 si la cuenta ya fue creada", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ...empresaBase, cuentaCreada: true });
    const service = crearServicio(repo);

    await expect(service.crearCuenta(creada.id)).rejects.toMatchObject({ status: 409 });
  });

  it("409 si el correo ya tiene una cuenta habilitada", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaBase);
    const auth = fakeAuthRepo({ existeEmail: true });
    const service = crearServicio(repo, auth);

    await expect(service.crearCuenta(creada.id)).rejects.toMatchObject({ status: 409 });
  });

  it("409 si el RUC ya tiene una cuenta habilitada (no re-crear cuentas)", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaBase);
    const auth = fakeAuthRepo({ rucExistente: true });
    const service = crearServicio(repo, auth);

    await expect(service.crearCuenta(creada.id)).rejects.toMatchObject({ status: 409 });
    expect(auth.crearUsuario).not.toHaveBeenCalled();
  });
});

describe("EmpresaApplicationService.reenviarCredenciales", () => {
  it("regenera la contrasena y exige el cambio en el proximo ingreso", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({
      ruc: "20601234567",
      razonSocial: "Minera Cordillera S.A.C.",
      emailContacto: "contacto@mineracordillera.pe",
      cuentaCreada: true,
      primerAccesoCompletado: true,
    });
    const auth = fakeAuthRepo({ usuarioExistente: true });
    const service = crearServicio(repo, auth);

    const resultado = await service.reenviarCredenciales(creada.id);

    expect(resultado.emailEnviado).toBe(true);
    expect(auth.llamadas.passwords).toEqual(["hash:TempPass123"]);
    expect(auth.llamadas.flags).toEqual([true]);
    expect((await repo.findById(creada.id))?.primerAccesoCompletado).toBe(false);
  });

  it("sincroniza la cuenta con el correo actual del representante antes de reenviar", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({
      ruc: "20512780114",
      razonSocial: "CICSA PERU S.A.C.",
      representanteCorreo: "Kuyllur.marketing@gmail.com",
      cuentaCreada: true,
    });
    const auth = fakeAuthRepo({
      cuentaRuc: { id: "ur-1", userId: "user-1", email: "m.medinam@condumex.com.mx" },
    });
    const service = crearServicio(repo, auth);

    const resultado = await service.reenviarCredenciales(creada.id);

    expect(auth.actualizarEmailCuenta).toHaveBeenCalledWith("user-1", "kuyllur.marketing@gmail.com");
    expect(auth.llamadas.flags).toEqual([true]);
    expect(resultado.email).toBe("kuyllur.marketing@gmail.com");
    expect(resultado.emailEnviado).toBe(true);
  });

  it("409 si el correo actual del representante ya pertenece a otra cuenta", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({
      ruc: "20512780114",
      razonSocial: "CICSA PERU S.A.C.",
      representanteCorreo: "Kuyllur.marketing@gmail.com",
      cuentaCreada: true,
    });
    const auth = fakeAuthRepo({
      cuentaRuc: { id: "ur-1", userId: "user-1", email: "m.medinam@condumex.com.mx" },
      existeEmail: true,
    });
    const service = crearServicio(repo, auth);

    await expect(service.reenviarCredenciales(creada.id)).rejects.toMatchObject({ status: 409 });
    expect(auth.actualizarEmailCuenta).not.toHaveBeenCalled();
    expect(auth.llamadas.passwords).toHaveLength(0);
  });

  it("409 si la empresa aun no tiene cuenta y 404 si la cuenta no existe", async () => {
    const repo = new FakeEmpresaRepo();
    const sinCuenta = repo.seed({ ruc: "20601234567", razonSocial: "Sin Cuenta S.A.C.", emailContacto: "x@empresa.pe" });
    const service = crearServicio(repo);
    await expect(service.reenviarCredenciales(sinCuenta.id)).rejects.toMatchObject({ status: 409 });

    const conCuenta = repo.seed({ ruc: "20551122334", razonSocial: "Con Cuenta S.A.C.", emailContacto: "y@empresa.pe", cuentaCreada: true });
    const serviceSinUsuario = crearServicio(repo, fakeAuthRepo({ usuarioExistente: false }));
    await expect(serviceSinUsuario.reenviarCredenciales(conCuenta.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("EmpresaApplicationService.revertirCuentaARuc", () => {
  const empresaSinRep = {
    ruc: "20101363008",
    razonSocial: "SCANIA DEL PERU S.A.",
    emailContacto: "carlos.cano@scania.com",
    cuentaCreada: true,
  };

  it("convierte la cuenta con correo real a cuenta RUC (usuario = RUC) sin enviar correo", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaSinRep);
    const auth = fakeAuthRepo({
      cuentaRuc: { id: "ur-9", userId: "user|carlos.cano@scania.com", email: "carlos.cano@scania.com" },
    });
    const service = crearServicio(repo, auth);

    const resultado = await service.revertirCuentaARuc(creada.id);

    expect(resultado).toEqual({
      email: "acceso-20101363008@acceso.iimp",
      usuario: "20101363008",
      passwordTemporal: "TempPass123",
      emailEnviado: null,
    });
    expect(auth.llamadas.emails).toEqual([{ userId: "user|carlos.cano@scania.com", email: "acceso-20101363008@acceso.iimp" }]);
    expect(auth.llamadas.passwords).toEqual(["hash:TempPass123"]);
    expect(auth.llamadas.flags).toEqual([true]);
    const ficha = await repo.findById(creada.id);
    expect(ficha?.cuentaCreada).toBe(true);
    expect(ficha?.primerAccesoCompletado).toBe(false);
  });

  it("409 si la empresa tiene representante legal", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ...empresaSinRep, representanteLegalNombre: "Carlos Cano" });
    const service = crearServicio(repo);

    await expect(service.revertirCuentaARuc(creada.id)).rejects.toMatchObject({ status: 409 });
  });

  it("409 si la empresa aun no tiene cuenta creada", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ...empresaSinRep, cuentaCreada: false });
    const service = crearServicio(repo);

    await expect(service.revertirCuentaARuc(creada.id)).rejects.toMatchObject({ status: 409 });
  });

  it("409 si la cuenta ya usa el RUC como usuario (provisional)", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaSinRep);
    const auth = fakeAuthRepo({
      cuentaRuc: { id: "ur-9", userId: "user|acceso-20101363008@acceso.iimp", email: "acceso-20101363008@acceso.iimp" },
    });
    const service = crearServicio(repo, auth);

    await expect(service.revertirCuentaARuc(creada.id)).rejects.toMatchObject({ status: 409 });
    expect(auth.llamadas.emails).toHaveLength(0);
  });

  it("404 si no se encuentra la cuenta de la empresa", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaSinRep);
    const service = crearServicio(repo, fakeAuthRepo());

    await expect(service.revertirCuentaARuc(creada.id)).rejects.toMatchObject({ status: 404 });
  });

  it("409 si el correo provisional (acceso-<ruc>) ya existe", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaSinRep);
    const auth = fakeAuthRepo({
      existeEmail: true,
      cuentaRuc: { id: "ur-9", userId: "user|carlos.cano@scania.com", email: "carlos.cano@scania.com" },
    });
    const service = crearServicio(repo, auth);

    await expect(service.revertirCuentaARuc(creada.id)).rejects.toMatchObject({ status: 409 });
  });
});

describe("EmpresaApplicationService.sincronizarRepresentante", () => {
  const empresaRep = {
    ruc: "20601234567",
    razonSocial: "Minera Cordillera S.A.C.",
    representanteLegalNombre: "Jorge Quispe Ramos",
    representanteLegalDni: "45871233",
    representanteCorreo: "jorge.quispe@mineracordillera.pe",
    representanteCelular: "+51 987654321",
    representanteDireccion: "Av. Arequipa 1250, Lince",
  };

  it("crea la persona en servicio-persona y guarda el sie_code en la ficha", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaRep);
    const personas = fakePersonaClient();
    const auth = fakeAuthRepo();
    const consulta = fakeConsultaDocumento({ dni: { apellidoPaterno: "QUISPE", apellidoMaterno: "RAMOS", nombres: "JORGE" } });
    const service = crearServicio(repo, auth, fakeRoleRepo(), personas, fakeEmpresaClient(), consulta);

    const empresa = await service.sincronizarRepresentante(creada.id);

    expect(empresa.representanteSieCode).toBe("P0000012345");
    expect(auth.actualizarSieCodeDeEmpresa).toHaveBeenCalledWith(creada.id, "P0000012345");
    expect(personas.crearPersona).toHaveBeenCalledWith(expect.objectContaining({
      documento: "45871233",
      correo: "jorge.quispe@mineracordillera.pe",
      celular: "+51 987654321",
      direccion: "Av. Arequipa 1250, Lince",
    }));
  });

  it("reutiliza y actualiza la persona existente en la fuente", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaRep);
    const personas = fakePersonaClient({ existente: { sie_code: "P0000000009", documento: "45871233" } });
    const auth = fakeAuthRepo();
    const consulta = fakeConsultaDocumento({ dni: { apellidoPaterno: "QUISPE", apellidoMaterno: "RAMOS", nombres: "JORGE" } });
    const service = crearServicio(repo, auth, fakeRoleRepo(), personas, fakeEmpresaClient(), consulta);

    const empresa = await service.sincronizarRepresentante(creada.id);

    expect(empresa.representanteSieCode).toBe("P0000000009");
    expect(auth.actualizarSieCodeDeEmpresa).toHaveBeenCalledWith(creada.id, "P0000000009");
    expect(personas.actualizarPersona).toHaveBeenCalledWith("P0000000009", expect.objectContaining({ correo: "jorge.quispe@mineracordillera.pe" }));
    expect(personas.crearPersona).not.toHaveBeenCalled();
  });

  it("400 si la empresa no tiene DNI valido del representante", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Sin DNI S.A.C.", representanteLegalNombre: "Alguien" });
    const service = crearServicio(repo);

    await expect(service.sincronizarRepresentante(creada.id)).rejects.toMatchObject({ status: 400 });
  });

  it("reutiliza una persona existente aunque RENIEC no devuelva datos", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaRep);
    const personas = fakePersonaClient({
      existente: {
        sie_code: "P0000238035",
        id_tipo_documento: TIPOS_DOCUMENTO_PERSONA.DNI,
        documento: "45871233",
        nombre_completo: "QUISPE RAMOS, JORGE",
      },
    });
    const consulta = fakeConsultaDocumento();
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), personas, fakeEmpresaClient(), consulta);

    const empresa = await service.sincronizarRepresentante(creada.id);

    expect(empresa.representanteSieCode).toBe("P0000238035");
    expect(consulta.consultarDni).toHaveBeenCalledWith("45871233");
    expect(personas.crearPersona).not.toHaveBeenCalled();
  });

  it("502 si la fuente no devuelve datos (RENIEC sin respuesta)", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed(empresaRep);
    const personas = fakePersonaClient();
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), personas, fakeEmpresaClient(), fakeConsultaDocumento());

    await expect(service.sincronizarRepresentante(creada.id)).rejects.toMatchObject({ status: 502 });
    expect(personas.crearPersona).not.toHaveBeenCalled();
  });

  it("sincroniza un carné existente sin consultar RENIEC", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({
      ...empresaRep,
      representanteLegalNombre: "GRONDEL, HUGO",
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
      representanteLegalDni: "06422025",
    });
    const personas = fakePersonaClient({
      existente: {
        sie_code: "P0000256555",
        id_tipo_documento: TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
        documento: "06422025",
        nombre_completo: "GRONDEL, HUGO",
      },
    });
    const consulta = fakeConsultaDocumento();
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), personas, fakeEmpresaClient(), consulta);

    const empresa = await service.sincronizarRepresentante(creada.id);

    expect(empresa.representanteSieCode).toBe("P0000256555");
    expect(consulta.consultarDni).not.toHaveBeenCalled();
  });

  it("crea un carné inexistente en servicio-persona y vincula la cuenta", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({
      ...empresaRep,
      representanteLegalNombre: "Corinne Schirmer",
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
      representanteLegalDni: "49101193",
      representanteCorreo: "Correo@correo.com",
      representanteUserId: null,
    });
    const personas = fakePersonaClient();
    const auth = fakeAuthRepo({
      cuentaRuc: { id: "ur-1", userId: "11111111-1111-4111-8111-111111111111", email: "acceso-20601234567@acceso.iimp" },
    });
    const service = crearServicio(repo, auth, fakeRoleRepo(), personas, fakeEmpresaClient(), fakeConsultaDocumento());

    const empresa = await service.sincronizarRepresentante(creada.id);

    expect(empresa.representanteSieCode).toBe("P0000012345");
    expect(empresa.representanteUserId).toBe("11111111-1111-4111-8111-111111111111");
    expect(personas.crearPersona).toHaveBeenCalledWith(expect.objectContaining({
      id_tipo_documento: TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
      documento: "49101193",
      nombres: "Corinne",
      apellido_paterno: "Schirmer",
      correo: "Correo@correo.com",
    }));
  });

  it("rechaza vincular un documento que existe con otro tipo", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({
      ...empresaRep,
      representanteLegalNombre: "GRONDEL, HUGO",
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
      representanteLegalDni: "06422025",
    });
    const personas = fakePersonaClient({
      existente: {
        sie_code: "P0000256555",
        id_tipo_documento: TIPOS_DOCUMENTO_PERSONA.DNI,
        documento: "06422025",
        nombre_completo: "BUSTOS SULLCAPUMA, CARMEN",
      },
    });
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), personas, fakeEmpresaClient());

    await expect(service.sincronizarRepresentante(creada.id)).rejects.toMatchObject({ status: 409 });
    expect(personas.actualizarPersona).not.toHaveBeenCalled();
  });

  it("limpia el SIE al cambiar manualmente la identidad del representante", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({
      ...empresaRep,
      representanteSieCode: "P0000012345",
    });
    const service = crearServicio(repo);

    const empresa = await service.actualizar(creada.id, { representanteLegalNombre: "Otro Nombre" });

    expect(empresa.representanteSieCode).toBeNull();
  });
});

describe("EmpresaApplicationService (primer ingreso del Portal)", () => {
  it("obtenerDatosPortal: 404 si el usuario no tiene empresa vinculada", async () => {
    const service = crearServicio(new FakeEmpresaRepo(), fakeAuthRepo());
    await expect(service.obtenerDatosPortal("x@empresa.pe")).rejects.toMatchObject({ status: 404 });
  });

  it("obtenerDatosPortal devuelve la empresa vinculada al usuario", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C." });
    const service = crearServicio(repo, fakeAuthRepo({ empresaPortal: { empresaId: creada.id, primerAccesoCompletado: false } }));

    const empresa = await service.obtenerDatosPortal("contacto@mineracordillera.pe");

    expect(empresa.id).toBe(creada.id);
  });

  it("validarDatosPortal actualiza los datos contractuales y marca el primer acceso", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera", direccionFiscal: null, representanteLegalNombre: null });
    const auth = fakeAuthRepo({ empresaPortal: { empresaId: creada.id, primerAccesoCompletado: false } });
    const service = crearServicio(repo, auth);

    const { empresa, correoNuevo } = await service.validarDatosPortal("contacto@mineracordillera.pe", {
      ruc: "20601234567",
      pais: "us",
      razonSocial: "Minera Cordillera S.A.C.",
      direccionFiscal: "Av. Los Ingenieros 245, Lima",
      representanteLegalNombre: "Jorge Quispe Ramos",
      representanteLegalDni: "45871233",
      representanteCorreo: "jorge.quispe@mineracordillera.pe",
      representanteCelular: "+51 987 654 321",
      representanteDireccion: "Av. Arequipa 1250, Lince",
      partidaElectronica: "11014857",
      tipoComprobante: "factura",
    });

    expect(empresa.razonSocial).toBe("Minera Cordillera S.A.C.");
    expect(empresa.pais).toBe("US");
    expect(empresa.direccionFiscal).toBe("Av. Los Ingenieros 245, Lima");
    expect(empresa.representanteLegalNombre).toBe("Jorge Quispe Ramos");
    expect(empresa.representanteCorreo).toBe("jorge.quispe@mineracordillera.pe");
    expect(empresa.representanteCelular).toBe("+51 987 654 321");
    expect(empresa.representanteDireccion).toBe("Av. Arequipa 1250, Lince");
    expect(empresa.partidaElectronica).toBe("11014857");
    expect(empresa.primerAccesoCompletado).toBe(true);
    expect(empresa.datosValidadosEn).toBeInstanceOf(Date);
    /* El usuario del sistema (cuentas de la empresa) refleja nombre y celular del representante. */
    expect(auth.actualizarDatosUsuarioDeEmpresa).toHaveBeenCalledWith(creada.id, {
      nombre: "Jorge Quispe Ramos",
      telefono: "+51 987 654 321",
    });
    /* Sin cuenta provisional vinculada no hay adopcion de correo. */
    expect(correoNuevo).toBeNull();
  });

  it("validarDatosPortal guarda representantes adicionales", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera" });
    const auth = fakeAuthRepo({ empresaPortal: { empresaId: creada.id, primerAccesoCompletado: false } });
    const service = crearServicio(repo, auth);

    const { empresa } = await service.validarDatosPortal("contacto@mineracordillera.pe", {
      ruc: "20601234567",
      razonSocial: "Minera Cordillera S.A.C.",
      representanteLegalNombre: "Jorge Quispe Ramos",
      representanteLegalDni: "45871233",
      representanteCorreo: "jorge.quispe@mineracordillera.pe",
      representanteCelular: "+51 987 654 321",
      representanteDireccion: "Av. Arequipa 1250, Lince",
      representantesAdicionales: [{
        nombre: "Ana Quispe",
        tipoDocumento: "1",
        documento: "45871234",
        correo: "ana@mineracordillera.pe",
        celular: "+51 987 654 322",
        direccion: "Av. Arequipa 1250, Lince",
      }],
    });

    expect(empresa.representantesAdicionales).toHaveLength(1);
    expect(empresa.representantesAdicionales?.[0]?.nombre).toBe("Ana Quispe");
  });
  it("validarDatosPortal vincula la cuenta que valida como representante legal", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera" });
    const auth = fakeAuthRepo({
      empresaPortal: { empresaId: creada.id, primerAccesoCompletado: false },
      usuarioExistente: true,
    });
    const service = crearServicio(repo, auth);

    const { empresa } = await service.validarDatosPortal("cuenta@empresa.pe", {
      ruc: "20601234567",
      razonSocial: "Minera Cordillera S.A.C.",
      representanteLegalNombre: "Jorge Quispe Ramos",
      representanteCelular: "+51 987 654 321",
    });

    expect(empresa.representanteUserId).toBe("11111111-1111-4111-8111-111111111111");
    expect(auth.actualizarDatosUsuarioDeEmpresa).toHaveBeenCalledWith(creada.id, {
      nombre: "Jorge Quispe Ramos",
      telefono: "+51 987 654 321",
    });
  });

  it("validarDatosPortal adopta el correo del representante en la cuenta provisional (usuario = RUC)", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "AIREX S.A.C." });
    const auth = fakeAuthRepo({
      empresaPortal: { empresaId: creada.id, primerAccesoCompletado: false },
      cuentaProvisional: { id: "ur-9", userId: "user|acceso-20601234567@acceso.iimp", email: "acceso-20601234567@acceso.iimp" },
    });
    const service = crearServicio(repo, auth);

    const { correoNuevo } = await service.validarDatosPortal("acceso-20601234567@acceso.iimp", {
      ruc: "20601234567",
      razonSocial: "AIREX S.A.C.",
      representanteLegalNombre: "Jorge Ruben",
      representanteLegalDni: "48570568",
      representanteCorreo: "Jorge@Empresa.PE",
      representanteCelular: "918874873",
      representanteDireccion: "Lince",
    });

    expect(correoNuevo).toBe("jorge@empresa.pe");
    expect(auth.actualizarEmailCuenta).toHaveBeenCalledWith("user|acceso-20601234567@acceso.iimp", "jorge@empresa.pe");
  });

  it("validarDatosPortal 409 si el correo del representante ya pertenece a otra cuenta", async () => {
    const repo = new FakeEmpresaRepo();
    const creada = repo.seed({ ruc: "20601234567", razonSocial: "AIREX S.A.C." });
    const auth = fakeAuthRepo({
      existeEmail: true,
      empresaPortal: { empresaId: creada.id, primerAccesoCompletado: false },
      cuentaProvisional: { id: "ur-9", userId: "user|acceso-20601234567@acceso.iimp", email: "acceso-20601234567@acceso.iimp" },
    });
    const service = crearServicio(repo, auth);

    await expect(
      service.validarDatosPortal("acceso-20601234567@acceso.iimp", {
        ruc: "20601234567",
        razonSocial: "AIREX S.A.C.",
        representanteLegalNombre: "Jorge Ruben",
        representanteLegalDni: "48570568",
        representanteCorreo: "jorge@empresa.pe",
        representanteCelular: "918874873",
        representanteDireccion: "Lince",
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(auth.actualizarEmailCuenta).not.toHaveBeenCalled();
  });
});

/* ================================================================
   Servicio-persona: busqueda y registro de la relacion usuario - empresa
   ================================================================ */

const EMPRESA_FUENTE = {
  nombre: "Acme Consultores S.A.C.",
  idTipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
  documento: "20123456789",
  direccion: "Av. Javier Prado 1234, San Isidro",
  correo: "contacto@acme.com",
  telefono: "+51987654321",
  pais: UBIGEO_PAIS_PERU,
};

const PERSONA_CONTACTO = {
  tipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
  documento: "72183002",
  apellidoPaterno: "Perez",
  apellidoMaterno: "Gomez",
  nombres: "Juan",
  celular: "+51987654321",
};

describe("EmpresaApplicationService.buscarEmpresasFuente", () => {
  it("delega la busqueda en servicio-persona", async () => {
    const empresas = fakeEmpresaClient();
    const service = crearServicio(new FakeEmpresaRepo(), fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient(), empresas);

    await service.buscarEmpresasFuente("ACME");

    expect(empresas.buscarEmpresas).toHaveBeenCalledWith("ACME");
  });
});

describe("EmpresaApplicationService.registrarCuentaEmpresa", () => {
  it("reutiliza empresa y persona existentes y crea la relacion con sus sie_code", async () => {
    const repo = new FakeEmpresaRepo();
    const auth = fakeAuthRepo();
    const personas = fakePersonaClient({ existente: { sie_code: "P0000000001", documento: "72183002" } });
    const empresas = fakeEmpresaClient({ existente: { sie_code: "E0000000001", documento: "20123456789", nombre: "ACME" } });
    const service = crearServicio(repo, auth, fakeRoleRepo(), personas, empresas);

    const r = await service.registrarCuentaEmpresa({
      empresa: EMPRESA_FUENTE,
      persona: PERSONA_CONTACTO,
      email: "Juan@Acme.com",
      creadoPor: "admin@iimp.org.pe",
    });

    expect(r.empresaCreadaEnFuente).toBe(false);
    expect(r.empresaActualizadaEnFuente).toBe(true);
    expect(r.personaCreadaEnFuente).toBe(false);
    expect(r.sieCodeEmpresa).toBe("E0000000001");
    expect(r.sieCodePersona).toBe("P0000000001");
    expect(empresas.crearEmpresa).not.toHaveBeenCalled();
    expect(empresas.actualizarEmpresa).toHaveBeenCalledWith("E0000000001", expect.objectContaining({
      nombre: "Acme Consultores S.A.C.",
      documento: "20123456789",
      direccion: "Av. Javier Prado 1234, San Isidro",
    }));
    expect(personas.crearPersona).not.toHaveBeenCalled();
    expect(personas.actualizarPersona).toHaveBeenCalledWith("P0000000001", expect.objectContaining({
      apellido_paterno: "Perez",
      correo: "juan@acme.com",
    }));
    expect(auth.crearUsuario).toHaveBeenCalledWith(expect.objectContaining({
      email: "juan@acme.com",
      sieCode: "P0000000001",
      idEmpresa: "E0000000001",
      nombreEmpresa: "Acme Consultores S.A.C.",
      debeCambiarPassword: true,
    }));
    const ficha = await repo.findByRuc("20123456789");
    expect(ficha?.sieCode).toBe("E0000000001");
    expect(ficha?.cuentaCreada).toBe(true);
    expect(ficha?.creadoPor).toBe("admin@iimp.org.pe");
    const alta = vi.mocked(auth.crearUsuario).mock.calls[0]?.[0] as { userId: string };
    expect(alta.userId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(ficha?.representanteUserId).toBe(alta.userId);
    expect(ficha?.representanteSieCode).toBe("P0000000001");
  });

  it("crea la empresa en la fuente cuando no existe y usa el sie_code devuelto", async () => {
    const repo = new FakeEmpresaRepo();
    const empresas = fakeEmpresaClient();
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient({ existente: { sie_code: "P1" } }), empresas);

    const r = await service.registrarCuentaEmpresa({ empresa: EMPRESA_FUENTE, persona: PERSONA_CONTACTO, email: "juan@acme.com" });

    expect(r.empresaCreadaEnFuente).toBe(true);
    expect(r.sieCodeEmpresa).toBe("E0000000123");
    expect(empresas.crearEmpresa).toHaveBeenCalledWith(expect.objectContaining({
      documento: "20123456789",
      id_tipo_documento: TIPOS_DOCUMENTO_EMPRESA.RUC,
      pais: UBIGEO_PAIS_PERU,
    }));
  });

  it("crea la persona de contacto en la fuente cuando no existe", async () => {
    const personas = fakePersonaClient();
    const service = crearServicio(new FakeEmpresaRepo(), fakeAuthRepo(), fakeRoleRepo(), personas, fakeEmpresaClient({ existente: { sie_code: "E1" } }));

    const r = await service.registrarCuentaEmpresa({ empresa: EMPRESA_FUENTE, persona: PERSONA_CONTACTO, email: "juan@acme.com" });

    expect(r.personaCreadaEnFuente).toBe(true);
    expect(r.sieCodePersona).toBe("P0000012345");
    expect(personas.crearPersona).toHaveBeenCalledWith(expect.objectContaining({
      documento: "72183002",
      correo: "juan@acme.com",
    }));
  });

  it("reutiliza la ficha local existente y solo agrega su sie_code", async () => {
    const repo = new FakeEmpresaRepo();
    repo.seed({ ruc: "20123456789", razonSocial: "Existente S.A.C.", cuentaCreada: true, sieCode: null });
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient({ existente: { sie_code: "P1" } }), fakeEmpresaClient({ existente: { sie_code: "E9" } }));

    const r = await service.registrarCuentaEmpresa({ empresa: EMPRESA_FUENTE, persona: PERSONA_CONTACTO, email: "juan@acme.com" });

    const ficha = await repo.findByRuc("20123456789");
    expect(r.empresaId).toBe(ficha?.id);
    expect(ficha?.sieCode).toBe("E9");
    expect(ficha?.razonSocial).toBe("Existente S.A.C.");
  });

  it("no actualiza la fuente cuando los datos de la empresa coinciden", async () => {
    const repo = new FakeEmpresaRepo();
    const empresas = fakeEmpresaClient({
      existente: {
        sie_code: "E1",
        nombre: EMPRESA_FUENTE.nombre,
        direccion: EMPRESA_FUENTE.direccion,
        correo: EMPRESA_FUENTE.correo,
        telefono: EMPRESA_FUENTE.telefono,
      },
    });
    const service = crearServicio(repo, fakeAuthRepo(), fakeRoleRepo(), fakePersonaClient({ existente: { sie_code: "P1" } }), empresas);

    const r = await service.registrarCuentaEmpresa({ empresa: EMPRESA_FUENTE, persona: PERSONA_CONTACTO, email: "juan@acme.com" });

    expect(r.empresaActualizadaEnFuente).toBe(false);
    expect(empresas.actualizarEmpresa).not.toHaveBeenCalled();
  });

  it("rechaza un correo que ya tiene cuenta con 409", async () => {
    const service = crearServicio(
      new FakeEmpresaRepo(),
      fakeAuthRepo({ existeEmail: true }),
      fakeRoleRepo(),
      fakePersonaClient({ existente: { sie_code: "P1" } }),
      fakeEmpresaClient({ existente: { sie_code: "E1" } }),
    );

    await expect(
      service.registrarCuentaEmpresa({ empresa: EMPRESA_FUENTE, persona: PERSONA_CONTACTO, email: "juan@acme.com" }),
    ).rejects.toMatchObject({ status: 409, code: API_ERROR_CODES.CONFLICT });
  });

  it("valida el RUC de la empresa (11 digitos)", async () => {
    const service = crearServicio(new FakeEmpresaRepo());

    await expect(
      service.registrarCuentaEmpresa({ empresa: { ...EMPRESA_FUENTE, documento: "123" }, persona: PERSONA_CONTACTO, email: "juan@acme.com" }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("valida el documento de la persona de contacto", async () => {
    const service = crearServicio(new FakeEmpresaRepo());

    await expect(
      service.registrarCuentaEmpresa({ empresa: EMPRESA_FUENTE, persona: { ...PERSONA_CONTACTO, documento: "123" }, email: "juan@acme.com" }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("EmpresaApplicationService.cambiarCorreoAcceso", () => {
  const USER_ID = "22222222-2222-4222-8222-222222222222";
  const ACTOR = { email: "admin@iimp.org.pe", ip: "10.0.0.1", userAgent: "vitest", metodo: "POST", ruta: "/api/empresas/cambiar-correo-acceso" };

  /** Auth falso con la cuenta del Portal de la empresa y los metodos del cambio de correo. */
  function authConCuenta(opciones: {
    empresaId: string;
    email?: string;
    permisos?: string[];
    ocupadoAntes?: boolean;
    ocupadoEnTransaccion?: boolean;
    cuentaEmpresaId?: string | null;
  }) {
    const base = fakeAuthRepo({
      cuentaRuc: { id: "ur-1", userId: USER_ID, email: opciones.email ?? "antes@empresa.pe" },
    });
    const cambios: Array<{ userId: string; email: string }> = [];
    return {
      ...base,
      cambios,
      findByRuc: vi.fn(async () => [{ id: "ur-1", userId: USER_ID, email: opciones.email ?? "antes@empresa.pe", empresaId: opciones.empresaId }]),
      findCuentaPorUserId: vi.fn(async (userId: string) => (userId === USER_ID
        ? {
            userId,
            email: opciones.email ?? "antes@empresa.pe",
            empresaId: opciones.cuentaEmpresaId === undefined ? opciones.empresaId : opciones.cuentaEmpresaId,
            ruc: "20601234567",
            permisos: opciones.permisos ?? ["mis-reservas:view"],
          }
        : null)),
      existeEmailEnOtraCuenta: vi.fn(async () => opciones.ocupadoAntes ?? false),
      cambiarEmailCuentaSiLibre: vi.fn(async (userId: string, email: string) => {
        if (opciones.ocupadoEnTransaccion) return false;
        cambios.push({ userId, email });
        return true;
      }),
    };
  }

  function servicioCon(repo: FakeEmpresaRepo, auth: ReturnType<typeof authConCuenta>) {
    const auditoria = { registrar: vi.fn(async () => undefined) };
    const service = new EmpresaApplicationService(
      repo,
      auth as unknown as IAuthRepository,
      fakeRoleRepo() as unknown as IRoleRepository,
      fakePersonaClient() as unknown as IPersonaClient,
      fakeEmpresaClient() as unknown as IEmpresaClient,
      fakeConsultaDocumento() as unknown as IConsultaDocumentoClient,
      auditoria,
    );
    return { service, auditoria };
  }

  function sembrar(repo: FakeEmpresaRepo, extra: Partial<EmpresaEntity> = {}) {
    return repo.seed({ ruc: "20601234567", razonSocial: "Minera Cordillera S.A.C.", cuentaCreada: true, ...extra });
  }

  it("cambia el correo de la cuenta, audita y avisa sin tocar la contrasena", async () => {
    const { enviarEmailPlantilla } = await import("@/lib/server/email");
    vi.mocked(enviarEmailPlantilla).mockClear();
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo, { representanteCorreo: "antes@empresa.pe" });
    const auth = authConCuenta({ empresaId: empresa.id });
    const { service, auditoria } = servicioCon(repo, auth);

    const resultado = await service.cambiarCorreoAcceso(empresa.id, { email: "  Nuevo@Empresa.PE ", actualizarRepresentante: true }, ACTOR);

    expect(auth.cambios).toEqual([{ userId: USER_ID, email: "nuevo@empresa.pe" }]);
    expect(resultado).toMatchObject({ emailAnterior: "antes@empresa.pe", emailNuevo: "nuevo@empresa.pe", representanteActualizado: true, avisoEnviado: true });
    const ficha = await repo.findById(empresa.id);
    expect(ficha?.representanteCorreo).toBe("nuevo@empresa.pe");
    expect(ficha?.representanteUserId).toBe(USER_ID);
    expect(auth.updatePassword).not.toHaveBeenCalled();
    expect(auth.marcarCambioPasswordRequerido).not.toHaveBeenCalled();
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({
      tipo: "cambio_correo_acceso",
      entidad: `empresa:${empresa.id}`,
      actor: "admin@iimp.org.pe",
      ip: "10.0.0.1",
      metadata: expect.objectContaining({ userId: USER_ID, emailAnterior: "antes@empresa.pe", emailNuevo: "nuevo@empresa.pe" }),
    }));
    const destinos = vi.mocked(enviarEmailPlantilla).mock.calls.map(([p]) => p.to);
    expect(destinos).toEqual(["nuevo@empresa.pe", "antes@empresa.pe"]);
  });

  it("sin actualizarRepresentante conserva el correo del representante", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo, { representanteCorreo: "gerencia@empresa.pe", representanteUserId: USER_ID });
    const auth = authConCuenta({ empresaId: empresa.id });
    const { service } = servicioCon(repo, auth);

    const resultado = await service.cambiarCorreoAcceso(empresa.id, { email: "nuevo@empresa.pe" }, ACTOR);

    expect(resultado.representanteActualizado).toBe(false);
    expect((await repo.findById(empresa.id))?.representanteCorreo).toBe("gerencia@empresa.pe");
  });

  it("desde una cuenta provisional no envia aviso al dominio acceso.iimp", async () => {
    const { enviarEmailPlantilla } = await import("@/lib/server/email");
    vi.mocked(enviarEmailPlantilla).mockClear();
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo);
    const auth = authConCuenta({ empresaId: empresa.id, email: "acceso-20601234567@acceso.iimp" });
    const { service } = servicioCon(repo, auth);

    await service.cambiarCorreoAcceso(empresa.id, { email: "rep@empresa.pe" }, ACTOR);

    expect(vi.mocked(enviarEmailPlantilla).mock.calls.map(([p]) => p.to)).toEqual(["rep@empresa.pe"]);
  });

  it("409 si el correo ya pertenece a otra cuenta (antes o dentro de la transaccion)", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo);

    const ocupado = servicioCon(repo, authConCuenta({ empresaId: empresa.id, ocupadoAntes: true }));
    await expect(ocupado.service.cambiarCorreoAcceso(empresa.id, { email: "otro@empresa.pe" }, ACTOR))
      .rejects.toMatchObject({ code: API_ERROR_CODES.CONFLICT, status: 409 });
    expect(ocupado.auditoria.registrar).not.toHaveBeenCalled();

    const carrera = servicioCon(repo, authConCuenta({ empresaId: empresa.id, ocupadoEnTransaccion: true }));
    await expect(carrera.service.cambiarCorreoAcceso(empresa.id, { email: "otro@empresa.pe" }, ACTOR))
      .rejects.toMatchObject({ status: 409 });
  });

  it("400 si el correo es igual al actual (sin distinguir mayusculas), invalido o provisional", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo);
    const auth = authConCuenta({ empresaId: empresa.id });
    const { service } = servicioCon(repo, auth);

    await expect(service.cambiarCorreoAcceso(empresa.id, { email: "ANTES@empresa.pe" }, ACTOR)).rejects.toMatchObject({ status: 400 });
    await expect(service.cambiarCorreoAcceso(empresa.id, { email: "no-es-correo" }, ACTOR)).rejects.toMatchObject({ status: 400 });
    await expect(service.cambiarCorreoAcceso(empresa.id, { email: "acceso-1@acceso.iimp" }, ACTOR)).rejects.toMatchObject({ status: 400 });
    expect(auth.cambiarEmailCuentaSiLibre).not.toHaveBeenCalled();
  });

  it("404 si la empresa no tiene cuenta del Portal o la cuenta es de otra empresa", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo);
    const sinCuenta = authConCuenta({ empresaId: empresa.id });
    sinCuenta.findByRuc.mockResolvedValue([]);
    await expect(servicioCon(repo, sinCuenta).service.cambiarCorreoAcceso(empresa.id, { email: "nuevo@empresa.pe" }, ACTOR))
      .rejects.toMatchObject({ code: API_ERROR_CODES.NOT_FOUND, status: 404 });

    const ajena = authConCuenta({ empresaId: empresa.id, cuentaEmpresaId: "otra-empresa" });
    await expect(servicioCon(repo, ajena).service.cambiarCorreoAcceso(empresa.id, { email: "nuevo@empresa.pe" }, ACTOR))
      .rejects.toMatchObject({ status: 404 });
    expect(ajena.cambiarEmailCuentaSiLibre).not.toHaveBeenCalled();
  });

  it("409 si la cuenta vinculada tiene permisos de personal", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo, { representanteUserId: USER_ID });
    const auth = authConCuenta({ empresaId: empresa.id, permisos: [PERMISSIONS.ADMIN_FULL] });
    const { service } = servicioCon(repo, auth);

    await expect(service.cambiarCorreoAcceso(empresa.id, { email: "nuevo@empresa.pe" }, ACTOR))
      .rejects.toMatchObject({ code: API_ERROR_CODES.CONFLICT, status: 409 });
    expect(auth.cambiarEmailCuentaSiLibre).not.toHaveBeenCalled();
  });
});

describe("EmpresaApplicationService.actualizar (auditoria de la edicion)", () => {
  const ACTOR = { email: "admin@iimp.org.pe", ip: "10.0.0.2", userAgent: "vitest", metodo: "POST", ruta: "/api/empresas/actualizar" };

  function servicioConAuditoria(repo: FakeEmpresaRepo, registrar = vi.fn(async () => undefined)) {
    const service = new EmpresaApplicationService(
      repo,
      fakeAuthRepo() as unknown as IAuthRepository,
      fakeRoleRepo() as unknown as IRoleRepository,
      fakePersonaClient() as unknown as IPersonaClient,
      fakeEmpresaClient() as unknown as IEmpresaClient,
      fakeConsultaDocumento() as unknown as IConsultaDocumentoClient,
      { registrar },
    );
    return { service, registrar };
  }

  function sembrar(repo: FakeEmpresaRepo) {
    return repo.seed({
      ruc: "20601234567",
      razonSocial: "Minera Cordillera S.A.C.",
      telefono: "014445555",
      emailContacto: "contacto@minera.pe",
      logoUrl: "/uploads/logo-viejo.png",
    });
  }

  it("registra solo los campos que cambiaron, con actor y metadatos del request", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo);
    const { service, registrar } = servicioConAuditoria(repo);

    await service.actualizar(
      empresa.id,
      { razonSocial: "Minera Cordillera S.A.C.", telefono: "014446666", emailContacto: "contacto@minera.pe", sitioWeb: "" },
      ACTOR,
    );

    expect(registrar).toHaveBeenCalledTimes(1);
    expect(registrar).toHaveBeenCalledWith({
      tipo: "edicion_empresa",
      entidad: `empresa:${empresa.id}`,
      actor: "admin@iimp.org.pe",
      mensaje: "Empresa Minera Cordillera S.A.C. editada: telefono",
      ip: "10.0.0.2",
      userAgent: "vitest",
      metodo: "POST",
      ruta: "/api/empresas/actualizar",
      metadata: { cambios: [{ campo: "telefono", anterior: "014445555", nuevo: "014446666" }] },
    });
  });

  it("el logo solo se marca como cambiado (sin URL ni contenido)", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo);
    const { service, registrar } = servicioConAuditoria(repo);

    await service.actualizar(empresa.id, { logoUrl: "data:image/png;base64,iVBORw0KGgo=" }, ACTOR);

    const metadata = JSON.stringify((registrar.mock.calls[0] as unknown[])[0]);
    expect(metadata).toContain('"campo":"logoUrl","anterior":"(archivo)","nuevo":"(archivo)"');
    expect(metadata).not.toContain("base64");
    expect(metadata).not.toContain("logo-viejo");
  });

  it("no registra si no cambio nada", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo);
    const { service, registrar } = servicioConAuditoria(repo);

    await service.actualizar(empresa.id, { razonSocial: "  Minera Cordillera S.A.C. ", telefono: "014445555" }, ACTOR);

    expect(registrar).not.toHaveBeenCalled();
  });

  it("sin actor (portal del cliente) no audita", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo);
    const { service, registrar } = servicioConAuditoria(repo);

    await service.actualizar(empresa.id, { telefono: "019998888" });

    expect(registrar).not.toHaveBeenCalled();
  });

  it("un fallo de la auditoria no rompe la edicion", async () => {
    const repo = new FakeEmpresaRepo();
    const empresa = sembrar(repo);
    const { service, registrar } = servicioConAuditoria(repo, vi.fn(async () => { throw new Error("audit_log caido"); }));

    const actualizada = await service.actualizar(empresa.id, { telefono: "019998888" }, ACTOR);

    expect(registrar).toHaveBeenCalledTimes(1);
    expect(actualizada.telefono).toBe("019998888");
    expect((await repo.findById(empresa.id))?.telefono).toBe("019998888");
  });
});
