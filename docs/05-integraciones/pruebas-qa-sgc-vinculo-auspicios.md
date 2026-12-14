# Pruebas en QA: vínculo de expedientes del SGC con solicitudes de auspicios

> Para el equipo del SGC. Complementa la [guía de integración](./guia-sgc-vinculo-auspicios.md)
> (contrato de las APIs, campos y catálogo de errores). Datos preparados en QA el 2026-12-08.

## 1. Ambiente

| Dato | Valor |
|---|---|
| URL base | `https://qa-ecommerce.sistemasiimp.org.pe/api/integracion/sgc` |
| Header | `x-api-key: <clave de QA>` (se entrega por canal seguro, no va en este documento) |
| API 1 | `GET /solicitudes?ruc=<RUC>` |
| API 2 | `PUT /vinculo` con `{ "solicitudId", "contractId" \| null, "usuario" }` |

En los ejemplos, `$CLAVE` es la clave de QA y `$BASE` la URL base.

## 2. Solicitudes de prueba

Las 4 son de **stands y auspicios** (evento 2/19), sin vínculo, con la revisión **pendiente**
(`revisionCompleta: false`) y el pago pendiente (`estadoPago: pendiente_pago`).

| # | `solicitudId` | Código | Empresa | RUC | Stands | Auspicios (neto) | Moneda | Total con IGV |
|---|---|---|---|---|---|---|---|---|
| S1 | `43ce57e5-9a7d-419f-9f4f-ec0882c6679f` | `43CE57E5` | H-E PARTS INTERNATIONAL PERU S.A.C. | `20521817047` | 288 | 2 · EFECTIVO - COBRE: 10 000 | USD | 22 479.00 |
| S2 | `10499f28-896a-4e2d-8c6f-c0b7ef579e24` | `10499F28` | H-E PARTS INTERNATIONAL PERU S.A.C. | `20521817047` | 289, 290 | 4 · EFECTIVO - ESPACIOS PUBLICITARIOS: 35 000<br>3 · EFECTIVO - COLABORADOR: 17 500 | PEN | 136 703.00 |
| S3 | `d4060e00-ed8a-4c54-b09f-b0b555915535` | `D4060E00` | INTERNATIONAL WHEEL S.A.C. | `20101148531` | E-06 | 6 · EFECTIVO - PLATA: 25 000 | USD | 47 034.80 |
| S4 | `1ca4beb8-4306-49d6-8071-beedefd43954` | `1CA4BEB8` | WEIR MINERALS PERU S.A. | `20106740004` | 679 | 1 · EFECTIVO - AGRADECIMIENTO: 8 000 | USD | 18 042.20 |

- S1 y S2 son de la **misma empresa**: la API 1 con ese RUC devuelve las dos.
- S4 tiene la **primera cuota pagada**: sirve para probar que no se puede quitar el vínculo
  cuando ya hay pagos.

## 3. Lo que necesitamos que preparen en el SGC (QA)

Crear 4 expedientes de tipo **Reclutamiento de auspiciadores** (área Auspicios) con el RUC de la
contraparte en `counterpartyTaxIdentifier`. Sin ese RUC el vínculo responde 422.

| Expediente | Contraparte | `counterpartyTaxIdentifier` | Se usa con |
|---|---|---|---|
| EXP-A1 | H-E PARTS INTERNATIONAL PERU S.A.C. | `20521817047` | S1; luego S2 |
| EXP-A2 | H-E PARTS INTERNATIONAL PERU S.A.C. | `20521817047` | RUC distinto con S3; cambiar S1 |
| EXP-B | INTERNATIONAL WHEEL S.A.C. | `20101148531` | S3 |
| EXP-C | WEIR MINERALS PERU S.A. | `20106740004` | S4 |

En la API 2 se envía el **`id`** del expediente (el que devuelve `GET /contracts`), no el código
visible. En las pruebas, `<id EXP-A1>` es ese `id`.

Para la prueba 9 sirve cualquier expediente de auspicios **sin** RUC de contraparte.

## 4. Pruebas

Ejecutarlas en orden: varias dependen del estado que deja la anterior.

### API 1: consultar solicitudes

| # | Llamada | Resultado esperado |
|---|---|---|
| 1 | `GET /solicitudes?ruc=20521817047` | 200 con **2** solicitudes (S1 y S2), `vinculoSgc: null`. |
| 2 | `GET /solicitudes?ruc=20101148531` y `?ruc=20106740004` | 200 con 1 solicitud cada uno (S3 y S4). |
| 3 | `GET /solicitudes?ruc=20100100100` | 200 con `data: []`. |
| 4 | `GET /solicitudes?ruc=12` | 400 `VALIDATION`. |
| 5 | Cualquier llamada sin `x-api-key` o con otra clave | 401 `UNAUTHORIZED`. |

### API 2: vincular, cambiar y quitar

| # | Solicitud | `contractId` | Resultado esperado |
|---|---|---|---|
| 6 | S1 | `<id EXP-A1>` | 200, `accion: "vincular"`, `revisionCompleta: true`, `aproboRevision: true`. La API 1 muestra `vinculoSgc` con el código de EXP-A1. |
| 7 | S1 | `<id EXP-A1>` (repetir) | 200, `accion: "sin_cambios"`. |
| 8 | S2 | `<id EXP-A1>` | 409 `CONFLICT`: *Ese expediente del SGC ya está vinculado a otra solicitud.* (EXP-A1 está en S1). |
| 9 | S3 | `<id de un expediente sin RUC>` | 422 `VALIDATION`: *El expediente del SGC no tiene el RUC de la contraparte…* |
| 10 | S3 | `<id EXP-A2>` | 409 `CONFLICT`: *El RUC del expediente del SGC no coincide con el de la solicitud.* (EXP-A2 es de H-E PARTS; S3 es de INTERNATIONAL WHEEL). |
| 11 | S3 | `no-existe-123` | 422 `VALIDATION`: *El expediente no existe en el SGC o la integración no tiene acceso a él.* |
| 12 | S3 | `<id EXP-B>` | 200, `accion: "vincular"`, `revisionCompleta: true`. |
| 13 | S1 | `<id EXP-A2>` | 200, `accion: "cambiar"`. `revisionCompleta` sigue en `true` (la aprobación se mantiene); `aproboRevision: false` porque esta llamada no aprobó. EXP-A1 queda libre. |
| 14 | S2 | `<id EXP-A1>` | 200, `accion: "vincular"` (EXP-A1 quedó libre en la prueba 13). |
| 15 | S1 | `null` | 200, `accion: "desvincular"`, `revirtioRevision: true`, `revisionCompleta: false`. S1 vuelve a pendiente de revisión. |
| 16 | S1 | `null` (repetir) | 200, `accion: "sin_cambios"`. |
| 17 | S4 | `<id EXP-C>` | 200, `accion: "vincular"`, `revisionCompleta: true`. |
| 18 | S4 | `null` | 409 `CONFLICT`: *No se puede desvincular: la solicitud ya tiene pagos o facturas.* El vínculo se mantiene. |
| 19 | `00000000-0000-4000-8000-000000000000` | `x1` | 404 `NOT_FOUND`: *La solicitud no existe.* |
| 20 | `no-es-uuid` | `x1` | 400 `VALIDATION`. |

Validamos primero el RUC del expediente y después si ya está vinculado a otra solicitud: un
expediente de otra empresa responde siempre *RUC no coincide*, aunque esté vinculado.

Estado esperado al terminar, según la API 1:

| Solicitud | `vinculoSgc` | `revisionCompleta` |
|---|---|---|
| S1 | `null` | `false` |
| S2 | EXP-A1 | `true` |
| S3 | EXP-B | `true` |
| S4 | EXP-C | `true` |

### Ejemplos

```bash
# Consultar
curl -s "$BASE/solicitudes?ruc=20521817047" -H "x-api-key: $CLAVE"

# Vincular S1 con EXP-A1 (prueba 6)
curl -s -X PUT "$BASE/vinculo" -H "x-api-key: $CLAVE" -H "Content-Type: application/json" \
  -d '{"solicitudId":"43ce57e5-9a7d-419f-9f4f-ec0882c6679f","contractId":"<id EXP-A1>","usuario":"<usuario SGC>"}'

# Quitar el vínculo de S1 (prueba 15)
curl -s -X PUT "$BASE/vinculo" -H "x-api-key: $CLAVE" -H "Content-Type: application/json" \
  -d '{"solicitudId":"43ce57e5-9a7d-419f-9f4f-ec0882c6679f","contractId":null,"usuario":"<usuario SGC>"}'
```

## 5. Qué revisamos del lado del IIMP

- Cada vincular, cambiar o quitar queda en la auditoría con el `usuario` enviado.
- En la revisión de la solicitud aparece el panel **Expediente SGC vinculado**, que consulta el
  expediente en vivo (código, etapa, estado, contraparte, RUC, monto, pasos y documentos). Si el
  expediente no tiene `currency` o `total`, esos campos se ven vacíos.

## 6. Repetir las pruebas

S1, S2 y S3 se pueden volver al estado inicial quitando el vínculo (`contractId: null`). S4 no,
por la cuota pagada. Si necesitan empezar de cero, pídannos reiniciar los datos: las 4 solicitudes
se recrean con los **mismos** `solicitudId`.
