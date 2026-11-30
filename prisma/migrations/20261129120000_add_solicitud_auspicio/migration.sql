-- Pivote solicitud-auspicio: referencia al auspicio de KBServicios + snapshot comercial.
-- Idempotente; no altera tablas existentes.
CREATE TABLE IF NOT EXISTS "solicitud_auspicio" (
    "id" TEXT NOT NULL,
    "solicitud_id" TEXT NOT NULL,
    "tipo_evento" INTEGER NOT NULL,
    "codigo_evento" INTEGER NOT NULL,
    "cod_auspicio" INTEGER NOT NULL,
    "nombre" VARCHAR(200) NOT NULL,
    "tipo" VARCHAR(100) NOT NULL,
    "importe" DECIMAL(12,2) NOT NULL,
    "moneda" VARCHAR(3) NOT NULL,
    "importe_contrato" DECIMAL(12,2) NOT NULL,
    "kbs_estado" VARCHAR(20) NOT NULL DEFAULT 'pendiente',
    "kbs_referencia" VARCHAR(100),
    "kbs_enviado_at" TIMESTAMP(3),
    "kbs_error" VARCHAR(500),
    "flg_activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "solicitud_auspicio_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "solicitud_auspicio_solicitud_id_cod_auspicio_key" ON "solicitud_auspicio"("solicitud_id", "cod_auspicio");
CREATE INDEX IF NOT EXISTS "solicitud_auspicio_solicitud_id_idx" ON "solicitud_auspicio"("solicitud_id");
CREATE INDEX IF NOT EXISTS "solicitud_auspicio_tipo_evento_codigo_evento_cod_auspicio_idx" ON "solicitud_auspicio"("tipo_evento", "codigo_evento", "cod_auspicio");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'solicitud_auspicio_solicitud_id_fkey') THEN
    ALTER TABLE "solicitud_auspicio"
      ADD CONSTRAINT "solicitud_auspicio_solicitud_id_fkey"
      FOREIGN KEY ("solicitud_id") REFERENCES "solicitud"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

COMMENT ON TABLE "solicitud_auspicio" IS 'Pivote solicitud-auspicio. El catalogo de auspicios es de KBServicios: se guarda la referencia y el snapshot comercial.';
COMMENT ON COLUMN "solicitud_auspicio"."id" IS 'Identificador de la linea (uuid).';
COMMENT ON COLUMN "solicitud_auspicio"."solicitud_id" IS 'Solicitud que contiene el auspicio.';
COMMENT ON COLUMN "solicitud_auspicio"."tipo_evento" IS 'Tipo de evento en KBServicios.';
COMMENT ON COLUMN "solicitud_auspicio"."codigo_evento" IS 'Codigo de evento en KBServicios.';
COMMENT ON COLUMN "solicitud_auspicio"."cod_auspicio" IS 'Codigo del auspicio en KBServicios (listauspicio.codigo).';
COMMENT ON COLUMN "solicitud_auspicio"."nombre" IS 'Nombre del auspicio al momento de la solicitud (snapshot).';
COMMENT ON COLUMN "solicitud_auspicio"."tipo" IS 'Tipo del auspicio en el catalogo (snapshot).';
COMMENT ON COLUMN "solicitud_auspicio"."importe" IS 'Importe neto pactado, en la moneda digitada.';
COMMENT ON COLUMN "solicitud_auspicio"."moneda" IS 'Moneda del importe digitado: USD | PEN.';
COMMENT ON COLUMN "solicitud_auspicio"."importe_contrato" IS 'Importe neto convertido a la moneda de la solicitud (base del plan de cuotas).';
COMMENT ON COLUMN "solicitud_auspicio"."kbs_estado" IS 'Envio a KBServicios (saveauspicio): pendiente | enviado | error.';
COMMENT ON COLUMN "solicitud_auspicio"."kbs_referencia" IS 'Referencia devuelta por KBServicios al registrar el auspicio.';
COMMENT ON COLUMN "solicitud_auspicio"."kbs_enviado_at" IS 'Fecha del envio exitoso a KBServicios.';
COMMENT ON COLUMN "solicitud_auspicio"."kbs_error" IS 'Ultimo error del envio a KBServicios.';
COMMENT ON COLUMN "solicitud_auspicio"."flg_activo" IS 'Baja logica de la linea.';
COMMENT ON COLUMN "solicitud_auspicio"."created_at" IS 'Fecha de creacion.';
COMMENT ON COLUMN "solicitud_auspicio"."updated_at" IS 'Fecha de ultima actualizacion.';
