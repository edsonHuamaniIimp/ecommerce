import { z } from "zod";
import {
  DD_EVENTO_TODOS,
  DD_MATRIZ_IMPORTACION,
  DD_MATRIZ_IMPORT_CONFLICTOS,
  DD_MATRIZ_IMPORT_MENSAJES,
} from "@/lib/shared/constants";
import type { DdMatrizImportacionDecisionDTO } from "@/types/dto/debida-diligencia";

/** Largo de un identificador fiscal normalizado (empresa.ruc). */
const LARGO_DOCUMENTO = 30;
import { archivoUtils } from "@/lib/shared/utils/archivo";

/** Campos del multipart de la simulacion (el Excel se valida aparte por ser un File). */
export const ddMatrizImportacionSimularSchema = z.object({
  eventoId: z
    .string({ error: DD_MATRIZ_IMPORT_MENSAJES.EVENTO_REQUERIDO })
    .trim()
    .min(1, DD_MATRIZ_IMPORT_MENSAJES.EVENTO_REQUERIDO)
    .max(64)
    .refine((valor) => valor !== DD_EVENTO_TODOS, DD_MATRIZ_IMPORT_MENSAJES.EVENTO_REQUERIDO),
});

/** Campos del multipart al aplicar: el hash del Excel revisado asegura que se graba lo simulado. */
export const ddMatrizImportacionAplicarSchema = ddMatrizImportacionSimularSchema.extend({
  hash: z
    .string({ error: DD_MATRIZ_IMPORT_MENSAJES.REVISION_REQUERIDA })
    .trim()
    .min(1, DD_MATRIZ_IMPORT_MENSAJES.REVISION_REQUERIDA)
    .max(DD_MATRIZ_IMPORTACION.LARGO_HASH),
});

/** Decisiones del usuario por empresa (JSON del campo `decisiones` del multipart). */
export const ddMatrizImportacionDecisionesSchema = z
  .array(
    z.object({
      documento: z.string().trim().min(1).max(LARGO_DOCUMENTO),
      opciones: z
        .partialRecord(
          z.enum(Object.values(DD_MATRIZ_IMPORT_CONFLICTOS) as [string, ...string[]]),
          z.string().trim().min(1).max(DD_MATRIZ_IMPORTACION.LARGO_DECISION),
        )
        .default({}),
      incluir: z.boolean().default(true),
      excluir: z
        .array(z.string().trim().min(1).max(DD_MATRIZ_IMPORTACION.LARGO_CLAVE_ITEM))
        .max(DD_MATRIZ_IMPORTACION.MAX_ITEMS_EMPRESA)
        .default([]),
    }),
  )
  .max(DD_MATRIZ_IMPORTACION.MAX_FILAS);

/**
 * Lee el campo `decisiones` del multipart: vacio es "sin decisiones"; un JSON invalido o fuera
 * del esquema devuelve null (el controller responde 400).
 */
export function leerDecisionesImportacion(valor: FormDataEntryValue | null): DdMatrizImportacionDecisionDTO[] | null {
  if (valor === null || valor === "") return [];
  if (typeof valor !== "string") return null;
  let json: unknown;
  try {
    json = JSON.parse(valor);
  } catch {
    return null;
  }
  const parsed = ddMatrizImportacionDecisionesSchema.safeParse(json);
  return parsed.success ? (parsed.data as DdMatrizImportacionDecisionDTO[]) : null;
}

/** Valida el Excel de la matriz: presente, .xlsx y bajo el limite. Devuelve el error o null. */
export function validarArchivoMatrizImportacion(file: FormDataEntryValue | null): string | null {
  if (!(file instanceof File) || file.size === 0) return DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_REQUERIDO;
  if (archivoUtils.extensionDeArchivo(file.name) !== DD_MATRIZ_IMPORTACION.EXTENSION) {
    return DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_FORMATO;
  }
  if (file.size > DD_MATRIZ_IMPORTACION.MAX_BYTES) return DD_MATRIZ_IMPORT_MENSAJES.ARCHIVO_TAMANO;
  return null;
}
