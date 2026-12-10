import { describe, expect, it } from "vitest";
import { TIPOS_DOCUMENTO_EMPRESA, TIPOS_DOCUMENTO_PERSONA } from "@/lib/shared/constants";
import { actualizarEmpresaSchema, cambiarCorreoAccesoEmpresaSchema, configurarCuotasEmpresaSchema, crearEmpresaSchema, validarDatosEmpresaSchema } from "../empresas.validator";

describe("crearEmpresaSchema (documento RUC o RUT)", () => {
  it("acepta un RUC de 11 digitos con tipo explicito y correo", () => {
    const r = crearEmpresaSchema.safeParse({
      ruc: "20601234567",
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
      emailContacto: "contacto@minera.pe",
      representanteLegalNombre: "Rep Legal",
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
      representanteLegalDni: "45871233",
      razonSocial: "Minera Demo S.A.C.",
    });
    expect(r.success).toBe(true);
  });

  it("acepta un RUT alfanumerico con tipo explicito y correo", () => {
    const r = crearEmpresaSchema.safeParse({
      ruc: "FR48305461063",
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO,
      emailFacturacion: "facturacion@rblrei.fr",
      representanteLegalNombre: "Rep Legal",
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
      representanteLegalDni: "45871233",
      razonSocial: "RBL REI SAS",
    });
    expect(r.success).toBe(true);
  });

  it("acepta el tipo explicito no domiciliado con documento numerico corto", () => {
    const r = crearEmpresaSchema.safeParse({
      ruc: "903200006",
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO,
      emailContacto: "contacto@cem.cl",
      representanteLegalNombre: "Rep Legal",
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
      representanteLegalDni: "45871233",
      razonSocial: "Compania Electro Metalurgica S.A.",
    });
    expect(r.success).toBe(true);
  });

  it("exige representante legal (nombre y documento valido) al registrar", () => {
    const base = {
      ruc: "20601234567",
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
      emailContacto: "contacto@minera.pe",
      razonSocial: "Minera Demo S.A.C.",
    };
    expect(crearEmpresaSchema.safeParse(base).success).toBe(false);
    expect(crearEmpresaSchema.safeParse({ ...base, representanteLegalNombre: "Rep Legal", representanteLegalDni: "123" }).success).toBe(false);
    expect(crearEmpresaSchema.safeParse({
      ...base,
      representanteLegalNombre: "Rep Legal",
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.PASAPORTE,
      representanteLegalDni: "P17000238",
    }).success).toBe(true);
  });

  it("no permite dejar sin representante legal al editar (Quitar y guardar)", () => {
    expect(actualizarEmpresaSchema.safeParse({ id: "e1", representanteLegalNombre: "", representanteLegalDni: "" }).success).toBe(false);
    expect(actualizarEmpresaSchema.safeParse({ id: "e1", direccionFiscal: "Av. 1" }).success).toBe(true);
  });

  it("rechaza un RUC invalido cuando el tipo es RUC", () => {
    const r = crearEmpresaSchema.safeParse({
      ruc: "2060123456",
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
      emailContacto: "contacto@minera.pe",
      razonSocial: "Minera Demo S.A.C.",
    });
    expect(r.success).toBe(false);
  });

  it("exige el tipo de documento y al menos un correo", () => {
    expect(crearEmpresaSchema.safeParse({
      ruc: "20601234567",
      emailContacto: "contacto@minera.pe",
      razonSocial: "Minera Demo S.A.C.",
    }).success).toBe(false);
    expect(crearEmpresaSchema.safeParse({
      ruc: "20601234567",
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
      razonSocial: "Minera Demo S.A.C.",
    }).success).toBe(false);
  });

  it("rechaza un documento vacio", () => {
    const r = crearEmpresaSchema.safeParse({
      ruc: "",
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
      emailContacto: "contacto@minera.pe",
      razonSocial: "Minera Demo S.A.C.",
    });
    expect(r.success).toBe(false);
  });
});

describe("actualizarEmpresaSchema (parcial)", () => {
  it("permite editar solo la razon social sin documento", () => {
    const r = actualizarEmpresaSchema.safeParse({ id: "emp-1", razonSocial: "Nueva Razon S.A." });
    expect(r.success).toBe(true);
  });

  it("valida el documento cuando llega en la edicion", () => {
    expect(actualizarEmpresaSchema.safeParse({ id: "emp-1", ruc: "FR48305461063" }).success).toBe(true);
    expect(actualizarEmpresaSchema.safeParse({ id: "emp-1", ruc: "" }).success).toBe(false);
  });
});

describe("validarDatosEmpresaSchema", () => {
  const base = {
    ruc: "20601234567",
    tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
    pais: "PE",
    razonSocial: "Minera Demo S.A.C.",
    inicioOperaciones: "2020-01-15",
    representanteLegalNombre: "Juan Perez",
    representanteLegalDni: "45871233",
    representanteCorreo: "juan@minera.pe",
    representanteCelular: "999888777",
    representanteDireccion: "Av. Los Ingenieros 245",
  };

  it("exige el pais aunque sea el valor por defecto", () => {
    expect(validarDatosEmpresaSchema.safeParse({ ...base, pais: undefined, partidaElectronica: "11014857" }).success).toBe(false);
    expect(validarDatosEmpresaSchema.safeParse({ ...base, pais: "", partidaElectronica: "11014857" }).success).toBe(false);
  });

  it("sigue exigiendo los datos del representante", () => {
    const r = validarDatosEmpresaSchema.safeParse({ ...base, partidaElectronica: "11014857" });
    expect(r.success).toBe(true);
  });

  it("exige la partida electronica cuando la empresa tiene RUC", () => {
    expect(validarDatosEmpresaSchema.safeParse(base).success).toBe(false);
    expect(validarDatosEmpresaSchema.safeParse({ ...base, partidaElectronica: "  " }).success).toBe(false);
  });

  it("exige la fecha de inicio de operaciones", () => {
    expect(validarDatosEmpresaSchema.safeParse({ ...base, inicioOperaciones: null }).success).toBe(false);
    expect(validarDatosEmpresaSchema.safeParse({ ...base, inicioOperaciones: "" }).success).toBe(false);
  });

  it("acepta un pasaporte numerico de mas de 8 digitos para el representante legal", () => {
    const r = validarDatosEmpresaSchema.safeParse({
      ...base,
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.PASAPORTE,
      representanteLegalDni: "123456789",
      partidaElectronica: "11014857",
    });
    expect(r.success).toBe(true);
  });

  it("acepta un carnet de extranjeria alfanumerico", () => {
    const r = validarDatosEmpresaSchema.safeParse({
      ...base,
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA,
      representanteLegalDni: "CE123456",
      partidaElectronica: "11014857",
    });
    expect(r.success).toBe(true);
  });

  it("rechaza un DNI de 9 digitos", () => {
    const r = validarDatosEmpresaSchema.safeParse({
      ...base,
      representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
      representanteLegalDni: "123456789",
      partidaElectronica: "11014857",
    });
    expect(r.success).toBe(false);
  });

  it("no exige partida electronica para RUT/no domiciliado", () => {
    const r = validarDatosEmpresaSchema.safeParse({
      ...base,
      ruc: "FR48305461063",
      tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO,
    });
    expect(r.success).toBe(true);
  });
});
describe("configurarCuotasEmpresaSchema", () => {
  const base = {
    id: "emp-1",
    configCuotas: {
      maxCuotas: 2,
      fechas: ["2099-01-15", "2099-06-15"],
      porcentajes: [60, 40],
    },
  };

  it("acepta fechas y porcentajes fijos que suman 100%", () => {
    expect(configurarCuotasEmpresaSchema.safeParse(base).success).toBe(true);
  });

  it("acepta configuraciones legacy sin porcentajes", () => {
    expect(configurarCuotasEmpresaSchema.safeParse({
      id: "emp-1",
      configCuotas: { maxCuotas: 2, fechas: ["2099-01-15", "2099-06-15"] },
    }).success).toBe(true);
  });

  it("rechaza porcentajes incompletos o con suma distinta a 100%", () => {
    expect(configurarCuotasEmpresaSchema.safeParse({
      ...base,
      configCuotas: { ...base.configCuotas, porcentajes: [60] },
    }).success).toBe(false);
    expect(configurarCuotasEmpresaSchema.safeParse({
      ...base,
      configCuotas: { ...base.configCuotas, porcentajes: [50, 40] },
    }).success).toBe(false);
  });

  it("rechaza porcentajes con mas de 2 decimales", () => {
    expect(configurarCuotasEmpresaSchema.safeParse({
      ...base,
      configCuotas: { ...base.configCuotas, porcentajes: [60.001, 39.999] },
    }).success).toBe(false);
  });
});

describe("cambiarCorreoAccesoEmpresaSchema", () => {
  it("normaliza el correo (trim + minusculas) y actualizarRepresentante es false por defecto", () => {
    const r = cambiarCorreoAccesoEmpresaSchema.safeParse({ id: "emp-1", email: "  Rep@Empresa.PE " });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.email).toBe("rep@empresa.pe");
      expect(r.data.actualizarRepresentante).toBe(false);
    }
  });

  it("rechaza correo invalido, del dominio provisional o sin id", () => {
    expect(cambiarCorreoAccesoEmpresaSchema.safeParse({ id: "emp-1", email: "rep@" }).success).toBe(false);
    expect(cambiarCorreoAccesoEmpresaSchema.safeParse({ id: "emp-1", email: "acceso-20601234567@acceso.iimp" }).success).toBe(false);
    expect(cambiarCorreoAccesoEmpresaSchema.safeParse({ id: "", email: "rep@empresa.pe" }).success).toBe(false);
  });

  it("rechaza correos de mas de 200 caracteres", () => {
    const largo = `${"a".repeat(196)}@x.pe`;
    expect(cambiarCorreoAccesoEmpresaSchema.safeParse({ id: "emp-1", email: largo }).success).toBe(false);
  });
});
