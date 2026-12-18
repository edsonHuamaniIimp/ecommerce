-- Acuerdo PERUMIN 38 (17-12-2026): las solicitudes regulares nuevas no muestran al cliente las fechas de vencimiento
-- de sus cuotas (contrato y web), solo montos y porcentajes. Las existentes quedan en false y conservan sus fechas.
-- Solo agrega una columna con default; no modifica datos.
ALTER TABLE "solicitud"
ADD COLUMN IF NOT EXISTS "ocultar_fechas_cuotas" BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN "solicitud"."ocultar_fechas_cuotas" IS 'true = el cliente no ve las fechas de vencimiento de las cuotas (contrato y web); la administracion si. Se marca al crear solicitudes regulares nuevas.';
