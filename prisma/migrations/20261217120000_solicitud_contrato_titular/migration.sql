-- Titular del contrato de la solicitud: por defecto el contrato sale a nombre de la empresa de facturacion.
-- En casos especiales (la empresa solicitante paga por medio de otra empresa) el admin elige la empresa de la
-- cuenta como titular y la empresa de facturacion figura solo como tercero pagador. Solo agrega columnas nulas.
ALTER TABLE "solicitud"
ADD COLUMN IF NOT EXISTS "contrato_titular" VARCHAR(20),
ADD COLUMN IF NOT EXISTS "contrato_titular_por" VARCHAR(200),
ADD COLUMN IF NOT EXISTS "contrato_titular_at" TIMESTAMP(3);

COMMENT ON COLUMN "solicitud"."contrato_titular" IS 'Titular del contrato: NULL = empresa de facturacion (por defecto); solicitante = empresa de la cuenta, con la de facturacion como tercero pagador.';
COMMENT ON COLUMN "solicitud"."contrato_titular_por" IS 'Usuario que eligio el titular del contrato por ultima vez.';
COMMENT ON COLUMN "solicitud"."contrato_titular_at" IS 'Fecha en que se eligio el titular del contrato por ultima vez.';
