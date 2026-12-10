-- Historial de cambios del cronograma de cuotas hechos por Facturacion (lapiz de la bandeja de auspicios).
-- La version vigente vive en facturacion_cuota; aqui se guarda cada version reemplazada y la nueva.
-- solicitud.plan_cuotas no cambia (configuracion original de la solicitud).
CREATE TABLE IF NOT EXISTS "facturacion_cuota_version" (
    "id" TEXT NOT NULL,
    "facturacion_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "cuotas_anteriores" JSONB NOT NULL,
    "cuotas_nuevas" JSONB NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "motivo" VARCHAR(500) NOT NULL,
    "created_by" VARCHAR(200),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "facturacion_cuota_version_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "facturacion_cuota_version_facturacion_id_version_key" ON "facturacion_cuota_version"("facturacion_id", "version");
CREATE INDEX IF NOT EXISTS "facturacion_cuota_version_facturacion_id_idx" ON "facturacion_cuota_version"("facturacion_id");

DO $$ BEGIN
  ALTER TABLE "facturacion_cuota_version"
    ADD CONSTRAINT "facturacion_cuota_version_facturacion_id_fkey"
    FOREIGN KEY ("facturacion_id") REFERENCES "facturacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON TABLE "facturacion_cuota_version" IS 'Cambios del cronograma de cuotas hechos por Facturacion; solo se agregan filas. La version vigente vive en facturacion_cuota.';
COMMENT ON COLUMN "facturacion_cuota_version"."facturacion_id" IS 'Facturacion cuyo cronograma cambio.';
COMMENT ON COLUMN "facturacion_cuota_version"."version" IS 'Numero de la version reemplazada (1 = cronograma original); la nueva es version + 1.';
COMMENT ON COLUMN "facturacion_cuota_version"."cuotas_anteriores" IS 'Cronograma reemplazado: [{ numero, monto, fechaVencimiento, estado }].';
COMMENT ON COLUMN "facturacion_cuota_version"."cuotas_nuevas" IS 'Cronograma que quedo vigente con el cambio (mismo formato).';
COMMENT ON COLUMN "facturacion_cuota_version"."total" IS 'Total del cronograma; las cuotas reparten siempre el mismo total.';
COMMENT ON COLUMN "facturacion_cuota_version"."motivo" IS 'Motivo del cambio (obligatorio).';
COMMENT ON COLUMN "facturacion_cuota_version"."created_by" IS 'Usuario que hizo el cambio.';
COMMENT ON COLUMN "facturacion_cuota_version"."created_at" IS 'Fecha y hora del cambio.';
