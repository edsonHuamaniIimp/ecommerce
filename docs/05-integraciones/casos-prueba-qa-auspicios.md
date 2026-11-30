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
