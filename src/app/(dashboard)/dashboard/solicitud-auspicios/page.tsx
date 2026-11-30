import { SolicitudAuspiciosWizard } from "@/components/auspicios/solicitud-auspicios-wizard";

export default function SolicitudAuspiciosPage() {
  return (
    <main className="flex-1 py-6">
      <div className="mx-auto w-full max-w-6xl space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Solicitud de stands y auspicios</h1>
          <p className="text-sm text-muted-foreground">
            Crea una solicitud a nombre de una empresa con stands, auspicios o ambos.
          </p>
        </div>
        <SolicitudAuspiciosWizard />
      </div>
    </main>
  );
}
