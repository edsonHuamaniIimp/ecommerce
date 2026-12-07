"use client";

import { useMemo, useState } from "react";
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@nrivera-iimp/ui-kit-iimp";
import { AlertCircle, ArrowLeft, ArrowRight, DatabaseZap, FileSpreadsheet, Loader2, SearchCheck } from "lucide-react";
import { toast } from "sonner";
import {
  DD_EVENTO_TODOS,
  DD_MATRIZ_IMPORTACION,
  DD_MATRIZ_IMPORT_MENSAJES,
  DD_MATRIZ_IMPORT_PASOS,
  type DdMatrizImportPaso,
} from "@/lib/shared/constants";
import { ddMatrizEvaluacionService } from "@/lib/client/api/services/dd-matriz-evaluacion-service";
import { archivoUtils } from "@/lib/shared/utils/archivo";
import { descargarFormatoImportacion, descargarObservacionesImportacion } from "@/lib/shared/utils/dd-matriz-excel";
import {
  ddImportDecisiones,
  SELECCION_VACIA,
  type DdImportElecciones,
  type DdImportSeleccion,
} from "@/lib/shared/utils/dd-matriz-importacion-decisiones";
import type {
  DdMatrizImportacionDecisionDTO,
  DdMatrizImportacionResultadoResponseDTO,
  DdMatrizImportacionSimulacionResponseDTO,
} from "@/types/dto/debida-diligencia";
import { useConfirm } from "@/hooks/use-confirm";
import { PasosImportacion } from "./importar/importar-comunes";
import { PasoConfirmar } from "./importar/paso-confirmar";
import { PasoDecidir } from "./importar/paso-decidir";
import { PasoResultado } from "./importar/paso-resultado";
import { PasoSeleccion } from "./importar/paso-seleccion";
import { PasoSubir } from "./importar/paso-subir";
import { PasoValidar } from "./importar/paso-validar";

interface Props {
  open: boolean;
  /** Evento elegido en la bandeja; con "todos" el usuario elige uno. */
  eventoId: string;
  onClose: () => void;
  /** Se llama tras grabar, para refrescar la matriz. */
  onImportado?: () => void;
}

type Simulacion = DdMatrizImportacionSimulacionResponseDTO;

const PASOS = DD_MATRIZ_IMPORT_PASOS;

/** Identifica el Excel y el evento validados: si cambian, las decisiones tomadas ya no sirven. */
const firmaDe = (file: File, evento: string) => [evento, file.name, file.size, file.lastModified].join("|");

/**
 * Importa DD desde el Excel de respuestas del formulario (vinculos y links de documentos) en un
 * asistente: subir, validar, decidir las empresas dudosas, elegir que se importa, confirmar y resultado.
 */
export function DdMatrizImportarModal({ open, eventoId, onClose, onImportado }: Props) {
  const { confirm, confirmDialog } = useConfirm();
  const [paso, setPaso] = useState<DdMatrizImportPaso>(PASOS.SUBIR);
  const [evento, setEvento] = useState(eventoId === DD_EVENTO_TODOS ? "" : eventoId);
  const [file, setFile] = useState<File | null>(null);
  const [firma, setFirma] = useState<string | null>(null);
  /** Simulacion sin decisiones (paso Validar). */
  const [base, setBase] = useState<Simulacion | null>(null);
  /** Simulacion con las elecciones (pasos Decidir y Que se importa). */
  const [decidida, setDecidida] = useState<Simulacion | null>(null);
  /** Simulacion con elecciones y seleccion: lo que se aplica (paso Confirmar). */
  const [final, setFinal] = useState<Simulacion | null>(null);
  const [decisionesFinal, setDecisionesFinal] = useState<DdMatrizImportacionDecisionDTO[]>([]);
  const [resultado, setResultado] = useState<DdMatrizImportacionResultadoResponseDTO | null>(null);
  const [elecciones, setElecciones] = useState<DdImportElecciones>({});
  const [seleccion, setSeleccion] = useState<DdImportSeleccion>(SELECCION_VACIA);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [descargandoFormato, setDescargandoFormato] = useState(false);
  const [descargandoObservaciones, setDescargandoObservaciones] = useState(false);

  const empresasDecidida = useMemo(() => decidida?.empresas ?? [], [decidida]);
  const conConflictos = useMemo(() => empresasDecidida.filter((empresa) => empresa.conflictos.length > 0), [empresasDecidida]);
  const progreso = ddImportDecisiones.progreso(conConflictos, elecciones);
  const resumen = useMemo(() => ddImportDecisiones.resumen(empresasDecidida, seleccion), [empresasDecidida, seleccion]);
  const porGrabar = final ? final.totales.crear + final.totales.completar : 0;
  const ocupado = cargando || aplicando;

  const reiniciar = () => {
    setPaso(PASOS.SUBIR);
    setFile(null);
    setFirma(null);
    setBase(null);
    setDecidida(null);
    setFinal(null);
    setDecisionesFinal([]);
    setResultado(null);
    setElecciones({});
    setSeleccion(SELECCION_VACIA);
    setAviso(null);
    setError(null);
  };

  const cerrar = () => {
    if (ocupado) return;
    reiniciar();
    onClose();
  };

  const irA = (destino: DdMatrizImportPaso) => {
    setError(null);
    setPaso(destino);
  };

  const elegirArchivo = (seleccionado: File | null) => {
    setError(null);
    if (!seleccionado) return;
    if (archivoUtils.extensionDeArchivo(seleccionado.name) !== DD_MATRIZ_IMPORTACION.EXTENSION) {
      setError(DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_FORMATO);
      return;
    }
    if (seleccionado.size > DD_MATRIZ_IMPORTACION.MAX_BYTES) {
      setError(DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_TAMANO);
      return;
    }
    setFile(seleccionado);
  };

  const descargarFormato = async () => {
    setDescargandoFormato(true);
    try {
      await descargarFormatoImportacion();
    } catch {
      toast.error(DD_MATRIZ_IMPORT_MENSAJES.FORMATO_ERROR);
    } finally {
      setDescargandoFormato(false);
    }
  };

  const descargarObservaciones = async () => {
    if (!base) return;
    setDescargandoObservaciones(true);
    try {
      await descargarObservacionesImportacion(base);
    } catch {
      toast.error("No se pudieron descargar las observaciones");
    } finally {
      setDescargandoObservaciones(false);
    }
  };

  /** Simula con las decisiones dadas; null si fallo (el error queda en pantalla). */
  const simular = async (decisiones: DdMatrizImportacionDecisionDTO[]): Promise<Simulacion | null> => {
    if (!file || !evento) return null;
    setCargando(true);
    setError(null);
    try {
      return await ddMatrizEvaluacionService.simularImportacion(file, evento, decisiones);
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_ILEGIBLE;
      setError(mensaje);
      toast.error(mensaje);
      return null;
    } finally {
      setCargando(false);
    }
  };

  /** Si quedan decisiones pendientes vuelve a Decidir con el aviso; true si todo esta decidido. */
  const revisarPendientes = (simulacion: Simulacion): boolean => {
    setDecidida(simulacion);
    setElecciones(ddImportDecisiones.desdeSimulacion(simulacion.empresas));
    if (simulacion.totales.pendientes === 0) {
      setAviso(null);
      return true;
    }
    setAviso(
      `${simulacion.totales.pendientes} empresa(s) necesitan una decisión: lo elegido abrió una situación nueva o una opción ya no aplica.`,
    );
    irA(PASOS.DECIDIR);
    return false;
  };

  const validar = async () => {
    if (!evento) {
      setError(DD_MATRIZ_IMPORT_MENSAJES.EVENTO_REQUERIDO);
      return;
    }
    if (!file) {
      setError(DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_REQUERIDO);
      return;
    }
    const respuesta = await simular([]);
    if (!respuesta) return;
    const nueva = firmaDe(file, evento);
    if (nueva !== firma) {
      setElecciones({});
      setSeleccion(SELECCION_VACIA);
      setFirma(nueva);
    }
    setBase(respuesta);
    setDecidida(respuesta);
    setFinal(null);
    setAviso(null);
    irA(PASOS.VALIDAR);
  };

  const desdeValidar = () => {
    irA(conConflictos.length > 0 ? PASOS.DECIDIR : PASOS.SELECCION);
  };

  const desdeDecidir = async () => {
    if (!decidida) return;
    const respuesta = await simular(ddImportDecisiones.armar(decidida.empresas, elecciones));
    if (respuesta && revisarPendientes(respuesta)) irA(PASOS.SELECCION);
  };

  const desdeSeleccion = async () => {
    if (!decidida) return;
    const decisiones = ddImportDecisiones.armar(decidida.empresas, elecciones, seleccion);
    const respuesta = await simular(decisiones);
    if (!respuesta) return;
    if (respuesta.totales.pendientes > 0) {
      revisarPendientes(respuesta);
      return;
    }
    setFinal(respuesta);
    setDecisionesFinal(decisiones);
    irA(PASOS.CONFIRMAR);
  };

  const atras = () => {
    setAviso(null);
    if (paso === PASOS.VALIDAR) irA(PASOS.SUBIR);
    else if (paso === PASOS.DECIDIR) irA(PASOS.VALIDAR);
    else if (paso === PASOS.SELECCION) irA(conConflictos.length > 0 ? PASOS.DECIDIR : PASOS.VALIDAR);
    else if (paso === PASOS.CONFIRMAR) irA(PASOS.SELECCION);
  };

  const elegir = (documento: string, tipo: string, valor: string) => {
    setElecciones((actuales) => ({ ...actuales, [documento]: { ...actuales[documento], [tipo]: valor } }));
  };

  const usarRecomendadas = (tipo: string) => {
    /* Sin toast: taparia el boton Continuar; el contador de decisiones ya lo refleja. */
    setElecciones(ddImportDecisiones.conRecomendadas(conConflictos, elecciones, tipo).elecciones);
  };

  const aplicar = async () => {
    if (!final || !file || porGrabar === 0) return;
    const ok = await confirm({
      title: "Aplicar importación",
      description: `Se crearán ${final.totales.crear} DD en Documentación recibida y se completarán ${final.totales.completar} DD de ${final.eventoLabel}. Lo registrado no se pisa y no se envían correos. ¿Continuar?`,
      confirmLabel: "Aplicar importación",
    });
    if (!ok) return;
    setAplicando(true);
    setError(null);
    try {
      const respuesta = await ddMatrizEvaluacionService.aplicarImportacion(file, final.eventoId, final.hash, decisionesFinal);
      setResultado(respuesta);
      irA(PASOS.RESULTADO);
      onImportado?.();
      if (respuesta.fallidas.length > 0) toast.warning(`Importación grabada con ${respuesta.fallidas.length} empresa(s) sin grabar`);
      else toast.success("Importación grabada");
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : DD_MATRIZ_IMPORT_MENSAJES.ERROR_GRABAR;
      setError(mensaje);
      toast.error(mensaje);
    } finally {
      setAplicando(false);
    }
  };

  const botonAtras = (
    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={atras} disabled={ocupado}>
      <ArrowLeft className="h-3.5 w-3.5" />
      <span>Atrás</span>
    </Button>
  );
  const icono = (Icono: typeof ArrowRight) =>
    cargando || aplicando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icono className="h-3.5 w-3.5" />;

  return (
    <Dialog open={open} onOpenChange={(valor) => { if (!valor) cerrar(); }}>
      <DialogContent className="flex max-h-[90vh] max-w-5xl flex-col gap-4">
        <DialogHeader className="space-y-2 text-left">
          <DialogTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            <span>Importar DD desde el formulario</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Se importan las respuestas del Google Form: datos de la empresa, representante legal, beneficiarios y links de los documentos. Las listas, conclusiones y el resultado final no se importan: se registran en la matriz.
          </DialogDescription>
          <PasosImportacion actual={paso} />
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {paso === PASOS.SUBIR ? (
            <PasoSubir
              evento={evento}
              file={file}
              descargandoFormato={descargandoFormato}
              onEvento={(valor) => { setEvento(valor); setError(null); }}
              onArchivo={elegirArchivo}
              onDescargarFormato={() => void descargarFormato()}
            />
          ) : null}
          {paso === PASOS.VALIDAR && base ? (
            <PasoValidar simulacion={base} descargando={descargandoObservaciones} onDescargar={() => void descargarObservaciones()} />
          ) : null}
          {paso === PASOS.DECIDIR && decidida ? (
            <PasoDecidir
              empresas={decidida.empresas}
              elecciones={elecciones}
              aviso={aviso}
              onElegir={elegir}
              onRecomendadas={usarRecomendadas}
            />
          ) : null}
          {paso === PASOS.SELECCION && decidida ? (
            <PasoSeleccion empresas={decidida.empresas} seleccion={seleccion} onCambiar={setSeleccion} />
          ) : null}
          {paso === PASOS.CONFIRMAR && final ? <PasoConfirmar final={final} /> : null}
          {paso === PASOS.RESULTADO && resultado ? <PasoResultado resultado={resultado} /> : null}

          {error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          {paso === PASOS.SUBIR ? (
            <>
              <Button type="button" variant="outline" size="sm" onClick={cerrar} disabled={ocupado}>
                <span>Cancelar</span>
              </Button>
              <Button type="button" size="sm" className="gap-1.5" onClick={() => void validar()} disabled={ocupado || !file || !evento}>
                {icono(SearchCheck)}
                <span>{cargando ? "Validando..." : "Validar"}</span>
              </Button>
            </>
          ) : null}
          {paso === PASOS.VALIDAR && base ? (
            <>
              {botonAtras}
              <Button type="button" size="sm" className="gap-1.5" onClick={desdeValidar} disabled={ocupado || base.totales.empresas === 0}>
                <ArrowRight className="h-3.5 w-3.5" />
                <span>{base.totales.empresas === 0 ? "Nada que importar" : "Continuar"}</span>
              </Button>
            </>
          ) : null}
          {paso === PASOS.DECIDIR ? (
            <>
              {botonAtras}
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                onClick={() => void desdeDecidir()}
                disabled={ocupado || progreso.resueltos < progreso.total}
              >
                {icono(ArrowRight)}
                <span>
                  {cargando
                    ? "Revisando..."
                    : progreso.resueltos < progreso.total
                      ? `Continuar (${progreso.resueltos}/${progreso.total})`
                      : "Continuar"}
                </span>
              </Button>
            </>
          ) : null}
          {paso === PASOS.SELECCION ? (
            <>
              {botonAtras}
              <Button
                type="button"
                size="sm"
                className="gap-1.5"
                onClick={() => void desdeSeleccion()}
                disabled={ocupado || resumen.crear + resumen.completar === 0}
              >
                {icono(ArrowRight)}
                <span>
                  {cargando ? "Revisando..." : resumen.crear + resumen.completar === 0 ? "Nada que importar" : "Continuar"}
                </span>
              </Button>
            </>
          ) : null}
          {paso === PASOS.CONFIRMAR ? (
            <>
              {botonAtras}
              <Button type="button" size="sm" className="gap-1.5" onClick={() => void aplicar()} disabled={ocupado || porGrabar === 0}>
                {icono(DatabaseZap)}
                <span>{aplicando ? "Grabando..." : porGrabar === 0 ? "Nada que grabar" : `Aplicar importación (${porGrabar})`}</span>
              </Button>
            </>
          ) : null}
          {paso === PASOS.RESULTADO ? (
            <Button type="button" size="sm" onClick={cerrar}>
              <span>Cerrar</span>
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
      {confirmDialog}
    </Dialog>
  );
}
