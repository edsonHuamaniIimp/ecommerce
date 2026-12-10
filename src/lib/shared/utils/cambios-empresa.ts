import { AUDITORIA_VALOR_ARCHIVO, AUDITORIA_VALOR_MAX } from "@/lib/shared/constants";
import type { CambioCampoEmpresa, EmpresaEntity, EmpresaRepresentanteAdicionalEntity } from "@/domain/models/empresa";

/** Campos de la ficha que se auditan al editar la empresa (valores de texto o fecha). */
const CAMPOS_AUDITABLES = [
  "ruc",
  "tipoDocumento",
  "razonSocial",
  "pais",
  "nombreComercial",
  "direccionFiscal",
  "inicioOperaciones",
  "telefono",
  "emailContacto",
  "emailFacturacion",
  "representanteLegalNombre",
  "representanteLegalTipoDocumento",
  "representanteLegalDni",
  "representanteCorreo",
  "representanteCelular",
  "representanteDireccion",
  "representanteUserId",
  "representanteSieCode",
  "partidaElectronica",
  "nombreFriso",
  "actividadEconomica",
  "estadoContribuyente",
  "facturarANombre",
  "responsableExteminNombre",
  "responsableExteminTelefono",
  "responsableExteminTipoDocumento",
  "responsableExteminDni",
  "responsableExteminEmail",
  "responsablePagosNombre",
  "responsablePagosTelefono",
  "responsablePagosTipoDocumento",
  "responsablePagosDni",
  "responsablePagosEmail",
  "tipoComprobante",
  "sitioWeb",
] as const satisfies readonly (keyof EmpresaEntity)[];

/** Campos que guardan archivos: solo se registra que cambiaron, nunca su contenido. */
const CAMPOS_ARCHIVO = ["logoUrl"] as const satisfies readonly (keyof EmpresaEntity)[];

/** Valor comparable y seguro para la metadata: vacios a null, fechas ISO, sin binarios ni base64. */
function valorAuditable(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor.toISOString().slice(0, 10);
  const texto = String(valor).trim();
  if (!texto) return null;
  if (texto.startsWith("data:") || texto.length > AUDITORIA_VALOR_MAX) return AUDITORIA_VALOR_ARCHIVO;
  return texto;
}

/** Marcador de archivo: indica si habia/hay archivo sin exponer la URL ni el contenido. */
function marcadorArchivo(valor: unknown): string | null {
  return valorAuditable(valor) ? AUDITORIA_VALOR_ARCHIVO : null;
}

/** Resumen legible de un representante adicional (sin la firma). */
function resumenRepresentante(rep: EmpresaRepresentanteAdicionalEntity): string {
  const datos = [rep.correo, rep.celular, rep.direccion].map(valorAuditable).filter(Boolean);
  return [`${rep.nombre.trim()} (${rep.tipoDocumento} ${rep.documento.trim()})`, ...datos].join(" · ");
}

/**
 * Campos que realmente cambiaron entre la ficha anterior y la actualizada, listos para
 * la metadata de auditoria. Los archivos (logo, firmas) solo se marcan como cambiados.
 */
export function cambiosEmpresa(antes: EmpresaEntity, despues: EmpresaEntity): CambioCampoEmpresa[] {
  const cambios: CambioCampoEmpresa[] = [];

  for (const campo of CAMPOS_AUDITABLES) {
    const anterior = valorAuditable(antes[campo]);
    const nuevo = valorAuditable(despues[campo]);
    if (anterior !== nuevo) cambios.push({ campo, anterior, nuevo });
  }

  for (const campo of CAMPOS_ARCHIVO) {
    if (valorAuditable(antes[campo]) !== valorAuditable(despues[campo])) {
      cambios.push({ campo, anterior: marcadorArchivo(antes[campo]), nuevo: marcadorArchivo(despues[campo]) });
    }
  }

  const repsAntes = antes.representantesAdicionales ?? [];
  const repsDespues = despues.representantesAdicionales ?? [];
  const resumenAntes = repsAntes.map(resumenRepresentante);
  const resumenDespues = repsDespues.map(resumenRepresentante);
  const firmas = (reps: EmpresaRepresentanteAdicionalEntity[]) => reps.map((rep) => valorAuditable(rep.firmaUrl) ?? "");
  if (resumenAntes.join("\n") !== resumenDespues.join("\n")) {
    cambios.push({ campo: "representantesAdicionales", anterior: resumenAntes, nuevo: resumenDespues });
  } else if (firmas(repsAntes).join("\n") !== firmas(repsDespues).join("\n")) {
    /* Mismos representantes, firma(s) reemplazada(s): solo se marca que cambiaron. */
    cambios.push({
      campo: "representantesAdicionales.firmas",
      anterior: repsAntes.map((rep) => marcadorArchivo(rep.firmaUrl)),
      nuevo: repsDespues.map((rep) => marcadorArchivo(rep.firmaUrl)),
    });
  }

  return cambios;
}
