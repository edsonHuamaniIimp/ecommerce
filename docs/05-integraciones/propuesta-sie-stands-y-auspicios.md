# Solicitud de factura de **stands y/o auspicios** en `POST /stands/reserva` — tipos de envío al SIE

> Para: desarrollo del SIE (IIMP). De: ContratosStands.
> Contexto: [integracion-reserva-iimp.md](./integracion-reserva-iimp.md) (contrato actual),
> [propuesta-reserva-sie-moneda-descuentos-requisitos.md](./propuesta-reserva-sie-moneda-descuentos-requisitos.md)
> (campos extendidos de solicitudes internas, ya acordados),
> [acuerdo-integracion-facturacion.md](./acuerdo-integracion-facturacion.md) y
> [api-facturacion-entrante.md](./api-facturacion-entrante.md) (notificación SIE → web).
> Estado: **propuesta, aún no habilitada**. La web ya arma y valida este envío, pero no llama al SIE hasta que se
> acuerde el contrato (bandera `SIE_AUSPICIOS_HABILITADO`, hoy apagada; ver §8).

## 0. Resumen: qué enviamos (lectura rápida)

Mismo `POST /stands/reserva` de siempre. **No cambia nada de lo vigente**; solo cuando el contrato incluye auspicios
(`Origen.TipoSolicitud = "RESERVA_EMPRESA_AUSPICIO"`) se agregan estos campos, todos opcionales:

| Campo | Qué lleva |
|---|---|
| `TipoEnvio` | `STANDS`, `AUSPICIOS` o `STANDS_Y_AUSPICIOS`. |
| `Stands` | Los de siempre; `[]` si solo hay auspicios. |
| `Auspicios[]` | `Codigo`, `Nombre`, `Tipo`, **`PrecioLista`, `DescuentoPorcentaje`, `DescuentoMonto`, `PrecioNeto`** (como `StandsDetalle`), `BaseImponible` (= `PrecioNeto`), `Igv`, `Monto`. El descuento global va prorrateado. |
| `Comercial` y `Cuotas[].BaseImponible/Igv/Monto` | Los ya acordados para solicitudes internas; incluyen stands **y** auspicios. La base de cada cuota corresponde a su porcentaje (tolerancia 0.05), como en pabellones internacionales. |
| `StandsDetalle` | Precio pactado de cada stand (lista, descuento, neto), como en pabellones internacionales; solo la parte de stands del contrato (§3.1). |
| `Cuotas[].Conceptos[]` | **Solo en la cuota que se solicita.** Una cuota = **una factura** con **una línea por concepto de servicio** (`EXHIBICION`, `AUSPICIO`; luego inscripción): `Item`, `Concepto`, `BaseImponible`, `Igv`, `Monto`. |
| `Cuotas[].TextoLibre` | Texto de la factura (máx. 100), uno solo. |
| `CorreosCopia` | **Nuevo, opcional.** Lista de correos adicionales (máx. 10) que van **en copia (CC)** del correo de la factura al cliente; el correo del cliente sigue siendo `Contactos.Pagos.Email`. Solo en este tipo y solo si hay. Ver §3.6. |

Reglas de las líneas (Contabilidad: partidas y centros de costo distintos, una sola factura):

1. Las líneas suman **exactamente** el monto de la cuota (y las bases, su base); `Monto = Base + Igv` (18 %).
2. Cada cuota lleva a cada concepto el **mismo % que tiene en el contrato**. Ej.: exhibición 80 + auspicios 80 = 160, pagado
   50 % / 50 % → cuota 1 (80): exhibición 40 + auspicios 40; cuota 2 igual. **El reparto es siempre proporcional: la web no
   permite ajustar los montos a mano** (acordado con el SIE).
3. Una cuota se solicita **una sola vez**, completa. Las cuotas siguientes se solicitan cuando corresponda (§3.5).

Lo que se pide al SIE: aceptar estos campos, emitir **un documento por cuota con una línea por `Concepto`**, y seguir
respondiendo/notificando **un documento por cuota** como hoy. Ejemplo exacto: §6. Preguntas por resolver: §9.

## 1. Principio: no se cambia lo que ya funciona; se agrega un tipo nuevo

Hoy la web envía al SIE **reservas por tipo**, todas por `POST /stands/reserva`. **Esos envíos no cambian en nada**:

| Tipo de reserva | Quién la dispara | `Origen.TipoSolicitud` | Estado |
|---|---|---|---|
| **Regular** (stands del cliente) | El cliente, con "Solicitar factura" | *(no se envía `Origen`)* | **Vigente, sin cambios** |
| **Pabellones internacionales** (administrativa) | Facturación (staff) | `RESERVA_EMPRESA` | **Vigente, sin cambios** |
| **Stands y/o auspicios** (administrativa) | Facturación (staff) | `RESERVA_EMPRESA_AUSPICIO` | **Nuevo — lo que se pide en este documento** |

Cómo se garantiza que no se rompe nada:

- El tipo nuevo se identifica por **`Origen.TipoSolicitud = "RESERVA_EMPRESA_AUSPICIO"`** (y `TipoEnvio`). Una reserva que no trae
  esos campos se procesa **exactamente como hoy**.
- Todos los campos nuevos (`TipoEnvio`, `Auspicios[]`, `Cuotas[].Conceptos[]`) son **opcionales** y solo los envía el tipo nuevo.
- Los campos que reutiliza (`Comercial`, importes por cuota, `Modalidad`, `Requisitos`, `Origen`, `Archivos`) son los **ya acordados**
  para pabellones internacionales ([propuesta anterior](./propuesta-reserva-sie-moneda-descuentos-requisitos.md)).
- Reglas existentes que se mantienen: `NumeroSolicitud` único (409 si se repite), porcentajes que suman 100 (enteros, salvo el tipo nuevo: ver §3.3),
  factura `01` a RUC y boleta `03` a DNI, `TextoLibre` ≤ 100.

### 1.1 Qué tiene de distinto el tipo nuevo

| | Regular / Pabellones internacionales | **Stands y/o auspicios** |
|---|---|---|
| Contenido del contrato | Solo stands | Stands, auspicios o ambos (`TipoEnvio`) |
| `Stands` | Siempre con elementos | Puede ir `[]` si solo hay auspicios |
| Documentos por cuota | **1 cuota = 1 documento** | **1 cuota = 1 documento**, con **una línea por concepto de servicio** (`Cuotas[].Conceptos[]`) |
| Solicitudes por cuota | Una | **Una**: la factura cubre siempre la cuota completa (§3.5) |

| `TipoEnvio` | Contenido del contrato |
|---|---|
| `STANDS` | Solo stands. |
| `AUSPICIOS` | Solo auspicios (`Stands = []`). |
| `STANDS_Y_AUSPICIOS` | Stands **y** auspicios en el mismo contrato. |

### 1.2 Qué se pide al SIE

1. Aceptar el tipo `RESERVA_EMPRESA_AUSPICIO` con `TipoEnvio`, `Auspicios[]` y `Stands` posiblemente vacío.
2. Registrar el contrato con los importes recibidos (la web calcula; el SIE valida y guarda, como en pabellones internacionales).
3. Aceptar `Cuotas[].Conceptos[]` y emitir **un solo documento fiscal por cuota** con **una línea por elemento**, en el orden de `Item` (cada concepto va a su partida y centro de costo).
4. Responder y notificar a la web el documento de la cuota con serie/número, como hoy.
6. Mantener los requisitos (OC, HES, plataforma, valorización, otros) y `Archivos` como hoy.

## 2. Los auspicios no son de este sistema

El catálogo de auspicios es de KBServicios. La web **no los crea**: guarda la referencia (evento + código) y el
importe pactado con la empresa. El SIE recibe el auspicio solo como línea del contrato para facturar. John debe
**impedir que se genere requerimiento de auspicio por su lado** para estos contratos (evitar doble facturación).

## 3. Campos nuevos

Importes: **string decimal con punto y 2 decimales**, en la moneda del contrato (`Moneda`). `TipoCambio`: 4 decimales.

### 3.1 Nivel contrato

| Campo | Ejemplo | Descripción |
|---|---|---|
| `TipoEnvio` | `"STANDS_Y_AUSPICIOS"` | `STANDS` \| `AUSPICIOS` \| `STANDS_Y_AUSPICIOS`. |
| `Stands` | `["83","84"]` | Sin cambios. **`[]` si `TipoEnvio = "AUSPICIOS"`**. |
| `Auspicios[]` | ver §3.2 | Auspicios del contrato. Ausente o vacío si `TipoEnvio = "STANDS"`. |
| `Comercial` | ver §5 | Mismos campos acordados para solicitudes internas. `SumaLista` y `Total` incluyen stands **y** auspicios. |
| `Modalidad`, `Requisitos`, `Origen` | ver §5 | Igual que solicitudes internas. `Origen.TipoSolicitud = "RESERVA_EMPRESA_AUSPICIO"`. |
| `StandsDetalle` | — | **Se envía igual que en pabellones internacionales** (precio lista, descuento y neto por stand) cuando hay stands y el contrato es en soles o tiene descuento. Cubre **solo la parte de stands**: la lista suma `SumaLista − Σ lista de auspicios` y los netos suman `Comercial.BaseImponible − Σ Auspicios[].BaseImponible`. |

### 3.2 `Auspicios[]`

| Campo | Ejemplo | Descripción |
|---|---|---|
| `Codigo` | `11` | Código del auspicio en KBServicios (`listauspicio.codigo`). |
| `Nombre` | `"Auspicio Oro"` | Nombre del catálogo. |
| `Tipo` | `"Oro"` | Tipo/categoría del catálogo. |
| `PrecioLista` | `"25000.00"` | Precio de lista (neto pactado antes del descuento), como `StandsDetalle[].PrecioLista`. |
| `DescuentoPorcentaje`, `DescuentoMonto` | `"10.00"`, `"2500.00"` | Descuento aplicado al auspicio (el global prorrateado; `0.00` si no hay o si el descuento es por stand). |
| `PrecioNeto` | `"22500.00"` | `PrecioLista − DescuentoMonto`. Igual a `BaseImponible`. |
| `BaseImponible` | `"25000.00"` | Neto pactado **ya con el descuento global prorrateado** (ver §4.2). |
| `Igv` | `"4500.00"` | 18 % de la base. |
| `Monto` | `"29500.00"` | Base + IGV. |

### 3.3 `Cuotas[]` (ya existe; se agregan campos)

| Campo | Ejemplo | Descripción |
|---|---|---|
| `Porcentaje`, `Fecha`, `TextoLibre` | `50`, `"2027-01-10"` | `Fecha` y `TextoLibre` sin cambios. **`Porcentaje`**: siempre **entero** mayor que 0 y suman 100 (el SIE rechaza decimales: *"Cuotas[1].Porcentaje debe ser un entero mayor que 0"*). Si el cliente fija las cuotas por **monto** (p. ej. 48 500 / 48 810 / 48 810 sobre 146 120), el porcentaje es referencial: se redondea al entero (`33`, `33`, `34`; mínimo 1, la última recibe lo que falta) y los importes exactos de la cuota viajan en `BaseImponible`/`Igv`/`Monto`. Ver pregunta 10 del §9. |
| `BaseImponible`, `Igv`, `Monto` | `"50000.00"`, `"9000.00"`, `"59000.00"` | Importes de la cuota (ya acordados para internas). |
| `Conceptos[]` | ver §3.4 | **Nuevo.** Líneas de la factura de la cuota, una por concepto de servicio; suman exactamente `Monto`. Se omite si aún no se solicitó la factura de esa cuota (§3.5). |

### 3.4 `Cuotas[].Conceptos[]`

La cuota se factura en **un solo documento fiscal** con **una línea por concepto de servicio**: Contabilidad exige que
exhibición y auspicio (y más adelante inscripción) vayan en líneas separadas porque corresponden a partidas y centros de
costo distintos.

| Campo | Ejemplo | Descripción |
|---|---|---|
| `Item` | `1` | Orden de la línea dentro del documento (1..n). |
| `Concepto` | `"AUSPICIO"` | `AUSPICIO` o `EXHIBICION` (una línea por concepto; no se repite). |
| `BaseImponible`, `Igv`, `Monto` | `"20000.00"`, `"3600.00"`, `"23600.00"` | Importes de la línea. |

El texto libre de la factura (máx. 100) viaja una sola vez, en `Cuotas[].TextoLibre` (ya existente).

Reglas (la web ya las valida antes de enviar):

- La **suma de `Monto`** de las líneas es **igual** a `Cuotas[].Monto` (a 2 decimales): la factura cubre siempre la cuota completa.
- La **suma de `BaseImponible`** de las líneas = `Cuotas[].BaseImponible` exactamente (la última absorbe centavos).
- `Monto = BaseImponible + Igv` en cada línea (IGV 18 %).
- **Reparto por defecto**: cada cuota reparte su monto entre los conceptos con el mismo % que cada concepto tiene en el
  contrato. Ejemplo: exhibición 80 y auspicios 80 (total 160), pagados 50 % / 50 %: cada cuota (80) lleva exhibición 40 y
  auspicios 40. **No hay ajuste manual**: la web calcula el reparto y no lo deja modificar (también lo valida en el servidor).

### 3.5 Una cuota, una solicitud de factura

La web solicita la factura **de una cuota una sola vez**: con la cuota ya solicitada no se vuelve a pedir (si cambia algo
comercial —p. ej. la categoría de un auspicio— se anula con nota de crédito y se genera un nuevo requerimiento). Cada
solicitud lleva sus propios requisitos (OC, HES, …) y archivos.

| | Primera solicitud del contrato | Solicitudes de otras cuotas (mismo contrato) |
|---|---|---|
| Llamada | `POST /stands/reserva` (crea el contrato con **todas** las cuotas y `Conceptos[]` de la cuota solicitada) | **Operación nueva** (propuesta: `POST /stands/documentos`) |
| Cuerpo | El de este documento | `NumeroSolicitud` (el del contrato), `Cuota` (n.º), `Conceptos[]`, `TextoLibre`, `Requisitos`, `CorreosCopia` (opcional), `Archivos` |
| Respuesta | Contrato + cuotas | El documento emitido de esa cuota, con serie/número |

Hasta que el SIE confirme esta operación, la web **registra** cada solicitud (líneas por concepto, requisitos y archivos)
y la deja en estado `pendiente_sie`; nada se envía.

### 3.6 `CorreosCopia` (correos en copia)

El correo de la factura se envía al **cliente** (`Contactos.Pagos.Email`). Facturación puede agregar, en el mismo envío, **otros correos
que reciben el mismo correo en copia (CC)** (p. ej. quienes dan seguimiento a los pagos).

| Campo | Ejemplo | Descripción |
|---|---|---|
| `CorreosCopia` | `["sandy@iimp.org.pe", "mabel@iimp.org.pe"]` | Opcional. Hasta 10 correos válidos, en minúsculas y sin repetir (la web ya lo valida). Se omite si no hay. También puede ir en `POST /stands/documentos`. |

Se pide al SIE copiar estos correos como CC al enviar la factura de **esa** solicitud. No reemplazan al correo del cliente.

## 4. Cómo se calculan los importes

### 4.1 Neto, IGV y total

Precios netos; IGV 18 % sobre el neto. El descuento global (porcentaje o monto) se aplica sobre **stands + auspicios**.

### 4.2 Auspicios con descuento

| Tipo de descuento | Efecto en `Auspicios[].BaseImponible` |
|---|---|
| Ninguno / porcentaje / monto global | Neto del auspicio × (`Comercial.BaseImponible` / `Comercial.SumaLista`), prorrateado entre auspicios (el último absorbe centavos). |
| Por stand (`POR_STAND`) | **Sin descuento**: el auspicio entra a su precio pactado. |

La parte de **exhibición** es `Comercial.BaseImponible` − Σ `Auspicios[].BaseImponible`.

## 5. Campos heredados de solicitudes internas (sin cambios)

`Comercial` (`TipoDescuento`, `SumaLista`, `DescuentoTotal`, `BaseImponible`, `TasaIgv`, `Igv`, `Total`), `Modalidad`,
`Requisitos` (`Oc`, `Hes`, `Plataforma`, `PlataformaNombre`, `PlataformaUrl`, `Valorizacion`, `Otros`, `Ninguna`,
`CuotaOrigen`) y `Origen` (`Sistema = "CONTRATOS_STANDS"`, `TipoSolicitud`, `RegistradoPor`, `RegistradoEn`,
`ProgramadaPara`). Los documentos del cliente (OC, HES, detracción, diferencia) siguen yendo en `Archivos` y por
`POST /stands/archivos`.

### Requisitos de facturación

Es el mismo flujo regular: antes de enviar, Facturación declara qué exige la empresa (OC, HES, registro en plataforma,
valorización, otros o ninguna) y adjunta los links. Eso **no cambia** con este tipo. Si el cliente exige OC/HES por
documento y no por cuota, se pide al SIE indicar si prefiere recibir `Archivos[].Cuota` + `Item` del documento (§9, pregunta 3).

## 6. Ejemplos exactos de request

Contrato en PEN (TC 3.50): 2 stands (neto 60 000; `StandsDetalle` cubre solo los stands) + 2 auspicios (neto 40 000, sin descuento). Base 100 000, IGV
18 000, total 118 000. Dos cuotas 50 / 50. Cuota 1 pedida: **un documento** con dos líneas (exhibición 60 % / auspicio 40 %, el %
que cada concepto tiene en el contrato); de la cuota 2 **aún no se pidió nada** (no lleva `Conceptos`).

### Caso 1 — `STANDS_Y_AUSPICIOS`

```json
{
  "NumeroSolicitud": "CTRS-13f7e38c8ac14857a9d6d329f",
  "TipEvCod": 2,
  "EvenCod": 19,
  "Moneda": "PEN",
  "TipoCambio": "3.5000",
  "TipoEnvio": "STANDS_Y_AUSPICIOS",
  "Stands": ["83", "84"],
  "Auspicios": [
    { "Codigo": 5, "Nombre": "EFECTIVO - ORO",  "Tipo": "EFECTIVO", "PrecioLista": "25000.00", "DescuentoPorcentaje": "0.00", "DescuentoMonto": "0.00", "PrecioNeto": "25000.00", "BaseImponible": "25000.00", "Igv": "4500.00", "Monto": "29500.00" },
    { "Codigo": 2, "Nombre": "EFECTIVO - COBRE", "Tipo": "EFECTIVO", "PrecioLista": "15000.00", "DescuentoPorcentaje": "0.00", "DescuentoMonto": "0.00", "PrecioNeto": "15000.00", "BaseImponible": "15000.00", "Igv": "2700.00", "Monto": "17700.00" }
  ],
  "Comercial": {
    "TipoDescuento": "NINGUNO",
    "SumaLista": "100000.00",
    "DescuentoTotal": "0.00",
    "BaseImponible": "100000.00",
    "TasaIgv": "18.00",
    "Igv": "18000.00",
    "Total": "118000.00"
  },
  "StandsDetalle": [
    { "Numero": "83", "PrecioLista": "30000.00", "DescuentoPorcentaje": "0.00", "DescuentoMonto": "0.00", "PrecioNeto": "30000.00" },
    { "Numero": "84", "PrecioLista": "30000.00", "DescuentoPorcentaje": "0.00", "DescuentoMonto": "0.00", "PrecioNeto": "30000.00" }
  ],
  "Modalidad": "personalizado",
  "TipoFacturacion": "01",
  "TipDocFacturacion": "6",
  "NumDocFacturacion": "20100000001",
  "RazonSocial": "EMPRESA DEMO S.A.",
  "DirFacturacion": "AV. DEMO 123, LIMA",
  "Contactos": { "Contrato": { "Nombre": "…" }, "Pagos": { "Nombre": "…" } },
  "Cuotas": [
    {
      "Porcentaje": 50, "Fecha": "2027-01-10",
      "BaseImponible": "50000.00", "Igv": "9000.00", "Monto": "59000.00",
      "TextoLibre": "Auspicios PERUMIN 38",
      "Conceptos": [
        { "Item": 1, "Concepto": "EXHIBICION", "BaseImponible": "30000.00", "Igv": "5400.00", "Monto": "35400.00" },
        { "Item": 2, "Concepto": "AUSPICIO",   "BaseImponible": "20000.00", "Igv": "3600.00", "Monto": "23600.00" }
      ]
    },
    {
      "Porcentaje": 50, "Fecha": "2027-02-10",
      "BaseImponible": "50000.00", "Igv": "9000.00", "Monto": "59000.00"
    }
  ],
  "Requisitos": { "Oc": true, "Hes": false, "Plataforma": false, "Valorizacion": false, "Otros": null, "Ninguna": false, "CuotaOrigen": 1 },
  "Origen": { "Sistema": "CONTRATOS_STANDS", "TipoSolicitud": "RESERVA_EMPRESA_AUSPICIO", "RegistradoPor": "facturacion@iimp.org.pe", "RegistradoEn": "2027-01-01T15:00:00.000Z", "ProgramadaPara": null }
}
```

### Caso 2 — `AUSPICIOS` (sin stands)

Igual que el caso 1 con `"TipoEnvio": "AUSPICIOS"`, `"Stands": []` y los importes del contrato en auspicios. Sin
línea `Concepto = "EXHIBICION"` (la cuota lleva solo la línea de auspicio, con todo su monto).

## 7. Respuesta y notificación esperadas

| | Hoy | Se pide |
|---|---|---|
| Respuesta de `POST /stands/reserva` | `Cuotas[].Documento` (uno por cuota; solo la cuota 1 se emite al reservar) | **Sin cambios**: un documento por cuota (con sus líneas por concepto). |
| Notificación SIE → web ([api-facturacion-entrante](./api-facturacion-entrante.md)) | Un documento por cuota | **Sin cambios**: un aviso por cuota. La anulación/reemisión también por cuota. |
| `Concepto` en el documento fiscal | — | El SIE puede usarlo para el rubro/glosa (auspicio vs exhibición) y para la **detracción** (auspicio 12 %, exhibición 10 %, según el texto contractual). |

Como la cuota es **un** solo documento, la web guarda y recibe un documento por cuota, igual que hoy: no hay ajuste
pendiente de nuestro lado en la recepción.

## 8. Estado en la web

- En la pantalla *Facturación Auspicios*, un **solo modal "Solicitar factura"** reúne la cuota de origen, la **factura de
  la cuota** (una línea por concepto de servicio, con el monto que le corresponde según su % en el contrato; editable,
  siempre sumando la cuota) y los requisitos habituales (OC, HES, plataforma, valorización, otros, archivos). Al enviar,
  primero se guardan las líneas y luego se arma el envío.
- La cuota se solicita **una sola vez**, completa; con la factura ya solicitada el modal no permite repetirla.
- El cronograma de cuotas de stands y auspicios se configura **por porcentaje** (paso 4 "Condiciones", como en
  pabellones): % con 2 decimales y monto con IGV editables; el monto de cada cuota sale de su % sobre el total. Las
  solicitudes que ya guardaron un plan **por monto** (`modoCuotas = monto`, 03-dic-2026) lo conservan. Al SIE viaja
  siempre `Porcentaje` entero (§3.3) con los importes de cada cuota.
  **Confirmado en QA (03-dic-2026):** el SIE valida que la base de cada cuota sea su `Porcentaje` entero del neto
  (*"Cuotas[1].BaseImponible (48500.00) no corresponde a su Porcentaje (33 % de 146120.00 = 48219.60)"*). Por eso, con
  el envío encendido, si alguna cuota no es un % entero (p. ej. 33.19 / 33.40 / 33.41) la web **no la envía**: la
  solicitud queda registrada en la web, pendiente de SIE (`MOTIVOS_PENDIENTE_SIE.CUOTAS_NO_PROPORCIONALES`), y
  Facturación la gestiona en el SIE. Los planes con % enteros (50/50, 33/33/34, ...) se envían como siempre
  (pregunta 10; pedido al SIE en `pedido-sie-validar-cuotas-por-monto.md`).
- Mientras `SIE_AUSPICIOS_HABILITADO` ≠ `true`, la solicitud **no se envía al SIE**: se registra en la web (líneas
  `pendiente_sie`, requisitos y archivos). Con la bandera encendida, la primera solicitud arma y envía el payload de este
  documento; las de otras cuotas quedan registradas hasta que exista la operación del §3.5.
- Pruebas de armado: `src/application/facturacion-iimp/__tests__/extension-auspicios.test.ts`.

## 9. Preguntas abiertas para el SIE

1. ¿Aceptan `Stands: []` y `Auspicios[]` en `POST /stands/reserva` o prefieren un endpoint distinto (p. ej. `POST /auspicios/reserva`)?
2. ¿Pueden crear el documento de la cuota con una línea por `Concepto` y mapear cada una a su partida / centro de costo?
3. OC/HES: se asocian por **cuota** (como hoy: `Archivos[].Cuota`); ¿necesitan algo más?
4. ¿El SIE valida `Monto = Base + Igv` por línea con tolerancia de 0.02, como en solicitudes internas?
5. ¿Los conceptos nuevos (p. ej. inscripción) se agregan como valor de `Concepto`? Hoy: `AUSPICIO` y `EXHIBICION`.
6. Detracción: ¿la calcula el SIE por `Concepto` (auspicio 12 %, exhibición 10 %) o espera el dato?
7. Solicitudes de otras cuotas (§3.5): ¿operación nueva o se reutiliza `POST /stands/reserva` con un campo de "ampliación"?
8. Contratos ya firmados: ¿se permite pedir factura antes de la firma (excepción de Administración)?
9. `CorreosCopia` (§3.6): ¿el SIE puede copiar estos correos como CC al enviar la factura? ¿Prefieren otro nombre del campo o un máximo distinto de 10?
10. `Cuotas[].Porcentaje` en cuotas por monto (§3.3). **Respondido en QA (03-dic-2026):** el SIE no acepta decimales (*"Cuotas[1].Porcentaje debe ser un entero mayor que 0"*); la web ya envía enteros. Y cuando el cliente fija las cuotas por monto (p. ej. 48 500 / 48 810 / 48 810 sobre 146 120 → `Porcentaje` 33 / 33 / 34), el SIE responde *"Cuotas[1].BaseImponible (48500.00) no corresponde a su Porcentaje (33 % de 146120.00 = 48219.60)"*. **Pedido:** que para `RESERVA_EMPRESA_AUSPICIO` valide por monto (Σ `Cuotas[].BaseImponible` = `Comercial.BaseImponible`, Σ `Cuotas[].Monto` = `Comercial.Total`, `BaseImponible + Igv = Monto` por cuota) y tome `Porcentaje` como referencial. Mientras tanto la web no envía esas solicitudes (quedan pendientes de SIE en la web).
