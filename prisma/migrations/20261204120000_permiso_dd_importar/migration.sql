-- Importar vinculos y documentos DD desde la matriz (dd:importar).
-- Se concede a los roles que ya revisan la DD en la matriz (dd:revision y dd:matriz: SIG/Logistica);
-- despues se puede asignar por separado desde /dashboard/roles.
-- Es idempotente: no duplica el permiso si ya existe.
UPDATE "role"
SET "permisos" = array_append("permisos", 'dd:importar'),
    "updated_at" = now()
WHERE 'dd:revision' = ANY ("permisos")
  AND 'dd:matriz' = ANY ("permisos")
  AND NOT ('dd:importar' = ANY ("permisos"));
