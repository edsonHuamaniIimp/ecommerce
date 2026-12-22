-- Manuales y diagramas internos (documentacion:view).
-- Se concede a los roles internos (los que ya ven el Panel de Control); el cliente queda fuera.
-- Despues se puede quitar o asignar por separado desde /dashboard/roles.
-- Es idempotente: no duplica el permiso si ya existe.
UPDATE "role"
SET "permisos" = array_append("permisos", 'documentacion:view'),
    "updated_at" = now()
WHERE 'dashboard:view' = ANY ("permisos")
  AND "nombre" <> 'cliente'
  AND NOT ('documentacion:view' = ANY ("permisos"));
