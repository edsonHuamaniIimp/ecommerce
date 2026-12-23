import { describe, expect, it } from "vitest";
import { ROLES_EMPRESA_CONTRATO, TIPOS_COMPROBANTE, TIPOS_DOCUMENTO_EMPRESA, TIPOS_DOCUMENTO_PERSONA } from "@/lib/shared/constants";
import type { EmpresaDTO } from "@/types/dto/empresas";
import type { EmpresaContratoDTO } from "@/types/dto/solicitudes/empresas-contrato.dto";
import { cambiosDatosEmpresa, camposCorregidos, camposDatosEmpresa, datosDistintosEnSolicitud, erroresDatosEmpresa, facturaAlRepresentante, formularioDatosEmpresa } from "../datos-empresa-contrato";

const { CONTRATO, FACTURACION } = ROLES_EMPRESA_CONTRATO;
const empresa = (extra: Partial<EmpresaDTO> = {}): EmpresaDTO =>
  ({
    id: "uno",
    ruc: "20100171814",
    tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.RUC,
    razonSocial: "DEMO S.A.C.",
    pais: "PE",
    direccionFiscal: "Av. Demo 100",
    telefono: "999999999",
    emailContacto: "contacto@demo.pe",
    emailFacturacion: "facturas@demo.pe",
    representanteCorreo: null,
    responsablePagosEmail: null,
    representanteLegalNombre: "ANA DEMO",
    representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
    representanteLegalDni: "45871233",
    partidaElectronica: null,
    ...extra,
  }) as EmpresaDTO;
const RUC = "20100171814";
const campos = { contrato: camposDatosEmpresa(CONTRATO, RUC), factura: camposDatosEmpresa(FACTURACION, RUC) };

describe("datos de cada empresa de la solicitud (pabellones)", () => {
  it("cada una corrige solo lo suyo: el representante es del contrato; el telefono y el responsable de pagos, de la factura", () => {
    expect(campos.contrato).toEqual(["razonSocial", "direccionFiscal", "pais", "correo", "representanteNombre", "representanteTipoDocumento", "representanteDocumento", "partidaElectronica"]);
    expect(campos.factura).toEqual(["razonSocial", "direccionFiscal", "telefono", "correo", "pagosNombre", "pagosTelefono"]);
  });

  it("la boleta de una empresa peruana sale al representante: tambien se corrige", () => {
    expect(facturaAlRepresentante(TIPOS_COMPROBANTE.BOLETA, TIPOS_DOCUMENTO_EMPRESA.RUC)).toBe(true);
    expect(facturaAlRepresentante(TIPOS_COMPROBANTE.BOLETA, TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO)).toBe(false);
    expect(facturaAlRepresentante(TIPOS_COMPROBANTE.FACTURA, TIPOS_DOCUMENTO_EMPRESA.RUC)).toBe(false);
    expect(camposDatosEmpresa(FACTURACION, RUC, true)).toContain("representanteDocumento");
  });

  it("sin cambios no envia nada; con cambios, solo lo corregido", () => {
    const e = empresa();
    const form = formularioDatosEmpresa(e, FACTURACION);
    expect(cambiosDatosEmpresa(e, FACTURACION, form, campos.factura)).toBeNull();
    expect(cambiosDatosEmpresa(e, FACTURACION, { ...form, direccionFiscal: " Av. Nueva 200 " }, campos.factura)).toEqual({ id: "uno", direccionFiscal: "Av. Nueva 200" });
  });

  it("al servidor viajan solo los campos corregidos de ese formulario", () => {
    const e = empresa();
    const form = formularioDatosEmpresa(e, FACTURACION);
    expect(camposCorregidos(e, FACTURACION, form, campos.factura)).toEqual({});
    expect(camposCorregidos(e, FACTURACION, { ...form, telefono: " ", correo: " nuevo@demo.pe ", representanteNombre: "OTRO" }, campos.factura))
      .toEqual({ telefono: "", correo: "nuevo@demo.pe" });
  });

  it("el correo se guarda en el campo de donde sale: contacto o facturacion, sin tocar el otro", () => {
    const guardar = (e: EmpresaDTO, rol: typeof CONTRATO | typeof FACTURACION) =>
      cambiosDatosEmpresa(e, rol, { ...formularioDatosEmpresa(e, rol), correo: "nuevo@demo.pe" }, camposDatosEmpresa(rol, e.ruc));
    expect(guardar(empresa(), CONTRATO)).toEqual({ id: "uno", emailContacto: "nuevo@demo.pe" });
    expect(guardar(empresa({ representanteCorreo: "ana@demo.pe" }), CONTRATO)).toEqual({ id: "uno", representanteCorreo: "nuevo@demo.pe" });
    expect(guardar(empresa(), FACTURACION)).toEqual({ id: "uno", emailFacturacion: "nuevo@demo.pe" });
    expect(guardar(empresa({ responsablePagosEmail: "pagos@demo.pe" }), FACTURACION)).toEqual({ id: "uno", responsablePagosEmail: "nuevo@demo.pe" });
  });

  it("muestra el correo que se usa hoy aunque venga de otro campo", () => {
    expect(formularioDatosEmpresa(empresa({ emailFacturacion: null }), FACTURACION).correo).toBe("contacto@demo.pe");
    expect(formularioDatosEmpresa(empresa({ emailContacto: null }), CONTRATO).correo).toBe("facturas@demo.pe");
  });

  it("avisa solo de los datos que la solicitud tiene distintos a la ficha", () => {
    const vigente = { razonSocial: "DEMO S.A.C.", direccion: "Av. Demo 100", telefono: null, correo: "viejo@demo.pe" } as EmpresaContratoDTO;
    expect(datosDistintosEnSolicitud(empresa(), FACTURACION, vigente)).toEqual({ correo: "viejo@demo.pe" });
    expect(datosDistintosEnSolicitud(empresa(), FACTURACION, null)).toEqual({});
  });

  it("el representante viaja completo para validar su documento", () => {
    const e = empresa();
    const form = { ...formularioDatosEmpresa(e, CONTRATO), representanteDocumento: "4587-1234" };
    expect(cambiosDatosEmpresa(e, CONTRATO, form, campos.contrato)).toEqual({
      id: "uno", representanteLegalNombre: "ANA DEMO", representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI, representanteLegalDni: "45871234",
    });
  });

  it("con RUC peruano el pais es Peru; una extranjera debe elegir otro", () => {
    const peruana = empresa({ pais: "CL" });
    expect(cambiosDatosEmpresa(peruana, CONTRATO, formularioDatosEmpresa(peruana, CONTRATO), campos.contrato)).toEqual({ id: "uno", pais: "PE" });
    const extranjera = empresa({ ruc: "DE811907980", tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO });
    const form = formularioDatosEmpresa(extranjera, CONTRATO);
    expect(erroresDatosEmpresa(form, campos.contrato, extranjera.ruc).pais).toBeTruthy();
    expect(erroresDatosEmpresa({ ...form, pais: "DE" }, campos.contrato, extranjera.ruc)).toEqual({});
  });

  it("si la que factura es extranjera se pide el pais: el SIE lo exige", () => {
    const documento = "DE811907980";
    const e = empresa({ ruc: documento, tipoDocumento: TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO, pais: "PE" });
    const lista = camposDatosEmpresa(FACTURACION, documento);
    expect(lista).toContain("pais");
    const form = formularioDatosEmpresa(e, FACTURACION);
    expect(erroresDatosEmpresa(form, lista, documento)).toEqual({ pais: expect.any(String) });
    expect(cambiosDatosEmpresa(e, FACTURACION, { ...form, pais: "DE" }, lista)).toEqual({ id: "uno", pais: "DE" });
  });

  it("el responsable de pagos es opcional y se puede registrar o quitar", () => {
    const e = empresa({ responsablePagosNombre: "LUIS DEMO", responsablePagosTelefono: "988888888" });
    const form = formularioDatosEmpresa(e, FACTURACION);
    expect(cambiosDatosEmpresa(e, FACTURACION, { ...form, pagosNombre: "EVA DEMO", pagosTelefono: "" }, campos.factura))
      .toEqual({ id: "uno", responsablePagosNombre: "EVA DEMO", responsablePagosTelefono: null });
    expect(erroresDatosEmpresa({ ...form, pagosNombre: "", pagosTelefono: "" }, campos.factura, RUC)).toEqual({});
  });

  it("una direccion de relleno (\"--\") cuenta como faltante", () => {
    const form = formularioDatosEmpresa(empresa({ direccionFiscal: "--" }), FACTURACION);
    expect(Object.keys(erroresDatosEmpresa(form, campos.factura, RUC))).toEqual(["direccionFiscal"]);
  });

  it("valida solo los campos de esa empresa", () => {
    const vacio = { ...formularioDatosEmpresa(empresa(), CONTRATO), telefono: "", partidaElectronica: "", correo: "malo", representanteDocumento: "12" };
    expect(Object.keys(erroresDatosEmpresa(vacio, campos.contrato, "20100171814")).sort()).toEqual(["correo", "representanteDocumento"]);
    expect(Object.keys(erroresDatosEmpresa(vacio, campos.factura, "20100171814"))).toEqual(["correo"]);
  });
});
