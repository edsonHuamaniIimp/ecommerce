"use client";

import { internalApi } from "./internal-api";
import type { ReservaAdminAuspicioRequestDTO, ReservaAdminRequestDTO, ReservaAdminResponseDTO } from "@/types/dto/reserva";

/** Fachada de la reserva interna a nombre de una empresa. */
export const reservasAdminService = {
  crear(body: ReservaAdminRequestDTO) {
    return internalApi.post<ReservaAdminResponseDTO>("/api/reservas/admin", body);
  },
  /** Solicitud de stands y/o auspicios (tipo `reserva_empresa_auspicio`). */
  crearConAuspicios(body: ReservaAdminAuspicioRequestDTO) {
    return internalApi.post<ReservaAdminResponseDTO>("/api/reservas/admin-auspicio", body);
  },
};
