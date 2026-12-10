-- Adendas que sustentan cada cambio de cuotas hecho en Facturacion: [{ "tipo": "adenda", "nombre": "...", "url": "..." }].
ALTER TABLE "facturacion_cuota_version" ADD COLUMN IF NOT EXISTS "documentos" JSONB NOT NULL DEFAULT '[]';

COMMENT ON COLUMN "facturacion_cuota_version"."documentos" IS 'Adendas que sustentan el cambio de cuotas: [{tipo, nombre, url}] (al menos una)';
