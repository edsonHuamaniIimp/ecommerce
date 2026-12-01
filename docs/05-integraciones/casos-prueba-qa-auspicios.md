# 20 casos de prueba en QA — envío de stands y/o auspicios al SIE

Ambiente: **QA** · Evento: PERUMIN 38 (2/19) · Pantalla: `/dashboard/facturacion-auspicios`.
Cada caso es una solicitud `reserva_empresa_auspicio` con su facturación y cuotas (la cuota 1 siempre se puede solicitar). Los stands usados
quedan en estado *reservado* con el rótulo `PRUEBA-AUS-NN`. Los códigos de auspicio son los del SIE (5 = EFECTIVO - ORO, 6 = PLATA, 9 = SOCIO
ESTRATÉGICO, 3 = COLABORADOR, 2 = COBRE). Los 20 casos se validaron con el API de lectura (`/integracion/solicitud`): todos cuadran.

> El envío al SIE sigue **apagado** en QA (`SIE_AUSPICIOS_HABILITADO=false`) hasta que el SIE avise que está en pruebas.

| # | Caso | Empresa (comprobante) | Mon. | Stands | Auspicios (código SIE) | Total con IGV | Cuotas |
|---|---|---|---|---|---|---|---|
| 01 | Solo stands USD, 1 stand, pago 100 %, sin descuento | ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura) | USD | 846 | — | 8,779.20 | 100%=8779.2 |
| 02 | Solo stands USD, 2 stands, 50/50 | TOYOTA DEL PERU S A (factura) | USD | 847, 848 | — | 17,558.40 | 50%=8779.2 · 50%=8779.2 |
| 03 | Solo stands PEN, 2 stands, 50/50, sin descuento | EMBAJADA REAL DE LOS PAISES BAJOS (factura) | PEN | 849, 850 | — | 61,454.40 | 50%=30727.2 · 50%=30727.2 |
| 04 | Solo stands USD, 2 stands, 30/30/40, descuento global 10 % | PRODIMIN S.A.C. (factura) | USD | 852, 855 | — | 15,802.56 | 30%=4740.77 · 30%=4740.77 · 40%=6321.02 |
| 05 | Solo stands USD, 3 stands preferenciales, descuento por stand (2 % / 5 % / 0 %), 20/80 | ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura) | USD | 845, 851, 853 | — | 31,946.38 | 20%=6389.28 · 80%=25557.1 |
| 06 | Solo stands PEN, 1 stand, 100 %, descuento global 5 % | POSITIVE IMPACT S.A.C. (factura) | PEN | 858 | — | 29,190.84 | 100%=29190.84 |
| 07 | Solo stands USD, 1 stand, boleta a persona natural (DNI), 100 % | GRONDEL, HUGO (boleta) | USD | 861 | — | 8,779.20 | 100%=8779.2 |
| 08 | Solo auspicios USD, 1 auspicio Oro, 50/50 | ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura) | USD | — | 5 EFECTIVO - ORO 25000USD | 29,500.00 | 50%=14750 · 50%=14750 |
| 09 | Solo auspicios PEN, 1 auspicio, 100 % | TOYOTA DEL PERU S A (factura) | PEN | — | 5 EFECTIVO - ORO 80000PEN | 94,400.00 | 100%=94400 |
| 10 | Solo auspicios USD, 2 auspicios (Plata + Cena de gala), 40/60 | EMBAJADA REAL DE LOS PAISES BAJOS (factura) | USD | — | 6 EFECTIVO - PLATA 15000USD; 9 EFECTIVO - SOCIO ESTRAT�GICO 8000USD | 27,140.00 | 40%=10856 · 60%=16284 |
| 11 | Solo auspicios USD, 1 auspicio, descuento global 10 %, 30/30/40 | PRODIMIN S.A.C. (factura) | USD | — | 6 EFECTIVO - PLATA 30000USD | 31,860.00 | 30%=9558 · 30%=9558 · 40%=12744 |
| 12 | Solo auspicios PEN, 3 auspicios (uno digitado en USD), 50/50 | POSITIVE IMPACT S.A.C. (factura) | PEN | — | 5 EFECTIVO - ORO 60000PEN; 3 EFECTIVO - COLABORADOR 12000PEN; 2 EFECTIVO - COBRE 5000USD | 105,610.00 | 50%=52805 · 50%=52805 |
| 13 | Solo auspicios USD, empresa extranjera (boleta, documento 0), 100 % | DIEMME FILTRATION SRL (boleta) | USD | — | 6 EFECTIVO - PLATA 18000USD | 21,240.00 | 100%=21240 |
| 14 | Stands y auspicios USD, 2 stands + 1 auspicio, 50/50, sin descuento | ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura) | USD | 863, 864 | 5 EFECTIVO - ORO 25000USD | 47,058.40 | 50%=23529.2 · 50%=23529.2 |
| 15 | Stands y auspicios PEN, 2 stands + 2 auspicios, 50/50, sin descuento | TOYOTA DEL PERU S A (factura) | PEN | 865, 866 | 6 EFECTIVO - PLATA 40000PEN; 3 EFECTIVO - COLABORADOR 12000PEN | 122,814.40 | 50%=61407.2 · 50%=61407.2 |
| 16 | Stands y auspicios USD, 2 stands + 1 auspicio, descuento global 10 %, 20/30/50 | EMBAJADA REAL DE LOS PAISES BAJOS (factura) | USD | 867, 868 | 5 EFECTIVO - ORO 25000USD | 44,264.16 | 20%=8852.83 · 30%=13279.25 · 50%=22132.08 |
| 17 | Stands y auspicios USD, 3 stands preferenciales con descuento por stand + 2 auspicios, 50/50 | PRODIMIN S.A.C. (factura) | USD | 854, 856, 857 | 6 EFECTIVO - PLATA 20000USD; 9 EFECTIVO - SOCIO ESTRAT�GICO 10000USD | 66,910.25 | 50%=33455.13 · 50%=33455.12 |
| 18 | Stands y auspicios PEN, 2 stands + 1 auspicio, descuento global 8 %, 100 % | POSITIVE IMPACT S.A.C. (factura) | PEN | 859, 860 | 5 EFECTIVO - ORO 90000PEN | 167,920.61 | 100%=167920.61 |
| 19 | Ejemplo exhibidores = auspicios (50 % / 50 % por concepto) y cuota 2 ya habilitada (vence en 10 dias) | ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura) | USD | 826 | 6 EFECTIVO - PLATA 7290USD | 17,204.40 | 50%=8602.2 · 50%=8602.2 |
| 20 | Stands y auspicios USD, 2 stands + 1 auspicio, empresa extranjera (boleta), 50/50 | DIEMME FILTRATION SRL (boleta) | USD | 828, 829 | 6 EFECTIVO - PLATA 15000USD | 34,904.40 | 50%=17452.2 · 50%=17452.2 |

## Limpiar o recrear
Los casos se identifican por `solicitud.created_ip = 'PRUEBA-AUS-NN'`. Para borrarlos y devolver los stands a *disponible* se ejecuta el mismo script en modo `limpiar`.

## Estado del lote 1 (casos 01 a 20) al 30-11-2026

- **Enviados al SIE (contrato):** 10 (0000000041), 14 (0000000038), 16 (0000000039), 17 (0000000036), 18 (0000000040), 20 (0000000037).
- **Rechazado con 409:** 11 (PRODIMIN repite el auspicio 6).
- **Darían 409 si se envían** (repiten un auspicio que la empresa ya tiene en el SIE): 08, 12 y 13.
- **Se pueden enviar:** 01 a 07, 09, 15 y 19.

## Lote 2 — casos 21 a 40

Creados el 30-11-2026. Regla del SIE: una empresa no puede repetir el mismo auspicio (código) en el mismo evento; por eso cada empresa usa códigos distintos a los que ya tiene en el SIE
y entre estos casos. Todos se validaron con el API de lectura (`/integracion/solicitud`) y cuadran. Quedan sin usar solo los stands E-87 y los bloques 3D.

| # | Caso | Empresa (comprobante) | Mon. | Stands | Auspicios (código SIE) | Total con IGV | Cuotas |
|---|---|---|---|---|---|---|---|
| 21 | Solo stands USD, 1 stand, 100 %, sin descuento | ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura) | USD | 830 | — | 8,602.20 | 100%=8602.2 |
| 22 | Solo stands PEN, 1 stand, 50/50, sin descuento | TOYOTA DEL PERU S A (factura) | PEN | 831 | — | 30,107.70 | 50%=15053.85 · 50%=15053.85 |
| 23 | Solo stands USD, 2 stands, descuento global 15 %, 20/80 | EMBAJADA REAL DE LOS PAISES BAJOS (factura) | USD | 832, 833 | — | 14,623.74 | 20%=2924.75 · 80%=11698.99 |
| 24 | Solo stands USD, 1 stand (25 m2), descuento por stand 5 %, 30/70 | PRODIMIN S.A.C. (factura) | USD | E-105 | — | 16,310.55 | 30%=4893.17 · 70%=11417.38 |
| 25 | Solo stands PEN, 1 stand preferencial, descuento global 10 %, 100 % | POSITIVE IMPACT S.A.C. (factura) | PEN | 862 | — | 34,345.08 | 100%=34345.08 |
| 26 | Solo auspicios USD, 1 auspicio (AGRADECIMIENTO), 100 % | ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura) | USD | — | 1 EFECTIVO - AGRADECIMIENTO 12000USD | 14,160.00 | 100%=14160 |
| 27 | Solo auspicios PEN, 1 auspicio (ESPACIOS PUBLICITARIOS), 50/50 | TOYOTA DEL PERU S A (factura) | PEN | — | 4 EFECTIVO - ESPACIOS PUBLICITARIOS 30000PEN | 35,400.00 | 50%=17700 · 50%=17700 |
| 28 | Solo auspicios USD, 2 auspicios (COBRE + COLABORADOR), descuento global 5 %, 40/60 | EMBAJADA REAL DE LOS PAISES BAJOS (factura) | USD | — | 2 EFECTIVO - COBRE 9000USD; 3 EFECTIVO - COLABORADOR 6000USD | 16,815.00 | 40%=6726 · 60%=10089 |
| 29 | Solo auspicios USD, 1 auspicio (AGRADECIMIENTO), 20/30/50 | PRODIMIN S.A.C. (factura) | USD | — | 1 EFECTIVO - AGRADECIMIENTO 20000USD | 23,600.00 | 20%=4720 · 30%=7080 · 50%=11800 |
| 30 | Solo auspicios PEN, 2 auspicios (PLATA + COBRE), descuento global 8 %, 100 % | POSITIVE IMPACT S.A.C. (factura) | PEN | — | 6 EFECTIVO - PLATA 70000PEN; 2 EFECTIVO - COBRE 8000PEN | 84,676.80 | 100%=84676.8 |
| 31 | Solo auspicios USD, empresa extranjera (boleta), 1 auspicio (COBRE), 100 % | DIEMME FILTRATION SRL (boleta) | USD | — | 2 EFECTIVO - COBRE 11000USD | 12,980.00 | 100%=12980 |
| 32 | Solo auspicios USD, 2 auspicios (PREMIO CONCURSO ESCOLAR + PROGRAMA ACADEMICO), 50/50 | ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura) | USD | — | 7 EFECTIVO - PREMIO CONCURSO ESCOLAR 5000USD; 8 EFECTIVO - PROGRAMA ACAD�MICO 7000USD | 14,160.00 | 50%=7080 · 50%=7080 |
| 33 | Solo auspicios USD, 2 auspicios (AGRADECIMIENTO + COBRE), 30/70 | TOYOTA DEL PERU S A (factura) | USD | — | 1 EFECTIVO - AGRADECIMIENTO 15000USD; 2 EFECTIVO - COBRE 10000USD | 29,500.00 | 30%=8850 · 70%=20650 |
| 34 | Solo auspicios PEN, 1 auspicio (COLABORADOR) digitado en USD, 100 % | PRODIMIN S.A.C. (factura) | PEN | — | 3 EFECTIVO - COLABORADOR 8000USD | 33,040.00 | 100%=33040 |
| 35 | Stands y auspicios USD, 1 stand + 1 auspicio (ESPACIOS PUBLICITARIOS), 50/50 | EMBAJADA REAL DE LOS PAISES BAJOS (factura) | USD | 834 | 4 EFECTIVO - ESPACIOS PUBLICITARIOS 10000USD | 20,402.20 | 50%=10201.1 · 50%=10201.1 |
| 36 | Stands y auspicios PEN, 1 stand (25 m2) + 1 auspicio (COLABORADOR), descuento global 10 %, 50/50 | POSITIVE IMPACT S.A.C. (factura) | PEN | E-106 | 3 EFECTIVO - COLABORADOR 30000PEN | 85,942.35 | 50%=42971.18 · 50%=42971.17 |
| 37 | Stands y auspicios USD, 2 stands con descuento por stand (4 % / 0 %) + 1 auspicio (ESPACIOS PUBLICITARIOS), 50/50 | PRODIMIN S.A.C. (factura) | USD | 108-A, 237-A | 4 EFECTIVO - ESPACIOS PUBLICITARIOS 15000USD | 34,907.23 | 50%=17453.62 · 50%=17453.61 |
| 38 | Stands y auspicios USD, empresa extranjera (boleta), 1 stand (25 m2) + 1 auspicio (COLABORADOR), 50/50 | DIEMME FILTRATION SRL (boleta) | USD | E-83 | 3 EFECTIVO - COLABORADOR 9000USD | 28,154.80 | 50%=14077.4 · 50%=14077.4 |
| 39 | Stands y auspicios USD, 2 stands (25 m2) + 1 auspicio (SOCIO ESTRATEGICO), descuento global 12 %, 20/30/50 | TOYOTA DEL PERU S A (factura) | USD | E-84, E-85 | 9 EFECTIVO - SOCIO ESTRAT�GICO 20000USD | 50,985.44 | 20%=10197.09 · 30%=15295.63 · 50%=25492.72 |
| 40 | Stands y auspicios PEN, 1 stand (25 m2) + 1 auspicio (COBRE), 100 % | ABASTECEDORES Y SERVICIOS INDUSTRIALES S.A. (factura) | PEN | E-86 | 2 EFECTIVO - COBRE 18000PEN | 81,331.50 | 100%=81331.5 |

Script: `scripts/seed-auspicios-qa.cjs` (lote 1). El lote 2 se sembró con la misma lógica y distintos casos.

### Actualización: lote 2 enviado

Los casos 21 a 40 se enviaron al SIE de QA el 30-11-2026 (contratos 0000000042 a 0000000061); los 20 fueron aceptados. Ver [envios-prueba-qa-auspicios.md](./envios-prueba-qa-auspicios.md).
