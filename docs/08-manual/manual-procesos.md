# Manual de procesos

> **Tipo:** Manual interno
> **Tema:** Cómo se contrata un stand, de principio a fin
> **Sistema:** Portal de Reserva de Stands del IIMP
> **Dirigido a:** Todas las áreas del IIMP que usan el portal
> **Versión:** 1.0
> **Fecha:** 22 de diciembre de 2026

## 1. Para qué sirve este manual

Describe los procesos que atiende el portal: quién participa, qué recibe, qué entrega y qué reglas cumple.

Los otros manuales explican **qué botón usar**. Este explica **cómo se conecta el trabajo de todas las áreas**.

### Control de versiones

| Versión | Fecha | Cambio |
|---|---|---|
| 1.0 | 22/12/2026 | Primera versión. |

## 2. Cómo leer los diagramas

Los procesos están en tres niveles, de lo general a lo detallado.

| Nivel | Qué muestra | Diagrama |
|---|---|---|
| 0 | Todos los procesos del portal. | Mapa de procesos |
| 1 | Cómo un proceso le entrega trabajo al siguiente. | Proceso general y proceso de debida diligencia |
| 2 | Las actividades de cada proceso, paso a paso. | Un diagrama por proceso |

Los diagramas usan la notación **BPMN 2.0**. Se pueden abrir y editar en Bizagi.

| Símbolo | Significado |
|---|---|
| Carril horizontal | Área o persona que hace el trabajo. |
| Círculo de línea fina | Inicio. |
| Círculo de línea gruesa | Fin. |
| Círculo con reloj | Se activa cuando se cumple un plazo. |
| Rectángulo con una persona | Actividad que hace una persona. |
| Rectángulo con engranajes | Actividad que hace el sistema. |
| Rectángulo con un **+** | Proceso con su propio diagrama. |
| Rombo con una **X** | Decisión: sigue un solo camino. |
| Rombo con un **+** | Los caminos avanzan a la vez, o se espera a que terminen todos. |

## 3. Mapa de procesos

![Mapa de procesos](../09-procesos/00-mapa-procesos.png)

*Figura 1. Mapa de procesos del portal.*

**Estratégicos:** lo que se define antes de vender. **Operativos:** el trabajo con cada empresa, desde su cuenta hasta el pago. **Soporte:** lo que mantiene funcionando a los demás.

## 4. Proceso general

![Proceso general](../09-procesos/00-proceso-general.png)

*Figura 2. Cómo se conectan los procesos operativos.*

Hay dos formas de empezar:

- **La empresa reserva por su cuenta.** Es la solicitud regular. Exige que la empresa esté **APTA** en debida diligencia.
- **El IIMP reserva a nombre de la empresa.** Se usa en pabellones internacionales y auspicios. La debida diligencia no bloquea estas reservas.

| Proceso | Recibe | Entrega | A quién |
|---|---|---|---|
| P1 Registrar al cliente | Pedido de cuenta | Cuenta y datos de la empresa | P2 y P3 |
| P2 Evaluar a la empresa | Expediente de la empresa | Resultado **APTO** o **NO APTO** | P3 |
| P3 Contratar stands | Stands elegidos y empresa APTA | Contrato firmado por el cliente | P4 |
| P4 Aprobar el contrato | Contrato y anexos | Contrato aprobado y orden de pago | P5 |
| P5 Facturar y cobrar | Orden de pago y cuotas | Cuotas pagadas | Cierre |

> **Nota:** En pabellones y auspicios la orden de pago se crea junto con la reserva. Por eso P5 empieza sin esperar la firma.

## 5. P1 · Registrar al cliente

| Ficha | Detalle |
|---|---|
| Objetivo | Que la empresa tenga una cuenta con datos correctos. |
| Responsable | Administrador del portal. |
| Participa | Cliente. |
| Empieza cuando | Una empresa pide su cuenta, o el IIMP necesita registrarla. |
| Entradas | RUC o documento del país, correo y representante legal. |
| Salidas | Cuenta activa, ficha de la empresa y del representante. |
| Reglas | Los datos de la empresa salen en el contrato y en la factura. El enlace de activación vence en 60 minutos. |
| Registros | Solicitud de cuenta, ficha de la empresa y motivo si se rechaza. |
| Indicadores sugeridos | Cuentas pendientes. Días entre el pedido y la aprobación. |
| Más detalle | Manual del Administrador, secciones 3 y 6. |

![Registrar al cliente](../09-procesos/06-registro-cliente.png)

*Figura 3. Registrar al cliente.*

## 6. P2 · Evaluar a la empresa (debida diligencia)

| Ficha | Detalle |
|---|---|
| Objetivo | Saber si el IIMP puede contratar con la empresa y con las personas vinculadas a ella. |
| Responsable | SIG / Logística. |
| Participan | Empresa, Comunicaciones, Legal y Gerencia. |
| Empieza cuando | La empresa envía su expediente, o SIG lo importa. |
| Entradas | Datos de la empresa, vínculos, Ficha RUC, vigencia de poderes, documento de identidad y declaración jurada. |
| Salidas | Conclusión final: **APTO** por 6 meses, **NO APTO** o **SIN RESPUESTA**. |
| Reglas | Se evalúa a la empresa y a cada vínculo. SIG concluye. Un hallazgo grave en un vínculo lleva todo el expediente a Legal. |
| Registros | Expediente, matriz de evaluación, evidencias, informe FRM-LOG-104 e historial. |
| Indicadores sugeridos | Expedientes por estado. Días hasta la conclusión. Porcentaje de expedientes observados. Casos enviados a Legal. DD por vencer. |
| Más detalle | Manual interno de Debida Diligencia. |

| Subproceso | Recibe | Entrega |
|---|---|---|
| P2.1 Registrar y enviar | Datos y documentos de la empresa | Expediente en Documentación recibida |
| P2.2 Revisar documentos | Expediente | Documentos conformes y vínculos completos |
| P2.3 Evaluar vínculos | Lista de vínculos | Resultado de SIG y de Comunicaciones por vínculo |
| P2.4 Revisar en Legal | Caso con hallazgo y su motivo | Opinión legal o decisión de Gerencia |
| P2.5 Concluir | Evaluación completa | APTO o NO APTO |
| P2.6 Reutilizar o renovar | DD anterior de la empresa | DD vigente o expediente nuevo |
| P2.7 Importar | Excel del formulario de Google | Expedientes en Documentación recibida |

![Proceso de debida diligencia](../09-procesos/05-debida-diligencia.png)

*Figura 4. Proceso de debida diligencia y sus subprocesos.*

### 6.1 P2.1 · Registrar y enviar el expediente

**Responsable:** Empresa. **Resultado:** expediente enviado.

![Registrar y enviar el expediente](../09-procesos/05-1-dd-registro.png)

*Figura 5. P2.1 Registrar y enviar el expediente.*

**Punto de control:** el portal no deja enviar si falta un dato o un documento obligatorio.

### 6.2 P2.2 · Revisar los documentos y pedir correcciones

**Responsable:** SIG. **Resultado:** documentos conformes y vínculos completos.

![Revisar los documentos](../09-procesos/05-2-dd-documentos.png)

*Figura 6. P2.2 Revisar los documentos y pedir correcciones.*

**Punto de control:** SIG declara que todos los vínculos están completos antes de enviarlos a Comunicaciones.

### 6.3 P2.3 · Evaluar los vínculos

**Responsables:** SIG y Comunicaciones, a la vez. **Resultado:** cada vínculo con resultado de las dos áreas.

![Evaluar los vínculos](../09-procesos/05-3-dd-vinculos.png)

*Figura 7. P2.3 Evaluar los vínculos.*

**Punto de control:** cada hallazgo tiene evidencia y cada resultado observado tiene su explicación.

### 6.4 P2.4 · Revisar en Legal y Gerencia

**Responsable:** Legal. **Resultado:** el caso vuelve a SIG o queda NO APTO.

![Revisar en Legal y Gerencia](../09-procesos/05-4-dd-legal.png)

*Figura 8. P2.4 Revisar en Legal y Gerencia.*

**Punto de control:** un caso observado por Legal no avanza sin la decisión de Gerencia.

### 6.5 P2.5 · Registrar la conclusión final

**Responsable:** SIG. **Resultado:** empresa APTO o NO APTO.

![Registrar la conclusión final](../09-procesos/05-5-dd-conclusion.png)

*Figura 9. P2.5 Registrar la conclusión final.*

**Punto de control:** sin la respuesta de Comunicaciones, el APTO pide confirmación y queda en el historial. Con Legal pendiente no se puede registrar.

### 6.6 P2.6 · Reutilizar o renovar la debida diligencia

**Responsables:** Empresa y SIG. **Resultado:** DD vigente o expediente nuevo.

![Reutilizar o renovar](../09-procesos/05-6-dd-vigencia.png)

*Figura 10. P2.6 Reutilizar o renovar la debida diligencia.*

**Punto de control:** una DD vencida no permite aprobar solicitudes regulares.

### 6.7 P2.7 · Importar expedientes desde Excel

**Responsable:** SIG. **Resultado:** expedientes creados o completados.

![Importar expedientes](../09-procesos/05-7-dd-importacion.png)

*Figura 11. P2.7 Importar expedientes desde Excel.*

**Punto de control:** nada se guarda hasta confirmar. Lo que ya existe no se reemplaza.

### 6.8 Estados del expediente

![Estados del expediente](../09-procesos/05-8-dd-estados.png)

*Figura 12. Estados del expediente y qué los cambia.*

## 7. P3.1 · Solicitud regular

| Ficha | Detalle |
|---|---|
| Objetivo | Obtener un contrato firmado por una empresa APTA. |
| Responsable | Área de Asociados. |
| Participan | Cliente y Debida Diligencia. |
| Empieza cuando | El cliente reserva un stand desde el portal. |
| Entradas | Stand, cuotas, Ficha RUC, Vigencia de Poder y DNI o pasaporte del representante. |
| Salidas | Contrato firmado y solicitud aprobada por el Asociado. |
| Reglas | Sin empresa APTA no se envía el contrato ni se aprueba. Si se rechaza, el stand queda libre. |
| Registros | Solicitud, documentos con sus versiones, contrato, comentarios e historial. |
| Indicadores sugeridos | Solicitudes pendientes. Días hasta la firma. Porcentaje de solicitudes observadas. |
| Más detalle | Manual del Asociado. |

| Situación | Qué cambia en el proceso |
|---|---|
| El cliente firmó fuera del portal | El Asociado sube el PDF. Luego aprueba y sigue al SGC. |
| Firmaron el cliente y Gerencia | El Asociado sube el PDF. La solicitud queda aprobada, no va al SGC y pasa a Facturación. |
| Cambian las cuotas antes de aprobar | Se genera otro contrato. Si ya estaba firmado, se firma de nuevo. |
| El cliente pide reevaluar un rechazo | El administrador la acepta o la rechaza. Si la acepta, vuelve al Asociado. |

![Solicitud regular](../09-procesos/01-solicitud-regular.png)

*Figura 13. Solicitud regular.*

### 7.1 Estados de la solicitud

![Estados de la solicitud](../09-procesos/01-1-solicitud-estados.png)

*Figura 14. Estados de una solicitud regular y qué los cambia.*

## 8. P3.2 · Pabellón internacional

| Ficha | Detalle |
|---|---|
| Objetivo | Contratar varios stands para un pabellón. |
| Responsable | Administrador del portal. |
| Participan | Asociado, Cliente, Gerencia y Facturación. |
| Empieza cuando | Hay un acuerdo con la empresa. |
| Entradas | Empresa, stands, descuento, plantilla de contrato y cuotas. |
| Salidas | Contrato con las dos firmas, stands reservados y orden de pago. |
| Reglas | El contrato **no va al SGC**. Lo firman en PDF el cliente y Gerencia. Las cuotas no se editan después. |
| Registros | Solicitud PI, contrato generado y contrato firmado. |
| Indicadores sugeridos | Pabellones sin contrato firmado. Días hasta la firma. |
| Más detalle | Manual de PI y auspicios, sección 5. |

![Pabellón internacional](../09-procesos/03-pabellon-internacional.png)

*Figura 15. Pabellón internacional.*

## 9. P3.3 · Stands y auspicios

| Ficha | Detalle |
|---|---|
| Objetivo | Registrar los stands y auspicios acordados con una empresa. |
| Responsable | Administrador del portal. |
| Participan | Área legal y Facturación. |
| Empieza cuando | Hay un acuerdo de auspicio. |
| Entradas | Empresa, stands, auspicios con su importe y cuotas. |
| Salidas | Solicitud aprobada y orden de pago. |
| Reglas | El área legal trabaja el contrato en el SGC y lo vincula. El RUC debe coincidir. Se pide una factura por cada cuota. |
| Registros | Solicitud, vínculo con el SGC y reparto del monto entre stand y auspicio. |
| Indicadores sugeridos | Solicitudes sin contrato vinculado. Monto facturado frente al acordado. |
| Más detalle | Manual de PI y auspicios, sección 6. |

![Stands y auspicios](../09-procesos/04-stands-auspicios.png)

*Figura 16. Stands y auspicios.*

## 10. P4 · Aprobar el contrato en el SGC

| Ficha | Detalle |
|---|---|
| Objetivo | Que Legal y Gerencia aprueben el contrato. |
| Responsable | Área legal. |
| Participan | Gerencia, Asociado y Cliente. |
| Empieza cuando | El Asociado aprueba la solicitud. |
| Entradas | Contrato firmado por el cliente y anexos. |
| Salidas | Contrato aprobado y orden de pago. |
| Reglas | Una corrección crea una versión nueva; no borra la anterior. Si se corrige el contrato, el cliente firma otra vez. |
| Registros | Expediente del SGC, observaciones y versiones de documentos. |
| Indicadores sugeridos | Contratos en revisión. Porcentaje de devoluciones. Días hasta la aprobación. |
| Más detalle | Manual del Asociado, secciones 5.3 y 5.5. Guía de subsanación SGC. |

> **Importante:** **Cerrar con contrato firmado** se usa solo si el PDF ya tiene las dos firmas. No se puede deshacer y el SGC envía la copia final al cliente.

![Aprobar el contrato en el SGC](../09-procesos/07-contrato-sgc.png)

*Figura 17. Aprobar el contrato en el SGC.*

## 11. P5 · Facturar y cobrar

| Ficha | Detalle |
|---|---|
| Objetivo | Emitir las facturas y registrar el pago de todas las cuotas. |
| Responsable | Área de Facturación. |
| Participan | Cliente y SIE, el sistema que emite las facturas. |
| Empieza cuando | Se crea la orden de pago. |
| Entradas | Orden de pago, cuotas y requisitos de la empresa (orden de compra, HES u otros). |
| Salidas | Facturas emitidas y cuotas pagadas. |
| Reglas | La cuota 1 se solicita en cualquier momento; las demás, desde 30 días antes de su fecha. El pago lo informa el SIE: no se confirma en el portal. Cambiar cuotas exige una adenda. |
| Registros | Solicitud de factura, factura, constancia de pago, adendas y errores del SIE. |
| Indicadores | Contratado, facturado, por facturar, cobrado y pendiente de cobro. Están en **Estadísticas**. |
| Más detalle | Manual de Facturación. |

![Facturación](../09-procesos/02-facturacion.png)

*Figura 18. Facturación y cobro.*

## 12. Quién hace qué

**R** = hace el trabajo. **A** = decide o aprueba. **C** = aporta información. **I** = recibe el resultado.

| Proceso | Cliente | Asociado | SIG | Comunic. | Legal | Gerencia | Factur. | Admin. |
|---|---|---|---|---|---|---|---|---|
| P1 Registrar | R | – | – | – | – | – | – | A |
| P2 Evaluar | R | I | A | R | R | C | – | I |
| P3.1 Regular | R | A | C | – | – | – | I | C |
| P3.2 Pabellón | R | R | – | – | – | A | I | R |
| P3.3 Auspicio | C | I | – | – | A | – | I | R |
| P4 Contrato | R | R | – | – | R | A | I | C |
| P5 Facturar | R | I | – | – | – | – | A | C |

## 13. Procesos estratégicos y de soporte

| Código | Proceso | Responsable | Dónde se trabaja |
|---|---|---|---|
| E1 | Planificar el evento | Administrador | Gestión de Eventos, Gestión de Stands |
| E2 | Definir tarifas y cuotas | Administrador | Gestión de Eventos, Configuración |
| E3 | Definir reglas de evaluación | SIG y Administrador | Administración DD |
| E4 | Medir resultados | Cada área | Panel de Control, Reportes, Estadísticas |
| S1 | Usuarios, roles y permisos | Administrador | Usuarios, Roles y Permisos |
| S2 | Integraciones: SGC, SIE y correo | Sistemas | Automático |
| S3 | Alertas y notificaciones | Portal | Campana y correo |
| S4 | Archivo de documentos | Cada área | Detalle de la solicitud, Centro documental |
| S5 | Historial y auditoría | Portal | Pestañas de historial |
| S6 | Manuales y capacitación | Sistemas | Manuales y diagramas |

## 14. Glosario

| Término | Significado |
|---|---|
| APTO / APTA | La empresa puede contratar. |
| DD | Debida diligencia: evaluación de la empresa y de sus vínculos. |
| Expediente | Carpeta con los datos, documentos y resultados de un caso. |
| Orden de pago | Registro que permite a Facturación cobrar las cuotas. |
| Proceso | Conjunto de actividades que convierte una entrada en un resultado. |
| SGC | Sistema de Gestión de Contratos, donde trabajan Legal y Gerencia. |
| SIE | Sistema del IIMP que emite facturas y registra pagos. |
| SIG | Sistema Integrado de Gestión, área que conduce la debida diligencia. |
| Subsanar | Corregir lo observado. |
| Vínculo | Persona o empresa relacionada con la empresa evaluada. |
