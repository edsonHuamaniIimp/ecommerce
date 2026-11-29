-- Motivo de devolucion del SGC completo: el revisor escribe comentarios de mas de 1.000
-- caracteres y VARCHAR(500) los cortaba. VARCHAR -> TEXT no reescribe la tabla en PostgreSQL.
ALTER TABLE "sgc_expediente" ALTER COLUMN "devolucion_motivo" TYPE TEXT;
