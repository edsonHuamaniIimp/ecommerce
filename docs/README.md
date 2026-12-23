# Documentación — ContratosStands

Índice de la documentación técnica y funcional del sistema de **reserva de stands**
del IIMP (PERUMIN, ProExplo, WMC, GESS).

Los documentos están agrupados por **contexto y tema**. El prefijo numérico indica el
orden de lectura recomendado.

## Grupos

| Carpeta | Contexto | Documentos |
|---|---|---|
| [`00-inicio/`](./00-inicio) | Negocio y alcance | `resumen-ejecutivo.md`, `requerimientos.md`, `flujos.md`, `requerimientos-portal-empresas.md`, `plan-idiomas.md`, `spike-recorte-plano.md`, `plan-contrato-cuotas.md` |
| [`01-funcional/`](./01-funcional) | Funcionalidad implementada | `README.md` + un documento por módulo |
| [`02-despliegue/`](./02-despliegue) | Despliegue e infraestructura AWS | `despliegue.md`, `arquitectura-aws.md`, `aws-terraform.md`, `REGLAS-DESPLIEGUE.md`, `arquitectura-preview.html` |
| [`03-arquitectura/`](./03-arquitectura) | Arquitectura y estándares | `vision-general.md`, `arquitectura.md`, `stack-tecnologico.md`, `modelo-datos.md`, `convenciones-codigo.md`, `DESIGN.md` |
| [`04-api/`](./04-api) | Contrato y endpoints | `api-inventario.md`, `endpoints.md`, `openapi.yaml` |
| [`05-integraciones/`](./05-integraciones) | Sistemas externos | `integracion-sgc.md`, `api-sistema-montaje.md`, `guia-consumo-servicio-persona.md` |
| [`06-operacion/`](./06-operacion) | Operación y DevOps | `infraestructura-devops.md`, `pruebas-produccion.md` |
| [`07-seguridad/`](./07-seguridad) | Auditoría de seguridad | `run-1/`, `run-2/` |
| [`08-manual/`](./08-manual) | Manuales de usuario | `manual-exhibidor.md`, `manual-asociado.md`, `manual-administrador.md` |
| [`09-procesos/`](./09-procesos) | Diagramas de proceso (BPMN 2.0, para Bizagi) | Mapa de procesos, proceso general y un `.bpmn` por proceso |

## Detalle

### 00 — Inicio
| Documento | Contenido |
|---|---|
| [resumen-ejecutivo.md](./00-inicio/resumen-ejecutivo.md) | Qué es, alcance, estado, riesgos y traspaso |
| [requerimientos.md](./00-inicio/requerimientos.md) | Requerimientos funcionales y no funcionales |
| [flujos.md](./00-inicio/flujos.md) | Flujos de negocio y procesos técnicos |
| [requerimientos-portal-empresas.md](./00-inicio/requerimientos-portal-empresas.md) | Requerimientos 2026 (portal único, empresas, contrato, revisión y comprobante): análisis de brecha, decisiones pendientes y fases |
| [plan-idiomas.md](./00-inicio/plan-idiomas.md) | Plan ES/EN: Google Translate en el portal, plantillas de correo/documentos por idioma y estado de idioma |
| [spike-recorte-plano.md](./00-inicio/spike-recorte-plano.md) | Spike RF-08: identificación stand→plano, render 2D del recorte (preview + imagen de contrato) y link al mapa con stand preseleccionado |
| [plan-contrato-cuotas.md](./00-inicio/plan-contrato-cuotas.md) | Plan RF-10/11/12: decisiones, motor de contrato (plantilla etiquetada, IGV, modalidades, recortes por pabellón) y pendientes (wizard, firma, cuotas automáticas) |

### 01 — Funcional
| Documento | Contenido |
|---|---|
| [README.md](./01-funcional/README.md) | Visión general: módulos, actores, roles, estados |
| [01-publico-y-reservas.md](./01-funcional/01-publico-y-reservas.md) | Portal público, plano y reserva |
| [02-solicitudes-y-aprobaciones.md](./01-funcional/02-solicitudes-y-aprobaciones.md) | Solicitudes, pipeline de revisión y re-evaluación |
| [03-auspicios.md](./01-funcional/03-auspicios.md) | Auspicios (proxy a KBServicios) |
| [04-facturacion.md](./01-funcional/04-facturacion.md) | Facturación, cuotas y pagos Niubiz |
| [05-laboratorio-3d.md](./01-funcional/05-laboratorio-3d.md) | Editor de planos 3D (simple/macro) |
| [06-eventos-datos-y-stands.md](./01-funcional/06-eventos-datos-y-stands.md) | Eventos, datos del evento, stands/GESS/vinculación |
| [07-administracion.md](./01-funcional/07-administracion.md) | Roles, permisos, usuarios, perfil y auth |
| [08-integraciones.md](./01-funcional/08-integraciones.md) | SGC, Sistema de Montaje, entidades, RENIEC/SUNAT, KBServicios |
| [11-debida-diligencia.md](./01-funcional/11-debida-diligencia.md) | Debida Diligencia: wizard, revisión de Logística, revisión reputacional, panel, estados y diagrama de actividades |

### 02 — Despliegue
| Documento | Contenido |
|---|---|
| [despliegue.md](./02-despliegue/despliegue.md) | Guía de despliegue por ambiente; unifica el antiguo borrador `docs/despliegue.md` |
| [arquitectura-aws.md](./02-despliegue/arquitectura-aws.md) | Decisión de arquitectura AWS (ECS Fargate + Aurora + ALB + CloudFront) |
| [aws-terraform.md](./02-despliegue/aws-terraform.md) | Terraform + convención de tags y flujo MCP |
| [REGLAS-DESPLIEGUE.md](./02-despliegue/REGLAS-DESPLIEGUE.md) | Gobernanza R1-R6 (prod con autorización explícita) |
| [importacion-dd-qa.md](./02-despliegue/importacion-dd-qa.md) | Estrategia de importación, enriquecimiento desde matriz y runbook DD para QA/local/producción |

### 03 — Arquitectura
| Documento | Contenido |
|---|---|
| [vision-general.md](./03-arquitectura/vision-general.md) | Diagramas Mermaid: contexto, capas, despliegue AWS, flujo SGC y estados |
| [arquitectura.md](./03-arquitectura/arquitectura.md) | Estructura completa de carpetas y capas |
| [stack-tecnologico.md](./03-arquitectura/stack-tecnologico.md) | Dependencias y versiones |
| [modelo-datos.md](./03-arquitectura/modelo-datos.md) | Modelo de datos (ER + diccionario) |
| [convenciones-codigo.md](./03-arquitectura/convenciones-codigo.md) | Reglas y estándares obligatorios |
| [DESIGN.md](./03-arquitectura/DESIGN.md) | **Especificación maestra UX/UI IIMP (Stitch)**: tokens, shell, componentes, estados y criterios para toda pantalla nueva |

### 04 — API
| Documento | Contenido |
|---|---|
| [api-inventario.md](./04-api/api-inventario.md) | Inventario **real** de endpoints (fuente: código) |
| [endpoints.md](./04-api/endpoints.md) | Contrato **propuesto** y convenciones REST |
| [openapi.yaml](./04-api/openapi.yaml) | Especificación OpenAPI 3.0 (fuente de verdad) |

### 05 — Integraciones
| Documento | Contenido |
|---|---|
| [integracion-sgc.md](./05-integraciones/integracion-sgc.md) | Integración con el SGC (cliente/consumidor) |
| [api-sistema-montaje.md](./05-integraciones/api-sistema-montaje.md) | Contrato consumido por el Sistema de Montaje |
| [guia-consumo-servicio-persona.md](./05-integraciones/guia-consumo-servicio-persona.md) | Guía del servicio REST externo de personas |

### 06 — Operación
| Documento | Contenido |
|---|---|
| [infraestructura-devops.md](./06-operacion/infraestructura-devops.md) | Variables, Docker, Nginx y CI/CD |
| [pruebas-produccion.md](./06-operacion/pruebas-produccion.md) | Data de prueba aislada (marcadores `TEST-`) |

### 07 — Seguridad
Ver [`07-seguridad/README.md`](./07-seguridad/README.md).

### 08 — Manual
| Documento | Contenido |
|---|---|
| [manual-exhibidor.md](./08-manual/manual-exhibidor.md) | Manual del exhibidor (Portal del Cliente): acceso, selección de evento, plano, reserva en 4 pasos, contrato, seguimiento, pagos y perfil |
| [manual-debida-diligencia.md](./08-manual/manual-debida-diligencia.md) | Guía de debida diligencia para la empresa |
| [manual-observaciones.md](./08-manual/manual-observaciones.md) | Guía para la empresa: corregir documentos observados, firmar el contrato corregido y pedir nueva revisión (`/manual/subsanacion`) |
| [manual-procesos.md](./08-manual/manual-procesos.md) | Interno: mapa, proceso general, fichas y diagramas de todos los procesos |
| [manual-asociado.md](./08-manual/manual-asociado.md) | Interno: solicitudes de alquiler regulares |
| [manual-subsanacion-sgc.md](./08-manual/manual-subsanacion-sgc.md) | Interno: qué hacer cuando Legal observa un contrato o un documento |
| [manual-facturacion-interno.md](./08-manual/manual-facturacion-interno.md) | Interno: facturas, pagos y programación |
| [manual-pi-auspicios.md](./08-manual/manual-pi-auspicios.md) | Interno: pabellones internacionales y stands por auspicio |
| [manual-debida-diligencia-interno.md](./08-manual/manual-debida-diligencia-interno.md) | Interno: evaluación de empresas (SIG, Comunicaciones y Legal): subprocesos, criterios, casos, avisos y administración |
| [manual-administrador.md](./08-manual/manual-administrador.md) | Interno: accesos, empresas, evento, stands y configuración |

Cada manual existe en `.md` (fuente), `.docx` y `.pdf`. Los internos no se publican en `/manual`.
Para regenerarlos (Windows con Word y Chrome; las capturas usan datos inventados y el portal local):

```bash
node scripts/manuales/capturas-asociado.mjs            # imagenes (un guion por manual)
node scripts/manuales/manual-a-word.mjs docs/08-manual/manual-asociado.md
powershell -File scripts/manuales/word-a-pdf.ps1 -Docx <ruta.docx> -Pdf <ruta.pdf>
node scripts/procesos/bpmn.mjs scripts/procesos/01-solicitud-regular.mjs
node scripts/build-manual-page.mjs                     # pagina publica /manual
```

El personal del IIMP ve los manuales internos y los diagramas en el portal: menú **Documentación → Manuales y diagramas**
(`/dashboard/documentacion`, permiso `documentacion:view`; el del Administrador, solo administradores).
- Para sumar un documento: agregarlo en `src/lib/shared/documentacion-interna.ts`.
- El portal lee los PDF, PNG y BPMN de estas carpetas, copiados al desplegar. Un commit que solo cambia `docs/` **no**
  dispara el despliegue: hay que lanzarlo a mano en GitHub Actions para que se vea la versión nueva.

### 09 — Procesos
| Documento | Contenido |
|---|---|
| [00-mapa-procesos.png](./09-procesos/00-mapa-procesos.png) | Nivel 0: mapa de procesos (solo imagen) |
| [00-proceso-general.bpmn](./09-procesos/00-proceso-general.bpmn) | Nivel 1: cómo se conectan los procesos operativos |
| [01-solicitud-regular.bpmn](./09-procesos/01-solicitud-regular.bpmn) | Proceso de una solicitud regular, de la reserva al pago (BPMN 2.0; vista en `.png` y `.svg`) |
| [01-1-solicitud-estados.png](./09-procesos/01-1-solicitud-estados.png) | Estados de la solicitud regular (solo imagen) |
| [02-facturacion.bpmn](./09-procesos/02-facturacion.bpmn) | Facturación y pago de una solicitud |
| [03-pabellon-internacional.bpmn](./09-procesos/03-pabellon-internacional.bpmn) | Reserva y contrato de un pabellón internacional |
| [04-stands-auspicios.bpmn](./09-procesos/04-stands-auspicios.bpmn) | Stands entregados por un auspicio |
| [05-debida-diligencia.bpmn](./09-procesos/05-debida-diligencia.bpmn) | Nivel 1 de la debida diligencia (P2), con sus subprocesos |
| `05-1` a `05-7` (`.bpmn`) | Subprocesos P2.1 a P2.7: registro, documentos, vínculos, Legal, conclusión, vigencia e importación |
| [05-8-dd-estados.png](./09-procesos/05-8-dd-estados.png) | Estados del expediente de DD (solo imagen) |
| [06-registro-cliente.bpmn](./09-procesos/06-registro-cliente.bpmn) | Alta del cliente y su empresa |
| [07-contrato-sgc.bpmn](./09-procesos/07-contrato-sgc.bpmn) | Aprobación del contrato en el SGC |

Cada diagrama sale de `scripts/procesos/<nombre>.mjs`. Los que son solo imagen se dibujan con `dibujar-lamina.mjs`.

## Publicación en Confluence

El portal se genera desde esta carpeta con:

```bash
node scripts/publish-confluence.mjs --space CTRS
```

## Mantenimiento

- Al mover o renombrar un documento, actualizar su enlace aquí y en el `README.md` raíz.
- Las rutas citadas dentro de los informes de `07-seguridad/` son **históricas** (apuntan
  al commit auditado) y no se editan.
- La documentación funcional (`01-funcional/`) se actualiza al modificar módulos en el código.
