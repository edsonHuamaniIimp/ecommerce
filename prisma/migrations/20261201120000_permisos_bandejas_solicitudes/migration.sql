-- Bandejas de solicitudes por tipo: permisos propios para pabellones internacionales y stands/auspicios.
-- Para no cambiar el acceso actual, se asignan a los roles que ya tienen la bandeja de solicitudes (solicitudes:gestion).
-- Es idempotente: no duplica el permiso si ya existe.
UPDATE "role"
SET "permisos" = array_append("permisos", 'solicitudes:pi'),
    "updated_at" = now()
WHERE 'solicitudes:gestion' = ANY ("permisos")
  AND NOT ('solicitudes:pi' = ANY ("permisos"));

UPDATE "role"
SET "permisos" = array_append("permisos", 'solicitudes:auspicios'),
    "updated_at" = now()
WHERE 'solicitudes:gestion' = ANY ("permisos")
  AND NOT ('solicitudes:auspicios' = ANY ("permisos"));
