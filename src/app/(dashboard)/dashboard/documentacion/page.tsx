import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentacionInterna } from "@/components/documentacion/documentacion-interna";
import { getSession } from "@/lib/server/auth";
import { documentacionInternaUtils } from "@/lib/shared/documentacion-interna";

export const metadata: Metadata = { title: "Manuales y diagramas | IIMP" };

export default async function DocumentacionPage() {
  const session = await getSession();
  const documentos = documentacionInternaUtils.visibles(session?.permissions ?? []);
  if (documentos.length === 0) notFound();

  return (
    <main className="flex-1 py-6">
      <div className="mx-auto w-full max-w-7xl space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Manuales y diagramas</h1>
          <p className="text-sm text-muted-foreground">Uso interno del IIMP. No los compartas con clientes.</p>
        </div>
        <DocumentacionInterna documentos={documentos} />
      </div>
    </main>
  );
}
