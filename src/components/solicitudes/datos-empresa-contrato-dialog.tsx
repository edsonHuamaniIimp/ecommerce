"use client";

import { useState, type ReactNode } from "react";
import { Alert, AlertDescription, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, Info, Loader2 } from "lucide-react";
import { PaisSelect } from "@/components/shared/pais-select";
import type { EmpresasContratoService } from "@/lib/client/api/services/empresas-contrato-service";
import { EMPRESAS_CONTRATO_CAMPOS_LABELS, EMPRESAS_CONTRATO_CORREO_LABELS, EMPRESAS_CONTRATO_TEXTOS, ROLES_EMPRESA_CONTRATO, TIPOS_DOCUMENTO_PERSONA_LABELS, type RolEmpresaContrato } from "@/lib/shared/constants";
import { esRucPeruano, etiquetaTipoDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import {
  CAMPOS_EMPRESA_OPCIONALES,
  camposDatosEmpresa,
  datosDistintosEnSolicitud,
  erroresDatosEmpresa,
  formularioDatosEmpresa,
  type CampoDatosEmpresaContrato,
} from "@/lib/shared/utils/datos-empresa-contrato";
import type { EmpresaContratoDTO, FichaEmpresaContratoDTO } from "@/types/dto/solicitudes/empresas-contrato.dto";

interface Props {
  /** Rutas de la pantalla (Solicitudes PI o Facturacion PI). */
  servicio: EmpresasContratoService;
  solicitudId: string;
  empresa: FichaEmpresaContratoDTO;
  rol: RolEmpresaContrato;
  /** Datos que la solicitud usa hoy; null = la empresa aun no esta en la solicitud. */
  vigente: EmpresaContratoDTO | null;
  /** true = la boleta sale a nombre del representante legal: tambien se corrigen sus datos. */
  alRepresentante: boolean;
  /** true = la misma empresa firma y factura: los datos comunes cambian en las dos. */
  compartida: boolean;
  onClose: () => void;
  onGuardada: () => void;
}

/** Dentro de su recuadro basta el nombre corto. */
const ETIQUETAS_CORTAS: Partial<Record<CampoDatosEmpresaContrato, string>> = {
  representanteNombre: "Nombre completo",
  pagosNombre: "Nombre completo",
  pagosTelefono: "Teléfono",
};

function Aviso({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
      <Info className="mt-px h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Corrige solo los datos que la empresa usa en la solicitud: los del contrato o los de la factura. */
export function DatosEmpresaContratoDialog({ servicio, solicitudId, empresa, rol, vigente, alRepresentante, compartida, onClose, onGuardada }: Props) {
  const esContrato = rol === ROLES_EMPRESA_CONTRATO.CONTRATO;
  const campos = camposDatosEmpresa(rol, empresa.ruc, alRepresentante);
  const enSolicitud = datosDistintosEnSolicitud(empresa, rol, vigente);
  const [form, setForm] = useState(() => formularioDatosEmpresa(empresa, rol));
  const [errores, setErrores] = useState<Partial<Record<CampoDatosEmpresaContrato, string>>>({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cambiar = (campo: CampoDatosEmpresaContrato, valor: string) => {
    setForm((previo) => ({ ...previo, [campo]: valor }));
    setErrores((previo) => ({ ...previo, [campo]: undefined }));
  };

  const guardar = async () => {
    const nuevos = erroresDatosEmpresa(form, campos, empresa.ruc);
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;
    setGuardando(true);
    setError(null);
    try {
      await servicio.corregirFicha({ solicitudId, rol, empresa, form, campos });
      onGuardada();
    } catch (e) {
      setError(e instanceof Error ? e.message : EMPRESAS_CONTRATO_TEXTOS.ERROR);
      setGuardando(false);
    }
  };

  const etiqueta = (campo: CampoDatosEmpresaContrato) => (
    <Label htmlFor={`datos-empresa-${campo}`} className="text-xs">
      <span>{campo === "correo" ? EMPRESAS_CONTRATO_CORREO_LABELS[rol] : (ETIQUETAS_CORTAS[campo] ?? EMPRESAS_CONTRATO_CAMPOS_LABELS[campo])}</span>
      {!CAMPOS_EMPRESA_OPCIONALES.includes(campo) && <span className="text-destructive"> *</span>}
    </Label>
  );
  const textoCampo = (campo: CampoDatosEmpresaContrato, ancho = false) =>
    campos.includes(campo) && (
      <div className={ancho ? "sm:col-span-2" : ""}>
        {etiqueta(campo)}
        <Input
          id={`datos-empresa-${campo}`}
          type={campo === "correo" ? "email" : "text"}
          value={form[campo]}
          disabled={guardando}
          aria-invalid={Boolean(errores[campo])}
          className={`mt-1 h-9 text-sm ${errores[campo] ? "border-destructive" : ""}`}
          onChange={(e) => cambiar(campo, e.target.value)}
        />
        {errores[campo] && <p className="mt-1 text-[11px] text-destructive">{errores[campo]}</p>}
        {campo === "correo" && !esContrato && <p className="mt-1 text-[11px] text-muted-foreground">{EMPRESAS_CONTRATO_TEXTOS.EDITAR_CORREO_FACTURA}</p>}
        {enSolicitud[campo] && (
          <p className="mt-1 break-words text-[11px] text-muted-foreground">{EMPRESAS_CONTRATO_TEXTOS.EDITAR_EN_SOLICITUD} {enSolicitud[campo]}</p>
        )}
      </div>
    );

  return (
    <Dialog open onOpenChange={(abierto) => { if (!abierto && !guardando) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            <span>{esContrato ? EMPRESAS_CONTRATO_TEXTOS.EDITAR_TITULO_CONTRATO : EMPRESAS_CONTRATO_TEXTOS.EDITAR_TITULO_FACTURACION}</span>
          </DialogTitle>
          <DialogDescription>
            <span>{empresa.razonSocial} · {etiquetaTipoDocumentoEmpresa(empresa.tipoDocumento, empresa.ruc)} {empresa.ruc}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Aviso>{EMPRESAS_CONTRATO_TEXTOS.EDITAR_DOCUMENTO}</Aviso>
          <div className="grid gap-3 sm:grid-cols-2">
            {textoCampo("razonSocial", true)}
            {textoCampo("direccionFiscal", true)}
            {campos.includes("pais") && (
              <div>
                {etiqueta("pais")}
                <div className="mt-1">
                  <PaisSelect
                    id="datos-empresa-pais"
                    value={form.pais}
                    onChange={(valor) => cambiar("pais", valor)}
                    error={errores.pais}
                    disabled={guardando || esRucPeruano(empresa.ruc)}
                    triggerClassName="h-9 text-sm"
                  />
                </div>
              </div>
            )}
            {textoCampo("telefono")}
            {textoCampo("correo")}
          </div>

          {campos.includes("pagosNombre") && (
            <fieldset className="rounded-lg border border-border p-3">
              <legend className="px-1 text-xs font-semibold text-foreground">Responsable de pagos (opcional)</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {textoCampo("pagosNombre")}
                {textoCampo("pagosTelefono")}
              </div>
            </fieldset>
          )}

          {campos.includes("representanteNombre") && (
            <fieldset className="space-y-2 rounded-lg border border-border p-3">
              <legend className="px-1 text-xs font-semibold text-foreground">Representante legal</legend>
              {!esContrato && <Aviso>{EMPRESAS_CONTRATO_TEXTOS.EDITAR_BOLETA}</Aviso>}
              <div className="grid gap-3 sm:grid-cols-2">
                {textoCampo("representanteNombre", true)}
                <div>
                  {etiqueta("representanteTipoDocumento")}
                  <Select value={form.representanteTipoDocumento} disabled={guardando} onValueChange={(valor) => cambiar("representanteTipoDocumento", valor)}>
                    <SelectTrigger id="datos-empresa-representanteTipoDocumento" className="mt-1 h-9 w-full text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(TIPOS_DOCUMENTO_PERSONA_LABELS).map(([valor, nombre]) => (
                        <SelectItem key={valor} value={valor}><span>{nombre}</span></SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {textoCampo("representanteDocumento")}
                {textoCampo("partidaElectronica")}
              </div>
            </fieldset>
          )}

          {compartida && <Aviso>{EMPRESAS_CONTRATO_TEXTOS.EDITAR_COMPARTIDOS}</Aviso>}
          <Aviso>{EMPRESAS_CONTRATO_TEXTOS.EDITAR_FICHA}</Aviso>
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription><span className="text-xs">{error}</span></AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" disabled={guardando} onClick={onClose}>
            <span>{EMPRESAS_CONTRATO_TEXTOS.CANCELAR}</span>
          </Button>
          <Button type="button" size="sm" className="gap-1.5" disabled={guardando} onClick={() => { void guardar(); }}>
            {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{EMPRESAS_CONTRATO_TEXTOS.GUARDAR}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
