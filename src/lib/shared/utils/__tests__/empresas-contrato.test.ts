import { describe, expect, it } from "vitest";
import {
  ESTADOS_DOCUMENTO_SOLICITUD,
  MOTIVOS_EMPRESAS_CONTRATO,
  ROLES,
  ROLES_EMPRESA_CONTRATO,
  ROLES_PERMISSIONS,
  TIPOS_COMPROBANTE,
  TIPOS_DOCUMENTO_EMPRESA,
  TIPOS_DOCUMENTO_SOLICITUD,
  TIPOS_SOLICITUD,
  type Rol,
} from "@/lib/shared/constants";
import { admiteEmpresasContrato, comprobanteDeEmpresa, contratoPabellonFirmado, motivoNoCambiarEmpresa, motivoNoModificarEmpresas, puedeCambiarEmpresasContrato, puedeCambiarEmpresasEnFacturacion } from "../empresas-contrato";

const { CONTRATO, FACTURACION } = ROLES_EMPRESA_CONTRATO;
const doc = (categoria: string, createdAt: string, extra: Record<string, unknown> = {}) => ({
  categoria, createdAt, userId: null, estado: ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO, ...extra,
});
const contrato = doc(TIPOS_DOCUMENTO_SOLICITUD.CONTRATO, "2026-12-01T10:00:00Z");
const firmado = doc(TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO, "2026-12-02T10:00:00Z");
const pabellon = { tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA, flgActivo: true, iimpContrato: null, docsAdjuntos: [contrato] };

describe("empresas del contrato en pabellones", () => {
  it("solo aplica a pabellones: ni regulares ni stands y auspicios", () => {
    expect(admiteEmpresasContrato(TIPOS_SOLICITUD.RESERVA_EMPRESA)).toBe(true);
    expect(admiteEmpresasContrato(null)).toBe(false);
    expect(admiteEmpresasContrato(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO)).toBe(false);
    expect(motivoNoCambiarEmpresa({ ...pabellon, tipo: null }, CONTRATO)).toBe(MOTIVOS_EMPRESAS_CONTRATO.NO_ES_PABELLON);
  });

  it("detecta el contrato firmado que carga el Asociado sin usuario", () => {
    expect(contratoPabellonFirmado([contrato])).toBe(false);
    expect(contratoPabellonFirmado([contrato, firmado])).toBe(true);
    expect(contratoPabellonFirmado([contrato, { ...firmado, userId: "user-1" }])).toBe(true);
  });

  it("una firma observada, reemplazada o anterior al contrato vigente ya no cuenta", () => {
    expect(contratoPabellonFirmado([contrato, { ...firmado, estado: ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO }])).toBe(false);
    expect(contratoPabellonFirmado([contrato, { ...firmado, estado: ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO }])).toBe(false);
    expect(contratoPabellonFirmado([{ ...contrato, createdAt: "2026-12-03T10:00:00Z" }, firmado])).toBe(false);
  });

  it("sin firma ni SIE se puede cambiar cualquiera de las dos", () => {
    expect(motivoNoCambiarEmpresa(pabellon, CONTRATO)).toBeNull();
    expect(motivoNoCambiarEmpresa(pabellon, FACTURACION)).toBeNull();
  });

  it("firmado: no se cambia ninguna, pero si se corrigen datos", () => {
    const s = { ...pabellon, docsAdjuntos: [contrato, firmado] };
    expect(motivoNoCambiarEmpresa(s, CONTRATO)).toBe(MOTIVOS_EMPRESAS_CONTRATO.CONTRATO_FIRMADO);
    expect(motivoNoCambiarEmpresa(s, FACTURACION)).toBe(MOTIVOS_EMPRESAS_CONTRATO.CONTRATO_FIRMADO);
    expect(motivoNoModificarEmpresas(s)).toBeNull();
  });

  it("registrada en el SIE: la que factura no cambia; la del contrato si", () => {
    const s = { ...pabellon, iimpContrato: "0000000077" };
    expect(motivoNoCambiarEmpresa(s, FACTURACION)).toBe(MOTIVOS_EMPRESAS_CONTRATO.REGISTRADA_EN_SIE);
    expect(motivoNoCambiarEmpresa(s, CONTRATO)).toBeNull();
    expect(motivoNoModificarEmpresas(s)).toBeNull();
  });

  it("con el comprobante de una cuota cargado: la que factura no cambia; la del contrato si", () => {
    const s = { tipo: "reserva_empresa", flgActivo: true, iimpContrato: null, tieneComprobanteCuota: true, docsAdjuntos: [] };
    expect(motivoNoCambiarEmpresa(s, "facturacion")).toBe("comprobante_cargado");
    expect(motivoNoCambiarEmpresa(s, "contrato")).toBeNull();
    expect(motivoNoModificarEmpresas(s)).toBeNull();
  });

  it("Solicitudes PI: solo el administrador; Facturacion PI: todo el que entra ahi, y ningun otro rol", () => {
    expect(puedeCambiarEmpresasContrato(["facturacion:view", "empresas:manage"])).toBe(false);
    expect(puedeCambiarEmpresasContrato(["solicitudes:upload"])).toBe(true);
    expect(puedeCambiarEmpresasContrato(["admin:full"])).toBe(true);
    const enFacturacion = (Object.keys(ROLES_PERMISSIONS) as Rol[]).filter((rol) => puedeCambiarEmpresasEnFacturacion(ROLES_PERMISSIONS[rol]));
    expect(enFacturacion.sort()).toEqual([ROLES.ADMIN, ROLES.CONTABILIDAD].sort());
  });

  it("dada de baja: ni cambiar ni corregir", () => {
    const s = { ...pabellon, flgActivo: false };
    expect(motivoNoCambiarEmpresa(s, CONTRATO)).toBe(MOTIVOS_EMPRESAS_CONTRATO.DADA_DE_BAJA);
    expect(motivoNoModificarEmpresas(s)).toBe(MOTIVOS_EMPRESAS_CONTRATO.DADA_DE_BAJA);
  });

  it("comprobante: con RUC factura; extranjera, boleta", () => {
    expect(comprobanteDeEmpresa(TIPOS_DOCUMENTO_EMPRESA.RUC)).toBe(TIPOS_COMPROBANTE.FACTURA);
    expect(comprobanteDeEmpresa(TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO)).toBe(TIPOS_COMPROBANTE.BOLETA);
  });
});
