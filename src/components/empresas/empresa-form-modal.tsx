"use client";

import { useRef, useState } from "react";
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@nrivera-iimp/ui-kit-iimp";
import { AtSign, Image as ImageIcon, Loader2, Pencil, Search, Upload, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { empresasService } from "@/lib/client/api/services/empresas-service";
import { entidadesService, type EmpresaEntidadDTO } from "@/lib/client/api/services/entidades-service";
import { sunatService } from "@/lib/client/api/services/sunat-service";
import { uploadService } from "@/lib/client/api/services/upload-service";
import { REGEX_EMAIL, REGEX_RUC, TIPOS_COMPROBANTE, TIPOS_DOCUMENTO_EMPRESA, TIPOS_DOCUMENTO_PERSONA, TIPOS_DOCUMENTO_PERSONA_LABELS, TIPO_COMPROBANTE_LABELS, TOAST_AVISO_DURACION_MS } from "@/lib/shared/constants";
import { validarDocumentoPersona } from "@/lib/shared/utils/documento-persona";
import { errorRucPeruanoComoRut, etiquetaTipoDocumentoEmpresa, normalizarDocumentoEmpresa, resolverTipoDocumentoEmpresa, validarDocumentoEmpresa } from "@/lib/shared/utils/documento-empresa";
import type { EmpresaDTO, EmpresaFuenteDTO } from "@/types/dto/empresas";
import { PaisSelect } from "@/components/shared/pais-select";
import { esEmailProvisional } from "@/lib/shared/utils/email";
import { RepresentanteLegalModal } from "./representante-legal-modal";
import { CambiarCorreoAccesoModal } from "./cambiar-correo-acceso-modal";
import { RepresentantesAdicionalesEditor } from "@/components/empresa/representantes-adicionales-editor";
import {
  erroresRepresentantesAdicionales,
  representanteAdicionalDesdeDTO,
  representanteAdicionalPayload,
  type RepresentanteAdicionalErrores,
  type RepresentanteAdicionalForm,
} from "@/lib/shared/utils/representantes-adicionales";

interface Props {
  /** Empresa a editar; null = alta. */
  empresa: EmpresaDTO | null;
  onClose: () => void;
  onSaved: () => void;
}

interface FormState {
  ruc: string;
  tipoDocumento: string;
  razonSocial: string;
  pais: string;
  logoUrl: string;
  nombreComercial: string;
  direccionFiscal: string;
  telefono: string;
  emailContacto: string;
  emailFacturacion: string;
  representanteLegalNombre: string;
  representanteLegalTipoDocumento: string;
  representanteLegalDni: string;
  partidaElectronica: string;
  representanteDireccion: string;
  representanteCorreo: string;
  representanteCelular: string;
  representanteFotoUrl: string;
  tipoComprobante: string;
  sitioWeb: string;
}

function formDesdeEmpresa(empresa: EmpresaDTO | null): FormState {
  return {
    ruc: empresa?.ruc ?? "",
    tipoDocumento: empresa?.tipoDocumento ?? "",
    razonSocial: empresa?.razonSocial ?? "",
    pais: empresa?.pais ?? "PE",
    logoUrl: empresa?.logoUrl ?? "",
    nombreComercial: empresa?.nombreComercial ?? "",
    direccionFiscal: empresa?.direccionFiscal ?? "",
    telefono: empresa?.telefono ?? "",
    emailContacto: empresa?.emailContacto ?? "",
    emailFacturacion: empresa?.emailFacturacion ?? "",
    representanteLegalNombre: empresa?.representanteLegalNombre ?? "",
    representanteLegalTipoDocumento: empresa?.representanteLegalTipoDocumento ?? TIPOS_DOCUMENTO_PERSONA.DNI,
    representanteLegalDni: empresa?.representanteLegalDni ?? "",
    partidaElectronica: empresa?.partidaElectronica ?? "",
    representanteDireccion: "",
    representanteCorreo: empresa?.representanteCorreo ?? "",
    representanteCelular: empresa?.representanteCelular ?? "",
    representanteFotoUrl: "",
    tipoComprobante: empresa?.tipoComprobante ?? TIPOS_COMPROBANTE.FACTURA,
    sitioWeb: empresa?.sitioWeb ?? "",
  };
}

function CampoForm({ label, requerido = false, valor, onChange, error, placeholder, tipo = "text", mono = false }: {
  label: string;
  requerido?: boolean;
  valor: string;
  onChange: (valor: string) => void;
  error?: string;
  placeholder?: string;
  tipo?: string;
  mono?: boolean;
}) {
  return (
    <div>
      <Label className="text-xs">
        {label} {requerido && <span className="text-destructive">*</span>}
      </Label>
      <Input
        type={tipo}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`mt-1 h-9 text-sm ${mono ? "font-mono" : ""} ${error ? "border-destructive" : ""}`}
      />
      {error && <p className="mt-1 text-[11px] text-destructive">{error}</p>}
    </div>
  );
}

/** Alta/edicion de una empresa (backoffice). Se monta por apertura (estado limpio). */
export function EmpresaFormModal({ empresa, onClose, onSaved }: Props) {
  const [form, setForm] = useState<FormState>(() => formDesdeEmpresa(empresa));
  const [errores, setErrores] = useState<Partial<Record<keyof FormState, string>>>({});
  const [enviando, setEnviando] = useState(false);
  const [subiendoLogo, setSubiendoLogo] = useState(false);
  /* Consulta previa (RUC y/o razon social): evita registrar sin verificar duplicado local y fuente. */
  const [consultando, setConsultando] = useState(false);
  const [consultado, setConsultado] = useState(false);
  const [duplicadaLocal, setDuplicadaLocal] = useState<EmpresaDTO | null>(null);
  const [encontradaFuente, setEncontradaFuente] = useState<EmpresaFuenteDTO | null>(null);
  const [resultadosFuente, setResultadosFuente] = useState<EmpresaFuenteDTO[] | null>(null);
  const [sieCodeFuente, setSieCodeFuente] = useState<string | null>(null);
  const [avisoConsulta, setAvisoConsulta] = useState<string | null>(null);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  /* Empresa encontrada: se muestra su informacion y "Modificar informacion" abre el formulario. */
  const [mostrarFormulario, setMostrarFormulario] = useState(empresa !== null);
  /* Representante legal: modal adicional (dato del contrato). */
  const [repModalOpen, setRepModalOpen] = useState(false);
  const [representantesAdicionales, setRepresentantesAdicionales] = useState<RepresentanteAdicionalForm[]>(
    () => (empresa?.representantesAdicionales ?? []).map(representanteAdicionalDesdeDTO),
  );
  const [erroresAdicionales, setErroresAdicionales] = useState<RepresentanteAdicionalErrores[]>([]);
  /* Cuenta del Portal (login): su correo se cambia aparte, no con "Guardar cambios". */
  const [cuentaEmail, setCuentaEmail] = useState<string | null>(empresa?.cuentaEmail ?? null);
  const [correoAccesoOpen, setCorreoAccesoOpen] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const esEdicion = empresa !== null;
  /* Documento de empresa: RUC (11 digitos) o RUT/no domiciliado (alfanumerico hasta 20). */
  const documentoEmpresa = normalizarDocumentoEmpresa(form.ruc);
  const tipoDocumentoEmpresa = documentoEmpresa
    ? resolverTipoDocumentoEmpresa(form.tipoDocumento || null, documentoEmpresa)
    : null;
  const documentoEmpresaValido =
    tipoDocumentoEmpresa !== null && validarDocumentoEmpresa(tipoDocumentoEmpresa, documentoEmpresa) === null;

  const onLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setSubiendoLogo(true);
    try {
      const url = await uploadService.subir(file);
      setCampo("logoUrl", url);
    } catch {
      toast.error("No se pudo subir el logo");
    }
    setSubiendoLogo(false);
  };

  const setCampo = (campo: keyof FormState, valor: string) => {
    setForm((prev) => ({ ...prev, [campo]: valor }));
    setErrores((prev) => ({ ...prev, [campo]: undefined }));
    setErrorGeneral(null);
    if (campo === "ruc" || campo === "razonSocial" || campo === "tipoDocumento") {
      setConsultado(false);
      setDuplicadaLocal(null);
      setEncontradaFuente(null);
      setResultadosFuente(null);
      setSieCodeFuente(null);
      setAvisoConsulta(null);
      setMostrarFormulario(false);
    }
  };

  /** Prellena (solo campos vacios) con los datos de la empresa encontrada en la fuente. */
  const aplicarDatosFuente = (fuente: EmpresaFuenteDTO) => {
    const docFuente = normalizarDocumentoEmpresa(fuente.documento);
    const tipoFuente = docFuente ? resolverTipoDocumentoEmpresa(fuente.idTipoDocumento, docFuente) : null;
    const docFuenteValido =
      tipoFuente !== null && validarDocumentoEmpresa(tipoFuente, docFuente) === null;
    setForm((prev) => ({
      ...prev,
      /* El documento hallado (RUC o RUT) se copia para poder enriquecer con SUNAT. */
      ruc: prev.ruc.trim() || (docFuenteValido ? docFuente : prev.ruc),
      tipoDocumento: prev.tipoDocumento || tipoFuente || "",
      razonSocial: prev.razonSocial.trim() || fuente.nombre,
      direccionFiscal: prev.direccionFiscal.trim() || (fuente.direccion ?? ""),
      telefono: prev.telefono.trim() || (fuente.telefono ?? ""),
      emailContacto: prev.emailContacto.trim() || (fuente.correo ?? ""),
    }));
  };

  /** Completa lo que el padron no trae: servicio-persona (correo/telefono/direccion) y SUNAT (direccion). */
  const enriquecerConFuentes = async (documento?: string) => {
    const docFuente = normalizarDocumentoEmpresa(form.ruc) || normalizarDocumentoEmpresa(documento);
    if (docFuente) {
      const fuente = await empresasService.buscarFuente(docFuente).catch(() => null);
      const hallada = fuente?.[0];
      if (hallada) {
        setForm((prev) => ({
          ...prev,
          razonSocial: prev.razonSocial.trim() || hallada.nombre,
          direccionFiscal: prev.direccionFiscal.trim() || (hallada.direccion ?? ""),
          telefono: prev.telefono.trim() || (hallada.telefono ?? ""),
          emailContacto: prev.emailContacto.trim() || (hallada.correo ?? ""),
        }));
      }
      /* SUNAT solo aplica a RUC peruano. */
      if (REGEX_RUC.test(docFuente)) {
        const r = await sunatService.consultarRuc(docFuente).catch(() => null);
        if (r) {
          setForm((prev) => ({
            ...prev,
            razonSocial: prev.razonSocial.trim() || r.razonSocial || prev.razonSocial,
            direccionFiscal: prev.direccionFiscal.trim() || r.direccion || prev.direccionFiscal,
          }));
        }
      }
    }
  };

  /** Empresa del padron IIMP (API de entidades, la misma del perfil) -> DTO de la fuente. */
  const aFuenteDTO = (e: EmpresaEntidadDTO): EmpresaFuenteDTO => ({
    sieCode: e.idEmpresa,
    nombre: e.razonSocial,
    idTipoDocumento: REGEX_RUC.test(e.documento) ? TIPOS_DOCUMENTO_EMPRESA.RUC : TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO,
    documento: e.documento,
    direccion: null,
    correo: null,
    telefono: null,
  });

  /**
   * Consulta previa (criterio: no crear sin consultar): duplicado local por RUC exacto
   * (bloquea) y empresa(s) en el padron IIMP (por RUC y/o razon social) y en
   * servicio-persona (best-effort: puede no estar accesible). Se elige con "Usar".
   */
  const consultar = async () => {
    const documento = normalizarDocumentoEmpresa(form.ruc);
    const nombre = form.razonSocial.trim();
    const esDocumentoValido =
      documento.length >= 6 && documentoEmpresaValido;
    if (!esDocumentoValido && nombre.length < 3) {
      setErrores((prev) => ({ ...prev, ruc: "Ingresa el RUC/RUT o al menos 3 letras de la razon social" }));
      return;
    }
    setConsultando(true);
    setDuplicadaLocal(null);
    setEncontradaFuente(null);
    setResultadosFuente(null);
    setSieCodeFuente(null);
    setAvisoConsulta(null);
    setMostrarFormulario(false);
    try {
      if (esDocumentoValido) {
        const pagina = await empresasService.listar({ page: 1, perPage: 10, search: documento });
        setDuplicadaLocal((pagina.data ?? []).find((e) => normalizarDocumentoEmpresa(e.ruc) === documento) ?? null);
      }

      const coincidencias: EmpresaFuenteDTO[] = [];
      const agregar = (lista: EmpresaFuenteDTO[]) => {
        for (const e of lista) {
          if (!coincidencias.some((c) => (c.sieCode && c.sieCode === e.sieCode) || (c.documento && c.documento === e.documento))) {
            coincidencias.push(e);
          }
        }
      };

      /* Padron IIMP (API de entidades): por RUC exacto y/o por razon social. */
      const delPadron: EmpresaFuenteDTO[] = [];
      try {
        if (esDocumentoValido) agregarPadron(delPadron, await entidadesService.buscarEmpresas(documento));
        if (nombre.length >= 3) agregarPadron(delPadron, await entidadesService.buscarEmpresas(nombre));
      } catch {
        /* padron no disponible: seguimos con servicio-persona */
      }

      let exacta: EmpresaFuenteDTO | null = null;
      if (esDocumentoValido) {
        exacta = delPadron.find((e) => normalizarDocumentoEmpresa(e.documento) === documento) ?? null;
      }
      if (!exacta) agregar(delPadron);

      /* Fuente servicio-persona (best-effort, sin bloquear la consulta). */
      try {
        if (!exacta && esDocumentoValido) {
          const porDocumento = await empresasService.buscarFuente(documento);
          exacta = porDocumento.find((e) => normalizarDocumentoEmpresa(e.documento) === documento) ?? null;
          if (!exacta) agregar(porDocumento);
        }
        if (!exacta && nombre.length >= 3) {
          agregar(await empresasService.buscarFuente(nombre));
        }
      } catch (err) {
        setAvisoConsulta(err instanceof Error ? err.message : "servicio-persona no disponible");
      }

      if (exacta) {
        setEncontradaFuente(exacta);
        setSieCodeFuente(exacta.sieCode || null);
        aplicarDatosFuente(exacta);
        void enriquecerConFuentes(exacta.documento);
      } else if (coincidencias.length > 0) {
        setResultadosFuente(coincidencias);
      }
      setConsultado(true);
    } finally {
      setConsultando(false);
    }
  };

  /** Agrega resultados del padron IIMP evitando duplicados por SIE/documento. */
  const agregarPadron = (destino: EmpresaFuenteDTO[], lista: EmpresaEntidadDTO[]) => {
    for (const e of lista.map(aFuenteDTO)) {
      if (!destino.some((d) => (d.sieCode && d.sieCode === e.sieCode) || (d.documento && d.documento === e.documento))) {
        destino.push(e);
      }
    }
  };

  const validar = (): boolean => {
    const nuevos: Partial<Record<keyof FormState, string>> = {};
    if (!form.tipoDocumento) nuevos.tipoDocumento = "Selecciona si es RUC o RUT";
    /* Un RUC peruano no se registra como RUT: la empresa quedaria extranjera (boleta). */
    const errorRucComoRut = errorRucPeruanoComoRut(tipoDocumentoEmpresa, documentoEmpresa);
    if (errorRucComoRut) nuevos.tipoDocumento = errorRucComoRut;
    if (!form.razonSocial.trim()) nuevos.razonSocial = "La razon social es obligatoria";
    if (!documentoEmpresaValido) {
      nuevos.ruc = tipoDocumentoEmpresa === TIPOS_DOCUMENTO_EMPRESA.RUC
        ? "El RUC debe tener 11 digitos"
        : "Ingresa un RUT/documento extranjero valido (hasta 20 caracteres)";
    }
    const correos = [form.emailContacto, form.emailFacturacion, form.representanteCorreo]
      .map((correo) => correo.trim())
      .filter(Boolean);
    if (correos.length === 0) {
      nuevos.emailFacturacion = "Ingresa al menos un correo de contacto, facturacion o representante";
    }
    if (form.emailContacto.trim() && !REGEX_EMAIL.test(form.emailContacto.trim())) {
      nuevos.emailContacto = "Correo invalido";
    }
    if (form.emailFacturacion.trim() && !REGEX_EMAIL.test(form.emailFacturacion.trim())) {
      nuevos.emailFacturacion = "Correo invalido";
    }
    /* El representante legal es obligatorio (alta y edicion): firma el contrato y es titular de la cuenta. */
    if (!form.representanteLegalNombre.trim()) {
      nuevos.representanteLegalNombre = "El representante legal es obligatorio";
    } else if (!form.representanteLegalDni.trim() || validarDocumentoPersona(form.representanteLegalTipoDocumento, form.representanteLegalDni.trim())) {
      nuevos.representanteLegalDni = "El documento del representante legal es obligatorio y debe ser valido";
    }
    const erroresReps = erroresRepresentantesAdicionales(representantesAdicionales);
    const hayErroresReps = erroresReps.some((error) => Object.keys(error).length > 0);
    if (hayErroresReps) {
      setErroresAdicionales(erroresReps);
    } else {
      setErroresAdicionales([]);
    }
    setErrores(nuevos);
    return Object.keys(nuevos).length === 0 && !hayErroresReps;
  };

  const handleSubmit = async () => {
    setErrorGeneral(null);
    if (!validar()) {
      setErrorGeneral("Completa los datos obligatorios: revisa los campos marcados en el formulario.");
      /* En la vista resumida los errores no son visibles: abre el formulario. */
      setMostrarFormulario(true);
      return;
    }
    if (!esEdicion) {
      if (!consultado) {
        setErrorGeneral("Consulta el documento (RUC/RUT) antes de registrar.");
        setMostrarFormulario(true);
        return;
      }
      if (duplicadaLocal) {
        setErrorGeneral(`Ya existe una empresa con este documento: ${duplicadaLocal.razonSocial}`);
        setMostrarFormulario(true);
        return;
      }
    }
    setEnviando(true);
    try {
      const payload = {
        ruc: documentoEmpresa,
        tipoDocumento: tipoDocumentoEmpresa,
        razonSocial: form.razonSocial.trim(),
        pais: form.pais,
        sieCode: sieCodeFuente,
        logoUrl: form.logoUrl || null,
        nombreComercial: form.nombreComercial.trim() || null,
        direccionFiscal: form.direccionFiscal.trim() || null,
        telefono: form.telefono.trim() || null,
        emailContacto: form.emailContacto.trim() || null,
        emailFacturacion: form.emailFacturacion.trim() || null,
        representanteLegalNombre: form.representanteLegalNombre.trim() || null,
        representanteLegalTipoDocumento: form.representanteLegalTipoDocumento,
        representanteLegalDni: form.representanteLegalDni.trim() || null,
        partidaElectronica: form.partidaElectronica.trim() || null,
        representanteDireccion: form.representanteDireccion.trim() || null,
        representanteCorreo: form.representanteCorreo.trim() || null,
        representanteCelular: form.representanteCelular.trim() || null,
        representanteFotoUrl: form.representanteFotoUrl || null,
        tipoComprobante: form.tipoComprobante,
        sitioWeb: form.sitioWeb.trim() || null,
        representantesAdicionales: representantesAdicionales.map(representanteAdicionalPayload),
      };
      if (esEdicion && empresa) {
        await empresasService.actualizar({ id: empresa.id, ...payload });
        toast.success("Empresa actualizada");
      } else {
        const creada = await empresasService.crear(payload);
        /* Avisos que no bloquean el alta (p. ej. el correo del representante ya tiene cuenta en otra empresa). */
        if (creada.avisos?.length) {
          toast.warning(`Empresa registrada. ${creada.avisos.join(" ")}`, { duration: TOAST_AVISO_DURACION_MS });
        } else {
          toast.success("Empresa registrada. Podras crear su cuenta y enviar credenciales.");
        }
      }
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar la empresa");
    }
    setEnviando(false);
  };

  /** Control compacto del representante legal: abre el modal adicional (dato del contrato). */
  const errorRepresentante = errores.representanteLegalNombre ?? errores.representanteLegalDni;
  const controlRepresentante = (
    <div className={`rounded-lg border px-3 py-2.5 ${errorRepresentante ? "border-destructive" : "border-border"}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-foreground">Representante legal</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {form.representanteLegalNombre || form.representanteLegalDni
              ? `${form.representanteLegalNombre || "—"} · ${TIPOS_DOCUMENTO_PERSONA_LABELS[form.representanteLegalTipoDocumento] ?? form.representanteLegalTipoDocumento} ${form.representanteLegalDni || "—"}${form.representanteCorreo ? ` · ${form.representanteCorreo}` : ""}${form.partidaElectronica ? ` · Partida ${form.partidaElectronica}` : ""}`
              : "Se usa en el contrato. Con DNI se consulta RENIEC; con carné o pasaporte se usa el padrón interno."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setRepModalOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" />
            <span>{form.representanteLegalNombre || form.representanteLegalDni ? "Editar" : "Agregar"}</span>
          </Button>
          {(form.representanteLegalNombre || form.representanteLegalDni) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-destructive"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  representanteLegalNombre: "",
                  representanteLegalTipoDocumento: TIPOS_DOCUMENTO_PERSONA.DNI,
                  representanteLegalDni: "",
                  partidaElectronica: "",
                  representanteDireccion: "",
                  representanteCorreo: "",
                  representanteCelular: "",
                  representanteFotoUrl: "",
                }))
              }
            >
              <span>Quitar</span>
            </Button>
          )}
        </div>
      </div>
      {errorRepresentante && <p className="mt-1 text-[11px] text-destructive">{errorRepresentante}</p>}
    </div>
  );

  /** Empresa encontrada en la fuente: se muestra su informacion con opcion de modificar. */
  const mostrarResumen = !esEdicion && !mostrarFormulario && Boolean(encontradaFuente) && !duplicadaLocal;

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-border pb-3 text-left">
          <DialogTitle className="text-base font-semibold">
            {esEdicion ? "Editar empresa" : "Nueva empresa"}
          </DialogTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            La razon social, documento (RUC/RUT), direccion y representante legal alimentan el contrato: la empresa debera
            validarlos en su primer acceso al portal.
          </p>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-4">
          {mostrarResumen && encontradaFuente ? (
            <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Empresa encontrada</p>
                  <p className="truncate text-sm font-semibold text-foreground">{encontradaFuente.nombre}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {documentoEmpresa ? `${etiquetaTipoDocumentoEmpresa(tipoDocumentoEmpresa)} ${documentoEmpresa}` : (encontradaFuente.documento || "—")}
                    {" · "}SIE {encontradaFuente.sieCode || "—"}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" className="h-8 shrink-0 gap-1.5 text-xs" onClick={() => setMostrarFormulario(true)}>
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Modificar informacion</span>
                </Button>
              </div>
              <div className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
                <p><span className="text-muted-foreground">Direccion fiscal: </span>{form.direccionFiscal || "—"}</p>
                <p><span className="text-muted-foreground">Telefono: </span>{form.telefono || "—"}</p>
                <p><span className="text-muted-foreground">Correo de contacto: </span>{form.emailContacto || "—"}</p>
                <p><span className="text-muted-foreground">Correo de facturacion: </span>{form.emailFacturacion || "—"}</p>
              </div>
              {controlRepresentante}
              <p className="text-[11px] text-muted-foreground">
                <span>
                  El padron entrega razon social, RUC/SIE y (via SUNAT) la direccion fiscal. Telefono, correos y
                  representante no vienen en esas fuentes: completalos con &ldquo;Modificar informacion&rdquo; o los
                  validara la empresa en su primer acceso al portal.
                </span>
              </p>
            </div>
          ) : (
            <>
          <div>
            <Label className="text-xs">Tipo de documento <span className="text-destructive">*</span></Label>
            <Select value={form.tipoDocumento || undefined} onValueChange={(value) => setCampo("tipoDocumento", value)}>
              <SelectTrigger className={`mt-1 h-9 text-sm ${errores.tipoDocumento ? "border-destructive" : ""}`}>
                <SelectValue placeholder="Selecciona RUC o RUT" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TIPOS_DOCUMENTO_EMPRESA.RUC}>RUC (Peru, 11 digitos)</SelectItem>
                <SelectItem value={TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO}>RUT / No domiciliado</SelectItem>
              </SelectContent>
            </Select>
            {errores.tipoDocumento && <p className="mt-1 text-[11px] text-destructive">{errores.tipoDocumento}</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoForm label="Razon social" requerido valor={form.razonSocial} onChange={(v) => setCampo("razonSocial", v)} error={errores.razonSocial} placeholder="Minera Cordillera S.A.C." />
            <div>
              <Label className="text-xs">RUC / RUT <span className="text-destructive">*</span></Label>
              <div className="mt-1 flex gap-2">
                <Input
                  value={form.ruc}
                  onChange={(e) => { setCampo("ruc", e.target.value); }}
                  onBlur={() => { if (!esEdicion && ((documentoEmpresaValido && documentoEmpresa.length >= 6) || form.razonSocial.trim().length >= 3)) void consultar(); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void consultar(); } }}
                  placeholder="20601234567 o 965744207"
                  className={`h-9 font-mono text-sm ${errores.ruc ? "border-destructive" : ""}`}
                />
                <Button type="button" variant="outline" size="sm" className="h-9 shrink-0 text-xs" disabled={consultando} onClick={() => { void consultar(); }}>
                  {consultando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                  <span>Consultar</span>
                </Button>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                <span>Consulta por RUC/RUT (exacto) o razon social (prefijo) antes de registrar.</span>
              </p>
              {errores.ruc && <p className="mt-1 text-[11px] text-destructive"><span>{errores.ruc}</span></p>}
              {!esEdicion && duplicadaLocal && (
                <p className="mt-1 text-[11px] text-destructive">
                  <span>Ya existe en el sistema: {duplicadaLocal.razonSocial}. Editala desde la bandeja.</span>
                </p>
              )}
              {!esEdicion && !duplicadaLocal && encontradaFuente && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  <span>Encontrada: {encontradaFuente.nombre} (SIE {encontradaFuente.sieCode || "sin codigo"}). Se reutilizara al registrar.</span>
                </p>
              )}
              {!esEdicion && !duplicadaLocal && resultadosFuente && resultadosFuente.length > 0 && (
                <div className="mt-2 max-h-[160px] space-y-0.5 overflow-y-auto rounded-lg border border-border p-1">
                  {resultadosFuente.map((e) => (
                    <div key={e.sieCode || e.documento || e.nombre} className="flex items-center justify-between gap-2 rounded px-1 py-1">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium"><span>{e.nombre}</span></p>
                        <p className="font-mono text-[10px] text-muted-foreground">
                          <span>{e.documento || "—"} · {e.sieCode || "—"}</span>
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 shrink-0 text-xs"
                        onClick={() => { setEncontradaFuente(e); setSieCodeFuente(e.sieCode || null); aplicarDatosFuente(e); setResultadosFuente(null); void enriquecerConFuentes(e.documento); }}
                      >
                        <span>Usar</span>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              {!esEdicion && !duplicadaLocal && consultado && !encontradaFuente && !resultadosFuente && !avisoConsulta && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  <span>No esta en el padron IIMP ni en servicio-persona: se creara al registrar (requiere direccion, correo y telefono).</span>
                </p>
              )}
              {!esEdicion && avisoConsulta && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  <span>servicio-persona no disponible ({avisoConsulta}); se consulto el padron IIMP. Puedes registrar igual.</span>
                </p>
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoForm label="Nombre comercial" valor={form.nombreComercial} onChange={(v) => setCampo("nombreComercial", v)} placeholder="Minera Cordillera" />
            <CampoForm label="Direccion fiscal" valor={form.direccionFiscal} onChange={(v) => setCampo("direccionFiscal", v)} placeholder="Av. Los Ingenieros 245, Lima" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoForm label="Correo de contacto" tipo="email" valor={form.emailContacto} onChange={(v) => setCampo("emailContacto", v)} error={errores.emailContacto} placeholder="contacto@empresa.pe" />
            <CampoForm label="Correo de facturacion" tipo="email" valor={form.emailFacturacion} onChange={(v) => setCampo("emailFacturacion", v)} error={errores.emailFacturacion} placeholder="facturacion@empresa.pe" />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Registra al menos un correo: contacto, facturacion o el correo del representante legal.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoForm label="Telefono" valor={form.telefono} onChange={(v) => setCampo("telefono", v)} placeholder="+51 987 654 321" />
            <CampoForm label="Sitio web" valor={form.sitioWeb} onChange={(v) => setCampo("sitioWeb", v)} placeholder="www.empresa.pe" />
          </div>
          <div>
            <Label className="text-xs">País de la empresa</Label>
            <PaisSelect
              id="empresa-pais"
              value={form.pais}
              onChange={(valor) => setCampo("pais", valor)}
              error={errores.pais}
            />
          </div>
          {controlRepresentante}
          {esEdicion && (
            <div className="rounded-lg border border-border px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">Cuenta del Portal (correo de acceso)</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    <span>
                      {cuentaEmail
                        ? esEmailProvisional(cuentaEmail)
                          ? `${cuentaEmail} · ingresa solo con RUC/RUT`
                          : cuentaEmail
                        : "La empresa aun no tiene cuenta del Portal."}
                    </span>
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 shrink-0 gap-1.5 text-xs"
                  disabled={!cuentaEmail || enviando}
                  onClick={() => setCorreoAccesoOpen(true)}
                >
                  <AtSign className="h-3.5 w-3.5" />
                  <span>Cambiar correo de acceso</span>
                </Button>
              </div>
            </div>
          )}
          <RepresentantesAdicionalesEditor
            value={representantesAdicionales}
            onChange={(valor) => {
              setRepresentantesAdicionales(valor);
              setErroresAdicionales([]);
            }}
            errores={erroresAdicionales}
          />
          <div>
            <Label className="text-xs">Logo de la empresa</Label>
            <div className="mt-1 flex items-center gap-3">
              {form.logoUrl ? (
                <img src={form.logoUrl} alt="Logo de la empresa" className="h-12 w-12 rounded-lg border bg-white object-contain p-1" />
              ) : (
                <span className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed text-muted-foreground">
                  <ImageIcon className="h-4 w-4" />
                </span>
              )}
              <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void onLogoFile(e); }} />
              <Button type="button" variant="outline" size="sm" className="rounded-full text-xs" disabled={subiendoLogo} onClick={() => logoRef.current?.click()}>
                {subiendoLogo ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />}
                {form.logoUrl ? "Cambiar logo" : "Subir logo"}
              </Button>
              {form.logoUrl && (
                <Button type="button" variant="ghost" size="sm" className="rounded-full text-xs text-destructive" onClick={() => setCampo("logoUrl", "")}>
                  Quitar
                </Button>
              )}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">PNG o JPG; se pinta en los stands reservados de la empresa en el mapa.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-xs">Tipo de comprobante preferido</Label>
              <Select value={form.tipoComprobante} onValueChange={(v) => setCampo("tipoComprobante", v)}>
                <SelectTrigger className="mt-1 h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.values(TIPOS_COMPROBANTE).map((tipo) => (
                    <SelectItem key={tipo} value={tipo}>
                      <span>{TIPO_COMPROBANTE_LABELS[tipo] ?? tipo}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
            </>
          )}
        </div>

        {errorGeneral && (
          <p className="shrink-0 border-t border-destructive/30 pt-2 text-xs text-destructive">
            <span>{errorGeneral}</span>
          </p>
        )}

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border pt-3">
          <Button variant="outline" size="sm" className="rounded-full px-4 text-xs" onClick={onClose} disabled={enviando}>
            <span>Cancelar</span>
          </Button>
          <Button
            size="sm"
            className="rounded-full px-4 text-xs font-semibold"
            onClick={handleSubmit}
            disabled={enviando || consultando || (!esEdicion && (!consultado || Boolean(duplicadaLocal)))}
          >
            {enviando && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            <span>{esEdicion ? "Guardar cambios" : "Registrar empresa"}</span>
          </Button>
        </div>

        {repModalOpen && (
          <RepresentanteLegalModal
            inicial={{
              nombre: form.representanteLegalNombre,
              tipoDocumento: form.representanteLegalTipoDocumento,
              dni: form.representanteLegalDni,
              partida: form.partidaElectronica,
              direccion: form.representanteDireccion,
              correo: form.representanteCorreo,
              celular: form.representanteCelular,
              fotoUrl: form.representanteFotoUrl,
            }}
            onGuardar={(datos) => setForm((prev) => ({ ...prev, ...datos }))}
            onClose={() => setRepModalOpen(false)}
          />
        )}

        {correoAccesoOpen && empresa && cuentaEmail && (
          <CambiarCorreoAccesoModal
            empresaId={empresa.id}
            razonSocial={form.razonSocial || empresa.razonSocial}
            correoActual={cuentaEmail}
            correoRepresentante={form.representanteCorreo}
            onClose={() => setCorreoAccesoOpen(false)}
            onCambiado={(resultado) => {
              setCuentaEmail(resultado.empresa.cuentaEmail ?? resultado.emailNuevo);
              /* Evita que "Guardar cambios" devuelva el correo anterior al representante. */
              if (resultado.representanteActualizado) {
                setForm((prev) => ({ ...prev, representanteCorreo: resultado.emailNuevo }));
              }
              onSaved();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
