-- Pabellones internacionales (tipo = reserva_empresa): la empresa que firma el contrato y la que recibe la factura
-- pueden ser distintas. NULL en ambas = la misma empresa para contrato y factura (como se venia trabajando). Cuando
-- son distintas se guardan las dos; los datos con los que se factura siguen en datos_facturacion.
-- Solo agrega columnas nulas: ninguna solicitud existente cambia.
ALTER TABLE "solicitud"
ADD COLUMN IF NOT EXISTS "contrato_empresa_id" TEXT,
ADD COLUMN IF NOT EXISTS "facturacion_empresa_id" TEXT;

COMMENT ON COLUMN "solicitud"."contrato_empresa_id" IS 'Pabellones internacionales: empresa que firma el contrato cuando es distinta de la que recibe la factura. NULL = la misma empresa.';
COMMENT ON COLUMN "solicitud"."facturacion_empresa_id" IS 'Pabellones internacionales: empresa que recibe la factura cuando es distinta de la que firma el contrato. NULL = la misma empresa.';

CREATE INDEX IF NOT EXISTS "solicitud_contrato_empresa_id_idx" ON "solicitud"("contrato_empresa_id");
CREATE INDEX IF NOT EXISTS "solicitud_facturacion_empresa_id_idx" ON "solicitud"("facturacion_empresa_id");

ALTER TABLE "solicitud"
ADD CONSTRAINT "solicitud_contrato_empresa_id_fkey" FOREIGN KEY ("contrato_empresa_id") REFERENCES "empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitud"
ADD CONSTRAINT "solicitud_facturacion_empresa_id_fkey" FOREIGN KEY ("facturacion_empresa_id") REFERENCES "empresa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
