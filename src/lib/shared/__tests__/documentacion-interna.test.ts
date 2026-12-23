import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DOCUMENTACION_GRUPOS, DOCUMENTACION_TIPOS, PERMISSIONS, ROLES, ROLES_PERMISSIONS, type Rol } from "@/lib/shared/constants";
import { DOCUMENTACION_CARPETAS, DOCUMENTOS_INTERNOS, documentacionInternaUtils } from "../documentacion-interna";

const ids = (rol: Rol) => documentacionInternaUtils.visibles(ROLES_PERMISSIONS[rol]).map((d) => d.id);

const DIAGRAMAS = DOCUMENTOS_INTERNOS.filter((d) => d.tipo === DOCUMENTACION_TIPOS.DIAGRAMA);

describe("documentacion interna", () => {
  it("el cliente no ve ningun documento ni sin permisos ni con sus permisos", () => {
    expect(ids(ROLES.CLIENTE)).toEqual([]);
    expect(documentacionInternaUtils.visibles([])).toEqual([]);
    /* Compartir otro permiso con el personal no alcanza. */
    expect(documentacionInternaUtils.visibles([PERMISSIONS.SOLICITUDES_VIEW])).toEqual([]);
  });

  it.each([ROLES.ASOCIADO, ROLES.LOGISTICA, ROLES.LEGAL, ROLES.COMUNICACION, ROLES.CONTABILIDAD])(
    "%s ve los manuales y todos los diagramas, menos el manual del Administrador",
    (rol) => {
      const visibles = ids(rol);
      expect(visibles).toContain("manual-asociado");
      expect(visibles).toContain("manual-procesos");
      expect(visibles.filter((id) => id.startsWith("proceso-"))).toHaveLength(DIAGRAMAS.length);
      expect(visibles).not.toContain("manual-administrador");
    },
  );

  it("el administrador ve todo", () => {
    expect(ids(ROLES.ADMIN)).toHaveLength(DOCUMENTOS_INTERNOS.length);
  });

  it("cada documento sale en un solo modulo y ningun id se repite", () => {
    const enModulos = documentacionInternaUtils.porGrupo(DOCUMENTOS_INTERNOS).flatMap((m) => m.documentos.map((d) => d.id));
    expect([...enModulos].sort()).toEqual(DOCUMENTOS_INTERNOS.map((d) => d.id).sort());
    expect(new Set(enModulos).size).toBe(DOCUMENTOS_INTERNOS.length);
  });

  it("cada modulo reune su manual y sus diagramas; debida diligencia va aparte", () => {
    const modulos = documentacionInternaUtils.porGrupo(DOCUMENTOS_INTERNOS);
    expect(modulos.map((m) => m.grupo)).toEqual(Object.values(DOCUMENTACION_GRUPOS));
    for (const { grupo, documentos } of modulos) {
      expect(documentos.some((d) => d.tipo === DOCUMENTACION_TIPOS.MANUAL), grupo).toBe(true);
      expect(documentos.some((d) => d.tipo === DOCUMENTACION_TIPOS.DIAGRAMA), grupo).toBe(true);
    }
    const deDd = DOCUMENTOS_INTERNOS.filter((d) => d.archivo?.startsWith("05-") || d.id === "manual-debida-diligencia").map((d) => d.id);
    expect(modulos.find((m) => m.grupo === DOCUMENTACION_GRUPOS.DEBIDA_DILIGENCIA)?.documentos.map((d) => d.id)).toEqual(deDd);
  });

  it("sin permiso de administrador, un modulo sin documentos visibles no sale", () => {
    const soloAdmin = DOCUMENTOS_INTERNOS.filter((d) => d.id === "manual-administrador");
    expect(documentacionInternaUtils.porGrupo(soloAdmin).map((m) => m.grupo)).toEqual([DOCUMENTACION_GRUPOS.ADMINISTRACION]);
    expect(documentacionInternaUtils.porGrupo([])).toEqual([]);
  });

  it("no entrega por nombre un archivo que la persona no puede ver", () => {
    const asociado = ROLES_PERMISSIONS[ROLES.ASOCIADO];
    expect(documentacionInternaUtils.porArchivo("manual-administrador.pdf", asociado)).toBeNull();
    expect(documentacionInternaUtils.porArchivo("../07-seguridad/x.pdf", asociado)).toBeNull();
    expect(documentacionInternaUtils.porArchivo("02-facturacion.bpmn", asociado)?.id).toBe("proceso-facturacion");
  });

  it("cada archivo del catalogo existe en docs/ y no en la carpeta publica", () => {
    for (const documento of DOCUMENTOS_INTERNOS) {
      for (const archivo of [documento.archivo, documento.bpmn]) {
        if (!archivo) continue;
        expect(existsSync(path.join(process.cwd(), "docs", DOCUMENTACION_CARPETAS[documento.tipo], archivo)), archivo).toBe(true);
        expect(existsSync(path.join(process.cwd(), "public", "manual", archivo)), archivo).toBe(false);
      }
    }
  });

  it("la imagen Docker incluye las dos carpetas y sigue sin llevar el resto de docs/", () => {
    const ignore = readFileSync(path.join(process.cwd(), ".dockerignore"), "utf8").split(/\r?\n/);
    expect(ignore).toContain("docs/");
    expect(ignore.filter((l) => l.startsWith("!docs/"))).toEqual([
      "!docs/08-manual/manual-*.pdf",
      "!docs/09-procesos/*.png",
      "!docs/09-procesos/*.bpmn",
    ]);
  });
});
