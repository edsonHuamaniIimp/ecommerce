"use client";

import { useEffect, useState } from "react";
import { Alert, AlertDescription, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, Info, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { EmpresaPicker } from "@/components/shared/empresa-picker";
import type { EmpresasContratoService } from "@/lib/client/api/services/empresas-contrato-service";
import {
  EMPRESAS_CONTRATO_CAMPOS_LABELS,
  EMPRESAS_CONTRATO_CORREO_LABELS,
  EMPRESAS_CONTRATO_TEXTOS,
  ROLES_EMPRESA_CONTRATO,
  ROLES_EMPRESA_CONTRATO_LABELS,
  TIPOS_DOCUMENTO_PERSONA_LABELS,
  type RolEmpresaContrato,
} from "@/lib/shared/constants";
import { camposDatosEmpresa, erroresDatosEmpresa, formularioDatosEmpresa, textoReal, type CampoDatosEmpresaContrato } from "@/lib/shared/utils/datos-empresa-contrato";
import { nombrePais } from "@/lib/shared/utils/pais";
import type { EmpresaContratoDTO, EmpresasContratoCambioDTO, FichaEmpresaContratoDTO } from "@/types/dto/solicitudes/empresas-contrato.dto";
import type { EmpresaAccesoDTO } from "@/types/dto/usuarios/usuario.dto";

interface Props {
  /** Rutas de la pantalla (Solicitudes PI o Facturacion PI). */
  servicio: EmpresasContratoService;
  solicitudId: string;
  rol: RolEmpresaContrato;
  /** Empresa que hoy cumple ese rol. */
  actual: EmpresaContratoDTO | null;
  /** Cambia al guardar la ficha de la elegida: se vuelven a leer sus datos. */
  versionFicha: number;
  onClose: () => void;
  onCambiada: (resultado: EmpresasContratoCambioDTO) => void;
  /** Abre la ficha de la empresa elegida para completar sus datos; null = sin permiso para editarla. */
  onModificar: ((empresaId: string) => void) | null;
}

/** Datos de la empresa elegida que pasaran al contrato o a la factura, marcando los que faltan. */
function DatosElegida({ empresa, rol, onModificar }: { empresa: FichaEmpresaContratoDTO; rol: RolEmpresaContrato; onModificar: (() => void) | null }) {
  const campos = camposDatosEmpresa(rol, empresa.ruc);
  const datos = formularioDatosEmpresa(empresa, rol);
  const errores = erroresDatosEmpresa(datos, campos, empresa.ruc);
  const mostrar = (campo: CampoDatosEmpresaContrato): string => {
    if (campo === "pais") return datos.pais ? nombrePais(datos.pais) : "";
    if (campo === "representanteTipoDocumento") return TIPOS_DOCUMENTO_PERSONA_LABELS[datos.representanteTipoDocumento] ?? "";
    return datos[campo];
  };
  const incompleta = Object.keys(errores).length > 0;
  return (
    <section className="space-y-2 rounded-lg border border-border bg-secondary/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="text-xs font-semibold text-foreground">{EMPRESAS_CONTRATO_TEXTOS.ELEGIR_DATOS}</h5>
        {onModificar && (
          <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={onModificar}>
            <Pencil className="h-3.5 w-3.5" />
            <span>{EMPRESAS_CONTRATO_TEXTOS.MODIFICAR}</span>
          </Button>
        )}
      </div>
      <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
        {campos.filter((campo) => campo !== "razonSocial").map((campo) => (
          <div key={campo} className="min-w-0">
            <dt className="text-[10px] text-muted-foreground">
              {campo === "correo" ? EMPRESAS_CONTRATO_CORREO_LABELS[rol] : EMPRESAS_CONTRATO_CAMPOS_LABELS[campo]}
            </dt>
            <dd className={`break-words text-[11px] ${errores[campo] ? "font-semibold text-destructive" : "text-foreground"}`}>
              {errores[campo] && !textoReal(mostrar(campo)) ? EMPRESAS_CONTRATO_TEXTOS.ELEGIR_FALTA : mostrar(campo).trim() || "—"}
            </dd>
          </div>
        ))}
      </dl>
      {incompleta && <p className="text-[11px] font-medium text-destructive">{EMPRESAS_CONTRATO_TEXTOS.ELEGIR_COMPLETAR}</p>}
    </section>
  );
}

/** Elige otra empresa registrada para firmar el contrato o recibir la factura; al confirmar se genera el contrato. */
export function CambiarEmpresaContratoDialog({ servicio, solicitudId, rol, actual, versionFicha, onClose, onCambiada, onModificar }: Props) {
  const [elegida, setElegida] = useState<EmpresaAccesoDTO | null>(null);
  const [detalle, setDetalle] = useState<FichaEmpresaContratoDTO | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const empresaId = elegida?.empresaId ?? null;
  const esLaMisma = Boolean(empresaId) && empresaId === actual?.id;

  useEffect(() => {
    if (!empresaId) return;
    let activo = true;
    servicio
      .ficha(solicitudId, rol, empresaId)
      .then((empresa) => {
        if (!activo) return;
        setDetalle(empresa);
        setError(null);
      })
      .catch(() => undefined);
    return () => { activo = false; };
  }, [servicio, solicitudId, rol, empresaId, versionFicha]);

  const confirmar = async () => {
    if (!empresaId) return;
    setGuardando(true);
    setError(null);
    try {
      const resultado = await servicio.cambiar({ solicitudId, rol, empresaId });
      toast.success(EMPRESAS_CONTRATO_TEXTOS.EXITO_CAMBIO);
      onCambiada(resultado);
    } catch (e) {
      setError(e instanceof Error ? e.message : EMPRESAS_CONTRATO_TEXTOS.ERROR);
      setGuardando(false);
    }
  };

  return (
    <Dialog open onOpenChange={(abierto) => { if (!abierto && !guardando) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle><span>{EMPRESAS_CONTRATO_TEXTOS.CAMBIAR}: {ROLES_EMPRESA_CONTRATO_LABELS[rol].toLowerCase()}</span></DialogTitle>
          <DialogDescription>{EMPRESAS_CONTRATO_TEXTOS.ELEGIR_DESCRIPCION}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {actual && (
            <p className="text-xs text-muted-foreground">
              <span>{EMPRESAS_CONTRATO_TEXTOS.ELEGIR_ACTUAL} </span>
              <span className="font-medium text-foreground">{actual.razonSocial}</span>
            </p>
          )}
          <EmpresaPicker
            seleccion={elegida}
            onSeleccion={(empresa) => { setElegida(empresa); setError(null); }}
            label={EMPRESAS_CONTRATO_TEXTOS.ELEGIR_NUEVA}
            fuentes={["local"]}
            permitirSinSie
            buscarEmpresas={servicio.buscar}
          />
          {empresaId && !esLaMisma && detalle?.id === empresaId && (
            <DatosElegida empresa={detalle} rol={rol} onModificar={onModificar ? () => onModificar(empresaId) : null} />
          )}
          {empresaId && (
            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <Info className="mt-px h-3.5 w-3.5 shrink-0" />
              <span>
                {esLaMisma
                  ? EMPRESAS_CONTRATO_TEXTOS.ELEGIR_IGUAL
                  : rol === ROLES_EMPRESA_CONTRATO.CONTRATO
                    ? EMPRESAS_CONTRATO_TEXTOS.CONFIRMAR_CONTRATO
                    : EMPRESAS_CONTRATO_TEXTOS.CONFIRMAR_FACTURACION}
              </span>
            </p>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <span className="block text-xs">{error}</span>
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" disabled={guardando} onClick={onClose}>
            <span>{EMPRESAS_CONTRATO_TEXTOS.CANCELAR}</span>
          </Button>
          <Button type="button" size="sm" className="gap-1.5" disabled={!empresaId || esLaMisma || guardando} onClick={() => { void confirmar(); }}>
            {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{EMPRESAS_CONTRATO_TEXTOS.CONFIRMAR_ACCION}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
