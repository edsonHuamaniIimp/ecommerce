# Incidencia: KBServicios no responde (catálogo y registro de auspicios)

**Fecha:** 10/12/2026
**Sistema afectado:** ContratosStands (ecommerce.sistemasiimp.org.pe), módulo de auspicios
**Para:** responsable de la API de auspicios del SIE (KBServicios)

## 1. Resumen

Desde el **10/12/2026 a las 12:09 (hora de Lima)**, todas las rutas de **KBServicios** responden
`404` con el cuerpo vacío, tanto en Producción como en Pruebas. Incluso la raíz de la aplicación
responde así.

El servidor Tomcat de `secure2.iimp.org:8443` sigue activo:
- `/manager/html` responde `401`.
- `/servicio-eventos/api` responde con normalidad.

Por eso creemos que el problema está en las aplicaciones **`KBServiciosIIMPJavaEnvironment`** y
**`KBServiciosPruebaIIMPJavaEnvironment`**: parecen no estar desplegadas o estar detenidas en ese
Tomcat. No es un error de los datos que enviamos.

**Impacto en ContratosStands:**
- La pestaña **Auspicios** de "Solicitud de stands y auspicios" muestra `Error externo: 404` y no
  carga el catálogo.
- No se pueden **registrar auspicios**.
- La **búsqueda de empresas del SIE** no devuelve resultados.

## 2. Servicios que usamos de KBServicios

| Ambiente | Base |
|---|---|
| Producción | `https://secure2.iimp.org:8443/KBServiciosIIMPJavaEnvironment` |
| Pruebas | `https://secure2.iimp.org:8443/KBServiciosPruebaIIMPJavaEnvironment` |

Todas las llamadas son `POST` con `Content-Type: application/json`. Las de auspicios llevan además
la cabecera `x-api-key` con la clave de KBServicios que ya tiene asignada ContratosStands.

### 2.1 Catálogo de auspicios de un evento: `POST /rest/listauspicio`

Entrada:
```json
{ "code": 2, "codeEvent": 19 }
```
`code` es el tipo de evento y `codeEvent` el código del evento. El ejemplo corresponde a PERUMIN 38
(2027).

Salida que espera ContratosStands:
```json
{ "auspicios": [ { "codigo": 1, "nombre": "…", "tipo": "…", "moneda": "US$" } ] }
```

### 2.2 Registro de un auspicio: `POST /rest/saveauspicio`

Entrada (resumen): `code` y `codeEvent`, los datos de la empresa (`numDocumento`, `razonSocial`,
`direccion`, `telefono`, `email`, `sieCod`, `dirFacturacion`, `nombreContactoFact`,
`correoContactoFact`, `glosa`) y las tarifas:
```json
{
  "code": 2,
  "codeEvent": 19,
  "TarifaAuspicio": [ { "codAuspicio": 1, "moneda": "US$", "importe": 5000 } ]
}
```

### 2.3 Búsqueda en el SIE (sin `x-api-key`)

| Ruta | Entrada |
|---|---|
| `POST /rest/searchempresa` | `{ "nroDocument": "20…" }` o `{ "razonSocial": "…" }` |
| `POST /rest/searchpersonv00` | `{ "documento": "…" }` o `{ "nombre": "…" }` |

## 3. Evidencia (10/12/2026)

Pruebas hechas desde el servidor de Producción de ContratosStands (AWS) y desde una PC de
desarrollo. Los resultados fueron iguales en ambos casos.

| Petición | Resultado |
|---|---|
| `POST …/KBServiciosIIMPJavaEnvironment/rest/listauspicio` `{"code":2,"codeEvent":19}` con `x-api-key` | `404`, cuerpo vacío |
| La misma petición sin `x-api-key` | `404`, cuerpo vacío |
| `POST …/KBServiciosIIMPJavaEnvironment/rest/listauspicio` con cuerpo vacío `{}` | `404`, cuerpo vacío |
| `POST …/KBServiciosIIMPJavaEnvironment/rest/listeventtype` | `404`, cuerpo vacío |
| `POST …/KBServiciosIIMPJavaEnvironment/rest/searchempresa` | `404`, cuerpo vacío |
| `POST …/KBServiciosIIMPJavaEnvironment/rest/noexiste-xyz` (ruta inventada) | `404`, cuerpo vacío |
| `POST …/KBServiciosIIMPJavaEnvironment/` (raíz) | `404`, cuerpo vacío |
| `POST …/KBServiciosPruebaIIMPJavaEnvironment/rest/listauspicio` y `/rest/listeventtype` | `404`, cuerpo vacío |
| `POST …/KBEventos/rest/planogess` | `404`, cuerpo vacío |
| `POST …/servicio-eventos/api/publico/eventos/activos` | `200` OK |
| `GET …/manager/html` | `401` (Tomcat activo) |

Todas las respuestas llevan la cabecera `Server: Apache-Coyote/1.1`.

Que una ruta inventada responda igual que `listauspicio`, con o sin parámetros, indica que la
aplicación no está atendiendo peticiones. En los registros de ContratosStands, el primer `404`
aparece el **10/12/2026 a las 12:09 (Lima)**. Antes de esa hora el servicio funcionaba.

## 4. Qué necesitamos

Cualquiera de estas tres opciones:

1. **Volver a levantar `KBServiciosIIMPJavaEnvironment` (Producción) y
   `KBServiciosPruebaIIMPJavaEnvironment` (Pruebas)** con las mismas rutas y formatos. No haría
   falta ningún cambio en ContratosStands.
2. **Publicar `listauspicio` y `saveauspicio` en `servicio-eventos`** (SIE 2.0), igual que ya se
   hizo con los eventos (`/publico/eventos/activos` y `/publico/eventos/tipo`). En ese caso,
   indicarnos:
   - las rutas en Pruebas y en Producción;
   - el tipo de autenticación (si se mantiene `x-api-key`, o si se usa usuario/clave o token);
   - los formatos de entrada y salida, idealmente en una colección de Postman como
     `Eventos-Publico-Pruebas`;
   - si `searchempresa` y `searchpersonv00` también tendrán equivalente.

3. **Darnos acceso a la ruta interna de auspicios del SIE (`/api/auspicios/...`).** La guía
   `API-RESERVA-STAND-INTEGRACION.md` (§9.0) dice que esa ruta es interna y pide un usuario del
   sistema de Auspicios. Si es el reemplazo de `listauspicio`, necesitamos:
   - la URL completa en Pruebas y en Producción;
   - el método, el payload de entrada y un ejemplo de respuesta;
   - un **usuario técnico** para ContratosStands, con permiso solo de consulta del catálogo, y la
     forma de autenticarse (login con token, usuario/clave u otra).

Para nosotros la lista fija de §9.0 es solo un respaldo: preferimos consultar el catálogo por API
para que los auspicios nuevos o los de otros eventos aparezcan sin cambiar código.

En las opciones 2 y 3, nos vendría bien tener primero la versión de Pruebas para validar antes de
pasar a Producción.

## 5. Lo que ya cambiamos en ContratosStands

La lista de eventos (tipos de evento y eventos por tipo) ya no usa KBServicios. Ahora se lee de
`servicio-eventos/api/publico/eventos/activos` y `/publico/eventos/tipo`, que devuelven los mismos
códigos. Con eso la selección de evento (presala) vuelve a funcionar. Los auspicios y la búsqueda
en el SIE siguen dependiendo de KBServicios.
