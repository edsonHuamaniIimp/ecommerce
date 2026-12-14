-- Cierre SIN RESPUESTA (matriz o cierre automatico): solo la fila de empresa guardaba la conclusion y
-- los demas vinculos sin conclusion se mostraban NO APTO (derivado del estado rechazada). Se les registra
-- la misma conclusion que la fila de empresa. Solo filas abiertas (sin conclusion o con
-- documentacion_recibida / en_revision / documentacion_observada). Idempotente; no cambia el esquema.
UPDATE "dd_matriz_vinculo" AS v
SET "resultado_final" = e."resultado_final",
    "final_fecha" = e."final_fecha",
    "final_por" = e."final_por",
    "final_comentario" = e."final_comentario",
    "updated_at" = NOW()
FROM "dd_matriz_vinculo" AS e
JOIN "debida_diligencia" AS d ON d."id" = e."expediente_id"
WHERE e."tipo" = 'empresa'
  AND e."resultado_final" = 'sin_respuesta'
  AND d."estado" = 'rechazada'
  AND v."expediente_id" = e."expediente_id"
  AND v."id" <> e."id"
  AND (
    v."resultado_final" IS NULL
    OR v."resultado_final" IN ('documentacion_recibida', 'en_revision', 'documentacion_observada')
  );
