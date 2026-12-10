-- Decision de Legal: comentario interno (solo Legal y Logistica) y respuesta del cliente a
-- "Requiere DD reforzada" (por expediente, sin plazo). La nueva decision "conforme" cabe en
-- decision_legal VARCHAR(20); no requiere cambios de columna.
ALTER TABLE "debida_diligencia"
ADD COLUMN IF NOT EXISTS "comentario_interno_legal" VARCHAR(2000),
ADD COLUMN IF NOT EXISTS "respuesta_legal_cliente" VARCHAR(2000),
ADD COLUMN IF NOT EXISTS "fecha_respuesta_legal" TIMESTAMP(3);

COMMENT ON COLUMN "debida_diligencia"."comentario_interno_legal" IS 'Comentario interno de la ultima decision de Legal; solo lo leen Legal y Logistica.';
COMMENT ON COLUMN "debida_diligencia"."respuesta_legal_cliente" IS 'Ultima respuesta del cliente a la decision Requiere DD reforzada de Legal.';
COMMENT ON COLUMN "debida_diligencia"."fecha_respuesta_legal" IS 'Fecha en que el cliente envio su ultima respuesta a Legal.';
