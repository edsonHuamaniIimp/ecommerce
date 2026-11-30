import { mensajeVisibleObservacionSgc, titulosPiezasObservacionSgc, tituloVisibleObservacionSgc } from "@/lib/shared/utils/sgc";
import type { SgcObservacionLike } from "@/lib/shared/utils/solicitud-documentos";

interface Props {
  observaciones: SgcObservacionLike[];
  className?: string;
  /** Clase del titulo de cada observacion (color segun el contexto). */
  tituloClassName?: string;
  /** Vineta antes de cada observacion (los modales usan «•»). */
  vineta?: string;
}

/**
 * Observaciones abiertas del area legal (SGC). En un grupo v11 («Se solicita documentos») lista
 * cada archivo que se pide en lugar del texto generico «Falta adjuntar: Se solicita documentos.».
 * Un titulo que es nombre de archivo («1792432546914_b2vsyy.pdf») se muestra como el requisito.
 */
export function ObservacionesSgcLista({ observaciones, className, tituloClassName, vineta }: Props) {
  return (
    <ul className={className}>
      {observaciones.map((o, i) => {
        const piezas = titulosPiezasObservacionSgc(o);
        return (
          <li key={o.observationId ?? `obs-sgc-${i}`}>
            {vineta ? `${vineta} ` : ""}
            <span className={tituloClassName}>{tituloVisibleObservacionSgc(o)}</span>
            {o.versionNumber ? ` (v${o.versionNumber})` : ""}
            {piezas.length > 0 ? (
              <>
                {`: adjunta ${piezas.length === 1 ? "este documento" : `estos ${piezas.length} documentos`}:`}
                <ul className="ml-4 mt-0.5 list-disc space-y-0.5">
                  {piezas.map((titulo, k) => (
                    <li key={`${o.observationId ?? i}-pieza-${k}`}>{titulo}</li>
                  ))}
                </ul>
              </>
            ) : (
              <>: {mensajeVisibleObservacionSgc(o)}</>
            )}
          </li>
        );
      })}
    </ul>
  );
}
