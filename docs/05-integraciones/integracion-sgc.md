# Integración con el SGC (Sistema de Gestión de Contratos)

> **Auspicios (2026-12-07):** además del flujo de este documento, el SGC puede vincular por API un
> expediente trabajado directamente allí con una solicitud de auspicios (APIs entrantes
> `/api/integracion/sgc/solicitudes` y `/vinculo`). Ver
> [integracion-sgc-vinculo-auspicios.md](./integracion-sgc-vinculo-auspicios.md).

> Estado: **implementado y desplegado** (la app apunta al SGC **QA**). Ver la
> "Actualización guía v2" más abajo. Rol de ContratosStands: **cliente (consumidor)** de la
> API de integración del SGC. Documento guía de referencia: `APIS_USE_HOOKS.md`
> (provisto por el equipo del SGC); referencia técnica canónica del SGC:
> `docs/INTEGRATIONS.md` (en el repo del SGC).
>
> Avance: **Fases 0, 1 y 2 completadas**.
> Fase 0: constantes SGC_*, contratos de la API externa en `src/domain/models/sgc.ts`,
> puertos, adaptador mock, config de env, wiring y tests.
> Fase 1: modelos Prisma `SgcExpediente`/`SgcDocumento`, repositorio, mapper
> (`src/lib/shared/mappers/sgc.ts`), servicio `SgcIntegracionApplicationService` y disparo
> al aprobar **Asociado** (nivel local; RF-14/15) (`SolicitudApplicationService.revisar`; la revisión Legal se
> delega al SGC). Best-effort: un fallo del SGC se registra (`estadoEnvio=error`) y nunca
> bloquea la aprobación. Dormido hasta `SGC_ENABLED=1`.
> Fase 2: subida en 3 fases (`reservar → transferir → confirmar`) con checksum SHA-256,
> puerto `IDocumentoOrigen` + adaptador (`documento-origen.ts`) y `subirAnexosDeSolicitud`.
> El origen del **contrato v1** (categoría `contract`) aún no está definido (decisión §13.5);
> `subirPiezaDocumental`/`subirDocumentoDesdeUrl` quedan listos para conectarlo.
> Fase 3: `consultarExpediente` (sincroniza stage/lifecycle/version) + `GET /api/sgc/detalle`
> (protegido con `solicitudes:view`), fachada `sgcService`, hook `useSgcExpediente` y panel
> `SgcExpedientePanel` (stepper + historial) en el detalle de la solicitud.
> Fase 4: webhooks — `POST /api/integracion/sgc/webhook` (público, runtime Node) con
> verificación HMAC-SHA256 (`timingSafeEqual` propio + ventana de tolerancia), inbox
> idempotente `SgcWebhookEvento`, procesamiento por tipo de evento y `reconciliar()` /
> `POST /api/sgc/sincronizar` como fallback de polling.
> Fase 5: descarga del contrato firmado (`GET /api/sgc/descarga`, hoy `abrirContratoFirmado`: ver
> «Actualización 4-dic-2026») con botón en el panel,
> y `subsanarContrato` (`POST /api/sgc/subsanar`) que reemplaza la versión sobre el mismo
> `documentId`.
> Fase 6: documentación (`docs/04-api/openapi.yaml` con los endpoints SGC, `docs/03-arquitectura/modelo-datos.md`
> con `sgc_expediente`/`sgc_documento`/`sgc_webhook_evento`), revisión de seguridad y
> checklist pre-merge. Se corrigió además una indentación YAML preexistente en `openapi.yaml`.
> Estado del repo: `npx tsc --noEmit` y `npx eslint` en **0 errores** (regla innegociable).
> Pendiente materializar tablas: `npm run db:push` (o `db:migrate`).
> Los contratos de la API externa viven en `src/domain/models/sgc.ts` (mismo patrón que
> `kbservicios-client.ts`); los DTOs en `types/dto/` se reservan para endpoints propios (Fase 3+).

## Actualización guía v2 (`APIS_USE_HOOKS.md`, 2026-09-25)

El equipo del SGC publicó una versión nueva de la guía (responde a `pedido-al-sgc.md`).
Cambios y estado en este repo:

| Cambio en la guía v2 | Estado en ContratosStands |
|---|---|
| `POST /contracts` responde `contractTypeCode` + **`route`** (`frozen`, `steps[]`) + `routeError` | ✅ `SgcCrearExpedienteResult` extendido (`SgcRutaExpediente`/`SgcRutaStep`) |
| **§3.2 `fields`**: campos propios del tipo (`required`, `kind`, `options`, `apiSupported`) a enviar en la creación | ⚠️ DTO listo (`SgcCrearExpedienteInput.fields`, `SgcCampoTipo`). **QA aún NO lo soporta**: `/contract-types` no devuelve `fields` y `POST /contracts` con `fields` responde `400 "Campos no admitidos: fields."` |
| `areaCode` y `contractTypeCode` **obligatorios** | ✅ ya se envían (400 si faltan) |
| Códigos: `areaCode` / `contractTypeCode` | ✅ prod (task `:9`): `COMUNICACIONES` + `AUSPICIO` (verificados `201`). ⚠️ `ALQUILER_STANDS` **no existe**; el template `STANDS_PERUMIN` apunta a **`PRUEBA_IIMP_1`**, pero ese tipo **falla la creación (`422`)** → bug del SGC. Tipos que sí crean: `PROVEEDOR, ARRENDAMIENTO, SERVICIOS, AUSPICIO` |
| `GET /contract-types` (tipos, áreas y ruta vigente) | ✅ cliente `listarTiposContrato()` |
| `GET /templates` y `GET /templates/{code}` + descarga de archivo | ✅ cliente `listarTemplates()` / `obtenerTemplate()` + `TEMPLATE_FILE_DOWNLOAD` |
| **`POST /contracts/{id}/resend`** (reabrir el trámite tras subsanar, con `Idempotency-Key`) | ✅ `subsanarContrato` ahora sube la versión **y** llama `/resend` |
| `workflow.returned` trae `data.reason` + `observations` | ✅ el inbox de webhooks lo persiste |
| Carga: máx **25 MB**/archivo; PDF, DOCX, XLSX, PNG, JPG | ✅ validado en la carga (`SGC_UPLOAD_MAX_BYTES` / `SGC_UPLOAD_ALLOWED_EXTENSIONS` en el step Legal SGC) |
| `category: "annex"` = el mismo "Adjuntos" del panel humano | ✅ ya se usa |

> La **autenticación con `Bearer sgc_<clave>` funciona** (el "401" inicial era un typo en la
> clave: `0` vs `O`). Pendiente de producto: registrar la URL real del webhook en el SGC y, para
> contratos reales, usar la **clave del SGC de producción** (hoy se apunta a QA).

## 1. Contexto y decisión

El ecosistema tiene tres sistemas:

| Sistema | Responsabilidad | Rol en esta integración |
|---|---|---|
| **ContratosStands** (este repo) | Solicitudes y reserva de stands, aprobaciones por área, facturación | **Cliente** — crea expedientes y sube documentos al SGC |
| **SGC** (Sistema de Gestión de Contratos) | Ciclo de vida jurídico del contrato: etapas, revisiones, firmas, vigencia, cierre | **Proveedor** — expone `/api/integrations/v1/*` y webhooks |
| **Sistema de Montaje** (SM) | Ejecución/SSOMA del stand | Fuera de alcance aquí |

Decisión: **no** implementamos el lado SGC en este repo. ContratosStands actúa como
sistema origen que empuja el contrato del stand al SGC y consume su estado para el
sidebar de seguimiento.

### Terminología (importante)

`docs/05-integraciones/api-sistema-montaje.md:48` rotula "SGC = ContratosStands". Esa equivalencia
**ya no aplica** para esta integración: el SGC que describe `APIS_USE_HOOKS.md` es un
sistema externo con workflow de expedientes, versionado documental y webhooks HMAC
que este repo no implementa. Pendiente corregir esa línea del doc del SM.

## 2. Alcance

**Entra:**
- Crear expediente en el SGC al aprobarse una solicitud de stand.
- Subir contrato v1 + anexos (flujo de 3 fases).
- Consultar estado/detalle para el sidebar.
- Recibir y verificar webhooks (HMAC-SHA256) cuando exista host público.
- Subsanar (reenviar versión corregida) y descargar el archivo final firmado.

**No entra:**
- Implementar endpoints `/contracts` (eso es del SGC).
- Enviar el contrato final al cliente por correo (hoy es acción manual de la UI del SGC).
- Webhooks en local sin túnel (ver §8.4).

## 3. Flujo end-to-end mapeado al dominio actual

| Paso SGC | Disparador en ContratosStands | Entidad local |
|---|---|---|
| `POST /contracts` | **Aprobacion de Asociado** - unico nivel local; Legal se delega (ver 3.1) | `Solicitud` |
| Reservar/subir/confirmar documento | **Contrato v1** = documento del **admin** (`SolicitudDocumento.userId === null`); **anexos** = documentos del **cliente** (`userId` no nulo) | `SolicitudDocumento` |
| `GET /contracts/{contractId}` | Usuario abre el sidebar del stand | `Solicitud` + correlación `SgcExpediente` |
| `workflow.returned` | El SGC devuelve → estado observado | `SgcWebhookEvento` → `SgcExpediente` |
| `workflow.approved` / `workflow.completed` + finalization `active`/`finalized` | Contrato Vigente + correo al cliente + **orden de pago automatica** (solicitud `pendiente_pago` y `Facturacion` con el plan de cuotas). El **bypass admin** genera la orden igual. Solo crea la `Facturacion` en el flujo regular; en pabellones internacionales y auspicios/stands actualiza la que nació con la reserva. No recrea una `Facturacion` dada de baja ni la de una solicitud dada de baja. Sin `finalization` (aprobación intermedia) manda el GET (29-nov) | `SgcExpediente` + `Solicitud`/`Facturacion` |
| `workflow.started` / `returned` tras aprobar / evento atrasado | Estado desde el `GET` del expediente; no se aplica ni se avisa con el aviso (29-nov) | `SgcExpediente` |
| `contract.closed` | Cierre formal | `SgcExpediente` |

### 3.1 Punto de disparo (RESUELTO): aprobacion de Asociado -> SGC

El pipeline local de solicitudes tiene un **unico nivel: Asociado** (`REVISION_AREA_ORDER` = `[asociado]`; unifica Logistica + Comunicacion, RF-14/15). **La revision Legal no es local y se delega al SGC** (es precisamente su `internal-review` "Revision legal interna"), por lo que **Asociado es la unica area local** y al aprobarla el tramite pasa al SGC.

Ese es el punto de integración. **Equivale al `workflow.started` del SGC** ("se envió el
trámite"): tras la aprobacion de **Asociado**, ContratosStands crea el expediente en el
SGC y empuja el contrato v1; el SGC corre entonces **sus propias etapas**
(`internal-review` → `approval`), que incluyen la revisión legal y la aprobación de Gerencia.

> El disparo vive en la constante `SGC_TRIGGER_REVISION_AREA`
> (`constants.ts`) = `REVISION_AREAS.ASOCIADO`. Cambiarla a `REVISION_AREAS.LEGAL`
> revierte al disparo por revisión Legal si el negocio lo pidiera.

**Compatibilidad lógico + visual (`src/lib/shared/utils/revision-areas.ts`).**
Las áreas locales se resuelven con `areasRevisionLocal(revisiones)`:
- Solicitudes **nuevas**: `[asociado]` → Legal la cubre el SGC
  (`legalDelegadaAlSgc = true`); el UI muestra el paso **"Legal (SGC)"**.
- Solicitudes **legacy**: las revisiones viejas `logistica/comunicacion` se ignoran (no migran, RF-14/15); si tienen `legal` persistida: `[asociado, legal]`
  → se sigue exigiendo/visualizando Legal local; **no** se muestra el paso SGC.
El mismo criterio se aplica al cálculo de estado (`computeEstadoSolicitud`), al gating de
`notificar`/`modificar` y a los steps de `solicitud-review`, `solicitudes-manager` y
`mis-solicitudes-manager`. El rol `legal` y su permiso se conservan por compatibilidad.

Condición exacta del disparo (todas deben cumplirse):
- `data.area === SGC_TRIGGER_REVISION_AREA` (= `asociado`)
- `data.estado === RESULTADOS_APROBACION.APROBADO`
- `revision.fuePrimeraRevision === true` (evita re-disparar al editar el comentario)
- La solicitud no tiene ya un `SgcExpediente` con `estadoEnvio = "creado"` (idempotente)
- `SGC_ENABLED=1`

Dónde se cablea (respetando `strict-boundaries`): el controller ya delega en el servicio;
la orquestación vive en `SolicitudApplicationService.revisar()` llamando al nuevo
`SgcIntegracionApplicationService.crearExpedienteDesdeSolicitud(solicitudId)`, **fuera del
request crítico** (best-effort + registro en `SgcExpediente.estadoEnvio = error` y reintento),
para que un fallo del SGC **nunca** bloquee la aprobación Legal.

> Nota: el resto de etapas del SGC (revisión jurídica, gerencia, firma) son **internas del
> SGC** y no deben mapearse a las áreas locales (`asociado/legal`). La
> re-evaluación local (`atenderReevaluacionAprobacion`) NO vuelve a crear expediente: genera
> una versión corregida sobre el mismo `documentId` (§9, subsanación).

## 4. Arquitectura (hexagonal)

Se respetan los patrones de `.opencode/reglas/api-design-patterns` y el
`strict-boundaries` (el frontend nunca importa de domain/application/infrastructure).

```
src/
├── domain/
│   ├── models/sgc.ts                      → entidades puras del dominio SGC
│   └── ports/
│       ├── sgc-client.ts                  → I SgcClient (contrato HTTP)
│       └── sgc-repository.ts              → ISgcRepository (correlación en BD)
│
├── application/sgc-integracion/
│   ├── sgc-integracion-service.ts         → orquesta casos de uso
│   ├── sgc-webhook-service.ts             → verifica firma + procesa inbox
│   └── __tests__/
│
├── infrastructure/
│   ├── external/sgc-client.ts             → adaptador fetch (Bearer + Idempotency-Key)
│   ├── external/sgc-client.mock.ts        → adaptador en memoria (Fase 0)
│   └── persistence/sgc-repository.ts      → Prisma
│
├── controllers/
│   ├── sgc.controller.ts                  → endpoints internos (createRouter)
│   └── sgc-webhook.controller.ts          → receptor público del webhook
│
├── validators/sgc.validator.ts            → Zod (request de webhook y endpoints)
│
├── lib/
│   ├── shared/utils/sgc.ts                → helpers puros (Idempotency-Key)
│   ├── shared/mappers/sgc.ts              → Solicitud/Documento →” payload SGC
│   ├── shared/constants.ts                → + sección SGC_* (ver §6)
│   ├── server/sgc-config.ts               → lectura tipada de env SGC_*
│   └── server/services.ts                 → + wiring del cliente y servicio
│
└── app/api/
    ├── integracion/sgc/webhook/route.ts   → POST (público, verificado por HMAC)
    └── sgc/[...slug]/route.ts             → GET/POST internos (createRouter)
                                              detalle | listar | reintentar | sincronizar
```

Fachada frontend: `src/lib/client/api/services/sgc.ts` (nada de `fetch` en componentes).

### Puerto `ISgcClient`

```ts
export interface ISgcClient {
  crearExpediente(req: CrearExpedienteRequestDTO, idempotencyKey: string): Promise<CrearExpedienteResponseDTO>;
  actualizarExpediente(contractId: string, req: ActualizarExpedienteRequestDTO): Promise<void>;
  consultarExpediente(contractId: string): Promise<ExpedienteDetalleDTO>;
  listarExpedientes(filtros: ListarExpedientesFiltrosDTO): Promise<PaginaExpedientesDTO>;

  reservarSubida(contractId: string, req: ReservarSubidaRequestDTO): Promise<ReservarSubidaResponseDTO>;
  transferirArchivo(uploadUrl: string, headers: Record<string, string>, binario: Uint8Array): Promise<void>;
  confirmarSubida(versionId: string): Promise<ConfirmarSubidaResponseDTO>;

  consultarDocumento(documentId: string): Promise<DocumentoDetalleDTO>;
  resolverVersion(versionId: string): Promise<VersionResueltaDTO>;
  obtenerUrlDescarga(versionId: string): Promise<UrlDescargaDTO>;
}
```

## 5. Modelo de correlación en BD

Se agregan 3 modelos (el 4º es opcional) siguiendo la convención Prisma del repo
(camelCase en código, `@@map` snake_case, PK uuid, auditoría, índices, JSDoc).

```prisma
/// Correlación 1:1 entre una solicitud de stand y su expediente en el SGC.
model SgcExpediente {
  id               String    @id @default(uuid())
  solicitudId      String    @unique @map("solicitud_id")
  code             String    @unique @db.VarChar(50)   // code de negocio (Legal)
  contractId       String?   @unique @map("contract_id") @db.VarChar(64) // UUID interno SGC
  estadoEnvio      String    @default("pendiente") @map("estado_envio") @db.VarChar(20) // pendiente|creado|error
  stage            String?   @db.VarChar(40)
  lifecycleStatus  String?   @map("lifecycle_status") @db.VarChar(20)
  version          Int?
  areaCode         String    @map("area_code") @db.VarChar(40)
  contractTypeCode String    @map("contract_type_code") @db.VarChar(40)
  lastSyncedAt     DateTime? @map("last_synced_at")
  lastError        String?   @map("last_error") @db.VarChar(500)

  solicitud        Solicitud    @relation(fields: [solicitudId], references: [id])
  documentos       SgcDocumento[]

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([estadoEnvio])
  @@index([stage])
  @@map("sgc_expediente")
}

/// Correlación de cada pieza documental empujada al SGC.
model SgcDocumento {
  id               String   @id @default(uuid())
  sgcExpedienteId  String   @map("sgc_expediente_id")
  documentId       String   @unique @map("document_id") @db.VarChar(64)
  currentVersionId String?  @map("current_version_id") @db.VarChar(64)
  category         String   @db.VarChar(20)   // contract | annex
  title            String   @db.VarChar(200)
  fileName         String   @map("file_name") @db.VarChar(255)
  checksumSha256   String?  @map("checksum_sha256") @db.VarChar(64)
  sizeBytes        Int?     @map("size_bytes")
  estado           String   @default("reservado") @db.VarChar(20) // reservado|subido|confirmado|rechazado

  sgcExpediente    SgcExpediente @relation(fields: [sgcExpedienteId], references: [id])

  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@index([sgcExpedienteId])
  @@map("sgc_documento")
}

/// Inbox de webhooks — idempotencia por eventId + bitácora de procesamiento.
model SgcWebhookEvento {
  id           String    @id @default(uuid())
  eventId      String    @unique @map("event_id") @db.VarChar(64)
  eventType    String    @map("event_type") @db.VarChar(40)
  resourceId   String?   @map("resource_id") @db.VarChar(64)
  resourceCode String?   @map("resource_code") @db.VarChar(50)
  payload      Json
  procesadoAt  DateTime? @map("procesado_at")
  error        String?   @db.VarChar(500)

  createdAt DateTime @default(now()) @map("created_at")

  @@index([eventType])
  @@index([resourceId])
  @@map("sgc_webhook_evento")
}
```

En `Solicitud` se agrega la relación inversa: `sgcExpediente SgcExpediente?`.

**Outbox (implementado):** `SgcOutbox` (`operacion`, `idempotencyKey @unique`, `payload`,
`estado`, `intentos`, `ultimoError`, `programadoAt`). `SgcOutboxApplicationService.encolar`
encola subidas de contrato/anexos y subsanaciones cuando fallan; el cron ejecuta
`despachar()` con **backoff exponencial** (base 60 s, tope 1 h, máx. 6 intentos).
`estadoEnvio=error` del expediente se reintenta además vía `sincronizarCron()`.

> Reflejar estos modelos en `docs/03-arquitectura/modelo-datos.md` (regla `lineamientos-bd`).

## 6. Constantes (`src/lib/shared/constants.ts`)

Nada de strings hardcodeados (regla `constants-first`). Nueva sección:

```ts
export const SGC_EVENT_TYPES = {
  WORKFLOW_STARTED: "workflow.started",
  WORKFLOW_ADVANCED: "workflow.advanced",
  WORKFLOW_RETURNED: "workflow.returned",
  WORKFLOW_APPROVED: "workflow.approved",
  WORKFLOW_REJECTED: "workflow.rejected",
  CONTRACT_CLOSED: "contract.closed",
} as const;

export const SGC_DOCUMENT_CATEGORIES = {
  CONTRACT: "contract",
  ANNEX: "annex",
} as const;

export const SGC_LIFECYCLE_STATUSES = {
  ACTIVE: "active",
  FINALIZED: "finalized",
  OBSERVED: "observed",
  REJECTED: "rejected",
} as const;

export const SGC_APPROVAL_MARKS = {
  ACKNOWLEDGEMENT: "acknowledgement",
  VISA: "visa",
  NORMAL_SIGNATURE: "normal-signature",
  STAMP: "stamp",
} as const;

export const SGC_FINALIZATION = { ACTIVE: "active", FINALIZED: "finalized" } as const;

export const SGC_ESTADO_ENVIO = {
  PENDIENTE: "pendiente",
  CREADO: "creado",
  ERROR: "error",
} as const;

export const SGC_API_VERSION = "2026-09-01";
export const SGC_IDEMPOTENCY_PREFIX = "stands/reserva";
export const SGC_WEBHOOK_TOLERANCE_SECONDS = 300;
```

## 7. Cliente HTTP (`sgc-client.ts`)

- **Auth**: `Authorization: Bearer ${SGC_API_KEY}` en toda llamada (excepto el `PUT` al
  `uploadUrl`, que solo lleva los headers que devuelve el SGC).
- **Idempotencia**: `Idempotency-Key: ${SGC_IDEMPOTENCY_PREFIX}/${solicitudId}` determinista.
- **Timeout**: `AbortController` con `SGC_TIMEOUT_MS`. Copiar headers de seguridad de
  otros clientes (`kbservicios-client.ts`) sin el `NODE_TLS_REJECT_UNAUTHORIZED` salvo
  que el host del SGC lo exija (confirmar).
- **Errores**: mapear `4xx/5xx` a un error tipado de dominio (`SgcApiError` con status,
  code, message); nunca strings sueltos. `422` en confirmación ≠ rechazo del expediente:
  marcar la versión como rechazada y reintentar.
- **Checksum**: SHA-256 en hex minúscula calculado localmente antes de reservar y
  reenviado en el header `x-amz-meta-checksum-sha256`.

## 8. Webhooks

### 8.1 Receptor
`POST /api/integracion/sgc/webhook` (público; agregar a `PUBLIC_API_ROUTES`). Debe correr
en **runtime Node** (usa `crypto`). Responde 2xx rápido (<10s) y procesa asíncrono.

### 8.2 Verificación de firma
```
firma_esperada = HMAC_SHA256(secreto, `${timestamp}.${cuerpo_exacto}`)
```
- Comparar con `timingSafeEqual` (nunca `===`).
- Rechazar si `|now - timestamp| > SGC_WEBHOOK_TOLERANCE_SECONDS`.
- Leer el cuerpo **crudo** (no re-serializar el JSON) para que el HMAC cuadre.

### 8.3 Idempotencia
Antes de procesar, insertar en `SgcWebhookEvento` por `eventId` único; si ya existe,
responder 2xx y salir.

### 8.4 Local vs producción
El SGC **no entrega a localhost/IP privada**. Mientras no exista host HTTPS público:
- **Fase intermedia**: polling con `GET /contracts/{contractId}` (botón de refresco en el
  sidebar) + **cron de reconciliación** (header `x-cron-secret`). Desde el 30-nov-2026 lo
  dispara **EventBridge Scheduler cada 10 min** (`terraform/modules/cron_sgc_reconciliar`) con
  `POST /api/cron/sgc-reconciliar/programado`, que responde 202 y reconcilia después de responder
  (la API destination corta a los 5 s). Antes lo disparaba `.github/workflows/sgc-reconciliar.yml`,
  cuyo `schedule` de GitHub corría en la práctica cada 7–9 h; ese workflow queda solo manual
  (`POST /api/cron/sgc-reconciliar`, síncrono). Ese cron refresca/reintenta expedientes en
  `estadoEnvio = error` **y despacha el outbox** (contrato/anexos/subsanación) con backoff.
  Alarma `iimp-ctrst-prod-cron-sgc-reconciliar-fallos` (SNS de alarmas) si no logra invocar la app.
- **Pruebas reales**: túnel (ngrok) y registrar la URL temporal al equipo del SGC.

## 9. Frontend

- Fachada tipada en `src/lib/client/api/services/sgc.ts`, consumida por un hook
  (`src/hooks/useSgcExpediente.ts`) y el sidebar de seguimiento.
- El sidebar pinta directo `steps` (stepper: `completed|current|pending`) y `history`
  (timeline ya redactada). `totalMinorUnits` se divide entre 100 (usar servicio
  utilitario de formato, regla `utility-services`).

## 10. Configuración (`env`)

Agregar a `.env.example` y a los ambientes de despliegue:

```
SGC_API_URL=https://gestion-contratos.sistemasiimp.org.pe/api/integrations/v1   # base del SGC (confirmada)
SGC_API_KEY=            # Bearer sgc_<clave>  (actor con rol contract-manager)
SGC_AREA_CODE=          # p.ej. EVENTOS   (lo define el SGC)
SGC_CONTRACT_TYPE_CODE= # p.ej. AUSPICIO  (lo define el SGC)
SGC_WEBHOOK_SECRET=     # secreto HMAC (solo cuando haya webhooks)
SGC_ENABLED=0           # 1 = integración activa
SGC_MODE=mock           # mock | real
SGC_TIMEOUT_MS=10000
```

## 11. Plan por fases

| Fase | Entregable | Verificación |
|---|---|---|
| **0** | Env + constantes SGC + DTOs + puerto + adaptador mock | `tsc --noEmit`, `eslint`, tests de contrato |
| **1** | Crear expediente al aprobar solicitud + correlación + idempotencia | test servicio con fake client/repo; reintento no duplica |
| **2** | Subida 3 fases (contrato + anexos) con checksum | test reserva→transfer→confirm; caso `rejected` |
| **3** | `GET` detalle + endpoint interno + fachada + sidebar | test mapper/view-model; verificación en navegador |
| **4** | Webhooks (receptor, HMAC, inbox, procesamiento) + reconciliación | tests de firma (válida/expirada/falsa) e idempotencia |
| **5** | Subsanación (mismo `documentId`) + descarga del firmado | test flujo returned→reenvío→approved→download |
| **6** | Docs (`docs/04-api/openapi.yaml`, `docs/03-arquitectura/modelo-datos.md`, este doc), seguridad, pre-merge | checklist `pre-merge` |

Cada fase sigue `code-production-process` + `test-driven-development` y cierra con
`verification-before-completion`.

## 12. Riesgos

| Riesgo | Mitigación |
|---|---|
| Terminología SGC confusa entre docs | Corregir `api-sistema-montaje.md:48` |
| Webhooks no alcanzan local | Polling + túnel; diseñar desacoplado del webhook |
| `areaCode`/`contractTypeCode` inexistentes | Bloqueante de Fase 1 (pedir al SGC) |
| Reintentos duplican expedientes | `Idempotency-Key` determinista + índice único |
| Firma mal verificada | Cuerpo crudo + `timingSafeEqual` + tolerancia (tests) |

## 13. Decisiones abiertas (bloqueos)

1. ~~**Punto de disparo**~~ — **RESUELTO**: aprobacion de **Asociado** (nivel local, RF-14/15); la revisión **Legal** se delega al SGC (§3.1).
2. **`areaCode` / `contractTypeCode`** reales para "separación de stands" (los define el SGC).
3. **Datos para el expediente**: `counterpartyLegalName` se toma hoy de `GessStand.empresa`
   (fallback `standCode`). **Pendiente**: `counterpartyTaxIdentifier` va vacío — hay que
   definirlo (¿`Reserva.datosFacturacion` no está ligado a `Solicitud` hoy?). `currency`/
   `totalMinorUnits` (¿`Facturacion`?) quedan para cuando se empujen documentos (Fase 2).
4. **`code` de negocio**: ¿usar el código de stand/solicitud existente o un correlativo
   nuevo `STAND-<año>-<seq>`?
5. ~~**Documentos a empujar**~~ — **RESUELTO** (fuente en `docs/00-inicio/flujos.md` §1.2 y
   `docs/01-funcional/02-solicitudes-y-aprobaciones.md` §4/§7): **contrato v1 = documento del
   admin** (`SolicitudDocumento.userId === null`) y **anexos = documentos del cliente**.
   Implementado en `subirContratoDeSolicitud` / `subirAnexosDeSolicitud` (endpoints
   `POST /api/sgc/subir-contrato` y `/api/sgc/subir-anexos`) y en el panel SGC.
6. **Credencial** `sgc_<clave>`. Host ya confirmado y probado:
   `https://gestion-contratos.sistemasiimp.org.pe/api/integrations/v1` (Next.js + Auth.js
   detrás de CloudFront). La API responde **401 `{"error":"No autorizado."}`** sin clave
   válida, por lo que la credencial es imprescindible. Mientras no exista: `SGC_MODE=mock`.

## Anexo A. Flujo completo (happy path)

Prueba automatizada equivalente:
`src/application/sgc-integracion/__tests__/sgc-flujo-completo.test.ts` (usa el adaptador
real `SgcClientMock` + repositorios en memoria y recorre los 10 pasos de abajo).

### A.1 Secuencia end-to-end

```mermaid
sequenceDiagram
    autonumber
    actor Area as Áreas (Log/Com/Legal)
    participant UI as Dashboard ContratosStands
    participant API as API ContratosStands
    participant Svc as SgcIntegracionService
    participant DB as sgc_expediente / sgc_documento
    participant SGC as SGC (/api/integrations/v1)
    participant WH as /api/integracion/sgc/webhook

    Area->>UI: Aprueba revision (Asociado; Legal se delega al SGC)
    UI->>API: POST /api/solicitudes/revisar (area=asociado, aprobado)
    API->>Svc: crearExpedienteDesdeSolicitud(solicitudId)
    Svc->>DB: busca correlación (idempotencia)
    Svc->>SGC: POST /contracts (Idempotency-Key: stands/reserva/{id})
    SGC-->>Svc: { contractId, status: created }
    Svc->>DB: guarda contractId (estadoEnvio=creado)
    API-->>UI: revisión OK (SGC best-effort, no bloquea)

    Svc->>SGC: POST /contracts/{contractId}/documents (reservar + checksum SHA-256)
    SGC-->>Svc: { uploadUrl, documentId, versionId }
    Svc->>SGC: PUT uploadUrl (binario + headers del SGC)
    Svc->>SGC: POST /document-versions/{versionId}/complete
    SGC-->>Svc: { outcome: accepted }
    Svc->>DB: guarda documentId / currentVersionId

    UI->>API: GET /api/sgc/detalle?solicitudId
    API->>SGC: GET /contracts/{contractId}
    SGC-->>API: stepper (steps) + history + documents
    API-->>UI: detalle para el sidebar

    SGC->>WH: POST webhook workflow.advanced (x-sgc-signature)
    WH->>WH: verifica HMAC (timing-safe) + inbox idempotente
    WH->>DB: stage = approval
    SGC->>WH: POST webhook workflow.approved (finalization=active)
    WH->>DB: lifecycleStatus = active

    UI->>API: GET /api/sgc/descarga?solicitudId (clic)
    API->>SGC: GET /document-versions/{versionId}/download
    SGC-->>API: { url permanente, expiresInSeconds: null }
    API->>SGC: GET url → 307 → S3 (60 s)
    API-->>UI: PDF (el enlace nunca llega al navegador)
    SGC->>WH: POST webhook contract.closed
    WH->>DB: lifecycleStatus = finalized
```

### A.2 Estados y decisiones

```mermaid
flowchart TD
    A[Solicitud creada: revision local Asociado] --> B{Asociado aprueba?}
    B -- No --> B1[Rechazo / re-evaluación local - sin SGC]
    B -- Sí --> C[Delegar al SGC: crear expediente + contrato v1]
    C --> D[Carga 3 fases: reservar → PUT → confirmar]
    D --> E[El SGC ejecuta su workflow: internal-review Legal → approval Gerencia]
    E --> F{Evento del SGC}
    F -- workflow.returned --> G[Subsanar: nueva versión, mismo documentId]
    G --> E
    F -- workflow.approved active --> H[Contrato VIGENTE]
    F -- workflow.rejected --> I[Cierre: RECHAZADO]
    H --> J[GET /sgc/descarga → contrato firmado]
    J --> K[contract.closed → FINALIZED]
    E -. sin webhook público (local) .-> P[Fallback: GET detalle / POST /sgc/sincronizar]
```

## Actualización guía v4 (2026-09-25)

- **§3 counterpartyEmail es obligatorio**: el mapper ahora lo envía (correo del cliente de la
  solicitud). Al terminar el trámite, el SGC **envía automáticamente** la copia final firmada a
  ese correo (una vez por expediente). Si la solicitud no tiene email, la creación responderá 400.
- **§8.2 el rechazo es subsanable** con el **mismo flujo** de §8 + §8.1 (subir versión corregida
  con la **misma documentId** + POST /contracts/{id}/resend): se crea una **ronda nueva** que
  recorre otra vez la ruta congelada. **No hay endpoint nuevo** → implementado en
  SgcIntegracionApplicationService.reenviarCorreccionAlSgc.
- **Rondas auditables**: tabla sgc_subsanacion (ronda, motivo, declaradoPor/At, estado,
  reenviadoPor/At, documentId/versionId) → **N rechazos trazables**.
- **Stepper**: steps[].status puede venir "rejected" → agregado a SGC_STEP_STATUSES.
- **Regla de reenvío**: exige al menos **una versión nueva** del documento principal; si se envía
  el mismo contenido responde 422 ("Carga una versión nueva…"). El historial de la ronda
  rechazada se conserva.
- **Modo de subsanación (flujo del cliente)**: `POST /sgc/subsanacion-motivo` acepta `modo`
  (`nuevo_contrato` | `mismo_contrato`). Con `nuevo_contrato` la ventana del cliente en
  "Mis solicitudes" permanece **cerrada** hasta que el admin adjunte el contrato corregido
  (contrato del admin posterior al último firmado por el cliente); con `mismo_contrato` el
  cliente puede volver a firmar el vigente de inmediato. Se persiste en
  `sgc_expediente.subsanacion_modo` y en la ronda (`sgc_subsanacion.modo`) y se limpia al
  reenviar al SGC.

## Actualización guía v5 y correcciones (2026-10-16)

- **Guía v5** (`APIS_USE_HOOKS (5).md` + `API_HOOK_SCENARIOS (1).md`):
  - `code` del expediente ahora se construye `STAND-<standCode normalizado>-<solicitudId8>`
    (3–40 chars, **único global**; si el SGC responde 409 por código duplicado se reintenta una vez
    con sufijo y se persiste el código final). Registros locales con formato viejo se regeneran
    al re-sincronizar.
  - `fields.input_demo` (campo obligatorio del tipo, short-text) se completa con el **número de
    stand** de la solicitud.
  - **Idempotency-Key en todos los POST de negocio** derivada del payload: creación
    `stands/reserva/<solicitudId>/<hash16>`, documentos `stands/documento/<contractId>/<hash16>`,
    complete `stands/documento/<versionId>/complete`. Un reintento idéntico reusa la clave; un
    payload distinto (p. ej. anexos con contenido distinto) genera clave nueva → evita el 409
    "clave usada con otro contenido".
- **Webhooks**: dedup adicional por header **`x-sgc-delivery`** (columna `delivery_id` en
  `sgc_webhook_evento`, migración `20261015120000_add_sgc_webhook_delivery`): un mismo delivery
  reenviado por el SGC no se procesa dos veces (independiente del `eventId`).
- **Pase a `pendiente_pago`**: cuando el SGC aprueba el trámite (lifecycle **`active`** o
  **`finalized`**) la solicitud pasa a `pendiente_pago` con su orden y facturación automáticamente,
  por tres vías idempotentes: webhook `workflow.approved`, sincronización al consultar el detalle
  (sync on-read) y cron de reconciliación. El botón **Bypass admin** se mantiene intacto
  (aprobación manual sin esperar al SGC; con bypass el sync/cron no revierten nada).
- **Envío automático al aprobar Asociado**: `solicitudes-service.revisar()` llama a
  `SgcIntegracionApplicationService.enviarExpedienteAlSgc` (expediente + contrato + anexos +
  resend a revisión) en best-effort: si el SGC falla no rompe la aprobación y el cron
  (`reintentarErrores`) reintenta; el botón manual "Enviar al SGC para revisión" sigue operativo
  y no duplica (dedup por título).
- **Corrección por rechazo (2 opciones del admin)**: en "Contrato corregido (v1)" el admin puede
  **"Resubir contrato generado (plantilla)"** (regenera con `POST /api/contratos/generar` usando el
  plan persistido; `cuotas` ahora es opcional) o **"Subir PDF personalizado"**. El contrato
  regenerado se marca **`solicitud_documento.origen = generado`** y refresca su fecha (cuenta como
  corrección posterior al último firmado); el PDF subido queda sin marca (personalizado/legacy).
  Migración `20261016194653_add_solicitud_documento_origen`.
- **Firma del cliente según origen**: en el modal "Subir contrato firmado" (Mis solicitudes), si el
  contrato corregido más reciente es **generado** el cliente puede **"Firmar digitalmente"** (firma
  del perfil; el servidor regenera de la plantilla y estampa la firma) o descargar y subir su
  firmado; si es **personalizado** solo descarga y adjunta. En modo `nuevo_contrato` el reenvío
  exige un **firmado posterior al contrato corregido** del admin
  (`hayFirmadoPosteriorAlContratoCorregido`).

## Actualización 22-oct-2026: solo documentos vigentes

- `solicitud_documento.estado` (`ESTADOS_DOCUMENTO_SOLICITUD`: `activo` | `observado` |
  `reemplazado` | `baja`): el SGC envía **solo versiones vigentes** (estado vacío/legacy o
  `activo`); las observadas/reemplazadas quedan como historial y no se envían.
- `seleccionarContrato` (prioridad): 1) último `contrato_firmado` **vigente** del cliente,
  2) último contrato **vigente** del admin (`userId` null), 3) columna legacy `documentos`.
- Anexos (`subirAnexosDeSolicitud`): solo documentos vigentes del cliente.
- Nuevo flujo de **observación de documentos** (revisor Asociado): el cliente subsana y
  reenvía con `POST /api/solicitudes/reenviar-observacion`; el reenvío exige reemplazo de
  todos los observados y, si aplica, `contrato_firmado` vigente **posterior** al contrato
  vigente del administrador.
- Contratos: la plantilla se genera **al enviar** la reserva; la regeneración requiere que el
  revisor habilite la firma (`POST /api/solicitudes/habilitar-contrato`). En rechazo del SGC
  sigue vigente el panel "Resubir contrato generado (plantilla)" / "Subir PDF personalizado".

## Cutover a SGC producción (22-oct-2026)

- `SGC_API_URL=https://gestion-contratos.sistemasiimp.org.pe/api/integrations/v1`
  (QA: `https://qa-gestion-contratos.sistemasiimp.org.pe/api/integrations/v1`).
- Credenciales en **Secrets Manager** e inyectadas al task como `SGC_API_KEY` /
  `SGC_WEBHOOK_SECRET`: `iimp-ctrst-prod-sgc-api-key` (Bearer `sgc_…`) y
  `iimp-ctrst-prod-sgc-webhook-secret` (`whsec_…`).
- `SGC_AREA_CODE=EVENTOS`; `SGC_CONTRACT_TYPE_CODE=AUSPICIO`. El catálogo de producción es
  `PROVEEDOR`, `ARRENDAMIENTO`, `SERVICIOS`, `AUSPICIO`, `RECLUTAMIENTO_DE_AUSPICIADORES` —
  **no existe `EVENTOS` como tipo de contrato**.
- Verificado end-to-end desde el contenedor de prod: `GET /contract-types` → **200**.
- **Webhooks prod configurados y activos** hacia `https://ecommerce.sistemasiimp.org.pe/sgc`
  (dedupe por `x-sgc-delivery`); verificado con eventos reales.
- ECS: task definition `:16` (memoria 2048 MB para evitar OOM de arranque en deploys).

## Actualización 3-nov-2026: subsanación ejecutada por el cliente

- **Observaciones por documento (campos OPCIONALES)**: el webhook puede traer
  `data.observations[]` y el detalle `documents[].status/observations[]` (ver
  [propuesta-observaciones-por-documento-sgc.md](./propuesta-observaciones-por-documento-sgc.md)).
  Si no vienen, el flujo sigue igual (compatibilidad con versiones previas). Cuando vienen, se
  persisten en `sgc_expediente.observaciones` y se mapean `documentId` → `sgc_documento` →
  documento local para mostrarle al cliente exactamente qué corregir.
- **El cliente ejecuta el reenvío al SGC**: en `Mis solicitudes`, el botón **"Reenviar al SGC"**
  (nunca automático) valida la corrección mínima, sube los **anexos corregidos versionados** +
  el **contrato firmado** (nueva versión) y ejecuta `POST /contracts/{id}/resend` en el servidor
  (el cliente no tiene acceso a `/api/sgc`).
- **Regenerar contrato**: solo **Asociado + Admin** (Legal ya no regenera). En la devolución,
  el panel ofrece "Regenerar y enviar contrato"; tras regenerar queda **"esperando firma del
  cliente"** y se oculta hasta que firme o el SGC vuelva a observar. Si el Asociado no regenera,
  el cliente solo corrige documentos.
- **Notificaciones**: cuando el SGC devuelve/rechaza (con `requiresDocumentChange !== false`) se
  envía **alerta en campana + correo** al cliente (plantilla `documentos-observados`) con el
  motivo real y los documentos observados. Se dispara por **webhook** y como **respaldo por el
  sync/cron** (idempotente por transición/motivo nuevo; best-effort).

## Actualización 4-nov-2026: subsanación por documento y reenvío idempotente

### Observaciones por documento
- El webhook `workflow.returned` y el detalle del expediente traen `observations[]` por
  documento. Se persisten en `sgc_expediente.observaciones` y se mapean
  `documentId` → `sgc_documento` → documento local.
- En **Mis solicitudes** el cliente ve el documento observado con su mensaje y puede
  **Reemplazarlo**. El reemplazo deja el documento nuevo `activo` y el anterior
  `reemplazado`; la observación del SGC sigue `open` hasta que Legal la revise.
- Antes de reenviar se valida que **cada observación abierta** tenga una corrección
  posterior (anexo activo nuevo o contrato firmado). La UI deshabilita el botón y el
  servidor responde `409` si falta.
- Tras el reemplazo la UI muestra **"Corrección registrada"**. Si ya se solicitó la
  revisión, muestra **"Revisión solicitada"** y deshabilita el botón hasta que llegue
  una nueva observación.

### Registro del reenvío
- El reenvío ejecuta `POST /contracts/{contractId}/resend` en el servidor; el cliente
  nunca llama a la API del SGC.
- Si el SGC responde `422 "El expediente ya tiene un flujo activo"`, se trata como
  **éxito idempotente** (el reenvío ya se había hecho).
- Se registra una fila en `sgc_subsanacion` (ronda y `reenviado_at`) aunque la
  corrección la haya iniciado el cliente. El DTO expone
  `sgcSubsanacionReenviadaAt` para reflejar el estado en la UI.

### URLs de subida (presignadas)
- La URL de subida del SGC expira en **300 segundos**. Reintentar con la misma
  `Idempotency-Key` recupera el mismo ticket y puede fallar con
  `403 AccessDenied - Request has expired`.
- El cliente renueva el ticket con un sufijo de idempotencia
  (`retry/<timestamp>`) y el **mismo `documentId`**, sube el binario y confirma; así
  no duplica la pieza documental.
- El mensaje de error de almacenamiento incluye el detalle devuelto por el proveedor
  para diagnóstico.

### Referencias
- [propuesta-observaciones-por-documento-sgc.md](./propuesta-observaciones-por-documento-sgc.md)
- [integracion-factura-401-sie.md](./integracion-factura-401-sie.md) (401 de SIE resuelto)

## Actualización 6-nov-2026: guía v7 — una observación = un archivo

- Antes de reenviar se cuentan las observaciones abiertas. Cada una exige **un archivo**:
  - con `documentId` → una versión nueva de ese documento;
  - con `documentId: null` / `requiresNewDocument: true` → un archivo nuevo.
- La UI muestra **“te piden N, llevas M”** y bloquea el reenvío hasta cubrir todas.
  El servidor valida lo mismo y responde `409` con el detalle de faltantes.
- Si el SGC responde `422 "Todavía falta: …"`, se muestra un mensaje guiado con el
  detalle, no el error crudo.
- `missingDocuments[]` del detalle se incorpora al listado de faltantes (como
  observaciones nuevas) y `resolvedAt` se persiste cuando el SGC lo informa.
- Reenvío: si la observación es solo de anexos, **no se sube una versión nueva del
  contrato**; si la observación es del contrato, sí. `observationCount` se deriva del
  número de observaciones abiertas.
- Pendiente de una siguiente fase: recordatorios automáticos hasta que el cliente
  subsane (requiere definir cadencia y canales).
- El sync/cron también detecta **observaciones sueltas** (`documents[].observations[]`)
  aunque el lifecycle no cambie; las guarda y notifica al cliente sin forzar el estado local.
- La alerta de campana incluye el detalle de los documentos observados; el correo mantiene
  la lista completa y el motivo.

## Actualización v8 (6-nov-2026): no subir durante la revisión

- Mientras el expediente está en revisión (después de `/resend` y hasta `workflow.returned`/
  `workflow.rejected`), el SGC responde `409` al reservar subida:
  "La revisión est? en curso: espere a que el expediente se devuelva para corregir o subir archivos."
- No se reintenta: la UI solo permite subir en borrador, devuelto o rechazado; el outbox marca
  el intento como no reintentable y espera la devolución.

## Actualización local 12-nov-2026: vínculo explícito archivo ↔ observación SGC

Objetivo: corregir anexos arbitrarios y múltiples documentos sin inferir por fecha o por
`requisito` (que las observaciones del SGC no siempre incluyen).

- `solicitud_documento` guarda `sgc_observation_id`, `sgc_document_id` y `sgc_title`.
  - `sgc_observation_id`: observación exacta que ese archivo corrige.
  - `sgc_document_id`: pieza del SGC que se versiona; `null` = archivo nuevo requerido.
  - `sgc_title`: título exacto informado por el SGC cuando no existe una fila de
    `ANEXOS_REQUERIDOS`.
- `POST /api/solicitudes/upload-doc` acepta esos campos; el modal del cliente permite
  seleccionar **varios archivos** y conserva los metadatos de la observación para cada uno.
- `estadoCorreccionSgc` prioriza el vínculo por `observation_id`/`document_id`. Si hay
  archivos nuevos con vínculo, un anexo cualquiera posterior ya no cubre una observación
  arbitraria por el solo hecho de ser más nuevo. Se mantiene compatibilidad con correcciones
  previas sin metadatos (matching por requisito/nombre/título).
- `subirAnexosDeSolicitud` usa `sgc_document_id` para versionar la pieza correcta, usa el
  título exacto de la observación y ordena las correcciones más recientes primero; una
  versión anterior no consume el `documentId` de la corrección.
- `sgc_expediente` guarda `contrato_regenerado_observation_id` / `contrato_regenerado_at` para
  no regenerar dos veces la misma observación de contrato y limpiar la marca cuando el
  expediente deja de estar devuelto.
- Migración local: `prisma/migrations/20261111210000_add_sgc_observation_links`.
  **Pendiente aplicarla en cada ambiente**; no se aplicó a producción en esta sesión.

### Límites conocidos de esta fase

- La API del SGC sigue siendo la autoridad: una observación solo queda resuelta cuando el
  SGC la marca `resolved` o acepta el reenvío. La UI muestra “corrección registrada” vs
  “corrección enviada al SGC”, pero no inventa una resolución local.
- `SolicitudesApplicationService.detalle` hace sync-on-read con TTL de 2 minutos para casos
  `observed`/`rejected`; así el detalle del cliente no depende de que un admin abra el panel.
  Tras un reenvío exitoso también se refresca el expediente contra el SGC (best-effort).
- El vínculo se guarda al subir el archivo. Documentos históricos sin
  `sgc_observation_id`/`sgc_document_id` siguen usando el matching legacy.
- Si una misma observación requiere más de un archivo, el modelo actual sigue la regla v7
  “una observación = un archivo”; no se inventó una relación N:M sin acuerdo con el SGC.

## Actualización 13-nov-2026: corrección excepcional sin el cliente

- Se documentó el procedimiento para que un operador autorizado actualice documentos
  observados y reenvíe al SGC sin esperar a que el cliente ingrese.
- Solo aplica en casos extremos/urgentes, con autorización y auditoría.
- **No** aplica a expedientes `active` (vigente), `finalized` (cerrado), `archived` o
  `closed`, ni a documentos con aprobación final.
- Observación individual: versión nueva por `documentId`, sin `observationId` suelto.
- Grupo v11: `observationId` + `pieceId`; sin `pieces[]` no se puede adivinar la pieza.
- Archivos deben quedar como documentos del cliente (`user_id` no nulo) para enviarse
  como anexos; el contrato observado requiere firma válida del cliente.
- Procedimiento completo:
  [`docs/06-operacion/procedimiento-correccion-excepcional-sgc.md`](../06-operacion/procedimiento-correccion-excepcional-sgc.md).

## Actualización 18-nov-2026: código de contrato por flujo

- `areaCode` se mantiene desde `SGC_AREA_CODE`; en producción es `EVENTOS`.
- Solicitudes regulares: se mantiene `contractTypeCode` configurado en
  `SGC_CONTRACT_TYPE_CODE` (producción: `AUSPICIO`).
- Solicitudes creadas desde `/dashboard/reservar-empresa` (`tipo = reserva_empresa`):
  se envía `contractTypeCode = PABELLONES_INTERNACIONALES`.
- El tipo efectivo se usa tanto en `POST /contracts` como al consultar los `fields`
  obligatorios en `GET /contract-types`.
- El código queda persistido en `sgc_expediente.area_code` y
  `sgc_expediente.contract_type_code` para auditoría.
- Las claves de API, Idempotency-Key y webhooks no cambian.
## Actualización 23-nov-2026: robustez sin webhooks, avisos y bitácora de reenvíos

Contexto: desde el 12-nov no llegó ningún webhook del SGC a `sgc_webhook_evento`, y el
estado local dependía solo del cron y del sync al abrir la bandeja. La revisión de los 44
expedientes abiertos en prod dejó estas correcciones (guía v11 sin cambios; la copia en
`PABELLONES EXTERNOS` es idéntica):

- **Cron de reconciliación** (`reconciliar`): un error también actualiza `lastSyncedAt`
  (antes los expedientes con 404 quedaban siempre primeros y agotaban los 40 s de cada
  corrida); los expedientes en curso van primero y los terminales (`active`/`finalized`)
  solo se consultan si llevan más de 24 h sin sincronizar
  (`SGC_RECONCILIAR_TERMINALES_CADA_MS`, helper `ordenarParaReconciliar`).
- **Avisos de devolución** (`debeNotificarDevolucionSgc`): se avisa al entrar en devolución
  o cuando aparecen observaciones abiertas nuevas por `observationId`. Antes se comparaba
  `observations[0].message` con `devolucionMotivo` (el `reason` del webhook), que nunca
  coinciden: cada sync reenviaba campana + correo (hasta 729 alertas a un mismo usuario).
- **Reemplazo de documentos**: un anexo sin requisito ("Otros documentos") ya no deja
  como reemplazados a los demás, y `marcarDocumentosReemplazados` nunca toca archivos
  vinculados al SGC (`sgc_observation_id`/`sgc_document_id`/`sgc_title`/`sgc_piece_id`).
  Caso ULMA: subir un anexo suelto había marcado como reemplazadas las 3 piezas del grupo.
- **Reenvío sin observaciones abiertas o rechazo** (§8, §8.2, escenarios E/F): exige y
  sube una versión nueva del contrato. Se usan las observaciones frescas del SGC (no la
  copia local con observaciones resueltas). Antes de subir anexos se compara el checksum
  del contrato a enviar con la última versión subida: si es el mismo, se avisa al cliente
  que debe firmar de nuevo, sin dejar versiones sueltas en el SGC (caso COMISUB). Un 422
  "versión nueva" del SGC se traduce a un mensaje claro.
- **Webhooks**: el receptor registra en consola y en `error_log` cada rechazo de firma con
  su motivo (`sin_secreto`, `sin_header`, `header_invalido`, `fuera_de_ventana`,
  `firma_no_coincide`), los payload inválidos y los errores de procesamiento; y en consola
  cada recepción válida. Prefijo de búsqueda: `[sgc-webhook]`.
- **Bitácora de reenvíos** (`sgc_subsanacion_intento`): cada "Solicitar nueva revisión"
  del cliente (`reenviarObservacion`) y del admin (`POST /api/sgc/reenviar`) registra el
  resultado (`exito`/`validacion`/`error_sgc`/`error`), el código HTTP, el mensaje, el
  estado del expediente, archivos requeridos/cubiertos, faltantes y observaciones abiertas.

Consulta de diagnóstico:

```sql
select i.created_at, i.origen, i.actor, i.resultado, i.http_status, i.mensaje,
       i.sgc_lifecycle, i.requeridos, i.cubiertos, i.detalle
from sgc_subsanacion_intento i
where i.solicitud_id = '<solicitud>'
order by i.created_at desc;
```

## Actualización 24-nov-2026: la subsanación solo envía lo observado

- `reenviarCorreccionAlSgc` llama `subirAnexosDeSolicitud(solicitudId, { soloObservado: true })`.
  En una subsanación solo se suben: las piezas de grupos con observación abierta, las
  versiones de documentos con observación abierta (por vínculo, por `documentId` o por
  requisito/título) y los faltantes abiertos. Los demás anexos no se envían: si falta algo,
  el SGC lo observa en la ronda siguiente.
- El envío inicial (`enviarExpedienteAlSgc`), el outbox y `POST /api/sgc/subir-anexos`
  mantienen la carga completa.
- Motivo (caso ULMA): el SGC solo tenía el contrato (los anexos nunca se enviaron en la
  recuperación del 18-nov) y el reenvío habría subido también los 3 anexos originales y una
  foto suelta además de las 3 piezas observadas.
- ULMA se envió con un script controlado (contrato firmado v3 + 3 piezas del grupo
  `e3e837cb`, luego `/resend` una sola vez); quedó en `legal-review` con el grupo resuelto.

## Actualización 24-nov-2026: devolución sin observaciones

- Caso ESAN (y COMISUB/BOART): el SGC devolvió con cambio documental pero sin `observations[]`
  abiertas. Por la guía (§8/§8.2, escenarios E/F) exige una versión nueva del contrato antes de
  `/resend`; el cliente veía "La observación fue subsanada" y no tenía botón para volver a firmar.
- `observacionesDesdeDetalle` agrega una observación del contrato con id local
  `devolucion-sin-obs-v<versión>` (`SGC_OBSERVACION_IMPLICITA_PREFIX`) y la fecha de la
  devolución, salvo que la devolución tenga `requiresDocumentChange: false`. Activa el flujo de
  contrato observado (regenerar, firmar, reenviar). Ver la bitácora de operación §9.

## Actualización 29-nov-2026: comentario completo, webhooks atrasados y alineación con el SGC

Fuente: repo oficial del SGC (`iimp-projects/sistema-gestion-contratos`, `docs/APIS_USE_HOOKS.md` del 25-nov;
la copia v11 descargada no trae `lastReturn` ni el envío automático). Detalle y casos en la bitácora de
operación §10–§11 y en `docs/01-funcional/30-sgc-observaciones-30-pruebas-qa.md`.

- **Motivo del revisor:** `lastReturn.reason` del GET (completo) mientras la devolución siga abierta; si no,
  `history[]` (recortado a 240). `devolucion_motivo` pasa a `TEXT`, máximo 4.000 caracteres con corte por palabra.
  El GET **no** trae el motivo de un rechazo: solo llega por webhook (pedido al SGC).
- **Devolución o rechazo sin observaciones:** webhook y sincronización crean la misma observación implícita del contrato.
- **Webhooks atrasados** (runbook §10.5): `advanced`/`returned`/`rejected` con más de 10 min de atraso se
  reconcilian con el GET; no se aplica su `data` ni se avisa al cliente con ella. Motivo: el 25-nov el SGC entregó
  215 avisos con hasta 13 días de atraso.
- **Subsanación:** sigue enviando solo lo observado (por `documentId`, `observationId`+`pieceId` y faltantes). Si
  la devolución solo marca el contrato, también va lo que el cliente subió después de la devolución.
- **Primer envío:** anexos antes que el contrato (envío automático del primer trámite, guía §3, 18-nov).
- **Regla de `/resend` del SGC** (verificada en su código): exige versión nueva del contrato salvo que la
  devolución pida solo adjuntos (`requiredDocuments = annexes`); con adjuntos marcados exige versión nueva sobre
  cada `documentId` y tantos adjuntos nuevos como archivos pedidos; con grupos, todas las piezas aceptadas.

## Actualización 4-dic-2026: descarga del contrato firmado

**Problema.** Hasta el 2-dic, `GET /document-versions/{versionId}/download` devolvía una URL prefirmada de S3
que vencía a los **60 s**. Mis solicitudes y Facturación pedían esa URL al abrir el detalle y la dejaban en el
botón. Un clic pasado ese minuto terminaba en S3 con `AccessDenied / Request has expired`. El panel SGC del staff
la pedía al hacer clic, pero abría la pestaña con `window.open` después de esperar la respuesta, y algunos
navegadores lo bloqueaban.

**Cambio del SGC (3-dic-2026, guía §9.1).** El enlace pasa a ser permanente (`{APP}/api/descargas/{token}`,
`permanent: true`, `expiresInSeconds: null`). Al hacer clic, el SGC responde 307 hacia un S3 de 60 s. Verificado en
prod el 4-dic con 3 expedientes. El enlace funciona sin sesión y cada clic queda auditado a nombre de nuestra integración.

**Cambio nuestro.** El navegador ya no recibe el enlace del SGC. Nuestro servidor lo pide en el momento del clic y
entrega el PDF:

| Pantalla | Ruta propia | Acceso |
|---|---|---|
| Mis solicitudes (detalle) | `GET /api/solicitudes/contrato-sgc?id=` | titular o staff de solicitudes + bandeja |
| Panel SGC (Solicitudes) | `GET /api/sgc/descarga?solicitudId=` | staff SGC (`API_SGC_PERMISOS`) |
| Facturación (expediente) | `GET /api/facturacion/contrato-firmado?solicitudId=` | `facturacion:view` |

- `SgcIntegracionApplicationService.abrirContratoFirmado` consulta el expediente y exige el trámite aprobado
  (`active`/`finalized`). Manda el estado que informa el SGC y, si no lo informa, el de la BD. Después pide el
  enlace y descarga la versión vigente del contrato.
- `SgcClient.descargarArchivo` sigue las redirecciones a mano (máximo 3). Solo acepta HTTPS hacia el host de
  `SGC_API_URL` o `*.amazonaws.com`, no envía la clave y no escribe la URL en los errores.
- La respuesta es `application/pdf` en streaming, `inline` con el nombre del SGC y
  `Cache-Control: private, no-store`. Si el SGC o S3 fallan, responde 502 con un mensaje claro y la causa queda
  en el log `[SGC] contrato firmado`.
- Mis solicitudes y Facturación ya no llaman al SGC al abrir el detalle. El botón aparece según el estado
  guardado en la BD (`contratoFirmadoDisponible` en Facturación).
- No había enlaces guardados en la BD ni en correos, así que no hubo nada que migrar.
