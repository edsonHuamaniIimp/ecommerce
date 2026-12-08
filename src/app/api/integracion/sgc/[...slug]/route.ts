import { createRouter } from "@/lib/server/router";
import { integracionSgcController } from "@/controllers/integracion-sgc.controller";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* APIs que consume el SGC (vinculo de expedientes de auspicios). El webhook vive en `sgc/webhook`. */
export const { GET, PUT } = createRouter({
  GET: {
    solicitudes: (req) => integracionSgcController.solicitudes(req),
  },
  PUT: {
    vinculo: (req) => integracionSgcController.vinculo(req),
  },
});
