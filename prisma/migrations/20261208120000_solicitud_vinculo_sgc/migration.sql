-- Vinculo de una solicitud de auspicios (reserva_empresa_auspicio) con un expediente trabajado
-- directamente en el SGC. Lo registra y modifica el SGC por la API de integracion; vincular deja
-- la solicitud con la revision completa y desvincular revierte la aprobacion que hizo el vinculo.
ALTER TABLE "solicitud"
ADD COLUMN IF NOT EXISTS "sgc_vinculo_contract_id" VARCHAR(64),
ADD COLUMN IF NOT EXISTS "sgc_vinculo_codigo" VARCHAR(50),
ADD COLUMN IF NOT EXISTS "sgc_vinculo_at" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "sgc_vinculo_por" VARCHAR(200),
ADD COLUMN IF NOT EXISTS "sgc_vinculo_aprobo" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS "solicitud_sgc_vinculo_contract_id_key" ON "solicitud"("sgc_vinculo_contract_id");

COMMENT ON COLUMN "solicitud"."sgc_vinculo_contract_id" IS 'contractId del expediente del SGC vinculado a la solicitud de auspicios; unico; NULL = sin vinculo.';
COMMENT ON COLUMN "solicitud"."sgc_vinculo_codigo" IS 'Codigo visible del expediente del SGC vinculado (copia tomada del SGC al vincular).';
COMMENT ON COLUMN "solicitud"."sgc_vinculo_at" IS 'Fecha del ultimo cambio del vinculo con el SGC (vincular, cambiar o desvincular).';
COMMENT ON COLUMN "solicitud"."sgc_vinculo_por" IS 'Usuario del SGC que hizo el ultimo cambio del vinculo.';
COMMENT ON COLUMN "solicitud"."sgc_vinculo_aprobo" IS 'true si la revision completa de la solicitud la hizo el vinculo con el SGC; al desvincular se revierte.';
