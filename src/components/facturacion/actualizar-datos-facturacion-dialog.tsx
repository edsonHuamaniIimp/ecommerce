"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@nrivera-iimp/ui-kit-iimp";
import { CheckCircle2, Info, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { facturacionService } from "@/lib/client/api/services/facturacion-service";
import type { DatosFacturacionActualizablesResponseDTO } from "@/types/dto/facturacion";

interface Props {
  /** Solicitud cuyos datos se refrescan; `null` = modal cerrado. */
  solicitudId: string | null;
  onOpenChange: (open: boolean) => void;
  /** Se invoca tras aplicar los cambios, para refrescar la bandeja. */
  onActualizado?: () => void;
}

/**
 * Modal "Actualizar datos" de la bandeja de Facturacion: muestra que datos de la solicitud (razon social, documento,
 * direccion, correo de facturacion...) cambiarian con la ficha vigente de la empresa y solo los guarda al confirmar.
 */
export function ActualizarDatosFacturacionDialog({ solicitudId, onOpenChange, onActualizado }: Props) {
  const [vista, setVista] = useState<DatosFacturacionActualizablesResponseDTO | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aplicando, setAplicando] = useState(false);

  const cargar = useCallback(async (id: string) => {
    setCargando(true);
    setError(null);
    setVista(null);
    try {
      setVista(await facturacionService.previsualizarActualizacionDatos(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo consultar los datos de la empresa");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (!solicitudId) return;
    /* Se difiere al siguiente tick: el modal se monta antes de lanzar la consulta. */
    const t = setTimeout(() => { void cargar(solicitudId); }, 0);
    return () => clearTimeout(t);
  }, [solicitudId, cargar]);

  const confirmar = async () => {
    if (!solicitudId) return;
    setAplicando(true);
    try {
      const resultado = await facturacionService.actualizarDatos(solicitudId);
      toast.success(
        resultado.actualizado
          ? `Datos actualizados (${resultado.cambios.length} ${resultado.cambios.length === 1 ? "cambio" : "cambios"})`
          : "Los datos ya estaban al día",
      );
      onActualizado?.();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudieron actualizar los datos");
    } finally {
      setAplicando(false);
    }
  };

  const hayCambios = (vista?.cambios.length ?? 0) > 0;

  return (
    <Dialog open={solicitudId !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            <span>Actualizar datos de la solicitud</span>
          </DialogTitle>
        </DialogHeader>

        {cargando && (
          <div className="space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {error && <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

        {vista && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Se compararon los datos de la solicitud con la ficha vigente de <span className="font-medium text-slate-800">{vista.empresa}</span>.
            </p>

            {hayCambios ? (
              <>
                <p className="text-sm text-slate-600">Si aceptas, la solicitud quedará con estos cambios:</p>
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Dato</TableHead>
                        <TableHead className="text-xs">Actual</TableHead>
                        <TableHead className="text-xs">Nuevo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {vista.cambios.map((c) => (
                        <TableRow key={c.campo}>
                          <TableCell className="text-xs font-medium">{c.etiqueta}</TableCell>
                          <TableCell className="break-all text-xs text-muted-foreground">{c.actual ?? "—"}</TableCell>
                          <TableCell className="break-all text-xs font-medium text-slate-800">{c.nuevo ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {vista.registradaEnSie && (
                  <p className="flex gap-2 rounded-md bg-slate-50 p-3 text-xs text-slate-600">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Esta solicitud ya fue registrada en el SIE: lo que ya se envió no se modifica. Los datos nuevos se usarán
                      en los próximos envíos y en las pantallas del sistema.
                    </span>
                  </p>
                )}
              </>
            ) : (
              <p className="flex items-center gap-2 rounded-md bg-emerald-50 p-3 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>Los datos de la solicitud ya coinciden con los de la empresa. No hay nada que actualizar.</span>
              </p>
            )}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1 rounded-full" onClick={() => onOpenChange(false)} disabled={aplicando}>
            {hayCambios ? "Cancelar" : "Cerrar"}
          </Button>
          {hayCambios && (
            <Button size="sm" className="flex-1 rounded-full" onClick={() => { void confirmar(); }} disabled={aplicando}>
              {aplicando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>Aceptar y actualizar</span>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
