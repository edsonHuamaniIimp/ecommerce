# Envíos de prueba a QA — stands y/o auspicios (30-11-2026)

> Para: desarrollo del SIE. De: ContratosStands. Ambiente: **QA** → `servicio-eventos-pruebas`. Evento 2/19 (PERUMIN 38).
> Cada envío se hizo desde `/dashboard/facturacion-auspicios` con "Solicitar factura" (cuota 1). El cuerpo de abajo es el `POST /stands/reserva` que
> arma el sistema (se omite `Contactos`; `Origen`/`Requisitos` van tal cual). Código vigente: commit `7c83b6eb` (`Auspicios[]` ya con
> `PrecioLista`, `DescuentoPorcentaje`, `DescuentoMonto` y `PrecioNeto`).

## Resumen

| Caso | Contrato SIE | Resultado |
|---|---|---|
| 14 · stands + auspicios, USD, sin descuento | 0000000038 | OK |
| 16 · stands + auspicios, USD, descuento global 10 % | 0000000039 | OK |
| 18 · stands + auspicios, PEN, descuento global 8 % | 0000000040 | OK |
| 10 · solo auspicios, USD, sin descuento | 0000000041 | OK |
| 11 · solo auspicios, USD, descuento global 10 % | — | **409** «La empresa ya tiene registrado en el SIE el auspicio 6 (EFECTIVO - PLATA) en este evento. No se registro nada.» (regla de su §2: PRODIMIN ya tenía el auspicio 6 por el contrato 0000000036) |

## Verificación: enviado vs registrado por el SIE

Formato «enviado / registrado» (tolerancia 0.02). ✔ = coincide.

| Caso | Contrato | Total contrato | Base contrato | Cuota 1 (total) | Cuota 1 (base) | Cuotas |
|---|---|---|---|---|---|---|
| Caso 14 | 0000000038 | 47058.40 / 47058.40 ✔ | 39880.00 / 39880.00 ✔ | 23529.20 / 23529.20 ✔ | 19940.00 / 19940.00 ✔ | 2 |
| Caso 16 | 0000000039 | 44264.16 / 44264.16 ✔ | 37512.00 / 37512.00 ✔ | 8852.83 / 8852.83 ✔ | 7502.40 / 7502.40 ✔ | 3 |
| Caso 18 | 0000000040 | 167920.61 / 167920.61 ✔ | 142305.60 / 142305.60 ✔ | 167920.61 / 167920.61 ✔ | 142305.60 / 142305.60 ✔ | 1 |
| Caso 10 | 0000000041 | 27140.00 / 27140.00 ✔ | 23000.00 / 23000.00 ✔ | 10856.00 / 10856.00 ✔ | 9200.00 / 9200.00 ✔ | 2 |

### Caso 14 — contrato 0000000038 (cuenta corriente 38)

| Cuota | % | Fecha | Base | IGV | Total | Documento |
|---|---|---|---|---|---|---|
| 1 | 50 | 2026-12-07 | 19940.00 | 3589.20 | 23529.20 | — (lo emite SAP en la fecha) |
| 2 | 50 | 2027-01-06 | 19940.00 | 3589.20 | 23529.20 | — (lo emite SAP en la fecha) |

### Caso 16 — contrato 0000000039 (cuenta corriente 39)

| Cuota | % | Fecha | Base | IGV | Total | Documento |
|---|---|---|---|---|---|---|
| 1 | 20 | 2026-12-07 | 7502.40 | 1350.43 | 8852.83 | — (lo emite SAP en la fecha) |
| 2 | 30 | 2027-01-06 | 11253.60 | 2025.65 | 13279.25 | — (lo emite SAP en la fecha) |
| 3 | 50 | 2027-02-05 | 18756.00 | 3376.08 | 22132.08 | — (lo emite SAP en la fecha) |

### Caso 18 — contrato 0000000040 (cuenta corriente 40)

| Cuota | % | Fecha | Base | IGV | Total | Documento |
|---|---|---|---|---|---|---|
| 1 | 100 | 2026-12-07 | 142305.60 | 25615.01 | 167920.61 | — (lo emite SAP en la fecha) |

### Caso 10 — contrato 0000000041 (cuenta corriente 41)

| Cuota | % | Fecha | Base | IGV | Total | Documento |
|---|---|---|---|---|---|---|
| 1 | 40 | 2026-12-07 | 9200.00 | 1656.00 | 10856.00 | — (lo emite SAP en la fecha) |
| 2 | 60 | 2027-01-06 | 13800.00 | 2484.00 | 16284.00 | — (lo emite SAP en la fecha) |

**Observaciones**

- Los 4 contratos se registraron con los importes que enviamos (el SIE valida y guarda, no recalcula) y ninguna cuota trae documento: lo emite SAP.
- La respuesta del SIE de `/stands/reserva` que lee ContratosStands incluye contrato, cuenta corriente, cuotas, base, IGV y total. **Todavía no leemos** `Auspicios` ni `Estado` por cuota
  (PROGRAMADA / SIN_SOLICITAR) de la respuesta; queda pendiente de nuestro lado leerlos de la respuesta.
- Caso 11: 409 por la regla de auspicio repetido; para repetir la prueba hay que usar un auspicio distinto (otro código) o que el SIE libere el contrato 0000000036.
- Sin probar aún: `POST /stands/documentos` (cuotas siguientes) y `CorreosCopia`, a la espera de las precisiones del SIE.

## Qué cambia respecto a los envíos anteriores (PRODIMIN contrato 36 y DIEMME contrato 37)

- `Auspicios[]` ahora lleva **precio de lista, descuento y neto** (igual que `StandsDetalle`): `PrecioLista`, `DescuentoPorcentaje`, `DescuentoMonto`,
  `PrecioNeto` (= `BaseImponible`). Con descuento global el descuento va prorrateado; con descuento por stand o sin descuento va en `0.00`.
- `StandsDetalle` cubre solo los stands y se envía cuando hay stands y el contrato es en PEN o tiene descuento.
- `Cuotas[].Conceptos[]` solo en la cuota solicitada (cuota 1): una línea `EXHIBICION` y una `AUSPICIO`, en el reparto proporcional del contrato.
- `Cuotas[].TextoLibre` = «Prueba QA auspicios PERUMIN 38» (campo "Descripción de mi factura").
- `CorreosCopia` **no** se envió en estas pruebas (pendiente de su confirmación, §3.6 de la propuesta).

## Caso 14 — Stands y auspicios, USD, sin descuento, 2 cuotas 50/50

- Empresa: ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura 01)
- Resultado: **OK** — contrato `0000000038`

```json
{
  "NumeroSolicitud": "CTRS-6d18ec1dfa19433192cad804e",
  "TipEvCod": 2,
  "EvenCod": 19,
  "Moneda": "USD",
  "TipoCambio": "1.0000",
  "TipoEnvio": "STANDS_Y_AUSPICIOS",
  "Stands": [
    "863",
    "864"
  ],
  "Auspicios": [
    {
      "Codigo": 5,
      "Nombre": "EFECTIVO - ORO",
      "Tipo": "EFECTIVO",
      "PrecioLista": "25000.00",
      "DescuentoPorcentaje": "0.00",
      "DescuentoMonto": "0.00",
      "PrecioNeto": "25000.00",
      "BaseImponible": "25000.00",
      "Igv": "4500.00",
      "Monto": "29500.00"
    }
  ],
  "Comercial": {
    "TipoDescuento": "NINGUNO",
    "SumaLista": "39880.00",
    "DescuentoTotal": "0.00",
    "BaseImponible": "39880.00",
    "TasaIgv": "18.00",
    "Igv": "7178.40",
    "Total": "47058.40"
  },
  "Modalidad": "personalizado",
  "TipoFacturacion": "01",
  "TipDocFacturacion": "6",
  "NumDocFacturacion": "20102026471",
  "RazonSocial": "ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A.",
  "DirFacturacion": "AV. LOS INGENIEROS NRO. 807 URB. SANTA PATRICIA (2A ETAPA)",
  "Telefono": "+51 912 555 246",
  "Friso": "ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A.",
  "Cuotas": [
    {
      "Porcentaje": 50,
      "Fecha": "2026-12-07",
      "TextoLibre": "Prueba QA auspicios PERUMIN 38",
      "BaseImponible": "19940.00",
      "Igv": "3589.20",
      "Monto": "23529.20",
      "Conceptos": [
        {
          "Item": 1,
          "Concepto": "EXHIBICION",
          "BaseImponible": "7440.00",
          "Igv": "1339.20",
          "Monto": "8779.20"
        },
        {
          "Item": 2,
          "Concepto": "AUSPICIO",
          "BaseImponible": "12500.00",
          "Igv": "2250.00",
          "Monto": "14750.00"
        }
      ]
    },
    {
      "Porcentaje": 50,
      "Fecha": "2027-01-06",
      "BaseImponible": "19940.00",
      "Igv": "3589.20",
      "Monto": "23529.20"
    }
  ],
  "Requisitos": {
    "Oc": false,
    "Hes": false,
    "Plataforma": false,
    "PlataformaNombre": null,
    "PlataformaUrl": null,
    "Valorizacion": false,
    "Otros": null,
    "Ninguna": true,
    "CuotaOrigen": 1
  },
  "Origen": {
    "Sistema": "CONTRATOS_STANDS",
    "TipoSolicitud": "RESERVA_EMPRESA_AUSPICIO",
    "RegistradoPor": "admin@iimp.org.pe",
    "RegistradoEn": "2026-11-30T22:39:33.046Z",
    "ProgramadaPara": null
  }
}
```

## Caso 16 — Stands y auspicios, USD, descuento global 10 %, 3 cuotas 20/30/50

- Empresa: EMBAJADA REAL DE LOS PAISES BAJOS (factura 01)
- Resultado: **OK** — contrato `0000000039`

```json
{
  "NumeroSolicitud": "CTRS-473ecb940fda4d09b1f7dff5b",
  "TipEvCod": 2,
  "EvenCod": 19,
  "Moneda": "USD",
  "TipoCambio": "1.0000",
  "TipoEnvio": "STANDS_Y_AUSPICIOS",
  "Stands": [
    "867",
    "868"
  ],
  "Auspicios": [
    {
      "Codigo": 5,
      "Nombre": "EFECTIVO - ORO",
      "Tipo": "EFECTIVO",
      "PrecioLista": "25000.00",
      "DescuentoPorcentaje": "10.00",
      "DescuentoMonto": "2500.00",
      "PrecioNeto": "22500.00",
      "BaseImponible": "22500.00",
      "Igv": "4050.00",
      "Monto": "26550.00"
    }
  ],
  "StandsDetalle": [
    {
      "Numero": "867",
      "PrecioLista": "7440.00",
      "DescuentoPorcentaje": "10.00",
      "DescuentoMonto": "744.00",
      "PrecioNeto": "6696.00"
    },
    {
      "Numero": "868",
      "PrecioLista": "9240.00",
      "DescuentoPorcentaje": "10.00",
      "DescuentoMonto": "924.00",
      "PrecioNeto": "8316.00"
    }
  ],
  "Comercial": {
    "TipoDescuento": "PORCENTAJE",
    "SumaLista": "41680.00",
    "DescuentoTotal": "4168.00",
    "BaseImponible": "37512.00",
    "TasaIgv": "18.00",
    "Igv": "6752.16",
    "Total": "44264.16"
  },
  "Modalidad": "personalizado",
  "TipoFacturacion": "01",
  "TipDocFacturacion": "6",
  "NumDocFacturacion": "20461180494",
  "RazonSocial": "EMBAJADA REAL DE LOS PAISES BAJOS",
  "DirFacturacion": "AV. JOSE A. LARCO NRO. 1301 * (EDIFICIO TORRE PARQUE MAR - PISO 13) LIMA - LIMA - MIRAFLORES",
  "Telefono": "213 9805",
  "Friso": "EMBAJADA REAL DE LOS PAISES BAJOS",
  "Cuotas": [
    {
      "Porcentaje": 20,
      "Fecha": "2026-12-07",
      "TextoLibre": "Prueba QA auspicios PERUMIN 38",
      "BaseImponible": "7502.40",
      "Igv": "1350.43",
      "Monto": "8852.83",
      "Conceptos": [
        {
          "Item": 1,
          "Concepto": "EXHIBICION",
          "BaseImponible": "3002.40",
          "Igv": "540.43",
          "Monto": "3542.83"
        },
        {
          "Item": 2,
          "Concepto": "AUSPICIO",
          "BaseImponible": "4500.00",
          "Igv": "810.00",
          "Monto": "5310.00"
        }
      ]
    },
    {
      "Porcentaje": 30,
      "Fecha": "2027-01-06",
      "BaseImponible": "11253.60",
      "Igv": "2025.65",
      "Monto": "13279.25"
    },
    {
      "Porcentaje": 50,
      "Fecha": "2027-02-05",
      "BaseImponible": "18756.00",
      "Igv": "3376.08",
      "Monto": "22132.08"
    }
  ],
  "Requisitos": {
    "Oc": false,
    "Hes": false,
    "Plataforma": false,
    "PlataformaNombre": null,
    "PlataformaUrl": null,
    "Valorizacion": false,
    "Otros": null,
    "Ninguna": true,
    "CuotaOrigen": 1
  },
  "Origen": {
    "Sistema": "CONTRATOS_STANDS",
    "TipoSolicitud": "RESERVA_EMPRESA_AUSPICIO",
    "RegistradoPor": "admin@iimp.org.pe",
    "RegistradoEn": "2026-11-30T22:39:33.047Z",
    "ProgramadaPara": null
  }
}
```

## Caso 18 — Stands y auspicios, **PEN** (TC 3.50), descuento global 8 %, 1 cuota

- Empresa: POSITIVE IMPACT S.A.C. (factura 01)
- Resultado: **OK** — contrato `0000000040`

```json
{
  "NumeroSolicitud": "CTRS-545b653c154f4402891b6ef42",
  "TipEvCod": 2,
  "EvenCod": 19,
  "Moneda": "PEN",
  "TipoCambio": "3.5000",
  "TipoEnvio": "STANDS_Y_AUSPICIOS",
  "Stands": [
    "859",
    "860"
  ],
  "Auspicios": [
    {
      "Codigo": 5,
      "Nombre": "EFECTIVO - ORO",
      "Tipo": "EFECTIVO",
      "PrecioLista": "90000.00",
      "DescuentoPorcentaje": "8.00",
      "DescuentoMonto": "7200.00",
      "PrecioNeto": "82800.00",
      "BaseImponible": "82800.00",
      "Igv": "14904.00",
      "Monto": "97704.00"
    }
  ],
  "StandsDetalle": [
    {
      "Numero": "859",
      "PrecioLista": "32340.00",
      "DescuentoPorcentaje": "8.00",
      "DescuentoMonto": "2587.20",
      "PrecioNeto": "29752.80"
    },
    {
      "Numero": "860",
      "PrecioLista": "32340.00",
      "DescuentoPorcentaje": "8.00",
      "DescuentoMonto": "2587.20",
      "PrecioNeto": "29752.80"
    }
  ],
  "Comercial": {
    "TipoDescuento": "PORCENTAJE",
    "SumaLista": "154680.00",
    "DescuentoTotal": "12374.40",
    "BaseImponible": "142305.60",
    "TasaIgv": "18.00",
    "Igv": "25615.01",
    "Total": "167920.61"
  },
  "Modalidad": "personalizado",
  "TipoFacturacion": "01",
  "TipDocFacturacion": "6",
  "NumDocFacturacion": "20614231476",
  "RazonSocial": "POSITIVE IMPACT S.A.C.",
  "DirFacturacion": "AV. SAN FELIPE NRO 758  LIMA - LIMA - JESUS MARIA",
  "Friso": "POSITIVE IMPACT S.A.C.",
  "Cuotas": [
    {
      "Porcentaje": 100,
      "Fecha": "2026-12-07",
      "TextoLibre": "Prueba QA auspicios PERUMIN 38",
      "BaseImponible": "142305.60",
      "Igv": "25615.01",
      "Monto": "167920.61",
      "Conceptos": [
        {
          "Item": 1,
          "Concepto": "EXHIBICION",
          "BaseImponible": "59505.60",
          "Igv": "10711.01",
          "Monto": "70216.61"
        },
        {
          "Item": 2,
          "Concepto": "AUSPICIO",
          "BaseImponible": "82800.00",
          "Igv": "14904.00",
          "Monto": "97704.00"
        }
      ]
    }
  ],
  "Requisitos": {
    "Oc": false,
    "Hes": false,
    "Plataforma": false,
    "PlataformaNombre": null,
    "PlataformaUrl": null,
    "Valorizacion": false,
    "Otros": null,
    "Ninguna": true,
    "CuotaOrigen": 1
  },
  "Origen": {
    "Sistema": "CONTRATOS_STANDS",
    "TipoSolicitud": "RESERVA_EMPRESA_AUSPICIO",
    "RegistradoPor": "admin@iimp.org.pe",
    "RegistradoEn": "2026-11-30T22:39:33.050Z",
    "ProgramadaPara": null
  }
}
```

## Caso 10 — **Solo auspicios**, USD, sin descuento, 2 cuotas 40/60

- Empresa: EMBAJADA REAL DE LOS PAISES BAJOS (factura 01)
- Resultado: **OK** — contrato `0000000041`

```json
{
  "NumeroSolicitud": "CTRS-6ccbf76fd5c64d36a73c1f0c7",
  "TipEvCod": 2,
  "EvenCod": 19,
  "Moneda": "USD",
  "TipoCambio": "1.0000",
  "TipoEnvio": "AUSPICIOS",
  "Stands": [],
  "Auspicios": [
    {
      "Codigo": 6,
      "Nombre": "EFECTIVO - PLATA",
      "Tipo": "EFECTIVO",
      "PrecioLista": "15000.00",
      "DescuentoPorcentaje": "0.00",
      "DescuentoMonto": "0.00",
      "PrecioNeto": "15000.00",
      "BaseImponible": "15000.00",
      "Igv": "2700.00",
      "Monto": "17700.00"
    },
    {
      "Codigo": 9,
      "Nombre": "EFECTIVO - SOCIO ESTRAT�GICO",
      "Tipo": "EFECTIVO",
      "PrecioLista": "8000.00",
      "DescuentoPorcentaje": "0.00",
      "DescuentoMonto": "0.00",
      "PrecioNeto": "8000.00",
      "BaseImponible": "8000.00",
      "Igv": "1440.00",
      "Monto": "9440.00"
    }
  ],
  "Comercial": {
    "TipoDescuento": "NINGUNO",
    "SumaLista": "23000.00",
    "DescuentoTotal": "0.00",
    "BaseImponible": "23000.00",
    "TasaIgv": "18.00",
    "Igv": "4140.00",
    "Total": "27140.00"
  },
  "Modalidad": "personalizado",
  "TipoFacturacion": "01",
  "TipDocFacturacion": "6",
  "NumDocFacturacion": "20461180494",
  "RazonSocial": "EMBAJADA REAL DE LOS PAISES BAJOS",
  "DirFacturacion": "AV. JOSE A. LARCO NRO. 1301 * (EDIFICIO TORRE PARQUE MAR - PISO 13) LIMA - LIMA - MIRAFLORES",
  "Telefono": "213 9805",
  "Friso": "EMBAJADA REAL DE LOS PAISES BAJOS",
  "Cuotas": [
    {
      "Porcentaje": 40,
      "Fecha": "2026-12-07",
      "TextoLibre": "Prueba QA auspicios PERUMIN 38",
      "BaseImponible": "9200.00",
      "Igv": "1656.00",
      "Monto": "10856.00",
      "Conceptos": [
        {
          "Item": 1,
          "Concepto": "AUSPICIO",
          "BaseImponible": "9200.00",
          "Igv": "1656.00",
          "Monto": "10856.00"
        }
      ]
    },
    {
      "Porcentaje": 60,
      "Fecha": "2027-01-06",
      "BaseImponible": "13800.00",
      "Igv": "2484.00",
      "Monto": "16284.00"
    }
  ],
  "Requisitos": {
    "Oc": false,
    "Hes": false,
    "Plataforma": false,
    "PlataformaNombre": null,
    "PlataformaUrl": null,
    "Valorizacion": false,
    "Otros": null,
    "Ninguna": true,
    "CuotaOrigen": 1
  },
  "Origen": {
    "Sistema": "CONTRATOS_STANDS",
    "TipoSolicitud": "RESERVA_EMPRESA_AUSPICIO",
    "RegistradoPor": "admin@iimp.org.pe",
    "RegistradoEn": "2026-11-30T22:39:33.039Z",
    "ProgramadaPara": null
  }
}
```

## Caso 11 — **Solo auspicios**, USD, descuento global 10 %, 3 cuotas 30/30/40

- Empresa: PRODIMIN S.A.C. (factura 01)
- Resultado: **409** del SIE (ver resumen)

```json
{
  "NumeroSolicitud": "CTRS-5e649dc95b4c4660aa4091bcf",
  "TipEvCod": 2,
  "EvenCod": 19,
  "Moneda": "USD",
  "TipoCambio": "1.0000",
  "TipoEnvio": "AUSPICIOS",
  "Stands": [],
  "Auspicios": [
    {
      "Codigo": 6,
      "Nombre": "EFECTIVO - PLATA",
      "Tipo": "EFECTIVO",
      "PrecioLista": "30000.00",
      "DescuentoPorcentaje": "10.00",
      "DescuentoMonto": "3000.00",
      "PrecioNeto": "27000.00",
      "BaseImponible": "27000.00",
      "Igv": "4860.00",
      "Monto": "31860.00"
    }
  ],
  "Comercial": {
    "TipoDescuento": "PORCENTAJE",
    "SumaLista": "30000.00",
    "DescuentoTotal": "3000.00",
    "BaseImponible": "27000.00",
    "TasaIgv": "18.00",
    "Igv": "4860.00",
    "Total": "31860.00"
  },
  "Modalidad": "personalizado",
  "TipoFacturacion": "01",
  "TipDocFacturacion": "6",
  "NumDocFacturacion": "20605432183",
  "RazonSocial": "PRODIMIN S.A.C.",
  "DirFacturacion": "LA ENCALADA NRO 1388 INT. 903 URB. LIMA POLO HUNT",
  "Telefono": "51-1-51-1-997564012",
  "Friso": "PRODIMIN S.A.C.",
  "Cuotas": [
    {
      "Porcentaje": 30,
      "Fecha": "2026-12-07",
      "TextoLibre": "Prueba QA auspicios PERUMIN 38",
      "BaseImponible": "8100.00",
      "Igv": "1458.00",
      "Monto": "9558.00",
      "Conceptos": [
        {
          "Item": 1,
          "Concepto": "AUSPICIO",
          "BaseImponible": "8100.00",
          "Igv": "1458.00",
          "Monto": "9558.00"
        }
      ]
    },
    {
      "Porcentaje": 30,
      "Fecha": "2027-01-06",
      "BaseImponible": "8100.00",
      "Igv": "1458.00",
      "Monto": "9558.00"
    },
    {
      "Porcentaje": 40,
      "Fecha": "2027-02-05",
      "BaseImponible": "10800.00",
      "Igv": "1944.00",
      "Monto": "12744.00"
    }
  ],
  "Requisitos": {
    "Oc": false,
    "Hes": false,
    "Plataforma": false,
    "PlataformaNombre": null,
    "PlataformaUrl": null,
    "Valorizacion": false,
    "Otros": null,
    "Ninguna": true,
    "CuotaOrigen": 1
  },
  "Origen": {
    "Sistema": "CONTRATOS_STANDS",
    "TipoSolicitud": "RESERVA_EMPRESA_AUSPICIO",
    "RegistradoPor": "admin@iimp.org.pe",
    "RegistradoEn": "2026-11-30T22:39:33.045Z",
    "ProgramadaPara": null
  }
}
```

