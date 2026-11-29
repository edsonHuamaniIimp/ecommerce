# Bitácora — corrección de adjuntos agrupados del SGC

> Fecha: 2026-11-13  
> Caso de referencia: solicitud/stand **520 — PRODIMIN S.A.C.**  
> Objetivo: dejar registro de los intentos, causas raíz y reglas para no repetir los mismos errores.

## 1. Resultado que se busca

El cliente debe poder corregir un grupo de adjuntos del SGC desde **Mis solicitudes** y luego ejecutar **Solicitar nueva revisión** sin:

- errores de asociación en el SGC;
- errores de `Unique constraint` en la base local;
- documentos del grupo apareciendo en “Otros documentos”;
- contadores incorrectos de archivos esperados.

## 2. Caso real QA 520

Datos confirmados directamente contra el SGC de QA:

```text
contractId: 8eaca3b2-c18c-4506-b0f5-b524ca328422
grupo observado: 4651aabc-fc46-441a-948d-4f2c9b3d3654
pieza vigencia: db58f4d4-86a8-413a-97f5-d3a7664a6861
pieza DNI:      e85a5977-4384-4316-bfbd-b8ec44d3c9e0
expectedDocuments: 2
documentsMissing: 2
```

El SGC tenía dos anexos genéricos (`vigencia de poder` y `Documento de Dni`) en estado `pending`, sin `observations` y sin vínculo al grupo. La observación agrupada seguía abierta.

## 3. Causas raíz confirmadas

### 3.1 El sync local perdía el `observationId`

`observacionesDesdeDetalle` copiaba las piezas y los títulos de `missingDocuments`, pero no copiaba `observationId`. Sin ese campo el backend no podía asociar los archivos al grupo.

**Corrección:** conservar `observationId` al mapear `missingDocuments`.

### 3.2 El backend no enviaba las piezas agrupadas correctamente

La subida solo enviaba `observationId` + `pieceId` cuando el documento local ya tenía ambos datos. Los documentos existentes habían quedado sin `observationId`, por lo que se subían como anexos genéricos.

**Corrección:** usar el detalle fresco del SGC, inferir la pieza desde el título cuando falte el vínculo local y enviar `observationId` + `pieceId` al reservar la subida.

### 3.3 El filtro de idempotencia omitía documentos del grupo

Si un anexo genérico del SGC tenía el mismo nombre o título que el archivo local, el proceso lo omitía y nunca lo reenviaba con el vínculo de la pieza.

**Corrección:** para documentos vinculados a una observación, no aplicar el filtro por nombre; reenviarlos para asociarlos correctamente.

### 3.4 Había documentos duplicados para la misma pieza

La base local tenía tres registros activos de `vigencia de poder` para la misma pieza (`db58...`). El backend intentaba subir todos, y al registrar la correlación local se repetía el mismo `documentId`.

Error observado:

```text
Invalid `prisma.sgcDocumento.create()` invocation:
Unique constraint failed on the fields: (document_id)
```

**Corrección:** deduplicar por `observationId + pieceId` usando el archivo más reciente y hacer `upsert` de `sgc_documento` cuando el SGC devuelve un `documentId` ya conocido.

### 3.5 El contador y el modal no reflejaban lo que pedía el SGC

La UI no mostraba la cantidad esperada ni permitía identificar claramente cada pieza. Los archivos vinculados al SGC aparecían como “Otros documentos”.

**Corrección:** mostrar `expectedDocuments`, títulos esperados y estado por pieza; excluir del bloque “Otros documentos” los archivos con vínculo SGC; bloquear el envío hasta cubrir todas las piezas.

## 4. Cronología de intentos

| Commit | Cambio intentado | Resultado / lección |
|---|---|---|
| `1ea0b13` | No reemplazar anexos de faltantes por título | Evitó reemplazos incorrectos, pero no resolvió grupos con varias piezas |
| `ba54fcd` | Distinguir versión corregida de archivo nuevo | Correcto para observaciones individuales |
| `4aaf53c` | Exigir coincidencia de título en faltantes | Mejoró el matching, pero el grupo seguía dependiendo de IDs explícitos |
| `3529492` | Priorizar versión existente sobre faltante | Evitó conflictos de título; no resolvió el `observationId` perdido |
| `859fe6b` | Simplificar modal y controlar documentos agrupados | Mejoró la UI; persistía el problema de asociación |
| `13cbddb` | Convertir “Agregar archivo N de N” en botón y vincular grupos por títulos | Mejoró la UX y el reconocimiento local; el SGC aún necesitaba `pieceId` real |
| `2efee30` | Enviar `observationId` y `pieceId` a grupos; inferir pieza por título | Dirección correcta; faltaba conservar `observationId` al sincronizar |
| `2a435f1` | Conservar `observationId` de `missingDocuments` y consultar detalle fresco del SGC | Corrigió la causa de asociación del grupo |
| `f3fe782` | Deduplicar piezas y hacer `upsert` de `sgc_documento` | Corrige el `Unique constraint` local; pendiente de QA en el momento de esta bitácora |

## 5. Errores que no se deben repetir

1. **No asumir que un grupo del SGC se puede resolver solo por título o fecha.**  
   Un grupo se asocia con `observationId` y, cuando el SGC lo informa, con `pieceId`.

2. **No enviar `observationId` suelto para observaciones individuales.**  
   Las observaciones individuales se corrigen por `documentId`.

3. **No inferir la pieza desde el nombre del archivo.**  
   La fuente de verdad es `missingDocuments[].pieces[]` y `expectedDocumentTitles`.

4. **No subir todos los documentos históricos de la misma pieza.**  
   Elegir el más reciente por `observationId + pieceId`.

5. **No usar `crearDocumento` a ciegas cuando el SGC puede devolver un `documentId` ya registrado.**  
   Usar `upsert` de la correlación local.

6. **No mezclar documentación del grupo con “Otros documentos”.**  
   Todo archivo con `sgcObservationId`, `sgcDocumentId`, `sgcTitle` o `sgcPieceId` pertenece al flujo SGC.

7. **No probar antes de que el deploy de QA termine.**  
   Un push a `qa` no significa que QA ya esté ejecutando ese commit.

8. **No aplicar migraciones manualmente sin verificar el entorno.**  
   La falta de `sgc_piece_id` en una base local produjo errores distintos a los del SGC.

## 6. Flujo correcto de diagnóstico

1. Consultar el expediente real en el SGC:

```text
GET /api/integrations/v1/contracts/{contractId}
```

Revisar:

- `documents[]`;
- `missingDocuments[]`;
- `observationId`;
- `pieces[]`;
- `documentsMissing`;
- `expectedDocumentTitles`.

2. Revisar la base local:

```text
solicitud_documento.sgc_observation_id
solicitud_documento.sgc_piece_id
solicitud_documento.sgc_title
sgc_documento.document_id
```

3. Confirmar que QA ejecuta el commit esperado.

4. Reproducir solo con documentos que tengan vínculo explícito.

5. Ejecutar **Solicitar nueva revisión** y verificar el SGC nuevamente.

## 7. Pruebas de regresión obligatorias

- Grupo v11 con dos `pieces`: se envían `observationId` + `pieceId`.
- Grupo con `expectedDocuments` sin `pieces`: se envía `observationId` según corresponda.
- Documento local sin `pieceId` pero con título igual al de la pieza: se infiere la pieza.
- Tres documentos locales de la misma pieza: se envía solo el más reciente.
- El SGC devuelve un `documentId` ya conocido: el registro local se actualiza, no falla.
- Observación individual: no se envía `observationId`.
- Documento del grupo: no aparece en “Otros documentos”.

Archivos de prueba principales:

- `src/application/sgc-integracion/__tests__/sgc-documentos.test.ts`
- `src/lib/shared/utils/__tests__/solicitud-documentos.test.ts`

## 8. Estado al cierre de esta bitácora

- Código corregido localmente y publicado en `qa` hasta `f3fe782`.
- QA debe esperar el deploy de ese commit antes de volver a probar.
- Los documentos genéricos antiguos pueden permanecer en el SGC como historial; la corrección debe enviar las piezas nuevas asociadas al grupo.
- Si el SGC sigue reportando faltantes después de desplegar `f3fe782`, el siguiente paso es revisar el tráfico real de `POST /contracts/{id}/documents` y confirmar que el payload lleva ambos IDs.

## 9. Continuación 23–24 nov 2026: casos de producción y correcciones

Diagnóstico sobre los 44 expedientes abiertos de prod (solo lectura, BD + API del SGC).

| Caso | Síntoma | Causa raíz | Corrección |
|---|---|---|---|
| MOLY-COP | 6 (luego 12) archivos en la misma pieza; 3 piezas vacías | El modal asignaba un solo `pieceId` a toda la selección múltiple; la 2.ª vez el cliente tenía la página vieja abierta tras el deploy | `c1d2e60`: un botón y un archivo por pieza. El cliente debe recargar (Ctrl+F5) y subir las 3 piezas |
| ULMA | 3 piezas quedaron `reemplazado` | Un "otro documento" sin requisito marcaba como reemplazados todos los anexos sin requisito, incluidas las piezas | `c1d2e60`. Envío controlado del 23-nov: solo contrato + 3 piezas; quedó en `legal-review` |
| SCANIA | Vigencia y DNI volvieron a los originales en la ronda 3 | El original seguía activo junto a la corrección y se reenviaba como versión nueva | `37477fe`. Restaurar requiere «Devolver para corregir» en el SGC (la integración no tiene permiso de corrección administrativa: 403) |
| COMISUB / ESAN / BOART | "Subsanada, puedes reenviar" pero el reenvío falla | El SGC devolvió sin `observations[]`: exige versión nueva del contrato y el cliente no tenía cómo firmar de nuevo | Observación implícita del contrato (ver abajo) |
| Todos | Correos/alertas repetidos (hasta 729 a un usuario) | Se comparaba el mensaje de la observación con el `reason` del webhook | `c1d2e60`: avisar solo por observaciones nuevas (`observationId`) |
| Todos | Estado local desfasado horas/días | Sin webhooks desde el 12-nov; el cron gastaba su presupuesto en los 404 | `c1d2e60`: cron rota también los errores y consulta terminales cada 24 h |
| ULMA (principio) | El reenvío subía anexos no observados | Subía todo lo que el SGC no tenía | `ce6e539`: en subsanación solo se sube lo observado |

### Observación implícita del contrato (24-nov)
- Si el SGC está `observed`/`rejected` sin observaciones abiertas y la devolución no indica
  `requiresDocumentChange: false`, la sincronización agrega una observación del contrato con id
  local `devolucion-sin-obs-v<versión>` y la fecha de la devolución (`updatedAt` del detalle).
- Activa el flujo existente: regeneración del contrato, botón "Firmar contrato corregido" y
  reenvío con la versión nueva del contrato. Se reutiliza mientras dure la devolución y
  desaparece cuando el SGC abre la siguiente ronda.

### Reglas añadidas a la lista de "no repetir"
9. **En una subsanación solo se envía lo observado.** Si falta algo, el SGC lo observa.
10. **Una corrección ya aceptada reserva su documento:** un archivo más antiguo no se sube encima.
11. **Una devolución sin observaciones exige versión nueva del contrato:** el cliente debe poder firmar.
12. **Nunca iniciar sesión con credenciales de usuarios** para operar el SGC; la integración usa su clave y el operador se identifica en `operatorReference`.
13. **Bitácora de intentos:** cada "Solicitar nueva revisión" queda en `sgc_subsanacion_intento`; revisar ahí antes de diagnosticar.

### Devolución sin detalle: el motivo no llega por la API (24-nov, ESAN)
- Legal (SGC) confirmó que en la devolución del 23-nov de ESAN pidió la **Vigencia de Poder**,
  pero la devolvió sin marcar el adjunto: el `GET /contracts/{id}` no trae ninguna observación
  abierta y el historial («Trámite devuelto al área de origen») llega con `detail: null`. El
  motivo solo viaja en `data.reason` del webhook, y los webhooks no llegan desde el 12-nov.
- Con la sola observación implícita del contrato, el cliente solo podía volver a firmar y, por
  la regla "solo lo observado", una Vigencia nueva no se habría enviado.
- Corrección: con la devolución sin detalle (`devolucionSgcSinDetalle`) el cliente ve
  "Subir / reemplazar documentos" y puede reemplazar cualquier documento requerido; en el
  reenvío se envían los anexos subidos **después** de la devolución, además del contrato firmado.
  Lo anterior a la devolución no se reenvía.
- Recomendación al SGC: usar «Devolver para corregir» marcando los adjuntos; así el pedido
  llega por API y el cliente ve exactamente qué corregir.

### Bitácora de intentos: reenvío sin envío (24-nov)
- Auditoría de rondas (35 expedientes): desde los fixes del 23-24 nov no hay envíos equivocados.
- Corrección: si "Solicitar nueva revisión" llega con el SGC ya en revisión (pantalla
  desactualizada), no se envía nada; antes la bitácora lo registraba como `exito`. Ahora queda
  como `sin_envio` (`SGC_INTENTO_RESULTADOS.SIN_ENVIO`). El comportamiento del reenvío no cambió.

## 10. 29 nov 2026: lo que ve el cliente cuando el SGC observa

30 devoluciones simuladas en QA (webhooks firmados reales) y capturadas como cliente. Detalle en
`docs/01-funcional/30-sgc-observaciones-30-pruebas-qa.md`; scripts en `scripts/e2e-sgc-qa/`.

| Bug | Causa raíz | Corrección |
|---|---|---|
| Comentario cortado a 500 | `devolucion_motivo` era `VARCHAR(500)` y el webhook/sync recortaban a 500 | Columna `TEXT` (migración `20261129140000`), máximo `SGC_MOTIVO_DEVOLUCION_MAX` (4000) y corte por palabra con «…» (`recortarTextoSgc`) |
| Comentario recortado a 240 sin webhooks | Se leía `history[]`; el SGC ya expone `lastReturn { reason, resolvedAt }` completo | `motivoDevolucionVigente`: `lastReturn.reason` mientras siga abierta; si no, el historial |
| Rechazo/devolución sin observaciones: «La observación fue subsanada» | La observación implícita del contrato solo la creaba la sincronización; el webhook no | El webhook aplica la misma regla 11 (mismo id `devolucion-sin-obs-v<versión>`, reutilizado en la misma devolución; una implícita vieja de otra ronda no cuenta). La tarjeta muestra el motivo si el SGC devolvió sin observaciones |
| La tarjeta y el aviso decían «Se solicita documentos» sin decir cuáles | Solo el modal listaba `pieces` | `ObservacionesSgcLista` (tarjeta, detalle, modales) y `documentosAvisoDevolucionSgc` (aviso: piezas y solo observaciones abiertas) |
| «Falta enviar: X; Y» del revisor no se mostraba | `esMensajeAutomaticoSgc` trataba todo «Falta enviar» como automático | Automático solo «Falta enviar «X».» (con comillas), «Falta adjuntar:» y «Falta completar los adjuntos» |
| «Subsanar contrato» no mostraba qué observó el área legal | El recuadro se ocultaba con el contrato corregido listo | Muestra observaciones y comentario hasta que la corrección quede registrada |

### Reglas añadidas
14. **El motivo completo del revisor sale de `lastReturn.reason`**, no del historial (240) ni del webhook si este no llega.
15. **Webhook y sincronización deben producir el mismo estado** ante una devolución sin observaciones.
16. **Corregido en §11:** si el SGC marca solo el contrato pero el comentario pide otro anexo (casos ISC, EXCELLENCE), se envía también lo que el cliente subió después de la devolución.

## 11. 29 nov 2026 (tarde): webhooks atrasados y alineación con la guía del SGC

Revisión contra el repo oficial del SGC (`iimp-projects/sistema-gestion-contratos`, `docs/APIS_USE_HOOKS.md`
del 25-nov, más nuevo que la copia v11 del 12-nov) y consulta de solo lectura a prod.

| Hallazgo | Causa raíz | Corrección |
|---|---|---|
| 22 alertas falsas «Documentos observados» a 16 clientes con el trámite finalizado (25-nov 22:24–22:32 UTC) y un contrato regenerado (solicitud `786d322b`) | El SGC corrigió su cola (`expandOutboxDeliveries`) y entregó de golpe 215 avisos atrasados (hasta 13 días). El webhook aplicaba `workflow.returned` viejos tal cual (40 devoluciones ya superadas) | `advanced`/`returned`/`rejected` con más de `SGC_WEBHOOK_ATRASO_MAX_MS` (10 min) de atraso no se aplican: se reconcilian con el GET (`consultarExpediente`, mismas reglas de estado y aviso). Sin GET no se cambia nada (error en el inbox; lo corrige el cron). Un rechazo atrasado que sigue vigente conserva su `reason` |
| ISC/EXCELLENCE: el SGC marca el contrato y el comentario pide otro anexo; ese anexo no se enviaba | Regla 9 (solo lo observado) | Si la devolución no marca adjuntos ni grupos, se envía también lo que el cliente subió después de la devolución vigente (`lastReturn.occurredAt` o la observación abierta más antigua). Un error del SGC con ese extra no frena el reenvío. Si el SGC marcó adjuntos, la regla 9 sigue igual (caso ULMA) |
| Envío automático del primer trámite (SGC, 18-nov) | Subíamos el contrato antes que los anexos; con el interruptor encendido los anexos llegan con el trámite ya enviado (409) | `enviarExpedienteAlSgc`: anexos primero, contrato al final |
| 422 «Sube al menos un adjunto nuevo o actualizado» (devolución «solo adjuntos» sin marcar ninguno) | Sin traducción: llegaba como error genérico | Mensaje claro al cliente en `reenviarObservacion` |
| El motivo de un rechazo no está en el GET | `lastReturn` solo cubre devoluciones (`workflow_returns`); el rechazo vive en `workflow_approvals.reason` | Pendiente del SGC (ver `docs/05-integraciones/solicitud-sgc-comentario-devolucion.md`). El único rechazado sin motivo en prod es una prueba inactiva de septiembre |

Verificado: el webhook sí llega desde el 25-nov (último evento: 27-nov). El estado de los 25
expedientes afectados se autocorrigió; las alertas y el contrato regenerado siguen en prod (limpieza
pendiente de autorización).

### Reglas añadidas
17. **Un webhook atrasado no se aplica tal cual:** puede describir una ronda superada. Manda el GET.
18. **Los anexos se suben antes que el contrato** en el primer envío.
19. **La guía vigente del SGC está en su repo** (`docs/APIS_USE_HOOKS.md`, `docs/INTEGRATIONS.md`, `BITACORA.md`), no en las copias descargadas.

## 12. 29 nov 2026 (noche): lectura completa y corrección con base

Se leyó completa la documentación propia, el contexto histórico, las reglas del proyecto y el repo
oficial del SGC (guía, `INTEGRATIONS.md`, flujos y su `BITACORA.md` de 7.877 líneas). Hallazgos y
correcciones:

| Caso | Causa raíz | Corrección |
|---|---|---|
| Retroceso administrativo tras aprobar: el trámite seguía «Vigente» (prod 27-oct, 2 casos) | `workflow.returned` con `requiresDocumentChange: false` no cambia el estado (regla C2) | Una devolución con el expediente local aprobado toma el estado del GET. No se tocan pago ni facturación (sesión 27: los pagos no se reinician) |
| `workflow.started` ignorado: tras «Aceptar lo recibido», corrección administrativa o reenvío desde el panel del SGC el cliente seguía viendo observaciones viejas | El evento era no-op | Estado desde el GET |
| `workflow.completed` ignorado (76 vs 71 `approved` en prod) y aprobación intermedia sin `finalization` tratada como finalizada | Solo se leía `approved` y `finalization !== active` → `finalized` | `completed` con `finalization` = `approved`; sin `finalization` manda el GET. Si el GET confirma la aprobación se envía el correo una vez (el sync no lo envía) |
| Cliente veía «Aprobado» con Legal (SGC) revisando | `estadoSolicitud` se calcula solo con la revisión local | Insignia «En revisión legal» y Mi Panel lo cuenta en evaluación. `estadoSolicitud` no cambia (lo usan Montaje, facturación y P38) |
| Rechazo avisado como «observó 1 documento(s)… Documentos de la solicitud» | Plantilla compartida con las observaciones | Plantilla `sgc-rechazado` con el motivo; por sync no se reutiliza el motivo de una devolución anterior |
| Modal: el original observado contaba como corrección (si tuviera `sgc_document_id`) | Sin control de fecha, distinto de `estadoCorreccionSgc` | `documentoCubreObservacionSgc`: sin vínculo explícito solo cuenta lo subido después de la observación |

### Lecciones de las pruebas (no repetir)
20. **Sembrar como prod:** los expedientes reales tienen `sgc_documento` (documentos enviados) y los
    anexos originales no tienen `sgc_document_id`. Sin eso aparecieron falsos bugs (B9, parte de D4 y B7).
21. **No encadenar rondas que la realidad no permite:** una ronda 2 exige que el cliente firme antes
    (el SGC rechaza `/resend` sin versión nueva). B10 fue un artefacto de la prueba.
22. **Verificar cada afirmación de un agente en el código fuente** (el GET no trae el motivo del rechazo).
23. **El cron de reconciliación no corre cada 10 min:** GitHub lo ejecuta cada 7–9 h. No contar con él
    como red de seguridad rápida (pendiente moverlo a un scheduler confiable; requiere AWS).
