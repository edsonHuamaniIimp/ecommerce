# Integraciones externas y API de servicios

> Fuente: `src/app/api/{sgc,integracion,kbservicios,entidades,reniec,sunat,exhibidoras,stands,health,errors,upload}/**`,
> `src/application/sgc-integracion/**`, `src/application/stands-integracion/**`,
> `src/infrastructure/external/**`, `src/middleware.ts`.

## 1. Integración SGC (Sistema de Gestión de Contratos)

**Rol de ContratosStands**: consumidor/cliente. Crea expedientes, empuja documentos y
consume el estado del workflow jurídico.

- Puertos: `ISgcClient`, `ISgcRepository`, `ISgcWebhookRepository`.
- Servicios: `SgcIntegracionApplicationService`, `SgcWebhookApplicationService`.
- **Disparo**: al aprobar **Asociado** (nivel local; RF-14/15) se crea el expediente (`solicitudes-service.ts:113-115`; `SGC_TRIGGER_REVISION_AREA = ASOCIADO`).
- **Idempotencia**: `Idempotency-Key` determinista `stands/reserva/{solicitudId}`; inbox `SgcWebhookEvento.eventId @unique`.
- **Firma webhook**: `x-sgc-signature` = `t=<unix>,v1=<HMAC_SHA256(secret, timestamp.cuerpo_crudo)>`, tolerancia 300 s, comparación en tiempo constante.
- **Eventos**: `workflow.advanced` (stage), `workflow.returned` (observed), `workflow.approved` / `workflow.completed` con `finalization` (active/finalized), `workflow.rejected` (rejected), `contract.closed` (finalized).
  El estado lo decide el `GET /contracts/{id}` (no el aviso) en: `workflow.started`, una devolución que llega con el trámite ya aprobado (retroceso administrativo), una aprobación sin `finalization` (intermedia) y cualquier `advanced`/`returned`/`rejected` con más de 10 min de atraso. Si el GET no responde no se cambia nada y queda el error en el inbox.

### Cerrar con contrato firmado (finalización forzada, guía del SGC §12)

Para una solicitud **regular** que ya tiene expediente en el SGC, pero cuyo contrato se firmó fuera del sistema
(cliente **y** Gerencia). En Revisar → paso SGC, el administrador o el Asociado sube el PDF firmado y el expediente se
cierra en el SGC sin esperar su revisión. No aplica a pabellones internacionales (su contrato nunca va al SGC) ni a
auspicios.

- **Cuándo aparece:** solicitud activa, no rechazada por el Asociado, con expediente creado y sin aprobar, y si el SGC lo
  permite (`forcedFinalization` de `GET /contracts/{id}`). Si no lo permite, el botón sale deshabilitado con el motivo del SGC.
  La etapa no importa (borrador, Legal, Gerencia, devuelto o rechazado). Si el Asociado volvió a pendiente (se observó la
  solicitud con el expediente ya creado), el botón sale en el paso Asociado.
- **Requisitos:** PDF firmado por ambos y DD **APTA**, sin excepción para administradores.
- **Confirmación:** muestra empresa, monto y cuotas para compararlos con el PDF. **No tiene deshacer** y el SGC no revisa las
  firmas. Facturación cobra según el cronograma del sistema, no según el PDF.
- **Resultado:** el PDF queda como `contrato_firmado` vigente (los anteriores, `reemplazado`), el SGC como cerrado
  (`finalized`) y se genera la orden de pago. El cliente recibe el correo de aprobación; el SGC le envía además la copia
  final y avisa a Legal y a Gerencia.
- **Sin contrato en el SGC:** primero se carga el de la solicitud (el SGC lo exige) y luego se cierra.
- **Fallos:** nada se aprueba aquí hasta que el SGC confirma. Cada intento queda en `sgc_cierre_forzado`. Si el SGC cerró pero
  la solicitud no se actualizó, se completa sola al abrirla o con el cron (`completar-cierre.ts`).
- **Historial:** "Expediente cerrado con contrato firmado", con el archivo y quién lo hizo.

Endpoint: `POST /api/solicitudes/cerrar-sgc`. Regla: `src/lib/shared/utils/cierre-sgc.ts`. Servicio:
`CerrarExpedienteSgcApplicationService`.

### Endpoints propios

| Método | Ruta | Auth |
|---|---|---|
| `GET` | `/api/sgc/detalle?solicitudId=` | sesión + `solicitudes:view` |
| `GET` | `/api/sgc/descarga?solicitudId=` | sesión + `solicitudes:view` |
| `POST` | `/api/sgc/sincronizar` | sesión + `solicitudes:view` |
| `POST` | `/api/sgc/subsanar` | sesión + `solicitudes:view` |
| `POST` | `/api/sgc/subir-contrato?solicitudId=` | sesión + `solicitudes:view` |
| `POST` | `/api/sgc/subir-anexos?solicitudId=` | sesión + `solicitudes:view` |
| `POST` | `/api/sgc/subir-documento` (`category`, `title`, `url`, `documentId?`) | sesión + `solicitudes:view` |
| `POST` | `/api/integracion/sgc/webhook` | **público** (firma HMAC) |

Estados locales: `SGC_ESTADO_ENVIO` (`pendiente|creado|error`), `SGC_DOCUMENTO_ESTADO`
(`reservado|subido|confirmado|rechazado`), stages (`drafting|internal-review|approval|validity|closed`).

> **Estado del adaptador**: existe adaptador HTTP real (`external/sgc-client.ts`, Bearer +
> `Idempotency-Key`); `services.ts` elige real/mock segun `SGC_MODE`. Con `SGC_ENABLED=0`
> (default) la integracion queda dormida. **Contrato v1** = documento del admin y **anexos**
> = documentos del cliente (`POST /api/sgc/subir-contrato` · `/api/sgc/subir-anexos`).
> Las tablas Prisma `sgc_*` existen (`schema.prisma:640-701`).

## 2. API consumida por el Sistema de Montaje (M2M)

Autenticación por header `x-api-key` contra `INTEGRACION_API_KEY` (**bypass si `NODE_ENV !== "production"`**).

| Método | Ruta | Respuesta |
|---|---|---|
| `GET` | `/api/exhibidoras?q=` | `[{ id_empresa, razon_social }]` |
| `GET` | `/api/stands/exhibidora?empresaId=&tipoEvento=&codigoEvento=` | `StandExhibidoraDTO[]` |
| `GET` | `/api/stands/contrato?tipoEvento=&codigoEvento=` | `ContratoStandDTO[]` |

- Envuelto en `{ success: true, data }`.
- `estado_contrato` derivado: aprobado/pagado → `FIRMADO_Y_VIGENTE`, rechazado → `RESCINDIDO`, pendiente_pago → `PENDIENTE_FIRMA`, resto → `EN_REVISION`.
- `tipologia_stand` **no se expone** (decisión de negocio).

## 3. Servicio persona/entidades, RENIEC/SUNAT y KBServicios

| Método | Ruta | Upstream |
|---|---|---|
| `POST` | `/api/entidades/persona` `{documento?, nombre?}` | `${ENTIDADES_API_URL ?? KBSERVICIOS_URL}/rest/searchpersonv00` |
| `POST` | `/api/entidades/empresa` `{nroDocument?, razonSocial?}` | SIE 2.0 `POST /publico/entidades/buscar` (sin token; base `EVENTOS_API_URL ?? LISTSTAND_API_URL`). Ver nota abajo |
| `GET` | `/api/empresas/fuente` (y `/api/empresas/persona-fuente`) | **servicio-persona** (`PERSONAS_API_URL`; login `PERSONAS_API_USUARIO`/`PERSONAS_API_CLAVE`) |
| `GET` | `/api/usuarios/personas` | servicio-persona (busca personas para crear accesos) |
| `GET` | `/api/reserva-datos/prellenar` | servicio-persona (persona/empresa del usuario logueado; self-only) |
| `POST`/`PUT` | `/api/empresas/registrar-cuenta-empresa` | servicio-persona (asegura empresa/persona; foto en `POST /personas/{codigo}/foto`) |
| `GET` | `/api/reniec/dni?numero=` (8 dígitos) | `https://api.apis.net.pe/v2/reniec/dni` |
| `GET` | `/api/sunat/ruc?numero=` (11 dígitos) | `.../sunat/ruc/full` (Bearer `SUNAT_API_TOKEN`) |
| `POST` | `/api/kbservicios/events` | SIE 2.0 `POST /publico/eventos/tipo` `{code}` (base `EVENTOS_API_URL ?? LISTSTAND_API_URL`) |
| `POST` | `/api/kbservicios/event-types` | SIE 2.0 `POST /publico/eventos/activos` `{}` |

- **KBServicios dejó de responder el 10-12-2026** (404 en todas sus rutas). Tipos y eventos (presala), el catálogo de
  auspicios y la búsqueda de empresas pasaron al SIE 2.0 (servicio-eventos) con los mismos códigos. Solo quedan en
  KBServicios `searchpersonv00` (sin equivalente aún) y `saveauspicio` (pantalla `/dashboard/auspicios`).
- **Búsqueda de empresas (`/publico/entidades/buscar`)**: exige `TipoDocumento` (`6` RUC, `0` extranjera). Por documento:
  11 dígitos = RUC, otro = extranjera. Por razón social: RUC y, si no hay resultados, extranjeras. 404 = sin resultados
  (lista vacía). Máximo 10 resultados. **Límite de ~30 consultas/min por IP** (todo el servidor comparte la cuota): 429 se
  devuelve al usuario con `MENSAJE_SIE_LIMITE_BUSQUEDA`, y las respuestas se cachean 5 min en memoria. La respuesta se
  adapta al formato legado (`ListInfoEmpresa`/`ListEmpresa` con `ecicod` = `codigo` SIE). En el selector de empresa,
  un resultado del SIE sin código no se puede elegir.
- **servicio-persona es la fuente de personas y empresas** del ecosistema IIMP: la persona/empresa
  vive en la fuente y localmente solo se guardan sus identificadores (`sie_code`, `id_empresa`),
  correo, rol y la ficha contractual minima. La foto de la persona se sube/borra por
  `POST`/`DELETE /personas/{codigo}/foto` (JPG/PNG/WEBP <= 5 MB). Guia de consumo:
  `docs/05-integraciones/guia-consumo-servicio-persona.md`.

## 4. Otras integraciones

- **Stands (liststand)**: `LISTSTAND_API_URL` + `LISTSTAND_USUARIO`/`LISTSTAND_CLAVE` (login con token de 30 min); base de la sincronización de stands de Vinculación. Detalle: [integracion-liststand.md](../05-integraciones/integracion-liststand.md).
- **Reserva/facturación de stands (IIMP)**: `POST /stands/reserva` con la misma cuenta VTA de liststand; la dispara el cliente desde Mis pagos ("Solicitar factura"): reserva stands, crea contrato + cuenta corriente y emite la factura de la 1ra cuota. No es idempotente. Detalle: [integracion-reserva-iimp.md](../05-integraciones/integracion-reserva-iimp.md).
- **Niubiz**: pagos (ver [04-facturacion.md](./04-facturacion.md)).
- **Storage**: `POST /api/upload` guarda en `public/uploads/` (local) o S3 según `STORAGE_PROVIDER`.
- **Operación**: `GET /api/health`, `POST /api/errors/log`.

## 5. Rutas públicas vs. protegidas (proxy.ts — Next 16 renombró middleware)

- **Públicas**: `/`, `/presala`, `/auth/login`, `/403`; prefijos `/api/auth/`, `/api/maestra/`; exactas `/api/exhibidoras`, `/api/stands/exhibidora`, `/api/stands/contrato`, `/api/planos/publico`, `/api/integracion/sgc/webhook`; caso `POST /api/eventos/listar?presala=1`.
- **Protegidas por permiso**: `/dashboard/vinculacion` → `stands:vinculacion`; `/dashboard/datos-evento` → `eventos:datos`; `/dashboard/solicitudes` → `solicitudes:gestion`; `/dashboard/mis-solicitudes` → `mis-reservas:view`; `/dashboard/mis-pagos`, `/api/pagos` → `pagos:view`; `/dashboard/stands` → `stands:manage`; `/dashboard/pre-reservas` → `stands:pre_reservar`; `/dashboard/reservas` → `read:reservas`; `/dashboard/auspicios`, `/api/auspicios` → `auspicios:view`; `/dashboard/facturacion`, `/api/facturacion` → `facturacion:view`; `/dashboard/laboratorio`, `/api/planos` → `laboratorio:view`; `/dashboard/roles`, `/api/roles`, `/api/solicitudes-cuenta` → `roles:manage`; `/dashboard/usuarios`, `/api/usuarios` → `usuarios:manage`; `/dashboard/eventos`, `/api/eventos` → `events:manage`; `/dashboard/empresas`, `/api/empresas` → `empresas:view`; `/api/solicitudes`, `/api/sgc` → `solicitudes:view`; `/plano`, `/mapa` → `stands:plano`.
- **Sin permiso (solo sesión)**: `/dashboard` (portada; el rol cliente ve Mi Panel), `/api/dashboard`, `/api/entidades`, `/api/alertas`, `/api/exhibidoras`, `/api/empresas-montajistas`.
- **Sin cobertura** (pasan sin token): `/api/kbservicios/**`, `/api/reniec/**`, `/api/sunat/**`, `/api/upload`, `/api/errors/log`, `/api/health`, `/api/gess/**`, `/api/planogess/**`, `/api/facturacion/niubizz/**`.

## 6. Limitaciones y observaciones

- **SGC activo en producción** (`SGC_ENABLED=1`, `SGC_MODE=real`, apuntando al SGC **QA**); en local
  desactivado por defecto (`SGC_ENABLED=0`).
- **Anexos/contrato SGC** ya tienen caller: `POST /api/sgc/subir-contrato` y `/api/sgc/subir-anexos` (botones en el panel SGC).
- **`validators/sgc.validator.ts` no existe** (validacion inline en controllers; pendiente Zod).
- **Constantes muertas**: `SGC_DOCUMENTO_ESTADO.SUBIDO`, `SGC_WEBHOOK_DELIVERY_HEADER`.
- **Webhook sin reproceso**: fallos de negocio se registran y responden 2xx (sin reintento del SGC); del lado saliente sí hay **outbox** (`sgc_outbox`) con backoff para contrato/anexos/subsanación.
- **Reconciliación programada**: `POST /api/cron/sgc-reconciliar` (header `x-cron-secret`) vía `.github/workflows/sgc-reconciliar.yml`; además `POST /api/sgc/sincronizar` manual. Reintenta expedientes en `estadoEnvio=error`.
- **M2M sin clave en local**.
- **Endpoints sensibles sin auth de handler** (`/api/upload`, RENIEC, SUNAT, KBServicios).
- **TLS deshabilitado globalmente** en clientes KBServicios y Planogess.
- **Payload SGC incompleto**: `counterpartyTaxIdentifier` vacío; `currency`/`totalMinorUnits` sin poblar.
