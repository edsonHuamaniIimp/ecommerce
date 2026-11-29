"use client";

import { useState } from "react";
import { Button } from "@nrivera-iimp/ui-kit-iimp";
import { FacturacionView } from "@/components/facturacion/facturacion-view";
import { FacturacionEstadisticas } from "@/components/facturacion/facturacion-estadisticas";
import type { VistaFacturacion } from "@/lib/shared/constants";

type ModoFacturacion = "bandeja" | "estadisticas";

/**
 * Pagina de una vista de Facturacion con dos modos (como la matriz de DD): la bandeja de siempre y las
 * estadisticas. La bandeja queda montada al cambiar de modo para conservar busqueda y filtros.
 */
export function FacturacionPagina({ vista }: { vista: VistaFacturacion }) {
  const [modo, setModo] = useState<ModoFacturacion>("bandeja");
  const [estadisticasVistas, setEstadisticasVistas] = useState(false);
  const [filtroExterno, setFiltroExterno] = useState<{ valor: string | null; nonce: number } | null>(null);

  const elegir = (siguiente: ModoFacturacion) => {
    setModo(siguiente);
    if (siguiente === "estadisticas") setEstadisticasVistas(true);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-2">
        <Button type="button" size="sm" variant={modo === "bandeja" ? "default" : "outline"} className="h-8 text-xs" onClick={() => elegir("bandeja")}>
          Bandeja
        </Button>
        <Button type="button" size="sm" variant={modo === "estadisticas" ? "default" : "outline"} className="h-8 text-xs" onClick={() => elegir("estadisticas")}>
          Estadísticas
        </Button>
      </div>

      <div hidden={modo !== "bandeja"}>
        <FacturacionView vista={vista} requerimientoExterno={filtroExterno} />
      </div>
      {estadisticasVistas && (
        <div hidden={modo !== "estadisticas"}>
          <FacturacionEstadisticas
            vista={vista}
            onVerBandeja={(requerimiento) => {
              setFiltroExterno((previo) => ({ valor: requerimiento, nonce: (previo?.nonce ?? 0) + 1 }));
              setModo("bandeja");
            }}
          />
        </div>
      )}
    </div>
  );
}
