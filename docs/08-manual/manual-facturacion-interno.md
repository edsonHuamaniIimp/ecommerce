# Manual de Facturación

> **Tema:** Facturas, cuotas y pagos
> **Sistema:** Portal de Reserva de Stands del IIMP
> **Dirigido a:** Área de Facturación y Cobranzas
> **Versión:** 1.1
> **Fecha:** 23 de diciembre de 2026

## 1. Para qué sirve este manual

Explica cómo solicitar facturas, seguir los pagos y resolver errores de las reservas de stands.

**Incluye:** reservas regulares, pabellones internacionales (PI) y stands y auspicios.

**No incluye:** la revisión de la solicitud ni la firma del contrato. Eso está en el **Manual del Asociado**.

> **Nota:** Las empresas, correos y montos de las imágenes son inventados.

### Control de versiones

| Versión | Fecha | Cambio |
|---|---|---|
| 1.0 | 22/12/2026 | Primera versión. |
| 1.1 | 23/12/2026 | En Facturación PI se elige qué empresa firma y cuál factura (sección 5.1). |

## 2. El proceso completo

El **SIE** es el sistema del IIMP que emite las facturas y registra los pagos. El portal le envía las solicitudes y muestra sus respuestas.

| Paso | Quién | Qué pasa |
|---|---|---|
| 1 | Portal | Genera la orden de pago y la reserva aparece en Facturación. |
| 2 | Cliente o **Facturación** | Solicita la factura e indica los requisitos: orden de compra, HES u otros. |
| 3 | Portal | Registra la solicitud en el SIE. |
| 4 | SIE | Emite la factura de cada cuota. |
| 5 | Portal | Publica la factura y avisa al cliente por correo. |
| 6 | Cliente | Paga la cuota. |
| 7 | SIE | Registra el pago. La cuota cambia sola a **Pagado**. |

![Diagrama de Facturación](../09-procesos/02-facturacion.png)

*Figura 1. Proceso de facturación y pagos.*

> **Importante:** Los pagos no se confirman ni se rechazan en el portal. El estado de la cuota cambia solo cuando el SIE lo informa.

### 2.1 Cuándo aparece una reserva

| Tipo | Cuándo llega a Facturación |
|---|---|
| Regular | Cuando el área legal aprueba el contrato. |
| Regular adelantada | Cuando un administrador usa **Pasar a Facturación**. Se marca como **Pendiente aprobación legal (SGC)**. |
| Pabellón internacional | Apenas se crea la reserva. |
| Stands y auspicios | Apenas se crea la solicitud. |

## 3. La bandeja

En el menú **Facturación** hay una bandeja por tipo de reserva: **Facturación** (regulares), **Facturación PI** y **Facturación Auspicios**. Las tres funcionan igual.

![Bandeja de Facturación](img-facturacion/01-bandeja.png)

*Figura 2. Bandeja de Facturación.*

### 3.1 Tarjetas y filtros

Haz clic en una tarjeta para ver solo ese grupo:

| Tarjeta | Qué muestra |
|---|---|
| Total | Todas las reservas de la bandeja. |
| Sin solicitud de factura | Nadie pidió la factura todavía. |
| Solicitudes enviadas sin factura | Ya están en el SIE, pero falta la factura. |
| Facturas generadas | Tienen al menos una factura emitida. |
| Facturas anuladas | El SIE anuló una factura. Requieren tu atención. |

![Buscador y filtros](img-facturacion/02-filtros.png)

*Figura 3. Buscador y filtros.*

Puedes buscar por stand, razón social, RUC, correo o número de contrato IIMP.

> **Importante:** Revisa cada día la tarjeta **Facturas anuladas**. El aviso automático de anulación llega solo a los administradores.

### 3.2 Siguiente paso

La columna **Siguiente paso** dice qué falta:

| Etiqueta | Qué significa |
|---|---|
| Sin solicitud | Falta pedir la factura. Usa **Solicitar factura**. |
| Requisitos pendientes | Está en el SIE, pero no se indicaron los requisitos. Usa **Completar requisitos**. |
| Requisitos OK | Todo enviado. Se espera la factura del SIE. |
| Factura emitida | Hay al menos una factura. Falta el pago. |
| Programada | Se enviará al SIE en la fecha indicada. |
| Programada con error | El envío programado falló. No se reintenta solo. |
| Solicitado X de Y | Solo en auspicios: monto ya solicitado y monto total. |

### 3.3 Botones de cada fila

![Botones de una fila](img-facturacion/03-botones-fila.png)

*Figura 4. Una fila de la bandeja.*

| Botón | Para qué sirve |
|---|---|
| Ver detalle | Ver cuotas, documentos, empresa y contacto. |
| Actualizar datos desde la empresa | Solo en PI y auspicios. Trae los datos actuales de la ficha de la empresa. |
| Editar cuotas | Cambiar montos y fechas, con una adenda. Regulares y auspicios. |
| Cambiar tipo de pago | Hoy solo funciona el pago **Manual**. |
| Archivar | Solo si está **Completado**. No se puede deshacer. |
| Eliminar | Borra la orden de pago. No se puede deshacer. |

> **Importante:** No uses **Eliminar** si la reserva ya tiene facturas o pagos. El portal no lo impide y la información se pierde. Consulta antes con el administrador.

## 4. Solicitar una factura

El cliente puede pedirla desde **Mis documentos**. Si no lo hace, Facturación la pide en su nombre.

### 4.1 Reserva regular

1. Ubica la reserva y haz clic en **Solicitar factura**.
2. Elige la **Cuota de origen**.
3. Marca los requisitos de la empresa. Si no pide ninguno, marca **Ninguna de las anteriores**.
4. Adjunta un documento por cada requisito marcado.
5. Si la empresa lo pidió, escribe la **Descripción de mi factura** (hasta 100 caracteres).
6. Haz clic en **Solicitar factura**.

![Solicitar factura](img-facturacion/04-solicitar-factura.png)

*Figura 5. Solicitar la factura en nombre del cliente.*

La solicitud se registra una sola vez para todas las cuotas. El SIE emite cada factura cuando corresponde.

> **Nota:** La cuota 1 se puede solicitar en cualquier momento. Las demás, desde 30 días antes de su fecha.

> **Nota:** Si el botón está apagado, pasa el cursor encima para ver el motivo. Si dice que falta el permiso **Solicitar factura**, pídelo al administrador.

### 4.2 Pabellón internacional

Es igual que en una regular. Además, puedes programar el envío:

1. En la ventana **Solicitar factura**, completa los datos.
2. Haz clic en **Configurar fecha** y elige día y hora.
3. Haz clic en **Guardar programación**.

![Programar una factura](img-facturacion/11-programar.png)

*Figura 6. Programar la solicitud de un pabellón internacional.*

![Bandeja de pabellones internacionales](img-facturacion/10-facturacion-pi.png)

*Figura 7. Una solicitud programada en la bandeja PI.*

> **Importante:** **Cancelar programación** no pide confirmación. Y si una programación falla, tienes que solicitar la factura de nuevo.

### 4.3 Stands y auspicios

Aquí se solicita **una factura por cada cuota**. El portal muestra cuánto corresponde al stand y cuánto al auspicio.

1. Haz clic en **Solicitar factura** y elige la cuota.
2. Revisa el reparto por concepto. El portal lo calcula según el contrato.
3. Agrega correos en copia si hace falta (hasta 10).
4. Marca los requisitos, adjunta los documentos y envía.

![Factura de stands y auspicios](img-facturacion/13-factura-auspicio.png)

*Figura 8. Factura con stand y auspicio.*

### 4.4 Avisar a los clientes

**Notificar** envía un correo a las empresas que no avanzan. Solo incluye reservas regulares.

1. Haz clic en **Notificar**.
2. Elige la pestaña: **Sin solicitud de factura** o **Documentos pendientes**.
3. Marca las empresas.
4. Haz clic en **Notificar**.

![Notificar a las empresas](img-facturacion/07-notificar.png)

*Figura 9. Aviso por correo a las empresas.*

> **Importante:** Los correos salen al instante y no se pueden anular. La lista incluye empresas de todos los eventos.

## 5. Ver el detalle

**Ver detalle** reúne las cuotas, los documentos del cliente, las facturas y los datos de la empresa.

![Detalle de facturación](img-facturacion/05-ver-detalle.png)

*Figura 10. Detalle de una reserva.*

| Pestaña | Qué contiene |
|---|---|
| Cuotas y documentos | Montos, fechas, facturas y archivos de cada cuota. |
| Contrato y factura | Solo en pabellones. Qué empresa firma el contrato y cuál recibe la factura (sección 5.1). |
| Contacto y facturación | A quién y con qué datos se factura. |
| Empresa | Ficha de la empresa y del representante legal. |
| Solicitud y anexos | Documentos y contrato de la reserva. |

### 5.1 Pabellones: elegir quién firma y quién factura

Por defecto, la misma empresa firma el contrato y recibe la factura. Si factura otra:

1. En **Facturación PI**, haz clic en **Ver detalle**.
2. Abre la pestaña **Contrato y factura**.
3. En **Empresa que factura**, haz clic en **Cambiar**.
4. Busca la empresa y selecciónala. Verás los datos que se usarán, con **Falta** en rojo donde no haya dato.
5. Si falta algo, haz clic en **Modificar datos** y complétalo.
6. Haz clic en **Cambiar y generar contrato**.

![Pestaña Contrato y factura](img-facturacion/14-contrato-y-factura.png)

*Figura 11. Una empresa firma y otra factura.*

Para corregir un dato, como el correo al que llega la factura, haz clic en **Modificar datos** en esa empresa.

> **Importante:** Cada cambio genera un contrato nuevo para firmar, mientras no esté firmado. Avisa al administrador para que envíe a firmar el último.

Ten en cuenta:

- La empresa que factura ya no se cambia si el contrato está firmado, si la reserva ya está en el SIE o si una cuota tiene comprobante. Sus datos sí se pueden corregir.
- El RUC o documento no se corrige ahí. Si es otra empresa, usa **Cambiar**.
- Los datos corregidos también se guardan en la ficha de la empresa.
- Si la empresa no aparece en la búsqueda, pide al administrador que la registre o la active en **Empresas**.

## 6. Editar cuotas con adenda

Úsalo cuando la empresa acordó cambiar montos o fechas. Necesitas la adenda firmada.

1. Haz clic en **Editar cuotas** (el lápiz).
2. Cambia fechas, porcentajes o montos. Puedes agregar o quitar cuotas.
3. Sube la adenda.
4. Escribe el motivo.
5. Haz clic en **Revisar cambios** y verifica.
6. Haz clic en **Confirmar y guardar**.

![Editar cuotas](img-facturacion/06-editar-cuotas.png)

*Figura 12. Editar cuotas con adenda.*

| Regla | Detalle |
|---|---|
| Cantidad | De 1 a 9 cuotas. |
| Fechas | En orden, desde hoy y hasta el 15/07/2027. |
| Montos | Deben sumar el total de la reserva. |
| Porcentajes | En regulares, solo números enteros. |
| Adenda | De 1 a 10 archivos PDF, Word o imagen, de hasta 25 MB. |

**No se puede editar** cuando la solicitud ya está registrada en el SIE, está pagada, archivada o cancelada. Tampoco en pabellones internacionales.

La pestaña **Historial** guarda cada cambio con su adenda, su motivo y quién lo hizo.

## 7. Errores SIE

Cuando el SIE rechaza una solicitud, el cliente solo ve un mensaje para reintentar. El detalle queda en la pestaña **Errores SIE**.

![Errores del SIE](img-facturacion/08-errores-sie.png)

*Figura 13. Errores del SIE de los últimos 30 días.*

**Pendiente** significa que todavía falla. **Resuelto** significa que después sí se registró.

| Tipo de error | Qué hacer |
|---|---|
| Sin conexión con el SIE | Confirma con el equipo del SIE que el servicio esté funcionando y reintenta. |
| Sin tipo de cambio del día | Pide al equipo del SIE que lo cargue y reintenta. |
| Error interno del SIE | Envía el identificador al equipo del SIE. |
| SIE saturado | Reintenta en unos minutos. |
| Conflicto en el SIE | Lee el mensaje. Suele ser una reserva ya registrada. |
| Datos rechazados por el SIE | Corrige el dato que indica el mensaje y reintenta. |
| Credenciales del SIE | Avisa a Sistemas. |
| El SIE registró; falló el guardado en el portal | **No reintentes.** Avisa a Sistemas. |

## 8. Reportes

### 8.1 Exportar pendientes

**Exportar pendientes** descarga un Excel con el seguimiento por empresa, las cuotas por vencer y las reservas sin orden de pago.

> **Nota:** El Excel trae toda la bandeja del evento. No toma en cuenta los filtros de la pantalla.

### 8.2 Estadísticas

![Estadísticas](img-facturacion/09-estadisticas.png)

*Figura 14. Estadísticas de facturación.*

| Indicador | Qué suma |
|---|---|
| Contratado | El total de las reservas. |
| Facturado | Cuotas con factura emitida. |
| Por facturar | Cuotas sin factura. |
| Cobrado | Cuotas pagadas. |
| Pendiente de cobro | Cuotas facturadas que faltan pagar. |

### 8.3 Ver lo que ve el cliente

Abre **Mis documentos** en el menú y elige una empresa. Verás su pantalla, sin poder cambiar nada.

## 9. Mensajes frecuentes

| Mensaje | Qué hacer |
|---|---|
| La solicitud de factura se habilita 30 días antes… | Espera la fecha indicada. |
| La reserva ya fue registrada en el IIMP (contrato N) | No reintentes. Busca la reserva por ese contrato. |
| La factura requiere un RUC de 11 dígitos… | Corrige el RUC en la ficha de la empresa. |
| La empresa extranjera no tiene país… | Completa el país en la ficha de la empresa. |
| La factura de esta cuota ya fue solicitada. | No hace falta pedirla otra vez. |
| La solicitud ya está registrada en el SIE con este cronograma… | Las cuotas ya no se cambian desde el portal. Coordina con el equipo del SIE. |
| Las cuotas cambiaron mientras editabas… | Cierra la ventana, ábrela de nuevo y repite el cambio. |
| La factura aún no está publicada | Espera unos minutos y vuelve a abrirla. |

## 10. Preguntas frecuentes

| Pregunta | Respuesta |
|---|---|
| El cliente ya pagó y la cuota sigue pendiente. | Verifica el pago en el SIE. El portal cambia cuando el SIE lo informa. |
| ¿La constancia del cliente cambia el estado? | No. Es solo una referencia. |
| ¿Quién actualiza los datos de la empresa? | En pabellones, tú mismo con **Modificar datos** (sección 5.1). En las demás, el administrador en **Empresas**; en auspicios, usa luego **Actualizar datos desde la empresa**. |
| La reserva no aparece en la bandeja. | Revisa que estés en la bandeja correcta y en el evento correcto. Si es regular, puede faltar la aprobación legal. |

## 11. Glosario

| Término | Significado |
|---|---|
| SIE | Sistema del IIMP que emite facturas y registra pagos. |
| SGC | Sistema de Gestión de Contratos, donde trabaja el área legal. |
| Cuota de origen | Cuota a la que se asocian los requisitos y documentos. |
| OC | Orden de compra. |
| HES | Hoja de entrada de servicio. |
| Adenda | Documento firmado que cambia lo acordado en el contrato. |
| Contrato IIMP | Número que asigna el SIE a la reserva. |
