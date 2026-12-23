"use client";

import { useEffect, useState } from "react";
import { Alert, AlertDescription, Badge, Button } from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, ArrowLeftRight, Building2, FileSignature, Info, Loader2, Pencil, Receipt } from "lucide-react";
import { toast } from "sonner";
import type { EmpresasContratoService } from "@/lib/client/api/services/empresas-contrato-service";
import {
  BADGE_STYLES,
  EMPRESAS_CONTRATO_CAMPOS_LABELS,
  EMPRESAS_CONTRATO_CORREO_LABELS,
  EMPRESAS_CONTRATO_TEXTOS,
  MOTIVOS_EMPRESAS_CONTRATO_MENSAJES,
  ROLES_EMPRESA_CONTRATO,
  ROLES_EMPRESA_CONTRATO_LABELS,
  ROLES_EMPRESA_CONTRATO_VALORES,
  TIPO_COMPROBANTE_LABELS,
  type RolEmpresaContrato,
} from "@/lib/shared/constants";
import { facturaAlRepresentante } from "@/lib/shared/utils/datos-empresa-contrato";
import { esRucPeruano, etiquetaTipoDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import { nombrePais } from "@/lib/shared/utils/pais";
import type { EmpresaContratoDTO, EmpresasContratoDTO, FichaEmpresaContratoDTO } from "@/types/dto/solicitudes/empresas-contrato.dto";
import { CambiarEmpresaContratoDialog } from "./cambiar-empresa-contrato-dialog";
import { DatosEmpresaContratoDialog } from "./datos-empresa-contrato-dialog";

interface Props {
  /** Rutas de la pantalla: `empresasContratoSolicitudes` o `empresasContratoFacturacion`. */
  servicio: EmpresasContratoService;
  solicitudId: string;
  /** true = el usuario puede editar la ficha de las empresas ("Modificar datos"). */
  puedeModificar: boolean;
  /** Refresca la fila tras cambiar una empresa o sus datos. */
  onChanged: () => void;
}

const AYUDA: Record<RolEmpresaContrato, string> = {
  [ROLES_EMPRESA_CONTRATO.CONTRATO]: EMPRESAS_CONTRATO_TEXTOS.AYUDA_CONTRATO,
  [ROLES_EMPRESA_CONTRATO.FACTURACION]: EMPRESAS_CONTRATO_TEXTOS.AYUDA_FACTURACION,
};

function Linea({ etiqueta, valor }: { etiqueta: string; valor: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] text-muted-foreground">{etiqueta}</dt>
      <dd className="break-words text-[11px] text-foreground">{valor?.trim() || "—"}</dd>
    </div>
  );
}

function EmpresaRol({ rol, empresa, comprobante, misma, ocupado, onCambiar, onModificar }: {
  rol: RolEmpresaContrato;
  empresa: EmpresaContratoDTO | null;
  comprobante: string | null;
  /** true = la misma empresa firma y factura. */
  misma: boolean;
  ocupado: boolean;
  onCambiar: () => void;
  /** null = no se pueden corregir sus datos (sin permiso, sin ficha o solicitud de baja). */
  onModificar: (() => void) | null;
}) {
  const esContrato = rol === ROLES_EMPRESA_CONTRATO.CONTRATO;
  const Icono = esContrato ? FileSignature : Receipt;
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-3">
      <header className="space-y-0.5">
        <h5 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Icono className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span>{ROLES_EMPRESA_CONTRATO_LABELS[rol]}</span>
        </h5>
        <p className="text-[11px] text-muted-foreground">{AYUDA[rol]}</p>
      </header>

      {empresa ? (
        <div className="flex-1 space-y-2">
          <p className="break-words text-sm font-semibold leading-snug text-foreground">{empresa.razonSocial}</p>
          <dl className="space-y-1.5">
            <Linea etiqueta={etiquetaTipoDocumentoEmpresa(empresa.tipoDocumento, empresa.documento)} valor={empresa.documento} />
            {(esContrato || !esRucPeruano(empresa.documento)) && <Linea etiqueta="País" valor={empresa.pais ? nombrePais(empresa.pais) : null} />}
            <Linea etiqueta="Dirección fiscal" valor={empresa.direccion} />
            {esContrato ? (
              <>
                <Linea etiqueta={EMPRESAS_CONTRATO_CORREO_LABELS[rol]} valor={empresa.correo} />
                <Linea etiqueta="Representante legal" valor={[empresa.representante, empresa.representanteDocumento].filter(Boolean).join(" · ")} />
              </>
            ) : (
              <>
                <Linea etiqueta="Teléfono" valor={empresa.telefono} />
                <Linea etiqueta={EMPRESAS_CONTRATO_CORREO_LABELS[rol]} valor={empresa.correo} />
                <Linea etiqueta={EMPRESAS_CONTRATO_CAMPOS_LABELS.pagosNombre} valor={empresa.responsablePagos} />
                <Linea etiqueta="Comprobante" valor={comprobante ? (TIPO_COMPROBANTE_LABELS[comprobante] ?? comprobante) : null} />
              </>
            )}
          </dl>
          {empresa.faltantes.length > 0 && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <span className="text-[11px]">{EMPRESAS_CONTRATO_TEXTOS.FALTAN_DATOS} {empresa.faltantes.join(", ")}.</span>
              </AlertDescription>
            </Alert>
          )}
        </div>
      ) : (
        <p className="flex-1 text-xs text-muted-foreground">{EMPRESAS_CONTRATO_TEXTOS.SIN_EMPRESA}</p>
      )}

      {(empresa?.motivoNoCambiar || (misma && !esContrato)) && (
        <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>{empresa?.motivoNoCambiar ? MOTIVOS_EMPRESAS_CONTRATO_MENSAJES[empresa.motivoNoCambiar] : EMPRESAS_CONTRATO_TEXTOS.MISMA_AYUDA}</span>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 flex-1 gap-1.5 text-xs"
          disabled={ocupado || !empresa || Boolean(empresa.motivoNoCambiar)}
          onClick={onCambiar}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          <span>{EMPRESAS_CONTRATO_TEXTOS.CAMBIAR}</span>
        </Button>
        {onModificar && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 flex-1 gap-1.5 border-primary/40 text-xs text-primary hover:bg-primary/10"
            disabled={ocupado}
            onClick={onModificar}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{EMPRESAS_CONTRATO_TEXTOS.MODIFICAR}</span>
          </Button>
        )}
      </div>
    </section>
  );
}

/**
 * Pabellones internacionales (administrador y Facturacion PI): que empresa firma el contrato y cual recibe la factura. Por
 * defecto es la misma. Permite cambiar cada una y corregir sus datos, porque la empresa no tiene cuenta en el portal.
 */
export function EmpresasContratoCard({ servicio, solicitudId, puedeModificar, onChanged }: Props) {
  const [carga, setCarga] = useState<{ solicitudId: string; info: EmpresasContratoDTO | null; error: string | null } | null>(null);
  const [cambiando, setCambiando] = useState<RolEmpresaContrato | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /** Empresa cuyos datos se corrigen; `deLaSolicitud` = al guardar pasan a la solicitud (false = recien elegida). */
  const [ficha, setFicha] = useState<{ empresa: FichaEmpresaContratoDTO; rol: RolEmpresaContrato; deLaSolicitud: boolean } | null>(null);
  /** Sube al guardar la ficha de la empresa recien elegida: el dialogo de cambio vuelve a leer sus datos. */
  const [versionFicha, setVersionFicha] = useState(0);
  const cargando = carga?.solicitudId !== solicitudId;
  const info = cargando ? null : carga.info;

  useEffect(() => {
    let activo = true;
    servicio
      .consultar(solicitudId)
      .then((data) => { if (activo) setCarga({ solicitudId, info: data, error: null }); })
      .catch((e: unknown) => {
        if (activo) setCarga({ solicitudId, info: null, error: e instanceof Error ? e.message : EMPRESAS_CONTRATO_TEXTOS.ERROR_CARGA });
      });
    return () => { activo = false; };
  }, [servicio, solicitudId]);

  if (!info) {
    return cargando ? (
      <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{EMPRESAS_CONTRATO_TEXTOS.CARGANDO}</span>
      </div>
    ) : (
      <p className="py-6 text-xs text-destructive">{carga?.error ?? EMPRESAS_CONTRATO_TEXTOS.ERROR_CARGA}</p>
    );
  }

  const abrirFicha = async (empresaId: string, rol: RolEmpresaContrato, deLaSolicitud: boolean) => {
    setOcupado(true);
    try {
      setFicha({ empresa: await servicio.ficha(solicitudId, rol, empresaId), rol, deLaSolicitud });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : EMPRESAS_CONTRATO_TEXTOS.ERROR_EMPRESA);
    } finally {
      setOcupado(false);
    }
  };

  /* La ficha ya se guardo en Empresas: ahora sus datos pasan a esta solicitud (y a su contrato si no esta firmado). */
  const llevarDatosALaSolicitud = async (rol: RolEmpresaContrato) => {
    setOcupado(true);
    try {
      const resultado = await servicio.actualizar({ solicitudId, rol });
      setCarga({ solicitudId, info: resultado, error: null });
      toast.success(resultado.contratoGenerado ? EMPRESAS_CONTRATO_TEXTOS.EXITO_DATOS_CONTRATO : EMPRESAS_CONTRATO_TEXTOS.EXITO_DATOS);
      onChanged();
    } catch (e) {
      toast.error(`${EMPRESAS_CONTRATO_TEXTOS.ERROR_DATOS} ${e instanceof Error ? e.message : EMPRESAS_CONTRATO_TEXTOS.ERROR}`);
      const data = await servicio.consultar(solicitudId).catch(() => null);
      if (data) setCarga({ solicitudId, info: data, error: null });
    } finally {
      setOcupado(false);
    }
  };

  const empresas: Record<RolEmpresaContrato, EmpresaContratoDTO | null> = {
    [ROLES_EMPRESA_CONTRATO.CONTRATO]: info.contrato,
    [ROLES_EMPRESA_CONTRATO.FACTURACION]: info.facturacion,
  };
  const avisosModificar = info.motivoNoModificar || !puedeModificar
    ? []
    : [
        ...(info.contratoFirmado ? [EMPRESAS_CONTRATO_TEXTOS.FIRMADO_MODIFICAR] : []),
        ...(info.registradaEnSie ? [EMPRESAS_CONTRATO_TEXTOS.SIE_MODIFICAR] : []),
      ];

  return (
    <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-primary" />
          <span className="text-[11px] font-bold tracking-widest text-muted-foreground uppercase">{EMPRESAS_CONTRATO_TEXTOS.TITULO}</span>
        </span>
        <Badge className={`pointer-events-none text-[10px] ${info.mismaEmpresa ? BADGE_STYLES.NEUTRAL : BADGE_STYLES.WARNING}`}>
          <span>{info.mismaEmpresa ? EMPRESAS_CONTRATO_TEXTOS.MISMA : EMPRESAS_CONTRATO_TEXTOS.DISTINTAS}</span>
        </Badge>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">{EMPRESAS_CONTRATO_TEXTOS.DESCRIPCION}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        {ROLES_EMPRESA_CONTRATO_VALORES.map((rol) => {
          const empresa = empresas[rol];
          const empresaId = empresa?.id ?? null;
          return (
            <EmpresaRol
              key={rol}
              rol={rol}
              empresa={empresa}
              comprobante={info.tipoComprobante}
              misma={info.mismaEmpresa}
              ocupado={ocupado}
              onCambiar={() => setCambiando(rol)}
              onModificar={puedeModificar && empresaId && !info.motivoNoModificar ? () => { void abrirFicha(empresaId, rol, true); } : null}
            />
          );
        })}
      </div>

      {ocupado && (
        <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>{EMPRESAS_CONTRATO_TEXTOS.PROCESANDO}</span>
        </p>
      )}
      {avisosModificar.map((aviso) => (
        <p key={aviso} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>{aviso}</span>
        </p>
      ))}

      {cambiando && (
        <CambiarEmpresaContratoDialog
          servicio={servicio}
          solicitudId={solicitudId}
          rol={cambiando}
          actual={empresas[cambiando]}
          versionFicha={versionFicha}
          onClose={() => setCambiando(null)}
          onCambiada={(resultado) => {
            setCarga({ solicitudId, info: resultado, error: null });
            setCambiando(null);
            onChanged();
          }}
          onModificar={puedeModificar ? (empresaId) => { void abrirFicha(empresaId, cambiando, false); } : null}
        />
      )}
      {ficha && (
        <DatosEmpresaContratoDialog
          key={`${ficha.empresa.id}-${ficha.rol}`}
          servicio={servicio}
          solicitudId={solicitudId}
          empresa={ficha.empresa}
          rol={ficha.rol}
          vigente={ficha.deLaSolicitud ? empresas[ficha.rol] : null}
          alRepresentante={
            ficha.deLaSolicitud
            && ficha.rol === ROLES_EMPRESA_CONTRATO.FACTURACION
            && facturaAlRepresentante(info.tipoComprobante, ficha.empresa.tipoDocumento)
          }
          compartida={ficha.deLaSolicitud && info.mismaEmpresa}
          onClose={() => setFicha(null)}
          onGuardada={() => {
            const { rol, deLaSolicitud } = ficha;
            setFicha(null);
            if (deLaSolicitud) void llevarDatosALaSolicitud(rol);
            else {
              setVersionFicha((v) => v + 1);
              toast.success(EMPRESAS_CONTRATO_TEXTOS.EXITO_FICHA);
            }
          }}
        />
      )}
    </div>
  );
}
