"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, Card, CardContent } from "@nrivera-iimp/ui-kit-iimp";
import { CalendarClock, Clock3, Wrench } from "lucide-react";
import Link from "next/link";
import { MapaSkeleton } from "@/components/shared/mapa-skeleton";
import { useSesion } from "@/hooks/use-sesion";
import { configuracionService } from "@/lib/client/api/services/configuracion-service";
import { PERMISSIONS } from "@/lib/shared/constants";
import { reservaBloqueadaAhora } from "@/lib/shared/utils/bloqueo-reserva";
import { dateUtils } from "@/lib/shared/utils/date";
import type { PortalConfigDTO } from "@/types/dto/configuracion/portal-config.dto";

const REFRESCO_MS = 15_000;

/**
 * Bloquea la vista de solicitar/reservar stands (/mapa) durante la ventana configurada
 * en /dashboard/configuracion. Los administradores pasan; el resto del portal no se afecta.
 */
export function MapaBloqueoGate({ children }: { children: ReactNode }) {
  const { session, cargando } = useSesion();
  const [config, setConfig] = useState<PortalConfigDTO | null>(null);
  const [consultado, setConsultado] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    let activo = true;
    const cargar = () => {
      configuracionService
        .obtenerPortal()
        .then((valor) => { if (activo) setConfig(valor); })
        .catch(() => { /* si no se puede leer, no se bloquea el mapa */ })
        .finally(() => { if (activo) setConsultado(true); });
    };
    cargar();
    const intervalo = window.setInterval(() => {
      cargar();
      setAhora(Date.now());
    }, REFRESCO_MS);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
  }, []);

  if (!consultado || cargando) return <MapaSkeleton />;

  const esAdmin = session?.permissions?.includes(PERMISSIONS.ADMIN_FULL) ?? false;
  if (esAdmin || !reservaBloqueadaAhora(config, ahora)) return <>{children}</>;

  const ventana = dateUtils.formatDateTimeRangeLima(
    config?.bloqueoReservaInicio ?? null,
    config?.bloqueoReservaFin ?? null,
  );

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-20">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Wrench className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-semibold text-foreground">Solicitud de stands en mantenimiento</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Estamos realizando una actualización programada. Por ahora no es posible solicitar ni reservar stands.
            </p>
          </div>
          <div className="w-full rounded-2xl border border-warning/30 bg-warning/5 p-4 text-left" aria-live="assertive">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <CalendarClock className="h-4 w-4 text-warning" />
              <span>Horario de regreso</span>
            </div>
            <p className="mt-2 flex items-start gap-2 text-sm font-medium text-foreground">
              <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <span>{ventana ?? "Volveremos lo antes posible."}</span>
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard"><span>Volver al panel</span></Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
