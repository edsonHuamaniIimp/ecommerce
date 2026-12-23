import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/server/auth";
import { PERMISSIONS } from "@/lib/shared/constants";
import "../manual.css";
import { MANUAL_SUBSANACION_HTML, MANUAL_SUBSANACION_TOC } from "../content-subsanacion";
import { ManualShell } from "../manual-shell";

export const metadata: Metadata = {
  title: "Corregir observaciones | IIMP",
  description:
    "Guía para empresas exhibidoras: corregir documentos observados, firmar el contrato corregido y pedir una nueva revisión.",
};

export default async function ManualSubsanacionPage() {
  const session = await getSession();
  const puedeVer =
    session !== null &&
    (session.permissions.includes(PERMISSIONS.ADMIN_FULL) ||
      session.permissions.includes(PERMISSIONS.MIS_RESERVAS_VIEW) ||
      session.permissions.includes(PERMISSIONS.WRITE_RESERVAS));

  if (!puedeVer) notFound();

  return (
    <ManualShell
      guia="subsanacion"
      titulo="Corregir observaciones"
      subtitulo="Documentos, contrato y firma"
      descripcion="Guía para saber qué te observaron, corregir tus documentos, firmar el contrato corregido y pedir una nueva revisión."
      version="2.0"
      audiencia="Empresas exhibidoras"
      actualizado="2026"
      metadatos={[
        { label: "Incluye", value: "Documentos y contrato" },
        { label: "Dónde", value: "Mis reservas" },
        { label: "Firma", value: "Dentro del portal" },
      ]}
      toc={MANUAL_SUBSANACION_TOC}
      html={MANUAL_SUBSANACION_HTML}
    />
  );
}
