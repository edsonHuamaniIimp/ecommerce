import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PERMISSIONS, ROLES, ROLES_PERMISSIONS, type Rol } from "@/lib/shared/constants";
import { DOCUMENTACION_CARPETAS, DOCUMENTOS_INTERNOS, documentacionInternaUtils } from "../documentacion-interna";

const ids = (rol: Rol) => documentacionInternaUtils.visibles(ROLES_PERMISSIONS[rol]).map((d) => d.id);

describe("documentacion interna", () => {
  it("el cliente no ve ningun documento ni sin permisos ni con sus permisos", () => {
    expect(ids(ROLES.CLIENTE)).toEqual([]);
    expect(documentacionInternaUtils.visibles([])).toEqual([]);
    /* Compartir otro permiso con el personal no alcanza. */
    expect(documentacionInternaUtils.visibles([PERMISSIONS.SOLICITUDES_VIEW])).toEqual([]);
  });

  it.each([ROLES.ASOCIADO, ROLES.LOGISTICA, ROLES.LEGAL, ROLES.COMUNICACION, ROLES.CONTABILIDAD])(
    "%s ve los manuales y los cinco diagramas, menos el manual del Administrador",
    (rol) => {
      const visibles = ids(rol);
      expect(visibles).toContain("manual-asociado");
      expect(visibles.filter((id) => id.startsWith("proceso-"))).toHaveLength(5);
      expect(visibles).not.toContain("manual-administrador");
    },
  );

  it("el administrador ve todo", () => {
    expect(ids(ROLES.ADMIN)).toHaveLength(DOCUMENTOS_INTERNOS.length);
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
