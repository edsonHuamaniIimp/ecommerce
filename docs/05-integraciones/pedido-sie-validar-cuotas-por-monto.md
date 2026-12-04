# Pedido al SIE: validar las cuotas por monto en stands y auspicios

> **Estado: implementado por el SIE (03-dic-2026), en QA y producción.** Prueba en QA: `CTRS-e8a17e15f348423ab49601598`
> (contrato 0000000063). El caso de producción del §1.1 se reenvió y quedó registrado como contrato **0000000080**,
> cuenta corriente 80, cuota 1 = 49,470.00 + 8,904.60 = 58,374.60. La web ya no deja estas cuotas pendientes de SIE.

**Endpoint:** `POST /stands/reserva`
**Alcance:** solo solicitudes con `Origen.TipoSolicitud = "RESERVA_EMPRESA_AUSPICIO"` (stands y auspicios).
**Ambiente donde se detectó:** QA, 03-dic-2026. **Ya ocurre en producción** (03-dic-2026, caso del §1.1): hay una
factura de cuota pendiente que Facturación tiene que registrar a mano.

## 1. Problema

En stands y auspicios, el cliente pacta las cuotas por **monto exacto**, no por porcentaje. Por cada cuota enviamos los
tres importes: `BaseImponible` (sin IGV), `Igv` y `Monto` (con IGV). Ejemplo real de QA (solicitud
`CTRS-e11a090758e34d87897d1949c`):

| Cuota | Base imponible | IGV 18 % | Monto | % real del neto |
|---|---|---|---|---|
| 1 | 48,500.00 | 8,730.00 | 57,230.00 | 33.19 % |
| 2 | 48,810.00 | 8,785.80 | 57,595.80 | 33.40 % |
| 3 | 48,810.00 | 8,785.80 | 57,595.80 | 33.40 % |
| **Total** | **146,120.00** | **26,301.60** | **172,421.60** | 100 % |

El SIE exige `Porcentaje` entero. Enviamos `33 / 33 / 34`, pero el SIE responde:

> `Cuotas[1].BaseImponible (48500.00) no corresponde a su Porcentaje (33 % de 146120.00 = 48219.60)`

Con IGV pasa lo mismo: el `Monto` de la cuota 1 es 57,230.00, que es el 33.19 % de 172,421.60; el 33 % serían 56,899.13.
El IGV no cambia la proporción. Ningún porcentaje entero da esos montos, y con decimales tampoco cuadra al centavo
(33.19 % de 146,120.00 = 48,497.23). Hoy, entonces,
**ninguna solicitud con cuotas pactadas por monto puede registrarse en el SIE**: queda pendiente en la web y Facturación
tiene que registrarla a mano.

### 1.1 Caso en producción

Solicitud `CTRS-0277ee5658f94b1fb13ecbd08` · ZOOMLION HEAVY INDUSTRY PERU S.A.C (RUC 20609878836) · PERUMIN 2027
(`TipEvCod` 2, `EvenCod` 19) · stands E-102, E-103, E-104 y M-05 · USD · factura. El cliente pactó la primera cuota
en **58,374.60 con IGV**:

| Cuota | Vence | Base imponible | IGV 18 % | Monto | % real del neto | `Porcentaje` entero que enviaríamos | Base que exige el SIE |
|---|---|---|---|---|---|---|---|
| 1 | 2026-12-08 | 49,470.00 | 8,904.60 | 58,374.60 | 33.86 % | 34 | 49,680.80 |
| 2 | 2027-03-09 | 48,325.00 | 8,698.50 | 57,023.50 | 33.07 % | 33 | 48,219.60 |
| 3 | 2027-04-05 | 48,325.00 | 8,698.50 | 57,023.50 | 33.07 % | 33 | 48,219.60 |
| **Total** | | **146,120.00** | **26,301.60** | **172,421.60** | 100 % | 100 | |

Ya se pidió la factura de la cuota 1: la web no la envió porque el SIE la rechazaría (`Cuotas[1].BaseImponible
(49470.00) no corresponde a su Porcentaje (34 % de 146120.00 = 49680.80)`). Queda pendiente de SIE.

## 2. Lo que pedimos

Solo cuando `Origen.TipoSolicitud = "RESERVA_EMPRESA_AUSPICIO"`:

1. **No validar** `Cuotas[].BaseImponible = Porcentaje × Comercial.BaseImponible`.
2. **Validar por monto**:
   - Σ `Cuotas[].BaseImponible` = `Comercial.BaseImponible`
   - Σ `Cuotas[].Igv` = `Comercial.Igv`
   - Σ `Cuotas[].Monto` = `Comercial.Total`
   - Por cada cuota: `BaseImponible + Igv = Monto` (tolerancia 0.02)
3. **`Porcentaje` solo referencial.** Lo seguimos enviando entero, mayor que 0 y sumando 100, como hoy.
4. **Facturar cada cuota con los importes que enviamos** (`BaseImponible`, `Igv`, `Monto` y sus `Conceptos[]`), sin
   recalcularlos desde `Porcentaje`. Es clave: si se recalcula, la factura de la cuota 1 saldría por 48,219.60 en vez
   de 48,500.00.

Las demás solicitudes (internas, PI, regulares) **siguen exactamente igual**, con la validación por porcentaje actual.

## 3. Cuotas del payload (ejemplo real)

```json
"Comercial": {
  "BaseImponible": "146120.00",
  "TasaIgv": "18.00",
  "Igv": "26301.60",
  "Total": "172421.60"
},
"Cuotas": [
  { "Porcentaje": 33, "Fecha": "2027-01-03", "BaseImponible": "48500.00", "Igv": "8730.00", "Monto": "57230.00" },
  { "Porcentaje": 33, "Fecha": "2027-01-20", "BaseImponible": "48810.00", "Igv": "8785.80", "Monto": "57595.80" },
  { "Porcentaje": 34, "Fecha": "2027-01-29", "BaseImponible": "48810.00", "Igv": "8785.80", "Monto": "57595.80" }
],
"Origen": { "Sistema": "CONTRATOS_STANDS", "TipoSolicitud": "RESERVA_EMPRESA_AUSPICIO" }
```

Este payload debería aceptarse: las bases suman 146,120.00, los IGV 26,301.60, los montos 172,421.60, y cada cuota cumple
`BaseImponible + Igv = Monto`.

## 4. Alternativa (si prefieren mantener la validación por porcentaje)

Aceptar `Porcentaje` con **hasta 6 decimales** (p. ej. `33.191897`) y validar la base contra ese porcentaje con
tolerancia de 0.05, facturando igualmente con los importes enviados (punto 4). Preferimos la opción del §2: es más simple
y no depende de redondeos.

## 5. Necesitamos que confirmen

1. ¿Aplican la validación por monto del §2 (o la alternativa del §4)? ¿En qué fecha estaría en QA?
2. ¿La factura de cada cuota se emite con la `BaseImponible` / `Igv` / `Monto` enviados, sin recalcular?
3. ¿La detracción se calcula sobre el `Monto` enviado de la cuota (o de cada concepto)?
4. ¿Algún otro campo que el SIE recalcule desde `Porcentaje` y que debamos tener en cuenta?

Cuando confirmen, habilitamos el envío de estas solicitudes desde la web y reenviamos las que quedaron pendientes.
