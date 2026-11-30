import type { MonedaContrato } from "@/lib/shared/utils/moneda";

/** Auspicio del catalogo de KBServicios (respuesta de /api/auspicios/listar). */
export interface AuspicioCatalogo {
  codigo: number;
  nombre: string;
  tipo: string;
  /** Simbolo que devuelve la API (`US$` / `S/`). */
  moneda: string;
}

/** Auspicio elegido en la solicitud; el importe se tipea como texto hasta validarlo. */
export interface AuspicioElegido {
  codAuspicio: number;
  nombre: string;
  tipo: string;
  moneda: MonedaContrato;
  importe: string;
}

export const PASOS_SOLICITUD_AUSPICIOS = [
  { id: "empresa", titulo: "Empresa", ayuda: "Quién contrata y cómo se factura" },
  { id: "stands", titulo: "Stands", ayuda: "Opcional" },
  { id: "auspicios", titulo: "Auspicios", ayuda: "Opcional" },
  { id: "condiciones", titulo: "Condiciones", ayuda: "Descuento y cuotas" },
] as const;

export type PasoSolicitudAuspicios = (typeof PASOS_SOLICITUD_AUSPICIOS)[number]["id"];
