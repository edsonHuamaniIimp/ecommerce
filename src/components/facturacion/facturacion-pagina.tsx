"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@nrivera-iimp/ui-kit-iimp";
import { FacturacionView } from "@/components/facturacion/facturacion-view";
import { FacturacionEstadisticas } from "@/components/facturacion/facturacion-estadisticas";
import { ErroresSiePanel } from "@/components/facturacion/errores-sie-panel";
import { authService } from "@/lib/client/api/services/auth-service";
import { archivoUtils } from "@/lib/shared/utils/archivo";
import type { VistaFacturacion } from "@/lib/shared/constants";

type ModoFacturacion = "bandeja" | "estadisticas" | "errores-sie";

/**
 * Pagina de una vista de Facturacion con dos modos (como la matriz de DD): la bandeja de siempre y las
 * estadisticas. La bandeja queda montada al cambiar de modo para conservar busqueda y filtros.
 */
export function FacturacionPagina({ vista }: { vista: VistaFacturacion }) {
  const [modo, setModo] = useState<ModoFacturacion>("bandeja");
  const [estadisticasVistas, setEstadisticasVistas] = useState(false);
  const [erroresSieVistos, setErroresSieVistos] = useState(false);
  const [filtroExterno, setFiltroExterno] = useState<{ valor: string | null; nonce: number } | null>(null);
  const [exportando, setExportando] = useState(false);

  const elegir = (siguiente: ModoFacturacion) => {
    setModo(siguiente);
    if (siguiente === "estadisticas") setEstadisticasVistas(true);
    if (siguiente === "errores-sie") setErroresSieVistos(true);
  };

  /** Excel de pendientes de facturar del evento activo (resumen por empresa, cuotas, proximas, sin orden de pago). */
  const exportarPendientes = async () => {
    setExportando(true);
    try {
      const sesion = await authService.getSession().catch(() => null);
      const qs = new URLSearchParams({ vista });
      if (sesion?.eventoId) qs.set("eventoId", sesion.eventoId);
      const response = await fetch(`/api/facturacion/exportar-pendientes?${qs.toString()}`, { credentials: "include" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message ?? `No se pudo generar el Excel (${response.status})`);
      }
      const blob = await response.blob();
      const nombre = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "pendientes-facturar.xlsx";
      archivoUtils.descargarBlob(blob, nombre);
      toast.success("Excel de pendientes de facturar generado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo descargar el Excel");
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" size="sm" variant="outline" className="mr-auto h-8 gap-1.5 text-xs" disabled={exportando} onClick={() => { void exportarPendientes(); }}>
          <Download className={`h-3.5 w-3.5 ${exportando ? "animate-pulse" : ""}`} />
          <span>{exportando ? "Generando..." : "Exportar pendientes"}</span>
        </Button>
        <Button type="button" size="sm" variant={modo === "bandeja" ? "default" : "outline"} className="h-8 text-xs" onClick={() => elegir("bandeja")}>
          Bandeja
        </Button>
        <Button type="button" size="sm" variant={modo === "estadisticas" ? "default" : "outline"} className="h-8 text-xs" onClick={() => elegir("estadisticas")}>
          Estadísticas
        </Button>
        <Button type="button" size="sm" variant={modo === "errores-sie" ? "default" : "outline"} className="h-8 text-xs" onClick={() => elegir("errores-sie")}>
          Errores SIE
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
      {erroresSieVistos && (
        <div hidden={modo !== "errores-sie"}>
          <ErroresSiePanel vista={vista} />
        </div>
      )}
    </div>
  );
}
