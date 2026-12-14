# E2E de observaciones del SGC en QA

Simula 30 devoluciones del área legal (SGC) calcadas de casos reales de prod y captura lo que ve el cliente.
Resultados y hallazgos en `docs/01-funcional/30-sgc-observaciones-30-pruebas-qa.md`.

## Piezas

- `escenarios.cjs`: los 30 escenarios (motivo, observaciones por documento, grupos «Se solicita documentos», rondas). Nombres de personas anonimizados.
- `sembrar.cjs`: corre **dentro** de `ctrst-qa-app`. Clona la solicitud plantilla `b0327c74` para `e2e-r01..r30@example.invalid` (marcadas `E2E-OBS-Sxx` en la razón social), crea un expediente con contrato ficticio y envía webhooks `workflow.returned` / `workflow.rejected` firmados a `localhost:3000`. El secreto del webhook no sale del contenedor.
- `subir.mjs`: sube los dos archivos por SSM a la EC2 de QA y ejecuta la siembra. `node subir.mjs limpiar` borra todo lo sembrado (`E2E-OBS-*`).
- `capturar.mjs`: Playwright + Chrome contra `https://qa-ecommerce.sistemasiimp.org.pe`. Por escenario: tarjeta de *Mis solicitudes*, modal de acción (subir anexos o firmar) y *Ver detalle*, más las alertas. `SOLO=S01,S05` limita; `MOVIL=S05` usa 390 px. Capturas en `E2E_OUT` (por defecto `./capturas`, ignorada por git).
- `qa.mjs`: helper SSM (`sql`, `app`, `sh`).
- `sembrar-vinculo.cjs`: 4 solicitudes de stands y auspicios (`PRUEBA-SGC-VIN-1..4`, IDs fijos) para las pruebas del vínculo SGC ([guía](../../docs/05-integraciones/pruebas-qa-sgc-vinculo-auspicios.md)). Corre dentro de `ctrst-qa-app`; el modo va en `SEED_MODO` (`dry` por defecto, `crear`, `limpiar`). `limpiar` devuelve los stands a `pre_reservado`. Ejemplo: anteponer `process.env.SEED_MODO="crear";` al código y pasarlo a `app()` de `qa.mjs`.

## Precauciones

- QA no envía correos (`RESEND_API_KEY` vacío). Las alertas internas sí se crean.
- Los contratos ficticios no existen en el SGC de QA: la consulta al SGC falla y el estado local se conserva (comportamiento esperado del código).
- Requiere AWS CLI con el perfil `sistemas-aws` (SSM sobre `i-0a921fcd0b8767fb5`).
