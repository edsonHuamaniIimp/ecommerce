-- CreateTable
CREATE TABLE "facturacion_cuota_division" (
    "id" TEXT NOT NULL,
    "cuota_id" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "concepto" VARCHAR(20) NOT NULL,
    "monto" DECIMAL(12,2) NOT NULL,
    "descripcion" VARCHAR(100),
    "created_by" VARCHAR(100),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "facturacion_cuota_division_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "facturacion_cuota_division_cuota_id_numero_key" ON "facturacion_cuota_division"("cuota_id", "numero");

-- AddForeignKey
ALTER TABLE "facturacion_cuota_division" ADD CONSTRAINT "facturacion_cuota_division_cuota_id_fkey" FOREIGN KEY ("cuota_id") REFERENCES "facturacion_cuota"("id") ON DELETE CASCADE ON UPDATE CASCADE;
