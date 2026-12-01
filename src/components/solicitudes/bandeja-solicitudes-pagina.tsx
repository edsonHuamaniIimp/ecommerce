"use client";

import { SolicitudesManager } from "@/components/solicitudes/solicitudes-manager";
import { PaginaDashboard } from "@/components/dashboard/pagina-dashboard";
import { useSesion } from "@/hooks/use-sesion";
import { BANDEJAS_SOLICITUD, type SolicitudesFiltroTipo } from "@/lib/shared/constants";

/** Pagina de una bandeja de solicitudes: titulo, descripcion y tipo salen de `BANDEJAS_SOLICITUD`. */
export function BandejaSolicitudesPagina({ tipo }: { tipo: SolicitudesFiltroTipo }) {
  const { session, cargando } = useSesion();
  const eventoId = session?.eventoId ?? "";
  const { titulo, descripcion } = BANDEJAS_SOLICITUD[tipo];

  return (
    <PaginaDashboard
      titulo={titulo}
      descripcion={descripcion}
      cargando={cargando}
      tieneEvento={Boolean(eventoId)}
      ancho="amplio"
    >
      <SolicitudesManager eventoId={eventoId} tipo={tipo} />
    </PaginaDashboard>
  );
}
