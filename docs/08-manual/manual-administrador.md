# Manual del Administrador

> **Tema:** Cómo configurar y administrar el portal
> **Sistema:** Portal de Reserva de Stands del IIMP
> **Dirigido a:** Administradores del portal
> **Versión:** 1.0
> **Fecha:** 22 de diciembre de 2026

## 1. Para qué sirve este manual

Explica las tareas que solo hace el **administrador**: dar accesos, registrar empresas, preparar el evento, configurar el portal y resolver casos especiales.

**No incluye** el trabajo diario de cada área. Eso está en su propio manual:

| Tarea | Manual |
|---|---|
| Revisar solicitudes de alquiler | Manual del Asociado |
| Registrar facturas y pagos | Manual de Facturación |
| Pabellones internacionales y auspicios | Manual de PI y auspicios |
| Evaluar empresas | Manual interno de Debida Diligencia |

> **Nota:** Las empresas, personas y correos de las imágenes son inventados.

### Control de versiones

| Versión | Fecha | Cambio |
|---|---|---|
| 1.0 | 22/12/2026 | Primera versión. |

## 2. Qué ves al entrar

El menú de la izquierda muestra todas las secciones. **Panel de Control** resume los stands y montos del evento elegido.

![Panel de Control](img-admin/01-panel.png)

*Figura 1. Panel de Control y menú del administrador.*

> **Importante:** Todo lo que haces se aplica al evento que aparece arriba, junto a tu correo. Revísalo antes de trabajar.

## 3. Aprobar solicitudes de cuenta

Cuando una empresa pide acceso desde el portal, su pedido llega aquí.

1. En el menú, abre **Administración > Roles y Permisos**.
2. En **Solicitudes de cuenta**, revisa la empresa y el correo.
3. Haz clic en el **check verde** para aprobar o en la **X roja** para rechazar.

![Solicitudes de cuenta](img-admin/04-solicitudes-cuenta.png)

*Figura 2. Solicitudes de cuenta pendientes.*

| Acción | Qué pasa |
|---|---|
| Aprobar | Se crea la cuenta de cliente. La persona recibe un correo con un enlace que vence en 60 minutos. |
| Rechazar | Escribes el motivo y se envía por correo. |

> **Importante:** **Aprobar** no pide confirmación.

## 4. Usuarios

En el menú, abre **Administración > Usuarios**.

![Usuarios](img-admin/02-usuarios.png)

*Figura 3. Lista de usuarios.*

### 4.1 Crear un usuario

1. Haz clic en **Nuevo usuario**.
2. Completa el documento, los nombres y el correo.
3. Busca la **empresa** de la persona.
4. Elige el **rol**.
5. Haz clic en **Crear usuario**.

![Nuevo usuario](img-admin/03-nuevo-usuario.png)

*Figura 4. Datos del nuevo usuario.*

La persona recibe por correo una contraseña temporal y la cambia al entrar.

> **Consejo:** Para muchas personas, usa **Crear varios** y escribe una por línea.

### 4.2 Otras acciones

| Botón | Para qué sirve |
|---|---|
| Lápiz | Cambiar el correo o la empresa. |
| Enviar accesos | Enviar una contraseña temporal nueva. |
| Deshabilitar | Quitar el acceso. Se puede volver a habilitar. |
| Desactivar en lote | Quitar el acceso a varias cuentas, hasta 200. |
| Habilitar en lote | Programar el día y la hora en que se activan. |

> **Importante:** **Enviar accesos** no pide confirmación. La contraseña anterior deja de funcionar.

## 5. Roles y permisos

El **rol** define qué ve y qué hace cada persona.

1. Abre **Administración > Roles y Permisos**.
2. Haz clic en un rol para ver sus permisos.
3. Marca o desmarca las casillas.

![Permisos de un rol](img-admin/05-roles.png)

*Figura 5. Permisos del rol Asociado.*

- Cada casilla **se guarda al instante**.
- El cambio se aplica cuando la persona **vuelve a iniciar sesión**.
- En **Módulos por rol** eliges qué secciones ve cada rol. Si quitas un módulo, el rol pierde también sus permisos.
- En **Usuarios** cambias el rol de una persona que ya tiene cuenta.

> **Importante:** Un cambio de permisos afecta a **todas** las personas con ese rol.

> **Consejo:** Para crear una cuenta, usa siempre **Usuarios > Nuevo usuario**.

## 6. Empresas

En el menú, abre **Empresas**.

![Empresas](img-admin/06-empresas.png)

*Figura 6. Empresas registradas.*

### 6.1 Registrar una empresa

1. Haz clic en **Nueva empresa**.
2. Elige **RUC** o **RUT** y escribe el número.
3. Haz clic en **Consultar**. El portal completa los datos si la encuentra.
4. Registra al menos un **correo**.
5. Agrega al **representante legal**.
6. Haz clic en **Registrar empresa**.

![Nueva empresa](img-admin/07-nueva-empresa.png)

*Figura 7. Datos de la nueva empresa.*

> **Importante:** Estos datos salen en el **contrato**. Revísalos bien.

Para muchas empresas usa **Carga masiva**: un archivo Excel o CSV de hasta 500 filas y 5 MB.

### 6.2 Botones de cada empresa

| Botón | Para qué sirve |
|---|---|
| Ojo | Ver la información validada. |
| Llave | Crear la cuenta de acceso. Muestra la contraseña **una sola vez** y no envía correo. |
| Sobre | Enviar una contraseña temporal por correo. |
| Calendario | Cambiar fechas y porcentajes de pago (Modalidad 4). |
| Lápiz | Editar los datos o el correo de acceso. |
| Encendido | Activar o desactivar la empresa. |

### 6.3 Cambiar el correo de acceso

1. Haz clic en el **lápiz** y luego en **Cambiar correo de acceso**.
2. Escribe el correo nuevo y confirma.

El portal avisa al correo anterior y al nuevo, y cierra la sesión abierta.

> **Importante:** Desactivar una empresa solo **bloquea sus reservas**. Para quitar el acceso, deshabilita a su usuario en **Usuarios**.

## 7. Preparar el evento

1. En el menú, abre **Eventos > Gestión de Eventos**.
2. Haz clic en el evento y luego en el **lápiz** de su versión.
3. Completa los datos y haz clic en **Guardar cambios**.

![Datos del evento](img-admin/08-evento.png)

*Figura 8. Datos de una versión del evento.*

| Campo | Para qué sirve |
|---|---|
| Plano 3D / Mapa | El plano que verán los clientes. |
| Visible en presala | Muestra u oculta el evento a los clientes. |
| Tipo de cambio | Necesario para contratos en soles. Si está vacío, no hay contratos en soles. |
| Modal informativo | El aviso que aparece al entrar al plano. |

## 8. Stands

### 8.1 Traer los stands

1. En el menú, abre **Gestión de Stands > Vinculación de Stands**.
2. En **Paso 1**, haz clic en **Cargar datos del API**.
3. Haz clic en **Importar nuevos a BD**.
4. En **Paso 2**, une cada bloque del plano con su stand. Se guarda al elegirlo.

![Vinculación de stands](img-admin/09-vinculacion.png)

*Figura 9. Vinculación de stands.*

Si cambian precios, tipos o estados, usa **Sincronizar datos existentes**. Compara la columna **Antes** con **Después** y haz clic en **Aplicar actualización**.

### 8.2 Documentos e imágenes

1. Abre **Gestión de Stands > Gestión de Stands**.
2. Haz clic en **Docs** en el stand.
3. Sube los archivos y haz clic en **Guardar cambios**.

![Gestión de stands](img-admin/10-stands.png)

*Figura 10. Documentos e imágenes de cada stand.*

> **Nota:** **Imágenes por tipo** cambia la imagen de todos los stands de ese tipo.

### 8.3 Editar el plano

**Laboratorio 3D** permite crear y editar los planos. Los cambios se ven cuando haces clic en **Guardar**.

> **Importante:** No edites el plano de un evento abierto sin avisar al equipo. Los clientes lo están usando.

## 9. Configuración del portal

En el menú, abre **Sistema > Configuración**. Un solo botón **Guardar** aplica todos los cambios.

![Configuración](img-admin/11-configuracion.png)

*Figura 11. Configuración del portal.*

| Sección | Para qué sirve |
|---|---|
| Contactos y enlaces | Correos de ayuda y enlaces al manual y al reglamento. |
| Contacto de facturación | Hasta 5 correos y 5 teléfonos que ve el cliente. |
| Receptores de nuevas solicitudes | Hasta 5 correos que reciben un aviso por cada solicitud. |
| Minutos de bloqueo del stand | Tiempo que tiene el cliente para completar su reserva: de 1 a 120. |
| Máximo de stands por reserva | De 1 a 50. |
| Mantenimiento | Muestra un aviso entre dos fechas. |
| Bloquear vista de reservar stand | Cierra las reservas entre dos fechas. |

> **Nota:** El mantenimiento y el bloqueo no afectan a los administradores.

## 10. Casos especiales en solicitudes

El administrador revisa solicitudes igual que el Asociado. Además puede:

### 10.1 Elegir a nombre de quién sale el contrato

Por defecto sale a nombre de la **empresa de facturación**. Para cambiarlo:

1. En **Solicitudes de alquiler**, haz clic en **Ver detalle**.
2. Abre la pestaña **Contrato**.
3. Elige la empresa y haz clic en **Aplicar y regenerar contrato**.

![Titular del contrato](img-admin/13-contrato-titular.png)

*Figura 12. Elegir el titular del contrato.*

El portal genera un contrato nuevo y el cliente debe firmar ese.

En pabellones internacionales, la misma pestaña permite elegir **qué empresa firma y cuál factura**, y corregir sus datos. Está en el **Manual de Pabellones Internacionales y Auspicios**, sección 5.6.

### 10.2 Otras acciones

| Acción | Cuándo se usa |
|---|---|
| Pasar a Facturación | Para facturar antes de que termine Legal. La empresa debe tener la DD en APTO. |
| Cerrar con contrato firmado | Cuando el contrato ya se firmó fuera del portal. |
| Revisar sin DD aprobada (bypass) | Para decidir aunque la empresa no esté en APTO, con autorización. |
| Bypass admin: aprobar Legal | Para aprobar sin esperar a Legal, con autorización. |
| Aprobar o rechazar reevaluación | Cuando el cliente pide revisar un rechazo. |
| Dar de baja | Para retirar una solicitud **rechazada**. |

> **Importante:** **Pasar seleccionadas a Facturación** toma **todas** las solicitudes que cumplen en la página que estás viendo. No solo las que elijas.

> **Importante:** Usa los bypass solo con autorización escrita. Se saltan un control.

## 11. Reportes

En el menú, abre **Solicitudes de alquiler > Reportes**.

![Reportes](img-admin/12-reportes.png)

*Figura 13. Reporte por país.*

| Opción | Qué muestra |
|---|---|
| Cobertura geográfica | Empresas y solicitudes por país. |
| Mapa de pabellones 2D | Solicitudes por pabellón. |
| Pendientes de aprobación | Qué falta aprobar y quién debe hacerlo. |
| Descargar Excel | El reporte por país. |
| Solicitudes + pre-reservas | Un Excel con una fila por stand. |

> **Importante:** **Sincronizar países** no es un reporte. Cambia el país de las empresas.

## 12. Lista para abrir un evento

1. Importar y vincular los stands.
2. Asignar el plano y el tipo de cambio.
3. Revisar los correos y los límites de reserva en **Configuración**.
4. Revisar los usuarios y roles de cada área.
5. Hacer una reserva de prueba en el ambiente de pruebas (QA).
6. Marcar **Visible en presala**.

## 13. Preguntas frecuentes

| Pregunta | Respuesta |
|---|---|
| Un cliente no puede entrar. | Revisa en **Usuarios** que esté activo. Luego usa **Enviar accesos**. |
| Cambié un permiso y no se nota. | La persona debe cerrar sesión y volver a entrar. |
| El evento no aparece a los clientes. | Marca **Visible en presala**. |
| No deja hacer contratos en soles. | Registra el tipo de cambio del evento. |
| Se venció el enlace de una cuenta nueva. | Usa **Enviar accesos** en **Usuarios**. |
| Perdí la contraseña que mostró la llave. | Usa el **sobre** para enviar otra por correo. |

## 14. Glosario

| Término | Significado |
|---|---|
| Presala | Página donde el cliente elige el evento. |
| Rol | Grupo de permisos de una persona. |
| Bypass | Saltarse un control con autorización. |
| DD | Debida diligencia: evaluación de la empresa. |
| SGC | Sistema de Gestión de Contratos, donde trabaja Legal. |
| PI | Pabellón internacional. |
