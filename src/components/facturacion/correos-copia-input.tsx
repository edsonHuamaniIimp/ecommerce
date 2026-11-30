"use client";

import { useId, useState } from "react";
import { Mail, X } from "lucide-react";
import { Input } from "@nrivera-iimp/ui-kit-iimp";
import { MAX_CORREOS_COPIA_FACTURA } from "@/lib/shared/constants";

const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Props {
  correos: string[];
  onChange: (correos: string[]) => void;
}

/**
 * Correos adicionales que van **en copia (CC)** del correo de la factura al cliente. Se agregan con Enter, coma o al salir
 * del campo; cada uno se valida y no se repite.
 */
export function CorreosCopiaInput({ correos, onChange }: Props) {
  const id = useId();
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);

  const agregar = (crudo: string) => {
    const nuevos = crudo.split(/[,;\s]+/).map((c) => c.trim().toLowerCase()).filter(Boolean);
    if (nuevos.length === 0) return;
    const invalido = nuevos.find((c) => !REGEX_CORREO.test(c));
    if (invalido) {
      setError(`"${invalido}" no es un correo válido.`);
      return;
    }
    const unicos = [...new Set([...correos, ...nuevos])];
    if (unicos.length > MAX_CORREOS_COPIA_FACTURA) {
      setError(`Máximo ${MAX_CORREOS_COPIA_FACTURA} correos en copia.`);
      return;
    }
    setError(null);
    setTexto("");
    onChange(unicos);
  };

  return (
    <section className="space-y-2 rounded-lg border border-border p-4" aria-label="Correos en copia">
      <div className="space-y-0.5">
        <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Mail className="h-4 w-4 text-muted-foreground" />
          <span>Correos en copia (CC)</span>
        </label>
        <p className="text-xs text-muted-foreground">
          Se envían al sistema de facturación junto con el correo del cliente: la factura le llega al cliente y a estos correos en copia.
        </p>
      </div>

      {correos.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {correos.map((correo) => (
            <li key={correo} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs text-foreground">
              <span>{correo}</span>
              <button
                type="button"
                aria-label={`Quitar ${correo}`}
                className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-destructive"
                onClick={() => onChange(correos.filter((c) => c !== correo))}
              >
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Input
        id={id}
        type="email"
        inputMode="email"
        className="h-9 text-sm"
        placeholder="correo@empresa.com — Enter o coma para agregar"
        value={texto}
        disabled={correos.length >= MAX_CORREOS_COPIA_FACTURA}
        onChange={(e) => {
          setError(null);
          const valor = e.target.value;
          if (/[,;]$/.test(valor)) agregar(valor);
          else setTexto(valor);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            agregar(texto);
          }
        }}
        onBlur={() => agregar(texto)}
      />
      {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
      <p className="text-[11px] text-muted-foreground tabular-nums">{correos.length}/{MAX_CORREOS_COPIA_FACTURA} correos</p>
    </section>
  );
}
