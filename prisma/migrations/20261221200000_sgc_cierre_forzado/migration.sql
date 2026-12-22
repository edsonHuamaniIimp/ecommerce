-- Intentos de cierre de un expediente del SGC con el contrato firmado (finalizacion forzada, guia del SGC §12).
-- Guarda que PDF se envio y con que version quedo en el SGC, para terminar aqui un cierre que quedo a medias. Solo agrega
-- una tabla: no toca datos existentes.
CREATE TABLE IF NOT EXISTS "sgc_cierre_forzado" (
    "id" TEXT NOT NULL,
    "sgc_expediente_id" TEXT NOT NULL,
    "documento_url" VARCHAR(500) NOT NULL,
    "nombre" VARCHAR(255) NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "version_id" VARCHAR(64),
    "estado" VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    "solicitado_por" VARCHAR(200) NOT NULL,
    "ultimo_error" VARCHAR(500),
    "cerrado_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "sgc_cierre_forzado_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "sgc_cierre_forzado_version_id_key" ON "sgc_cierre_forzado"("version_id");
CREATE INDEX IF NOT EXISTS "sgc_cierre_forzado_sgc_expediente_id_idx" ON "sgc_cierre_forzado"("sgc_expediente_id");

DO $$ BEGIN
  ALTER TABLE "sgc_cierre_forzado"
    ADD CONSTRAINT "sgc_cierre_forzado_sgc_expediente_id_fkey"
    FOREIGN KEY ("sgc_expediente_id") REFERENCES "sgc_expediente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON TABLE "sgc_cierre_forzado" IS 'Intentos de cierre del expediente del SGC con el contrato firmado por el cliente y Gerencia (finalizacion forzada).';
COMMENT ON COLUMN "sgc_cierre_forzado"."id" IS 'Identificador del intento; forma parte de la Idempotency-Key enviada al SGC.';
COMMENT ON COLUMN "sgc_cierre_forzado"."sgc_expediente_id" IS 'Expediente que se cierra.';
COMMENT ON COLUMN "sgc_cierre_forzado"."documento_url" IS 'PDF firmado en el almacenamiento propio.';
COMMENT ON COLUMN "sgc_cierre_forzado"."nombre" IS 'Nombre del archivo que subio el usuario.';
COMMENT ON COLUMN "sgc_cierre_forzado"."sha256" IS 'Huella SHA-256 del PDF enviado.';
COMMENT ON COLUMN "sgc_cierre_forzado"."size_bytes" IS 'Peso del PDF en bytes.';
COMMENT ON COLUMN "sgc_cierre_forzado"."version_id" IS 'Version del documento en el SGC; identifica con que PDF se cerro el expediente.';
COMMENT ON COLUMN "sgc_cierre_forzado"."estado" IS 'pendiente | cerrado | error.';
COMMENT ON COLUMN "sgc_cierre_forzado"."solicitado_por" IS 'Correo de quien confirmo el cierre (tambien queda en el SGC).';
COMMENT ON COLUMN "sgc_cierre_forzado"."ultimo_error" IS 'Motivo si el intento fallo.';
COMMENT ON COLUMN "sgc_cierre_forzado"."cerrado_at" IS 'Fecha y hora del cierre informada por el SGC.';
COMMENT ON COLUMN "sgc_cierre_forzado"."created_at" IS 'Fecha y hora del intento.';
COMMENT ON COLUMN "sgc_cierre_forzado"."updated_at" IS 'Ultima actualizacion del intento.';
