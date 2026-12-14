# Vínculo de expedientes del SGC con solicitudes de auspicios

> Estado: implementado en `qa` (2026-12-07). Solo aplica a solicitudes **auspicios/stands**
> (`solicitud.tipo = reserva_empresa_auspicio`). Regular y pabellones internacionales no cambian.
> Contrato OpenAPI: [`docs/04-api/openapi.yaml`](../04-api/openapi.yaml) (tag `SGC`).
> **Documento para compartir con el equipo del SGC:** [guia-sgc-vinculo-auspicios.md](./guia-sgc-vinculo-auspicios.md)
> (sin detalle interno). Este documento es la referencia interna.

## 1. Por qué

En auspicios el cliente **no firma en ContratosStands**. El contrato se trabaja y firma directamente
en el SGC (tipo "Reclutamiento de auspiciadores", área Auspicios). Para que la solicitud avance, el
SGC vincula su expediente con la solicitud. Ese vínculo equivale a cargar el contrato firmado por el
cliente y por Gerencia: la solicitud queda con la **revisión completa**.

## 2. Las tres APIs

| # | Sentido | Endpoint | Para qué |
|---|---|---|---|
| 1 | SGC → ContratosStands | `GET /api/integracion/sgc/solicitudes?ruc=` | Buscar las solicitudes de auspicios activas de una empresa por su RUC. |
| 2 | SGC → ContratosStands | `PUT /api/integracion/sgc/vinculo` | Registrar, cambiar o quitar (`contractId: null`) el expediente del SGC de una solicitud. |
| 3 | ContratosStands → SGC | `GET {SGC_API_URL}/contracts/{contractId}` | Consultar los datos básicos del expediente vinculado (validación del vínculo y panel de la solicitud). |

### 2.1 Autenticación (APIs 1 y 2)

- Header `x-api-key` con la clave `SGC_INTEGRACION_API_KEY`. Es una clave **propia del SGC**,
  distinta de `INTEGRACION_API_KEY` (SIE). Comparación en tiempo constante.
- Fuera de local, si la variable no está configurada, las APIs responden **401** a todo (fail-safe).
- En local (`NODE_ENV != production`) no se exige clave, como el resto de APIs M2M.
- La API 3 usa la integración saliente existente (`SGC_API_URL` + Bearer `SGC_API_KEY`).

### 2.2 Respuesta

Todas responden `{ "success": true, "data": ... }` o `{ "success": false, "error": { "code", "message" } }`.

## 3. API 1 — Solicitudes por RUC

`GET /api/integracion/sgc/solicitudes?ruc=`. Devuelve las solicitudes `reserva_empresa_auspicio` **activas** del RUC (comparado normalizado contra `datos_facturacion.numeroDocumento`), con stands, auspicios, montos, estados y vínculo actual. Contrato completo (campos, ejemplo): [guía para el SGC §5](./guia-sgc-vinculo-auspicios.md#5-api-1-consultar-solicitudes-de-auspicios-por-ruc).

## 4. API 2 — Vincular, cambiar o desvincular

`PUT /api/integracion/sgc/vinculo` con `{ solicitudId, contractId | null, usuario? }`. Cuerpo, respuestas y catálogo de errores: [guía para el SGC §6–7](./guia-sgc-vinculo-auspicios.md#6-api-2-vincular-cambiar-o-quitar-el-expediente).

### 4.1 Reglas

| Caso | Resultado |
|---|---|
| **Vincular** (sin vínculo previo) | Se consulta el expediente en el SGC (API 3), se valida el RUC y la solicitud queda con la **revisión completa**: revisión del Asociado `aprobado` + aprobación local del SGC (mismo camino que "contrato firmado por cliente y Gerencia"). `aproboRevision: true`. |
| Vincular una solicitud que **ya** tenía la revisión completa (p. ej. contrato firmado cargado en la plataforma) | Se guarda el vínculo sin volver a aprobar. `aproboRevision: false`. |
| **Cambiar** a otro `contractId` | Mismas validaciones. **La aprobación se mantiene**: no se revierte ni se vuelve a aprobar. |
| **Desvincular** (`null`) cuando la revisión completa la hizo el vínculo | Se quita el vínculo y la revisión **se revierte**: Asociado vuelve a `pendiente` y se quita la aprobación local del SGC. |
| Desvincular cuando la revisión se hizo en la plataforma | Se quita el vínculo; la revisión se respeta. |
| Desvincular con pagos o cuotas con movimientos (que tendrían que revertirse) | **409**, no cambia nada. Facturación debe resolverlo primero. |
| Volver a vincular después de desvincular | Vuelve a aprobar. |

La orden de pago **no crea Facturación**: la reserva de auspicios ya la tiene desde su registro
(`pendiente_pago`); la aprobación solo la actualiza con el plan de cuotas
([04-facturacion §1b](../01-funcional/04-facturacion.md#1b-tipos-de-solicitud-y-orden-de-pago)).
Revertir no toca la Facturación.

## 5. API 3 — Consulta del expediente vinculado

- Al vincular, `GET /contracts/{contractId}` valida que el expediente exista, sea visible para la
  clave y que su RUC coincida.
- En la plataforma, la revisión de la solicitud de auspicios muestra el panel **"Expediente SGC
  vinculado"** (`src/components/sgc/sgc-vinculo-panel.tsx`), consultado en vivo:
  código, nombre, tipo, etapa, estado, contraparte + RUC, monto, fechas, pasos y documentos con
  descarga. Endpoints internos (sesión): `GET /api/solicitudes/sgc-vinculo?solicitudId=` y
  `GET /api/solicitudes/sgc-vinculo-documento?solicitudId=&versionId=` (solo versiones del
  expediente vinculado; el enlace del SGC es temporal).

## 6. Persistencia

Columnas nuevas en `solicitud` (migración `20261208120000_solicitud_vinculo_sgc`):

| Columna | Tipo | Descripción |
|---|---|---|
| `sgc_vinculo_contract_id` | varchar(64), **único**, null | `id` del expediente en el SGC. |
| `sgc_vinculo_codigo` | varchar(50), null | Código visible del expediente al vincular. |
| `sgc_vinculo_at` | timestamp(3), null | Último cambio del vínculo. |
| `sgc_vinculo_por` | varchar(200), null | Usuario del SGC (o `sgc`). |
| `sgc_vinculo_aprobo` | boolean, default `false` | `true` si la revisión completa la hizo el vínculo (desvincular la revierte). |

Auditoría: cada vincular/cambiar/desvincular deja un `audit_log` tipo `integracion-sgc`, entidad
`solicitud:<id>`, con `antes`, `despues`, `codigoSgc`, `aproboRevision`, `revirtioRevision`, IP y
user-agent.

## 7. Arquitectura

| Capa | Archivo |
|---|---|
| Ruta M2M | `src/app/api/integracion/sgc/[...slug]/route.ts` (`GET solicitudes`, `PUT vinculo`) |
| Controller | `src/controllers/integracion-sgc.controller.ts` |
| Auth | `validarIntegracionSgc` en `src/lib/server/integracion-m2m.ts` |
| Validación | `src/validators/integracion-sgc.validator.ts` |
| Caso de uso | `src/application/sgc-vinculo/sgc-vinculo-service.ts` |
| Puerto / adaptador | `src/domain/ports/sgc-vinculo-repository.ts`, `src/infrastructure/persistence/sgc-vinculo-repository.ts` |
| Aprobar / revertir | `SolicitudesApplicationService.aprobarRevisionCompleta` / `revertirRevisionCompleta`; `SgcIntegracionApplicationService.revertirAprobacionLocal` |
| DTO / mapper | `src/types/dto/sgc/*`, `src/lib/shared/mappers/sgc-vinculo.ts` |
| Constantes | `SGC_VINCULO_*`, `ENV_SGC_INTEGRACION_API_KEY`, `AUDITORIA_TIPO_INTEGRACION_SGC`, `SGC_STAGE_LABELS` |
| Tests | `src/application/sgc-vinculo/__tests__/sgc-vinculo-service.test.ts`, `src/controllers/__tests__/integracion-sgc-controller.test.ts` |

## 8. Configuración por ambiente

| Variable | Dónde | Nota |
|---|---|---|
| `SGC_INTEGRACION_API_KEY` | ContratosStands (QA y PROD, secreto) | Clave distinta por ambiente; entregar al SGC por canal seguro. |
| `SGC_API_URL`, `SGC_API_KEY` | ya existentes | La clave del SGC debe **ver** los expedientes de "Reclutamiento de auspiciadores" (en QA sí; en PROD por confirmar). |

Dónde vive la clave (configurada el 2026-12-07; el valor nunca va en documentos ni tickets):

| Ambiente | Secreto (Secrets Manager, us-east-1) | Cómo llega a la app |
|---|---|---|
| QA | `iimp-ctrst-qa-sgc-integracion-api-key` (copia para compartir) y clave `sgcIntegracionApiKey` del JSON `iimp-ctrst-qa-app-env` | Línea `SGC_INTEGRACION_API_KEY=` en `/opt/ctrst-qa/app.env` de la EC2 QA; el contenedor la toma al recrearse (deploy de CI). |
| PROD | `iimp-ctrst-prod-sgc-integracion-api-key` (Terraform, módulo `secrets`, variable `sgc_integracion_api_key` en `prod.secrets.tfvars`) | `secrets` de la task definition `iimp-ctrst-prod-app` (desde la revisión 97); el deploy de CI copia la última revisión, así que se conserva. |

Rotación: actualizar el secreto (en QA también `iimp-ctrst-qa-app-env` y `app.env`), redesplegar y
entregar el nuevo valor al SGC. En PROD el rol `iimp-ctrst-prod-ecs-task-role` ya tiene permiso de lectura.

## 9. Pendientes con el SGC

1. **RUC en el expediente:** en QA los expedientes de auspicios tienen `counterpartyTaxIdentifier`,
   `currency` y `total` en `null`. Sin RUC el vínculo responde 422. El SGC debe completarlo.
2. **Alcance en PROD:** confirmar que la clave de producción ve los expedientes de auspicios.
3. Los webhooks del SGC sobre expedientes vinculados no se procesan (no hay `sgc_expediente` con
   ese `contractId`); el panel consulta en vivo.

## 10. Prueba rápida (QA)

Ver [guía para el SGC §10](./guia-sgc-vinculo-auspicios.md#10-pruebas-rápidas-qa) y las 4 solicitudes de prueba de
[pruebas-qa-sgc-vinculo-auspicios.md](./pruebas-qa-sgc-vinculo-auspicios.md). Las siembra
`scripts/e2e-sgc-qa/sembrar-vinculo.cjs` (`SEED_MODO=dry|crear|limpiar`; IDs fijos, marca `created_ip = PRUEBA-SGC-VIN-N`).
