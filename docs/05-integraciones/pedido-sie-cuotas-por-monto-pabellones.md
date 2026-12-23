# Pedido al SIE: aceptar cuotas por monto en pabellones internacionales

> **Estado: por enviar (23-dic-2026).** Es lo mismo que ya funciona desde el 03-dic-2026 para stands y auspicios
> (`pedido-sie-validar-cuotas-por-monto.md`); pedimos ampliarlo a pabellones.

**Endpoint:** `POST /stands/reserva`
**Alcance:** solicitudes con `Origen.TipoSolicitud = "RESERVA_EMPRESA"` (pabellones internacionales).

## 1. Problema

El operador del pabellón paga cada cuota según su orden de compra, por un **monto exacto**. Hoy el SIE exige que
`Cuotas[].BaseImponible` sea `Porcentaje` (entero) × `Comercial.BaseImponible`, y ningún porcentaje entero da esos
montos.

Caso real (4 stands, USD, neto 32,359.20):

| Cuota | Vence | Base imponible | IGV 18 % | Monto | % real | `Porcentaje` entero | Base que exige el SIE |
|---|---|---|---|---|---|---|---|
| 1 | 2026-12-24 | 19,276.01 | 3,469.68 | **22,745.69** | 59.57 % | 60 | 19,415.52 |
| 2 | 2027-07-15 | 13,083.19 | 2,354.98 | **15,438.17** | 40.43 % | 40 | 12,943.68 |
| **Total** | | **32,359.20** | **5,824.66** | **38,183.86** | 100 % | 100 | |

Con la validación actual, el SIE rechazaría estas reservas y Facturación tendría que registrar la factura a mano.

## 2. Lo que pedimos

Aplicar a `RESERVA_EMPRESA` la misma validación por monto de `RESERVA_EMPRESA_AUSPICIO`:

1. **No validar** `Cuotas[].BaseImponible = Porcentaje × Comercial.BaseImponible`.
2. **Validar por monto:** las sumas de `BaseImponible`, `Igv` y `Monto` de las cuotas son las de `Comercial`, y en cada
   cuota `BaseImponible + Igv = Monto` (tolerancia 0.02).
3. **`Porcentaje` solo referencial:** se sigue enviando entero, mayor que 0 y sumando 100.
4. **Facturar cada cuota con los importes enviados**, sin recalcularlos desde `Porcentaje`.

Las solicitudes regulares siguen igual.

## 3. Cuotas del payload

```json
"Comercial": { "BaseImponible": "32359.20", "TasaIgv": "18.00", "Igv": "5824.66", "Total": "38183.86" },
"Cuotas": [
  { "Porcentaje": 60, "Fecha": "2026-12-24", "BaseImponible": "19276.01", "Igv": "3469.68", "Monto": "22745.69" },
  { "Porcentaje": 40, "Fecha": "2027-07-15", "BaseImponible": "13083.19", "Igv": "2354.98", "Monto": "15438.17" }
],
"Origen": { "Sistema": "CONTRATOS_STANDS", "TipoSolicitud": "RESERVA_EMPRESA" }
```

## 4. Necesitamos que confirmen

1. ¿Desde qué fecha estaría en QA y en producción?
2. ¿La factura de cada cuota sale con los importes enviados, sin recalcular?

La web ya envía este payload para los pabellones con montos exactos: cuando el SIE lo acepte, no hace falta otro cambio.
