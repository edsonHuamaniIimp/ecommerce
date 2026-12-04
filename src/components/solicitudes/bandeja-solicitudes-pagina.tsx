"use client";

import { useState } from "react";
import { Button } from "@nrivera-iimp/ui-kit-iimp";
import { SolicitudesManager, type FiltroEtapaExterno } from "@/components/solicitudes/solicitudes-manager";
import { SolicitudesEstadisticas } from "@/components/solicitudes/solicitudes-estadisticas";
import { PaginaDashboard } from "@/components/dashboard/pagina-dashboard";
import { useSesion } from "@/hooks/use-sesion";
import { BANDEJAS_SOLICITUD, type SolicitudesFiltroTipo } from "@/lib/shared/constants";

const MODOS = { BANDEJA: "bandeja", ESTADISTICAS: "estadisticas" } as const;
type ModoBandeja = (typeof MODOS)[keyof typeof MODOS];

/**
 * Pagina de una bandeja de solicitudes: titulo, descripcion y tipo salen de `BANDEJAS_SOLICITUD`.
 * Tiene dos modos (como Facturacion): la bandeja y las estadisticas; la bandeja queda montada
 * al cambiar de modo para conservar busqueda y filtros.
 */
export function BandejaSolicitudesPagina({ tipo }: { tipo: SolicitudesFiltroTipo }) {
  const { session, cargando } = useSesion();
  const eventoId = session?.eventoId ?? "";
  const { titulo, descripcion } = BANDEJAS_SOLICITUD[tipo];
  const [modo, setModo] = useState<ModoBandeja>(MODOS.BANDEJA);
  const [estadisticasVistas, setEstadisticasVistas] = useState(false);
  const [filtroEtapa, setFiltroEtapa] = useState<FiltroEtapaExterno | null>(null);

  const elegir = (siguiente: ModoBandeja) => {
    setModo(siguiente);
    if (siguiente === MODOS.ESTADISTICAS) setEstadisticasVistas(true);
  };

  return (
    <PaginaDashboard
      titulo={titulo}
      descripcion={descripcion}
      cargando={cargando}
      tieneEvento={Boolean(eventoId)}
      ancho="amplio"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" size="sm" variant={modo === MODOS.BANDEJA ? "default" : "outline"} className="h-8 text-xs" onClick={() => elegir(MODOS.BANDEJA)}>
            <span>Bandeja</span>
          </Button>
          <Button type="button" size="sm" variant={modo === MODOS.ESTADISTICAS ? "default" : "outline"} className="h-8 text-xs" onClick={() => elegir(MODOS.ESTADISTICAS)}>
            <span>Estadísticas</span>
          </Button>
        </div>

        <div hidden={modo !== MODOS.BANDEJA} className="space-y-4">
          <SolicitudesManager eventoId={eventoId} tipo={tipo} filtroEtapaExterno={filtroEtapa} />
        </div>
        {estadisticasVistas && (
          <div hidden={modo !== MODOS.ESTADISTICAS}>
            <SolicitudesEstadisticas
              eventoId={eventoId}
              tipo={tipo}
              onVerBandeja={(etapa) => {
                setFiltroEtapa((previo) => ({ etapa, nonce: (previo?.nonce ?? 0) + 1 }));
                setModo(MODOS.BANDEJA);
              }}
            />
          </div>
        )}
      </div>
    </PaginaDashboard>
  );
}
