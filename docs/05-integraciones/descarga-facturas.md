# Descarga de facturas — guía para replicar la funcionalidad

> Para: desarrollo de otro sistema que necesite **mostrar y descargar la factura de una cuota** a partir de lo que
> notifica el SIE. Complementa a [api-facturacion-entrante.md](./api-facturacion-entrante.md) (contrato del endpoint que
> recibe la notificación). **Aquí se explica todo lo demás**: cómo se obtiene el PDF y qué reglas aplica el proxy.
> Estado del código: ContratosStands, 03-12-2026.

## 1. Idea general

- **No hay scraping, robot ni consulta al SIE por la factura.** El SIE emite la factura, publica el PDF en un
  repositorio de archivos (bucket S3 público) y **nos avisa** con el *nombre* del documento.
- ContratosStands guarda ese nombre en la cuota, **construye la URL del PDF** con una plantilla configurable y lo
  entrega al usuario a través de un **proxy autenticado** (el navegador nunca ve la URL del bucket).
- El archivo **no viaja** en la notificación: solo el nombre (`F001-1234.pdf`) y el estado.

```mermaid
sequenceDiagram
    autonumber
    participant SIE as Sistema SIE
    participant CS as Backend (API)
    participant DB as Base de datos
    participant S3 as Repositorio de PDF (bucket)
    actor U as Usuario (cliente / Facturacion)

    SIE->>S3: Publica RUC-TIPO-SERIE-NUMERO.pdf
    SIE->>CS: POST /api/integracion/factura (numeroSolicitud, cuota, documento, estadoPago, fechaEmision)
    CS->>DB: Guarda documento + fecha de emision en la cuota (+ historial)
    CS-->>U: Correo "factura disponible" (solo si el documento es nuevo)
    U->>CS: GET /api/pagos/factura?cuotaId=...&inline=1
    CS->>DB: Lee la cuota (propiedad, anulada, documento)
    CS->>CS: Construye la URL con la plantilla
    CS->>S3: GET (server-side, sin cache)
    S3-->>CS: PDF
    CS->>CS: Valida firma %PDF-
    CS-->>U: 200 application/pdf (inline o attachment)
```

## 2. Qué necesita guardar el sistema (por cuota)

| Dato | Para qué | En ContratosStands |
|---|---|---|
| Nombre del documento notificado | Construir la URL del PDF y mostrarlo | `facturacion_cuota.comprobante_fiscal` (texto) |
| Fecha de emisión real | Mostrar «Factura emitida: …» | `documento_sie_fecha_emision` (fecha) |
| Marca de anulación/rechazo | Bloquear la descarga y avisar | se deriva: sin documento + fecha de aviso + autor `iimp` |
| Justificación de la anulación | Mostrársela al cliente | `iimp_justificacion` (texto, máx. 500) |
| Historial de movimientos | Auditoría | `facturacion_historial` (acción `documento_iimp`, autor `iimp`) |
| Estado de la cuota | `pendiente` / `pagado` | `estado` (solo `estadoPago = 0` lo pasa a pagado) |

La notificación **localiza la cuota** por `numeroSolicitud` (o `contrato`) + número de cuota. El
`numeroSolicitud` es el que devolvió la reserva (`CTRS-` + 25 primeros caracteres del id de solicitud sin guiones).

## 3. Qué hace la notificación (resumen; contrato completo en `api-facturacion-entrante.md`)

`POST /api/integracion/factura`, cabecera `x-api-key`, cuerpo:

```json
{ "numeroSolicitud": "CTRS-…", "cuota": 1, "documento": "RUC-TIPO-SERIE-NUMERO.pdf", "estadoPago": 1, "fechaEmision": "2026-12-03" }
```

| `estadoPago` | Efecto |
|---|---|
| `1` PENDIENTE | Guarda `documento` y `fechaEmision`. No cambia estados. |
| `0` PAGADA | Igual que `1` + cuota **pagada**; si no quedan cuotas pendientes, cierra la facturación y la solicitud. |
| `2` ANULADA | **Limpia** el documento y la fecha de emisión, guarda la `justificacion` (obligatoria), crea una alerta a Facturación. No revierte pagos. |

Reglas de validación: `cuota` entero ≥ 1 (el plan admite hasta 9 cuotas); `documento` 1–250 caracteres;
`fechaEmision` `AAAA-MM-DD` y **no futura**. Se puede repetir (cada envío reemplaza lo anterior). Si el documento es
nuevo o cambia su fecha de emisión (y no es anulación), se envía al cliente el correo «factura disponible»; un fallo del
correo no rompe la notificación.

## 4. Cómo se construye la URL del PDF

Configuración (variables de entorno):

| Variable | Ejemplo | Uso |
|---|---|---|
| `FACTURAS_PDF_URL_TEMPLATE` | `https://<bucket-publico>/vouchers/{ruc}-{tipo}-{serie}-{numero}.pdf` | Plantilla de la URL. Marcadores válidos: `{ruc}`, `{tipo}`, `{serie}`, `{numero}`, `{documento}` |
| `FACTURAS_EMISOR_RUC` | RUC del emisor (11 dígitos) | Valor de `{ruc}` |

Si la plantilla no está configurada, la descarga responde **503** «La descarga de facturas del IIMP no está configurada».

Algoritmo (`urlDocumentoSie`, `src/lib/server/facturas-pdf.ts`):

1. Recortar el nombre. Debe cumplir `^[\w][\w.-]*\.pdf$` (case-insensitive) y **no** contener `..` (evita rutas relativas). Si no, no hay URL.
2. Parsear el nombre con `^(\d+)-(\d+)-([A-Za-z0-9]+)-(\d+)\.pdf$`:
   - grupo 1 = RUC, grupo 2 = **tipo** (`01` factura, `03` boleta), grupo 3 = **serie** (se pasa a mayúsculas), grupo 4 = **número**.
3. Si el nombre **no** cumple ese formato, solo sirve si la plantilla usa `{documento}` (se inserta el nombre completo).
4. Reemplazar los marcadores con `encodeURIComponent`. Si queda algún `{` o `}`, o falta el RUC cuando la plantilla lo exige, no hay URL.
5. Validar con `new URL()` y aceptar **solo `http:` o `https:`** (rechaza `file:` y similares).

Ejemplo: `20107972090-01-F001-1234.pdf` con la plantilla de arriba → `https://<bucket>/vouchers/20107972090-01-F001-1234.pdf`
(el RUC de la plantilla sale de `FACTURAS_EMISOR_RUC`, no del nombre).

> Hay una segunda fuente (`urlFacturaIimp`): cuando la **respuesta de la reserva** del SIE trae el documento ya
> emitido (`tipoDocumento`, `serie`, `numero`), se arma la misma URL con esos campos. Para un sistema nuevo basta con la
> notificación; esta variante es para reservas antiguas.

### Orden de prioridad para elegir de dónde sale el PDF

1. Si la cuota está **anulada** (`documentoSieAnulado`) → **409** «La factura de esta cuota fue anulada o rechazada». No se descarga nada.
2. Comprobante subido a mano (con URL propia; Facturación puede adjuntarlo) → se usa esa URL.
3. Documento devuelto por la reserva (`iimpDocumento`) → `urlFacturaIimp`.
4. Documento notificado por el SIE (`documentoSie`) → `urlDocumentoSie`.
5. Ninguno → **404** «La factura aún no fue emitida o publicada».

## 5. El proxy `GET /api/pagos/factura?cuotaId=<uuid>[&inline=1]`

Pasos, en orden (`src/controllers/pagos.controller.ts`, `src/application/pagos/pagos-service.ts`):

1. **Sesión obligatoria** → si no hay, 401. `cuotaId` obligatorio → 400.
2. **Propiedad:** el usuario solo puede pedir cuotas de **sus** facturaciones. Los roles `ADMIN_FULL` y `FACTURACION_VIEW`
   saltan esa comprobación.
3. Resolver `{ url, nombre }` con la prioridad de la sección 4 (puede responder 409, 404 o 503).
4. Validar que la URL final sea `http(s)`. Si no, 500.
5. **Descargar en el servidor:** `fetch(url, { cache: "no-store", redirect: "follow" })`.
   Error de red → **502** «No se pudo obtener la factura». Respuesta no OK del bucket → **404** «La factura aún no está publicada».
6. Leer el cuerpo completo. Error → 502.
7. **Verificar que es un PDF real:** los 5 primeros bytes deben ser `%PDF-` (`25 50 44 46 2D`). Si no, **502** «El repositorio no devolvió un PDF válido». Nunca se reenvía contenido inesperado.
8. Responder **200** con el binario y estas cabeceras:

| Cabecera | Valor |
|---|---|
| `Content-Type` | `application/pdf` |
| `Content-Disposition` | `inline; filename="…"` si `inline=1`; si no, `attachment; filename="…"` (el nombre se sanea: todo lo que no sea `[\w.-]` pasa a `_`) |
| `Content-Length` | tamaño del PDF |
| `Cache-Control` | `private, no-store` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |

Resumen de errores del proxy: `400` falta `cuotaId` · `401` sin sesión · `403` cuota ajena · `404` sin factura / no publicada ·
`409` anulada · `500` URL inválida · `502` bucket caído o archivo no PDF · `503` plantilla sin configurar.

## 6. Cómo lo usa la interfaz

- **Bandejas de Facturación** (`/dashboard/facturacion`, `facturacion-pi`, `facturacion-auspicios`, modal de detalle, pestaña
  «Cuotas y documentos»): botón para ver (`…&inline=1`) y descargar (sin `inline`) la factura de cada cuota.
- **«Mis pagos» del cliente:** mismo enlace, además de «Factura emitida: <fecha>» tomada de `fechaEmision`.
- Sin factura → «Factura: pendiente de emisión». Anulada → se muestra la justificación como aviso.

## 7. Checklist para replicarlo en otro sistema

1. Endpoint receptor `POST /api/integracion/factura` con clave `x-api-key` (la variable `INTEGRACION_API_KEY` debe existir: si falta, se rechaza **todo** con 401).
2. Tabla de cuotas con los campos de la sección 2 y un historial de movimientos.
3. Localizar la cuota por `numeroSolicitud`/`contrato` + número de cuota (404 si no existe o la reserva está anulada).
4. Implementar los tres estados (`0`/`1`/`2`) con los efectos de la sección 3.
5. Configurar `FACTURAS_PDF_URL_TEMPLATE` y `FACTURAS_EMISOR_RUC` (el bucket debe ser legible desde el **servidor**, no hace falta que lo sea desde el navegador).
6. Implementar el proxy de la sección 5, **sin** exponer nunca la URL del bucket al cliente.
7. Probar: factura emitida (`1`) → se descarga; pagada (`0`) → cuota pagada; anulada (`2`) → la descarga responde 409; archivo que no es PDF → 502; usuario ajeno → 403.

## 8. Archivos de referencia en ContratosStands

| Archivo | Qué contiene |
|---|---|
| `src/lib/server/facturas-pdf.ts` | Construcción de la URL (plantilla, parseo del nombre, validaciones) |
| `src/application/pagos/pagos-service.ts` | Prioridad de fuentes y reglas de anulada / no emitida |
| `src/controllers/pagos.controller.ts` (`factura`) | Proxy: sesión, descarga, firma `%PDF-`, cabeceras |
| `src/application/facturacion-iimp/notificacion-factura-service.ts` | Recepción de la notificación del SIE |
| `src/infrastructure/persistence/facturacion-repository.ts` (`registrarNotificacionFactura`) | Guardado en la cuota e historial |
| `src/lib/server/__tests__/facturas-pdf.test.ts` | Casos de prueba de la construcción de la URL |
