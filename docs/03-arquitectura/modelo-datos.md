# Modelo de Datos — ContratosStands

> **Estado:** v0.5 — incluye modelos GessStand, Role/UserRole del Portal del Cliente
> (`empresa`, `user_role` con vínculos a servicio-persona), plan de pagos (`facturacion`)
> y la integración SGC. Motor confirmado: PostgreSQL + Prisma v7.
> **Relacionado:** `docs/00-inicio/requerimientos.md`, `.opencode/reglas/lineamientos-bd`.

## 1. Alcance del modelo

- Se **persiste** solo el dominio propio del proceso de **reserva**.
- Se **consume** (no se duplica) la información transversal: **empresas/personas**
  (sistema de John / base centralizada de Niel) y la **configuración contable** (SAP).
- Multievento: relación **padre → evento (versión)**; todo se filtra por evento.

## 2. Convenciones aplicadas

- Identidad única (**PK obligatoria**) en toda entidad; integridad referencial (**FK**).
- Índices en campos de búsqueda/filtro: `eventoId`, `estado`, `empresaId`, `standId`.
- Campos de auditoría en toda tabla: `creadoEn`, `actualizadoEn`, `creadoPor`.
- Nomenclatura relacional (si se genera DDL a mano): `TB<T>_CTRST_<DESCRIPCION>`,
  `PK_<TABLA>`, `FK_<ORIG>_<DEST>`, `IDX_<TABLA>_<CAMPO>` (módulo sugerido: `CTRST`).
- Si se usa ORM, el modelo se define en código y la nomenclatura relacional es solo
  referencia para el mapeo/migraciones.

## 3. Diagrama entidad-relación (lógico)

```mermaid
erDiagram
    EVENTO_PADRE ||--o{ EVENTO : contiene
    EVENTO ||--o{ STAND : tiene
    EVENTO ||--o{ RESERVA : registra
    TIPO_STAND ||--o{ STAND : clasifica
    TIPO_STAND ||--o{ CONTRATO_PLANTILLA : define
    STAND ||--o| PLANO_POSICION : ubica
    RESERVA ||--|{ RESERVA_STAND : incluye
    STAND ||--o{ RESERVA_STAND : reservado_en
    RESERVA ||--o{ CUOTA : divide
    RESERVA ||--o{ APROBACION : pasa_por
    RESERVA ||--o| INTEROP_FACTURACION : interopera
    RESERVA }o--|| EMPRESA_REF : a_nombre_de

    EVENTO_PADRE {
        string id PK
        string codigo "PERUMIN|PROEXPLO|WMC|GESS"
        string vertical "proexplo|wmc|gess|perumin"
        string nombre
    }
    EVENTO {
        string id PK
        string eventoPadreId FK
        int tipoEvento "cod. tipo (payload plano)"
        int codigoEvento "cod. evento (payload plano)"
        string planoRef
        string anio
        string estado "draft|active|closed|cancelled"
    }
    TIPO_STAND {
        string id PK
        string eventoId FK
        string nombre "estandar|isla|preferencial"
        string medidas
        number montoBase
        string moneda
    }
    STAND {
        string id PK
        string eventoId FK
        string tipoStandId FK
        string numero
        number monto
        string tipoCamara
        string numeroCamara
        string estado "disponible|en_evaluacion|reservado"
    }
    PLANO_POSICION {
        string id PK
        string standId FK
        number x
        number y
    }
    RESERVA {
        string id PK
        string eventoId FK
        string empresaRef
        string tipoComprobante "factura|boleta"
        json datosFacturacion
        string estado "borrador|registrada|en_aprobacion|aprobada|enviada_facturacion|facturada|rechazada|cancelada"
        datetime creadoEn
    }
    RESERVA_STAND {
        string id PK
        string reservaId FK
        string standId FK
        string tipoStand
        number monto
    }
    CUOTA {
        string id PK
        string reservaId FK
        int numero
        number porcentaje
        number monto
        date fechaPago
    }
    APROBACION {
        string id PK
        string reservaId FK
        string area "legal|logistica|comunicacion"
        string estado "pendiente|aprobado|rechazado"
        string responsable
        string comentario
        datetime fecha
    }
    INTEROP_FACTURACION {
        string id PK
        string reservaId FK
        string ordenVenta
        string comprobante
        string estado "enviado|confirmado|error"
        json requestRef
        json responseRef
    }
    EMPRESA_REF {
        string id PK "id externo (John/Niel)"
        string razonSocial
        string ruc
    }
```

## 4. Diccionario de datos (entidades propias)

### 4.1 `evento_padre` (Maestra)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| codigo | string(20) | No | PERUMIN / PROEXPLO / WMC / GESS. |
| vertical | enum | No | proexplo/wmc/gess/perumin (alineado al UI Kit). |
| nombre | string(100) | No | Nombre visible. |

### 4.2 `evento` (Maestra)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| eventoPadreId | FK | No | → evento_padre. |
| tipoEvento | int | No | Código de tipo (payload del plano). |
| codigoEvento | int | No | Código de evento (payload del plano). |
| planoRef | string | Sí | Referencia/URL del plano. |
| anio | string(4) | No | Año/versión. |
| estado | enum | No | draft/active/closed/cancelled. |

### 4.2b `evento_metadata` (Auxiliar — metadata por versión)
Config por `(tipoEvento, codigoEvento)` que sobreescribe datos del API externo.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| tipoEvento | int | No | PK compuesta. Código de tipo. |
| codigoEvento | int | No | PK compuesta. Código de evento. |
| plano | string(50) | Sí | Código del plano 3D asignado (`plano.codigo`). |
| flgVisible | boolean | No | Visible en presala. |
| imagen | string(500) | Sí | Imagen de portada del evento. |
| modalInfo | json | Sí | Modal informativo de `/mapa` (`ModalInfoConfig`: activo, titulo, subtitulo, items, ayuda). |

### 4.3 `tipo_stand` (Maestra)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| eventoId | FK | No | → evento. |
| nombre | string(50) | No | estandar/isla/preferencial. |
| medidas | string(50) | Sí | Dimensiones. |
| montoBase | number | No | Precio base del tipo. |
| moneda | string(3) | No | USD/PEN. |

### 4.4 `stand` (Transaccional)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| eventoId | FK | No | → evento. |
| tipoStandId | FK | No | → tipo_stand. |
| numero | string(20) | No | Número visible del stand. |
| monto | number | No | Monto del stand. |
| tipoCamara | string(20) | Sí | Campo de cámara (tipo). |
| numeroCamara | string(20) | Sí | Campo de cámara (número). |
| estado | enum | No | disponible/en_evaluacion/reservado. |

Índice sugerido: `IDX_STAND_EVENTO_ESTADO (eventoId, estado)`.

### 4.5 `plano_posicion` (Transaccional)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| standId | FK | No | → stand. |
| x | number | No | Coordenada X (relativa/responsive). |
| y | number | No | Coordenada Y (relativa/responsive). |

> Origen de X/Y: servicio de John **(PC)**; puede consumirse sin persistir.

### 4.6 `reserva` (Transaccional)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| eventoId | FK | No | → evento. |
| empresaRef | string | No | Id externo de empresa (John/Niel). |
| tipoComprobante | enum | No | factura/boleta. |
| datosFacturacion | json | No | Razón social/RUC o nombre/doc/dirección, correo. |
| responsablePago | json | Sí | Nombre, teléfono, correo. |
| estado | enum | No | Ciclo de vida (ver requerimientos §8.5). |
| creadoEn/actualizadoEn/creadoPor | audit | No | Auditoría. |

Restricción sugerida: evitar doble reserva activa del mismo `standId` por evento.

### 4.7 `reserva_stand` (Transaccional)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| reservaId | FK | No | → reserva. |
| standId | FK | No | → stand. |
| tipoStand | string | No | Snapshot del tipo al reservar. |
| monto | number | No | Snapshot del monto. |

### 4.8 `cuota` (Transaccional)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| reservaId | FK | No | → reserva. |
| numero | int | No | N.º de cuota. |
| porcentaje | number | No | % de la cuota (suma = 100). |
| monto | number | No | Monto prorrateado. |
| fechaPago | date | Sí | Fecha comprometida. |

### 4.9 `aprobacion` (Transaccional)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| reservaId | FK | No | → reserva. |
| area | enum | No | legal/logistica/comunicacion. |
| estado | enum | No | pendiente/aprobado/rechazado. |
| responsable | string | Sí | Usuario que resuelve. |
| comentario | string | Sí | Observación. |
| fecha | datetime | Sí | Fecha de resolución. |

### 4.10 `interop_facturacion` (Control)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| reservaId | FK | No | → reserva. |
| ordenVenta | string | Sí | N.º orden de venta (SAP). |
| comprobante | string | Sí | N.º factura/boleta (SAP). |
| estado | enum | No | enviado/confirmado/error. |
| requestRef / responseRef | json | Sí | Trazabilidad del intercambio. |

### 4.11 `audit_log` (Log)
| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| tipo | enum | No | reserva/aprobacion/interop/error/seguridad. |
| entidad | string | Sí | Entidad afectada + id. |
| actor | string | Sí | Usuario/servicio. |
| mensaje | string | No | Detalle. |
| metadata | json | Sí | Contexto. |
| creadoEn | datetime | No | Timestamp. |

### 4.12 `gess_stand` (Datos del API planogess)

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| eventoId | FK | No | → evento. |
| standApiId | string(50) | No | UID del stand en el API externo. |
| standCode | string(50) | No | Código visible (01, 02, ...). |
| tipoStand | string(100) | Sí | PREFERENCIAL / ESTANDAR_01 / ISLAS. |
| medidas | string(100) | Sí | Ej: "3000.00 US$". |
| estado | string(50) | Sí | Disponible / Reservado. |
| empresa | string(200) | Sí | Nombre de la empresa que reservó. |
| pabellon | string(50) | Sí | Coordenadas X,Y. |
| bloqueId | string(50) | Sí | ID del bloque 3D vinculado (EXT-IZQ-01, ...). |
| documentos | json | Sí | URLs de documentos del stand. |
| imagenes | json | Sí | URLs de imagenes del stand. |
| imagenesCategorias | json | Sí | Categoria por imagen: `{ "<url>": "<categoria>" }` (ver `CATEGORIAS_IMAGEN`). |
| documentosCategorias | json | Sí | Categoria por documento: `{ "<url>": "<categoria>" }` (ver `CATEGORIAS_DOCUMENTO`: contrato/anexo/otro). |
| rawData | json | Sí | Respuesta completa del API externo. |

Unique: `[eventoId, standApiId]`. Índices: `eventoId`, `bloqueId`.

### 4.12.1 `gess_stand_estado_historial` (Auditoría de estados del sync)

Registra cada cambio real de estado producido al sincronizar stands con el API.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| eventoId | string | No | Evento del stand. |
| gessStandId | FK | No | → gess_stand. |
| standCode | string(50) | No | Código comercial al momento del cambio. |
| estadoAnterior | string(50) | Sí | Estado antes del sync. |
| estadoNuevo | string(50) | Sí | Estado aplicado por el sync. |
| origen | string(30) | No | Proceso origen; actualmente `sync`. |
| syncBatchId | string(36) | Sí | Agrupa los cambios de una misma sincronización. |
| actorEmail | string(200) | Sí | Usuario que ejecutó el sync, si había sesión. |
| createdAt | datetime | No | Timestamp del cambio. |

Índices: `eventoId + createdAt`, `gessStandId + createdAt`, `syncBatchId`.
El historial es solo INSERT; la FK a `gess_stand` usa `ON DELETE RESTRICT` para no perder la auditoría.

### 4.13 `role` (Roles del sistema)

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| nombre | string(50) | No | Único: admin/logistica/legal/comunicacion. |
| descripcion | string(200) | Sí | Descripción del rol. |
| permisos | string[] | No | Array de permisos asignados. |

### 4.14 `user_role` (Asignación rol ↔ usuario)

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| userId | string(100) | No | ID del usuario (ej: `user\|email`). |
| roleId | FK | No | → role. |
| email | string(200) | No | Email del usuario (también login; acepta **correo o RUC** en el login por cuenta). |
| password | string(100) | No | Hash scrypt de la contraseña (siempre hasheada; ver `scripts/rehash-passwords.ts`). |
| nombre / apellidos | string(200) | Sí | Nombres del usuario (perfil). |
| telefono | string(20) | Sí | Teléfono de contacto (se sincroniza a `celular` en servicio-persona). |
| tipoUsuarioId | int | Sí | Tipo de usuario (maestra). |
| idEmpresa | string(50) | Sí | Código SIE de la empresa (API de entidades / servicio-persona). |
| sieCode | string(20) | Sí | `sie_code` de la persona en servicio-persona (la persona vive en la fuente). |
| ruc | string(11) | Sí | RUC de la empresa vinculada (copiado de la ficha; permite re-resolver la FK). |
| nombreEmpresa | string(200) | Sí | Razón social vinculada (campo legacy que acompaña al vínculo SIE). |
| logoUrl | string(500) | Sí | Logo propio del usuario (URL); tiene prioridad sobre el de su empresa en el mapa. |
| firmaUrl | string(500) | Sí | Firma digital (PNG/JPG) para firmar contratos desde el portal. |
| eventoId / eventoNombre / eventoPadreNombre | string | Sí | Último evento elegido: se reusa al iniciar sesión. |
| empresaId | FK | Sí | → empresa. Cuenta del Portal del Cliente (representante legal de la ficha). |
| debeCambiarPassword | boolean | No | Credencial temporal: exige cambio de contraseña en el primer ingreso. |
| flgActivo | boolean | No | Acceso habilitado (default `true`). `false` bloquea el login y corta la sesión activa (proxy/getSession) desde la bandeja de Usuarios. |
| idioma | string(5) | No | Idioma preferido: `es` (default) \| `en`. Se usa en el selector y en las plantillas de correo/documentos. |

Unique: `[userId, roleId]`. Índices: `userId`, `email`, `empresaId`, `sieCode`.

### 4.15 `sgc_expediente` (Integración · correlación)

Correlación 1:1 entre una `solicitud` local y su expediente en el Sistema de Gestión
de Contratos (SGC). Ver `docs/05-integraciones/integracion-sgc.md`.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| solicitudId | FK (unique) | No | → solicitud. |
| code | string(50) (unique) | No | Código de negocio enviado al SGC (ej. `STAND-2026-0042`). |
| contractId | string(64) (unique) | Sí | UUID interno devuelto por el SGC. |
| estadoEnvio | enum | No | pendiente/creado/error. |
| stage | string(40) | Sí | Etapa del SGC (drafting/internal-review/approval/validity/closed). |
| lifecycleStatus | string(20) | Sí | active/finalized/observed/rejected. |
| version | int | Sí | Versión del expediente en el SGC. |
| areaCode | string(40) | No | Catálogo del SGC. |
| contractTypeCode | string(40) | No | Catálogo del SGC. |
| subsanacionMotivo | string(500) | Sí | Motivo/indicación de la corrección declarada por el admin (se limpia al reenviar). |
| subsanacionModo | string(20) | Sí | Flujo de subsanación: `nuevo_contrato` (el cliente espera el contrato corregido) o `mismo_contrato`. |
| lastSyncedAt | datetime | Sí | Última sincronización. |
| lastError | string(500) | Sí | Último error (best-effort). |
| bypassAprobado | boolean | No | Bypass admin: aprobado localmente; el sync-on-read no revierte el estado. |
| contratoRegeneradoObservationId | string(64) | Sí | Observación de contrato para la que ya se regeneró una versión local (id del SGC o hash estable del contenido). Evita regeneraciones repetidas. |
| contratoRegeneradoAt | datetime | Sí | Fecha de la regeneración local del contrato corregido. |

Índices: `estadoEnvio`, `stage`.

### 4.16 `sgc_documento` (Integración · piezas documentales)

Correlación de cada pieza documental empujada al SGC.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| sgcExpedienteId | FK | No | → sgc_expediente. |
| documentId | string(64) (unique) | No | Id de la pieza en el SGC. |
| currentVersionId | string(64) | Sí | Versión vigente en el SGC. |
| category | enum | No | contract/annex. |
| title | string(200) | No | Título visible. |
| fileName | string(255) | No | Nombre del archivo. |
| checksumSha256 | string(64) | Sí | Hash SHA-256 del binario. |
| sizeBytes | int | Sí | Tamaño. |
| estado | enum | No | reservado/subido/confirmado/rechazado. |

Índice: `sgcExpedienteId`.

### 4.17 `sgc_webhook_evento` (Integración · inbox idempotente)

Bitácora de webhooks recibidos del SGC; deduplica por `eventId`.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| eventId | string(64) (unique) | No | Id de evento del SGC (idempotencia). |
| eventType | string(40) | No | workflow.* / contract.closed. |
| resourceId | string(64) | Sí | contractId del recurso. |
| resourceCode | string(50) | Sí | `code` de negocio. |
| payload | json | No | Cuerpo recibido. |
| procesadoAt | datetime | Sí | Fecha de procesamiento. |
| error | string(500) | Sí | Error de procesamiento (si hubo). |

Índices: `eventType`, `resourceId`.

### 4.18 `sgc_outbox` (Integración · cola de salida)

Operaciones hacia el SGC con reintentos y backoff. Ver `docs/05-integraciones/integracion-sgc.md`.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| operacion | enum | No | subir-contrato / subir-anexos / subsanar. |
| idempotencyKey | string(160) (unique) | Sí | Clave de idempotencia. |
| payload | json | No | Datos para re-ejecutar la operación. |
| estado | enum | No | pendiente/enviado/error. |
| intentos | int | No | Reintentos realizados. |
| ultimoError | string(500) | Sí | Último error. |
| programadoAt | datetime | No | Próximo intento (backoff). |

Índice: `(estado, programadoAt)`.

### 4.18.1 `sgc_subsanacion_intento` (Log · intentos de reenvío al SGC)

Bitácora de cada intento de "Solicitar nueva revisión" (cliente en Mis solicitudes o admin
en el panel SGC), con éxito o error. Sirve para diagnosticar los casos en que el cliente
subsana y el envío no prospera. Migración `20261123200000_add_sgc_subsanacion_intento`.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| solicitudId | FK solicitud | No | Solicitud sobre la que se intentó el reenvío. |
| origen | string(20) | No | `cliente` \| `admin` (`SGC_INTENTO_ORIGENES`). |
| actor | string(200) | Sí | Correo de quien pulsó el reenvío. |
| resultado | string(20) | No | `exito` \| `validacion` \| `error_sgc` \| `error` (`SGC_INTENTO_RESULTADOS`). |
| httpStatus | int | Sí | 409 local o código del SGC; null en éxito. |
| mensaje | string(1000) | Sí | Mensaje mostrado al cliente o devuelto por el SGC. |
| sgcLifecycle / sgcStage | string | Sí | Estado del expediente al momento del intento. |
| requeridos / cubiertos | int | Sí | Archivos pedidos y cubiertos (`estadoCorreccionSgc`). |
| detalle | json | Sí | Faltantes, observaciones abiertas y `contractId`. |
| createdAt | datetime | No | Fecha del intento. |

Índices: `solicitudId`, `(resultado, createdAt)`.

### 4.18.2 `sgc_cierre_forzado` (Log · cierre del expediente con contrato firmado)

Un registro por intento de "Cerrar con contrato firmado" (finalización forzada del SGC, guía §12). Permite completar aquí
un cierre que el SGC hizo y la solicitud no llegó a reflejar. Migración `20261221200000_sgc_cierre_forzado`.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. Forma parte de la `Idempotency-Key` enviada al SGC. |
| sgcExpedienteId | FK sgc_expediente | No | Expediente que se cierra. |
| documentoUrl / nombre | string(500) / string(255) | No | PDF firmado en el almacenamiento propio y su nombre. |
| sha256 / sizeBytes | string(64) / int | No | Huella y peso del PDF enviado. |
| versionId | string(64) único | Sí | Versión del documento en el SGC: identifica con qué PDF se cerró. |
| estado | string(20) | No | `pendiente` \| `cerrado` \| `error` (`ESTADOS_CIERRE_SGC`). |
| solicitadoPor | string(200) | No | Correo de quien confirmó (también queda en el SGC). |
| ultimoError | string(500) | Sí | Motivo si el intento falló. |
| cerradoAt | datetime | Sí | Fecha del cierre informada por el SGC. |
| createdAt / updatedAt | datetime | No | Fechas del intento. |

Índices: `sgcExpedienteId`, único `versionId`.

### 4.18.2 `solicitud.sgc_vinculo_*` (Integración · vínculo de auspicios con el SGC)

Columnas de `solicitud` para el expediente trabajado directamente en el SGC y vinculado por su API
(solo `reserva_empresa_auspicio`). Migración `20261208120000_solicitud_vinculo_sgc`. Guía:
[integracion-sgc-vinculo-auspicios](../05-integraciones/integracion-sgc-vinculo-auspicios.md).

| Campo | Tipo | Nulo | Descripción |
|---|---|---|---|
| sgc_vinculo_contract_id | varchar(64), único | Sí | `id` del expediente en el SGC. Un expediente se vincula a una sola solicitud. |
| sgc_vinculo_codigo | varchar(50) | Sí | Código visible del expediente al vincular. |
| sgc_vinculo_at | timestamp(3) | Sí | Fecha del último cambio del vínculo. |
| sgc_vinculo_por | varchar(200) | Sí | Usuario del SGC que vinculó (o `sgc`). |
| sgc_vinculo_aprobo | boolean | No | `true` si la revisión completa la hizo el vínculo; desvincular la revierte. Default `false`. |

### 4.18.3 `solicitud.contrato_empresa_id` y `solicitud.facturacion_empresa_id` (Transaccional · pabellones)

Quién firma el contrato y quién recibe la factura en un pabellón internacional (solo `reserva_empresa`). Las dos
son NULL cuando es la misma empresa (por defecto) y las dos tienen valor cuando son distintas. Migración
`20261223100000_solicitud_empresas_contrato`.

| Campo | Tipo | Nulo | Descripción |
|---|---|---|---|
| contrato_empresa_id | FK `empresa` (índice) | Sí | Empresa que firma el contrato como Operador. Define la empresa, el país y el correo de la solicitud. |
| facturacion_empresa_id | FK `empresa` (índice) | Sí | Empresa que paga y recibe el comprobante. Sus datos quedan copiados en `datos_facturacion`. |

No se puede borrar una empresa usada en estas columnas (`ON DELETE RESTRICT`).

### 4.19 `solicitud_cuenta` (Transaccional · acceso)

Solicitud de cuenta de nuevo exhibidor enviada desde el portal publico
(`/auth/solicitar-cuenta`). Nace en estado `pendiente` y la resuelve un
administrador; al aprobar se copia el `ruc` del solicitante y la cuenta creada
queda vinculada a la ficha local de la empresa (`user_role.empresaId`).

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| email | string(200) | No | Correo corporativo del solicitante. |
| nombre | string(200) | No | Nombres del contacto. |
| apellidos | string(200) | No | Apellidos del contacto. |
| telefono | string(20) | Sí | Teléfono de contacto. |
| razonSocial | string(200) | No | Razón social de la empresa exhibidora. |
| ruc | string(11) | Sí | RUC de la empresa. |
| cargo | string(100) | Sí | Cargo del contacto. |
| mensaje | text | Sí | Mensaje adicional del solicitante. |
| estado | enum | No | pendiente/aprobada/rechazada. |
| motivoRechazo | text | Sí | Obligatorio al rechazar. |
| revisadoPor | string(200) | Sí | Email del administrador que revisó. |
| revisadoEn | datetime | Sí | Fecha de la revisión. |
| usuarioId | string(100) | Sí | `userId` creado al aprobar la solicitud. |

Índices: `email`, `estado`.

### 4.20 `registro_pendiente` (Temporal · acceso)

Registro de exhibidor creado desde el modal de reserva (auto-registro) mientras se
verifica el correo por codigo. La contrasena se guarda **ya hasheada** y se transfiere
al usuario al confirmar; el registro se elimina una vez verificado o vencido.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| email | string(200) | No | Correo a verificar. **Único**. |
| codigo | string(10) | No | Codigo numerico enviado por correo (6 digitos). |
| password | string(100) | No | Contrasena hasheada (scrypt). |
| nombre | string(200) | No | Nombres del contacto. |
| apellidos | string(200) | No | Apellidos del contacto. |
| razonSocial | string(200) | No | Razón social (autocompletada con SUNAT). |
| ruc | string(11) | Sí | RUC de la empresa. |
| telefono | string(20) | Sí | Teléfono de contacto. |
| intentos | int | No | Intentos de verificación fallidos (máx. 5). |
| expiraEn | datetime | No | Vencimiento del código (15 min). |

Índices: `email` (único).

### 4.21 `empresa` (Transaccional · Portal del Cliente)

Empresa exhibidora registrada por el **backoffice** (alta individual/masiva). Los campos
marcados como contractuales alimentan el **contrato de alquiler**; la cuenta del Portal del
Cliente se crea explícitamente (1 cuenta por empresa) y las credenciales se envían al crearla.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| ruc | string(11) | No | RUC (11 dígitos). **Único**. |
| sieCode | string(20) | Sí | `sie_code` de la empresa en servicio-persona (la empresa vive en la fuente). |
| razonSocial | string(200) | No | Razón social; usada en el contrato. |
| logoUrl | string(500) | Sí | Logo de la empresa (URL en `/uploads/*`); se pinta en sus stands reservados del mapa. |
| nombreComercial | string(200) | Sí | Nombre comercial (no contractual). |
| direccionFiscal | string(250) | Sí | Dirección fiscal; usada en el contrato. |
| telefono | string(30) | Sí | Teléfono de contacto. |
| emailContacto | string(200) | Sí | Correo general de contacto. |
| emailFacturacion | string(200) | Sí | Correo para facturación/comprobantes. |
| representanteLegalNombre | string(200) | Sí | Representante legal (firma el contrato). |
| representanteLegalDni | string(15) | Sí | DNI/pasaporte del representante legal. |
| representanteCorreo | string(200) | Sí | Correo del representante legal (crea su cuenta del Portal; se sincroniza con la fuente). |
| representanteCelular | string(35) | Sí | Celular del representante legal (se sincroniza con la fuente). |
| representanteDireccion | string(100) | Sí | Dirección del representante legal (se sincroniza con la fuente). |
| partidaElectronica | string(50) | Sí | Partida electrónica de inscripción de poderes del representante (si aplica). Se imprime en el contrato. |
| tipoComprobante | string(20) | No | `factura` \| `boleta` (preferido por la empresa). |
| sitioWeb | string(200) | Sí | Sitio web (opcional). |
| estado | string(20) | No | `activa` \| `inactiva` (baja lógica). |
| cuentaCreada | boolean | No | Cuenta del Portal creada y credenciales enviadas. |
| primerAccesoCompletado | boolean | No | Primer acceso (validación de datos) completado. |
| datosValidadosEn | datetime | Sí | Fecha de validación de datos contractuales. |
| creadoPor | string(200) | Sí | Usuario del backoffice que registró la empresa. |

Índices: `ruc` (único), `razonSocial`, `estado`, `sieCode`.

> La **cuenta del Portal** (representante legal) vive en `user_role` (`empresaId` + `sieCode`
> de la persona). El perfil del representante mantiene estos campos (DNI, nombre, partida,
> dirección, correo, celular, foto) y exige DNI/correo/celular/dirección para operar; el
> correo solo se cambia con validación previa.

### 4.22 `facturacion` / `facturacion_cuota` (Transaccional · plan de pagos)

Plan de pagos por solicitud (una `facturacion` por stand/solicitud, con N `facturacion_cuota`).
La cuota guarda el **voucher** que sube el cliente y el **comprobante fiscal** (boleta/factura)
que adjunta **Facturación** al confirmar el pago; el cliente lo ve/descarga en *Mis pagos* y
recibe un correo (plantilla es/en).

| Campo (`facturacion_cuota`) | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| facturacionId | id/uuid | No | FK → `facturacion` (índice). |
| numero | int | No | N.° de cuota (se renumera al eliminar). |
| monto | decimal(12,2) | No | Monto de la cuota. |
| fechaVencimiento | datetime | Sí | Vencimiento (opcional). |
| estado | string(20) | No | `pendiente` \| `pagado` \| `vencido`. |
| comprobante | string(500) | Sí | Voucher subido por el cliente (pendiente de confirmación). |
| comprobanteFiscal | string(500) | Sí | URL del comprobante fiscal adjuntado por Facturación. |
| comprobanteFiscalTipo | string(10) | Sí | `factura` \| `boleta`. |
| comprobanteFiscalNumero | string(30) | Sí | Serie-número del comprobante. |
| comprobanteFiscalAt | datetime | Sí | Fecha/hora del adjuntado. |
| comprobanteFiscalBy | string(100) | Sí | Usuario de Facturación que adjuntó. |

Índices: `facturacion_cuota.facturacionId`; `facturacion.solicitudId`, `facturacion.estado`.
Auditoría de cambios en `facturacion_historial` (`agregar_cuota`, `pagar_cuota`, `adjuntar_comprobante`, …).

### 4.22.1 `solicitud_cuota_version` (Log · cambios de cuotas desde Solicitudes)

Cambios del cronograma de una solicitud **regular** hechos desde Solicitudes antes de que apruebe el Asociado (sin
adenda). La versión vigente vive en `solicitud.plan_cuotas`; solo se agregan filas. Con la Facturación creada, los
cambios van a `facturacion_cuota_version` (con adenda).

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| solicitudId | id/uuid | No | FK → `solicitud` (borrado en cascada). |
| version | int | No | Versión reemplazada (1 = cronograma original); la nueva es `version + 1`. |
| cuotasAnteriores | json | No | Cronograma reemplazado: `[{ numero, monto, fechaVencimiento }]`. |
| cuotasNuevas | json | No | Cronograma que quedó vigente. |
| total | decimal(12,2) | No | Total del contrato (no cambia entre versiones). |
| motivo | string(500) | No | Motivo del cambio. |
| createdBy | string(200) | Sí | Usuario que hizo el cambio. |
| createdAt | datetime | No | Fecha y hora del cambio. |

Índice único: `(solicitudId, version)`.

### 4.23 `solicitud_documento` (Transaccional · adjuntos de la solicitud)

Documentos adjuntos a una solicitud: contrato del administrador (`userId` null), contrato
firmado y anexos del cliente (`userId` propio). Cada anexo puede indicar qué **requisito** del
SGC cubre (RF-13): sin Vigencia de Poderes ni DNI del representante no se envía a revisión Legal.

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| solicitudId | id/uuid | No | FK → `solicitud` (índice). |
| url | string(500) | No | URL del archivo (`/uploads/*`). |
| nombre | string(200) | No | Nombre original del archivo. |
| uploadedBy | string(100) | Sí | Usuario que lo subió (correo). |
| userId | string(100) | Sí | Titular del documento (`null` = administrador/contrato). |
| categoria | string(30) | Sí | `contrato` \| `contrato_firmado` \| `anexo` (ver `TIPOS_DOCUMENTO_SOLICITUD`). |
| requisito | string(30) | Sí | Clave de `ANEXOS_REQUERIDOS` (`ficha-ruc`, `vigencia-poder`, `dni-representante`); `null` = otro anexo. |
| sgcObservationId | string(64) | Sí | Observación exacta del SGC que corrige este archivo; permite anexos arbitrarios sin inferir por nombre. |
| sgcDocumentId | string(64) | Sí | Documento del SGC que se versiona/reemplaza; `null` = documento nuevo requerido. |
| sgcTitle | string(300) | Sí | Título exacto de la observación del SGC (se usa al reenviar el anexo). |
| flgActivo | boolean | No | Baja lógica. |
| createdAt | datetime | No | Fecha de subida. |

### 4.24 `tipo_stand_imagen` (Auxiliar · imagen referencial por tipo)

Una imagen por **tipo de stand** (catálogo `TIPOS_STAND_CATALOGO`); se administra en la
bandeja de Stands (*Imágenes por tipo*) y se aplica a **todos los stands de ese tipo** en el
mapa (RF-08). El tipo se guarda con su clave canónica (resuelve alias: `ISLA` → `ISLAS`).

| Campo | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| id | id/uuid | No | PK. |
| tipo | string(50) | No | Clave canónica del tipo. **Único**. |
| imagenUrl | string(500) | No | URL de la imagen referencial (`/uploads/*`). |
| createdAt | datetime | No | Alta. |
| updatedAt | datetime | No | Última modificación. |

## 5. Entidades consumidas (externas, no persistidas como maestra)

- **`empresa` / `persona_contacto`** — origen: sistema de John o base centralizada de
  Niel. Se consume por API; a lo sumo se cachea `empresaRef` en `reserva`.
- **Configuración contable** (centro de costo, cuentas contables, tipos de afectación,
  tasas) — origen: **SAP**. Fuera de este sistema.

### Matriz de evaluacion DD (`dd_matriz_vinculo`, `dd_matriz_adjunto`)

- **`dd_matriz_vinculo`** — una fila por vinculo (empresa, representante, beneficiario o vinculado)
  de un expediente DD. `@@unique([expedienteId, tipo, refKey])`; `origen` automatico (sincronizado) o
  manual; `pais` ISO alpha-2 (`paisEditado` si SIG lo fijo) y `ambito` nacional/extranjero (`ambitoEditado` si SIG lo corrigio); `listas` JSONB
  `{codigo: si|no|na}`; bloques `sig_*`, `rep_*`, `cmp_*` (fecha, responsable, resultado,
  observaciones, conclusion) y `resultado_final`. Catalogos en `DD_MATRIZ_*`.
- **`dd_matriz_adjunto`** — informe y sustento por vinculo (`categoria`: `sig_informe`,
  `sig_sustento`, `reputacional_sustento`, `compliance_sustento`).
- Ver `docs/01-funcional/11-debida-diligencia.md` seccion 13.

### Debida Diligencia V2 (`dd_relacion_comercial`, `dd_evidencia`)

- **`dd_relacion_comercial`** — unidad de resultado de la DD V2 (empresa + relación
  comercial). `@@unique([debidaDiligenciaId, tipoRelacion])`; `tipoRelacion`
  (`DD_VINCULOS`), `estado` (`DD_ESTADOS_RELACION`), `resultadoFinal`
  (`DD_MATRIZ_RESULTADOS_FINALES`), `fechaDecision`/`vigenciaHasta` (6 meses),
  `plazoVence` e informes por relación.
- **`dd_evidencia`** — evidencia (archivo y/o link) por campo evaluado:
  `relacionComercialId` (obligatorio), `matrizVinculoId` (opcional), `area`
  (sig/reputacional/compliance), `campo`, `resultado`, `archivoUrl`, `linkExterno`,
  autor y fecha. `N.A.` exime de evidencia.
- **`debida_diligencia_beneficiario.tipo_vinculo_persona`** — rol de la persona
  (`DD_TIPOS_VINCULO_PERSONA`); el porcentaje es obligatorio solo para beneficiario
  final y socio 10%+.
- **`debida_diligencia_beneficiario.tipo_documento`** — tipo declarado
  (`DD_TIPOS_DOCUMENTO_VINCULO`). Empresa vinculada siempre `RUC`; personas DNI,
  carnet de extranjería o pasaporte. RENIEC/SUNAT solo para DNI/RUC con nacionalidad
  peruana.
- **`dd_matriz_vinculo.relacion_comercial_id`** — enlaza cada fila de la matriz con su
  relación comercial (nullable en filas legacy).
- Migración aditiva: `20261106120000_dd_v2_relacion_comercial`.
- Ver `docs/01-funcional/14-debida-diligencia-v2-alcance.md`.

### Catálogo maestro DD (`dd_maestra`)

- **`dd_maestra`** - catálogo administrable de estados, resultados y tipos del módulo
  DD. Campos: `tipo` (grupo del catálogo), `codigo` (valor canónico persistido),
  `nombre` (etiqueta visible), `descripcion`, `orden`, `activo` y `metadata`.
- Unicidad por `(tipo, codigo)` e índice por `(tipo, activo, orden)`.
- Los **códigos canónicos siguen definidos en `src/lib/shared/constants.ts`** para
  que las reglas de negocio, validaciones y tipos compartidos sean compile-time.
  `dd_maestra` administra etiquetas, orden, disponibilidad y metadatos; no reemplaza
  las constantes de lógica.
- Seed: `prisma/dd-maestra-seed.ts`, ejecutado por `prisma/seed.ts`. Incluye
  expediente, reputación, matriz, documento, evaluación y relación.
- Migración: `20261115200000_add_dd_maestra`.

## 6. Pendientes (PC)

- ~~Confirmar **motor de BD** (relacional vs. documental) y ORM.~~ → **PostgreSQL + Prisma v7**.
- Confirmar **fuente única** de empresas/personas y estrategia de sincronización.
- Confirmar si `plano_posicion` se persiste o solo se consume del servicio de John.
- Definir reglas de unicidad/bloqueo para prevenir doble reserva (concurrencia).
