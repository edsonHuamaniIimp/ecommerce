import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { error } from "@/lib/server/api-response";
import { getSession } from "@/lib/server/auth";
import { API_ERROR_CODES, DOCUMENTACION_BPMN_CONTENT_TYPE, DOCUMENTACION_MENSAJES, MIME_CONTENT_TYPES, MIME_CONTENT_TYPE_DEFAULT } from "@/lib/shared/constants";
import { DOCUMENTACION_CARPETAS, documentacionInternaUtils } from "@/lib/shared/documentacion-interna";

export const documentacionController = {
  /** Entrega un manual o diagrama interno. `archivo` sale del catalogo (ver route.ts), nunca de texto libre. */
  async archivo(archivo: string): Promise<NextResponse> {
    const session = await getSession();
    if (!session) return error(API_ERROR_CODES.UNAUTHORIZED, DOCUMENTACION_MENSAJES.NO_AUTORIZADO, 401);
    const documento = documentacionInternaUtils.porArchivo(archivo, session.permissions);
    if (!documento) return error(API_ERROR_CODES.FORBIDDEN, DOCUMENTACION_MENSAJES.SIN_PERMISO, 403);

    const esBpmn = archivo === documento.bpmn;
    try {
      const bytes = await readFile(path.join(process.cwd(), "docs", DOCUMENTACION_CARPETAS[documento.tipo], archivo));
      return new NextResponse(new Uint8Array(bytes), {
        headers: {
          "Content-Type": esBpmn ? DOCUMENTACION_BPMN_CONTENT_TYPE : MIME_CONTENT_TYPES[path.extname(archivo).slice(1)] ?? MIME_CONTENT_TYPE_DEFAULT,
          "Content-Disposition": `${esBpmn ? "attachment" : "inline"}; filename="${archivo}"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      return error(API_ERROR_CODES.NOT_FOUND, DOCUMENTACION_MENSAJES.NO_ENCONTRADO, 404);
    }
  },
};
