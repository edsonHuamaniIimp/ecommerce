# Confirmación de ContratosStands al SIE — stands y/o auspicios

> Para: desarrollo del SIE (IIMP). De: ContratosStands. Fecha: 30-11-2026.
> Responde a `RESPUESTA-CONTRATOSSTANDS-AUSPICIOS.md`. Documento base actualizado:
> [propuesta-sie-stands-y-auspicios.md](./propuesta-sie-stands-y-auspicios.md).
> `SIE_AUSPICIOS_HABILITADO` está **apagado** en QA y producción hasta que el SIE avise que está en pruebas.

## 1. Confirmaciones (§10 de su respuesta)

| # | Su pedido | Confirmación |
|---|---|---|
| 1 | Reparto por concepto proporcional, **sin ajuste manual** | **Confirmado y aplicado.** La web ya no permite editar los montos de la factura: cada cuota reparte su monto según el peso de cada concepto en el contrato (`base de la cuota × total del concepto ÷ base del contrato`). El servidor también rechaza un reparto distinto (400) antes de enviar. |
| 2 | `Auspicios[].Codigo` = código del SIE | **Confirmado.** El catálogo de auspicios de ContratosStands (KBServicios, `listauspicio`) devuelve los mismos 16 códigos del SIE para el evento 2/19 (1 = EFECTIVO - AGRADECIMIENTO … 16 = CANJE - PLATA); enviamos ese código tal cual, junto con `Nombre` y `Tipo` del catálogo. Los códigos de ejemplo de nuestra propuesta eran ilustrativos. |
| 3 | Después de una nota de crédito: anular el contrato y enviar uno nuevo con otro `NumeroSolicitud`, solo con lo que falte facturar | **Nos sirve.** Cada solicitud nueva de la web genera un `NumeroSolicitud` nuevo, así que el contrato nuevo se envía como una solicitud más, con solo lo que falte facturar. |

## 2. Lo que ya está implementado en la web

- `POST /stands/reserva` para la primera cuota solicitada (con `TipoEnvio` siempre, `Auspicios[]`, `StandsDetalle` solo de la parte de stands y
  `Cuotas[].Conceptos[]` solo de la cuota solicitada).
- **`POST /stands/documentos`** para las cuotas siguientes de un contrato ya registrado, con el cuerpo de su §7
  (`NumeroSolicitud`, `Cuota`, `Conceptos[]`, `TextoLibre`, `Requisitos`, `Archivos`). Se envía solo cuando el contrato ya existe; la cuota se pide **una sola vez**.
- La respuesta de `/stands/documentos` se lee con el formato de su §6 (`Cuota`, `Fecha`, `Estado`); la serie y el número llegan por el aviso de siempre.
- La consulta `GET /api/integracion/solicitud` devuelve `TipoEnvio`, `Auspicios[]`, `StandsDetalle` y `Conceptos[]` de las cuotas ya solicitadas.

## 2.1 Ajuste posterior: lista y descuento en `Auspicios[]`

En las pruebas en QA (30-11-2026) se vio que `Auspicios[]` llegaba solo con el neto, sin precio de lista ni descuento (los stands sí los traían en
`StandsDetalle`). Desde el commit `7c83b6eb` cada auspicio envía `PrecioLista`, `DescuentoPorcentaje`, `DescuentoMonto` y `PrecioNeto` (= `BaseImponible`).
Ver el reporte [envios-prueba-qa-auspicios.md](./envios-prueba-qa-auspicios.md).

## 3. Un campo nuevo que pedimos: `CorreosCopia`

En la solicitud de factura de auspicios, Facturación puede agregar **correos adicionales que reciben en copia (CC)** el mismo correo de la factura
que recibe el cliente (p. ej. quienes dan seguimiento a los pagos).

```json
"CorreosCopia": ["sandy@iimp.org.pe", "mabel@iimp.org.pe"]
```

- Opcional; hasta 10 correos válidos, en minúsculas y sin repetir (la web ya los valida). Se omite si no hay.
- No reemplaza al correo del cliente (`Contactos.Pagos.Email`), que sigue siendo el destinatario.
- Puede ir en `POST /stands/reserva` y en `POST /stands/documentos`.
- **Preguntas:** ¿pueden copiar estos correos como CC al enviar la factura de esa solicitud? ¿Aceptan el nombre `CorreosCopia` y el máximo de 10?
  La web envía el campo **solo cuando Facturación agrega correos en copia**; sin correos, el cuerpo no cambia.

## 4. Pendiente de nuestro lado / de Contabilidad

- Detracción: no enviamos el dato; el porcentaje cuando hay exhibición y auspicio lo define Contabilidad del IIMP.
- Códigos de auspicio de producción: se confirman con el SIE antes de activar.
