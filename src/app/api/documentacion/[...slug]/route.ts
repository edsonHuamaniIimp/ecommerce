import { createRouter } from "@/lib/server/router";
import { documentacionController } from "@/controllers/documentacion.controller";
import { documentacionInternaUtils } from "@/lib/shared/documentacion-interna";

/* Lista cerrada: una ruta por cada archivo del catalogo. */
export const { GET } = createRouter({
  GET: Object.fromEntries(
    documentacionInternaUtils.archivos().map((archivo) => [archivo, () => documentacionController.archivo(archivo)]),
  ),
});
