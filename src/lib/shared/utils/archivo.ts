import { ARCHIVO_NOMBRE_MAX_CARACTERES, GOOGLE_DRIVE, UPLOAD_ALLOWED_EXTENSIONS } from "@/lib/shared/constants";

/** Barras de ruta (`/` y `\`): no van en un nombre de archivo. */
const BARRAS_DE_RUTA = /\s*[\\/]+\s*/g;
/** Puntos y espacios al final del texto, antes de poner la extension. */
const CIERRE_SUELTO = /[\s.]+$/;

export const archivoUtils = {
  /** true si la URL (sin query) apunta a un PDF. */
  esPdf(url: string | null | undefined): boolean {
    if (!url) return false;
    const base = url.split("?")[0] ?? "";
    return base.trim().toLowerCase().endsWith(".pdf");
  },

  /** Id del archivo de un link de Google Drive ("open?id=", "/file/d/{id}/view"...); null si no es de Drive. */
  idGoogleDrive(url: string | null | undefined): string | null {
    let parsed: URL;
    try {
      parsed = new URL(String(url ?? "").trim());
    } catch {
      return null;
    }
    if (!GOOGLE_DRIVE.HOSTS.includes(parsed.hostname)) return null;
    return /\/d\/([\w-]+)/.exec(parsed.pathname)?.[1] ?? parsed.searchParams.get("id") ?? null;
  },

  /** URL para mostrar en un iframe: el visor de Drive para sus links; la misma URL en otro caso. */
  urlVistaPrevia(url: string): string {
    const id = archivoUtils.idGoogleDrive(url);
    return id ? GOOGLE_DRIVE.VISTA_PREVIA.replace("{id}", id) : url;
  },

  /** Extension en minusculas del nombre (sin query); "" si no tiene una valida. */
  extensionDeArchivo(nombre: string): string {
    const base = String(nombre ?? "").trim().toLowerCase().split("?")[0] ?? "";
    const punto = base.lastIndexOf(".");
    if (punto <= 0 || punto === base.length - 1) return "";
    return base.slice(punto + 1);
  },

  /**
   * Nombre de descarga que termina en la extension real del archivo guardado (la de `url`).
   * Cambia `/` y `\` por `-`, no duplica el punto final (`S.A.C.` -> `S.A.C.pdf`) y recorta
   * el texto, nunca la extension, a `maxCaracteres`. Si la URL no trae extension, solo limpia.
   */
  nombreConExtension(nombre: string, url: string, maxCaracteres = ARCHIVO_NOMBRE_MAX_CARACTERES): string {
    const limpio = String(nombre ?? "").replace(BARRAS_DE_RUTA, " - ").trim();
    const archivoGuardado = (String(url ?? "").split("?")[0] ?? "").split("/").pop() ?? "";
    const extension = archivoUtils.extensionDeArchivo(archivoGuardado);
    if (!extension) return limpio.slice(0, maxCaracteres).trim();

    const yaLaTiene = archivoUtils.extensionDeArchivo(limpio) === extension;
    const sufijo = yaLaTiene ? limpio.slice(limpio.length - extension.length - 1) : `.${extension}`;
    const texto = yaLaTiene ? limpio.slice(0, -sufijo.length) : limpio;
    const base =
      texto.slice(0, Math.max(maxCaracteres - sufijo.length, 0)).replace(CIERRE_SUELTO, "") ||
      archivoGuardado.slice(0, -sufijo.length);
    return `${base}${sufijo}`;
  },

  /**
   * Nombre que no repite el de otro archivo: "carta.pdf" pasa a "carta (2).pdf" si ya hay una "carta".
   * Compara sin extension, mayusculas ni tildes (asi identifica el SGC los documentos por su titulo).
   */
  nombreSinRepetir(nombre: string, existentes: readonly string[], maxCaracteres = ARCHIVO_NOMBRE_MAX_CARACTERES): string {
    const separar = (valor: string): { base: string; extension: string } => {
      const limpio = String(valor ?? "").trim();
      const ext = archivoUtils.extensionDeArchivo(limpio);
      return ext
        ? { base: limpio.slice(0, limpio.length - ext.length - 1).trim(), extension: limpio.slice(limpio.length - ext.length - 1) }
        : { base: limpio, extension: "" };
    };
    const clave = (base: string) => base.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    const usados = new Set(existentes.map((existente) => clave(separar(existente).base)));
    const { base, extension } = separar(nombre);
    const recortar = (sufijo: string) => `${base.slice(0, Math.max(maxCaracteres - extension.length - sufijo.length, 1)).trim()}${sufijo}`;
    let candidato = recortar("");
    for (let n = 2; usados.has(clave(candidato)); n += 1) candidato = recortar(` (${n})`);
    return `${candidato}${extension}`;
  },

  /** true si la extension del nombre esta permitida (por defecto, la lista global de /api/upload). */
  extensionPermitida(nombre: string, permitidas: readonly string[] = UPLOAD_ALLOWED_EXTENSIONS): boolean {
    const ext = archivoUtils.extensionDeArchivo(nombre);
    return Boolean(ext) && permitidas.includes(ext);
  },

  /**
   * Valor de `Content-Disposition` con el nombre original: `filename` en ASCII (sin tildes ni
   * comillas) para navegadores antiguos y `filename*` en UTF-8 (RFC 6266).
   */
  contentDisposition(nombre: string, disposicion: "inline" | "attachment" = "attachment"): string {
    const original = String(nombre ?? "").replace(BARRAS_DE_RUTA, " - ").trim();
    const ascii = original
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^\w.-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    /* RFC 5987: `'`, `(`, `)` y `*` tambien se codifican (encodeURIComponent los deja). */
    const utf8 = encodeURIComponent(original || ascii || "archivo").replace(
      /['()*]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    return `${disposicion}; filename="${ascii || "archivo"}"; filename*=UTF-8''${utf8}`;
  },

  /** Descarga un Blob en el navegador con el nombre indicado (no-op en SSR). */
  descargarBlob(blob: Blob, nombre: string): void {
    if (typeof window === "undefined") return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  },
};
