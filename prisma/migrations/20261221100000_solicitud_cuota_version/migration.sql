-- Historial de cambios del cronograma de cuotas hechos desde Solicitudes (regulares, antes de Facturacion, sin adenda).
-- La version vigente vive en solicitud.plan_cuotas; aqui se guarda cada version reemplazada y la nueva. Solo agrega una
-- tabla: no toca datos existentes. El indice unico (solicitud_id, version) tambien cubre la busqueda por solicitud.
CREATE TABLE IF NOT EXISTS "solicitud_cuota_version" (
    "id" TEXT NOT NULL,
    "solicitud_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "cuotas_anteriores" JSONB NOT NULL,
    "cuotas_nuevas" JSONB NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "motivo" VARCHAR(500) NOT NULL,
    "created_by" VARCHAR(200),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "solicitud_cuota_version_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "solicitud_cuota_version_solicitud_id_version_key" ON "solicitud_cuota_version"("solicitud_id", "version");

DO $$ BEGIN
  ALTER TABLE "solicitud_cuota_version"
    ADD CONSTRAINT "solicitud_cuota_version_solicitud_id_fkey"
    FOREIGN KEY ("solicitud_id") REFERENCES "solicitud"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON TABLE "solicitud_cuota_version" IS 'Cambios del cronograma de cuotas hechos desde Solicitudes, antes de Facturacion; solo se agregan filas. La version vigente vive en solicitud.plan_cuotas.';
COMMENT ON COLUMN "solicitud_cuota_version"."id" IS 'Identificador del cambio.';
COMMENT ON COLUMN "solicitud_cuota_version"."solicitud_id" IS 'Solicitud cuyo cronograma cambio.';
COMMENT ON COLUMN "solicitud_cuota_version"."version" IS 'Numero de la version reemplazada (1 = cronograma original); la nueva es version + 1.';
COMMENT ON COLUMN "solicitud_cuota_version"."cuotas_anteriores" IS 'Cronograma reemplazado: [{ numero, monto, fechaVencimiento }].';
COMMENT ON COLUMN "solicitud_cuota_version"."cuotas_nuevas" IS 'Cronograma que quedo vigente con el cambio (mismo formato).';
COMMENT ON COLUMN "solicitud_cuota_version"."total" IS 'Total del contrato; las cuotas reparten siempre el mismo total.';
COMMENT ON COLUMN "solicitud_cuota_version"."motivo" IS 'Motivo del cambio (obligatorio).';
COMMENT ON COLUMN "solicitud_cuota_version"."created_by" IS 'Usuario que hizo el cambio.';
COMMENT ON COLUMN "solicitud_cuota_version"."created_at" IS 'Fecha y hora del cambio.';
