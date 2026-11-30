-- Documentos de una cuota (stands y auspicios): estado de envio al SIE y solicitud (lote) en que se pidieron.
-- Una cuota se puede solicitar en varias solicitudes hasta cubrir su monto. Idempotente.
ALTER TABLE "facturacion_cuota_division" ADD COLUMN IF NOT EXISTS "estado" VARCHAR(20) NOT NULL DEFAULT 'pendiente_sie';
ALTER TABLE "facturacion_cuota_division" ADD COLUMN IF NOT EXISTS "lote" INTEGER NOT NULL DEFAULT 1;
