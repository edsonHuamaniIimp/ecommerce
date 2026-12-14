-- Facturacion anticipada de solicitudes de alquiler regular (solicitud.tipo NULL): la solicitud entra a
-- Facturacion antes de que el SGC apruebe el contrato (dos lineas, como pabellones internacionales).
-- Mientras el SGC no apruebe, sus cuotas no se facturan en el SIE. Solo agrega columnas nulas.
ALTER TABLE "solicitud"
ADD COLUMN IF NOT EXISTS "facturacion_anticipada_at" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "facturacion_anticipada_por" VARCHAR(200);

COMMENT ON COLUMN "solicitud"."facturacion_anticipada_at" IS 'Fecha en que la solicitud regular paso a Facturacion antes de la aprobacion del SGC; NULL = flujo normal.';
COMMENT ON COLUMN "solicitud"."facturacion_anticipada_por" IS 'Usuario que paso la solicitud a Facturacion de forma anticipada.';
