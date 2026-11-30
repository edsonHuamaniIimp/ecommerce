# Observaciones del SGC: 30 pruebas en QA (vista del cliente)

**Fecha:** 2026-11-29 · **Ambiente:** QA (`qa-ecommerce`, commit `79fa4256`) · **Base:** 48 expedientes observados/devueltos de prod (solo lectura).
**Pregunta:** cuando el área legal (SGC) observa, ¿el cliente reconoce qué documentos debe subsanar, le llega el mensaje del revisor y la UI le ayuda?

## Cómo se probó

1. **Prod (solo lectura):** se leyeron los 48 expedientes con devolución y el `GET /contracts/{id}` del SGC de cada uno. De ahí salieron los patrones reales: grupos «Se solicita documentos» con piezas, títulos que son nombres de archivo, motivos de más de 1.000 caracteres, motivos con saltos de línea, títulos con `�`, rondas sucesivas y rechazos.
2. **QA:** 30 escenarios calcados de esos casos (nombres de personas anonimizados) en `scripts/e2e-sgc-qa/`. Cada uno clona una solicitud real de QA para un cliente `e2e-rNN`, crea su expediente y recibe un **webhook firmado real** (`workflow.returned` o `workflow.rejected`). Los 30 webhooks respondieron 200 y se procesaron sin error.
3. **UI:** Playwright entró como cada cliente y capturó la tarjeta de *Mis solicitudes*, el modal de acción (subir anexos o firmar), *Ver detalle* y las alertas. También se revisó la vista móvil (390 px).

## Resultado general

| Pregunta | Respuesta |
|---|---|
| ¿Le llega el comentario del revisor? | **Parcial.** Llega en 23 de 30, pero **cortado a 500 caracteres en 7** (a mitad de palabra, sin «…»). En 4 escenarios no aparece en la tarjeta. |
| ¿Reconoce qué documentos subsanar? | **En el modal, sí** (las piezas del grupo se listan bien). **En la tarjeta, no** cuando el SGC pide documentos nuevos: solo dice «Se solicita documentos: Falta adjuntar: Se solicita documentos.» |
| ¿La UI es amigable? | **Regular.** Hay contradicciones (documento observado con check verde y «Recibido»), botones duplicados, conteos que no cuadran, jerga «SGC» y mensajes falsos («La observación fue subsanada») en rechazos sin observaciones. |

## Estado de las correcciones (29-nov)

B1–B6 corregidos (commit `306cd736`). B8 se corrigió de paso: el aviso solo nombra observaciones abiertas. Detalle en `docs/06-operacion/bitacora-correccion-adjuntos-agrupados-sgc.md` §10. Siguen pendientes B7, B9, B10 y las deudas D1–D10.

**Segunda corrida en QA (29-nov, `306cd736`):** se borraron y volvieron a sembrar los 30 escenarios y se capturó otra vez lo que ve cada cliente. Los 30 webhooks respondieron 200.

| Bug | Antes | Ahora en QA |
|---|---|---|
| B1 | Motivo cortado a 500 en 7 escenarios | Motivo completo guardado (1.100, 1.263, 869 y 870 caracteres) y visible entero en la tarjeta, el modal y *Ver detalle* en los 28 escenarios con motivo para el cliente (S24 es una devolución interna y, como corresponde, no se muestra) |
| B2 | — | No reproducible en QA (contratos ficticios: la consulta al SGC falla). Cubierto con tests y con el formato real de `lastReturn` en prod |
| B3 | S22/S23: «La observación fue subsanada» + «Solicitar nueva revisión» | Observación del contrato «devolvió el trámite sin marcar documentos» y, en S22, el motivo del rechazo. Ya no aparecen ni el mensaje falso ni el botón |
| B4 | «Se solicita documentos: Falta adjuntar…» | La tarjeta lista cada pieza pendiente (todas las piezas en los 11 escenarios con grupo; 8/8 en S30) |
| B5 | S14/S15 sin comentario | Muestran «Falta enviar: …» del revisor |
| B6 | «Subsanar contrato» sin contexto | Muestra la observación y el comentario completo (S03, S04, S09, S25, S26) |
| B8 | Ronda 2 listaba el contrato ya resuelto | El aviso de la ronda 2 solo nombra la Vigencia (S28) |

**Corrección (29-nov, tarde):** los webhooks del SGC volvieron a llegar el 25-nov (215 avisos atrasados de golpe); no siguen cortados. Esos avisos atrasados generaron 22 alertas falsas a 16 clientes. Ver la bitácora §11.

Siguen visibles en esta corrida: D1 (S30 dice «observó un documento» y pide 8), D8 (un rechazo se lee como «observó» con badge «Observado»), D4 (cinco botones) y los textos sin tildes del aviso («El area revisora observo… reenvia»).

## Quinta corrida en QA (30-nov, `1c89e87f`): tarea completa del cliente en 43 escenarios

**Método nuevo** (`scripts/e2e-sgc-qa/completar.mjs` + `verificar-bd.mjs`): por escenario, el cliente sube cada archivo observado, pulsa *Enviar documentos*, firma el contrato corregido con *Firmar automáticamente* (sube su firma PNG si no la tiene) y se verifica que *Solicitar nueva revisión* quede habilitado. No se pulsa (reenvía al SGC). Luego la BD de QA confirma que cada observación abierta tiene su archivo nuevo vinculado (`sgc_piece_id` en piezas, `sgc_observation_id` en anexos, contrato firmado nuevo si el contrato está observado).

**Resultado:** 38 de 43 terminan la subsanación y la BD cubre todas sus observaciones; 5 no piden acción y no muestran ninguna (S24, S31, S35, S37, S43).

**Cobertura contra el código del SGC** (inventario de `iimp-projects/sistema-gestion-contratos`, contrastado con prod en solo lectura):

| Variante que el SGC puede emitir | En prod | Escenarios |
|---|---|---|
| `returned` con cambio documental a origen (`return-to-sender`) | 71 | S01–S30, S33, S34, S38 |
| `returned` a etapa interna con cambio / `restart-forward` | 1 / 1 | S32 |
| `returned` sin cambio documental (`observations: []`, count ≥ 1) | 5 | S24, S37 |
| Retroceso administrativo («Corrección administrativa:») tras aprobado | sí (27-oct) | S31 |
| Reaviso / «Corregir lo pedido» (`resent: true`, sin `strategy` ni `step`) | 15 | S39, S40 |
| Plantillas de `message`: «Corrige el contrato», «Corrige el adjunto», «Falta enviar», «Falta completar los adjuntos de» (son las 4 únicas del código) | 57 / 61 / 24 / 15 | todas |
| Título = nombre de archivo | 51 de 157 | S03, S04, S12, S13, S27, S38 |
| Grupo con piezas aceptadas parcialmente | solo vía GET | S33 |
| `rejected` (solo `reason`, `round`, `step`; nunca observaciones) | 2 | S22, S42 (S21, S36 con variantes defensivas) |
| `started` con «Aceptar lo recibido» (`acceptedWithMissing`) | 6 | S41 |
| `approved`/`completed` con `finalization` `finalized`/`active` | 147 | S31, S35 |
| `completed` con `finalization: pending-signature` | 0 | S43 |
| Evento atrasado | sí (25-nov) | S35 |

**No se puede probar en QA:** el envío real al SGC al pulsar *Solicitar nueva revisión* y los estados que decide el GET (S31, S35, S41, S43), porque los contratos de prueba no existen en el SGC de QA (GET 404). Esos tramos están cubiertos por tests unitarios.

**Deudas de UI vistas (no bloquean):** tras subir la firma PNG por primera vez, el aviso rojo «sube la firma PNG de…» sigue visible y hay que pulsar *Cerrar* para que la firma continúe; «Obligatorios para la revision del area legal» sin tildes; en un rechazo sin observaciones (S42) el texto implícito dice «devolvió el trámite».

## Cuarta corrida en QA (29-nov, `32499bb6`): 38 escenarios con siembra fiel a prod

La siembra ahora registra los documentos enviados al SGC (`sgc_documento`) y deja los anexos originales sin `sgc_document_id`, como en prod (S01 y S02 lo conservan a propósito). Los 46 webhooks respondieron 200; 42 capturas (38 escritorio + 4 móvil) sin errores.

| Corrección | Resultado en QA |
|---|---|
| N1 «Aprobado» con Legal revisando | S24 y S37 muestran **«En revisión legal»**. S31 y S35 (aprobados por el SGC) siguen «Aprobado» |
| D8 rechazo | S21, S22 y S36: tarjeta «El área legal rechazó tu solicitud…» y aviso «Solicitud rechazada por el área legal» con el motivo |
| B7 original como corrección | S01/S02: «Archivo 1 Pendiente» y «Subir versión corregida» activo |
| N2/N3 (retroceso, `workflow.started`) y evento atrasado | Van al GET; en QA el contrato es ficticio (404): sin cambios y error en el inbox. En prod el GET responde |
| Botones | Con la siembra real ya no aparece «Adjuntar documentos» (como en prod): 3 acciones en vez de 4–5 |

**Correcciones al veredicto anterior:** B9, parte de D4 y el B7 visto eran artefactos de la siembra; B10 era un artefacto de encadenar rondas sin firma (ver bitácora §12).

**Deuda de UI que sigue (real):** D1 (conteo «observó un documento» con 2–8 pedidos), D2 (contrato con nombre de archivo del SGC), D3 (textos repetidos), D5 («El SGC pide 1 archivo para este grupo» en observaciones individuales, avisos sin tildes), insignia «Observado» en un rechazo, D9 (`en_evaluacion`), D10 y, en el modal, el check verde de «Documentos requeridos» en un documento observado.

### Correcciones tras la cuarta corrida (D1, D2, D5 y S38; pendientes de verificar en QA)

- **S38 (bloqueante, vista al revisar D5):** con solo el contrato observado y un comentario que pide otro anexo (ISC/EXCELLENCE), el modal decía «adjúntalo con *Adjuntar documentos*», pero ese botón no aparece en esa etapa y el modal de contrato no muestra anexos: el cliente no podía subir la vigencia. Ahora la tarjeta y *Ver detalle* muestran **Subir / reemplazar documentos** y en ese modal cada anexo tiene **Reemplazar**. El servidor ya enviaba lo subido tras la devolución vigente (`esExtra`).
- **D1:** la acción requerida cuenta archivos pedidos (piezas del grupo, `expectedDocuments`), no observaciones: «El área legal pide 3 documentos», «observó el contrato y pide 2 documentos». «Te piden 1 archivo» en singular.
- **D2:** un título del SGC que es nombre de archivo (`1792432546914_b2vsyy.pdf`, `contrato-…-<timestamp>.pdf`) se muestra como el requisito local o «Contrato de separación de stand», y el mensaje deja de repetir el archivo. Solo presentación: los vínculos siguen usando el título crudo.
- **D5:** sin «SGC» ni «para este grupo» ante el cliente (la línea de conteo solo aparece si se piden 2 o más archivos), tildes en tarjeta, modal, aviso y correo; «para que la administración lo reenvíe al SGC» era falso (el cliente pulsa *Solicitar nueva revisión*).

## Tercera corrida en QA (29-nov, noche, `cbc1c2f9`): 38 escenarios

**Base de prod (solo lectura):** los 11 expedientes observados reales de hoy (EXCELLENCE, EMEMSA, SEPROCAL, UTECO, AMERICORP, FORUS, JM, TECHBRAND, ISC, CHEMTRADE, SHANOC) con su GET del SGC, y los 95 webhooks de devolución o rechazo recibidos. Patrones nuevos desde el 25-nov: retroceso administrativo (4), devolución a etapa interna (6), `restart-forward` (1) y el mensaje de grupo actual «Falta completar los adjuntos de «X».» (15 de 15 grupos actuales).

**QA:** S01–S30 (casos antiguos y actuales; los grupos ahora usan el mensaje actual y S14 conserva el viejo) y S31–S38 (casos nuevos). Los 46 webhooks respondieron 200. Por cliente se abrió cada acción por separado, *Ver detalle* y todas las alertas; móvil en S05, S22, S33 y S38.

### Funciona (verificado)
- B1–B6 y B8 siguen corregidos: comentario completo, piezas listadas, «Falta enviar» visible, «Subsanar contrato» con contexto y aviso solo con lo abierto.
- S33: una pieza ya aceptada no se vuelve a pedir. S34: faltante individual con el formato actual. S32: devolución `restart-forward` igual que una normal.
- S35: un webhook atrasado sobre un trámite aprobado no cambia nada ni avisa. S24 y S37: devoluciones internas sin acción ni alerta.
- S38 (EXCELLENCE de hoy): se ve el comentario y la indicación de adjuntar la Vigencia antes de firmar (escritorio y móvil).

### Bugs
| # | Sev. | Hallazgo | Escenarios |
|---|---|---|---|
| N1 | **Alta (nuevo)** | Insignia verde **«Aprobado»** mientras el área legal sigue revisando. Un trámite en revisión se ve igual que uno aprobado por el SGC. | S24, S31, S35, S37 |
| N2 | Media (nuevo) | **Retroceso administrativo tras aprobar** (`requiresDocumentChange: false`, «Corrección administrativa:»): el expediente sigue `active` hasta la siguiente sincronización y la orden de pago queda generada. En prod ocurrió 2 veces (27-oct). | S31 |
| N3 | Media (nuevo) | `workflow.started` no se procesa: si el SGC abre otra ronda sin pasar por nuestro reenvío, las observaciones previas siguen abiertas. Un rechazo en la ronda 2 muestra la observación del contrato de la ronda 1, y su aviso dice «Documentos: Documentos de la solicitud». | S36 |
| B7 | Media | Sigue: checks verdes y «Archivo 1 ✓ Recibido» junto a «Te piden 2 archivos; llevas 0». | 12 escenarios con anexo observado |
| B9 | Media | Sigue: *Ver detalle* pide «Adjuntar documentos» y el modal dice «Sin ellos no se puede enviar el trámite» con todo cargado. | Todos |
| B10 | Media | Confirmado: en la ronda 2, con el contrato ya resuelto, «Firmar contrato corregido» pide volver a firmar. | S28 |

### Deudas de UI vistas en esta corrida
- **D8:** un rechazo dice «observó un documento… Corrígelo y solicita una nueva revisión» (y en S22 «devolvió el trámite») junto a «Se rechaza la solicitud…», con insignia «Observado» (S21, S22, S36).
- **D1:** el conteo no cuadra: «observó un documento» con 2 a 8 archivos pedidos (S05–S08, S10–S12, S14, S21, S30, S33).
- **D2:** el contrato aparece con el nombre de archivo del SGC («1792432546914_b2vsyy.pdf») en S38, caso real de hoy.
- **D5:** «El SGC pide 1 archivo para este grupo» en todos los modales; «TE PIDEN 1 ARCHIVOS»; avisos sin tildes («El area revisora observo… reenvia»).
- **D3:** «Carta poder simple: Falta enviar «Carta poder simple».» (S34). **D4:** 4–5 botones (móvil). **D9:** «en_evaluacion».

### Límites de la prueba
QA no puede probar el reenvío al SGC (los contratos sembrados son ficticios y el GET responde 404), la pantalla de pago tras la aprobación (la orden no se generó en las solicitudes clonadas) ni los correos (`RESEND_API_KEY` vacío).

### Prod (solo lectura, 29-nov)
- 6 de los 11 observados reales siguen con el motivo guardado cortado a 500 (o 240) aunque el SGC ya trae el completo: la corrección se aplica en la siguiente corrida del cron (la última fue a las 16:53 UTC, antes del deploy).
- 25 expedientes de solicitudes inactivas de septiembre dan 404 en el SGC y el cron los sigue consultando.
- Siguen las 22 alertas falsas del 25-nov (limpieza pendiente de autorización).

## Bugs

| # | Severidad | Hallazgo | Escenarios | Impacto en prod |
|---|---|---|---|---|
| B1 | **Alta** | **El comentario se corta a 500 caracteres.** `devolucion_motivo` es `VarChar(500)` y el webhook y la sincronización recortan a 500. El corte cae a mitad de palabra y sin «…» («…en su vigencia de», «…Gerente Co»). | S05, S07, S08, S10, S11, S13, S21 | Al menos 7 expedientes con motivo de 500 exactos (EMEMSA, FORUS, JM, UTECO, BOART, CHEMTRADE, AMERICORP). |
| B2 | **Alta** | **El SGC ya expone el motivo completo y no lo usamos.** El `GET /contracts/{id}` trae `lastReturn { returnId, reason, requiresDocumentChange, occurredAt, resolvedAt }` con el texto **sin recorte** (hasta 1.300 caracteres). Hoy leemos `history[]`, que llega cortado a 240. Entre el 12 y el 25-nov no llegaron webhooks y los clientes vieron el comentario recortado (corrección 29-nov: los webhooks volvieron el 25-nov). | (prod) | Los 14 expedientes reales consultados traen `lastReturn` (los 2 restantes son pruebas internas sin contrato en el SGC). Ejemplo: COMISUB, «Actualizar la ficha RUC y vigencia de poder, procurar que no supere el plazo de 3 meses de antiguedad.» completo. |
| B3 | **Alta** | **Rechazo o devolución sin observaciones muestra «La observacion fue subsanada. Puedes reenviar tu solicitud.»** y habilita «Solicitar nueva revisión». El motivo del rechazo no aparece en la tarjeta; solo dentro de *Ver detalle*. | S22 (rechazo con motivo), S23 (sin motivo ni observaciones) | Riesgo de reenvío sin corregir. |
| B4 | **Alta** | **La tarjeta no dice qué documentos nuevos se piden.** Con un grupo del SGC solo muestra «Se solicita documentos: Falta adjuntar: Se solicita documentos.». Las piezas («Vigencia de poder ACTUALIZADA del Gerente general…», «DNI en PDF…») solo se ven al abrir el modal. Lo mismo en la alerta. | S05–S08, S10–S12, S14, S15, S21, S30 | 7 expedientes abiertos hoy con grupo (EMEMSA, FORUS, SEPROCAL, JM, UTECO, SHANOC, AMERICORP). |
| B5 | **Alta** | **Un motivo que es solo «Falta enviar: X; Y» se oculta** porque `esMensajeAutomaticoSgc` lo toma por texto automático. Unido a B4, la tarjeta no dice nada útil. | S14, S15 | HIDROSTAL («Falta enviar: Vigencia de Poder de …; DNI de …»), CERTIMIN. |
| B6 | **Alta** | **El modal «Subsanar contrato» no muestra qué observó el área legal ni el comentario.** Cuando el SGC marca el contrato pero en realidad pide otro documento, el cliente vuelve a firmar el mismo contrato sin enterarse. | S03, S04, S09, S25, S26 | ISC y EXCELLENCE: contrato observado, el comentario pide nueva Vigencia de Poder. |
| B7 | Media | **El documento observado aparece como cumplido en el modal de anexos:** check verde en «Documentos requeridos» y «Archivo 1 ✓ Recibido» dentro del grupo, mientras arriba dice «Te piden 1 archivo; llevas 0». El botón «Subir versión corregida» se ve con bajo contraste, como deshabilitado. | S01, S02, S13, S16, S17 | Todos los anexos observados. |
| B8 | Media | **La alerta incluye observaciones ya resueltas.** En la ronda 2 dice «observó 2 documento(s): Contrato…; Vigencia…» cuando solo la vigencia sigue abierta. El webhook arma la lista sin filtrar `resolved`. En un rechazo sin documentos dice «observó 1 documento(s)… Documentos: Documentos de la solicitud». | S28, S22 | Rondas 2+ (SCANIA, CHEMTRADE, BOART, UTECO). |
| B9 | Media | **Falso «Acción requerida: Adjuntar documentos»** en *Ver detalle* («adjunta Ficha RUC, Vigencia de Poder y DNI…») y banner «Obligatorios… Sin ellos no se puede enviar el trámite» en el modal, aunque los tres ya están cargados. | Todos | Todos los clientes en revisión legal. |
| B10 | Media (a confirmar) | Tras la ronda 2, con la observación del contrato ya resuelta, sigue el botón **«Firmar contrato corregido»** (contrato regenerado en la ronda 1). | S28 | Rondas sucesivas. |

## Deudas de UI

| # | Hallazgo | Escenarios |
|---|---|---|
| D1 | **El conteo no cuadra con lo que se pide:** «El área legal observó 2 documentos» con contrato + grupo de 3 piezas; «observó un documento» cuando el grupo pide 3 u 8 archivos. | S05, S06, S11, S30 |
| D2 | **Títulos que son nombres de archivo o hashes** («1792438739402_885vb6.pdf: Corrige el adjunto «1792438739402_885vb6.pdf»…»). El `documentId` sí apunta a nuestro documento (DNI, Vigencia), así que podemos mostrar el requisito local. | S03, S04, S12, S13, S27 |
| D3 | **Texto redundante:** el título se repite dentro del mensaje automático, «Area legal: Falta adjuntar: Se solicita documentos.» se repite dentro del grupo y un título largo aparece dos veces seguidas. | Todos; S30 |
| D4 | **Exceso de botones:** «Adjuntar documentos» y «Subir / reemplazar documentos» abren el mismo modal, a lo que se suman «Firmar contrato corregido» y el deshabilitado «Falta corregir documentos». En móvil son 5 botones apilados. | Todos |
| D5 | **Microcopy:** el modal dice «se subsana aparte con *Subsanar observación*», pero el botón se llama «Firmar contrato corregido». Jerga «SGC» al cliente («El SGC pide 2 archivos…», «para que la administración lo reenvíe al SGC»). «TE PIDEN 1 ARCHIVOS» (plural y en mayúsculas). Faltan tildes: «La observacion», «Area legal», «El area revisora observo… reenvia». | Todos |
| D6 | **«Comentario del área legal» muestra el resumen automático** con nombres internos de archivo cuando el revisor no escribió comentario («Corregir el contrato (contrato-674-677.pdf · versión 1). Falta enviar: …»). | S06 |
| D7 | **Ver detalle repite el motivo** dos o tres veces (bloque de anexos, bloque de contrato con el texto crudo «Adjuntos a corregir… Comentario:» y «Estado de revisión»). | S03, S05 |
| D8 | **Un rechazo se ve igual que una observación:** la tarjeta dice «observó» y el badge «Observado». | S21, S22 |
| D9 | «Estado del stand: **en_evaluacion**» se muestra con el enum crudo. | Todos |
| D10 | El chip «Area legal» del flujo es azul neutro aunque esté observado o rechazado. | Todos |

## Lo que funciona bien

- La firma del webhook, la idempotencia y el procesamiento de los 30 eventos funcionan, sin errores.
- En el modal, los grupos v11 listan cada pieza con su botón «Adjuntar» (S05–S08, S30).
- Las observaciones resueltas no se muestran en la tarjeta (S10, S11, S28).
- Se repara el `�` en títulos (S08) y se respetan los saltos de línea del comentario (S09, S11).
- El HTML del SGC se muestra escapado; `<script>` no se ejecuta (S29).
- Una devolución interna (`requiresDocumentChange: false`) no le pide nada al cliente (S24).

## Recomendación (orden sugerido)

1. **B2 + B1:** leer `lastReturn.reason` en la consulta y la sincronización (con prioridad sobre `history[]`) y ampliar `devolucion_motivo` a `Text`. Si alguna vez hay que recortar, cortar por palabra con «…». Así se corrige el comentario de todos los clientes de prod sin esperar los webhooks. Actualizar el pedido al SGC: la opción 2 ya existe; solo falta reactivar los webhooks.
2. **B4 + B5 + D1:** en la tarjeta y en la alerta, listar las piezas del grupo («Debes subir: • Vigencia de poder… • DNI…») y contar archivos, no observaciones. No ocultar un motivo «Falta enviar:» escrito por el revisor.
3. **B3 + D8:** con devolución o rechazo sin observaciones, mostrar el motivo y un texto propio («El área legal rechazó / devolvió tu trámite: …»), nunca «fue subsanada».
4. **B6:** mostrar el comentario y las observaciones dentro de «Subsanar contrato».
5. **B7, B8, B9, B10** y luego las deudas D2–D10.

## Datos de prueba en QA

Quedan sembrados para revisión manual: clientes `e2e-r01..r30@example.invalid` (contraseña de prueba en `scripts/e2e-dd-qa/ronda7.mjs`), una solicitud cada uno, marcada `E2E-OBS-Sxx` en la razón social. Para borrarlos: `node scripts/e2e-sgc-qa/subir.mjs limpiar`.
