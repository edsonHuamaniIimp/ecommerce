# Documentación funcional — ContratosStands

Describe la **funcionalidad implementada y verificada en el código** del sistema de
reserva de stands del IIMP. Cada documento lista propósito, roles/permisos, rutas,
endpoints, flujos, estados, reglas de negocio y limitaciones observadas.

> Alcance: lo que existe hoy en el repositorio. Lo **no implementado** o dudoso se marca
> explícitamente como *limitación*. Para el diseño/requerimientos originales ver
> [`../00-inicio/requerimientos.md`](../00-inicio/requerimientos.md) y
> [`../00-inicio/flujos.md`](../00-inicio/flujos.md).

## Mapa de módulos

| # | Módulo | Documento | Página principal | Permiso |
|---|---|---|---|---|
| 1 | Portal público, plano y reserva | [01-publico-y-reservas.md](./01-publico-y-reservas.md) | `/`, `/presala`, `/plano`, `/mapa`, `/plano-grid` | público + `stands:plano` |
| 2 | Solicitudes de alquiler y aprobaciones | [02-solicitudes-y-aprobaciones.md](./02-solicitudes-y-aprobaciones.md) | `/dashboard/solicitudes`, `/dashboard/mis-solicitudes`, `/dashboard/reservas` | `solicitudes:view` |
| 2.1 | Observacion de documentos (Asociado) | [12-observacion-documentos.md](./12-observacion-documentos.md) | `/dashboard/solicitudes`, `/dashboard/mis-solicitudes` | `solicitudes:review:asociado`, `mis-reservas:view` |
| 2.2 | Cuotas y cronograma del contrato | [13-cuotas-y-contrato.md](./13-cuotas-y-contrato.md) | `/mapa`, `/dashboard/empresas` | `empresas:manage` (configuracion) |
| 2.3 | Reserva administrativa: pabellones internacionales y auspicios/stands | [18-reserva-administrativa-empresas-extranjeras.md](./18-reserva-administrativa-empresas-extranjeras.md) | `/dashboard/solicitudes-pi`, `/dashboard/solicitudes-auspicios` | `reservas:empresa`, `solicitudes:review:asociado` |
| 3 | Auspicios | [03-auspicios.md](./03-auspicios.md) | `/dashboard/auspicios` | `auspicios:view` |
| 4 | Facturación y pagos | [04-facturacion.md](./04-facturacion.md) | `/dashboard/facturacion` (admin), `/dashboard/mis-pagos` (cliente) | `facturacion:view` / `pagos:view`, `pagos:manage` |
| 5 | Laboratorio 3D (planos) | [05-laboratorio-3d.md](./05-laboratorio-3d.md) | `/dashboard/laboratorio` | `laboratorio:view` / `laboratorio:manage` |
| 6 | Eventos, datos del evento y stands | [06-eventos-datos-y-stands.md](./06-eventos-datos-y-stands.md) | `/dashboard/eventos`, `/dashboard/datos-evento`, `/dashboard/stands`, `/dashboard/vinculacion` | `events:manage`, `eventos:datos`, `stands:manage`, `stands:vinculacion` |
| 7 | Administración (roles, usuarios, perfil) | [07-administracion.md](./07-administracion.md) | `/dashboard/roles`, `/dashboard/perfil` | `roles:manage` |
| 8 | Integraciones externas y autenticación | [08-integraciones.md](./08-integraciones.md) | — | varias |
| 9 | Debida Diligencia (DD) | [11-debida-diligencia.md](./11-debida-diligencia.md) | `/dashboard/debida-diligencia`, `/dashboard/debida-diligencia/formulario`, `/dashboard/debida-diligencia/bandeja`, `/dashboard/debida-diligencia/reputacion` | `dd:formulario`, `dd:revision`, `dd:reputacion`, `dd:panel`, `dd:ver` |
| 9.1 | Debida Diligencia — alcance definitivo y handoff UI | [14-debida-diligencia-v2-alcance.md](./14-debida-diligencia-v2-alcance.md) | `14622015890478812512` (Stitch) | `dd:*` |
| 9.2 | Debida Diligencia — navegación y conexiones | [15-debida-diligencia-navegacion.md](./15-debida-diligencia-navegacion.md) | Flujos cliente, SIG, Comunicaciones, Legal y Matriz | `dd:*` |
| 9.3 | Debida Diligencia — diagrama de actividades | [16-debida-diligencia-actividades.md](./16-debida-diligencia-actividades.md) | Mermaid | `dd:*` |
| 9.4 | Debida Diligencia — decisión UI de la matriz | [18-debida-diligencia-v2-matriz-ui.md](./18-debida-diligencia-v2-matriz-ui.md) | Matriz tipo Excel 54 columnas | `dd:matriz` |
| 9.5 | Debida Diligencia — reunión de transferencia con SIG (reglas del proceso real) | [25-dd-reunion-transferencia-sig.md](./25-dd-reunion-transferencia-sig.md) | Proceso SIG, Comunicaciones y Legal | `dd:*` |
| 9.6 | Debida Diligencia — smoke E2E en QA y hallazgos | [26-dd-smoke-e2e-qa.md](./26-dd-smoke-e2e-qa.md) | Cliente, SIG, Comunicaciones y Legal | `dd:*` |
| 9.7 | Debida Diligencia — ronda 2 adversarial en QA | [27-dd-ronda2-adversarial-qa.md](./27-dd-ronda2-adversarial-qa.md) | Vigencia, subsanación, seguridad | `dd:*` |
| 9.5 | Debida Diligencia - flujo de revisión y estados | [19-debida-diligencia-v2-flujo-estados.md](./19-debida-diligencia-v2-flujo-estados.md) | Matriz, áreas y decisión final | `dd:*` |
| 9.6 | Debida Diligencia - bitácora técnica y decisiones | [23-dd-bitacora.md](./23-dd-bitacora.md) | Incidentes, migraciones y runbook | `dd:*` |
| 9.7 | Debida Diligencia - pruebas de integración QA | [24-dd-pruebas-integracion-qa.md](./24-dd-pruebas-integracion-qa.md) | Casos E2E, defectos y verificaciones | `dd:*` |

> **Novedades de esta iteración:** `/presala` muestra **solo la selección de eventos**; el
> protocolo de reserva y la asistencia al exhibidor pasaron a un **modal informativo
> configurable por versión de evento** en `/mapa` (ver
> [01-publico-y-reservas.md](./01-publico-y-reservas.md) §3.6 y
> [06-eventos-datos-y-stands.md](./06-eventos-datos-y-stands.md) §3.1). Las imágenes de stand
> se clasifican por **categoría** ([06](./06-eventos-datos-y-stands.md) §5.1).

## Tipos de solicitud

Tres flujos con bandeja y vista de Facturación propias. El detalle de la orden de pago y de las
bajas lógicas está en [04-facturacion.md §1b](./04-facturacion.md#1b-tipos-de-solicitud-y-orden-de-pago).

| Tipo (`solicitud.tipo`) | Bandeja | Facturación | La `Facturacion` nace… | Flujo |
|---|---|---|---|---|
| Regular (`null`) | `/dashboard/solicitudes` | `/dashboard/facturacion` | al **aprobarse** (orden automática: SGC o bypass) | [02](./02-solicitudes-y-aprobaciones.md) |
| Pabellones internacionales (`reserva_empresa`) | `/dashboard/solicitudes-pi` | `/dashboard/facturacion-pi` | al **registrar** la reserva; la aprobación nunca crea otra | [18](./18-reserva-administrativa-empresas-extranjeras.md) |
| Auspicios/stands (`reserva_empresa_auspicio`) | `/dashboard/solicitudes-auspicios` | `/dashboard/facturacion-auspicios` | al **registrar** la reserva; la aprobación nunca crea otra | [18](./18-reserva-administrativa-empresas-extranjeras.md) |

Dar de baja una solicitud (baja lógica) da de baja también su `Facturacion` sin movimientos; una
solicitud dada de baja no recibe orden de pago, ni automática ni manual.

En auspicios/stands el SGC puede vincular por API un expediente trabajado allí (el cliente firma en
el SGC): vincular deja la revisión completa y quedarse sin vínculo la revierte. Ver
[integracion-sgc-vinculo-auspicios](../05-integraciones/integracion-sgc-vinculo-auspicios.md).

## Actores y roles

Roles definidos en `src/lib/shared/constants.ts:195-201`:

| Rol | Descripción | Permisos principales |
|---|---|---|
| `admin` | Acceso total (`admin:full`, bypass en `hasPermission`) | todo |
| `asociado` | Revisa solicitudes en el **nivel Asociado** (previo a Legal; unifica Logística + Comunicación) | `dashboard:view`, `stands:plano`, `solicitudes:review:asociado`, `auspicios:view` |
| `logistica` | Gestiona stands (ya no revisa solicitudes) | `dashboard:view`, `stands:manage`, `stands:plano`, `auspicios:view` |
| `legal` | Revisa solicitudes (área Legal) | `dashboard:view`, `stands:plano`, `solicitudes:review:legal`, `auspicios:view` |
| `comunicacion` | Rol legacy (ya no revisa solicitudes) | `dashboard:view`, `stands:plano`, `auspicios:view` |
| `cliente` | Empresa exhibidora: reserva, consulta sus solicitudes y configura su plan de pagos | `eventos:datos`, `solicitudes:view`, `stands:plano`, `read:reservas`, `write:reservas`, `pagos:view`, `pagos:manage` |

> **Módulo DD:** `logistica` agrega `dd:ver`, `dd:panel` y `dd:revision`; `comunicacion` agrega `dd:ver` y `dd:reputacion`; `legal` agrega `dd:ver`; `cliente` agrega `dd:formulario`. Ver [11-debida-diligencia.md](./11-debida-diligencia.md).

Matriz completa en `ROLES_PERMISSIONS` (`src/lib/shared/constants.ts:205-235`) y catálogo de
permisos en `ALL_PERMISSIONS` (`:237-273`). El permiso viaja en el JWT; el rol `admin`
siempre pasa (`src/lib/server/auth.ts:106-108`).

> **Nota (limitación)**: `facturacion:view` y `laboratorio:manage` no están asignados a
> ningún rol no-admin en `ROLES_PERMISSIONS`; hoy solo `admin` los ejerce (por bypass).

## Estados globales

| Dominio | Constante | Valores | Archivo |
|---|---|---|---|
| Stand | `ESTADOS_STAND` | `disponible`, `en_evaluacion`, `reservado` | `constants.ts:75-79` |
| Evento | `ESTADOS_EVENTO` | `draft`, `active`, `closed`, `cancelled` | `constants.ts:149-154` |
| Solicitud | `ESTADOS_SOLICITUD` | `pendiente`, `en_proceso`, `aprobado`, `rechazado`, `pendiente_pago`, `pagado` | `constants.ts:423-432` |
| Revisión (por área) | `ESTADOS_REVISION` | `pendiente`, `aprobado`, `rechazado` | `constants.ts:446-452` |
| Re-evaluación | `ESTADOS_REEVALUACION` | `pendiente`, `aprobado`, `rechazado` | `constants.ts:463-469` |
| Facturación | `ESTADOS_FACTURACION` | `pendiente`, `pagado`, `archivado`, `cancelado`* | `constants.ts:387-393` |
| Cuota | `ESTADOS_CUOTA` | `pendiente`, `pagado`, `vencido`* | `constants.ts:395-399` |
| SGC (envío) | `SGC_ESTADO_ENVIO` | `pendiente`, `creado`, `error` | `constants.ts:661-667` |

\* `cancelado` (facturación) y `vencido` (cuota) están declarados pero **no se usan** en
transiciones (ver [04-facturacion.md](./04-facturacion.md)).

## Convención de documentos

Cada módulo documenta:
1. **Propósito** — qué resuelve.
2. **Roles y permisos** — quién puede usarlo.
3. **Rutas y endpoints** — páginas y API.
4. **Flujo funcional** — paso a paso.
5. **Estados y transiciones**.
6. **Reglas de negocio**.
7. **Limitaciones y observaciones** — mocks, código muerto, riesgos funcionales.
