-- Decisiones del usuario en la importacion de DD desde el formulario (auditoria del lote).
ALTER TABLE "dd_importacion" ADD COLUMN IF NOT EXISTS "decisiones" JSONB;
