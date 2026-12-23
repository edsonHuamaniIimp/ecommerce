import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MANUAL_HTML } from "@/app/(public)/manual/content";
import { MANUAL_DD_HTML } from "@/app/(public)/manual/content-dd";
import { MANUAL_FACTURACION_HTML } from "@/app/(public)/manual/content-facturacion";
import { MANUAL_SUBSANACION_HTML } from "@/app/(public)/manual/content-subsanacion";
import { MANUALES_POR_CASO } from "@/components/manual/manual-casos-contenido";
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

  it("los manuales del cliente no muestran procesos ni pantallas internas", () => {
    const publicos = [MANUAL_HTML, MANUAL_DD_HTML, MANUAL_FACTURACION_HTML, MANUAL_SUBSANACION_HTML, JSON.stringify(MANUALES_POR_CASO)];
    const interno = /documentId|pieceId|observationId|\/resend|Solicitudes de alquiler|\/dashboard\/solicitudes|Regenerar y enviar|base de datos|soporte t[eé]cnico/i;
    for (const contenido of publicos) expect(contenido.match(interno)?.[0]).toBeUndefined();
    /* Las capturas internas (img-asociado, img-dd, img-subsanacion...) se quedan en docs/. */
    expect(readdirSync(path.join(process.cwd(), "public", "manual")).filter((c) => c.startsWith("img-"))).toEqual([]);
  });

  it("cada imagen de los manuales del cliente existe en la carpeta publica", () => {
    const contenidos = [MANUAL_HTML, MANUAL_DD_HTML, MANUAL_FACTURACION_HTML, MANUAL_SUBSANACION_HTML, JSON.stringify(MANUALES_POR_CASO)].join("\n");
    const imagenes = [...new Set(contenidos.match(/\/manual\/[\w/.-]+\.png/g))];
    expect(imagenes.length).toBeGreaterThan(0);
    expect(imagenes.filter((i) => !existsSync(path.join(process.cwd(), "public", i)))).toEqual([]);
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
