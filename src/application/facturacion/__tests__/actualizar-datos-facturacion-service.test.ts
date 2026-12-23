import { describe, expect, it, vi } from "vitest";
import { ActualizarDatosFacturacionApplicationService } from "../actualizar-datos-facturacion-service";
import { construirDatosFacturacionDeEmpresa, correoContactoEmpresa, correoFacturacionEmpresa } from "../datos-facturacion-empresa";
import { CAMPOS_DATOS_FACTURACION, TIPOS_SOLICITUD } from "@/lib/shared/constants";
import type { EmpresaEntity } from "@/domain/models/empresa";
import type { DatosFacturacionSolicitud } from "@/domain/models/entities";

function empresa(parcial: Partial<EmpresaEntity> = {}): EmpresaEntity {
  return {
    id: "emp-1",
    ruc: "699035009",
    tipoDocumento: "0",
    razonSocial: "ITALIAN TRADE AGENCY - ICE AGENCIA",
    direccionFiscal: "Cremente Fabres 1050 Providencia",
    telefono: "999999999",
    emailContacto: "m.guimaray.ext@ice.it",
    emailFacturacion: "m.guimaray.ext@ice.it",
    representanteCorreo: null,
    responsablePagosEmail: null,
    representanteLegalNombre: "Eliana Zappalá",
    representanteLegalTipoDocumento: "7",
    representanteLegalDni: null,
    tipoComprobante: "boleta",
    ...parcial,
  } as EmpresaEntity;
}

const SNAPSHOT: DatosFacturacionSolicitud = {
  tipoComprobante: "boleta",
  tipoDocumento: "0",
  numeroDocumento: "699035009",
  razonSocial: "ITALIAN TRADE AGENCY - ICE AGENCIA",
  direccion: "Cremente Fabres 1050 Providencia",
  telefono: "999999999",
  contacto: "Eliana Zappalá",
  email: "correo@correo.com",
  representanteTipoDocumento: "7",
};

interface OpcionesCrear {
  empresa?: EmpresaEntity | null;
  snapshot?: DatosFacturacionSolicitud | null;
  tipo?: string | null;
  email?: string | null;
  facturacionEmpresaId?: string | null;
}

function crear(opciones: OpcionesCrear = {}) {
  const actualizar = vi.fn().mockResolvedValue(undefined);
  const emp = opciones.empresa === undefined ? empresa() : opciones.empresa;
  const solicitudes = {
    detalle: vi.fn().mockResolvedValue({
      id: "sol-1",
      tipo: opciones.tipo === undefined ? TIPOS_SOLICITUD.RESERVA_EMPRESA : opciones.tipo,
      email: opciones.email === undefined ? "correo@correo.com" : opciones.email,
      userId: "user-1",
      facturacionEmpresaId: opciones.facturacionEmpresaId ?? null,
    }),
    datosReservaIImp: vi.fn().mockResolvedValue({
      datosFacturacion: opciones.snapshot === undefined ? SNAPSHOT : opciones.snapshot,
      iimpContrato: "0000000077",
    }),
    actualizarDatosFacturacion: actualizar,
  };
  const empresas = { findById: vi.fn().mockResolvedValue(emp), findByRuc: vi.fn().mockResolvedValue(emp) };
  const auth = {
    findEmpresaIdPorUserId: vi.fn().mockResolvedValue(emp ? emp.id : null),
    findEmpresaIdDeUsuario: vi.fn().mockResolvedValue(null),
  };
  const service = new ActualizarDatosFacturacionApplicationService(solicitudes as never, empresas as never, auth as never);
  return { service, actualizar, empresas, auth };
}

describe("ActualizarDatosFacturacionApplicationService", () => {
  it("previsualiza el cambio de correo de facturacion y de contacto sin guardar nada", async () => {
    const { service, actualizar } = crear();
    const vista = await service.previsualizar("sol-1");
    expect(vista.empresa).toBe("ITALIAN TRADE AGENCY - ICE AGENCIA");
    expect(vista.registradaEnSie).toBe(true);
    expect(vista.cambios.map((c) => c.campo)).toEqual([CAMPOS_DATOS_FACTURACION.EMAIL, CAMPOS_DATOS_FACTURACION.EMAIL_SOLICITANTE]);
    expect(vista.cambios[0]).toMatchObject({ actual: "correo@correo.com", nuevo: "m.guimaray.ext@ice.it" });
    expect(actualizar).not.toHaveBeenCalled();
  });

  it("al aplicar guarda el snapshot nuevo y el correo de contacto con el actor", async () => {
    const { service, actualizar } = crear();
    const res = await service.aplicar("sol-1", "admin@iimp.org.pe");
    expect(res.actualizado).toBe(true);
    expect(actualizar).toHaveBeenCalledWith(
      "sol-1",
      { ...SNAPSHOT, email: "m.guimaray.ext@ice.it" },
      { email: "m.guimaray.ext@ice.it", actor: "admin@iimp.org.pe" },
    );
  });

  it("detecta cambio de razon social, direccion y documento, mostrando el tipo por nombre", async () => {
    const { service } = crear({
      empresa: empresa({
        razonSocial: "ICE AGENCIA ITALIANA",
        direccionFiscal: "Nueva 123",
        tipoDocumento: "6",
        ruc: "20123456789",
        emailContacto: "correo@correo.com",
        emailFacturacion: "correo@correo.com",
      }),
      snapshot: { ...SNAPSHOT, tipoComprobante: "factura", numeroDocumento: "20123456789" },
    });
    const vista = await service.previsualizar("sol-1");
    const porCampo = Object.fromEntries(vista.cambios.map((c) => [c.campo, c]));
    expect(porCampo[CAMPOS_DATOS_FACTURACION.RAZON_SOCIAL]).toMatchObject({ actual: "ITALIAN TRADE AGENCY - ICE AGENCIA", nuevo: "ICE AGENCIA ITALIANA" });
    expect(porCampo[CAMPOS_DATOS_FACTURACION.DIRECCION]?.nuevo).toBe("Nueva 123");
    expect(porCampo[CAMPOS_DATOS_FACTURACION.TIPO_DOCUMENTO]).toMatchObject({ actual: "No domiciliado", nuevo: "RUC" });
  });

  it("sin diferencias no guarda y lo informa (los correos se comparan sin distinguir mayusculas)", async () => {
    const { service, actualizar } = crear({ snapshot: { ...SNAPSHOT, email: "M.Guimaray.ext@ice.it" }, email: "m.guimaray.ext@ice.it" });
    const res = await service.aplicar("sol-1", "admin");
    expect(res).toEqual({ actualizado: false, cambios: [] });
    expect(actualizar).not.toHaveBeenCalled();
  });

  it("un dato vacio en la ficha no borra el de la solicitud", async () => {
    const { service } = crear({ empresa: empresa({ telefono: null, direccionFiscal: null }) });
    const campos = (await service.previsualizar("sol-1")).cambios.map((c) => c.campo);
    expect(campos).not.toContain(CAMPOS_DATOS_FACTURACION.TELEFONO);
    expect(campos).not.toContain(CAMPOS_DATOS_FACTURACION.DIRECCION);
  });

  it("mantiene el tipo de comprobante de la solicitud aunque la ficha prefiera otro", async () => {
    const { service, actualizar } = crear({ empresa: empresa({ tipoComprobante: "factura" }) });
    await service.aplicar("sol-1", null);
    expect(actualizar.mock.calls[0]?.[1].tipoComprobante).toBe("boleta");
  });

  it("pabellon con dos empresas: usa la que factura y no toca el correo de la que firma", async () => {
    const { service, actualizar, empresas } = crear({ facturacionEmpresaId: "emp-factura" });
    const res = await service.aplicar("sol-1", "admin");
    expect(empresas.findById).toHaveBeenCalledWith("emp-factura");
    expect(empresas.findByRuc).not.toHaveBeenCalled();
    expect(res.cambios.map((c) => c.campo)).toEqual([CAMPOS_DATOS_FACTURACION.EMAIL]);
    expect(actualizar.mock.calls[0]?.[2]).not.toMatchObject({ email: "m.guimaray.ext@ice.it" });
  });

  it("solo aplica a solicitudes internas", async () => {
    const { service } = crear({ tipo: null });
    await expect(service.previsualizar("sol-1")).rejects.toMatchObject({ status: 400 });
  });

  it("falla con 404 si la empresa no se puede ubicar", async () => {
    const { service, empresas, auth } = crear({ empresa: null });
    empresas.findByRuc.mockResolvedValue(null);
    auth.findEmpresaIdPorUserId.mockResolvedValue(null);
    await expect(service.previsualizar("sol-1")).rejects.toMatchObject({ status: 404 });
  });
});

describe("datos-facturacion-empresa", () => {
  it("correo de facturacion: responsable de pagos, luego facturacion, luego contacto", () => {
    expect(correoFacturacionEmpresa(empresa({ responsablePagosEmail: "pagos@x.com" }))).toBe("pagos@x.com");
    expect(correoFacturacionEmpresa(empresa({ emailFacturacion: "fact@x.com" }))).toBe("fact@x.com");
    expect(correoFacturacionEmpresa(empresa({ emailFacturacion: null, emailContacto: "c@x.com" }))).toBe("c@x.com");
  });

  it("correo de contacto: representante, luego contacto, luego facturacion", () => {
    expect(correoContactoEmpresa(empresa({ representanteCorreo: "rep@x.com" }))).toBe("rep@x.com");
    expect(correoContactoEmpresa(empresa({ emailContacto: null, emailFacturacion: "f@x.com" }))).toBe("f@x.com");
  });

  it("boleta nacional factura al representante; empresa extranjera factura a la empresa", () => {
    const nacional = construirDatosFacturacionDeEmpresa(
      empresa({ tipoDocumento: "6", ruc: "20123456789", representanteLegalTipoDocumento: "1", representanteLegalDni: "12345678" }),
      "boleta",
    );
    expect(nacional).toMatchObject({ razonSocial: "Eliana Zappalá", tipoDocumento: "1", numeroDocumento: "12345678" });
    const extranjera = construirDatosFacturacionDeEmpresa(empresa(), "boleta");
    expect(extranjera).toMatchObject({ razonSocial: "ITALIAN TRADE AGENCY - ICE AGENCIA", tipoDocumento: "0", numeroDocumento: "699035009" });
  });
});
