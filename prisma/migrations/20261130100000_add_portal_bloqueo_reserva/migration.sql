-- Bloqueo temporal de la vista de solicitar/reservar stands (/mapa), independiente del aviso global.
ALTER TABLE "portal_config" ADD COLUMN IF NOT EXISTS "bloqueo_reserva_activo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "portal_config" ADD COLUMN IF NOT EXISTS "bloqueo_reserva_inicio" TIMESTAMP(3);
ALTER TABLE "portal_config" ADD COLUMN IF NOT EXISTS "bloqueo_reserva_fin" TIMESTAMP(3);
