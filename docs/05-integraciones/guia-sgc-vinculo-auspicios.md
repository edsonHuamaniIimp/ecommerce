# Guía para el SGC: vincular expedientes con solicitudes de auspicios

**Para:** equipo de desarrollo del SGC (Sistema de Gestión de Contratos)
**De:** ContratosStands (IIMP)
**Versión:** 1.0, 2026-12-07

## 1. Contexto

En las solicitudes de **auspicios** (también pueden incluir stands) el cliente no firma el contrato
en ContratosStands: el contrato se trabaja y se firma en el SGC. Para que la solicitud avance, el SGC
le **vincula su expediente**. Vincular equivale a cargar el contrato firmado por el cliente y por
Gerencia: la solicitud queda con la revisión completa y sigue a Facturación.

Solo aplica a solicitudes de auspicios. Las solicitudes regulares y de pabellones internacionales
siguen su flujo actual y estas APIs las rechazan.

### Flujo

```
1. SGC  ── GET  /solicitudes?ruc=20100100100 ──▶ ContratosStands   (lista de solicitudes de esa empresa)
2. El usuario del SGC elige la solicitud que corresponde a su expediente
3. SGC  ── PUT  /vinculo {solicitudId, contractId} ──▶ ContratosStands
4.            ContratosStands ── GET /contracts/{contractId} ──▶ SGC  (valida que exista y que el RUC coincida)
5. La solicitud queda vinculada y con la revisión completa
   · Cambiar de expediente: PUT /vinculo con otro contractId (la aprobación se mantiene)
   · Quitar el vínculo:     PUT /vinculo con contractId = null (la aprobación se revierte)
```

## 2. Ambientes

| Ambiente | URL base |
|---|---|
| QA | `https://qa-ecommerce.sistemasiimp.org.pe/api/integracion/sgc` |
| Producción | `https://ecommerce.sistemasiimp.org.pe/api/integracion/sgc` |

## 3. Autenticación

Todas las llamadas llevan el header:

```
x-api-key: <clave del SGC>
```

- Hay una clave **por ambiente** (QA y producción). La entregamos por un canal seguro; no la incluyan
  en repositorios ni logs.
- Sin la clave, o con una clave incorrecta, la respuesta es **401**.

## 4. Formato de las respuestas

Respuesta correcta:

```json
{ "success": true, "data": { } }
```

Error:

```json
{ "success": false, "error": { "code": "CONFLICT", "message": "El RUC del expediente del SGC no coincide con el de la solicitud." } }
```

- `code` es estable: úsenlo para decidir qué hacer.
- `message` está en español y se puede mostrar al usuario del SGC.
- Fechas en ISO 8601 UTC (`2026-12-07T15:30:00.000Z`).

---

## 5. API 1: Consultar solicitudes de auspicios por RUC

```http
GET /api/integracion/sgc/solicitudes?ruc={ruc}
x-api-key: <clave>
```

| Parámetro | Obligatorio | Descripción |
|---|---|---|
| `ruc` | Sí | RUC de la empresa, o identificación tributaria si es extranjera. Entre 3 y 20 letras o números. Se aceptan espacios y guiones: se ignoran (`20100-100100` = `20100100100`). |

Devuelve las solicitudes de auspicios **activas** de esa empresa, de la más reciente a la más antigua.
Si no hay ninguna, `data` es una lista vacía (`[]`), no un error.

### Ejemplo de respuesta

```json
{
  "success": true,
  "data": [
    {
      "solicitudId": "f366d81b-e4ee-465b-ae90-2eb35dbc878d",
      "codigo": "F366D81B",
      "razonSocial": "Minera Ejemplo S.A.C.",
      "ruc": "20100100100",
      "stands": ["165", "167"],
      "auspicios": [
        { "codigo": 5, "nombre": "EFECTIVO - ORO", "tipo": "EFECTIVO", "importeNeto": 40000 },
        { "codigo": 3, "nombre": "EFECTIVO - COLABORADOR", "tipo": "EFECTIVO", "importeNeto": 30000 }
      ],
      "moneda": "PEN",
      "montoTotal": 129648.96,
      "revisionCompleta": false,
      "estadoSolicitud": "pendiente",
      "estadoPago": "pendiente_pago",
      "creadaAt": "2026-12-01T10:41:20.448Z",
      "vinculoSgc": null
    }
  ]
}
```

### Campos

| Campo | Tipo | Descripción |
|---|---|---|
| `solicitudId` | string (UUID) | Identificador de la solicitud. **Es el que se envía en la API 2.** |
| `codigo` | string | Código corto de la solicitud, el mismo que ven los usuarios del IIMP. Sirve para mostrarlo. |
| `razonSocial` | string \| null | Razón social registrada en la solicitud. |
| `ruc` | string \| null | RUC registrado en la solicitud. |
| `stands` | string[] | Códigos de los stands. Lista vacía si la solicitud es solo de auspicios. |
| `auspicios` | object[] | Auspicios contratados (ver abajo). Lista vacía si es solo de stands. |
| `auspicios[].codigo` | number | Código del auspicio en el catálogo del IIMP. |
| `auspicios[].nombre` | string | Nombre del auspicio (p. ej. "EFECTIVO - ORO"). |
| `auspicios[].tipo` | string | Tipo de auspicio (p. ej. "EFECTIVO"). |
| `auspicios[].importeNeto` | number | Importe pactado sin IGV, en la moneda de la solicitud. |
| `moneda` | string | `PEN` o `USD`. |
| `montoTotal` | number \| null | Total del cronograma de pagos (con IGV). `null` si aún no tiene cronograma. |
| `revisionCompleta` | boolean | `true` si la solicitud ya tiene la revisión completa (por un vínculo del SGC o por el contrato firmado cargado en ContratosStands). |
| `estadoSolicitud` | string | `pendiente`, `en_proceso`, `observado`, `aprobado`, `rechazado`, `pendiente_pago` o `pagado`. |
| `estadoPago` | string \| null | `pendiente_pago` o `pagado`. |
| `creadaAt` | string (fecha) | Fecha de registro de la solicitud. |
| `vinculoSgc` | object \| null | Expediente del SGC vinculado hoy, o `null`. |
| `vinculoSgc.contractId` | string | `id` del expediente en el SGC. |
| `vinculoSgc.codigo` | string \| null | Código del expediente cuando se vinculó (p. ej. `QA-AUSPICIOS-CLIENTE-003`). |
| `vinculoSgc.vinculadoAt` | string \| null | Fecha del último cambio del vínculo. |
| `vinculoSgc.vinculadoPor` | string \| null | Usuario que vinculó (el `usuario` enviado en la API 2, o `sgc`). |
| `vinculoSgc.aproboRevision` | boolean | `true` si la revisión completa la dio este vínculo. Si es `true`, quitar el vínculo revierte la aprobación. |

---

## 6. API 2: Vincular, cambiar o quitar el expediente

```http
PUT /api/integracion/sgc/vinculo
x-api-key: <clave>
Content-Type: application/json
```

### Cuerpo

| Campo | Obligatorio | Tipo | Descripción |
|---|---|---|---|
| `solicitudId` | Sí | string (UUID) | El `solicitudId` de la API 1. |
| `contractId` | Sí (puede ser `null`) | string (máx. 64) \| null | El **`id`** del expediente en el SGC: el que devuelve `GET /contracts` (no el código visible). `null` quita el vínculo. |
| `usuario` | No | string (máx. 200) | Usuario del SGC que hace el cambio. Queda en la auditoría y como "vinculado por". Si no se envía, se registra `sgc`. |

```json
{ "solicitudId": "f366d81b-e4ee-465b-ae90-2eb35dbc878d", "contractId": "cmb3x9k2p0001", "usuario": "ana.perez" }
```

### Qué pasa en cada caso

| Caso | Resultado | `accion` |
|---|---|---|
| La solicitud no tiene vínculo y se envía un `contractId` | Consultamos el expediente en el SGC, validamos que exista y que su RUC sea el de la solicitud, y la solicitud queda con la **revisión completa**. | `vincular` |
| La solicitud ya tiene otro expediente y se envía un `contractId` distinto | Mismas validaciones. Se reemplaza el expediente y **la aprobación se mantiene**. | `cambiar` |
| Se envía `contractId: null` | Se quita el vínculo. Si la revisión completa la dio el vínculo, **se revierte** y la solicitud vuelve a pendiente de revisión. Si la solicitud ya tiene pagos o facturas, se rechaza (409) y no cambia nada. | `desvincular` |
| Se envía el mismo `contractId` que ya tiene (o `null` sin vínculo) | No cambia nada. Se puede reintentar sin riesgo. | `sin_cambios` |

Notas:

- **Un expediente se vincula a una sola solicitud.** Para moverlo a otra, primero quítenlo de la
  primera (`contractId: null`).
- Si la solicitud ya tenía la revisión completa antes de vincular (el contrato firmado se cargó en
  ContratosStands), el vínculo se guarda sin volver a aprobar y quitarlo no revierte nada
  (`aproboRevision: false`).

### Ejemplo de respuesta (vincular)

```json
{
  "success": true,
  "data": {
    "solicitudId": "f366d81b-e4ee-465b-ae90-2eb35dbc878d",
    "codigo": "F366D81B",
    "accion": "vincular",
    "vinculoSgc": {
      "contractId": "cmb3x9k2p0001",
      "codigo": "QA-AUSPICIOS-CLIENTE-003",
      "vinculadoAt": "2026-12-07T15:30:00.000Z",
      "vinculadoPor": "ana.perez",
      "aproboRevision": true
    },
    "revisionCompleta": true,
    "aproboRevision": true,
    "revirtioRevision": false
  }
}
```

### Ejemplo de respuesta (quitar el vínculo)

```json
{
  "success": true,
  "data": {
    "solicitudId": "f366d81b-e4ee-465b-ae90-2eb35dbc878d",
    "codigo": "F366D81B",
    "accion": "desvincular",
    "vinculoSgc": null,
    "revisionCompleta": false,
    "aproboRevision": false,
    "revirtioRevision": true
  }
}
```

| Campo | Descripción |
|---|---|
| `accion` | `vincular`, `cambiar`, `desvincular` o `sin_cambios`. |
| `vinculoSgc` | Vínculo después del cambio (mismo formato que en la API 1), o `null`. |
| `revisionCompleta` | Estado de la revisión después del cambio. |
| `aproboRevision` | `true` si **esta llamada** dio la revisión completa. |
| `revirtioRevision` | `true` si **esta llamada** revirtió la revisión completa. |

---

## 7. Errores

| HTTP | `code` | `message` | Qué hacer |
|---|---|---|---|
| 400 | `VALIDATION` | Indica un RUC o identificación tributaria válida (3 a 20 letras o números). | Corregir el `ruc` (API 1). |
| 400 | `VALIDATION` | Detalle del campo inválido | `solicitudId` no es UUID, falta `contractId`, o `contractId`/`usuario` exceden el largo. |
| 401 | `UNAUTHORIZED` | No autorizado | Revisar el header `x-api-key` y que la clave sea la del ambiente. |
| 404 | `NOT_FOUND` | La solicitud no existe. | Volver a consultar la API 1. |
| 409 | `CONFLICT` | La solicitud está dada de baja. | La solicitud fue anulada en ContratosStands. |
| 409 | `CONFLICT` | El RUC del expediente del SGC no coincide con el de la solicitud. | Revisar que se eligió la solicitud correcta o corregir el RUC en el SGC. |
| 409 | `CONFLICT` | La solicitud no tiene RUC registrado; no se puede validar el vínculo. | Coordinar con el IIMP. |
| 409 | `CONFLICT` | Ese expediente del SGC ya está vinculado a otra solicitud. | Quitarlo primero de la otra solicitud. |
| 409 | `CONFLICT` | No se puede desvincular: la solicitud ya tiene pagos o facturas. | Coordinar con Facturación del IIMP. |
| 422 | `VALIDATION` | Solo las solicitudes de auspicios se vinculan con un expediente del SGC. | La solicitud es de otro tipo. |
| 422 | `VALIDATION` | El expediente no existe en el SGC o la integración no tiene acceso a él. | Revisar el `contractId` (debe ser el `id`, no el código) y el alcance de nuestra clave en el SGC. |
| 422 | `VALIDATION` | El expediente del SGC no tiene el RUC de la contraparte; complétalo en el SGC antes de vincular. | Completar `counterpartyTaxIdentifier` del expediente. |
| 502 | `BAD_GATEWAY` | No se pudo consultar el SGC. Intenta de nuevo en unos minutos. | Reintentar más tarde. |

Solo vale la pena reintentar los **502**. Los errores 4xx no cambian si se repite la misma llamada.

## 8. Qué consultamos del SGC

Al vincular (y para mostrar el expediente en ContratosStands) llamamos con nuestra clave de
integración a:

```
GET /api/integrations/v1/contracts/{contractId}
```

Usamos: `code`, `name`, `stage`, `lifecycleStatus`, `contractTypeCode`, `areaName`,
`counterpartyName`, `counterpartyTaxIdentifier`, `currency`, `totalMinorUnits`, `startDate`,
`endDate`, `steps` y `documents` (para descargar con `/document-versions/{versionId}/download`).
Solo `counterpartyTaxIdentifier` es obligatorio para vincular; el resto se muestra si viene.

## 9. Lo que necesitamos del SGC

1. **RUC en el expediente.** `counterpartyTaxIdentifier` debe venir con el RUC de la contraparte:
   comparamos contra el RUC de la solicitud y, si no viene, el vínculo se rechaza (422). Hoy, en QA,
   los expedientes de "Reclutamiento de auspiciadores" lo tienen en `null` (también `currency` y
   `totalMinorUnits`).
2. **Alcance de nuestra clave.** En QA nuestra clave ya ve los expedientes de "Reclutamiento de
   auspiciadores". Necesitamos que en producción también los vea.
3. **`contractId` = `id` del expediente**, no el código visible.
4. Enviar `usuario` en la API 2 para que la auditoría muestre quién vinculó.

## 10. Pruebas rápidas (QA)

Solicitudes de prueba y casos paso a paso: [pruebas-qa-sgc-vinculo-auspicios.md](./pruebas-qa-sgc-vinculo-auspicios.md).

```bash
# 1. Solicitudes de una empresa
curl -s "https://qa-ecommerce.sistemasiimp.org.pe/api/integracion/sgc/solicitudes?ruc=20100100100" \
  -H "x-api-key: $CLAVE"

# 2. Vincular
curl -s -X PUT "https://qa-ecommerce.sistemasiimp.org.pe/api/integracion/sgc/vinculo" \
  -H "x-api-key: $CLAVE" -H "Content-Type: application/json" \
  -d '{"solicitudId":"<solicitudId>","contractId":"<id del expediente>","usuario":"ana.perez"}'

# 3. Quitar el vínculo
curl -s -X PUT "https://qa-ecommerce.sistemasiimp.org.pe/api/integracion/sgc/vinculo" \
  -H "x-api-key: $CLAVE" -H "Content-Type: application/json" \
  -d '{"solicitudId":"<solicitudId>","contractId":null,"usuario":"ana.perez"}'
```
