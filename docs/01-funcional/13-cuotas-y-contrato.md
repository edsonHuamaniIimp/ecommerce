# Cuotas y cronograma de pagos del contrato

> Fuente: `src/lib/shared/utils/cuotas.ts`,
> `src/application/contratos/contrato-service.ts`,
> `src/application/empresas/empresa-service.ts`,
> `src/components/plano/reserva/step-pagos.tsx`,
> `src/components/empresas/configurar-cuotas-empresa-modal.tsx`.
> Relacionado: [plan-contrato-cronograma-2027.md](../00-inicio/plan-contrato-cronograma-2027.md).

## 1. Objetivo

Definir las reglas de negocio de las cuotas del contrato de exhibición, tanto para el
**cronograma estándar** como para el **cronograma personalizado por empresa**, y cómo
se trasladan al contrato y a los procesos de regeneración.

## 2. Dos tipos de configuración

| Tipo | Quién define las fechas | Quién define los porcentajes | Dónde se usa |
|---|---|---|---|
| Estándar | Sistema (hitos PERUMIN 38) | Sistema, según modalidad 1/2/3 | Empresas sin configuración personalizada |
| Personalizada | Administrador en `/dashboard/empresas` | Administrador; el cliente solo visualiza | Empresas con configuración activa |
| Personalizada legacy | Administrador | Cliente en el wizard | Configuraciones antiguas sin `porcentajes` |

La configuración personalizada se guarda por empresa en `empresa.config_cuotas`:

```json
{
  "maxCuotas": 3,
  "fechas": ["2026-11-15", "2027-02-15", "2027-06-15"],
  "porcentajes": [50, 25, 25]
}
```

- `maxCuotas`: cantidad exacta de cuotas configuradas por el administrador. Puede ser
  **N cuotas** (1 a 9, límite del API del IIMP). El wizard estándar sigue limitado a 3.
- `fechas`: una fecha ISO por cuota, estrictamente futura, válida y en orden ascendente.
- `porcentajes`: opcional. Si existe, debe tener una entrada por cuota, sumar 100% y
  queda fijo para el cliente. Si se omite, se conserva el comportamiento legacy: el
  cliente distribuye los porcentajes.
- `null`: la empresa usa el cronograma estándar.

## 3. Cronograma estándar

### 3.1 Hitos

| Hito | Fecha |
|---|---|
| A | 2026-11-15 |
| B | 2027-01-15 |
| C | 2027-02-15 |
| D | 2027-03-15 |
| E | 2027-06-15 |

### 3.2 Regla de selección

Se usa el primer cronograma cuyas fechas sean **estrictamente posteriores** a la fecha
de reserva (hora `America/Lima`). Si la reserva cae en un hito, ese hito no se usa.

**Acuerdo PERUMIN 38 (correo de Finanzas del 17-12-2026):** las solicitudes hasta el
**15/05/2027** pueden ir en 2 cuotas; desde el **16/05/2027** solo en 1 cuota. Cuando ya
no queda un hito fijo, el cronograma se calcula desde la fecha de la solicitud
(`CUOTAS_DIAS_PLAZO_RELATIVO` = 30 días, tope `CUOTAS_FECHA_MAXIMA` = 15/07/2027).
Las excepciones las autoriza la gerencia con el cronograma personalizado (Modalidad 4).

**3 cuotas (40% / 30% / 30%)**

| Reserva | Cuota 1 | Cuota 2 | Cuota 3 |
|---|---|---|---|
| Antes del 2026-11-15 | 2026-11-15 | 2027-02-15 | 2027-06-15 |
| 2026-11-15 al 2027-01-14 | 2027-01-15 | 2027-03-15 | 2027-06-15 |
| Desde el 2027-01-15 | No disponible | — | — |

**2 cuotas (50% / 50%)**

| Reserva | Cuota 1 | Cuota 2 |
|---|---|---|
| Antes del 2026-11-15 | 2026-11-15 | 2027-06-15 |
| 2026-11-15 al 2027-01-14 | 2027-01-15 | 2027-06-15 |
| 2027-01-15 al 2027-03-14 | 2027-03-15 | 2027-06-15 |
| 2027-03-15 al 2027-05-15 | Solicitud + 30 días | 2027-07-15 |
| Desde el 2027-05-16 | No disponible (solo 1 cuota) | — |

**1 cuota (100%)**

| Reserva | Cuota única |
|---|---|
| Antes del 2026-11-15 | 2026-11-15 |
| 2026-11-15 al 2027-06-14 | 2027-06-15 |
| 2027-06-15 al 2027-07-14 | Solicitud + 30 días, sin pasar el 2027-07-15 |
| Desde el 2027-07-15 | No disponible |

### 3.3 Reglas de UI

- En empresas sin configuración personalizada, el cliente solo ve tres botones: 1 cuota
  100%, 2 cuotas 50/50 y 3 cuotas 40/30/30.
- Las modalidades sin fechas futuras se muestran deshabilitadas.
- El cliente no edita porcentajes ni fechas en el modo estándar.
- El servidor recalcula el cronograma y rechaza cualquier fecha o porcentaje distinto.

## 4. Cronograma personalizado (Modalidad 4)

### 4.1 Configuración del administrador

En `/dashboard/empresas`, el icono de calendario abre el modal **“Fechas de pago”**:

- Agrega cuotas hasta el máximo permitido (N; tope 9 del IIMP) o quita cuotas.
- Define una fecha y un porcentaje por cuota.
- Las fechas deben ser futuras, válidas y ascendentes.
- Los porcentajes deben ser mayores a 0, sumar 100% y respetar hasta 2 decimales.
- “Usar cronograma estándar” elimina la configuración (`configCuotas = null`).
- Guardar exige permiso `empresas:manage` (o `admin:full`) y usa
  `POST /api/empresas/configurar-cuotas` con `{ id, configCuotas }`.

La configuración puede cambiarse en cualquier momento. Una configuración nueva **no
reescribe** contratos ya generados: esos usan el snapshot del plan guardado en la
solicitud.

### 4.2 Experiencia del cliente

Si la empresa tiene una configuración válida:

- El wizard muestra **solo** el cronograma personalizado, no los botones estándar.
- El cliente ve las cuotas, fechas y porcentajes definidos por el administrador.
- Si la configuración incluye `porcentajes`, el cliente **no los edita**; solo revisa
  el cronograma. Las fechas también son de solo lectura.
- Si la configuración es legacy (sin `porcentajes`), el cliente solo edita los
  porcentajes; las fechas siguen siendo de solo lectura.
- El monto de cada cuota se calcula en el servidor a partir del precio del stand.
- El contrato marca **Modalidad 4** y contiene el cronograma con los porcentajes y las
  fechas definidos por el administrador.

Si la configuración no existe, está incompleta o sus fechas ya vencieron, el wizard usa
el cronograma estándar.

### 4.3 Validación del servidor

- El servidor no confía en las fechas ni en los porcentajes del cliente.
- Para una empresa con configuración válida, exige que la cantidad de cuotas y las
  fechas coincidan exactamente con `configCuotas`.
- Si `configCuotas.porcentajes` existe, exige además que cada porcentaje coincida
  exactamente con el configurado.
- En `/api/reservas/crear` la validación se ejecuta **antes** de cambiar el estado de
  los stands, para no dejar una solicitud inválida con el stand bloqueado.
- Para una empresa sin configuración, exige una modalidad estándar exacta.
- Los planes históricos persistidos se aceptan aunque sus fechas ya hayan pasado
  (regeneración de contratos antiguos).

## 5. Contrato

El Anexo 2 contiene las cuatro modalidades:

1. **Modalidad 1:** 100%.
2. **Modalidad 2:** 50% / 50%.
3. **Modalidad 3:** 40% / 30% / 30%, con el texto legal oficial.
4. **Modalidad 4:** cronograma personalizado según configuración del cliente.

Solo se marca con `X` la modalidad aplicada. Después de las modalidades se imprime el
bloque **“Cronograma de pagos seleccionado”** con una fila por cuota:

```text
Cuota 1: 50% del total - US$ 2,950.00 - vence: 15/11/2026
Cuota 2: 25% del total - US$ 1,475.00 - vence: 15/02/2027
Cuota 3: 25% del total - US$ 1,475.00 - vence: 15/06/2027
```

Las fechas del texto legal de la Modalidad 3 (30/45 días hábiles) se mantienen y
conviven con las fechas fijas del cronograma. Legal aprobó esta coexistencia.

### 5.1 Fechas ocultas al cliente (acuerdo PERUMIN 38, 17-12-2026)

Las solicitudes **regulares nuevas** se crean con `solicitud.ocultar_fechas_cuotas = true`
(`ocultaFechasCuotasAlCrear`). En ellas el cliente ve solo el **porcentaje y el monto** de
cada cuota:

- Contrato (Anexo 2, ES/EN): `Cuota 1: 50% del total - US$ 2,950.00` (sin `- vence:`).
- Wizard de reserva (pasos Cuotas y Confirmar) y **Mis pagos**: sin fecha de vencimiento
  ni conteos de días que la delaten.

Las fechas se siguen guardando y usando internamente (SIE, ventana de 30 días para pedir
factura, cobranza) y la administración las ve en Solicitudes y Facturación. Las solicitudes
anteriores (`false`) y las administrativas (pabellones, stands y auspicios) siguen
mostrando sus fechas.

## 6. Persistencia y regeneración

- Al generar el contrato se guarda el snapshot en `solicitud.plan_cuotas`:
  `{ modalidad, cuotas: [{ numero, porcentaje, monto, fechaVencimiento }] }`.
- La generacion definitiva (desde la bandeja del revisor), la firma digital, la regeneracion
  desde la plantilla y la regeneración tras una observación usan **ese snapshot**.
- No se recalcula el plan desde la configuración actual de la empresa al regenerar:
  cambiar las fechas de la empresa no altera un contrato ya generado.
- La modalidad persistida manda para el marcado del contrato; un plan personalizado de
  3 cuotas sigue siendo Modalidad 4 aunque sus porcentajes coincidan con 40/30/30.
- La eliminación de la configuración de la empresa no rompe contratos existentes.

### 6.1 Cambiar las cuotas desde Solicitudes

En las bandejas de Solicitudes (stands regulares) y Solicitudes PI (pabellones) el botón **Editar cuotas** cambia fechas y montos **antes de que
apruebe el Asociado**, sin adenda. El total no cambia y la solicitud conserva su estado.

- **Cuándo:** solicitud activa, no rechazada, sin aprobación del Asociado y fuera del SGC.
- **Ya en Facturación (también la anticipada):** se puede mientras no tenga movimientos: ninguna cuota pagada, con
  voucher o con factura solicitada, programada, intentada (aunque el SIE la rechazara) o emitida, sin registro en el
  SIE y con la facturación pendiente. El editor parte de las cuotas de Facturación y, al guardar, también las
  reemplaza (lo que el cliente ve en Mis pagos); el cambio queda en el historial de Facturación. Si al guardar alguien
  ya pagó o pidió la factura, no se cambia nada. Con movimientos, las cuotas se cambian en Facturación, con adenda.
  Si el total de Facturación no coincide con el de la solicitud, tampoco se edita desde aquí.
- **Reglas:** de 1 a 9 cuotas, porcentajes enteros (la última recibe el saldo), fechas ascendentes, una fecha nueva vence
  entre hoy y el 15/07/2027, motivo obligatorio.
- **Pabellones (Solicitudes PI):** nacen en Facturación, así que se editan allí mientras no haya movimientos. Admiten el
  **monto exacto con IGV** de cada cuota (p. ej. el de la orden de compra del operador); la última recibe el resto. Si el
  monto sale de un porcentaje (60/40), el plan sigue por porcentaje; si no, se guarda por monto (`modoCuotas: monto`) y
  el porcentaje del contrato es informativo. Al SIE viajan los importes exactos, con el porcentaje entero solo como
  referencia, pero **falta que el SIE los acepte en pabellones**: la pantalla avisa y, mientras tanto, «Solicitar
  factura» puede volver rechazada (`docs/05-integraciones/pedido-sie-cuotas-por-monto-pabellones.md`).
- **Contrato:** se genera uno nuevo con esas cuotas. Si ya estaba firmado, esa firma pasa al historial y hace falta
  otra: el cliente firma en Mis solicitudes (recibe un aviso en la campana) o el Asociado sube el contrato firmado
  desde Revisar. Si el contrato vigente se subió como archivo, se reemplaza por el de la plantilla (la pantalla avisa).
- **Todo o nada:** si la generación del contrato falla, no se guarda ningún cambio.
- **Historial:** cada cambio guarda la versión anterior, quién, cuándo y por qué (`solicitud_cuota_version`), y se ve
  en el editor y en el historial de la solicitud.

### 6.2 Stands y auspicios: cuotas por porcentaje o por monto exacto

En el paso **Condiciones** de `/dashboard/solicitud-auspicios` y en **Editar reserva** de la bandeja, el selector
**Cuotas por** define cómo se fijan las cuotas:

- **Porcentaje** (por defecto): porcentaje con 2 decimales; el monto con IGV sale del total y la última cuota absorbe
  el redondeo.
- **Monto exacto:** se escribe el monto **sin IGV** de cada cuota; el IGV y el porcentaje (informativo) se calculan y la
  última recibe lo que falta. Los montos deben sumar exactamente el neto. Las cuotas viajan con `montoNeto`, el plan se
  guarda con `modoCuotas: monto` y al SIE van esos importes al centavo (el porcentaje entero es solo referencia).

Ejemplo: neto 192,600 en 100,050 + 92,550. Por porcentaje lo más cercano es 51.95 % = 100,055.70; por monto exacto
queda 100,050.00 + 18,009.00 de IGV. «Editar reserva» reabre el plan con el modo guardado. Pabellones internacionales y
regulares no tienen el selector.

## 7. Reglas de permisos

| Acción | Permiso |
|---|---|
| Ver configuración de empresas | `empresas:view` |
| Configurar fechas y porcentajes de pago | `empresas:manage` o `admin:full` |
| Ver su cronograma | Cliente titular de la solicitud |
| Editar porcentajes | Solo si la configuración es legacy (sin `porcentajes`) |
| Generar/regenerar contrato | Titular o admin según estado de la solicitud |
| Cambiar cuotas desde Solicitudes | `admin:full`, `solicitudes:upload` o revisor Asociado |

## 8. Casos límite

- **Reserva el mismo día de un hito:** la fecha debe ser estrictamente posterior; se usa
  el siguiente cronograma o se oculta la modalidad.
- **Sin fechas futuras:** la modalidad no se ofrece; el cliente debe contactar a
  Facturación del IIMP.
- **Configuración personalizada con fechas inválidas:** se ignora y se usa el estándar.
- **Configuración legacy sin porcentajes:** el cliente puede editar los porcentajes;
  al guardar desde el administrador, la configuración pasa a porcentajes fijos.
- **Cliente envía fechas o porcentajes manipulados:** el servidor responde 400 y no
  crea la solicitud.
- **Configuración cambiada después de reservar:** el contrato conserva el snapshot.
- **Plan legacy con fechas pasadas:** se puede regenerar el contrato histórico.
- **Sin plan persistido:** la regeneración falla con un mensaje claro; no inventa cuotas.

## 9. Pruebas de referencia

- `src/lib/shared/utils/__tests__/cuotas.test.ts`
- `src/application/contratos/__tests__/contrato-service.test.ts`
- `src/application/reservas/__tests__/reserva-service.test.ts`
- `src/validators/__tests__/contratos.validator.test.ts`
- `src/validators/__tests__/empresas.validator.test.ts`
- `src/application/empresas/__tests__/empresa-service.test.ts`
