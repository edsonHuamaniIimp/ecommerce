/**
 * Constantes compartidas FRONTEND + BACKEND.
 *
 * NUNCA usar strings hardcodeados para validaciones, estados, roles, áreas,
 * verticales ni tipos de comprobante. Siempre referenciar desde este archivo.
 *
 * Ejemplo:
 *   ❌ if (estado === "aprobado") { ... }
 *   ✅ if (estado === ESTADOS_RESERVA.APROBADA) { ... }
 *
 *   ❌ { area: "legal", ... }
 *   ✅ { area: AREAS_APROBACION.LEGAL, ... }
 */

/** Rutas publicas que el middleware no protege. */
export const PUBLIC_ROUTES = [
  "/auth/login",
  "/presala",
  "/",
  "/403",
  "/manual",
] as const;

/** Prefijos de API publicos (startsWith). */
export const PUBLIC_API_PREFIXES = [
  "/api/auth/",
  "/api/maestra/",
] as const;

/** Rutas API publicas exactas. */
export const PUBLIC_API_ROUTES = [
  "/api/maestra",
  "/api/exhibidoras",
  "/api/eventos/modal-info",
  "/api/eventos/config",
  "/api/stands/exhibidora",
  "/api/stands/contrato",
  "/api/planos/publico",
  "/api/planos/ubicacion",
  "/api/integracion/sgc/webhook",
  "/api/integracion/factura",
  "/api/cron/sgc-reconciliar",
  "/api/cron/sgc-reconciliar/programado",
  "/api/cron/facturacion-programada",
  "/api/cron/dd-cierre-automatico",
] as const;

/** URL base de la aplicacion. En produccion se configura via variable de entorno. */
const publicAppUrl = process.env["NEXT_PUBLIC_APP_URL"]?.trim();
export const APP_URL =
  process.env.APP_URL?.trim()
  || publicAppUrl
  || "http://localhost:3000";

/* ================================================================
   Verticales (alineadas con UI Kit y theming)
   ================================================================ */
export const VERTICALES = {
  PROEXPLO: "proexplo",
  WMC: "wmc",
  GESS: "gess",
  PERUMIN: "perumin",
} as const;

export type Vertical = (typeof VERTICALES)[keyof typeof VERTICALES];

/* ================================================================
   Ambientes de despliegue
   ================================================================ */
export const APP_ENVS = {
  LOCAL: "local",
  QA: "qa",
  PRODUCTION: "production",
} as const;

export type AppEnv = (typeof APP_ENVS)[keyof typeof APP_ENVS];

export function getAppEnv(): AppEnv {
  const env = process.env.NEXT_PUBLIC_APP_ENV;
  if (env === APP_ENVS.QA) return APP_ENVS.QA;
  if (env === APP_ENVS.PRODUCTION) return APP_ENVS.PRODUCTION;
  return APP_ENVS.LOCAL;
}

/* ================================================================
   Estados de stand (plano)
   ================================================================ */
export const ESTADOS_STAND = {
  DISPONIBLE: "disponible",
  /** Bloqueo temporal del cliente mientras completa el wizard. */
  EN_PROCESO: "en_proceso",
  EN_EVALUACION: "en_evaluacion",
  RESERVADO: "reservado",
  /** Bloqueo con empresa (sin solicitud ni contrato); en UI se comporta como reservado. */
  PRE_RESERVADO: "pre_reservado",
} as const;

export type EstadoStand = (typeof ESTADOS_STAND)[keyof typeof ESTADOS_STAND];

/** Etiquetas heredadas que devuelven GESS/KB para el estado del stand. */
export const ESTADOS_STAND_LEGACY = {
  RESERVADO: "Reservado",
  EN_EVALUACION: "En evaluacion",
  AVAILABLE: "available",
  RESERVED: "reserved",
} as const;

/** Origen de una fila del historial de estados de stands. */
export const GESS_ESTADO_HISTORIAL_ORIGENES = {
  SYNC: "sync",
} as const;

export type GessEstadoHistorialOrigen = (typeof GESS_ESTADO_HISTORIAL_ORIGENES)[keyof typeof GESS_ESTADO_HISTORIAL_ORIGENES];

/** item_id en maestra (tabla stand_estado) para cada estado */
export const ESTADOS_STAND_MAESTRA_ID: Record<string, number> = {
  [ESTADOS_STAND.DISPONIBLE]: 1,
  [ESTADOS_STAND.EN_EVALUACION]: 2,
  [ESTADOS_STAND.RESERVADO]: 3,
};

/* ================================================================
   Tipologias de stand (maestra: stand_tipologia)
   Clasificacion tecnica que determina la matriz documental del
   expediente tecnico en el Sistema de Montaje (SM)
   ================================================================ */
export const TIPOLOGIAS_STAND = {
  COMPLEJO: "1",
  SIMPLE: "2",
  OCTANORM: "3",
} as const;

export type TipologiaStand = (typeof TIPOLOGIAS_STAND)[keyof typeof TIPOLOGIAS_STAND];

export const TIPOLOGIAS_STAND_LABELS: Record<string, { label: string; nombre: string }> = {
  [TIPOLOGIAS_STAND.COMPLEJO]: { label: "1", nombre: "Complejo" },
  [TIPOLOGIAS_STAND.SIMPLE]: { label: "2", nombre: "Simple" },
  [TIPOLOGIAS_STAND.OCTANORM]: { label: "3", nombre: "Octanorm simple" },
};

/** tabla maestra donde viven las tipologias */
export const MAESTRA_TABLA_STAND_TIPOLOGIA = "stand_tipologia";

/* ================================================================
   Tipos de plano (Laboratorio 3D)
   ================================================================ */
export const TIPOS_PLANO = {
  SIMPLE: "simple",
  MACRO: "macro",
} as const;

export type TipoPlano = (typeof TIPOS_PLANO)[keyof typeof TIPOS_PLANO];

/** Codigo unico de plano (columna plano.codigo): minusculas, numeros y guiones. */
export const PLANO_CODIGO_REGEX = /^[a-z0-9-]+$/;

/** Codigo de tipo de bloque del Laboratorio 3D: mayusculas, numeros, guion y guion bajo. */
export const PLANO_TIPO_CODIGO_REGEX = /^[A-Z0-9_-]+$/;

/** Longitud maxima del codigo de tipo de bloque (coincide con plano_tipo_bloque.codigo). */
export const PLANO_TIPO_CODIGO_MAX = 20;

/** Prefijo de los codigos de mapa autogenerados en el Laboratorio 3D. */
export const PLANO_CODIGO_PREFIJO = "pab";

/* ================================================================
   Componentes decorativos del plano 3D (PlanoFurniture)
   Se colocan por plano; no hay componentes automaticos.
   ================================================================ */
export const TIPOS_FURNITURE = {
  KIOSKO: "kiosko",
  PLAZA: "plaza",
  MESA: "mesa",
  SILLON: "sillon",
  PISO: "piso",
  PERSONA: "persona",
  ARBOL: "arbol",
  BANDERA: "bandera",
  TOTEM: "totem",
  BANCA: "banca",
  PERGOLA: "pergola",
  CAMION: "camion",
  PERFORADORA: "perforadora",
  POSTE_LUZ: "poste-luz",
  BARANDA: "baranda",
  BASURERO: "basurero",
  FOOD_TRUCK: "food-truck",
  PANTALLA_LED: "pantalla-led",
  AMBULANCIA: "ambulancia",
  CARPA: "carpa",
  BANOS: "banos-portatiles",
  BUS: "bus",
} as const;

export type TipoFurniture = (typeof TIPOS_FURNITURE)[keyof typeof TIPOS_FURNITURE];

export const FURNITURE_LABELS: Record<string, { label: string; nombre: string }> = {
  [TIPOS_FURNITURE.KIOSKO]: { label: "Kiosko", nombre: "Kiosko rustico" },
  [TIPOS_FURNITURE.PLAZA]: { label: "Plaza", nombre: "Plaza (4 mesas + 16 sillones)" },
  [TIPOS_FURNITURE.MESA]: { label: "Mesa", nombre: "Mesa individual" },
  [TIPOS_FURNITURE.SILLON]: { label: "Sillon", nombre: "Sillon individual" },
  [TIPOS_FURNITURE.PISO]: { label: "Piso", nombre: "Parche de piso (tamano configurable)" },
  [TIPOS_FURNITURE.PERSONA]: { label: "Persona", nombre: "Figura humana decorativa" },
  [TIPOS_FURNITURE.ARBOL]: { label: "Arbol", nombre: "Arbol mediano" },
  [TIPOS_FURNITURE.BANDERA]: { label: "Bandera", nombre: "Bandera con asta" },
  [TIPOS_FURNITURE.TOTEM]: { label: "Totem", nombre: "Totem de pabellon" },
  [TIPOS_FURNITURE.BANCA]: { label: "Banca", nombre: "Banca de plaza" },
  [TIPOS_FURNITURE.PERGOLA]: { label: "Pergola", nombre: "Pergola de descanso (4 x 3 m)" },
  [TIPOS_FURNITURE.CAMION]: { label: "Camion", nombre: "Camion minero decorativo" },
  [TIPOS_FURNITURE.PERFORADORA]: { label: "Perforadora", nombre: "Perforadora minera decorativa" },
  [TIPOS_FURNITURE.POSTE_LUZ]: { label: "Poste", nombre: "Poste de luz (4.5 m)" },
  [TIPOS_FURNITURE.BARANDA]: { label: "Baranda", nombre: "Baranda modular (2 m)" },
  [TIPOS_FURNITURE.BASURERO]: { label: "Basurero", nombre: "Basurero con tapa" },
  [TIPOS_FURNITURE.FOOD_TRUCK]: { label: "Food truck", nombre: "Food truck gastronomico" },
  [TIPOS_FURNITURE.PANTALLA_LED]: { label: "Pantalla LED", nombre: "Pantalla LED sobre base" },
  [TIPOS_FURNITURE.AMBULANCIA]: { label: "Ambulancia", nombre: "Ambulancia de emergencia" },
  [TIPOS_FURNITURE.CARPA]: { label: "Carpa", nombre: "Carpa de evento (6 x 4 m)" },
  [TIPOS_FURNITURE.BANOS]: { label: "Baños", nombre: "Modulo de banos portatiles" },
  [TIPOS_FURNITURE.BUS]: { label: "Bus", nombre: "Bus de acercamiento" },
};

/** Dimensiones iniciales del parche de piso (metros). */
export const PISO_FURNITURE_DEFAULT = { w: 11, d: 7 } as const;

export interface PisoFurnitureConfig {
  w: number;
  d: number;
}

/** Huella aproximada (metros) de cada componente decorativo, para el editor. */
export const FURNITURE_FOOTPRINT: Record<string, { w: number; d: number }> = {
  [TIPOS_FURNITURE.KIOSKO]: { w: 1.8, d: 1.2 },
  [TIPOS_FURNITURE.PLAZA]: { w: 7, d: 7 },
  [TIPOS_FURNITURE.MESA]: { w: 0.8, d: 0.8 },
  [TIPOS_FURNITURE.SILLON]: { w: 0.8, d: 0.8 },
  [TIPOS_FURNITURE.PISO]: { w: PISO_FURNITURE_DEFAULT.w, d: PISO_FURNITURE_DEFAULT.d },
  [TIPOS_FURNITURE.PERSONA]: { w: 0.5, d: 0.5 },
  [TIPOS_FURNITURE.ARBOL]: { w: 1.6, d: 1.6 },
  [TIPOS_FURNITURE.BANDERA]: { w: 1, d: 0.4 },
  [TIPOS_FURNITURE.TOTEM]: { w: 1, d: 0.5 },
  [TIPOS_FURNITURE.BANCA]: { w: 1.9, d: 0.6 },
  [TIPOS_FURNITURE.PERGOLA]: { w: 4, d: 3 },
  [TIPOS_FURNITURE.CAMION]: { w: 5.6, d: 3 },
  [TIPOS_FURNITURE.PERFORADORA]: { w: 4.0, d: 2.6 },
  [TIPOS_FURNITURE.POSTE_LUZ]: { w: 0.7, d: 0.7 },
  [TIPOS_FURNITURE.BARANDA]: { w: 2, d: 0.3 },
  [TIPOS_FURNITURE.BASURERO]: { w: 0.7, d: 0.7 },
  [TIPOS_FURNITURE.FOOD_TRUCK]: { w: 4.2, d: 2.4 },
  [TIPOS_FURNITURE.PANTALLA_LED]: { w: 2.6, d: 0.9 },
  [TIPOS_FURNITURE.AMBULANCIA]: { w: 5.6, d: 2.4 },
  [TIPOS_FURNITURE.CARPA]: { w: 6.2, d: 4.2 },
  [TIPOS_FURNITURE.BANOS]: { w: 2.4, d: 1.5 },
  [TIPOS_FURNITURE.BUS]: { w: 8, d: 2.8 },
};

/** Tonos de cabeza disponibles para el componente Persona. */
export const PERSONA_COLORES_CABEZA = ["#f5d0a9", "#e0ac69", "#c68642", "#8d5524", "#d4a574", "#f0c8a0"] as const;

/** Config inicial del componente Persona (colorIdx indexa PERSONA_COLORES_CABEZA). */
export const PERSONA_FURNITURE_DEFAULT = {
  colorIdx: 0,
  torsoColor: "#f5f5f5",
  piernasColor: "#3b5998",
} as const;

export interface PersonaFurnitureConfig {
  colorIdx: number;
  torsoColor: string;
  piernasColor: string;
}

/* ================================================================
   Ambito de un tipo de bloque (Laboratorio 3D)
   ================================================================ */
export const AMBITOS_TIPO_BLOQUE = {
  INTERNO: "interno",
  EXTERNO: "externo",
} as const;

export type AmbitoTipoBloque = (typeof AMBITOS_TIPO_BLOQUE)[keyof typeof AMBITOS_TIPO_BLOQUE];

export const AMBITO_TIPO_BLOQUE_LABELS: Record<string, { label: string; nombre: string }> = {
  [AMBITOS_TIPO_BLOQUE.INTERNO]: { label: "Interno", nombre: "Bloque interno (dentro del pabellon)" },
  [AMBITOS_TIPO_BLOQUE.EXTERNO]: { label: "Externo", nombre: "Bloque externo (perimetro / exterior)" },
};

/* ================================================================
   Forma visual del tipo de bloque (misma entidad en BD; cambia el render)
   ================================================================ */
export const FORMAS_BLOQUE = {
  BLOQUE: "bloque",
  TRACTOR_ORUGAS: "tractor-orugas",
  CARGADOR_FRONTAL: "cargador-frontal",
  MOTONIVELADORA: "motoniveladora",
} as const;

export type FormaBloque = (typeof FORMAS_BLOQUE)[keyof typeof FORMAS_BLOQUE];

export const FORMA_BLOQUE_LABELS: Record<string, string> = {
  [FORMAS_BLOQUE.BLOQUE]: "Bloque 3D",
  [FORMAS_BLOQUE.TRACTOR_ORUGAS]: "Tractor de orugas",
  [FORMAS_BLOQUE.CARGADOR_FRONTAL]: "Cargador frontal",
  [FORMAS_BLOQUE.MOTONIVELADORA]: "Motoniveladora",
};

/* ================================================================
   Catalogo global de tipos de bloque
   false = lectura por mapa (comportamiento actual)
   true  = lectura/escritura desde tipo_bloque_global
   Override local/CI: env TIPOS_BLOQUE_GLOBALES=1
   ================================================================ */
export const TIPOS_BLOQUE_GLOBALES = {
  USAR_CATALOGO: process.env.TIPOS_BLOQUE_GLOBALES === "1",
} as const;

/* ================================================================
   Editor 3D del Laboratorio (snap y guias de apoyo)
   ================================================================ */
export const EDITOR_PLANO = {
  /** Snap de posicion al arrastrar (metros). */
  SNAP_POSICION: 0.25,
  /** Snap de rotacion al girar (grados). */
  SNAP_ROTACION_GRADOS: 5,
  /** Snap de rotacion con Shift (grados). */
  SNAP_ROTACION_MAYOR_GRADOS: 15,
  /** Distancia maxima para que una guia magnetica alinee el objeto (metros). */
  UMBRAL_GUIA: 0.35,
  /** Umbral en pixeles para iniciar un arrastre (evita movimientos involuntarios al hacer clic). */
  UMBRAL_ARRASTRE_PX: 4,
} as const;

/* ================================================================
   Estados de reserva (ciclo de vida)
   ================================================================ */
export const ESTADOS_RESERVA = {
  BORRADOR: "borrador",
  REGISTRADA: "registrada",
  EN_APROBACION: "en_aprobacion",
  APROBADA: "aprobada",
  ENVIADA_FACTURACION: "enviada_facturacion",
  FACTURADA: "facturada",
  RECHAZADA: "rechazada",
  CANCELADA: "cancelada",
} as const;

export type EstadoReserva = (typeof ESTADOS_RESERVA)[keyof typeof ESTADOS_RESERVA];

/* ================================================================
   Estados de evento
   ================================================================ */
export const ESTADOS_EVENTO = {
  DRAFT: "draft",
  ACTIVE: "active",
  CLOSED: "closed",
  CANCELLED: "cancelled",
} as const;

export type EstadoEvento = (typeof ESTADOS_EVENTO)[keyof typeof ESTADOS_EVENTO];

/** Etiquetas de los tipos de evento que expone KBServicios. */
export const TIPOS_EVENTO_LABELS: Record<number, string> = {
  1: "PROEXPLO",
  2: "PERUMIN",
  4: "INSTITUCIONAL",
  8: "DIFUSIÓN MINERA",
  9: "EVENTOS",
  13: "WORLD MINING CONGRESS",
  14: "GESS",
};

/* ================================================================
   Tipos de comprobante
   ================================================================ */
export const TIPOS_COMPROBANTE = {
  FACTURA: "factura",
  BOLETA: "boleta",
} as const;

export type TipoComprobante = (typeof TIPOS_COMPROBANTE)[keyof typeof TIPOS_COMPROBANTE];

/**
 * Extensiones aceptadas para el comprobante fiscal (boleta/factura) que adjunta
 * Facturacion en la bandeja de cuotas.
 */
export const COMPROBANTE_FISCAL_EXTENSIONES = [".pdf", ".jpg", ".jpeg", ".png"] as const;

/** Valor del atributo `accept` para el input de archivo del comprobante fiscal. */
export const COMPROBANTE_FISCAL_ACCEPT = COMPROBANTE_FISCAL_EXTENSIONES.join(",");

/* ================================================================
   Tipos de documento de identidad
   ================================================================ */
export const TIPOS_DOCUMENTO = {
  RUC: "RUC",
  DNI: "DNI",
} as const;

export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[keyof typeof TIPOS_DOCUMENTO];

/** Identificador del usuario/alerta reservado para administracion (no es un rol). */
export const ADMIN_USER_ID = "admin";

/* ================================================================
   Áreas de aprobación
   ================================================================ */
export const AREAS_APROBACION = {
  LOGISTICA: "logistica",
  LEGAL: "legal",
  COMUNICACION: "comunicacion",
} as const;

export type AreaAprobacion = (typeof AREAS_APROBACION)[keyof typeof AREAS_APROBACION];

/* ================================================================
   Roles de usuario
   ================================================================ */
export const ROLES = {
  ADMIN: "admin",
  ASOCIADO: "asociado",
  LOGISTICA: "logistica",
  LEGAL: "legal",
  COMUNICACION: "comunicacion",
  CLIENTE: "cliente",
  CONTABILIDAD: "contabilidad",
} as const;

export type Rol = (typeof ROLES)[keyof typeof ROLES];

export const ROLES_PERMISSIONS: Record<Rol, string[]> = {
  [ROLES.ADMIN]: [
    "admin:full",
    "empresas:view",
    "empresas:manage",
    "dashboard:view",
    "eventos:datos",
    "documentacion:view",
    "stands:vinculacion",
    "stands:manage",
    "stands:pre_reservar",
    "stands:plano",
    "roles:manage",
    "usuarios:manage",
    "events:manage",
    "events:create",
    "events:edit",
    "events:toggle",
    "read:reservas",
    "mis-reservas:view",
    "write:reservas",
    "reservas:empresa",
    "approve:all",
    "solicitudes:view",
    "solicitudes:gestion",
    "solicitudes:review:asociado",
    "solicitudes:review:legal",
    "solicitudes:notify",
    "solicitudes:upload",
    "solicitudes:pi",
    "solicitudes:auspicios",
    "reportes:view",
    "auspicios:view",
    "laboratorio:view",
    "laboratorio:manage",
    "facturacion:view",
    "facturacion:solicitar",
    "pagos:view",
    "pagos:manage",
    "portal:manage",
    "dd:ver",
    "dd:formulario",
    "dd:revision",
    "dd:legal",
    "dd:reputacion",
    "dd:panel",
    "dd:matriz",
    "dd:importar",
    "dd:admin",
  ],
  [ROLES.ASOCIADO]: ["dashboard:view", "eventos:datos", "documentacion:view", "stands:plano", "auspicios:view", "read:reservas", "solicitudes:view", "solicitudes:gestion", "solicitudes:pi", "solicitudes:auspicios", "solicitudes:review:asociado"],
  [ROLES.LOGISTICA]: ["dashboard:view", "eventos:datos", "documentacion:view", "stands:manage", "stands:pre_reservar", "stands:plano", "auspicios:view", "read:reservas", "approve:logistica", "solicitudes:view", "solicitudes:gestion", "solicitudes:pi", "solicitudes:auspicios", "dd:ver", "dd:panel", "dd:revision", "dd:matriz", "dd:importar"],
  [ROLES.LEGAL]: ["dashboard:view", "eventos:datos", "documentacion:view", "stands:plano", "auspicios:view", "read:reservas", "approve:legal", "solicitudes:view", "solicitudes:gestion", "solicitudes:pi", "solicitudes:auspicios", "solicitudes:review:legal", "dd:ver", "dd:legal"],
  [ROLES.COMUNICACION]: ["dashboard:view", "eventos:datos", "documentacion:view", "stands:plano", "auspicios:view", "read:reservas", "approve:comunicacion", "solicitudes:view", "solicitudes:gestion", "solicitudes:pi", "solicitudes:auspicios", "dd:ver", "dd:reputacion"],
  [ROLES.CLIENTE]: ["eventos:datos", "stands:plano", "mis-reservas:view", "write:reservas", "pagos:view", "pagos:manage", "dd:formulario"],
  [ROLES.CONTABILIDAD]: ["dashboard:view", "eventos:datos", "documentacion:view", "facturacion:view", "facturacion:solicitar"],
};

export const ALL_PERMISSIONS = [
  { key: "admin:full", label: "Acceso total", descripcion: "Control completo del sistema", section: "sistema" },
  { key: "portal:manage", label: "Configuracion del portal", descripcion: "Editar los enlaces y contactos publicos del portal (login/presala)", section: "sistema" },
  // Dashboard general
  { key: "dashboard:view", label: "Panel de Control", descripcion: "Acceder al panel de control principal", section: "dashboard" },
  { key: "eventos:datos", label: "Datos del Evento", descripcion: "Ver datos y precios de la version del evento", section: "dashboard" },
  { key: "documentacion:view", label: "Manuales y diagramas", descripcion: "Ver los manuales y diagramas internos (solo personal del IIMP)", section: "dashboard" },
  // Stands
  { key: "stands:vinculacion", label: "Vinculacion de Stands", descripcion: "Vincular stands de GESS como disponibles", section: "stands" },
  { key: "stands:manage", label: "Gestion de Stands", descripcion: "Administrar y editar stands del evento", section: "stands" },
  { key: "stands:pre_reservar", label: "Pre-reservas", descripcion: "Pre-reservar y liberar stands en lote a nombre de una empresa (sin solicitud ni contrato)", section: "stands" },
  { key: "stands:plano", label: "Plano de Stands", descripcion: "Ver el plano interactivo de stands del evento", section: "stands" },
  // Auspicios
  { key: "auspicios:view", label: "Ver auspicios", descripcion: "Ver listado y registrar auspicios", section: "auspicios" },
  // Laboratorio 3D
  { key: "laboratorio:view", label: "Ver Laboratorio 3D", descripcion: "Ver mapas 3D guardados en el laboratorio", section: "laboratorio" },
  { key: "laboratorio:manage", label: "Editar Laboratorio 3D", descripcion: "Crear, editar, importar y exportar mapas 3D", section: "laboratorio" },
  // Facturacion
  { key: "facturacion:view", label: "Ver facturacion", descripcion: "Gestionar facturacion y pagos de solicitudes", section: "facturacion" },
  { key: "facturacion:solicitar", label: "Solicitar factura", descripcion: "Registrar la solicitud de factura en nombre del cliente (reserva en el IIMP)", section: "facturacion" },
  // Pagos del exhibidor (vista cliente)
  { key: "pagos:view", label: "Ver mis pagos", descripcion: "Ver el plan de pagos (cuotas) de sus solicitudes", section: "facturacion" },
  { key: "pagos:manage", label: "Configurar mis pagos", descripcion: "Agregar, editar y eliminar cuotas de sus solicitudes", section: "facturacion" },
  // Solicitudes de alquiler
  { key: "solicitudes:view", label: "Ver solicitudes", descripcion: "Acceder a Mis solicitudes (propias) y a la API de solicitudes", section: "solicitudes" },
  { key: "solicitudes:gestion", label: "Bandeja de Solicitudes", descripcion: "Ver la bandeja administrativa de solicitudes de alquiler", section: "solicitudes" },
  { key: "solicitudes:review:asociado", label: "Revisar Asociado", descripcion: "Aprobar/rechazar como Asociado (unifica Logistica + Comunicacion; previo a Legal)", section: "solicitudes" },
  { key: "solicitudes:review:legal", label: "Revisar Legal", descripcion: "Aprobar/rechazar desde area Legal", section: "solicitudes" },
  { key: "solicitudes:notify", label: "Notificar solicitudes", descripcion: "Enviar notificacion al cliente cuando todas las areas revisaron", section: "solicitudes" },
  { key: "solicitudes:upload", label: "Subir documentos", descripcion: "Subir documentos a solicitudes de alquiler", section: "solicitudes" },
  { key: "solicitudes:pi", label: "Bandeja de Solicitudes PI", descripcion: "Ver y revisar la bandeja de solicitudes de pabellones internacionales", section: "solicitudes" },
  { key: "solicitudes:auspicios", label: "Bandeja de Solicitudes de Stands y auspicios", descripcion: "Ver y revisar la bandeja de solicitudes de stands y auspicios", section: "solicitudes" },
  // Reportes
  { key: "reportes:view", label: "Ver reportes", descripcion: "Acceder a reportes y mapas de solicitudes", section: "reportes" },
  // Reservas (legacy)
  { key: "mis-reservas:view", label: "Mis reservas", descripcion: "Ver Mis reservas (solicitudes de reserva propias del exhibidor)", section: "reservas" },
  { key: "read:reservas", label: "Reservas", descripcion: "Ver la bandeja de reservas de stands (/dashboard/reservas)", section: "reservas" },
  { key: "write:reservas", label: "Crear reservas", descripcion: "Registrar nuevas reservas de stands", section: "reservas" },
  { key: "reservas:empresa", label: "Reservar para empresa", descripcion: "Crear reservas administrativas a nombre de una empresa", section: "reservas" },
  { key: "approve:all", label: "Aprobar todo", descripcion: "Aprobar en cualquier area", section: "reservas" },
  { key: "approve:logistica", label: "Aprobar Logistica", descripcion: "Resolver aprobaciones del area de Logistica", section: "reservas" },
  { key: "approve:legal", label: "Aprobar Legal", descripcion: "Resolver aprobaciones del area Legal", section: "reservas" },
  { key: "approve:comunicacion", label: "Aprobar Comunicacion", descripcion: "Resolver aprobaciones del area de Comunicacion", section: "reservas" },
  // Empresas (Portal del Cliente)
  { key: "empresas:view", label: "Ver empresas", descripcion: "Ver la bandeja de empresas registradas", section: "empresas" },
  { key: "empresas:manage", label: "Gestionar empresas", descripcion: "Registrar y editar empresas (alta individual y masiva)", section: "empresas" },
  // Roles y Eventos
  { key: "roles:manage", label: "Roles y Permisos", descripcion: "Administrar roles, usuarios y permisos del sistema", section: "admin" },
  { key: "usuarios:manage", label: "Usuarios", descripcion: "Crear cuentas del Portal del Cliente (persona en servicio-persona) y asignar empresa y rol", section: "admin" },
  { key: "events:manage", label: "Gestion de Eventos", descripcion: "Administrar eventos y sus versiones", section: "admin" },
  { key: "events:create", label: "Crear eventos", descripcion: "Crear nuevas versiones de eventos", section: "eventos" },
  { key: "events:edit", label: "Editar eventos", descripcion: "Modificar fechas e informacion de eventos", section: "eventos" },
  { key: "events:toggle", label: "Activar/Cerrar eventos", descripcion: "Alternar estado activo/cerrado de versiones", section: "eventos" },
  // Modulo Debida Diligencia (reglas y permisos propios del modulo)
  { key: "dd:ver", label: "Ver Debida Diligencia", descripcion: "Acceder al modulo de Debida Diligencia", section: "debida_diligencia" },
  { key: "dd:formulario", label: "Completar mi debida diligencia", descripcion: "Completar el formulario de debida diligencia de la empresa", section: "debida_diligencia" },
  { key: "dd:revision", label: "Bandeja de Debida Diligencia", descripcion: "Revisar documentos y resolver expedientes de debida diligencia (Logistica)", section: "debida_diligencia" },
  { key: "dd:legal", label: "Revisión legal de Debida Diligencia", descripcion: "Revisar expedientes derivados a Legal, adjuntar informe y resolver (Legal)", section: "debida_diligencia" },
  { key: "dd:reputacion", label: "Revision reputacional", descripcion: "Evaluar imagen y reputacion de los nombres derivados por Logistica (Comunicaciones)", section: "debida_diligencia" },
  { key: "dd:panel", label: "Panel de Debida Diligencia", descripcion: "Ver KPIs, vigencias y matriz de empresas del modulo", section: "debida_diligencia" },
  { key: "dd:matriz", label: "Matriz de evaluacion DD", descripcion: "Registrar la matriz de evaluacion de debida diligencia por vinculo (empresa/persona)", section: "debida_diligencia" },
  { key: "dd:informes", label: "Informes DD", descripcion: "Ver los informes de debida diligencia por empresa y generar su PDF", section: "debida_diligencia" },
  { key: "dd:repositorio", label: "Centro documental DD", descripcion: "Ver el centro documental, importar evidencias por carpeta (con sugerencia de IA) y eliminar las evidencias propias", section: "debida_diligencia" },
  { key: "dd:importar", label: "Importar vínculos y documentos DD", descripcion: "Importar desde la matriz el Excel de vínculos y el ZIP de documentos base de debida diligencia", section: "debida_diligencia" },
  { key: "dd:admin", label: "Administracion de Debida Diligencia", descripcion: "Configurar reglas, plazos, links y auditoria del modulo", section: "debida_diligencia" },
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number]["key"];

/**
 * Claves de permisos individuales. Usar SIEMPRE estas constantes en vez de
 * strings literales ("admin:full", "solicitudes:notify", etc.).
 */
export const PERMISSIONS = {
  ADMIN_FULL: "admin:full",
  DASHBOARD_VIEW: "dashboard:view",
  EVENTOS_DATOS: "eventos:datos",
  /** Manuales y diagramas internos: nunca al rol cliente. */
  DOCUMENTACION_VIEW: "documentacion:view",
  STANDS_VINCULACION: "stands:vinculacion",
  STANDS_MANAGE: "stands:manage",
  STANDS_PRE_RESERVAR: "stands:pre_reservar",
  STANDS_PLANO: "stands:plano",
  AUSPICIOS_VIEW: "auspicios:view",
  LABORATORIO_VIEW: "laboratorio:view",
  LABORATORIO_MANAGE: "laboratorio:manage",
  FACTURACION_VIEW: "facturacion:view",
  FACTURACION_SOLICITAR: "facturacion:solicitar",
  PAGOS_VIEW: "pagos:view",
  PAGOS_MANAGE: "pagos:manage",
  SOLICITUDES_VIEW: "solicitudes:view",
  SOLICITUDES_GESTION: "solicitudes:gestion",
  SOLICITUDES_REVIEW_ASOCIADO: "solicitudes:review:asociado",
  SOLICITUDES_REVIEW_LEGAL: "solicitudes:review:legal",
  SOLICITUDES_NOTIFY: "solicitudes:notify",
  SOLICITUDES_UPLOAD: "solicitudes:upload",
  /** Bandeja de solicitudes de pabellones internacionales (reserva_empresa). */
  SOLICITUDES_PI: "solicitudes:pi",
  /** Bandeja de solicitudes de stands y auspicios (reserva_empresa_auspicio). */
  SOLICITUDES_AUSPICIOS: "solicitudes:auspicios",
  REPORTES_VIEW: "reportes:view",
  READ_RESERVAS: "read:reservas",
  MIS_RESERVAS_VIEW: "mis-reservas:view",
  WRITE_RESERVAS: "write:reservas",
  RESERVAS_EMPRESA: "reservas:empresa",
  APPROVE_ALL: "approve:all",
  APPROVE_LOGISTICA: "approve:logistica",
  APPROVE_LEGAL: "approve:legal",
  APPROVE_COMUNICACION: "approve:comunicacion",
  ROLES_MANAGE: "roles:manage",
  USUARIOS_MANAGE: "usuarios:manage",
  EVENTS_MANAGE: "events:manage",
  EVENTS_CREATE: "events:create",
  EVENTS_EDIT: "events:edit",
  EVENTS_TOGGLE: "events:toggle",
  EMPRESAS_VIEW: "empresas:view",
  EMPRESAS_MANAGE: "empresas:manage",
  PORTAL_MANAGE: "portal:manage",
  /* Modulo Debida Diligencia: permisos propios, separados del resto de modulos. */
  DD_VER: "dd:ver",
  DD_FORMULARIO: "dd:formulario",
  DD_REVISION: "dd:revision",
  DD_LEGAL: "dd:legal",
  DD_REPUTACION: "dd:reputacion",
  DD_PANEL: "dd:panel",
  DD_MATRIZ: "dd:matriz",
  DD_INFORMES: "dd:informes",
  DD_REPOSITORIO: "dd:repositorio",
  DD_IMPORTAR: "dd:importar",
  DD_ADMIN: "dd:admin",
} as const satisfies Record<string, Permission>;

/**
 * Permisos que habilitan `/api/solicitudes` (API compartida):
 * staff con `solicitudes:view` o cliente con `mis-reservas:view`. El controller
 * aplica el scoping de dueno; este arreglo solo controla el paso por el proxy.
 */
export const API_SOLICITUDES_PERMISOS = [
  PERMISSIONS.SOLICITUDES_VIEW,
  PERMISSIONS.MIS_RESERVAS_VIEW,
] as const;

/**
 * Permisos que habilitan `/api/sgc`. Es staff-only: no incluye
 * `solicitudes:view` porque el rol cliente lo tuvo historicamente.
 */
export const API_SGC_PERMISOS = [
  PERMISSIONS.SOLICITUDES_GESTION,
  PERMISSIONS.SOLICITUDES_REVIEW_ASOCIADO,
  PERMISSIONS.SOLICITUDES_REVIEW_LEGAL,
  PERMISSIONS.SOLICITUDES_NOTIFY,
  PERMISSIONS.SOLICITUDES_UPLOAD,
  PERMISSIONS.APPROVE_LOGISTICA,
  PERMISSIONS.APPROVE_LEGAL,
  PERMISSIONS.APPROVE_COMUNICACION,
] as const;

export const PERMISSION_SECTIONS = {
  SISTEMA: "sistema",
  DASHBOARD: "dashboard",
  STANDS: "stands",
  AUSPICIOS: "auspicios",
  LABORATORIO: "laboratorio",
  FACTURACION: "facturacion",
  SOLICITUDES: "solicitudes",
  REPORTES: "reportes",
  RESERVAS: "reservas",
  EVENTOS: "eventos",
  ADMIN: "admin",
  EMPRESAS: "empresas",
  DEBIDA_DILIGENCIA: "debida_diligencia",
} as const;

export const ROLES_USUARIOS_PER_PAGE_DEFAULT = 10;
export const ROLES_USUARIOS_PER_PAGE_MAX = 100;

export const PERMISSION_SECTION_LABELS: Record<string, string> = {
  [PERMISSION_SECTIONS.SISTEMA]: "Sistema",
  [PERMISSION_SECTIONS.DASHBOARD]: "Panel de Control",
  [PERMISSION_SECTIONS.STANDS]: "Gestion de Stands",
  [PERMISSION_SECTIONS.AUSPICIOS]: "Auspicios",
  [PERMISSION_SECTIONS.LABORATORIO]: "Laboratorio 3D",
  [PERMISSION_SECTIONS.FACTURACION]: "Facturacion",
  [PERMISSION_SECTIONS.SOLICITUDES]: "Solicitudes de alquiler",
  [PERMISSION_SECTIONS.REPORTES]: "Reportes",
  [PERMISSION_SECTIONS.RESERVAS]: "Reservas",
  [PERMISSION_SECTIONS.EVENTOS]: "Eventos",
  [PERMISSION_SECTIONS.ADMIN]: "Administracion",
  [PERMISSION_SECTIONS.EMPRESAS]: "Empresas",
  [PERMISSION_SECTIONS.DEBIDA_DILIGENCIA]: "Debida Diligencia",
};

/* ================================================================
   Manuales y diagramas internos
   ================================================================ */
export const DOCUMENTACION_RUTA = "/dashboard/documentacion";
export const DOCUMENTACION_API_BASE = "/api/documentacion";

export const DOCUMENTACION_TIPOS = {
  MANUAL: "manual",
  DIAGRAMA: "diagrama",
} as const;

export type DocumentacionTipo = (typeof DOCUMENTACION_TIPOS)[keyof typeof DOCUMENTACION_TIPOS];
/** Bloques en que se muestran los diagramas, en ese orden. */
export const DOCUMENTACION_GRUPOS = {
  GENERAL: "general",
  SOLICITUDES: "solicitudes",
  PI_AUSPICIOS: "pi_auspicios",
  FACTURACION: "facturacion",
  DEBIDA_DILIGENCIA: "debida_diligencia",
  ADMINISTRACION: "administracion",
} as const;
export type DocumentacionGrupo = (typeof DOCUMENTACION_GRUPOS)[keyof typeof DOCUMENTACION_GRUPOS];
export const DOCUMENTACION_GRUPO_LABELS: Record<DocumentacionGrupo, string> = {
  [DOCUMENTACION_GRUPOS.GENERAL]: "Visión general",
  [DOCUMENTACION_GRUPOS.SOLICITUDES]: "Solicitudes regulares",
  [DOCUMENTACION_GRUPOS.PI_AUSPICIOS]: "PI y auspicios",
  [DOCUMENTACION_GRUPOS.FACTURACION]: "Facturación",
  [DOCUMENTACION_GRUPOS.DEBIDA_DILIGENCIA]: "Debida diligencia",
  [DOCUMENTACION_GRUPOS.ADMINISTRACION]: "Administración",
};

/** Los .bpmn son XML; se descargan para abrirlos en Bizagi. */
export const DOCUMENTACION_BPMN_CONTENT_TYPE = "application/xml";

export const DOCUMENTACION_MENSAJES = {
  NO_AUTORIZADO: "No autorizado",
  SIN_PERMISO: "No tienes permiso para ver este documento",
  NO_ENCONTRADO: "El documento no está disponible",
} as const;

/* ================================================================
   Reportes
   ================================================================ */
export const REPORTES_SIN_PAIS = "SIN_PAIS";

export const REPORTES_METRICAS = {
  SOLICITUDES: "solicitudes",
  EMPRESAS: "empresas",
} as const;

export type ReporteMetrica = (typeof REPORTES_METRICAS)[keyof typeof REPORTES_METRICAS];

export const REPORTES_MODOS_MAPA = {
  CALOR: "calor",
  PAIS: "pais",
} as const;

export type ReporteModoMapa = (typeof REPORTES_MODOS_MAPA)[keyof typeof REPORTES_MODOS_MAPA];

export const REPORTES_TODOS_LOS_PAISES = "todos";

export const REPORTES_ALCANCES = {
  ACTIVAS: "activas",
  TODAS: "todas",
} as const;

export type ReporteAlcance = (typeof REPORTES_ALCANCES)[keyof typeof REPORTES_ALCANCES];

/** Origen de cada fila del reporte unificado por stand. */
export const REPORTES_TIPOS_REGISTRO = {
  SOLICITUD: "solicitud",
  PRE_RESERVA: "pre_reserva",
} as const;

export type ReporteTipoRegistro = (typeof REPORTES_TIPOS_REGISTRO)[keyof typeof REPORTES_TIPOS_REGISTRO];

export const REPORTES_TIPOS_REGISTRO_LABELS: Record<ReporteTipoRegistro, string> = {
  [REPORTES_TIPOS_REGISTRO.SOLICITUD]: "Solicitud",
  [REPORTES_TIPOS_REGISTRO.PRE_RESERVA]: "Pre-reservado",
};

export const REPORTES_VISTAS = {
  PAISES: "paises",
  PABELLONES: "pabellones",
  PENDIENTES_APROBACION: "pendientes_aprobacion",
} as const;

export type ReporteVista = (typeof REPORTES_VISTAS)[keyof typeof REPORTES_VISTAS];

/**
 * Etapa de una solicitud ANTES de llegar a Facturacion (la orden de pago se genera al aprobar el SGC).
 * Orden del flujo: revision Asociado -> firma del contrato -> revision Legal -> envio y aprobacion SGC.
 */
export const ETAPAS_APROBACION_SOLICITUD = {
  REVISION_ASOCIADO: "revision_asociado",
  OBSERVADA_REVISION: "observada_revision",
  CONTRATO_POR_FIRMAR: "contrato_por_firmar",
  REVISION_LEGAL: "revision_legal",
  POR_ENVIAR_SGC: "por_enviar_sgc",
  EN_SGC: "en_sgc",
  OBSERVADA_SGC: "observada_sgc",
  /** Aprobada (local o SGC) pero sin orden de pago generada. */
  APROBADA_SIN_ORDEN: "aprobada_sin_orden",
  RECHAZADA: "rechazada",
} as const;
export type EtapaAprobacionSolicitud = (typeof ETAPAS_APROBACION_SOLICITUD)[keyof typeof ETAPAS_APROBACION_SOLICITUD];

export const ETAPAS_APROBACION_SOLICITUD_LABELS: Record<EtapaAprobacionSolicitud, string> = {
  [ETAPAS_APROBACION_SOLICITUD.REVISION_ASOCIADO]: "Revisión Asociado pendiente",
  [ETAPAS_APROBACION_SOLICITUD.OBSERVADA_REVISION]: "Observada en revisión (documentos)",
  [ETAPAS_APROBACION_SOLICITUD.CONTRATO_POR_FIRMAR]: "Contrato por firmar",
  [ETAPAS_APROBACION_SOLICITUD.REVISION_LEGAL]: "Revisión Legal pendiente",
  [ETAPAS_APROBACION_SOLICITUD.POR_ENVIAR_SGC]: "Por enviar a SGC",
  [ETAPAS_APROBACION_SOLICITUD.EN_SGC]: "En SGC, en aprobación",
  [ETAPAS_APROBACION_SOLICITUD.OBSERVADA_SGC]: "Observada por SGC",
  [ETAPAS_APROBACION_SOLICITUD.APROBADA_SIN_ORDEN]: "Aprobada sin orden de pago",
  [ETAPAS_APROBACION_SOLICITUD.RECHAZADA]: "Rechazada",
};

/** Etapas en el orden del flujo (graficos y orden del Excel). */
export const ETAPAS_APROBACION_ORDEN: readonly EtapaAprobacionSolicitud[] = [
  ETAPAS_APROBACION_SOLICITUD.REVISION_ASOCIADO,
  ETAPAS_APROBACION_SOLICITUD.OBSERVADA_REVISION,
  ETAPAS_APROBACION_SOLICITUD.CONTRATO_POR_FIRMAR,
  ETAPAS_APROBACION_SOLICITUD.REVISION_LEGAL,
  ETAPAS_APROBACION_SOLICITUD.POR_ENVIAR_SGC,
  ETAPAS_APROBACION_SOLICITUD.EN_SGC,
  ETAPAS_APROBACION_SOLICITUD.OBSERVADA_SGC,
  ETAPAS_APROBACION_SOLICITUD.APROBADA_SIN_ORDEN,
  ETAPAS_APROBACION_SOLICITUD.RECHAZADA,
];

/** Quien debe actuar para que la solicitud avance. */
export const RESPONSABLES_ETAPA = {
  IIMP: "iimp",
  CLIENTE: "cliente",
  SGC: "sgc",
  IIMP_CLIENTE: "iimp_cliente",
} as const;
export type ResponsableEtapa = (typeof RESPONSABLES_ETAPA)[keyof typeof RESPONSABLES_ETAPA];

export const RESPONSABLES_ETAPA_LABELS: Record<ResponsableEtapa, string> = {
  [RESPONSABLES_ETAPA.IIMP]: "IIMP",
  [RESPONSABLES_ETAPA.CLIENTE]: "Cliente",
  [RESPONSABLES_ETAPA.SGC]: "SGC",
  [RESPONSABLES_ETAPA.IIMP_CLIENTE]: "IIMP / Cliente",
};

/** Responsable de cada etapa pendiente (la rechazada no tiene: no cuenta como pendiente). */
export const RESPONSABLE_POR_ETAPA: Record<EtapaAprobacionSolicitud, ResponsableEtapa | null> = {
  [ETAPAS_APROBACION_SOLICITUD.REVISION_ASOCIADO]: RESPONSABLES_ETAPA.IIMP,
  [ETAPAS_APROBACION_SOLICITUD.OBSERVADA_REVISION]: RESPONSABLES_ETAPA.CLIENTE,
  [ETAPAS_APROBACION_SOLICITUD.CONTRATO_POR_FIRMAR]: RESPONSABLES_ETAPA.CLIENTE,
  [ETAPAS_APROBACION_SOLICITUD.REVISION_LEGAL]: RESPONSABLES_ETAPA.IIMP,
  [ETAPAS_APROBACION_SOLICITUD.POR_ENVIAR_SGC]: RESPONSABLES_ETAPA.IIMP,
  [ETAPAS_APROBACION_SOLICITUD.EN_SGC]: RESPONSABLES_ETAPA.SGC,
  [ETAPAS_APROBACION_SOLICITUD.OBSERVADA_SGC]: RESPONSABLES_ETAPA.IIMP_CLIENTE,
  [ETAPAS_APROBACION_SOLICITUD.APROBADA_SIN_ORDEN]: RESPONSABLES_ETAPA.IIMP,
  [ETAPAS_APROBACION_SOLICITUD.RECHAZADA]: null,
};

/**
 * Etapa de seguimiento de CUALQUIER solicitud (exportacion de la bandeja): las de aprobacion
 * mas las posteriores a la orden de pago.
 */
export const ETAPAS_SEGUIMIENTO_SOLICITUD = {
  ...ETAPAS_APROBACION_SOLICITUD,
  EN_FACTURACION: "en_facturacion",
  PAGADA: "pagada",
} as const;
export type EtapaSeguimientoSolicitud = (typeof ETAPAS_SEGUIMIENTO_SOLICITUD)[keyof typeof ETAPAS_SEGUIMIENTO_SOLICITUD];

/** Etiquetas en lenguaje simple para el usuario (sin codigos internos ni del SGC). */
export const ETAPAS_SEGUIMIENTO_SOLICITUD_LABELS: Record<EtapaSeguimientoSolicitud, string> = {
  [ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_ASOCIADO]: "En revisión por el área de asociado",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.OBSERVADA_REVISION]: "Observada: el cliente debe corregir documentos",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.CONTRATO_POR_FIRMAR]: "Contrato por firmar",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_LEGAL]: "En revisión legal",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.POR_ENVIAR_SGC]: "Lista para enviar a revisión legal (SGC)",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.EN_SGC]: "En revisión legal (SGC)",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.OBSERVADA_SGC]: "Observada por legal (SGC): por subsanar",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.APROBADA_SIN_ORDEN]: "Aprobada: falta generar la orden de pago",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.RECHAZADA]: "Rechazada",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION]: "Aprobada: en Facturación (cobranza)",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.PAGADA]: "Pagada",
};

/** Quien debe actuar en cada etapa de seguimiento ("" = nadie: cerrada). */
/** Orden del embudo de la vista Estadisticas: el flujo de aprobacion, luego cobranza y al final las rechazadas. */
export const ORDEN_EMBUDO_ETAPAS_SOLICITUD: readonly EtapaSeguimientoSolicitud[] = [
  ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_ASOCIADO,
  ETAPAS_SEGUIMIENTO_SOLICITUD.OBSERVADA_REVISION,
  ETAPAS_SEGUIMIENTO_SOLICITUD.CONTRATO_POR_FIRMAR,
  ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_LEGAL,
  ETAPAS_SEGUIMIENTO_SOLICITUD.POR_ENVIAR_SGC,
  ETAPAS_SEGUIMIENTO_SOLICITUD.EN_SGC,
  ETAPAS_SEGUIMIENTO_SOLICITUD.OBSERVADA_SGC,
  ETAPAS_SEGUIMIENTO_SOLICITUD.APROBADA_SIN_ORDEN,
  ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION,
  ETAPAS_SEGUIMIENTO_SOLICITUD.PAGADA,
  ETAPAS_SEGUIMIENTO_SOLICITUD.RECHAZADA,
];

export const RESPONSABLE_SEGUIMIENTO_LABELS: Record<EtapaSeguimientoSolicitud, string> = {
  [ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_ASOCIADO]: RESPONSABLES_ETAPA_LABELS[RESPONSABLES_ETAPA.IIMP],
  [ETAPAS_SEGUIMIENTO_SOLICITUD.OBSERVADA_REVISION]: RESPONSABLES_ETAPA_LABELS[RESPONSABLES_ETAPA.CLIENTE],
  [ETAPAS_SEGUIMIENTO_SOLICITUD.CONTRATO_POR_FIRMAR]: RESPONSABLES_ETAPA_LABELS[RESPONSABLES_ETAPA.CLIENTE],
  [ETAPAS_SEGUIMIENTO_SOLICITUD.REVISION_LEGAL]: RESPONSABLES_ETAPA_LABELS[RESPONSABLES_ETAPA.IIMP],
  [ETAPAS_SEGUIMIENTO_SOLICITUD.POR_ENVIAR_SGC]: RESPONSABLES_ETAPA_LABELS[RESPONSABLES_ETAPA.IIMP],
  [ETAPAS_SEGUIMIENTO_SOLICITUD.EN_SGC]: RESPONSABLES_ETAPA_LABELS[RESPONSABLES_ETAPA.SGC],
  [ETAPAS_SEGUIMIENTO_SOLICITUD.OBSERVADA_SGC]: RESPONSABLES_ETAPA_LABELS[RESPONSABLES_ETAPA.IIMP_CLIENTE],
  [ETAPAS_SEGUIMIENTO_SOLICITUD.APROBADA_SIN_ORDEN]: RESPONSABLES_ETAPA_LABELS[RESPONSABLES_ETAPA.IIMP],
  [ETAPAS_SEGUIMIENTO_SOLICITUD.RECHAZADA]: "",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.EN_FACTURACION]: "Facturación IIMP / Cliente (pago)",
  [ETAPAS_SEGUIMIENTO_SOLICITUD.PAGADA]: "",
};

/** Tramos de dias sin movimiento de una solicitud pendiente de aprobacion (`hasta` inclusive; null = sin tope). */
export const TRAMOS_DIAS_SIN_MOVIMIENTO = [
  { tramo: "0-7", hasta: 7, etiqueta: "0 a 7 días" },
  { tramo: "8-15", hasta: 15, etiqueta: "8 a 15 días" },
  { tramo: "16-30", hasta: 30, etiqueta: "16 a 30 días" },
  { tramo: "31+", hasta: null, etiqueta: "Más de 30 días" },
] as const;
export type TramoDiasSinMovimiento = (typeof TRAMOS_DIAS_SIN_MOVIMIENTO)[number]["tramo"];

/* ================================================================
   Flujo de revisión (Solicitudes de alquiler)
   ================================================================ */
export const REVISION_AREAS = {
  ASOCIADO: "asociado",
  LEGAL: "legal",
} as const;

export type RevisionArea = (typeof REVISION_AREAS)[keyof typeof REVISION_AREAS];

/**
 * Orden de las revisiones LOCALES. "Asociado" unifica Logistica + Comunicacion
 * (RF-14/15). La revision **Legal** ya no es local: se delega al SGC (su
 * `internal-review`), por eso el pipeline local tiene un solo nivel.
 */
export const REVISION_AREA_ORDER: RevisionArea[] = [
  REVISION_AREAS.ASOCIADO,
];

/** Etiqueta del paso (visual, no local) que representa la revisión Legal del SGC. */
export const REVISION_AREA_SGC_LABEL = "Area legal";
/**
 * Clave del paso pseudo-"area" que representa la revisión Legal delegada al SGC.
 * Es solo de UI (no existe una revisión local con esta área).
 */
export const REVISION_AREA_SGC_STEP = "__sgc__";

export const REVISION_AREA_LABELS: Record<RevisionArea, string> = {
  [REVISION_AREAS.ASOCIADO]: "Asociado",
  [REVISION_AREAS.LEGAL]: "Legal",
};

export const REVISION_AREA_PERMISSIONS: Record<RevisionArea, string> = {
  [REVISION_AREAS.ASOCIADO]: "solicitudes:review:asociado",
  [REVISION_AREAS.LEGAL]: "solicitudes:review:legal",
};

/** Rol que debe ser notificado cuando un area completa su revision.
    Si es null, significa que es la ultima area y se notifica al admin. */
export const REVISION_AREA_NEXT_ROLE: Record<RevisionArea, string | null> = {
  [REVISION_AREAS.ASOCIADO]: null, // unico nivel LOCAL → notificar admin + delegar al SGC
  [REVISION_AREAS.LEGAL]: null, // delegada al SGC (no local)
} as const;

/**
 * Rol que atiende el nivel local "Asociado" (unifica Logistica + Comunicacion;
 * RF-14/15). Se usa para alertar a los revisores al crear la solicitud.
 */
export const ROLES_REVISION_ASOCIADO: string[] = [ROLES.ASOCIADO];

/* ================================================================
   Facturacion
   ================================================================ */
export const TIPOS_FACTURACION = {
  NIU_BIZZ: "niubizz",
  MANUAL: "manual",
} as const;
export type TipoFacturacion = (typeof TIPOS_FACTURACION)[keyof typeof TIPOS_FACTURACION];

/**
 * Interruptor global de la pasarela Niubiz.
 * `false` = deshabilitada: la UI oculta los botones de pago y los endpoints
 * `/api/facturacion/niubizz/*` responden 503. El codigo se conserva para reactivar.
 */
export const NIUBIZ_HABILITADO = false;

export const ESTADOS_FACTURACION = {
  PENDIENTE: "pendiente",
  PAGADO: "pagado",
  ARCHIVADO: "archivado",
  CANCELADO: "cancelado",
} as const;
export type EstadoFacturacion = (typeof ESTADOS_FACTURACION)[keyof typeof ESTADOS_FACTURACION];

/**
 * Filtros por requerimiento de facturacion (bandeja de Facturacion):
 * - sin_solicitud: la solicitud aun no se registro en el IIMP (falta enviar la solicitud de factura).
 * - con_solicitud_sin_factura: la solicitud ya se envio, pero la factura aun no se genero.
 * - con_factura: al menos una cuota tiene documento notificado/emitido.
 * - sin_factura: ninguna cuota tiene documento.
 * - anulada: la factura de alguna cuota fue anulada o rechazada.
 */
export const REQUERIMIENTOS_FACTURACION = {
  SIN_SOLICITUD: "sin_solicitud",
  CON_SOLICITUD_SIN_FACTURA: "con_solicitud_sin_factura",
  CON_FACTURA: "con_factura",
  SIN_FACTURA: "sin_factura",
  ANULADA: "anulada",
} as const;
export type RequerimientoFacturacion = (typeof REQUERIMIENTOS_FACTURACION)[keyof typeof REQUERIMIENTOS_FACTURACION];

/**
 * Grupos de recordatorio de facturacion (boton "Notificar" de la bandeja):
 * empresas con pagos pendientes que aun no registraron su solicitud de factura
 * y empresas registradas que declararon requisitos pero no subieron sus documentos.
 */
export const RECORDATORIOS_FACTURACION = {
  SIN_SOLICITUD: "sin_solicitud",
  DOCUMENTOS_PENDIENTES: "documentos_pendientes",
} as const;
export type RecordatorioFacturacion = (typeof RECORDATORIOS_FACTURACION)[keyof typeof RECORDATORIOS_FACTURACION];


export const ESTADOS_CUOTA = {
  PENDIENTE: "pendiente",
  PAGADO: "pagado",
  VENCIDO: "vencido",
} as const;

/** Etiquetas de los estados de una cuota para la UI. */
export const ESTADO_CUOTA_LABELS: Record<string, string> = {
  [ESTADOS_CUOTA.PENDIENTE]: "Pendiente",
  [ESTADOS_CUOTA.PAGADO]: "Pagado",
  [ESTADOS_CUOTA.VENCIDO]: "Vencido",
};

/** Etapa de cobranza de una cuota (estadisticas y reporte de pendientes de Facturacion). */
export const ETAPAS_COBRANZA_CUOTA = {
  /** Sin factura/boleta vigente y sin pago. */
  POR_FACTURAR: "por_facturar",
  /** Con factura/boleta vigente, aun sin pagar. */
  FACTURADA_SIN_PAGAR: "facturada_sin_pagar",
  PAGADA: "pagada",
} as const;
export type EtapaCobranzaCuota = (typeof ETAPAS_COBRANZA_CUOTA)[keyof typeof ETAPAS_COBRANZA_CUOTA];

export const ETAPAS_COBRANZA_CUOTA_LABELS: Record<EtapaCobranzaCuota, string> = {
  [ETAPAS_COBRANZA_CUOTA.POR_FACTURAR]: "Por facturar",
  [ETAPAS_COBRANZA_CUOTA.FACTURADA_SIN_PAGAR]: "Facturada, sin pagar",
  [ETAPAS_COBRANZA_CUOTA.PAGADA]: "Pagada",
};

/**
 * Etapa de seguimiento de UNA solicitud en Facturacion (hoja "Seguimiento" del Excel de pendientes):
 * mira la cuota en curso (la primera sin pagar) y dice en que punto esta y quien debe actuar.
 */
export const ETAPAS_SEGUIMIENTO_FACTURACION = {
  /** Aun no se envio la solicitud de factura (la reserva no esta registrada en el SIE). */
  SIN_SOLICITUD: "sin_solicitud",
  /** Solicitud enviada; la factura de la cuota en curso aun no se emite y ya le toca. */
  FACTURA_POR_EMITIR: "factura_por_emitir",
  /** La factura de la cuota en curso fue anulada o rechazada por el SIE. */
  FACTURA_ANULADA: "factura_anulada",
  /** Factura emitida, dentro de plazo, esperando el pago. */
  ESPERANDO_PAGO: "esperando_pago",
  /** Factura emitida y la cuota ya vencio sin pago registrado. */
  PAGO_VENCIDO: "pago_vencido",
  /** Al dia: la factura de la proxima cuota aun no toca emitirse. */
  AL_DIA: "al_dia",
  /** Todas las cuotas pagadas. */
  PAGADA: "pagada",
} as const;
export type EtapaSeguimientoFacturacion = (typeof ETAPAS_SEGUIMIENTO_FACTURACION)[keyof typeof ETAPAS_SEGUIMIENTO_FACTURACION];

/** Etiquetas en lenguaje simple para la usuaria de Facturacion. */
export const ETAPAS_SEGUIMIENTO_FACTURACION_LABELS: Record<EtapaSeguimientoFacturacion, string> = {
  [ETAPAS_SEGUIMIENTO_FACTURACION.SIN_SOLICITUD]: "Falta la solicitud de factura",
  [ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_POR_EMITIR]: "Solicitud enviada: falta emitir la factura",
  [ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_ANULADA]: "Factura anulada: volver a emitir",
  [ETAPAS_SEGUIMIENTO_FACTURACION.ESPERANDO_PAGO]: "Factura emitida: esperando el pago",
  [ETAPAS_SEGUIMIENTO_FACTURACION.PAGO_VENCIDO]: "Factura vencida sin pago",
  [ETAPAS_SEGUIMIENTO_FACTURACION.AL_DIA]: "Al día: la próxima factura aún no toca",
  [ETAPAS_SEGUIMIENTO_FACTURACION.PAGADA]: "Pagada por completo",
};

/** Explicacion de cada etapa (hoja "Info" del Excel de pendientes). */
export const ETAPAS_SEGUIMIENTO_FACTURACION_DESCRIPCION: Record<EtapaSeguimientoFacturacion, string> = {
  [ETAPAS_SEGUIMIENTO_FACTURACION.PAGO_VENCIDO]: "La factura ya se emitió y la cuota venció sin pago registrado: hacer cobranza (o registrar el pago si ya llegó).",
  [ETAPAS_SEGUIMIENTO_FACTURACION.SIN_SOLICITUD]: "Aún no se envía la solicitud de factura: sin ella el SIE no puede facturar. La envía el cliente desde \"Mis documentos\" o Facturación desde la bandeja.",
  [ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_ANULADA]: "El SIE anuló o rechazó la factura de la cuota: hay que volver a emitirla.",
  [ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_POR_EMITIR]: "La solicitud ya se envió y a la cuota ya le toca su factura, pero aún no se emite en el SIE.",
  [ETAPAS_SEGUIMIENTO_FACTURACION.ESPERANDO_PAGO]: "La factura ya se emitió y la cuota aún no vence: esperar el pago del cliente.",
  [ETAPAS_SEGUIMIENTO_FACTURACION.AL_DIA]: "Todo al día: la próxima cuota aún no está por vencer; su factura se emite cerca de su fecha.",
  [ETAPAS_SEGUIMIENTO_FACTURACION.PAGADA]: "Todas las cuotas están pagadas: no falta nada.",
};

/** Quien debe actuar en cada etapa ("" = nadie por ahora). */
export const RESPONSABLE_SEGUIMIENTO_FACTURACION_LABELS: Record<EtapaSeguimientoFacturacion, string> = {
  [ETAPAS_SEGUIMIENTO_FACTURACION.SIN_SOLICITUD]: "Cliente (o Facturación IIMP en su nombre)",
  [ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_POR_EMITIR]: "Facturación IIMP (SIE)",
  [ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_ANULADA]: "Facturación IIMP (SIE)",
  [ETAPAS_SEGUIMIENTO_FACTURACION.ESPERANDO_PAGO]: "Cliente (pago)",
  [ETAPAS_SEGUIMIENTO_FACTURACION.PAGO_VENCIDO]: "Cobranza IIMP / Cliente",
  [ETAPAS_SEGUIMIENTO_FACTURACION.AL_DIA]: "",
  [ETAPAS_SEGUIMIENTO_FACTURACION.PAGADA]: "",
};

/** Responsable cuando la solicitud de factura la registra el propio IIMP (solicitudes internas: PI, stands y auspicios). */
export const RESPONSABLE_FACTURACION_IIMP = "Facturación IIMP";

/** Orden de la hoja "Seguimiento" y del resumen: primero lo urgente, al final lo cerrado. */
export const ORDEN_ETAPAS_SEGUIMIENTO_FACTURACION: readonly EtapaSeguimientoFacturacion[] = [
  ETAPAS_SEGUIMIENTO_FACTURACION.PAGO_VENCIDO,
  ETAPAS_SEGUIMIENTO_FACTURACION.SIN_SOLICITUD,
  ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_ANULADA,
  ETAPAS_SEGUIMIENTO_FACTURACION.FACTURA_POR_EMITIR,
  ETAPAS_SEGUIMIENTO_FACTURACION.ESPERANDO_PAGO,
  ETAPAS_SEGUIMIENTO_FACTURACION.AL_DIA,
  ETAPAS_SEGUIMIENTO_FACTURACION.PAGADA,
];

/** Como llego la solicitud a Facturacion (hoja "Seguimiento" del Excel de pendientes). */
export const CAMINOS_FACTURACION = {
  /** Termino su revision (Asociado y SGC) y luego paso a Facturacion. */
  REGULAR: "regular",
  /** "Pasar a Facturacion (anticipada)": entro mientras seguia en revision. */
  ANTICIPADA: "anticipada",
  /** Solicitud interna registrada por el IIMP (pabellones internacionales, stands y auspicios). */
  INTERNA: "interna",
} as const;
export type CaminoFacturacion = (typeof CAMINOS_FACTURACION)[keyof typeof CAMINOS_FACTURACION];

export const CAMINOS_FACTURACION_LABELS: Record<CaminoFacturacion, string> = {
  [CAMINOS_FACTURACION.REGULAR]: "Flujo regular (aprobada y luego a Facturación)",
  [CAMINOS_FACTURACION.ANTICIPADA]: "Directo a Facturación (anticipada)",
  [CAMINOS_FACTURACION.INTERNA]: "Solicitud interna del IIMP",
};

/** Aprobacion legal (SGC) de una solicitud en Facturacion: anticipadas aun sin aprobar vs aprobadas. */
export const APROBACION_LEGAL_FACTURACION_LABELS = {
  PENDIENTE: "Pendiente (pasó a Facturación antes de aprobarse)",
  APROBADA: "Aprobada",
} as const;

/** Ventana (dias desde hoy, hora de Peru) de las cuotas proximas a vencer sin pagar. */
export const DIAS_CUOTAS_PROXIMAS_VENCER = 30;

/** Tramos de las cuotas proximas a vencer: hasta `hasta` dias desde hoy (inclusive). */
export const TRAMOS_CUOTAS_PROXIMAS = [
  { tramo: "0-7", hasta: 7, etiqueta: "En 7 días" },
  { tramo: "8-15", hasta: 15, etiqueta: "8 a 15 días" },
  { tramo: "16-30", hasta: DIAS_CUOTAS_PROXIMAS_VENCER, etiqueta: "16 a 30 días" },
] as const;
export type TramoCuotaProxima = (typeof TRAMOS_CUOTAS_PROXIMAS)[number]["tramo"];

export const REVISION_STEPS = {
  ASOCIADO: 0,
  LEGAL: 1,
} as const;

export type RevisionStep = (typeof REVISION_STEPS)[keyof typeof REVISION_STEPS];

/* ================================================================
   Estados de aprobacion individual
   ================================================================ */
export const RESULTADOS_APROBACION = {
  PENDIENTE: "pendiente",
  APROBADO: "aprobado",
  RECHAZADO: "rechazado",
  /** El Asociado observo documentos (no rechaza): el cliente reemplaza y reenvia. */
  OBSERVADO: "observado",
} as const;

export type ResultadoAprobacion = (typeof RESULTADOS_APROBACION)[keyof typeof RESULTADOS_APROBACION];

export const RESULTADOS_APROBACION_LABELS: Record<ResultadoAprobacion, string> = {
  [RESULTADOS_APROBACION.PENDIENTE]: "Pendiente",
  [RESULTADOS_APROBACION.APROBADO]: "Aprobado",
  [RESULTADOS_APROBACION.RECHAZADO]: "Rechazado",
  [RESULTADOS_APROBACION.OBSERVADO]: "Observado",
};

/** Estado de un documento de la solicitud (baja logica por estado; nunca se borra fisicamente). */
export const ESTADOS_DOCUMENTO_SOLICITUD = {
  ACTIVO: "activo",
  /** Observado por el revisor: el cliente debe subir una nueva version. */
  OBSERVADO: "observado",
  /** Version anterior reemplazada por una nueva del mismo requisito/categoria. */
  REEMPLAZADO: "reemplazado",
  /** Baja logica manual (no se muestra como documento vigente). */
  BAJA: "baja",
} as const;

export type EstadoDocumentoSolicitud = (typeof ESTADOS_DOCUMENTO_SOLICITUD)[keyof typeof ESTADOS_DOCUMENTO_SOLICITUD];

/** Etiquetas por defecto de los estados de documento (la maestra puede sobreescribirlas). */
export const ESTADOS_DOCUMENTO_SOLICITUD_LABELS: Record<EstadoDocumentoSolicitud, string> = {
  [ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO]: "Activo",
  [ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO]: "Observado",
  [ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO]: "Reemplazado",
  [ESTADOS_DOCUMENTO_SOLICITUD.BAJA]: "Baja",
};

/** item_id de cada estado en la maestra `documento_estado`. */
export const ESTADOS_DOCUMENTO_SOLICITUD_MAESTRA_ID: Record<string, number> = {
  [ESTADOS_DOCUMENTO_SOLICITUD.ACTIVO]: 1,
  [ESTADOS_DOCUMENTO_SOLICITUD.OBSERVADO]: 2,
  [ESTADOS_DOCUMENTO_SOLICITUD.REEMPLAZADO]: 3,
  [ESTADOS_DOCUMENTO_SOLICITUD.BAJA]: 4,
};

/* ================================================================
   Estados de solicitud (pipeline de revision)
   ================================================================ */
export const ESTADOS_SOLICITUD = {
  PENDIENTE: "pendiente",
  EN_PROCESO: "en_proceso",
  APROBADO: "aprobado",
  RECHAZADO: "rechazado",
  /** El revisor Asociado observo documentos: el cliente debe reemplazarlos y reenviar. */
  OBSERVADO: "observado",
  PENDIENTE_PAGO: "pendiente_pago",
  PAGADO: "pagado",
} as const;

/**
 * Estado de pago/facturacion de la solicitud. Es independiente del estado de
 * flujo/revision: una solicitud puede estar observada por SGC y seguir pagada.
 */
export const ESTADOS_PAGO_SOLICITUD = {
  PENDIENTE_PAGO: "pendiente_pago",
  PAGADO: "pagado",
} as const;

export type EstadoPagoSolicitud = (typeof ESTADOS_PAGO_SOLICITUD)[keyof typeof ESTADOS_PAGO_SOLICITUD];

export const ESTADOS_PAGO_SOLICITUD_LABELS: Record<EstadoPagoSolicitud, string> = {
  [ESTADOS_PAGO_SOLICITUD.PENDIENTE_PAGO]: "Pendiente Pago",
  [ESTADOS_PAGO_SOLICITUD.PAGADO]: "Pagado",
};

export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[keyof typeof ESTADOS_SOLICITUD];

/** Etiquetas por defecto de los estados de solicitud (la maestra puede sobreescribirlas). */
export const ESTADOS_SOLICITUD_LABELS: Record<EstadoSolicitud, string> = {
  [ESTADOS_SOLICITUD.PENDIENTE]: "Pendiente",
  [ESTADOS_SOLICITUD.EN_PROCESO]: "En proceso",
  [ESTADOS_SOLICITUD.APROBADO]: "Aprobado",
  [ESTADOS_SOLICITUD.RECHAZADO]: "Rechazado",
  [ESTADOS_SOLICITUD.OBSERVADO]: "Observado",
  [ESTADOS_SOLICITUD.PENDIENTE_PAGO]: "Pendiente Pago",
  [ESTADOS_SOLICITUD.PAGADO]: "Pagado",
};

/** Filtro por situacion del expediente SGC en la bandeja de solicitudes. */
export const SOLICITUDES_FILTRO_SGC = {
  CON: "con",
  SIN: "sin",
  OBSERVADO: "observado",
  RECHAZADO: "rechazado",
} as const;

/** Filtros de aptitud DD de la bandeja de solicitudes. */
export const SOLICITUDES_FILTRO_DD = {
  APTAS: "aptas",
  NO_APTAS: "no_aptas",
} as const;

/**
 * Aptitud DD que ve la bandeja de solicitudes: solo APTO / NO APTO, sin terminos del proceso DD.
 * APTO = la empresa puede contratar (misma regla que desbloquea la revision).
 */
export const SOLICITUDES_DD_APTITUD = {
  APTO: "apto",
  NO_APTO: "no_apto",
} as const;

export type SolicitudDdAptitud = (typeof SOLICITUDES_DD_APTITUD)[keyof typeof SOLICITUDES_DD_APTITUD];

export const SOLICITUDES_DD_APTITUD_LABELS: Record<SolicitudDdAptitud, string> = {
  [SOLICITUDES_DD_APTITUD.APTO]: "APTO",
  [SOLICITUDES_DD_APTITUD.NO_APTO]: "NO APTO",
};

/** Textos de aptitud DD en la bandeja y la revision de solicitudes. */
export const SOLICITUDES_DD_MENSAJES = {
  /** Ayuda bajo el NO APTO de la bandeja. */
  CONTACTAR_DD: "Comunícate con el encargado de Debida Diligencia.",
  /** Titulo del aviso de la revision. */
  TITULO_NO_APTA: "Empresa NO APTA",
  /** Aviso de la revision y error del servidor al intentar revisar sin DD APTA. */
  NO_APTA: "La empresa no está APTA para contratar. Comunícate con el encargado de Debida Diligencia.",
  /** Chip de la tarjeta DD NO APTAS. */
  CHIP_NO_APTAS: "No aptas para contratar",
} as const;

/** Filtro por origen de la solicitud en la bandeja administrativa. */
export const SOLICITUDES_FILTRO_TIPO = {
  REGULAR: "regular",
  RESERVA_EMPRESA: "reserva_empresa",
  RESERVA_EMPRESA_AUSPICIO: "reserva_empresa_auspicio",
} as const;

export type SolicitudesFiltroTipo = (typeof SOLICITUDES_FILTRO_TIPO)[keyof typeof SOLICITUDES_FILTRO_TIPO];

export const SOLICITUDES_FILTRO_TIPO_LABELS: Record<SolicitudesFiltroTipo, string> = {
  [SOLICITUDES_FILTRO_TIPO.REGULAR]: "Alquiler regular",
  [SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA]: "Reserva administrativa",
  [SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO]: "Stands y auspicios",
};

/**
 * Bandejas de solicitudes: una vista independiente por tipo, con su ruta y su permiso. No se mezclan tipos.
 * Un tipo nuevo se agrega aqui (una entrada) y obtiene su propia bandeja.
 */
export const BANDEJAS_SOLICITUD: Record<
  SolicitudesFiltroTipo,
  { ruta: string; permiso: Permission; etiquetaMenu: string; titulo: string; descripcion: string }
> = {
  [SOLICITUDES_FILTRO_TIPO.REGULAR]: {
    ruta: "/dashboard/solicitudes",
    permiso: PERMISSIONS.SOLICITUDES_GESTION,
    etiquetaMenu: "Solicitudes de alquiler",
    titulo: "Solicitudes de alquiler",
    descripcion: "Revision de solicitudes de alquiler (Asociado y Legal).",
  },
  [SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA]: {
    ruta: "/dashboard/solicitudes-pi",
    permiso: PERMISSIONS.SOLICITUDES_PI,
    etiquetaMenu: "Solicitudes PI",
    titulo: "Solicitudes de pabellones internacionales",
    descripcion: "Revision de solicitudes de pabellones internacionales (Asociado y Legal).",
  },
  [SOLICITUDES_FILTRO_TIPO.RESERVA_EMPRESA_AUSPICIO]: {
    ruta: "/dashboard/solicitudes-auspicios",
    permiso: PERMISSIONS.SOLICITUDES_AUSPICIOS,
    etiquetaMenu: "Solicitudes Stands y auspicios",
    titulo: "Solicitudes de stands y auspicios",
    descripcion: "Revision de solicitudes de stands y auspicios (Asociado y Legal).",
  },
};

export type SolicitudesFiltroDd = (typeof SOLICITUDES_FILTRO_DD)[keyof typeof SOLICITUDES_FILTRO_DD];

export type SolicitudesFiltroSgc = (typeof SOLICITUDES_FILTRO_SGC)[keyof typeof SOLICITUDES_FILTRO_SGC];

/** Filtros de contrato de la bandeja de solicitudes. */
export const SOLICITUDES_FILTRO_CONTRATO = {
  SIN_GENERADO: "sin_generado",
  SIN_FIRMADO: "sin_firmado",
} as const;

export type SolicitudesFiltroContrato =
  (typeof SOLICITUDES_FILTRO_CONTRATO)[keyof typeof SOLICITUDES_FILTRO_CONTRATO];

export const SOLICITUDES_FILTRO_CONTRATO_LABELS: Record<SolicitudesFiltroContrato, string> = {
  [SOLICITUDES_FILTRO_CONTRATO.SIN_GENERADO]: "Sin contrato generado",
  [SOLICITUDES_FILTRO_CONTRATO.SIN_FIRMADO]: "Sin contrato firmado",
};

export const SOLICITUDES_FILTRO_SGC_LABELS: Record<SolicitudesFiltroSgc, string> = {
  [SOLICITUDES_FILTRO_SGC.CON]: "Con expediente SGC",
  [SOLICITUDES_FILTRO_SGC.SIN]: "Sin expediente SGC",
  [SOLICITUDES_FILTRO_SGC.OBSERVADO]: "Observado por SGC",
  [SOLICITUDES_FILTRO_SGC.RECHAZADO]: "Rechazado por SGC",
};

/** Orden de la bandeja de solicitudes. */
export const SOLICITUDES_ORDEN = {
  RECIENTES: "recientes",
  ANTIGUOS: "antiguos",
} as const;

export type SolicitudesOrden = (typeof SOLICITUDES_ORDEN)[keyof typeof SOLICITUDES_ORDEN];

export const SOLICITUDES_ORDEN_LABELS: Record<SolicitudesOrden, string> = {
  [SOLICITUDES_ORDEN.RECIENTES]: "Mas recientes primero",
  [SOLICITUDES_ORDEN.ANTIGUOS]: "Mas antiguas primero",
};

/** Limite de filas para exportar la bandeja filtrada (CSV/Excel). */
export const SOLICITUDES_EXPORT_MAX_FILAS = 2000;

/**
 * Codigo corto de una solicitud: primeros caracteres de su id, en mayusculas. Es el mismo
 * sufijo del codigo de expediente SGC (`STAND-622-E731B1A3`) y se busca en la bandeja.
 */
export const SOLICITUD_CODIGO_LONGITUD = 8;

export const ESTADOS_SOLICITUD_MAESTRA_ID: Record<string, number> = {
  [ESTADOS_SOLICITUD.PENDIENTE]: 1,
  [ESTADOS_SOLICITUD.EN_PROCESO]: 2,
  [ESTADOS_SOLICITUD.APROBADO]: 3,
  [ESTADOS_SOLICITUD.RECHAZADO]: 4,
  [ESTADOS_SOLICITUD.PENDIENTE_PAGO]: 5,
  [ESTADOS_SOLICITUD.PAGADO]: 6,
  [ESTADOS_SOLICITUD.OBSERVADO]: 7,
};

/* ================================================================
   Estados de revision (por area)
   ================================================================ */
export const ESTADOS_REVISION = {
  PENDIENTE: "pendiente",
  APROBADO: "aprobado",
  RECHAZADO: "rechazado",
  OBSERVADO: "observado",
} as const;

export type EstadoRevision = (typeof ESTADOS_REVISION)[keyof typeof ESTADOS_REVISION];

export const ESTADOS_REVISION_MAESTRA_ID: Record<string, number> = {
  [ESTADOS_REVISION.PENDIENTE]: 1,
  [ESTADOS_REVISION.APROBADO]: 2,
  [ESTADOS_REVISION.RECHAZADO]: 3,
};

/* ================================================================
   Estados de re-evaluacion
   ================================================================ */
export const ESTADOS_REEVALUACION = {
  PENDIENTE: "pendiente",
  APROBADO: "aprobado",
  RECHAZADO: "rechazado",
} as const;

export type EstadoReevaluacion = (typeof ESTADOS_REEVALUACION)[keyof typeof ESTADOS_REEVALUACION];

export const ESTADOS_REEVALUACION_MAESTRA_ID: Record<string, number> = {
  [ESTADOS_REEVALUACION.PENDIENTE]: 1,
  [ESTADOS_REEVALUACION.APROBADO]: 2,
  [ESTADOS_REEVALUACION.RECHAZADO]: 3,
};

/* ================================================================
   Estados de interoperabilidad (facturación)
   ================================================================ */
export const ESTADOS_INTEROP = {
  ENVIADO: "enviado",
  CONFIRMADO: "confirmado",
  ERROR: "error",
} as const;

export type EstadoInterop = (typeof ESTADOS_INTEROP)[keyof typeof ESTADOS_INTEROP];

/* ================================================================
   Monedas
   ================================================================ */
export const MONEDAS = {
  USD: "USD",
  PEN: "PEN",
  US_DOLAR: "US$",
  /** Simbolo de sol usado por la API externa de auspicios. */
  SOL: "S/",
} as const;

export type Moneda = (typeof MONEDAS)[keyof typeof MONEDAS];

/** Moneda del contrato de una solicitud (filtro de la bandeja y columna del Exportar). */
export const MONEDAS_SOLICITUD = { USD: MONEDAS.USD, PEN: MONEDAS.PEN } as const;
export type MonedaSolicitud = (typeof MONEDAS_SOLICITUD)[keyof typeof MONEDAS_SOLICITUD];
export const MONEDAS_SOLICITUD_LABELS: Record<MonedaSolicitud, string> = {
  [MONEDAS_SOLICITUD.USD]: "Dólares (US$)",
  [MONEDAS_SOLICITUD.PEN]: "Soles (S/)",
};

/* ================================================================
   Idiomas (español por defecto / inglés)
   ================================================================ */

/** Idiomas soportados por el sistema. */
export const IDIOMAS = {
  ES: "es",
  EN: "en",
} as const;

export type Idioma = (typeof IDIOMAS)[keyof typeof IDIOMAS];

/** Idioma por defecto del sistema (español). */
export const IDIOMA_DEFAULT: Idioma = IDIOMAS.ES;

export const IDIOMAS_DISPONIBLES: Idioma[] = [IDIOMAS.ES, IDIOMAS.EN];

export const IDIOMA_LABELS: Record<Idioma, string> = {
  [IDIOMAS.ES]: "Español",
  [IDIOMAS.EN]: "English",
};

/** Etiqueta corta del selector (ES / EN). */
export const IDIOMA_LABELS_CORTOS: Record<Idioma, string> = {
  [IDIOMAS.ES]: "ES",
  [IDIOMAS.EN]: "EN",
};

/** Cookie con la preferencia de idioma (público y usuarios; no httpOnly). */
export const IDIOMA_COOKIE = "iimp_idioma";

/** Cookie del Website Translator de Google (`/es/en` traduce, `/es/es` vuelve al original). */
export const GOOGTRANS_COOKIE = "googtrans";

/** Vigencia de la cookie de idioma (segundos): 1 año. */
export const IDIOMA_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

/** Clave de sessionStorage para sincronizar `googtrans` una sola vez por sesión. */
export const IDIOMA_SYNC_SESSION_KEY = "iimp_gt_idioma_sync";

/** Valor de la cookie googtrans para cada idioma (origen siempre español). */
export const GOOGTRANS_VALUES: Record<Idioma, string> = {
  [IDIOMAS.ES]: "/es/es",
  [IDIOMAS.EN]: "/es/en",
};

/** Locale para formateo de fechas y montos según idioma. */
export const IDIOMA_LOCALES: Record<Idioma, string> = {
  [IDIOMAS.ES]: "es-PE",
  [IDIOMAS.EN]: "en-US",
};

/**
 * Precios por tipo de stand (USD).
 *
 * Catalogo provisional mientras no exista una tarifa oficial por evento
 * (`tipo_stand.monto_base`). Es la unica fuente de precios para:
 *  - la sincronizacion/mockup y el plano (texto de `medidas`, formato "XXXX.XX US$"),
 *  - la resolucion del precio mostrado en las bandejas,
 *  - el `montoTotal` de la orden de pago (`marcarOrdenPago`).
 */
export const PRECIOS_STAND_POR_TIPO: Record<string, number> = {
  PREFERENCIAL: 3000,
  PREREFERENCIAL: 3000,
  ESTANDAR_01: 2000,
  ESTANDAR_02: 2500,
  ISLAS: 12000,
  ISLA: 12000,
  INSTITUCIONAL: 2000,
  ALAMEDA: 1500,
  ESTANDAR: 2000,
};
/** Precio por defecto cuando el tipo de stand no esta en el catalogo. */
export const PRECIO_STAND_DEFAULT = 2000;

/**
 * Modalidades de pago del contrato (Anexo 2): pago completo (100% a 30 dias) o
 * en cuotas (50% a 30 dias + 50% a los 45 dias del primero). Mismos valores que
 * `facturacion.modo_pago`.
 */
export const MODOS_PAGO = {
  COMPLETO: "completo",
  CUOTAS: "cuotas",
  /** Modalidad 3: tres cuotas fijas 40/30/30. */
  TRES_CUOTAS: "tres_cuotas",
  /** Modalidad 4: plan configurado libremente (legacy/administrado). */
  PERSONALIZADO: "personalizado",
} as const;

export type ModoPago = (typeof MODOS_PAGO)[keyof typeof MODOS_PAGO];

/** Cantidad de cuotas de las modalidades que ofrece el wizard. */
export const MODALIDADES_CUOTAS = {
  UNA: 1,
  DOS: 2,
  TRES: 3,
} as const;

export type ModalidadCuotas = (typeof MODALIDADES_CUOTAS)[keyof typeof MODALIDADES_CUOTAS];

/** Porcentajes fijos por modalidad del wizard. */
export const PORCENTAJES_POR_MODALIDAD: Record<ModalidadCuotas, readonly number[]> = {
  [MODALIDADES_CUOTAS.UNA]: [100],
  [MODALIDADES_CUOTAS.DOS]: [50, 50],
  [MODALIDADES_CUOTAS.TRES]: [40, 30, 30],
};

/**
 * Hitos del cronograma PERUMIN 38 (fechas ISO, hora Lima). Las cuotas nuevas se
 * asignan al primer cronograma cuyas fechas sean estrictamente posteriores a la reserva.
 */
export const HITOS_CUOTAS = {
  PRIMERA_2026: "2026-11-15",
  PRIMERA_2027: "2027-01-15",
  SEGUNDA_2026: "2027-02-15",
  SEGUNDA_2027: "2027-03-15",
  ULTIMA: "2027-06-15",
} as const;

/** Porcentaje de IGV aplicado a las facturas (18%). */
export const IGV_PORCENTAJE = 0.18;

/** Descuento comercial permitido sobre el neto (0% a 100%, paso de 0.01%). */
export const DESCUENTO_PORCENTAJE_MIN = 0;
export const DESCUENTO_PORCENTAJE_MAX = 100;
export const DESCUENTO_PORCENTAJE_PASO = 0.01;

/** Tipos de descuento persistidos en el snapshot del plan. */
export const TIPOS_DESCUENTO = {
  PORCENTAJE: "porcentaje",
  MONTO: "monto",
  POR_STAND: "por_stand",
} as const;

export type TipoDescuento = (typeof TIPOS_DESCUENTO)[keyof typeof TIPOS_DESCUENTO];
export type TipoDescuentoGlobal = Exclude<TipoDescuento, typeof TIPOS_DESCUENTO.POR_STAND>;

/** Modos de captura del descuento en la reserva administrativa. */
export const MODOS_DESCUENTO = {
  GRUPAL: "grupal",
  POR_STAND: "por_stand",
} as const;

export type ModoDescuento = (typeof MODOS_DESCUENTO)[keyof typeof MODOS_DESCUENTO];

/** Maximo de cuotas del plan contractual (1..3). */
export const MAX_CUOTAS_PAGO = 3;

/** Maximo de cuotas para un cronograma personalizado por empresa (limite del IIMP). */
export const MAX_CUOTAS_PERSONALIZADAS = 9;

/** Maximo de representantes legales adicionales por empresa. */
export const MAX_REPRESENTANTES_ADICIONALES = 5;


/** Tolerancia al validar que los porcentajes de las cuotas suman 100%. */
export const CUOTAS_SUMA_TOLERANCIA = 0.01;

/** Tolerancia al comparar porcentajes configurados contra los enviados. */
export const CUOTAS_PORCENTAJE_TOLERANCIA = 0.0001;

/** Paso permitido del porcentaje de una cuota (hasta 2 decimales). */
export const CUOTAS_PORCENTAJE_PASO = 0.01;

/** Decimales del porcentaje de una cuota (paso `CUOTAS_PORCENTAJE_PASO`), en todos los tipos de solicitud. */
export const CUOTAS_PORCENTAJE_DECIMALES_ESTANDAR = 2;

/**
 * Como se fijan las cuotas del plan. `porcentaje`: el porcentaje manda y el monto sale del total (la ultima cuota
 * absorbe el redondeo). `monto` (stands y auspicios): manda el monto sin IGV de cada cuota; el monto con IGV es ese
 * neto mas su IGV (la ultima cuota absorbe el redondeo del IGV) y el porcentaje, con 2 decimales, es solo informativo.
 * En pabellones se fija desde "Editar cuotas" con el monto CON IGV de cada cuota, que queda exacto.
 */
export const MODOS_CUOTAS = {
  PORCENTAJE: "porcentaje",
  MONTO: "monto",
} as const;

export type ModoCuotas = (typeof MODOS_CUOTAS)[keyof typeof MODOS_CUOTAS];

/** Etiquetas del selector "Cuotas por" (stands y auspicios: alta y "Editar reserva"). */
export const MODOS_CUOTAS_LABELS: Record<ModoCuotas, string> = {
  [MODOS_CUOTAS.PORCENTAJE]: "Porcentaje",
  [MODOS_CUOTAS.MONTO]: "Monto exacto",
};

/** Ayuda de cada modo del selector "Cuotas por". */
export const MODOS_CUOTAS_AYUDA: Record<ModoCuotas, string> = {
  [MODOS_CUOTAS.PORCENTAJE]: "Indica el porcentaje de cada cuota; el monto sale del total.",
  [MODOS_CUOTAS.MONTO]:
    "Escribe el monto sin IGV de cada cuota (p. ej. el que pide el cliente); el IGV y el porcentaje se calculan. La última cuota recibe lo que falta.",
};

/** Monto minimo (USD) que debe tener cada cuota; si el redondeo da 0 se rechaza. */
export const CUOTA_MONTO_MINIMO = 0.01;

/** Regla de fechas: la cuota N vence como maximo N meses despues de la solicitud de reserva. */
export const CUOTAS_MESES_MAX_POR_CUOTA = 1;

/** Minimo de dias que debe distanciar cada cuota de la anterior (orden estricto). */
export const CUOTAS_DIAS_MIN_ENTRE = 1;

/** Tope absoluto del cronograma de cuotas (fecha ISO yyyy-mm-dd). */
export const CUOTAS_FECHA_MAXIMA = "2027-07-15";

/**
 * Acuerdo PERUMIN 38 (correo de Finanzas del 17-12-2026): las solicitudes hasta esta fecha (inclusive, hora Lima)
 * pueden ir en 2 cuotas; desde el dia siguiente solo en 1 cuota.
 */
export const CUOTAS_FECHA_LIMITE_DOS_CUOTAS = "2027-05-15";

/**
 * Plazo (dias calendario desde la solicitud) de la primera cuota cuando ya no queda un hito fijo del cronograma.
 * 2 cuotas: cuota 1 a este plazo y cuota 2 en `CUOTAS_FECHA_MAXIMA`; 1 cuota: este plazo, sin pasar el tope.
 */
export const CUOTAS_DIAS_PLAZO_RELATIVO = 30;

/** Maximo de bytes para la foto de una persona en servicio-persona (5 MB). */
export const FOTO_PERSONA_MAX_BYTES = 5 * 1024 * 1024;

/** Maximo de cuotas por reserva que acepta el API del IIMP. */
export const MAX_CUOTAS_IIMP = 9;

/** Minimo configurable de stands por solicitud de reserva. */
export const MAX_STANDS_RESERVA_MIN = 1;

/** Valor por defecto del maximo de stands por solicitud de reserva. */
export const MAX_STANDS_RESERVA_DEFAULT = 2;

/** Tope configurable de stands por solicitud de reserva. */
export const MAX_STANDS_RESERVA_LIMITE = 50;

/** Maximo de correos y telefonos de contacto de facturacion configurables. */
export const MAX_CONTACTOS_FACTURACION = 5;

/** Dias de anticipacion para marcar la siguiente cuota pendiente en Mis documentos. */
export const DIAS_ANTICIPACION_CUOTA = 15;

/** Ventana de habilitacion para solicitar la factura: 30 dias antes de la fecha de la cuota. */
export const DIAS_HABILITACION_SOLICITUD_FACTURA = 30;

/** Maximo de correos internos que reciben avisos de nuevas solicitudes. */
export const MAX_RECEPTORES_NOTIFICACIONES_SOLICITUDES = 5;

/** Maximo de stands por operacion de reserva que acepta el API del IIMP (ampliado de 50 por pabellones de 80 stands). */
export const MAX_STANDS_IIMP = 100;

/** Porcentaje total (entero) que deben sumar las cuotas enviadas al IIMP. */
export const CUOTAS_PORCENTAJE_TOTAL = 100;

/** Prefijo del `NumeroSolicitud` (PK de la solicitud en la web) que viaja al IIMP. */
export const IIMP_NUMERO_SOLICITUD_PREFIJO = "CTRS-";

/** Longitud maxima de `NumeroSolicitud` que acepta el API del IIMP. */
export const IIMP_NUMERO_SOLICITUD_MAX = 30;

/** Tipos de archivo de la cuenta corriente del IIMP (doc API-RESERVA-STAND-INTEGRACION.md v4, seccion 8). */
export const TIPOS_ARCHIVO_IIMP = {
  OC: "OC",
  HES: "HES",
  DETRACCION: "DETRACCION",
  DIFERENCIA: "DIFERENCIA",
  /** Constancia del pago total (v4): sin cuota = total de la cuenta; con cuota = total de esa cuota. */
  PAGO_TOTAL: "PAGO_TOTAL",
  /** Valorizacion / cotizacion del servicio (v5): cuota opcional (sin cuota = de toda la cuenta). */
  VALORIZACION_COTIZACION: "VALORIZACION_COTIZACION",
  /** Otros requisitos que pida el IIMP (v6, 05-11-2026): varios links; cuota opcional. */
  OTROS_REQUISITOS: "OTROS_REQUISITOS",
} as const;

export type TipoArchivoIImp = (typeof TIPOS_ARCHIVO_IIMP)[keyof typeof TIPOS_ARCHIVO_IIMP];

/** Tipos de archivo que exigen numero de cuota (pagos de detraccion y de diferencia). */
export const TIPOS_ARCHIVO_IIMP_CON_CUOTA: TipoArchivoIImp[] = [TIPOS_ARCHIVO_IIMP.DETRACCION, TIPOS_ARCHIVO_IIMP.DIFERENCIA];

/** Maximo de archivos por llamada al API de archivos del IIMP. */
export const MAX_ARCHIVOS_IIMP_POR_LLAMADA = 20;

/** Longitud maxima del link de un archivo de cuenta corriente (API del IIMP). */
export const MAX_LINK_ARCHIVO_IIMP = 2048;

/** Longitud maxima del nombre de un archivo de cuenta corriente (API del IIMP). */
export const MAX_NOMBRE_ARCHIVO_IIMP = 150;

/** Maximo de stands por operacion de pre-reserva/liberacion en lote. */
export const MAX_PRE_RESERVA_LOTE = 500;

/** Maximo de stands por reserva administrativa (pabellones internacionales). */
export const MAX_RESERVA_ADMIN_STANDS = 80;

/** Tipos de solicitud con flujo propio. El flujo regular no persiste tipo. */
/** Variable de entorno: activa el envio al SIE del tipo de cambio pactado y del detalle de solicitudes internas. */
export const ENV_RESERVA_IIMP_CAMPOS_EXTENDIDOS = "RESERVA_IIMP_CAMPOS_EXTENDIDOS";

export const TIPOS_SOLICITUD = {
  RESERVA_EMPRESA: "reserva_empresa",
  /** Reserva administrativa de stands y/o auspicios con contrato propio. */
  RESERVA_EMPRESA_AUSPICIO: "reserva_empresa_auspicio",
} as const;

export type TipoSolicitud = (typeof TIPOS_SOLICITUD)[keyof typeof TIPOS_SOLICITUD];

/**
 * Vistas de Facturacion: cada una declara el tipo de solicitud que muestra y NO se mezclan.
 * Un tipo de solicitud nuevo se agrega aqui (una entrada) y obtiene su propia pagina.
 */
export const VISTAS_FACTURACION = {
  /** Alquiler regular (solicitud.tipo vacio): /dashboard/facturacion. */
  REGULAR: "regular",
  /** Pabellones internacionales (reserva_empresa): /dashboard/facturacion-pi. */
  PABELLONES_INTERNACIONALES: "pabellones_internacionales",
  /** Reservas administrativas con stands y/o auspicios: /dashboard/facturacion-auspicios. */
  AUSPICIOS: "auspicios",
} as const;

export type VistaFacturacion = (typeof VISTAS_FACTURACION)[keyof typeof VISTAS_FACTURACION];

/** Tipo de solicitud (solicitud.tipo) que muestra cada vista de Facturacion; null = flujo regular. */
export const VISTA_FACTURACION_TIPO: Record<VistaFacturacion, TipoSolicitud | null> = {
  [VISTAS_FACTURACION.REGULAR]: null,
  [VISTAS_FACTURACION.PABELLONES_INTERNACIONALES]: TIPOS_SOLICITUD.RESERVA_EMPRESA,
  [VISTAS_FACTURACION.AUSPICIOS]: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO,
};

export const VISTAS_FACTURACION_LABELS: Record<VistaFacturacion, string> = {
  [VISTAS_FACTURACION.REGULAR]: "Facturación",
  [VISTAS_FACTURACION.PABELLONES_INTERNACIONALES]: "Facturación PI",
  [VISTAS_FACTURACION.AUSPICIOS]: "Facturación Auspicios",
};

/**
 * Facturacion anticipada de una solicitud de alquiler regular: pasa a Facturacion antes de que el SGC
 * apruebe el contrato (dos lineas, como pabellones internacionales). La revision legal sigue en el SGC;
 * las cuotas se facturan en el SIE sin esperar su aprobacion.
 */
export const MAX_FACTURACION_ANTICIPADA_LOTE = 50;

/** Motivos por los que una solicitud no puede pasar a Facturacion de forma anticipada. */
export const MOTIVOS_FACTURACION_ANTICIPADA = {
  DADA_DE_BAJA: "dada_de_baja",
  NO_REGULAR: "no_regular",
  YA_EN_FACTURACION: "ya_en_facturacion",
  RECHAZADA: "rechazada",
  SIN_SGC: "sin_sgc",
  SGC_APROBADO: "sgc_aprobado",
  DD_NO_APTA: "dd_no_apta",
} as const;

export type MotivoFacturacionAnticipada =
  (typeof MOTIVOS_FACTURACION_ANTICIPADA)[keyof typeof MOTIVOS_FACTURACION_ANTICIPADA];

export const MOTIVOS_FACTURACION_ANTICIPADA_MENSAJES: Record<MotivoFacturacionAnticipada, string> = {
  [MOTIVOS_FACTURACION_ANTICIPADA.DADA_DE_BAJA]: "La solicitud está dada de baja.",
  [MOTIVOS_FACTURACION_ANTICIPADA.NO_REGULAR]: "Solo las solicitudes de alquiler regular pasan a Facturación de forma anticipada.",
  [MOTIVOS_FACTURACION_ANTICIPADA.YA_EN_FACTURACION]: "La solicitud ya está en Facturación.",
  [MOTIVOS_FACTURACION_ANTICIPADA.RECHAZADA]: "La solicitud está rechazada.",
  [MOTIVOS_FACTURACION_ANTICIPADA.SIN_SGC]: "La revisión legal no está delegada al SGC: usa \"Generar orden de pago\".",
  [MOTIVOS_FACTURACION_ANTICIPADA.SGC_APROBADO]: "El SGC ya aprobó el contrato: la orden de pago se genera sola o con \"Generar orden de pago\".",
  [MOTIVOS_FACTURACION_ANTICIPADA.DD_NO_APTA]: SOLICITUDES_DD_MENSAJES.NO_APTA,
};

export const FACTURACION_ANTICIPADA_TEXTOS = {
  /** Boton del modal de revision y accion de la bandeja. */
  ACCION: "Pasar a Facturación",
  /** Accion masiva de la bandeja. */
  ACCION_LOTE: "Pasar seleccionadas a Facturación",
  /** Confirmacion de la accion. */
  CONFIRMAR_TITULO: "Pasar a Facturación (anticipada)",
  CONFIRMAR_DESCRIPCION:
    "La solicitud entra a Facturación con su plan de cuotas mientras sigue su revisión (Asociado y SGC). Sus cuotas ya se podrán facturar en el SIE. ¿Continuar?",
  /** Marca de la bandeja y de Facturacion mientras el SGC no aprueba. */
  PENDIENTE_LEGAL: "Pendiente aprobación legal (SGC)",
  /** Marca de la bandeja cuando ya entro a Facturacion de forma anticipada. */
  EN_FACTURACION: "En Facturación (anticipada)",
  /** Nota del modal de revision cuando la solicitud ya esta en Facturacion de forma anticipada. */
  NOTA_EN_FACTURACION: "sus cuotas se facturan en el SIE mientras el SGC termina la revisión del contrato.",
  /** Error no previsto al pasar una solicitud del lote. */
  ERROR: "No se pudo pasar la solicitud a Facturación.",
} as const;

/** Textos de la baja de una facturacion (bandeja de Facturacion, historial y respuesta de la API). */
export const BAJA_FACTURACION_TEXTOS = {
  TITULO: "Dar de baja",
  DESCRIPCION:
    "El registro será dado de baja. Si es un stand regular sin pagos, vouchers ni facturas, la solicitud deja de figurar en Facturación y vuelve a su etapa de revisión en Solicitudes (podrá pasar otra vez con Facturación anticipada o Generar orden de pago). Esta acción no se puede deshacer.",
  CONFIRMAR: "Dar de baja",
  /** Historial y aviso cuando solo se da de baja el registro. */
  DADA_DE_BAJA: "Registro dado de baja",
  /** Historial y aviso cuando la solicitud tambien deja de figurar en Facturacion. */
  SOLICITUD_LIBERADA: "Registro dado de baja. La solicitud ya no figura en Facturación y vuelve a Solicitudes",
  ERROR: "No se pudo dar de baja el registro.",
} as const;

/** Estado del contrato firmado vigente de una solicitud (contrato del sistema vs firma del cliente). */
export const ESTADOS_FIRMA_CONTRATO = {
  SIN_CONTRATO: "sin_contrato",
  SIN_FIRMA: "sin_firma",
  FIRMA_DESACTUALIZADA: "firma_desactualizada",
  VIGENTE: "vigente",
} as const;

export type EstadoFirmaContrato = (typeof ESTADOS_FIRMA_CONTRATO)[keyof typeof ESTADOS_FIRMA_CONTRATO];

/** Maximo de auspicios por solicitud administrativa. */
export const MAX_AUSPICIOS_SOLICITUD = 20;
/** Importe neto maximo por auspicio (cabe en DECIMAL(12,2)). */
export const AUSPICIO_IMPORTE_MAX = 9_999_999_999;

/**
 * Estado del envio de un auspicio de la solicitud al servicio externo (KBServicios).
 * El catalogo de auspicios es externo: localmente solo se guarda la referencia.
 */
export const ESTADOS_AUSPICIO_KBS = {
  PENDIENTE: "pendiente",
  ENVIADO: "enviado",
  ERROR: "error",
} as const;

export type EstadoAuspicioKbs = (typeof ESTADOS_AUSPICIO_KBS)[keyof typeof ESTADOS_AUSPICIO_KBS];

/**
 * Plantilla de contrato de una solicitud. Se persiste en `solicitud.tipo_contrato`
 * y toda generacion/regeneracion del contrato la respeta. Sin valor persistido se
 * deduce del tipo de solicitud (ver `resolverTipoContrato`).
 */
export const TIPOS_CONTRATO = {
  /** Contrato del flujo estandar (portal del cliente). */
  ESTANDAR: "estandar",
  /** Contrato del Operador Internacional (flujo de /dashboard/reservar-empresa). */
  OPERADOR_INTERNACIONAL: "operador_internacional",
  /** Contrato de stands y/o auspicios (flujo de /dashboard/solicitud-auspicios). */
  OPERADOR_AUSPICIOS: "operador_auspicios",
} as const;

export type TipoContrato = (typeof TIPOS_CONTRATO)[keyof typeof TIPOS_CONTRATO];

export const TIPOS_CONTRATO_VALORES = Object.values(TIPOS_CONTRATO) as [TipoContrato, ...TipoContrato[]];

export const TIPOS_CONTRATO_LABELS: Record<TipoContrato, string> = {
  [TIPOS_CONTRATO.ESTANDAR]: "Contrato estándar",
  [TIPOS_CONTRATO.OPERADOR_INTERNACIONAL]: "Contrato Operador Internacional",
  [TIPOS_CONTRATO.OPERADOR_AUSPICIOS]: "Contrato de stands y auspicios",
};

/**
 * Titular del contrato de una solicitud (`solicitud.contrato_titular`; NULL = FACTURACION).
 * Por defecto el contrato sale a nombre de la empresa de facturacion. En casos especiales
 * (la empresa solicitante paga por medio de otra) el admin elige la empresa de la cuenta:
 * el contrato sale a su nombre (datos de Perfil > Empresa y representante) y la empresa de
 * facturacion figura solo como tercero pagador. La factura sigue saliendo a la de facturacion.
 */
export const CONTRATO_TITULARES = {
  FACTURACION: "facturacion",
  SOLICITANTE: "solicitante",
} as const;

export type ContratoTitular = (typeof CONTRATO_TITULARES)[keyof typeof CONTRATO_TITULARES];

export const CONTRATO_TITULARES_VALORES = Object.values(CONTRATO_TITULARES) as [ContratoTitular, ...ContratoTitular[]];

export const CONTRATO_TITULAR_LABELS: Record<ContratoTitular, string> = {
  [CONTRATO_TITULARES.FACTURACION]: "Empresa de facturación (por defecto)",
  [CONTRATO_TITULARES.SOLICITANTE]: "Empresa solicitante (cuenta)",
};

/** Por que no se puede cambiar el titular del contrato de una solicitud. */
export const MOTIVOS_CONTRATO_TITULAR = {
  DADA_DE_BAJA: "dada_de_baja",
  PLANTILLA_NO_ESTANDAR: "plantilla_no_estandar",
  SIN_DATOS_FACTURACION: "sin_datos_facturacion",
  SIN_EMPRESA_CUENTA: "sin_empresa_cuenta",
  MISMA_EMPRESA: "misma_empresa",
  CONTRATO_FIRMADO: "contrato_firmado",
  CONTRATO_EN_SGC: "contrato_en_sgc",
} as const;

export type MotivoContratoTitular = (typeof MOTIVOS_CONTRATO_TITULAR)[keyof typeof MOTIVOS_CONTRATO_TITULAR];

export const MOTIVOS_CONTRATO_TITULAR_MENSAJES: Record<MotivoContratoTitular, string> = {
  [MOTIVOS_CONTRATO_TITULAR.DADA_DE_BAJA]: "La solicitud está dada de baja.",
  [MOTIVOS_CONTRATO_TITULAR.PLANTILLA_NO_ESTANDAR]: "Solo aplica al contrato estándar de alquiler de stands.",
  [MOTIVOS_CONTRATO_TITULAR.SIN_DATOS_FACTURACION]: "La solicitud no tiene datos de facturación.",
  [MOTIVOS_CONTRATO_TITULAR.SIN_EMPRESA_CUENTA]: "La cuenta del cliente no tiene una empresa vinculada.",
  [MOTIVOS_CONTRATO_TITULAR.MISMA_EMPRESA]: "La empresa solicitante y la de facturación son la misma (mismo RUC).",
  [MOTIVOS_CONTRATO_TITULAR.CONTRATO_FIRMADO]:
    "El cliente ya firmó el contrato vigente. Observa la firma antes de cambiar el titular: deberá firmar de nuevo.",
  [MOTIVOS_CONTRATO_TITULAR.CONTRATO_EN_SGC]: "El contrato ya se envió al SGC; solo se puede cambiar si el SGC lo observa o rechaza.",
};

/** Datos de la empresa solicitante que el contrato necesita (Perfil > Empresa y representante). */
export const CAMPOS_EMPRESA_TITULAR_LABELS = {
  razonSocial: "Razón social",
  ruc: "RUC",
  direccionFiscal: "Dirección fiscal",
  representanteLegalNombre: "Representante legal",
  representanteLegalDni: "Documento del representante legal",
} as const;

export type CampoEmpresaTitular = keyof typeof CAMPOS_EMPRESA_TITULAR_LABELS;

export const CONTRATO_TITULAR_TEXTOS = {
  TITULO: "Titular del contrato",
  DESCRIPCION:
    "Por defecto el contrato sale a nombre de la empresa de facturación. En casos especiales puede salir a nombre de la empresa solicitante; la de facturación figura solo como pagador y recibe las facturas.",
  PAGADOR: "Paga y recibe las facturas",
  ACCION: "Aplicar y regenerar contrato",
  CONFIRMAR_TITULO: "Cambiar el titular del contrato",
  CONFIRMAR_DESCRIPCION:
    "Se regenerará el contrato con el nuevo titular y quedará como la versión vigente del administrador. ¿Continuar?",
  FALTAN_DATOS:
    "Faltan datos de la empresa solicitante. El cliente los completa en Perfil > Empresa y representante:",
  EXITO: "Titular actualizado y contrato regenerado.",
  ERROR: "No se pudo cambiar el titular del contrato.",
  CARGANDO: "Cargando el titular del contrato...",
  ERROR_CARGA: "No se pudo cargar el titular del contrato.",
} as const;

/**
 * Pabellones internacionales: que hace cada empresa de la solicitud. Por defecto es la misma. La empresa no tiene
 * cuenta en el portal, asi que el administrador elige quien firma y quien factura, y corrige sus datos.
 */
export const ROLES_EMPRESA_CONTRATO = {
  CONTRATO: "contrato",
  FACTURACION: "facturacion",
} as const;

export type RolEmpresaContrato = (typeof ROLES_EMPRESA_CONTRATO)[keyof typeof ROLES_EMPRESA_CONTRATO];

export const ROLES_EMPRESA_CONTRATO_VALORES = Object.values(ROLES_EMPRESA_CONTRATO) as [RolEmpresaContrato, ...RolEmpresaContrato[]];

export const ROLES_EMPRESA_CONTRATO_LABELS: Record<RolEmpresaContrato, string> = {
  [ROLES_EMPRESA_CONTRATO.CONTRATO]: "Empresa del contrato",
  [ROLES_EMPRESA_CONTRATO.FACTURACION]: "Empresa que factura",
};

/** Nombre de cada dato de las empresas de la solicitud (formulario y resumen). */
export const EMPRESAS_CONTRATO_CAMPOS_LABELS = {
  razonSocial: "Razón social",
  pais: "País",
  direccionFiscal: "Dirección fiscal",
  telefono: "Teléfono",
  correo: "Correo",
  representanteNombre: "Representante legal",
  representanteTipoDocumento: "Tipo de documento",
  representanteDocumento: "Número de documento",
  partidaElectronica: "Partida electrónica",
  pagosNombre: "Responsable de pagos",
  pagosTelefono: "Teléfono del responsable",
} as const;

export const EMPRESAS_CONTRATO_CORREO_LABELS: Record<RolEmpresaContrato, string> = {
  [ROLES_EMPRESA_CONTRATO.CONTRATO]: "Correo de contacto",
  [ROLES_EMPRESA_CONTRATO.FACTURACION]: "Correo de facturación",
};

/** Por que no se puede cambiar una de las empresas de la solicitud (o corregir sus datos). */
export const MOTIVOS_EMPRESAS_CONTRATO = {
  NO_ES_PABELLON: "no_es_pabellon",
  DADA_DE_BAJA: "dada_de_baja",
  CONTRATO_FIRMADO: "contrato_firmado",
  REGISTRADA_EN_SIE: "registrada_en_sie",
  COMPROBANTE_CARGADO: "comprobante_cargado",
  SIN_FICHA: "sin_ficha",
} as const;

export type MotivoEmpresasContrato = (typeof MOTIVOS_EMPRESAS_CONTRATO)[keyof typeof MOTIVOS_EMPRESAS_CONTRATO];

export const MOTIVOS_EMPRESAS_CONTRATO_MENSAJES: Record<MotivoEmpresasContrato, string> = {
  [MOTIVOS_EMPRESAS_CONTRATO.NO_ES_PABELLON]: "Solo aplica a las solicitudes de pabellones internacionales.",
  [MOTIVOS_EMPRESAS_CONTRATO.DADA_DE_BAJA]: "La solicitud está dada de baja.",
  [MOTIVOS_EMPRESAS_CONTRATO.CONTRATO_FIRMADO]:
    "El contrato ya está firmado. Para cambiar de empresa, primero observa la firma: se deberá firmar de nuevo.",
  [MOTIVOS_EMPRESAS_CONTRATO.REGISTRADA_EN_SIE]:
    "La factura ya se envió al SIE: la empresa que factura ya no se puede cambiar desde aquí.",
  [MOTIVOS_EMPRESAS_CONTRATO.COMPROBANTE_CARGADO]:
    "Una cuota ya tiene su comprobante: la empresa que factura ya no se puede cambiar.",
  [MOTIVOS_EMPRESAS_CONTRATO.SIN_FICHA]:
    "La empresa no está registrada en Empresas. Regístrala o elige otra con Cambiar.",
};

/** Busqueda de la empresa que firma o factura desde Facturacion PI. */
export const EMPRESAS_CONTRATO_BUSQUEDA = { MIN: 3, MAX: 100, RESULTADOS: 10 } as const;

export const EMPRESAS_CONTRATO_TEXTOS = {
  TITULO: "Empresas de la solicitud",
  /** Pestana del detalle de Facturacion PI. */
  PESTANA_FACTURACION: "Contrato y factura",
  DESCRIPCION:
    "Por defecto, una misma empresa firma el contrato y recibe la factura. Si son dos empresas, usa Cambiar en la que corresponda.",
  MISMA_AYUDA: "Hoy es la misma empresa del contrato. Si factura otra, usa Cambiar.",
  MISMA: "La misma empresa",
  DISTINTAS: "Empresas distintas",
  AYUDA_CONTRATO: "Firma el contrato como Operador.",
  AYUDA_FACTURACION: "Paga y recibe el comprobante.",
  CAMBIAR: "Cambiar",
  MODIFICAR: "Modificar datos",
  FALTAN_DATOS: "Faltan datos:",
  SIN_EMPRESA: "Sin empresa registrada",
  FIRMADO_MODIFICAR: "El contrato firmado no cambia: los datos nuevos se usan en la facturación.",
  SIE_MODIFICAR: "La factura ya enviada al SIE no cambia: los datos nuevos se usan en los siguientes envíos.",
  ELEGIR_DESCRIPCION: "Busca entre las empresas registradas en el sistema. Si es nueva, primero debe registrarse en Empresas.",
  ELEGIR_ACTUAL: "Hoy:",
  ELEGIR_NUEVA: "Empresa nueva",
  ELEGIR_IGUAL: "Es la misma empresa que ya tiene la solicitud.",
  CONFIRMAR_ACCION: "Cambiar y generar contrato",
  CANCELAR: "Cancelar",
  CONFIRMAR_CONTRATO:
    "El contrato saldrá a nombre de esta empresa y la solicitud quedará con su correo de contacto. Se generará un contrato nuevo para firmar.",
  CONFIRMAR_FACTURACION:
    "La factura saldrá a nombre de esta empresa. Se generará un contrato nuevo para firmar.",
  EXITO_CAMBIO: "Empresa cambiada y contrato generado.",
  EXITO_DATOS: "Datos actualizados en la solicitud.",
  EXITO_FICHA: "Datos guardados. Ahora confirma el cambio de empresa.",
  EXITO_DATOS_CONTRATO: "Datos actualizados y contrato generado.",
  ERROR: "No se pudo actualizar la solicitud.",
  ERROR_DATOS: "La empresa se guardó, pero la solicitud no se actualizó:",
  ERROR_EMPRESA: "No se pudo abrir la empresa.",
  SIN_PERMISO: "No tienes permiso para cambiar las empresas de la solicitud.",
  EDITAR_TITULO_CONTRATO: "Datos para el contrato",
  EDITAR_TITULO_FACTURACION: "Datos para la factura",
  EDITAR_DOCUMENTO: "El documento no se cambia aquí. Si es otra empresa, cierra y usa Cambiar.",
  EDITAR_COMPARTIDOS: "Es la misma empresa que firma y factura: la razón social y la dirección cambian en las dos.",
  EDITAR_FICHA: "También se guarda en la ficha de la empresa.",
  EDITAR_BOLETA: "La boleta sale a nombre del representante legal.",
  EDITAR_EN_SOLICITUD: "Hoy en la solicitud:",
  EDITAR_CORREO_FACTURA: "A este correo llega la factura.",
  ELEGIR_DATOS: "Datos que se usarán",
  ELEGIR_FALTA: "Falta",
  ELEGIR_COMPLETAR: "Completa lo que falta con Modificar datos antes de cambiar.",
  OBLIGATORIO: "Completa este dato",
  CORREO_INVALIDO: "Correo inválido",
  GUARDAR: "Guardar datos",
  CARGANDO: "Cargando las empresas...",
  PROCESANDO: "Un momento, por favor...",
  ERROR_CARGA: "No se pudieron cargar las empresas de la solicitud.",
} as const;

/**
 * Motivos por los que el Asociado NO puede cargar el contrato firmado (cliente / cliente + Gerencia) en una
 * solicitud regular: al aprobar el Asociado se crea el expediente y se envia al SGC, asi que la carga solo
 * existe antes de esa aprobacion y mientras la solicitud no este en el SGC.
 */
export const MOTIVOS_CARGA_FIRMA_ASOCIADO = {
  DADA_DE_BAJA: "dada_de_baja",
  RECHAZADA: "rechazada",
  APROBADA_ASOCIADO: "aprobada_asociado",
  EN_SGC: "en_sgc",
  SIN_CONTRATO: "sin_contrato",
} as const;

export type MotivoCargaFirmaAsociado = (typeof MOTIVOS_CARGA_FIRMA_ASOCIADO)[keyof typeof MOTIVOS_CARGA_FIRMA_ASOCIADO];

export const MOTIVOS_CARGA_FIRMA_ASOCIADO_MENSAJES: Record<MotivoCargaFirmaAsociado, string> = {
  [MOTIVOS_CARGA_FIRMA_ASOCIADO.DADA_DE_BAJA]: "La solicitud está dada de baja.",
  [MOTIVOS_CARGA_FIRMA_ASOCIADO.RECHAZADA]: "La solicitud está rechazada.",
  [MOTIVOS_CARGA_FIRMA_ASOCIADO.APROBADA_ASOCIADO]:
    "La solicitud ya fue aprobada por el Asociado y pasó al SGC: el contrato firmado se gestiona en el SGC.",
  [MOTIVOS_CARGA_FIRMA_ASOCIADO.EN_SGC]:
    "La solicitud ya está en el SGC (expediente creado o vinculado): el contrato firmado se gestiona en el SGC.",
  [MOTIVOS_CARGA_FIRMA_ASOCIADO.SIN_CONTRATO]:
    "La solicitud aún no tiene el contrato del administrador generado.",
};

/** Textos de la carga del contrato firmado por el Asociado (solicitudes regulares). */
export const CARGA_FIRMA_ASOCIADO_TEXTOS = {
  DESCRIPCION_REGULAR:
    "Si el cliente entregó el contrato firmado en PDF, puedes registrarlo aquí en su nombre. Quedará auditado con tu usuario. Solo cliente: sigue la revisión del Asociado y luego el SGC. Cliente + Gerencia: queda aprobado por el Asociado y el SGC sin enviarse al SGC y pasa a Facturación.",
  DD_NO_APTA_AMBOS:
    "La Debida Diligencia de la empresa no está APTA: no se puede registrar el contrato firmado por el cliente y Gerencia (aprobaría la solicitud sin la DD).",
} as const;

/**
 * Motivos por los que el Asociado NO puede adjuntar documentos adicionales a una solicitud regular. El SGC solo
 * recibe archivos en borrador, devuelto o rechazado: mientras Legal revisa responde 409 y el archivo no viajaria.
 */
export const MOTIVOS_CARGA_ANEXO_ASOCIADO = {
  DADA_DE_BAJA: "dada_de_baja",
  RECHAZADA: "rechazada",
  EN_REVISION_LEGAL: "en_revision_legal",
  APROBADA_LEGAL: "aprobada_legal",
} as const;

export type MotivoCargaAnexoAsociado = (typeof MOTIVOS_CARGA_ANEXO_ASOCIADO)[keyof typeof MOTIVOS_CARGA_ANEXO_ASOCIADO];

export const MOTIVOS_CARGA_ANEXO_ASOCIADO_MENSAJES: Record<MotivoCargaAnexoAsociado, string> = {
  [MOTIVOS_CARGA_ANEXO_ASOCIADO.DADA_DE_BAJA]: "La solicitud está dada de baja: no admite más documentos.",
  [MOTIVOS_CARGA_ANEXO_ASOCIADO.RECHAZADA]: "La solicitud está rechazada: no admite más documentos.",
  [MOTIVOS_CARGA_ANEXO_ASOCIADO.EN_REVISION_LEGAL]:
    "Legal está revisando el expediente en el SGC. Podrás adjuntar más documentos si lo devuelve.",
  [MOTIVOS_CARGA_ANEXO_ASOCIADO.APROBADA_LEGAL]: "Legal ya aprobó el expediente en el SGC: no admite más documentos.",
};

/** Textos de los documentos adicionales que adjunta el Asociado. */
export const ANEXO_ASOCIADO_TEXTOS = {
  TITULO: "Documentos anexos",
  VACIO: "Aún no hay documentos anexos.",
  ACCION_VACIO: "Adjuntar documento anexo",
  ACCION: "Adjuntar más documentos",
  AYUDA_ADMINISTRATIVA: "Documentos del cliente que se enviarán al SGC junto con el contrato.",
  AYUDA_ASOCIADO: "Se envían al SGC junto con el contrato cuando el Asociado aprueba.",
  AYUDA_POR_ENVIAR: "Después de adjuntar, envíalos con el botón de envío al SGC de esta sección.",
  AYUDA_DEVUELTO: "Se envían en el próximo reenvío. Si Legal pidió un documento puntual, solo se envía ese.",
  /** Aprobada con el contrato firmado por cliente y Gerencia: no hay envio al SGC. */
  AYUDA_APROBADA_SIN_SGC:
    "El contrato firmado por cliente y Gerencia no pasa por el SGC: el documento queda en la solicitud y el cliente lo ve como Subido por el IIMP.",
  SUBIDO_POR_IIMP: "Subido por el IIMP",
  QUITAR: "Quitar",
  QUITAR_TITULO: "Quitar documento",
  QUITAR_DESCRIPCION: "El documento dejará de verse en la solicitud y no se enviará al SGC. Quedará registrado quién lo quitó.",
  QUITADO: "Documento quitado",
  SOLO_ADICIONALES: "Esta carga solo admite documentos adicionales; la Ficha RUC, la Vigencia de Poder y el DNI los sube el cliente.",
  NO_QUITAR_CLIENTE: "Este documento lo subió el IIMP: no puedes eliminarlo.",
  FUERA_DE_VENTANA_QUITAR:
    "Solo se puede quitar antes de que el Asociado apruebe la solicitud, o si Legal la aprobó con el contrato firmado por cliente y Gerencia.",
} as const;

/** Anexos del cliente (Ficha RUC, Vigencia de Poder, DNI) en Mis reservas y su reflejo en Revisar. */
export const ANEXOS_CLIENTE_TEXTOS = {
  ACCION: "Subir / reemplazar documentos",
  VACIO_CLIENTE: "Aún no tienes documentos adjuntos en esta solicitud.",
  TE_FALTA: "Te falta subir:",
  AYUDA_VERSION: "Si reemplazas un documento, la versión anterior queda en el historial.",
  ELIMINAR_TITULO: "Eliminar documento",
  ELIMINAR_DESCRIPCION: "El documento dejará de verse en tu solicitud. Esta acción no se puede deshacer.",
  ELIMINAR_REQUERIDO:
    "Es un documento obligatorio: después de eliminarlo, sube la nueva versión con «Subir / reemplazar documentos» para que tu solicitud siga en revisión.",
  REENVIO_FALTAN_OBLIGATORIOS: "Antes de reenviar, sube los documentos obligatorios que faltan:",
  OBSERVACION_FALTAN_OBLIGATORIOS: "Faltan documentos obligatorios (Vigencia de Poder y DNI). Súbelos y reenvía tu solicitud.",
  REVISAR_VACIO: "El cliente aún no adjuntó documentos.",
  REVISAR_FALTAN: "Faltan documentos del cliente:",
} as const;

/** Largo maximo del nombre de un documento de la solicitud (columna `solicitud_documento.nombre`). */
export const DOCUMENTO_SOLICITUD_NOMBRE_MAX_CARACTERES = 200;

/**
 * Motivos por los que una solicitud regular NO se puede cerrar en el SGC con el contrato firmado (finalizacion forzada,
 * guia del SGC §12). Son las reglas propias; ademas el SGC informa en `forcedFinalization` si el expediente lo admite.
 */
export const MOTIVOS_NO_CIERRE_SGC = {
  NO_REGULAR: "no_regular",
  DADA_DE_BAJA: "dada_de_baja",
  RECHAZADA_ASOCIADO: "rechazada_asociado",
  SIN_EXPEDIENTE: "sin_expediente",
  YA_APROBADA: "ya_aprobada",
} as const;

export type MotivoNoCierreSgc = (typeof MOTIVOS_NO_CIERRE_SGC)[keyof typeof MOTIVOS_NO_CIERRE_SGC];

export const MOTIVOS_NO_CIERRE_SGC_MENSAJES: Record<MotivoNoCierreSgc, string> = {
  [MOTIVOS_NO_CIERRE_SGC.NO_REGULAR]: "Solo las solicitudes regulares se cierran en el SGC con el contrato firmado.",
  [MOTIVOS_NO_CIERRE_SGC.DADA_DE_BAJA]: "La solicitud está dada de baja.",
  [MOTIVOS_NO_CIERRE_SGC.RECHAZADA_ASOCIADO]: "La solicitud fue rechazada por el Asociado.",
  [MOTIVOS_NO_CIERRE_SGC.SIN_EXPEDIENTE]:
    "La solicitud no tiene expediente en el SGC: carga el contrato firmado en la revisión del Asociado.",
  [MOTIVOS_NO_CIERRE_SGC.YA_APROBADA]: "El expediente ya está aprobado o cerrado.",
};

/** Intento de cierre del expediente en el SGC con el contrato firmado (`sgc_cierre_forzado.estado`). */
export const ESTADOS_CIERRE_SGC = {
  PENDIENTE: "pendiente",
  CERRADO: "cerrado",
  ERROR: "error",
} as const;

export type EstadoCierreSgc = (typeof ESTADOS_CIERRE_SGC)[keyof typeof ESTADOS_CIERRE_SGC];

/** Textos del cierre del expediente del SGC con el contrato firmado. */
export const CIERRE_SGC_TEXTOS = {
  ACCION: "Cerrar con contrato firmado",
  TITULO: "Cerrar el expediente del SGC",
  DESCRIPCION:
    "Sube el contrato ya firmado por el cliente y por Gerencia. El expediente se cierra en el SGC y la solicitud pasa a Facturación.",
  AYUDA: "¿El contrato ya se firmó fuera del sistema? Ciérralo aquí sin esperar la revisión del SGC.",
  SIN_DESHACER: "No se puede deshacer. El SGC no revisa las firmas del PDF: confirma que sea el contrato correcto y esté completo.",
  CORREOS:
    "El SGC enviará por correo la copia final al cliente y avisará a Legal y a Gerencia que ya no requiere su revisión.",
  CUOTAS:
    "Compara el monto y las cuotas con el PDF: Facturación cobra según este cronograma. Si no coinciden, corrígelas después en Facturación, con adenda.",
  FALTAN_FIRMAS: "El contrato debe estar firmado por el cliente y por Gerencia.",
  DD_NO_APTA: "La Debida Diligencia de la empresa no está APTA: no se puede cerrar el expediente con el contrato firmado.",
  COMENTARIO_ASOCIADO: "Contrato firmado por el cliente y por Gerencia; el expediente se cerró en el SGC.",
  EXITO: "Expediente cerrado en el SGC. La solicitud pasó a Facturación.",
  SIN_CONFIRMAR:
    "No se pudo confirmar si el SGC cerró el expediente. Vuelve a abrir la solicitud para ver su estado antes de intentarlo otra vez.",
  FALTA_COMPLETAR:
    "El SGC cerró el expediente, pero faltó actualizar la solicitud. Se completará al volver a abrirla.",
  YA_CERRADO: "El expediente ya estaba cerrado en el SGC. Se actualizó la solicitud.",
  CERRADO_SIN_REVISION: "Cerrado con el contrato firmado: no requirió la revisión de Legal ni la aprobación de Gerencia en el SGC.",
  OTRO_ARCHIVO: "El expediente ya se cerró en el SGC con otro archivo.",
  SIN_CONTRATO:
    "El expediente no tiene contrato en el SGC y la solicitud tampoco tiene uno para cargar. Genera el contrato de la solicitud y vuelve a intentarlo.",
  NO_DISPONIBLE: "El SGC no permite cerrar este expediente.",
  SGC_NO_RESPONDE: "El SGC no respondió. No se cambió nada: inténtalo de nuevo.",
  PDF_RECHAZADO: "El SGC rechazó el archivo. Revisa que el PDF se abra correctamente y vuelve a subirlo.",
  PDF_INVALIDO: "El archivo no es un PDF válido.",
  PDF_ILEGIBLE: "No se pudo leer el archivo subido. Vuelve a subirlo.",
  PDF_DE_OTRA_SOLICITUD: "Este contrato firmado ya fue adjuntado a otra solicitud. Sube el contrato de esta solicitud.",
} as const;

/** Primeros bytes de todo PDF. */
export const FIRMA_PDF = "%PDF-";

/** Ruta interna de los archivos subidos con `/api/upload` (unico origen admitido del contrato firmado). */
export const UPLOADS_URL_PREFIX = "/uploads/";

/** Largo maximo del nombre de un documento de la solicitud (`solicitud_documento.nombre`). */
export const MAX_NOMBRE_DOCUMENTO = 200;

/**
 * Motivos por los que el personal no puede cambiar las cuotas de una solicitud (regular o pabellon) desde Solicitudes. Misma
 * ventana que la carga del contrato firmado: antes de que apruebe el Asociado y fuera del SGC. Con la solicitud ya
 * en Facturacion, las cuotas se cambian alli (con adenda).
 */
export const MOTIVOS_EDICION_CUOTAS_SOLICITUD = {
  NO_REGULAR: "no_regular",
  DADA_DE_BAJA: MOTIVOS_CARGA_FIRMA_ASOCIADO.DADA_DE_BAJA,
  RECHAZADA: MOTIVOS_CARGA_FIRMA_ASOCIADO.RECHAZADA,
  EN_FACTURACION: "en_facturacion",
  APROBADA_ASOCIADO: MOTIVOS_CARGA_FIRMA_ASOCIADO.APROBADA_ASOCIADO,
  EN_SGC: MOTIVOS_CARGA_FIRMA_ASOCIADO.EN_SGC,
  SIN_CRONOGRAMA: "sin_cronograma",
} as const;

export type MotivoEdicionCuotasSolicitud =
  (typeof MOTIVOS_EDICION_CUOTAS_SOLICITUD)[keyof typeof MOTIVOS_EDICION_CUOTAS_SOLICITUD];

export const MOTIVOS_EDICION_CUOTAS_SOLICITUD_MENSAJES: Record<MotivoEdicionCuotasSolicitud, string> = {
  [MOTIVOS_EDICION_CUOTAS_SOLICITUD.NO_REGULAR]:
    "Las cuotas de las reservas administrativas se cambian con «Editar reserva».",
  [MOTIVOS_EDICION_CUOTAS_SOLICITUD.DADA_DE_BAJA]: "La solicitud está dada de baja.",
  [MOTIVOS_EDICION_CUOTAS_SOLICITUD.RECHAZADA]: "La solicitud está rechazada.",
  [MOTIVOS_EDICION_CUOTAS_SOLICITUD.EN_FACTURACION]:
    "La solicitud ya tiene movimientos en Facturación (factura solicitada o emitida, pago, voucher o registro en el SIE): sus cuotas ya no se cambian desde Solicitudes.",
  [MOTIVOS_EDICION_CUOTAS_SOLICITUD.APROBADA_ASOCIADO]:
    "La solicitud ya fue aprobada por el Asociado: sus cuotas ya no se cambian desde Solicitudes.",
  [MOTIVOS_EDICION_CUOTAS_SOLICITUD.EN_SGC]:
    "La solicitud ya está en el SGC con este cronograma: sus cuotas ya no se cambian desde Solicitudes.",
  [MOTIVOS_EDICION_CUOTAS_SOLICITUD.SIN_CRONOGRAMA]: "La solicitud no tiene un cronograma de cuotas guardado.",
};

/** Origen (metadata del historial de Facturacion) de un cambio de cuotas hecho desde la bandeja de Solicitudes. */
export const ORIGEN_EDICION_CUOTAS_SOLICITUDES = "solicitudes";

/** Textos del editor de cuotas de la bandeja de Solicitudes. */
export const EDICION_CUOTAS_SOLICITUD_TEXTOS = {
  ACCION: "Editar cuotas",
  DESCRIPCION:
    "Cambia fechas y montos de las cuotas. El total no cambia y la solicitud sigue en su mismo estado.",
  FACTURACION:
    "La solicitud ya está en Facturación, sin facturas ni pagos: el cronograma nuevo también reemplaza las cuotas de Facturación y las que el cliente ve en Mis pagos.",
  FACTURACION_ACTUALIZADA: "También se actualizaron las cuotas de Facturación.",
  SIN_CONTRATO: "La solicitud aún no tiene contrato: solo se guardará el cronograma nuevo.",
  REGENERA: "Al guardar se genera un contrato nuevo con estas cuotas; el anterior queda en el historial de documentos.",
  FIRMA_ANTERIOR:
    "El contrato ya está firmado. Al guardar, esa firma deja de valer (queda en el historial) y se necesita una nueva: el cliente firma en Mis solicitudes o el Asociado sube el contrato firmado en Revisar.",
  CONTRATO_SUBIDO:
    "El contrato actual se subió como archivo. Se reemplazará por el generado desde la plantilla: los cambios hechos a mano en ese archivo no se conservan.",
  ESPERAR_FIRMA: "Espera la nueva firma antes de aprobar la solicitud.",
  SIE_SOLO_ENTEROS:
    "Estos montos no son un porcentaje entero del total. Antes de «Solicitar factura», confirma que el SIE ya acepta montos exactos en pabellones: si no los acepta, rechazará la solicitud y, tras ese intento, las cuotas ya no se podrán cambiar aquí.",
} as const;

/** Pabellon con cuotas por monto exacto en un ambiente que no envia los importes de cada cuota al SIE. */
export const SIE_CUOTAS_POR_MONTO_NO_ADMITIDAS =
  "Las cuotas de esta solicitud son montos exactos y este ambiente no envía los importes de cada cuota al SIE. Facturación debe registrar esta factura a mano.";

/** Estados de la solicitud de factura programada (solicitudes internas). */
export const ESTADOS_FACTURACION_PROGRAMADA = {
  PENDIENTE: "pendiente",
  PROCESANDO: "procesando",
  EJECUTADA: "ejecutada",
  ERROR: "error",
  CANCELADA: "cancelada",
} as const;

export type EstadoFacturacionProgramada =
  (typeof ESTADOS_FACTURACION_PROGRAMADA)[keyof typeof ESTADOS_FACTURACION_PROGRAMADA];

/** Facturas programadas que aun pueden ejecutarse (el cron reintenta las que fallaron). */
export const ESTADOS_FACTURACION_PROGRAMADA_ACTIVOS: readonly EstadoFacturacionProgramada[] = [
  ESTADOS_FACTURACION_PROGRAMADA.PENDIENTE,
  ESTADOS_FACTURACION_PROGRAMADA.PROCESANDO,
  ESTADOS_FACTURACION_PROGRAMADA.ERROR,
];

/** Minutos en `procesando` tras los que una tarea programada se considera atascada y vuelve a `pendiente`. */
export const MINUTOS_FACTURACION_PROGRAMADA_ATASCADA = 15;

/** Tope de tareas programadas que el cron ejecuta por corrida. */
export const MAX_FACTURACION_PROGRAMADA_POR_CORRIDA = 20;

/**
 * Catalogo canonico de tipos de stand para la imagen referencial (RF-08).
 * `key` = clave normalizada que se persiste en `tipo_stand_imagen`; `alias` agrupa
 * variantes del API externo ("ISLA" → ISLAS, "PREREFERENCIAL" → PREFERENCIAL).
 */
export const TIPOS_STAND_CATALOGO: { key: string; label: string; alias: string[] }[] = [
  { key: "PREFERENCIAL", label: "Preferencial", alias: ["PREREFERENCIAL"] },
  { key: "ESTANDAR_01", label: "Estandar", alias: ["ESTANDAR"] },
  { key: "ESTANDAR_02", label: "Estandar 02", alias: [] },
  { key: "ISLAS", label: "Isla", alias: ["ISLA"] },
  { key: "INSTITUCIONAL", label: "Institucional", alias: [] },
  { key: "ALAMEDA", label: "Alameda", alias: [] },
];

/* ================================================================
   Solicitudes de cuenta de exhibidor
   ================================================================ */
export const ESTADOS_SOLICITUD_CUENTA = {
  PENDIENTE: "pendiente",
  APROBADA: "aprobada",
  RECHAZADA: "rechazada",
} as const;

export type EstadoSolicitudCuenta = (typeof ESTADOS_SOLICITUD_CUENTA)[keyof typeof ESTADOS_SOLICITUD_CUENTA];

/* ================================================================
   Empresas (backoffice / Portal del Cliente)
   ================================================================ */

/** Estado de una empresa registrada por el backoffice. */
export const ESTADOS_EMPRESA = {
  ACTIVA: "activa",
  INACTIVA: "inactiva",
} as const;

export type EstadoEmpresa = (typeof ESTADOS_EMPRESA)[keyof typeof ESTADOS_EMPRESA];

/** Estado de acceso de un usuario (user_role.flg_activo). */
export const ESTADOS_ACCESO_USUARIO = {
  ACTIVO: true,
  DESHABILITADO: false,
} as const;

/** Estado de una cuenta dentro de la desactivacion masiva de usuarios (previsualizacion o resultado). */
export const ESTADOS_DESACTIVACION_LOTE = {
  DESACTIVADO: "desactivado",
  POR_DESACTIVAR: "por_desactivar",
  YA_DESACTIVADO: "ya_desactivado",
  OMITIDO: "omitido",
} as const;

export type EstadoDesactivacionLote = (typeof ESTADOS_DESACTIVACION_LOTE)[keyof typeof ESTADOS_DESACTIVACION_LOTE];

/** Estado de una cuenta dentro de la habilitacion masiva (programar su activacion). */
export const ESTADOS_ACTIVACION_LOTE = {
  PROGRAMADO: "programado",
  POR_PROGRAMAR: "por_programar",
  YA_ACTIVA: "ya_activa",
  OMITIDO: "omitido",
} as const;

export type EstadoActivacionLote = (typeof ESTADOS_ACTIVACION_LOTE)[keyof typeof ESTADOS_ACTIVACION_LOTE];

/** Motivos por los que una cuenta se omite en la desactivacion masiva. */
export const MOTIVOS_OMISION_DESACTIVACION = {
  ADMIN: "Cuenta admin (no se desactiva en lote)",
  PROPIA: "Es tu propia cuenta",
} as const;

/** Maximo de filas por lote al desactivar usuarios (una linea = correo del login o RUC de la empresa). */
export const USUARIOS_LOTE_MAX_FILAS = 200;

/** Filtro de la bandeja de Usuarios por vinculo con empresa (omitido = todos). */
export const FILTROS_USUARIO_EMPRESA = {
  PORTAL: "portal",
  SIN_EMPRESA: "sin-empresa",
} as const;

export type FiltroUsuarioEmpresa = (typeof FILTROS_USUARIO_EMPRESA)[keyof typeof FILTROS_USUARIO_EMPRESA];

/* ================================================================
   Debida Diligencia (DD)
   Modulo con reglas propias: vigencia de 6 meses, formulario de 4
   pasos, revision de Logistica, revision reputacional de
   Comunicaciones y panel/matriz del modulo. Los permisos `dd:*`
   mantienen el modulo separado del resto del sistema.
   ================================================================ */

/** Vigencia de una debida diligencia aprobada (meses). */
export const DD_VIGENCIA_MESES = 6;

/** Declaracion jurada de veracidad y compromiso de actualizacion. */
export const DD_DECLARACION_COMPROMISO =
  `Declaro que la información es veraz y me comprometo a actualizarla. ` +
  `La debida diligencia tiene una vigencia de ${DD_VIGENCIA_MESES} meses desde su aprobación; ` +
  `su fecha de cese será la fecha de vencimiento registrada.`;

/** Dias de anticipacion para marcar una debida diligencia "por vencer". */
export const DD_DIAS_POR_VENCER = 30;

/** Maximo de registros por pagina en las bandejas del modulo. */
export const DD_PER_PAGE_MAX = 100;

/** Registros por pagina por defecto en las bandejas del modulo. */
export const DD_PER_PAGE_DEFAULT = 10;

/** Cantidad de bytes en un megabyte (para limites de archivos). */
export const BYTES_POR_MB = 1024 * 1024;

/** Prefijo y digitos del codigo visible del expediente (DD-AAAA-NNNN). */
export const DD_CODIGO_PREFIJO = "DD";
export const DD_CODIGO_DIGITOS = 4;

/** Maximo de beneficiarios finales declarables. */
export const DD_MAX_BENEFICIARIOS = 20;

/** Maximo de observaciones por revision. */
export const DD_MAX_OBSERVACIONES = 20;

/** Porcentaje maximo de participacion de un beneficiario. */
export const DD_PORCENTAJE_MAX = 100;

/** País de constitución por defecto en el formulario. */
export const DD_PAIS_DEFAULT = "Perú";

/** Valor del filtro "todas" en las bandejas del modulo. */
export const DD_FILTRO_TODAS = "todas";

/** Valor del filtro de DD aprobadas cuya fecha de cese ya pasó. */
export const DD_FILTRO_VENCIDA = "vencida";
/** DD aprobadas y vigentes a las que les falta la declaracion de vigencia. */
export const DD_FILTRO_REQUIERE_DECLARACION_VIGENCIA = "requiere_declaracion_vigencia";
/**
 * Bandeja de Legal: expedientes en revision legal mas los que Legal observo y
 * esperan la subsanacion del cliente (seguimiento).
 */
export const DD_FILTRO_LEGAL_SEGUIMIENTO = "legal_seguimiento";
/** Valor del selector de evento para consultar todos los eventos. */
export const DD_EVENTO_TODOS = "todos";
export const DD_EVENTO_TODOS_LABEL = "Todos los eventos";

/** Filtros de empresas con más de un expediente DD en el evento. */
export const DD_MULTIPLES_FILTRO = {
  CON: "con_multiples",
} as const;

/** Usuario tecnico que registra la migracion masiva. */
export const DD_IMPORTACION_REVISOR = "importacion_masiva";
export const DD_IMPORTACION_REVISOR_LABEL = "Importación masiva";

/** Filtros de presencia de documentos en la bandeja. */
export const DD_DOCUMENTOS_FILTRO = {
  CON: "con",
  SIN: "sin",
} as const;

/** Filtros de presencia de solicitudes de alquiler en la bandeja. */
export const DD_SOLICITUDES_FILTRO = {
  CON: "con",
  SIN: "sin",
} as const;

/** Ordenamiento de la bandeja de Debida Diligencia. */
export const DD_BANDEJA_ORDEN = {
  SOLICITUDES: "solicitudes",
  ACTUALIZADOS: "actualizados",
  CREADOS: "creados",
} as const;

export const DD_BANDEJA_ORDEN_LABELS: Record<string, string> = {
  [DD_BANDEJA_ORDEN.SOLICITUDES]: "Más solicitudes",
  [DD_BANDEJA_ORDEN.ACTUALIZADOS]: "Últimos actualizados",
  [DD_BANDEJA_ORDEN.CREADOS]: "Últimos creados",
};

/** Filtro de reputacion pendiente (casos por revisar o en analisis). */
export const DD_REPUTACION_FILTRO_PENDIENTE = "pendiente";

/** Filtros de asignacion de la bandeja. */
export const DD_ASIGNACION_FILTRO = {
  IMPORTACION: DD_IMPORTACION_REVISOR,
  SIN_ASIGNAR: "sin_asignar",
  REVISOR: "revisor",
} as const;

/** Valor del filtro calculado de vigencias proximas a vencer. */
export const DD_FILTRO_POR_VENCER = "por_vencer";

/** Rutas propias del modulo Debida Diligencia. */
export const DD_RUTAS = {
  BASE: "/dashboard/debida-diligencia",
  MIS_DILIGENCIAS: "/dashboard/mis-debidas-diligencias",
  FORMULARIO: "/dashboard/debida-diligencia/formulario",
  REGULARIZAR_VIGENCIA: "/dashboard/debida-diligencia/declaracion-vigencia",
  BANDEJA: "/dashboard/debida-diligencia/bandeja",
  LEGAL: "/dashboard/debida-diligencia/legal",
  REPUTACION: "/dashboard/debida-diligencia/reputacion",
  MATRIZ: "/dashboard/debida-diligencia/matriz",
  REPOSITORIO: "/dashboard/debida-diligencia/repositorio",
  INFORMES: "/dashboard/debida-diligencia/informes",
  CONFIGURACION: "/dashboard/debida-diligencia/configuracion",
} as const;

/** Prefijo de las APIs del modulo de Debida Diligencia. */
export const DD_API_BASE = "/api/debida-diligencia";

/* ================================================================
   Sesion terminada en el cliente (internalApi)
   ================================================================ */
export const SESION_EXPIRADA = {
  /** Status con el que una API responde sin sesion valida. */
  STATUS: 401,
  /** Pantalla de inicio de sesion y parametro de regreso (mismos que usa el proxy). */
  RUTA_LOGIN: "/auth/login",
  PARAM_RETURN_TO: "returnTo",
  /** Pantallas donde nunca se redirige (evita ciclos en login, recuperar, etc.). */
  PREFIJO_RUTAS_AUTH: "/auth/",
  /** APIs cuyo 401 manda al login (las demas conservan su manejo actual). */
  APIS_AL_LOGIN: [DD_API_BASE],
  MENSAJE: "Tu sesión terminó. Inicia sesión nuevamente.",
} as const;

/** Etiqueta para empresas sin expediente de debida diligencia. */
export const DD_ESTADO_SIN_INICIAR_LABEL = "Sin iniciar";
export const DD_ESTADO_SIN_INICIAR_EVENTO_LABEL = "Sin iniciar en este evento";

/** Valor del filtro de empresas sin expediente. */
export const DD_FILTRO_SIN_INICIAR = "sin_iniciar";

/** Maximo de empresas por pagina en la matriz/exportacion del panel. */
export const DD_MATRIZ_PER_PAGE_MAX = 500;

/** Maximo de expedientes que SIG deriva a Comunicaciones en una sola accion (un solo aviso). */
export const DD_DERIVACION_COMUNICACIONES_MAX_EXPEDIENTES = 200;

/** Mensajes de validacion reutilizados por frontend y backend. */
export const DD_MENSAJES = {
  /** Regla «Exigir evidencia por campo aplicable» (Configuración DD); se completa con los criterios. */
  MATRIZ_EVIDENCIA_REQUERIDA: "Sube al menos una evidencia en estos criterios (regla «Exigir evidencia por campo aplicable»):",
  /** Regla «Exigir observación en criterios con hallazgo»: se completa con los criterios. */
  MATRIZ_OBSERVACION_CRITERIO_REQUERIDA: "Registra la observación en estos criterios con hallazgo:",
  /** Resultado SIG OBSERVADO: la observacion de SIG del vinculo es obligatoria. */
  MATRIZ_OBSERVACION_SIG_REQUERIDA: "Con resultado OBSERVADO, registra la observación de SIG del vínculo.",
  /** Conclusion SIG que no corresponde al resultado elegido. */
  MATRIZ_CONCLUSION_SIG_NO_CORRESPONDE: "La conclusión SIG no corresponde al resultado seleccionado.",
  /** Aviso en el editor del vinculo bajo la observacion de un criterio con hallazgo. */
  MATRIZ_HALLAZGO_SIN_OBSERVACION: "Criterio con hallazgo: registra su observación antes de «Guardar evaluación».",
  EDICION_DOCUMENTACION_RECIBIDA:
    "Recibimos tu documentación y está pendiente de revisión. No se puede modificar mientras se revisa.",
  EDICION_EN_REVISION: "El expediente está en revisión. Espera el resultado antes de modificarlo.",
  EDICION_EN_LEGAL: "El expediente está en revisión legal. Espera el resultado antes de modificarlo.",
  DOCUMENTACION_RECIBIDA_AUTOMATICA:
    "\"Documentación recibida\" se asigna sola cuando el cliente envía; no se registra a mano.",
  REVISION_NO_INICIADA:
    "Documentación recibida: SIG aún no inició la revisión. Puedes registrar EN REVISIÓN o DOCUMENTACIÓN OBSERVADA; las demás conclusiones se habilitan cuando la revisión esté en curso.",
  /** Bandeja DD (decision de Logistica) con la DD en Documentacion recibida. */
  REVISION_NO_INICIADA_DECISION:
    "Documentación recibida: SIG aún no inició la revisión. Puedes registrar DOCUMENTACIÓN OBSERVADA; para APTO o derivar a Legal primero inicia la revisión en la matriz.",
  LEGAL_OBSERVADA_ESPERA_CLIENTE:
    "Legal indicó que requiere DD reforzada y espera la respuesta del cliente; no puede derivarse a Legal hasta que el cliente responda.",
  /** DOCUMENTACIÓN OBSERVADA exige que la empresa pueda ingresar al sistema para ver y subsanar. */
  OBSERVAR_SIN_CUENTA_CLIENTE:
    "La empresa no tiene una cuenta activa para ingresar al sistema: no se puede registrar DOCUMENTACIÓN OBSERVADA porque el cliente no podría ver ni subsanar las observaciones. Crea o activa su cuenta antes de observar.",
  /** APTO de la DD (fila de la empresa) mientras Legal no devuelve el expediente a Logistica. */
  APTO_LEGAL_PENDIENTE:
    "Legal aún no cierra su revisión de esta DD (en revisión legal, pendiente de Gerencia o esperando la respuesta del cliente a Requiere DD reforzada). El APTO se registra cuando Legal devuelva el expediente a Logística.",
  /** APTO de la DD en un estado del expediente que no admite aprobacion. */
  APTO_ESTADO_NO_PERMITIDO: "El expediente no admite APTO en su estado actual.",
  /** Derivacion a Comunicaciones sin vinculos elegidos. */
  DERIVACION_SIN_VINCULOS: "Selecciona al menos un vínculo",
  /** Derivacion a Comunicaciones con mas expedientes de los permitidos en una sola accion. */
  DERIVACION_DEMASIADOS_EXPEDIENTES: `Selecciona como máximo ${DD_DERIVACION_COMUNICACIONES_MAX_EXPEDIENTES} expedientes por derivación a Comunicaciones.`,
  /** El cliente responde a "Requiere DD reforzada": su comentario es obligatorio. */
  LEGAL_RESPUESTA_OBLIGATORIA: "Escribe tu respuesta a Legal antes de enviar.",
  /** Decision de Legal no disponible en la etapa actual del expediente. */
  LEGAL_DECISION_NO_DISPONIBLE: "Esta decisión no está disponible para el expediente en su etapa actual.",
  /** Expediente Observado por Legal: solo se registra la decision de Gerencia. */
  LEGAL_PENDIENTE_GERENCIA:
    "El expediente está Observado por Legal: registra la decisión de Gerencia (Conforme o NO APTO).",
  /** La decision de Gerencia solo aplica a expedientes Observados por Legal. */
  LEGAL_GERENCIA_NO_CORRESPONDE: "La decisión de Gerencia solo aplica a expedientes Observados por Legal.",
  CIERRE_SIN_RESPUESTA:
    "Cierre por falta de respuesta de la empresa: la debida diligencia ya no puede usarse; la empresa debe presentar una nueva.",
  CIERRE_PLAZO_VENCIDO:
    "Cierre automático: venció el plazo para subsanar las observaciones; la debida diligencia queda NO APTO.",
  CONSENT_DATOS: "Debe aceptar el tratamiento de datos personales y derechos ARCO.",
  CONSENT_VERIFICACION: "Debe aceptar la debida diligencia reforzada.",
  DECLARACION_VERACIDAD: "Debe aceptar la declaración jurada de veracidad.",
  DECLARACION_JURADA_OBLIGATORIA:
    "Debe cargar la declaración jurada de compromiso de actualización de información.",
  DECLARACION_VIGENCIA_OBLIGATORIA:
    "Debe cargar la declaración jurada de vigencia de información.",
  ACTIVIDAD_OTRO: "Indique cuál es la actividad económica.",
  DOCUMENTOS_OBLIGATORIOS: "Cargue los cuatro documentos obligatorios.",
  NO_APTO_BLOQUEA_EMPRESA:
    "La empresa está bloqueada: uno de sus vínculos quedó NO APTO en la matriz de Debida Diligencia.",
} as const;

export const DD_ESTADOS = {
  BORRADOR: "borrador",
  PENDIENTE: "pendiente",
  /** El cliente envio la DD; SIG aun no inicia la revision. Solo se llega desde el primer envio.
   * Codigo corto: la columna estado (y la del historial) es VarChar(20). */
  DOCUMENTACION_RECIBIDA: "doc_recibida",
  EN_REVISION: "en_revision",
  EN_LEGAL: "en_legal",
  OBSERVADA: "observada",
  APROBADA: "aprobada",
  RECHAZADA: "rechazada",
} as const;

/** Estados agrupados en el filtro/card "Pendientes". */
/** Cierre automatico de expedientes Observados con el plazo de subsanacion vencido (cron diario). */
export const DD_CIERRE_AUTOMATICO = {
  /** Actor que queda en el expediente y el historial. */
  ACTOR: "sistema:cierre-automatico",
  /** Expedientes por corrida (el resto se cierra en la siguiente). */
  LOTE_MAX: 200,
  /** Dias de la semana habiles (getUTCDay): lunes a viernes. No considera feriados. */
  DIAS_HABILES: [1, 2, 3, 4, 5],
} as const;

export const DD_CONFIG_VIGENCIAS = [
  { meses: 3, label: "3 meses" },
  { meses: 6, label: "6 meses" },
  { meses: 12, label: "1 año" },
] as const;

export const DD_ESTADOS_PENDIENTES = [
  DD_ESTADOS.BORRADOR,
  DD_ESTADOS.PENDIENTE,
] as const;

/** Origen de un registro de Debida Diligencia. */
export const DD_ORIGENES = {
  FLUJO_REGULAR: "flujo_regular",
  IMPORTADO: "importado",
} as const;

export type DdOrigen = (typeof DD_ORIGENES)[keyof typeof DD_ORIGENES];

export const DD_ORIGEN_LABELS: Record<string, string> = {
  [DD_ORIGENES.FLUJO_REGULAR]: "Portal",
  [DD_ORIGENES.IMPORTADO]: "Carga masiva",
};

export type DdEstado = (typeof DD_ESTADOS)[keyof typeof DD_ESTADOS];

export const DD_ESTADO_LABELS: Record<string, string> = {
  [DD_ESTADOS.BORRADOR]: "Borrador",
  [DD_ESTADOS.PENDIENTE]: "Pendiente",
  [DD_ESTADOS.DOCUMENTACION_RECIBIDA]: "Documentación recibida",
  [DD_ESTADOS.EN_REVISION]: "En revisión",
  [DD_ESTADOS.EN_LEGAL]: "En revisión legal",
  [DD_ESTADOS.OBSERVADA]: "Observada",
  [DD_ESTADOS.APROBADA]: "APTO",
  [DD_ESTADOS.RECHAZADA]: "NO APTO",
};

/** Resultado de la evaluacion de debida diligencia (correo institucional). */
export const DD_RESULTADOS = {
  APTO: "apto",
  APTO_CON_OBSERVACIONES: "apto_con_observaciones",
  NO_APTO: "no_apto",
  PENDIENTE: "pendiente",
} as const;

export type DdResultado = (typeof DD_RESULTADOS)[keyof typeof DD_RESULTADOS];

/**
 * Estado de la declaracion jurada de vigencia en el registro externo de DD.
 * 
`null` en datos legacy significa "sin informacion" y no bloquea por si solo.
 */
export const DD_DECLARACION_VIGENCIA_ESTADOS = {
  NO_CORRESPONDE: "no_corresponde",
  NO_ENVIO: "no_envio",
  PENDIENTE: "pendiente",
  CARGADO: "cargado",
  OBSERVADO: "observado",
  APROBADO: "aprobado",
} as const;

export type DdDeclaracionVigenciaEstado =
  (typeof DD_DECLARACION_VIGENCIA_ESTADOS)[keyof typeof DD_DECLARACION_VIGENCIA_ESTADOS];

/**
 * Decision de Legal sobre un expediente derivado. Los valores no cambian (datos y flujo
 * existentes): lo que ve el usuario es el titulo de DD_ACCION_LEGAL_LABELS.
 */
export const DD_ACCIONES_LEGAL = {
  /** "No requiere DD reforzada": vuelve a Logistica (Compliance ACEPTADO). */
  APROBAR: "aprobar",
  /** "Observado": queda en Legal hasta la decision de Gerencia (Conforme o NO APTO). */
  RECHAZAR: "rechazar",
  /** "Requiere DD reforzada": el cliente responde con un comentario y documentos, sin plazo. */
  OBSERVAR: "observar",
  /** "Conforme": tras la respuesta del cliente o por decision de Gerencia. Equivale a APROBAR. */
  CONFORME: "conforme",
} as const;

export type DdAccionLegal = (typeof DD_ACCIONES_LEGAL)[keyof typeof DD_ACCIONES_LEGAL];

/** Titulo visible de cada decision de Legal. */
export const DD_ACCION_LEGAL_LABELS: Record<DdAccionLegal, string> = {
  [DD_ACCIONES_LEGAL.APROBAR]: "No requiere DD reforzada",
  [DD_ACCIONES_LEGAL.OBSERVAR]: "Requiere DD reforzada",
  [DD_ACCIONES_LEGAL.RECHAZAR]: "Observado",
  [DD_ACCIONES_LEGAL.CONFORME]: "Conforme",
};

/** Titulo de la decision de Legal cuando Gerencia declaro NO APTO un expediente Observado. */
export const DD_LEGAL_NO_APTO_LABEL = "NO APTO";

/** Decisiones de Gerencia sobre un expediente Observado por Legal (las registra Legal). */
export const DD_DECISIONES_GERENCIA = {
  /** Vuelve a Logistica como Conforme. */
  CONFORME: DD_ACCIONES_LEGAL.CONFORME,
  /** Cierra la DD como NO APTO (el antiguo rechazo de Legal). */
  NO_APTO: DD_ACCIONES_LEGAL.RECHAZAR,
} as const;

export const DD_DECISION_GERENCIA_LABELS: Record<string, string> = {
  [DD_DECISIONES_GERENCIA.CONFORME]: "Conforme",
  [DD_DECISIONES_GERENCIA.NO_APTO]: "NO APTO",
};

export const DD_RESULTADO_LABELS: Record<DdResultado, string> = {
  [DD_RESULTADOS.APTO]: "APTO",
  [DD_RESULTADOS.APTO_CON_OBSERVACIONES]: "APTO CON OBSERVACIONES",
  [DD_RESULTADOS.NO_APTO]: "NO APTO",
  [DD_RESULTADOS.PENDIENTE]: "PENDIENTE",
};

/** Estado de vigencia de una evaluacion concluida. */
export const DD_ESTADOS_EVALUACION = {
  VIGENTE: "vigente",
  REQUIERE_NUEVA_EVALUACION: "requiere_nueva_evaluacion",
} as const;

export type DdEstadoEvaluacion = (typeof DD_ESTADOS_EVALUACION)[keyof typeof DD_ESTADOS_EVALUACION];

export const DD_ESTADO_EVALUACION_LABELS: Record<DdEstadoEvaluacion, string> = {
  [DD_ESTADOS_EVALUACION.VIGENTE]: "VIGENTE",
  [DD_ESTADOS_EVALUACION.REQUIERE_NUEVA_EVALUACION]: "REQUIERE NUEVA EVALUACIÓN",
};

/** Pasos del formulario de Debida Diligencia (misma fuente para stepper y wizard). */
/** Numero de cada paso del formulario DD (mismo orden que DD_PASOS). */
export const DD_PASO = {
  CONSENTIMIENTOS: 1,
  EMPRESA: 2,
  VINCULOS: 3,
  DOCUMENTOS: 4,
} as const;

/** Estado de cada hito de la linea de avance de "Mi debida diligencia". */
export const DD_HITO_ESTADOS = {
  COMPLETADO: "completado",
  ACTIVO: "activo",
  PENDIENTE: "pendiente",
  ALERTA: "alerta",
} as const;

export type DdHitoEstado = (typeof DD_HITO_ESTADOS)[keyof typeof DD_HITO_ESTADOS];

export const DD_PASOS: { numero: number; label: string; corto: string }[] = [
  { numero: 1, label: "Consentimientos", corto: "Consentimientos" },
  { numero: 2, label: "Empresa y vínculos comerciales", corto: "Empresa y vínculos" },
  { numero: 3, label: "Representante y vínculos", corto: "Representante y vínculos" },
  { numero: 4, label: "Documentos", corto: "Documentos" },
];

/** Filtros de la bandeja de Logística (mismo orden visual del mockup). */
export const DD_BANDEJA_FILTROS: { value: string; label: string }[] = [
  { value: DD_FILTRO_TODAS, label: "Todas" },
  { value: DD_ESTADOS.PENDIENTE, label: "Pendientes" },
  { value: DD_ESTADOS.DOCUMENTACION_RECIBIDA, label: "Documentación recibida" },
  { value: DD_ESTADOS.EN_REVISION, label: "En revisión" },
  { value: DD_ESTADOS.OBSERVADA, label: "Observadas" },
  { value: DD_ESTADOS.APROBADA, label: "APTO" },
  { value: DD_ESTADOS.RECHAZADA, label: "NO APTO" },
  { value: DD_FILTRO_POR_VENCER, label: "Por vencer" },
  { value: DD_FILTRO_VENCIDA, label: "Vencidas" },
  { value: DD_FILTRO_REQUIERE_DECLARACION_VIGENCIA, label: "Revalidación pendiente" },
];

/** Filtros de estado de la matriz del panel (incluye empresas sin expediente). */
export const DD_MATRIZ_ESTADO_FILTROS: { value: string; label: string }[] = [
  { value: DD_FILTRO_TODAS, label: "Todos" },
  { value: DD_FILTRO_SIN_INICIAR, label: DD_ESTADO_SIN_INICIAR_EVENTO_LABEL },
  { value: DD_ESTADOS.PENDIENTE, label: "Pendientes" },
  { value: DD_ESTADOS.DOCUMENTACION_RECIBIDA, label: "Documentación recibida" },
  { value: DD_ESTADOS.EN_REVISION, label: "En revisión" },
  { value: DD_ESTADOS.OBSERVADA, label: "Observadas" },
  { value: DD_ESTADOS.APROBADA, label: "APTO" },
  { value: DD_ESTADOS.RECHAZADA, label: "NO APTO" },
  { value: DD_FILTRO_POR_VENCER, label: "Por vencer" },
];

export const DD_VINCULOS = {
  AUSPICIADOR: "auspiciador",
  EXHIBIDOR: "exhibidor",
  ASOCIADO_ADHERENTE: "asociado_adherente",
  MEDIA_PARTNER: "media_partner",
  PROVEEDOR: "proveedor",
  ALQUILERES: "alquileres",
  OTRO: "otro",
} as const;

export type DdVinculo = (typeof DD_VINCULOS)[keyof typeof DD_VINCULOS];

/** Maximo de vinculos seleccionables en el formulario. */
export const DD_MAX_VINCULOS = Object.keys(DD_VINCULOS).length;

export const DD_VINCULO_LABELS: Record<string, string> = {
  [DD_VINCULOS.AUSPICIADOR]: "Auspiciador",
  [DD_VINCULOS.EXHIBIDOR]: "Exhibidor",
  [DD_VINCULOS.ASOCIADO_ADHERENTE]: "Asociado Adherente",
  [DD_VINCULOS.MEDIA_PARTNER]: "Media Partner",
  [DD_VINCULOS.PROVEEDOR]: "Proveedor",
  [DD_VINCULOS.ALQUILERES]: "Alquileres",
  [DD_VINCULOS.OTRO]: "Otro",
};

/** Catalogo de actividad economica del formulario vigente. */
export const DD_ACTIVIDADES_ECONOMICAS = [
  "Combustibles, gases y productos químicos",
  "Productos y materiales semiacabados",
  "Productos y equipos manufacturados",
  "Alimentos, bebidas y consumibles",
  "Producción de energía y servicios públicos",
  "Electrónica y telecomunicaciones",
  "Papel y embalajes",
  "Productos terminados",
  "Servicios",
  "Servicios de construcción",
  "Ingeniería y servicios asociados",
  "Mantenimiento, reparación y gestión de instalaciones",
  "Servicios de consultoría",
  "Servicios ferroviarios",
  "Servicios de extracción y refinamiento de recursos",
  "Servicios de transporte, almacenamiento y logística",
  "Servicios llave en mano",
  "Servicios públicos y asociados",
  "Gestión de residuos y limpieza",
  "Servicios de salud, seguridad y protección",
  "Servicios de telecomunicaciones",
  "Productos de Ocio",
  "Otro",
] as const;

/** Valor del catalogo que habilita el campo "indicar cuál". */
export const DD_ACTIVIDAD_OTRO = "Otro";

export type DdActividadEconomica = (typeof DD_ACTIVIDADES_ECONOMICAS)[number];

export const DD_TIPOS_DOCUMENTO_REPRESENTANTE = {
  DNI: "DNI",
  CARNE_EXTRANJERIA: "Carnet de extranjería",
  PASAPORTE: "Pasaporte",
} as const;

export type DdTipoDocumentoRepresentante =
  (typeof DD_TIPOS_DOCUMENTO_REPRESENTANTE)[keyof typeof DD_TIPOS_DOCUMENTO_REPRESENTANTE];

/** Tipo de documento de una persona o empresa vinculada. */
export const DD_TIPOS_DOCUMENTO_VINCULO = {
  ...DD_TIPOS_DOCUMENTO_REPRESENTANTE,
  RUC: "RUC",
  /** Identificador tributario de una empresa vinculada extranjera (no se consulta SUNAT). */
  RUT: "RUT",
} as const;

export type DdTipoDocumentoVinculo =
  (typeof DD_TIPOS_DOCUMENTO_VINCULO)[keyof typeof DD_TIPOS_DOCUMENTO_VINCULO];

/**
 * Tipos de documento de identidad de una persona vinculada. Una persona de nacionalidad
 * peruana tambien puede declarar su RUC (ver tiposDocumentoVinculo).
 */
export const DD_TIPOS_DOCUMENTO_VINCULO_PERSONA = [
  DD_TIPOS_DOCUMENTO_VINCULO.DNI,
  DD_TIPOS_DOCUMENTO_VINCULO.CARNE_EXTRANJERIA,
  DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE,
] as const;

/**
 * Texto visible de cada tipo de documento del vinculo. El valor guardado no cambia:
 * RUT se muestra como "RUT / No domiciliado", igual que en los datos de la empresa.
 */
export const DD_TIPO_DOCUMENTO_VINCULO_LABELS: Record<DdTipoDocumentoVinculo, string> = {
  [DD_TIPOS_DOCUMENTO_VINCULO.DNI]: "DNI",
  [DD_TIPOS_DOCUMENTO_VINCULO.CARNE_EXTRANJERIA]: "Carnet de extranjería",
  [DD_TIPOS_DOCUMENTO_VINCULO.PASAPORTE]: "Pasaporte",
  [DD_TIPOS_DOCUMENTO_VINCULO.RUC]: "RUC",
  [DD_TIPOS_DOCUMENTO_VINCULO.RUT]: "RUT / No domiciliado",
};

/** Prefijo del RUC de una persona juridica (el de persona natural empieza con 10, 15 o 17). */
export const DD_RUC_PREFIJO_PERSONA_JURIDICA = "20";

export const DD_DOCUMENTOS = {
  FICHA_RUC: "ficha_ruc",
  PODERES: "poderes",
  IDENTIDAD_REPRESENTANTE: "identidad_representante",
  DECLARACION_JURADA: "declaracion_jurada",
  DECLARACION_VIGENCIA: "declaracion_vigencia",
  ADICIONAL: "documento_adicional",
} as const;

export type DdDocumentoTipo = (typeof DD_DOCUMENTOS)[keyof typeof DD_DOCUMENTOS];

/** Documentos obligatorios del expediente (mismo orden del formulario). */
export const DD_DOCUMENTOS_REQUERIDOS: {
  tipo: DdDocumentoTipo;
  titulo: string;
  ayuda: string;
  permiteFormato: boolean;
  formatoUrl?: string;
}[] = [
  {
    tipo: DD_DOCUMENTOS.FICHA_RUC,
    titulo: "Ficha RUC o identificación fiscal",
    ayuda: "Antigüedad menor a 3 meses.",
    permiteFormato: false,
  },
  {
    tipo: DD_DOCUMENTOS.PODERES,
    titulo: "Vigencia de poderes del representante legal",
    ayuda: "Antigüedad menor a 3 meses.",
    permiteFormato: false,
  },
  {
    tipo: DD_DOCUMENTOS.IDENTIDAD_REPRESENTANTE,
    titulo: "Documento de identidad del representante legal",
    ayuda: "Ambos lados en un solo documento.",
    permiteFormato: false,
  },
  {
    tipo: DD_DOCUMENTOS.DECLARACION_JURADA,
    titulo: "Declaración jurada de compromiso de actualización de información",
    ayuda: `Obligatorio. Descargue el formato vigente y fírmelo antes de cargarlo. La DD vence a los ${DD_VIGENCIA_MESES} meses y debe renovarse al llegar a su fecha de cese.`,
    permiteFormato: true,
    formatoUrl: "/api/debida-diligencia/declaracion-jurada",
  },
];

/**
 * Declaracion de vigencia de informacion. Se muestra en toda DD regular y solo
 * es obligatoria cuando la empresa mantiene una DD importada vigente.
 */
export const DD_DOCUMENTO_VIGENCIA = {
  tipo: DD_DOCUMENTOS.DECLARACION_VIGENCIA,
  titulo: "Declaración jurada de vigencia de información",
  ayuda:
    "Documento opcional. Es obligatorio si la empresa mantiene una DD importada vigente dentro de los 6 meses.",
  permiteFormato: true,
  formatoUrl: "/api/debida-diligencia/declaracion-vigencia",
} as const;

/** Documento extra que Logística puede solicitar durante la revisión. */
export const DD_DOCUMENTO_ADICIONAL = {
  tipo: DD_DOCUMENTOS.ADICIONAL,
  titulo: "Adjunto (PDF)",
  ayuda: "Puede adjuntar un PDF adicional. Si el revisor lo solicita, será obligatorio.",
  permiteFormato: false,
  formatoUrl: null,
} as const;

export const DD_DOCUMENTO_EXTENSIONES_ADICIONAL = ["pdf"] as const;
export const DD_DOCUMENTO_ACCEPT_ADICIONAL = DD_DOCUMENTO_EXTENSIONES_ADICIONAL.map((e) => `.${e}`).join(",");

/** Documentos opcionales del formulario regular. */
export const DD_DOCUMENTOS_OPCIONALES = [
  DD_DOCUMENTO_VIGENCIA,
  DD_DOCUMENTO_ADICIONAL,
] as const;

/** Documentos que puede persistir un expediente: 4 obligatorios + 2 opcionales. */
export const DD_MAX_DOCUMENTOS_EXPEDIENTE = DD_DOCUMENTOS_REQUERIDOS.length + 2;

/** Extensiones admitidas para los documentos del expediente. */
export const DD_DOCUMENTO_EXTENSIONES = ["pdf", "jpg", "jpeg", "png"] as const;

/** Valor de `accept` del input de archivo de documentos DD. */
export const DD_DOCUMENTO_ACCEPT = DD_DOCUMENTO_EXTENSIONES.map((e) => `.${e}`).join(",");

/** La declaracion jurada tambien admite el formato oficial DOCX. */
export const DD_DOCUMENTO_EXTENSIONES_DECLARACION = [...DD_DOCUMENTO_EXTENSIONES, "docx"] as const;
export const DD_DOCUMENTO_ACCEPT_DECLARACION = DD_DOCUMENTO_EXTENSIONES_DECLARACION.map((e) => `.${e}`).join(",");
export const DD_DOCUMENTO_EXTENSIONES_VIGENCIA = ["pdf"] as const;
export const DD_DOCUMENTO_ACCEPT_VIGENCIA = DD_DOCUMENTO_EXTENSIONES_VIGENCIA.map((e) => `.${e}`).join(",");

/** Tamaño máximo de cada documento del expediente (10 MB). */
export const DD_DOCUMENTO_MAX_BYTES = 10 * BYTES_POR_MB;

export const DD_DOCUMENTO_ESTADOS = {
  PENDIENTE: "pendiente",
  CARGADO: "cargado",
  OBSERVADO: "observado",
  APROBADO: "aprobado",
  RECHAZADO: "rechazado",
} as const;

export type DdDocumentoEstado = (typeof DD_DOCUMENTO_ESTADOS)[keyof typeof DD_DOCUMENTO_ESTADOS];

export const DD_DOCUMENTO_ESTADO_LABELS: Record<string, string> = {
  [DD_DOCUMENTO_ESTADOS.PENDIENTE]: "Pendiente",
  [DD_DOCUMENTO_ESTADOS.CARGADO]: "Cargado",
  [DD_DOCUMENTO_ESTADOS.OBSERVADO]: "Observado",
  [DD_DOCUMENTO_ESTADOS.APROBADO]: "Aprobado",
  [DD_DOCUMENTO_ESTADOS.RECHAZADO]: "Rechazado",
};

export const DD_OBSERVACION_AREAS = {
  LOGISTICA: "logistica",
  LEGAL: "legal",
  COMUNICACION: "comunicacion",
} as const;

export type DdObservacionArea = (typeof DD_OBSERVACION_AREAS)[keyof typeof DD_OBSERVACION_AREAS];

export const DD_OBSERVACION_AREA_LABELS: Record<string, string> = {
  [DD_OBSERVACION_AREAS.LOGISTICA]: "Logística",
  [DD_OBSERVACION_AREAS.LEGAL]: "Legal",
  [DD_OBSERVACION_AREAS.COMUNICACION]: "Comunicaciones",
};

export const DD_OBSERVACION_ESTADOS = {
  ABIERTA: "abierta",
  RESUELTA: "resuelta",
} as const;

/** Vínculos del expediente que el cliente puede corregir en el wizard. */
export const DD_OBSERVACION_VINCULO_TIPOS = {
  REPRESENTANTE: "representante",
  BENEFICIARIO: "beneficiario",
  FALTANTE: "faltante",
} as const;

export type DdObservacionVinculoTipo =
  (typeof DD_OBSERVACION_VINCULO_TIPOS)[keyof typeof DD_OBSERVACION_VINCULO_TIPOS];

export const DD_OBSERVACION_VINCULO_LABELS: Record<DdObservacionVinculoTipo, string> = {
  [DD_OBSERVACION_VINCULO_TIPOS.REPRESENTANTE]: "Representante legal",
  [DD_OBSERVACION_VINCULO_TIPOS.BENEFICIARIO]: "Beneficiario o vínculo",
  [DD_OBSERVACION_VINCULO_TIPOS.FALTANTE]: "Vínculo faltante",
};

/** Tipos de evento del historial visible de un expediente DD. */
export const DD_HISTORIAL_TIPOS = {
  OBSERVACION: "observacion",
  ENVIO: "envio",
  REENVIO: "reenvio",
  FIN_DD: "fin_dd",
  APROBACION: "aprobacion",
  RECHAZO: "rechazo",
  DERIVACION_LEGAL: "derivacion_legal",
  /** "No requiere DD reforzada" (valor historico). */
  LEGAL_APROBACION: "legal_aprobacion",
  /** NO APTO por Legal / Gerencia (valor historico). */
  LEGAL_RECHAZO: "legal_rechazo",
  /** Legal indico "Requiere DD reforzada": el cliente debe responder. */
  LEGAL_REQUIERE_DD: "legal_requiere_dd",
  /** Legal marco el expediente "Observado": queda pendiente de Gerencia. Interno (no lo ve el cliente). */
  LEGAL_OBSERVADO: "legal_observado",
  /** Legal registro "Conforme" (respuesta del cliente o decision de Gerencia). */
  LEGAL_CONFORME: "legal_conforme",
  /** El cliente respondio a "Requiere DD reforzada". */
  RESPUESTA_LEGAL: "respuesta_legal",
  DERIVACION_COMUNICACIONES: "derivacion_comunicaciones",
  REVALIDACION_APROBADA: "revalidacion_aprobada",
  REVALIDACION_OBSERVADA: "revalidacion_observada",
  /** SIG empezo a trabajar la DD: pasa de Documentacion recibida a En revision. */
  INICIO_REVISION: "inicio_revision",
  /** DD creada o completada desde el Excel de respuestas del formulario. */
  IMPORTACION: "importacion",
} as const;

export type DdHistorialTipo = (typeof DD_HISTORIAL_TIPOS)[keyof typeof DD_HISTORIAL_TIPOS];

/** Eventos del historial que solo ven Legal y Logistica (no el cliente). */
export const DD_HISTORIAL_TIPOS_INTERNOS: readonly string[] = [DD_HISTORIAL_TIPOS.LEGAL_OBSERVADO];

/** Alcance de una decision de revision: expediente completo o declaracion. */
export const DD_ALCANCES_REVISION = {
  EXPEDIENTE: "expediente",
  DECLARACION_VIGENCIA: "declaracion_vigencia",
} as const;

export type DdAlcanceRevision = (typeof DD_ALCANCES_REVISION)[keyof typeof DD_ALCANCES_REVISION];

export const DD_HISTORIAL_TIPO_LABELS: Record<DdHistorialTipo, string> = {
  [DD_HISTORIAL_TIPOS.OBSERVACION]: "Observación",
  [DD_HISTORIAL_TIPOS.ENVIO]: "Envío",
  [DD_HISTORIAL_TIPOS.REENVIO]: "Subsanación",
  [DD_HISTORIAL_TIPOS.FIN_DD]: "Fin de DD",
  [DD_HISTORIAL_TIPOS.APROBACION]: "Aprobación",
  [DD_HISTORIAL_TIPOS.RECHAZO]: "Rechazo",
  [DD_HISTORIAL_TIPOS.DERIVACION_LEGAL]: "Derivación a Legal",
  [DD_HISTORIAL_TIPOS.LEGAL_APROBACION]: "No requiere DD reforzada",
  [DD_HISTORIAL_TIPOS.LEGAL_RECHAZO]: "NO APTO (Legal)",
  [DD_HISTORIAL_TIPOS.LEGAL_REQUIERE_DD]: "Requiere DD reforzada",
  [DD_HISTORIAL_TIPOS.LEGAL_OBSERVADO]: "Observado por Legal",
  [DD_HISTORIAL_TIPOS.LEGAL_CONFORME]: "Conforme de Legal",
  [DD_HISTORIAL_TIPOS.RESPUESTA_LEGAL]: "Respuesta a Legal",
  [DD_HISTORIAL_TIPOS.DERIVACION_COMUNICACIONES]: "Derivación a Comunicaciones",
  [DD_HISTORIAL_TIPOS.REVALIDACION_APROBADA]: "Declaración de vigencia aprobada",
  [DD_HISTORIAL_TIPOS.REVALIDACION_OBSERVADA]: "Declaración de vigencia observada",
  [DD_HISTORIAL_TIPOS.INICIO_REVISION]: "Inicio de revisión",
  [DD_HISTORIAL_TIPOS.IMPORTACION]: "Importación",
};

/** Etapa en que queda la DD al enviarla; define el estado que se informa al cliente por correo. */
export const DD_ETAPAS_ENVIO = {
  /** Primer envio: Documentacion recibida. */
  RECIBIDA: "recibida",
  /** Subsanacion de una observacion de SIG: En revision. */
  REVISION: "revision",
  /** Respuesta del cliente a "Requiere DD reforzada": En revision legal. */
  LEGAL: "legal",
} as const;

export type DdEtapaEnvio = (typeof DD_ETAPAS_ENVIO)[keyof typeof DD_ETAPAS_ENVIO];

/** Acciones que puede tomar Logística al revisar un expediente. */
export const DD_ACCIONES_REVISION = {
  APROBAR: "aprobar",
  OBSERVAR: "observar",
  RECHAZAR: "rechazar",
} as const;

export type DdAccionRevision = (typeof DD_ACCIONES_REVISION)[keyof typeof DD_ACCIONES_REVISION];

export const DD_REPUTACION_ESTADOS = {
  POR_REVISAR: "por_revisar",
  EN_ANALISIS: "en_analisis",
  SIN_HALLAZGOS: "sin_hallazgos",
  CON_HALLAZGOS: "con_hallazgos",
  REQUIERE_INFORMACION: "requiere_informacion",
  CERRADA: "cerrada",
} as const;

export type DdReputacionEstado = (typeof DD_REPUTACION_ESTADOS)[keyof typeof DD_REPUTACION_ESTADOS];

/** Casos que Comunicaciones aun no cierra (el vinculo sigue en su bandeja). */
export const DD_REPUTACION_ESTADOS_PENDIENTES: readonly DdReputacionEstado[] = [
  DD_REPUTACION_ESTADOS.POR_REVISAR,
  DD_REPUTACION_ESTADOS.EN_ANALISIS,
];

export const DD_REPUTACION_ESTADO_LABELS: Record<string, string> = {
  [DD_REPUTACION_ESTADOS.POR_REVISAR]: "Por revisar",
  [DD_REPUTACION_ESTADOS.EN_ANALISIS]: "En revisión",
  [DD_REPUTACION_ESTADOS.SIN_HALLAZGOS]: "Sin observaciones",
  [DD_REPUTACION_ESTADOS.CON_HALLAZGOS]: "Observado",
  [DD_REPUTACION_ESTADOS.REQUIERE_INFORMACION]: "Requiere DD",
  [DD_REPUTACION_ESTADOS.CERRADA]: "Cerrada",
};

export const DD_REPUTACION_RESULTADOS = {
  ACEPTADO: "aceptado",
  SIN_OBSERVACIONES: "sin_observaciones",
  REQUIERE_DEBIDA_DILIGENCIA: "requiere_debida_diligencia",
  OBSERVADO: "observado",
  EN_REVISION: "en_revision",
  SIN_HALLAZGOS: "sin_hallazgos",
  CON_HALLAZGOS: "con_hallazgos",
  REQUIERE_INFORMACION: "requiere_informacion",
} as const;

export type DdReputacionResultado =
  (typeof DD_REPUTACION_RESULTADOS)[keyof typeof DD_REPUTACION_RESULTADOS];

/** Resultado que registra Comunicaciones por cada vínculo. */
export const DD_REPUTACION_RESULTADOS_OPCIONES = [
  DD_REPUTACION_RESULTADOS.ACEPTADO,
  DD_REPUTACION_RESULTADOS.OBSERVADO,
] as const satisfies readonly DdReputacionResultado[];

/** Caso reputacional cerrado sin resultado (legacy). */
export const DD_REPUTACION_SIN_RESULTADO_LABEL = "Sin resultado";

export const DD_REPUTACION_RESULTADO_LABELS: Record<string, string> = {
  [DD_REPUTACION_RESULTADOS.ACEPTADO]: "ACEPTADO",
  [DD_REPUTACION_RESULTADOS.SIN_OBSERVACIONES]: "SIN OBSERVACIONES",
  [DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA]: "REQUIERE DEBIDA DILIGENCIA",
  [DD_REPUTACION_RESULTADOS.OBSERVADO]: "OBSERVADO",
  [DD_REPUTACION_RESULTADOS.EN_REVISION]: "EN REVISIÓN",
  [DD_REPUTACION_RESULTADOS.SIN_HALLAZGOS]: "SIN OBSERVACIONES",
  [DD_REPUTACION_RESULTADOS.CON_HALLAZGOS]: "OBSERVADO",
  [DD_REPUTACION_RESULTADOS.REQUIERE_INFORMACION]: "EN REVISIÓN",
};

/** Origen del nombre derivado a revision reputacional. */
export const DD_REPUTACION_TIPOS = {
  EMPRESA: "empresa",
  REPRESENTANTE: "representante",
  BENEFICIARIO: "beneficiario",
  NOMBRE: "nombre",
} as const;

export type DdReputacionTipo = (typeof DD_REPUTACION_TIPOS)[keyof typeof DD_REPUTACION_TIPOS];

export const DD_REPUTACION_TIPO_LABELS: Record<DdReputacionTipo, string> = {
  [DD_REPUTACION_TIPOS.EMPRESA]: "Empresa",
  [DD_REPUTACION_TIPOS.REPRESENTANTE]: "Representante legal",
  [DD_REPUTACION_TIPOS.BENEFICIARIO]: "Beneficiario final",
  [DD_REPUTACION_TIPOS.NOMBRE]: "Nombre derivado",
};

/** Mapeo unico resultado -> estado persistido del caso reputacional. */
export const DD_REPUTACION_RESULTADO_A_ESTADO: Record<DdReputacionResultado, DdReputacionEstado> = {
  [DD_REPUTACION_RESULTADOS.ACEPTADO]: DD_REPUTACION_ESTADOS.SIN_HALLAZGOS,
  [DD_REPUTACION_RESULTADOS.SIN_OBSERVACIONES]: DD_REPUTACION_ESTADOS.SIN_HALLAZGOS,
  [DD_REPUTACION_RESULTADOS.REQUIERE_DEBIDA_DILIGENCIA]: DD_REPUTACION_ESTADOS.REQUIERE_INFORMACION,
  [DD_REPUTACION_RESULTADOS.OBSERVADO]: DD_REPUTACION_ESTADOS.CON_HALLAZGOS,
  [DD_REPUTACION_RESULTADOS.EN_REVISION]: DD_REPUTACION_ESTADOS.EN_ANALISIS,
  [DD_REPUTACION_RESULTADOS.SIN_HALLAZGOS]: DD_REPUTACION_ESTADOS.SIN_HALLAZGOS,
  [DD_REPUTACION_RESULTADOS.CON_HALLAZGOS]: DD_REPUTACION_ESTADOS.CON_HALLAZGOS,
  [DD_REPUTACION_RESULTADOS.REQUIERE_INFORMACION]: DD_REPUTACION_ESTADOS.REQUIERE_INFORMACION,
};

/** Filtros de la bandeja de revision reputacional (mismo orden visual del mockup). */
export const DD_REPUTACION_FILTROS: { value: string; label: string }[] = [
  { value: DD_FILTRO_TODAS, label: "Todas" },
  { value: DD_REPUTACION_ESTADOS.POR_REVISAR, label: "Por revisar" },
  { value: DD_REPUTACION_ESTADOS.EN_ANALISIS, label: "En revisión" },
  { value: DD_REPUTACION_ESTADOS.SIN_HALLAZGOS, label: "Sin observaciones" },
  { value: DD_REPUTACION_ESTADOS.CON_HALLAZGOS, label: "Observado" },
  { value: DD_REPUTACION_ESTADOS.REQUIERE_INFORMACION, label: "Requiere DD" },
  { value: DD_REPUTACION_ESTADOS.CERRADA, label: "Cerradas" },
];

/** Orden de la bandeja reputacional por fecha de envio del SIG. */
export const DD_REPUTACION_ORDEN = {
  RECIENTES: "recientes",
  ANTIGUOS: "antiguos",
} as const;

export type DdReputacionOrden = (typeof DD_REPUTACION_ORDEN)[keyof typeof DD_REPUTACION_ORDEN];

export const DD_REPUTACION_ORDEN_LABELS: Record<DdReputacionOrden, string> = {
  [DD_REPUTACION_ORDEN.RECIENTES]: "Envío más reciente",
  [DD_REPUTACION_ORDEN.ANTIGUOS]: "Envío más antiguo",
};

/** Tipo de evento de auditoria del modulo Debida Diligencia (`audit_log.tipo`). */
export const DD_AUDITORIA_TIPO = "debida_diligencia";

/** Familias de evento del CSV oficial de DD, por prefijo normalizado. */
export const DD_IMPORT_EVENTO_TIPOS: Record<string, number> = {
  PERUMIN: 2,
  EXTEMIN: 2,
  PROEXPLO: 1,
  WMC: 13,
  GESS: 14,
};

/* ===== Matriz de evaluacion DD (por vinculo empresa/persona) =====
 * Cada catalogo guarda el CODIGO canonico (snake_case) y su etiqueta visible, que es
 * el termino exacto que usa el area de Asociados en la matriz oficial. Los ALIAS
 * permiten aceptar tambien la variante del Excel / de desarrollo (con o sin tilde,
 * "N.A" / "N.A." / "NO APLICA", etc.); ver 
`normalizarValorMatriz`. */

/** Tipo de vinculo evaluado: la propia empresa o una persona/entidad ligada a ella. */
export const DD_MATRIZ_TIPOS_VINCULO = {
  EMPRESA: "empresa",
  REPRESENTANTE: "representante",
  BENEFICIARIO: "beneficiario",
  VINCULADO: "vinculado",
} as const;
export type DdMatrizTipoVinculo = (typeof DD_MATRIZ_TIPOS_VINCULO)[keyof typeof DD_MATRIZ_TIPOS_VINCULO];

export const DD_MATRIZ_TIPO_VINCULO_LABELS: Record<DdMatrizTipoVinculo, string> = {
  [DD_MATRIZ_TIPOS_VINCULO.EMPRESA]: "Empresa",
  [DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE]: "Representante legal",
  [DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO]: "Beneficiario final",
  [DD_MATRIZ_TIPOS_VINCULO.VINCULADO]: "Persona / empresa vinculada",
};

/** Etiquetas en ingles del tipo de vinculo (correos en ingles). */
export const DD_MATRIZ_TIPO_VINCULO_LABELS_EN: Record<DdMatrizTipoVinculo, string> = {
  [DD_MATRIZ_TIPOS_VINCULO.EMPRESA]: "Company",
  [DD_MATRIZ_TIPOS_VINCULO.REPRESENTANTE]: "Legal representative",
  [DD_MATRIZ_TIPOS_VINCULO.BENEFICIARIO]: "Ultimate beneficial owner",
  [DD_MATRIZ_TIPOS_VINCULO.VINCULADO]: "Related person / company",
};

/** Aviso a Comunicaciones cuando SIG deriva vinculos (campana). */
export const DD_NOTIFICACION_COMUNICACIONES = {
  TITULO: "Vínculos derivados a Comunicaciones",
  /** Codigos de expediente que se listan en la campana antes de resumir con "y N más". */
  MAX_CODIGOS_ALERTA: 10,
} as const;

/** Avisos a SIG (correo + campana) cuando Comunicaciones o Legal le devuelven la debida diligencia. */
export const DD_NOTIFICACION_SIG = {
  REPUTACION_TITULO: "Revisión reputacional completa",
  LEGAL_TITULO: "Legal devolvió la debida diligencia a SIG",
  LEGAL_NO_APTO_TITULO: "Debida diligencia NO APTO por decisión de Gerencia",
} as const;

/** Etiquetas del vinculo "vinculado" segun el documento declarado (RUC = empresa, DNI/CE/pasaporte = persona). */
export const DD_MATRIZ_TIPO_VINCULO_EMPRESA_VINCULADA_LABEL = "Empresa vinculada";
export const DD_MATRIZ_TIPO_VINCULO_PERSONA_VINCULADA_LABEL = "Persona vinculada";

/** Areas cuya conclusion debe estar completa en cada vinculo antes de derivar a Legal. */
export const DD_MATRIZ_AREAS_CONCLUSION = {
  SIG: "sig",
  REPUTACIONAL: "reputacional",
} as const;
export type DdMatrizAreaConclusion = (typeof DD_MATRIZ_AREAS_CONCLUSION)[keyof typeof DD_MATRIZ_AREAS_CONCLUSION];
export const DD_MATRIZ_AREA_CONCLUSION_LABELS: Record<DdMatrizAreaConclusion, string> = {
  [DD_MATRIZ_AREAS_CONCLUSION.SIG]: "SIG",
  [DD_MATRIZ_AREAS_CONCLUSION.REPUTACIONAL]: "Reputacional",
};

/** Origen de la fila: calculada desde el expediente o agregada a mano. */
export const DD_MATRIZ_ORIGENES = {
  AUTOMATICO: "automatico",
  MANUAL: "manual",
} as const;
export type DdMatrizOrigen = (typeof DD_MATRIZ_ORIGENES)[keyof typeof DD_MATRIZ_ORIGENES];

/** Ambito del vinculo: define que listas restrictivas aplican (naranja vs celeste). */
export const DD_MATRIZ_AMBITOS = {
  NACIONAL: "nacional",
  EXTRANJERO: "extranjero",
} as const;
export type DdMatrizAmbito = (typeof DD_MATRIZ_AMBITOS)[keyof typeof DD_MATRIZ_AMBITOS];

export const DD_MATRIZ_AMBITO_LABELS: Record<DdMatrizAmbito, string> = {
  [DD_MATRIZ_AMBITOS.NACIONAL]: "NACIONAL",
  [DD_MATRIZ_AMBITOS.EXTRANJERO]: "EXTRANJERA",
};

/** Respuesta de cada lista restrictiva y de los campos SI / NO / N.A. de la matriz. */
export const DD_MATRIZ_SI_NO_NA = {
  SI: "si",
  NO: "no",
  NA: "na",
} as const;
export type DdMatrizSiNoNa = (typeof DD_MATRIZ_SI_NO_NA)[keyof typeof DD_MATRIZ_SI_NO_NA];

export const DD_MATRIZ_SI_NO_NA_LABELS: Record<DdMatrizSiNoNa, string> = {
  [DD_MATRIZ_SI_NO_NA.SI]: "SI",
  [DD_MATRIZ_SI_NO_NA.NO]: "NO",
  [DD_MATRIZ_SI_NO_NA.NA]: "N.A.",
};

export const DD_MATRIZ_SI_NO_NA_ALIAS: Record<string, DdMatrizSiNoNa> = {
  "N A": DD_MATRIZ_SI_NO_NA.NA,
  NA: DD_MATRIZ_SI_NO_NA.NA,
  "NO APLICA": DD_MATRIZ_SI_NO_NA.NA,
  S: DD_MATRIZ_SI_NO_NA.SI,
};

/** Resultado de la evaluacion de cada area (SIG, Reputacional, Compliance). */
export const DD_MATRIZ_RESULTADOS = {
  ACEPTADO: "aceptado",
  OBSERVADO: "observado",
  NO_APLICA: "no_aplica",
} as const;
export type DdMatrizResultado = (typeof DD_MATRIZ_RESULTADOS)[keyof typeof DD_MATRIZ_RESULTADOS];

export const DD_MATRIZ_RESULTADO_LABELS: Record<DdMatrizResultado, string> = {
  [DD_MATRIZ_RESULTADOS.ACEPTADO]: "ACEPTADO",
  [DD_MATRIZ_RESULTADOS.OBSERVADO]: "OBSERVADO",
  [DD_MATRIZ_RESULTADOS.NO_APLICA]: "NO APLICA",
};

/** Variantes historicas del Excel que el negocio usa en la columna de resultado. */
export const DD_MATRIZ_RESULTADO_ALIAS: Record<string, DdMatrizResultado> = {
  "SIN OBSERVACIONES": DD_MATRIZ_RESULTADOS.ACEPTADO,
  APTO: DD_MATRIZ_RESULTADOS.ACEPTADO,
  "APTO CON OBSERVACIONES": DD_MATRIZ_RESULTADOS.OBSERVADO,
  "REQUIERE DEBIDA DILIGENCIA": DD_MATRIZ_RESULTADOS.OBSERVADO,
  "REQUIERE DEBIDA DILIGENCIA REFORZADA": DD_MATRIZ_RESULTADOS.OBSERVADO,
  "NO APLICA DD": DD_MATRIZ_RESULTADOS.NO_APLICA,
  "N A": DD_MATRIZ_RESULTADOS.NO_APLICA,
};

/** Conclusion de SIG y de Comunicaciones (reputacional). */
export const DD_MATRIZ_CONCLUSIONES = {
  SIN_OBSERVACIONES: "sin_observaciones",
  REQUIERE_DD_REFORZADA: "requiere_dd_reforzada",
  EN_REVISION: "en_revision",
  OBSERVADO: "observado",
  REQUIERE_DEBIDA_DILIGENCIA: "requiere_debida_diligencia",
  /** Solo SIG con resultado OBSERVADO: SIG lo resuelve con un informe interno; no habilita Compliance. */
  INFORME_INTERNO_SIG: "informe_interno_sig",
} as const;
export type DdMatrizConclusion = (typeof DD_MATRIZ_CONCLUSIONES)[keyof typeof DD_MATRIZ_CONCLUSIONES];

export const DD_MATRIZ_CONCLUSION_LABELS: Record<DdMatrizConclusion, string> = {
  [DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES]: "SIN OBSERVACIONES",
  [DD_MATRIZ_CONCLUSIONES.REQUIERE_DD_REFORZADA]: "REQUIERE DEBIDA DILIGENCIA REFORZADA",
  [DD_MATRIZ_CONCLUSIONES.EN_REVISION]: "EN REVISIÓN",
  [DD_MATRIZ_CONCLUSIONES.OBSERVADO]: "OBSERVADO",
  [DD_MATRIZ_CONCLUSIONES.REQUIERE_DEBIDA_DILIGENCIA]: "REQUIERE DEBIDA DILIGENCIA",
  [DD_MATRIZ_CONCLUSIONES.INFORME_INTERNO_SIG]: "INFORME INTERNO SIG",
};

export const DD_MATRIZ_CONCLUSION_ALIAS: Record<string, DdMatrizConclusion> = {
  "REQUIERE DEBIDA DILIGENCIA REFORZADA": DD_MATRIZ_CONCLUSIONES.REQUIERE_DD_REFORZADA,
  "REQUIERE DD REFORZADA": DD_MATRIZ_CONCLUSIONES.REQUIERE_DD_REFORZADA,
  "REQUIERE DEBIDA DILIGENCIA": DD_MATRIZ_CONCLUSIONES.REQUIERE_DEBIDA_DILIGENCIA,
  "SIN OBSERVACION": DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES,
  NINGUNA: DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES,
  "INFORME INTERNO": DD_MATRIZ_CONCLUSIONES.INFORME_INTERNO_SIG,
};

/** Conclusiones SIG que ofrece el editor del vinculo segun el resultado SIG elegido. */
export const DD_MATRIZ_CONCLUSIONES_SIG_POR_RESULTADO: Record<
  typeof DD_MATRIZ_RESULTADOS.ACEPTADO | typeof DD_MATRIZ_RESULTADOS.OBSERVADO,
  readonly DdMatrizConclusion[]
> = {
  [DD_MATRIZ_RESULTADOS.ACEPTADO]: [DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES],
  [DD_MATRIZ_RESULTADOS.OBSERVADO]: [
    DD_MATRIZ_CONCLUSIONES.SIN_OBSERVACIONES,
    DD_MATRIZ_CONCLUSIONES.REQUIERE_DD_REFORZADA,
    DD_MATRIZ_CONCLUSIONES.INFORME_INTERNO_SIG,
  ],
};

/** Conclusion de Compliance (Legal). */
export const DD_MATRIZ_CONCLUSIONES_COMPLIANCE = {
  ACEPTADO: "aceptado",
  ACEPTADO_CON_OBSERVACIONES: "aceptado_con_observaciones",
  RECHAZADO: "rechazado",
} as const;
export type DdMatrizConclusionCompliance =
  (typeof DD_MATRIZ_CONCLUSIONES_COMPLIANCE)[keyof typeof DD_MATRIZ_CONCLUSIONES_COMPLIANCE];

/** Titulos de la decision de Legal sobre los mismos valores (ACEPTADO, etc.). */
export const DD_MATRIZ_CONCLUSION_COMPLIANCE_LABELS: Record<DdMatrizConclusionCompliance, string> = {
  [DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO]: "NO REQUIERE DD REFORZADA",
  [DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO_CON_OBSERVACIONES]: "REQUIERE DD REFORZADA",
  [DD_MATRIZ_CONCLUSIONES_COMPLIANCE.RECHAZADO]: "OBSERVADO",
};

/** Titulo de Compliance ACEPTADO cuando la decision de Legal fue "Conforme". */
export const DD_MATRIZ_COMPLIANCE_CONFORME_LABEL = "CONFORME";

export const DD_MATRIZ_CONCLUSION_COMPLIANCE_ALIAS: Record<string, DdMatrizConclusionCompliance> = {
  /* Titulos anteriores (Excel ya exportados). */
  ACEPTADO: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO,
  "ACEPTADO CON OBSERVACIONES": DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO_CON_OBSERVACIONES,
  RECHAZADO: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.RECHAZADO,
  CONFORME: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO,
  APTO: DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO,
  "SIN OBSERVACIONES": DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO,
  "APTO CON OBSERVACIONES": DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO_CON_OBSERVACIONES,
  "CON OBSERVACIONES": DD_MATRIZ_CONCLUSIONES_COMPLIANCE.ACEPTADO_CON_OBSERVACIONES,
  "NO APTO": DD_MATRIZ_CONCLUSIONES_COMPLIANCE.RECHAZADO,
};

/** Resultado final del vinculo (lo da SIG o Compliance). */
export const DD_MATRIZ_RESULTADOS_FINALES = {
  /** Derivado del estado: el cliente envio y SIG aun no inicia la revision. No se registra a mano. */
  DOCUMENTACION_RECIBIDA: "documentacion_recibida",
  APTO: "apto",
  APTO_CON_OBSERVACIONES: "apto_con_observaciones",
  DOCUMENTACION_OBSERVADA: "documentacion_observada",
  EN_REVISION: "en_revision",
  NO_APTO: "no_apto",
  SIN_RESPUESTA: "sin_respuesta",
} as const;
export type DdMatrizResultadoFinal = (typeof DD_MATRIZ_RESULTADOS_FINALES)[keyof typeof DD_MATRIZ_RESULTADOS_FINALES];

export const DD_MATRIZ_RESULTADO_FINAL_LABELS: Record<DdMatrizResultadoFinal, string> = {
  [DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_RECIBIDA]: "DOCUMENTACIÓN RECIBIDA",
  [DD_MATRIZ_RESULTADOS_FINALES.APTO]: "APTO",
  [DD_MATRIZ_RESULTADOS_FINALES.APTO_CON_OBSERVACIONES]: "APTO CON OBSERVACIONES",
  [DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA]: "DOCUMENTACIÓN OBSERVADA",
  [DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION]: "EN REVISIÓN",
  [DD_MATRIZ_RESULTADOS_FINALES.NO_APTO]: "NO APTO",
  [DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA]: "SIN RESPUESTA",
};

/**
 * Estados del expediente en los que el APTO de la empresa puede aprobar la DD (desde la matriz
 * o la bandeja). Fuera de ellos se rechaza antes de guardar para no dejar la fila a medias.
 */
export const DD_ESTADOS_APTO_EMPRESA: readonly string[] = [
  DD_ESTADOS.EN_REVISION,
  DD_ESTADOS.OBSERVADA,
  DD_ESTADOS.APROBADA,
];

/**
 * Conclusiones que SIG puede registrar con la DD en Documentacion recibida (primer envio del
 * cliente): al registrarlas la DD pasa a En revision. Las demas exigen la revision iniciada.
 */
export const DD_MATRIZ_RESULTADOS_FINALES_SIN_REVISION: readonly DdMatrizResultadoFinal[] = [
  DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
  DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
];

/**
 * Conclusiones guardadas que no cierran el vínculo: al cerrar la DD como SIN RESPUESTA, las filas
 * con estas conclusiones (o sin conclusión) pasan a SIN RESPUESTA para no mostrarse como NO APTO.
 */
export const DD_MATRIZ_RESULTADOS_FINALES_ABIERTOS: readonly DdMatrizResultadoFinal[] = [
  DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_RECIBIDA,
  DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
  DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
];

/** Conclusiones que no cierran la DD y por eso no exigen comentario interno de sustento. */
export const DD_MATRIZ_RESULTADOS_FINALES_SIN_COMENTARIO_INTERNO: readonly DdMatrizResultadoFinal[] = [
  DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
  DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
];

/**
 * «Cierre automático» de Configuración DD: conclusion final (catalogo de la matriz) que se
 * registra cuando un expediente Observado agota el plazo de subsanacion. Solo se ofrecen las
 * conclusiones que tienen sentido sin intervencion de SIG; APTO, APTO CON OBSERVACIONES y
 * EN REVISION requieren evaluar y no se asignan solas.
 */
export const DD_CONFIG_CIERRE_ESTADOS = {
  SIN_RESPUESTA: DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA,
  NO_APTO: DD_MATRIZ_RESULTADOS_FINALES.NO_APTO,
  /** Mantiene DOCUMENTACION OBSERVADA: no cierra. */
  DOCUMENTACION_OBSERVADA: DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
} as const;

export type DdConfigCierreEstado =
  (typeof DD_CONFIG_CIERRE_ESTADOS)[keyof typeof DD_CONFIG_CIERRE_ESTADOS];

/** Etiquetas = las de la conclusion final de la matriz. */
export const DD_CONFIG_CIERRE_LABELS: Record<string, string> = {
  [DD_CONFIG_CIERRE_ESTADOS.SIN_RESPUESTA]: DD_MATRIZ_RESULTADO_FINAL_LABELS[DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA],
  [DD_CONFIG_CIERRE_ESTADOS.NO_APTO]: DD_MATRIZ_RESULTADO_FINAL_LABELS[DD_MATRIZ_RESULTADOS_FINALES.NO_APTO],
  [DD_CONFIG_CIERRE_ESTADOS.DOCUMENTACION_OBSERVADA]:
    DD_MATRIZ_RESULTADO_FINAL_LABELS[DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA],
};

export const DD_CONFIG_CIERRE_AYUDAS: Record<string, string> = {
  [DD_CONFIG_CIERRE_ESTADOS.SIN_RESPUESTA]:
    "Cierre por vencimiento del plazo de respuesta: la empresa debe presentar una nueva DD.",
  [DD_CONFIG_CIERRE_ESTADOS.NO_APTO]:
    "Rechazo definitivo por no subsanar a tiempo; si «NO APTO bloquea toda la empresa» está activa, bloquea la empresa.",
  [DD_CONFIG_CIERRE_ESTADOS.DOCUMENTACION_OBSERVADA]:
    "Sigue en DOCUMENTACIÓN OBSERVADA aunque venza el plazo: no se cierra sola.",
};

/** Valores guardados antes de usar la conclusion final (se migran en BD; se aceptan al leer). */
export const DD_CONFIG_CIERRE_ALIAS: Record<string, DdConfigCierreEstado> = {
  rechazada: DD_CONFIG_CIERRE_ESTADOS.NO_APTO,
  observada: DD_CONFIG_CIERRE_ESTADOS.DOCUMENTACION_OBSERVADA,
};

/** El Excel usa tambien "PENDIENTE" como resultado final: se trata como EN REVISION. */
export const DD_MATRIZ_RESULTADO_FINAL_ALIAS: Record<string, DdMatrizResultadoFinal> = {
  PENDIENTE: DD_MATRIZ_RESULTADOS_FINALES.EN_REVISION,
  "DOCUMENTACION OBSERVADA": DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_OBSERVADA,
  "DOCUMENTACION RECIBIDA": DD_MATRIZ_RESULTADOS_FINALES.DOCUMENTACION_RECIBIDA,
  "SIN RESPUESTA DE LA EMPRESA": DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA,
  "SIN RESPUESTA DE EMPRESA": DD_MATRIZ_RESULTADOS_FINALES.SIN_RESPUESTA,
};

/** Areas que evaluan en la matriz (cada una escribe solo su seccion). */
export const DD_MATRIZ_AREAS = {
  SIG: "sig",
  REPUTACIONAL: "reputacional",
  COMPLIANCE: "compliance",
} as const;
export type DdMatrizArea = (typeof DD_MATRIZ_AREAS)[keyof typeof DD_MATRIZ_AREAS];

export const DD_MATRIZ_AREA_LABELS: Record<DdMatrizArea, string> = {
  [DD_MATRIZ_AREAS.SIG]: "SIG (Logística)",
  [DD_MATRIZ_AREAS.REPUTACIONAL]: "Reputacional (Comunicaciones)",
  [DD_MATRIZ_AREAS.COMPLIANCE]: "Compliance (Legal)",
};

/** Permiso `dd:*` que habilita editar la seccion de cada area (ademas de `dd:matriz`). */
export const DD_MATRIZ_AREA_PERMISO: Record<DdMatrizArea, Permission> = {
  [DD_MATRIZ_AREAS.SIG]: "dd:revision",
  [DD_MATRIZ_AREAS.REPUTACIONAL]: "dd:reputacion",
  [DD_MATRIZ_AREAS.COMPLIANCE]: "dd:legal",
};

/** Categorias de adjunto del vinculo. El informe de SIG habilita a Compliance. */
export const DD_MATRIZ_ADJUNTO_CATEGORIAS = {
  SIG_INFORME: "sig_informe",
  SIG_SUSTENTO: "sig_sustento",
  REPUTACIONAL_SUSTENTO: "reputacional_sustento",
  COMPLIANCE_SUSTENTO: "compliance_sustento",
} as const;
export type DdMatrizAdjuntoCategoria =
  (typeof DD_MATRIZ_ADJUNTO_CATEGORIAS)[keyof typeof DD_MATRIZ_ADJUNTO_CATEGORIAS];

/** Colores de encabezado de la matriz: lila (comun), naranja (nacional), celeste (extranjero). */
export const DD_MATRIZ_COLORES = {
  COMUN: "comun",
  NACIONAL: "nacional",
  EXTRANJERO: "extranjero",
} as const;
export type DdMatrizColor = (typeof DD_MATRIZ_COLORES)[keyof typeof DD_MATRIZ_COLORES];

export const DD_MATRIZ_COLOR_LABELS: Record<DdMatrizColor, string> = {
  [DD_MATRIZ_COLORES.COMUN]: "Nacional y extranjero",
  [DD_MATRIZ_COLORES.NACIONAL]: "Solo nacional",
  [DD_MATRIZ_COLORES.EXTRANJERO]: "Solo extranjero",
};

/** Grupo de listas restrictivas segun a quien se aplican. */
export const DD_MATRIZ_GRUPOS_LISTA = {
  EMPRESA_NACIONAL: "empresa_nacional",
  PERSONA_VINCULADA: "persona_vinculada",
  EXTRANJERA: "extranjera",
  /** Criterios adicionales que aplican a cualquier vinculo (p. ej. "Otros"). */
  ADICIONAL: "adicional",
} as const;
export type DdMatrizGrupoLista = (typeof DD_MATRIZ_GRUPOS_LISTA)[keyof typeof DD_MATRIZ_GRUPOS_LISTA];

export interface DdMatrizListaDef {
  codigo: string;
  label: string;
  grupo: DdMatrizGrupoLista;
  color: DdMatrizColor;
  /**
   * Respuesta que es un hallazgo (riesgo) en este criterio. Por defecto SI («Hay reportes…»,
   * «Registra antecedentes…»); NO en las preguntas en positivo («Cumple en central de riesgo»,
   * «Bancarizado»), donde SI es el resultado esperado.
   */
  hallazgoEn?: DdMatrizSiNoNa;
}

/**
 * Criterio adicional "Otros": evidencia libre para cualquier vinculo o empresa.
 * No pertenece a la matriz oficial (no se exporta al Excel) y su respuesta es opcional.
 */
export const DD_MATRIZ_LISTA_OTROS = "otros";

/**
 * Criterio "Registros de OSCE" (sanciones del Tribunal de Contrataciones del Estado). Esta en
 * el informe FRM-LOG-104 pero no es una columna de la matriz oficial: no se exporta al Excel.
 */
export const DD_MATRIZ_LISTA_OSCE = "osce";

/** Listas restrictivas de la matriz oficial (columnas Q-V, AA-AE y AF-AP). */
export const DD_MATRIZ_LISTAS: readonly DdMatrizListaDef[] = [
  { codigo: "indecopi", label: "Quejas o reporte desde INDECOPI", grupo: DD_MATRIZ_GRUPOS_LISTA.EMPRESA_NACIONAL, color: DD_MATRIZ_COLORES.NACIONAL },
  { codigo: "corrupcion_empresa", label: "Reporte corrupción / soborno / lavado", grupo: DD_MATRIZ_GRUPOS_LISTA.EMPRESA_NACIONAL, color: DD_MATRIZ_COLORES.NACIONAL },
  { codigo: "oefa", label: "Reportes infracciones OEFA", grupo: DD_MATRIZ_GRUPOS_LISTA.EMPRESA_NACIONAL, color: DD_MATRIZ_COLORES.NACIONAL },
  { codigo: DD_MATRIZ_LISTA_OSCE, label: "Registros de OSCE (sanciones TCE)", grupo: DD_MATRIZ_GRUPOS_LISTA.EMPRESA_NACIONAL, color: DD_MATRIZ_COLORES.NACIONAL },
  { codigo: "peps_prp_empresa", label: "Reportes listas PEPs / PRP", grupo: DD_MATRIZ_GRUPOS_LISTA.EMPRESA_NACIONAL, color: DD_MATRIZ_COLORES.NACIONAL },
  { codigo: "central_riesgo_empresa", label: "Cumple en central de riesgo (empresa)", grupo: DD_MATRIZ_GRUPOS_LISTA.EMPRESA_NACIONAL, color: DD_MATRIZ_COLORES.NACIONAL, hallazgoEn: DD_MATRIZ_SI_NO_NA.NO },
  { codigo: "bancarizado_empresa", label: "Bancarizado (empresa)", grupo: DD_MATRIZ_GRUPOS_LISTA.EMPRESA_NACIONAL, color: DD_MATRIZ_COLORES.NACIONAL, hallazgoEn: DD_MATRIZ_SI_NO_NA.NO },
  { codigo: "corrupcion_persona", label: "Hay reportes de corrupción / soborno / lavado", grupo: DD_MATRIZ_GRUPOS_LISTA.PERSONA_VINCULADA, color: DD_MATRIZ_COLORES.NACIONAL },
  { codigo: "peps_prp_persona", label: "Listas PEPs / PRP", grupo: DD_MATRIZ_GRUPOS_LISTA.PERSONA_VINCULADA, color: DD_MATRIZ_COLORES.NACIONAL },
  { codigo: "central_riesgo_persona", label: "Cumple en central de riesgo (representante legal)", grupo: DD_MATRIZ_GRUPOS_LISTA.PERSONA_VINCULADA, color: DD_MATRIZ_COLORES.NACIONAL, hallazgoEn: DD_MATRIZ_SI_NO_NA.NO },
  { codigo: "conflicto_interes", label: "Hay conflictos de interés", grupo: DD_MATRIZ_GRUPOS_LISTA.PERSONA_VINCULADA, color: DD_MATRIZ_COLORES.COMUN },
  { codigo: "bancarizado_persona", label: "Bancarizado (representantes legales u otros)", grupo: DD_MATRIZ_GRUPOS_LISTA.PERSONA_VINCULADA, color: DD_MATRIZ_COLORES.NACIONAL, hallazgoEn: DD_MATRIZ_SI_NO_NA.NO },
  { codigo: "ofac", label: "Registra antecedentes en OFAC", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "naciones_unidas", label: "Registra antecedentes Naciones Unidas", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "opensanctions", label: "Registra antecedentes OpenSanctions", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "ohmyfin", label: "Registra antecedentes OhMyFin", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "sanciones_canada", label: "Sanciones canadienses", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "sanciones_europa", label: "Sanciones europeas", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "sanciones_reino_unido", label: "Sanciones United Kingdom", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "sanciones_australia", label: "Sanciones australianas", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "banco_mundial", label: "Lista del Banco Mundial de firmas e individuos inelegibles", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "interpol", label: "Registra antecedentes en INTERPOL", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: "dea", label: "Registra antecedentes en DEA", grupo: DD_MATRIZ_GRUPOS_LISTA.EXTRANJERA, color: DD_MATRIZ_COLORES.EXTRANJERO },
  { codigo: DD_MATRIZ_LISTA_OTROS, label: "Otros", grupo: DD_MATRIZ_GRUPOS_LISTA.ADICIONAL, color: DD_MATRIZ_COLORES.COMUN },
];

/** Descripcion breve de cada criterio: que se revisa y que evidencia conviene adjuntar. */
export const DD_MATRIZ_LISTA_DESCRIPCIONES: Record<string, string> = {
  indecopi: "Quejas o reclamos registrados en INDECOPI.",
  corrupcion_empresa: "Noticias o procesos por corrupción, soborno o lavado.",
  oefa: "Infracciones ambientales sancionadas por el OEFA.",
  [DD_MATRIZ_LISTA_OSCE]: "Sanciones o inhabilitaciones ante el OSCE / TCE.",
  peps_prp_empresa: "Empresa o socios en listas de PEP / PRP.",
  central_riesgo_empresa: "Calificación de la empresa en centrales de riesgo.",
  bancarizado_empresa: "La empresa opera con cuentas bancarias.",
  corrupcion_persona: "Reportes de corrupción, soborno o lavado de la persona.",
  peps_prp_persona: "La persona es PEP o está vinculada a una.",
  central_riesgo_persona: "Calificación de la persona en centrales de riesgo.",
  conflicto_interes: "Vínculos con personal del IIMP que generen conflicto.",
  bancarizado_persona: "La persona opera con cuentas bancarias.",
  ofac: "Lista de sanciones OFAC (EE. UU.).",
  naciones_unidas: "Lista consolidada de sanciones de la ONU.",
  opensanctions: "Sanciones y PEP en OpenSanctions.",
  ohmyfin: "Sanciones y riesgo en OhMyFin (requiere login).",
  sanciones_canada: "Lista de sanciones de Canadá.",
  sanciones_europa: "Lista de sanciones de la Unión Europea.",
  sanciones_reino_unido: "Lista de sanciones del Reino Unido.",
  sanciones_australia: "Lista de sanciones de Australia.",
  banco_mundial: "Firmas e individuos inelegibles del Banco Mundial.",
  interpol: "Notificaciones y antecedentes en INTERPOL.",
  dea: "Antecedentes en la DEA (EE. UU.).",
  [DD_MATRIZ_LISTA_OTROS]: "Otra evidencia relevante no cubierta arriba.",
};

/** Ayuda en los criterios con pregunta en positivo (central de riesgo, bancarizado). */
export const DD_MATRIZ_PREGUNTA_POSITIVA_AYUDA = "Pregunta en positivo: SI es lo esperado; NO es hallazgo.";

/**
 * Fuente oficial de cada criterio. `consultaParam` solo se usa en portales
 * que aceptan el nombre/documento por query string.
 */
export const DD_MATRIZ_LISTA_URLS: Record<
  string,
  { url: string; consultaParam?: string; automatizable?: boolean; inputSelector?: string }
> = {
  indecopi: {
    url: "https://enlinea.indecopi.gob.pe/miraaquienlecompras/#/busqueda-simple",
  },
  ofac: {
    url: "https://sanctionssearch.ofac.treas.gov/Default.aspx",
    inputSelector: "#ctl00_MainContent_txtLastName",
  },
  [DD_MATRIZ_LISTA_OSCE]: { url: "https://www.osce.gob.pe/consultasenlinea/inhabilitados/" },
  naciones_unidas: { url: "https://scsanctions.un.org/consolidated" },
  opensanctions: {
    url: "https://www.opensanctions.org/search/",
    consultaParam: "?q=",
  },
  ohmyfin: { url: "https://app.ohmyfin.ai/sanctions", automatizable: false },
  sanciones_reino_unido: {
    url: "https://search-uk-sanctions-list.service.gov.uk/",
    inputSelector: "#search",
  },
  sanciones_canada: {
    url: "https://www.international.gc.ca/world-monde/international_relations-relations_internationales/sanctions/consolidated-consolide.aspx?lang=eng",
    inputSelector: "",
  },
  sanciones_europa: {
    url: "https://webgate.ec.europa.eu/fsd/fsf/public/files/pdfFullSanctionsList/content?token=dG9rZW4tMjAxNw",
  },
  sanciones_australia: {
    url: "https://www.dfat.gov.au/sites/default/files/Australian_Sanctions_Consolidated_List.xlsx",
  },
  banco_mundial: {
    url: "https://www.worldbank.org/en/projects-operations/procurement/debarred-firms",
    /* El buscador de la tabla es #category (el resto de inputs son del encabezado del sitio). */
    inputSelector: "#category",
  },
  interpol: {
    url: "https://www.interpol.int/en/How-we-work/Notices/Red-Notices/View-Red-Notices",
  },
  dea: {
    url: "https://www.dea.gov/fugitives/all",
    consultaParam: "?keywords=",
    inputSelector: '#views-exposed-form-fugitives-listing-default input[name="keywords"]',
  },
};

/**
 * Filas de "6. Observaciones y Conclusiones" del informe: cada una reune las observaciones de
 * sus criterios (codigos de lista).
 */
export const DD_INFORME_GRUPOS_OBSERVACION = {
  PEP: ["peps_prp_empresa", "peps_prp_persona"],
  OEFA: ["oefa"],
  OSCE: [DD_MATRIZ_LISTA_OSCE],
  INDECOPI: ["indecopi"],
  LAVADO: ["corrupcion_empresa", "corrupcion_persona"],
  OTROS: [DD_MATRIZ_LISTA_OTROS],
} as const satisfies Record<string, readonly string[]>;
export type DdInformeGrupoObservacion = keyof typeof DD_INFORME_GRUPOS_OBSERVACION;

/**
 * Criterios cuya observacion va en un «Detallar» del informe oficial (FRM-LOG-104), con cualquier
 * valor: conflicto de interes (seccion 3) y central de riesgo de la empresa (3.2 Sentinell).
 */
export const DD_INFORME_CRITERIOS_DETALLAR = {
  CONFLICTO_INTERES: "conflicto_interes",
  CENTRAL_RIESGO: "central_riesgo_empresa",
} as const;

/** Limites de la matriz. */
export const DD_MATRIZ_OBSERVACION_MAX = 2000;
export const DD_MATRIZ_FINAL_COMENTARIO_MAX = 1000;
/** Observacion por criterio: limite general y limite ampliado para los criterios con detalle largo. */
export const DD_MATRIZ_LISTA_OBSERVACION_MAX = 2000;
export const DD_MATRIZ_LISTA_OBSERVACION_EXTENDIDA_MAX = 20000;
/** Criterios (codigo de lista) cuya observacion admite el limite ampliado: OEFA, OSCE, INDECOPI, lavado/corrupcion y Otros. */
export const DD_MATRIZ_CRITERIOS_OBSERVACION_EXTENDIDA: readonly string[] = [
  "oefa",
  DD_MATRIZ_LISTA_OSCE,
  "indecopi",
  "corrupcion_empresa",
  "corrupcion_persona",
  DD_MATRIZ_LISTA_OTROS,
];

/* ================================================================
   Asistente de observaciones del criterio (editor del vinculo)
   ================================================================ */

/** Criterios donde SIG puede pedir a la IA la observacion a partir de la evidencia: OEFA, OSCE, INDECOPI, lavado/corrupcion y Otros. */
export const DD_MATRIZ_CRITERIOS_ASISTENTE: readonly string[] = [
  ...DD_INFORME_GRUPOS_OBSERVACION.OEFA,
  ...DD_INFORME_GRUPOS_OBSERVACION.OSCE,
  ...DD_INFORME_GRUPOS_OBSERVACION.INDECOPI,
  ...DD_INFORME_GRUPOS_OBSERVACION.LAVADO,
  ...DD_INFORME_GRUPOS_OBSERVACION.OTROS,
];

/** Como llega la evidencia a la IA: el archivo completo o solo el texto que saca el OCR del servidor. */
export const DD_ASISTENTE_MODOS = {
  IA: "ia",
  OCR: "ocr",
} as const;
export type DdAsistenteModo = (typeof DD_ASISTENTE_MODOS)[keyof typeof DD_ASISTENTE_MODOS];

export const DD_ASISTENTE_MODO_LABELS: Record<DdAsistenteModo, string> = {
  [DD_ASISTENTE_MODOS.IA]: "Ayúdate con IA",
  [DD_ASISTENTE_MODOS.OCR]: "OCR + prompt",
};

export const DD_ASISTENTE_MODO_AYUDAS: Record<DdAsistenteModo, string> = {
  [DD_ASISTENTE_MODOS.IA]: "La IA lee el documento completo (PDF o imagen) y responde tu indicación.",
  [DD_ASISTENTE_MODOS.OCR]: "El servidor extrae el texto con OCR y la IA solo recibe ese texto para responder tu indicación.",
};

/** Como se obtuvo el texto de cada evidencia. */
export const DD_ASISTENTE_METODOS_TEXTO = {
  TEXTO_PDF: "texto_pdf",
  OCR: "ocr",
  DOCX: "docx",
} as const;
export type DdAsistenteMetodoTexto = (typeof DD_ASISTENTE_METODOS_TEXTO)[keyof typeof DD_ASISTENTE_METODOS_TEXTO];

export const DD_ASISTENTE_METODO_TEXTO_LABELS: Record<DdAsistenteMetodoTexto, string> = {
  [DD_ASISTENTE_METODOS_TEXTO.TEXTO_PDF]: "texto del PDF",
  [DD_ASISTENTE_METODOS_TEXTO.OCR]: "OCR",
  [DD_ASISTENTE_METODOS_TEXTO.DOCX]: "texto del Word",
};

/** Tipos de archivo que se envian tal cual a la IA (modo IA). El Word se convierte a texto antes. */
export const DD_ASISTENTE_MIME = {
  PDF: "application/pdf",
  PNG: "image/png",
  JPEG: "image/jpeg",
  DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;
export const DD_ASISTENTE_MIME_ARCHIVO_IA: readonly string[] = [
  DD_ASISTENTE_MIME.PDF,
  DD_ASISTENTE_MIME.PNG,
  DD_ASISTENTE_MIME.JPEG,
];
export const DD_ASISTENTE_MIME_IMAGEN: readonly string[] = [DD_ASISTENTE_MIME.PNG, DD_ASISTENTE_MIME.JPEG];

/**
 * Limites del asistente. CloudFront corta la respuesta del origen a los 60 s: OCR + IA deben
 * terminar antes (25 s + 25 s) y el modo IA con archivos en 45 s.
 */
export const DD_ASISTENTE = {
  PROMPT_MIN: 3,
  PROMPT_MAX: 1000,
  ARCHIVOS_MAX: 5,
  BYTES_MAX: 15 * 1024 * 1024,
  OCR_PAGINAS_MAX: 10,
  OCR_IDIOMAS: "spa+eng",
  OCR_DPI: 200,
  /** Si el PDF trae menos texto que esto por pagina, se considera escaneado y pasa por OCR. */
  TEXTO_PDF_MIN_POR_PAGINA: 40,
  /** Texto maximo (OCR) que se envia a la IA. */
  TEXTO_MAX: 60_000,
  TIMEOUT_IA_ARCHIVOS_MS: 45_000,
  TIMEOUT_IA_TEXTO_MS: 25_000,
  TIMEOUT_OCR_MS: 25_000,
  MAX_TOKENS_RESPUESTA: 8_192,
  /** Si un modelo no responde en este tiempo, se lanza en paralelo el siguiente y gana la primera respuesta. */
  ESCALON_RESPALDO_MS: 6_000,
  LIMITE_POR_VENTANA: 10,
  VENTANA_MS: 60_000,
  ACCION_AUDITORIA: "matriz_asistente",
} as const;

/** Indicaciones de ejemplo que el usuario puede tomar con un clic. */
export const DD_ASISTENTE_SUGERENCIAS: readonly string[] = [
  "Lee el documento y dame un resumen.",
  "¿Registra sanciones, multas o procesos? Detalla número, fecha, motivo y estado.",
  "¿Aparece el nombre o documento del vínculo? Indica en qué parte.",
];

/**
 * Modelos por defecto (se cambian con GEMINI_ASISTENTE_MODEL, GEMINI_ASISTENTE_MODELOS_RESPALDO y
 * OPENAI_ASISTENTE_MODEL). Si el principal esta saturado (503/429) o no responde a tiempo, se usa el
 * respaldo dentro del mismo plazo. En nov-2026 gemini-3.8-flash, 3.7-flash y a ratos 3.6/3.5-flash no
 * respondian por alta demanda; 3.5-flash-lite si.
 */
export const DD_ASISTENTE_MODELOS_DEFECTO = {
  GEMINI: "gemini-3.6-flash",
  GEMINI_RESPALDO: "gemini-3.5-flash,gemini-3.5-flash-lite",
  OPENAI: "gpt-4o-mini",
} as const;

export const DD_ASISTENTE_MENSAJES = {
  SIN_PERMISO: "Solo SIG puede usar el asistente de observaciones.",
  CRITERIO_NO_HABILITADO: "El asistente solo está disponible para OEFA, OSCE, INDECOPI, lavado/corrupción y Otros.",
  CRITERIO_NO_APLICA: "Este criterio no aplica al vínculo.",
  SIN_EVIDENCIA: "Sube o automatiza una evidencia en este criterio antes de usar el asistente.",
  EVIDENCIA_AJENA: "La evidencia elegida no pertenece a este criterio.",
  TAMANO_EXCEDIDO: "Las evidencias elegidas superan el tamaño máximo para el asistente.",
  FORMATO_NO_SOPORTADO: "Formato de evidencia no soportado por el asistente.",
  IA_NO_DISPONIBLE: "El asistente de IA no está configurado en este entorno.",
  DESHABILITADO: "El asistente de IA está deshabilitado en Configuración de Debida Diligencia (Reglas de evaluación).",
  IA_SATURADA: "La IA está saturada o tardó demasiado en responder. Intenta nuevamente en unos minutos.",
  OCR_NO_DISPONIBLE: "El OCR no está instalado en este entorno.",
  SIN_TEXTO: "No se pudo leer texto de las evidencias elegidas.",
  SIN_RESPUESTA: "La IA no devolvió una respuesta. Intenta nuevamente o ajusta la indicación.",
  LIMITE: "Demasiadas consultas al asistente. Espera un minuto e intenta nuevamente.",
  REVISAR: "Texto agregado a la observación. Revísalo antes de guardar.",
} as const;

/** Adjuntos por vinculo, sumando TODOS los criterios y sustentos (hay empresas con mas de 100 resoluciones de OEFA). */
export const DD_MATRIZ_ADJUNTOS_MAX = 200;
/** Peso maximo de cada adjunto de la matriz (las resoluciones de OEFA llegan a 20 MB). El cliente sigue en DD_DOCUMENTO_MAX_BYTES. */
export const DD_MATRIZ_ADJUNTO_MAX_BYTES = 25 * BYTES_POR_MB;
export const DD_MATRIZ_PER_PAGE_DEFAULT = 10;
export const DD_MATRIZ_EVAL_PER_PAGE_MAX = 100;
/** Maximo de vinculos por exportacion a Excel. */
export const DD_MATRIZ_EXPORT_MAX = 5000;
/** Caracteres por celda al exportar (Excel admite hasta 32767). */
export const DD_MATRIZ_EXCEL_CELDA_MAX = 32000;

/** Filtros de la lista de la matriz de evaluacion. */
export const DD_MATRIZ_FILTRO_TODOS = "todos";

/** Filtro de vigencia de la Matriz DD (solo DD aprobadas): mismas reglas que la bandeja DD anterior. */
export const DD_MATRIZ_FILTRO_VIGENCIA = {
  POR_VENCER: "por_vencer",
  VENCIDA: "vencida",
  REVALIDACION_PENDIENTE: "revalidacion_pendiente",
} as const;
export type DdMatrizFiltroVigencia = (typeof DD_MATRIZ_FILTRO_VIGENCIA)[keyof typeof DD_MATRIZ_FILTRO_VIGENCIA];
export const DD_MATRIZ_FILTRO_VIGENCIA_LABELS: Record<DdMatrizFiltroVigencia, string> = {
  [DD_MATRIZ_FILTRO_VIGENCIA.POR_VENCER]: "Por vencer",
  [DD_MATRIZ_FILTRO_VIGENCIA.VENCIDA]: "Vencidas",
  [DD_MATRIZ_FILTRO_VIGENCIA.REVALIDACION_PENDIENTE]: "Revalidación pendiente",
};
export const DD_MATRIZ_FILTRO_SIN_EVALUAR = "sin_evaluar";
export const DD_MATRIZ_FILTRO_SIN_PAIS = "sin_pais";

/** Atajos del filtro por fecha de ingreso de la matriz. */
export const DD_MATRIZ_FILTRO_FECHA = {
  TODOS: "todos",
  HOY: "hoy",
  AYER: "ayer",
  SEMANA: "semana",
  MES: "mes",
  RANGO: "rango",
} as const;
export type DdMatrizFiltroFecha = (typeof DD_MATRIZ_FILTRO_FECHA)[keyof typeof DD_MATRIZ_FILTRO_FECHA];

export const DD_MATRIZ_FILTRO_FECHA_LABELS: Record<DdMatrizFiltroFecha, string> = {
  [DD_MATRIZ_FILTRO_FECHA.TODOS]: "Todas",
  [DD_MATRIZ_FILTRO_FECHA.HOY]: "Hoy",
  [DD_MATRIZ_FILTRO_FECHA.AYER]: "Ayer",
  [DD_MATRIZ_FILTRO_FECHA.SEMANA]: "Últimos 7 días",
  [DD_MATRIZ_FILTRO_FECHA.MES]: "Este mes",
  [DD_MATRIZ_FILTRO_FECHA.RANGO]: "Rango de fechas",
};

/** Valor centinela de los Select de la matriz para "sin seleccionar" (Radix no admite ""). */
export const DD_MATRIZ_SIN_VALOR = "__sin_valor__";

export const DD_MATRIZ_ADJUNTO_CATEGORIA_LABELS: Record<DdMatrizAdjuntoCategoria, string> = {
  [DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_INFORME]: "Informe de SIG",
  [DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_SUSTENTO]: "Sustento de SIG",
  [DD_MATRIZ_ADJUNTO_CATEGORIAS.REPUTACIONAL_SUSTENTO]: "Sustento reputacional",
  [DD_MATRIZ_ADJUNTO_CATEGORIAS.COMPLIANCE_SUSTENTO]: "Sustento de Compliance",
};

/** Formatos admitidos al adjuntar informe o sustento. */
export const DD_MATRIZ_ADJUNTO_EXTENSIONES = ["pdf", "jpg", "jpeg", "png", "docx"] as const;
export const DD_MATRIZ_ADJUNTO_ACCEPT = DD_MATRIZ_ADJUNTO_EXTENSIONES.map((extension) => `.${extension}`).join(",");

/** Evidencias que se listan en linea por criterio; el resto va en un modal con la lista completa. */
export const DD_MATRIZ_EVIDENCIAS_VISIBLES = 3;

/** Prefijo de las categorias de evidencia por criterio (`criterio_<codigo>`). */
export const DD_MATRIZ_CRITERIO_PREFIJO = "criterio_";

/** Estados de la automatizacion general de evidencias de un vinculo. */
export const DD_AUTOMATIZACION_ESTADOS = {
  EN_CURSO: "en_curso",
  COMPLETADA: "completada",
  CON_ERRORES: "con_errores",
} as const;
export type DdAutomatizacionEstado =
  (typeof DD_AUTOMATIZACION_ESTADOS)[keyof typeof DD_AUTOMATIZACION_ESTADOS];

/** Evento Pusher (canal privado del usuario) que avisa el termino de la automatizacion general. */
export const DD_AUTOMATIZACION_EVENTO = "dd-automatizacion-finalizada";
/** Cada cuanto consulta el cliente el estado si Pusher no esta disponible (ms). */
export const DD_AUTOMATIZACION_POLL_MS = 4000;
/** Tiempo maximo que se conserva el estado de una automatizacion en memoria (ms). */
export const DD_AUTOMATIZACION_TTL_MS = 30 * 60 * 1000;

/** Tipos de fila del Centro documental. */
export const DD_REPOSITORIO_TIPOS = {
  DOCUMENTO: "documento",
  EVIDENCIA: "evidencia",
} as const;
export type DdRepositorioTipo = (typeof DD_REPOSITORIO_TIPOS)[keyof typeof DD_REPOSITORIO_TIPOS];
export const DD_REPOSITORIO_TIPO_LABELS: Record<DdRepositorioTipo, string> = {
  [DD_REPOSITORIO_TIPOS.DOCUMENTO]: "Documento base",
  [DD_REPOSITORIO_TIPOS.EVIDENCIA]: "Evidencia",
};

/** Tabs de tipologia del Centro documental. */
export const DD_REPOSITORIO_TABS = {
  TODOS: "todos",
  DOCUMENTOS: "documentos",
  EVIDENCIAS: "evidencias",
} as const;
export type DdRepositorioTab = (typeof DD_REPOSITORIO_TABS)[keyof typeof DD_REPOSITORIO_TABS];

/** Areas mostradas en el filtro y en la tabla del Centro documental. */
export const DD_REPOSITORIO_AREAS = {
  DOCUMENTO_BASE: "Documento base",
  SIG: "SIG",
  REPUTACIONAL: "Reputacional",
  LEGAL: "Legal",
  MATRIZ: "Matriz",
} as const;
export type DdRepositorioArea = (typeof DD_REPOSITORIO_AREAS)[keyof typeof DD_REPOSITORIO_AREAS];

export const DD_REPOSITORIO_AREA_OPCIONES: { value: string; label: string }[] = [
  { value: DD_FILTRO_TODAS, label: "Todas las áreas" },
  { value: DD_REPOSITORIO_AREAS.DOCUMENTO_BASE, label: "Documento base" },
  { value: DD_REPOSITORIO_AREAS.SIG, label: "SIG" },
  { value: DD_REPOSITORIO_AREAS.REPUTACIONAL, label: "Reputacional" },
  { value: DD_REPOSITORIO_AREAS.LEGAL, label: "Legal" },
  { value: DD_REPOSITORIO_AREAS.MATRIZ, label: "Matriz" },
];

export const DD_REPOSITORIO_FUENTES = {
  PORTAL: "Portal del expositor",
  EVIDENCIA: "Evidencia de matriz",
  ADJUNTO: "Adjunto de área",
} as const;

export const DD_REPOSITORIO_RESPONSABLE_EXPEDIENTE = "Expediente";

/** Clave del "vinculo" que agrupa los documentos base (no pertenecen a un vinculo de la matriz). */
export const DD_REPOSITORIO_VINCULO_EXPEDIENTE = "__expediente__";
export const DD_REPOSITORIO_VINCULO_EXPEDIENTE_LABEL = "Expediente (documentos base)";


/** Formatos de archivo para filtrar y mostrar iconos. */
export const DD_REPOSITORIO_FORMATOS = {
  PDF: "pdf",
  IMAGEN: "imagen",
  WORD: "word",
  OTRO: "otro",
} as const;
export type DdRepositorioFormato = (typeof DD_REPOSITORIO_FORMATOS)[keyof typeof DD_REPOSITORIO_FORMATOS];
export const DD_REPOSITORIO_FORMATO_LABELS: Record<DdRepositorioFormato, string> = {
  [DD_REPOSITORIO_FORMATOS.PDF]: "PDF",
  [DD_REPOSITORIO_FORMATOS.IMAGEN]: "Imagen",
  [DD_REPOSITORIO_FORMATOS.WORD]: "Word",
  [DD_REPOSITORIO_FORMATOS.OTRO]: "Otro",
};

/** Periodos de carga del filtro por fecha. */
export const DD_REPOSITORIO_PERIODOS = {
  TODO: "todo",
  SIETE_DIAS: "7",
  TREINTA_DIAS: "30",
  NOVENTA_DIAS: "90",
} as const;
export type DdRepositorioPeriodo = (typeof DD_REPOSITORIO_PERIODOS)[keyof typeof DD_REPOSITORIO_PERIODOS];
export const DD_REPOSITORIO_PERIODO_OPCIONES: { value: DdRepositorioPeriodo; label: string; dias: number | null }[] = [
  { value: DD_REPOSITORIO_PERIODOS.TODO, label: "Cualquier fecha", dias: null },
  { value: DD_REPOSITORIO_PERIODOS.SIETE_DIAS, label: "Últimos 7 días", dias: 7 },
  { value: DD_REPOSITORIO_PERIODOS.TREINTA_DIAS, label: "Últimos 30 días", dias: 30 },
  { value: DD_REPOSITORIO_PERIODOS.NOVENTA_DIAS, label: "Últimos 90 días", dias: 90 },
];

/** Agrupaciones de la lista de archivos. */
export const DD_REPOSITORIO_AGRUPACIONES = {
  VINCULO: "vinculo",
  CLASE: "clase",
  AREA: "area",
  NINGUNA: "ninguna",
} as const;
export type DdRepositorioAgrupacion = (typeof DD_REPOSITORIO_AGRUPACIONES)[keyof typeof DD_REPOSITORIO_AGRUPACIONES];
export const DD_REPOSITORIO_AGRUPACION_OPCIONES: { value: DdRepositorioAgrupacion; label: string }[] = [
  { value: DD_REPOSITORIO_AGRUPACIONES.VINCULO, label: "Por vínculo" },
  { value: DD_REPOSITORIO_AGRUPACIONES.CLASE, label: "Por tipo de documento" },
  { value: DD_REPOSITORIO_AGRUPACIONES.AREA, label: "Por área" },
  { value: DD_REPOSITORIO_AGRUPACIONES.NINGUNA, label: "Sin agrupar" },
];

/** Ordenes de la lista de archivos. */
export const DD_REPOSITORIO_ORDENES = {
  RECIENTES: "recientes",
  ANTIGUOS: "antiguos",
  NOMBRE: "nombre",
} as const;
export type DdRepositorioOrden = (typeof DD_REPOSITORIO_ORDENES)[keyof typeof DD_REPOSITORIO_ORDENES];
export const DD_REPOSITORIO_ORDEN_OPCIONES: { value: DdRepositorioOrden; label: string }[] = [
  { value: DD_REPOSITORIO_ORDENES.RECIENTES, label: "Más recientes" },
  { value: DD_REPOSITORIO_ORDENES.ANTIGUOS, label: "Más antiguos" },
  { value: DD_REPOSITORIO_ORDENES.NOMBRE, label: "Nombre (A-Z)" },
];

/** Un archivo cargado hace menos de estas horas se marca como "Nuevo". */
export const DD_REPOSITORIO_NUEVO_HORAS = 48;
export const DD_REPOSITORIO_EMPRESAS_POR_PAGINA = 8;
export const DD_REPOSITORIO_SKELETON_ROWS = 8;
export const DD_REPOSITORIO_SKELETON_COLUMNS = 7;
export const DD_REPOSITORIO_IMPORT_EXTENSIONES = {
  PDF: "pdf",
  ZIP: "zip",
  XLSX: "xlsx",
} as const;
export const DD_REPOSITORIO_IMPORT_FORMATOS = DD_MATRIZ_ADJUNTO_EXTENSIONES.map((extension) => `.${extension}`) as readonly string[];
export const DD_REPOSITORIO_IMPORT_ACCEPT = DD_REPOSITORIO_IMPORT_FORMATOS.join(",");
export const DD_REPOSITORIO_IMPORT_MAX_VISIBLES = 5;
export const DD_REPOSITORIO_IMPORT_NOMENCLATURA = "01. [nombre] [concepto] [RUC/DNI]";
/** Archivos por carga en «Importar carpeta»: igual al tope por vinculo, para subirlo de una sola vez. */
export const DD_REPOSITORIO_IMPORT_MAX_ARCHIVOS = DD_MATRIZ_ADJUNTOS_MAX;

export const DD_REPOSITORIO_IMPORT_CATEGORIAS = [
  { value: DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_SUSTENTO, label: DD_MATRIZ_ADJUNTO_CATEGORIA_LABELS[DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_SUSTENTO] },
  { value: DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_INFORME, label: DD_MATRIZ_ADJUNTO_CATEGORIA_LABELS[DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_INFORME] },
  { value: DD_MATRIZ_ADJUNTO_CATEGORIAS.REPUTACIONAL_SUSTENTO, label: DD_MATRIZ_ADJUNTO_CATEGORIA_LABELS[DD_MATRIZ_ADJUNTO_CATEGORIAS.REPUTACIONAL_SUSTENTO] },
  { value: DD_MATRIZ_ADJUNTO_CATEGORIAS.COMPLIANCE_SUSTENTO, label: DD_MATRIZ_ADJUNTO_CATEGORIA_LABELS[DD_MATRIZ_ADJUNTO_CATEGORIAS.COMPLIANCE_SUSTENTO] },
  ...DD_MATRIZ_LISTAS.map((lista) => ({
    value: `${DD_MATRIZ_CRITERIO_PREFIJO}${lista.codigo}`,
    label: `Criterio: ${lista.label}`,
  })),
] as const;

/** Ayuda para que el clasificador distinga sustentos generales de criterios. */
export const DD_REPOSITORIO_IMPORT_CATEGORIA_AYUDAS: Record<string, string> = {
  [DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_INFORME]:
    "Informe consolidado de la evaluacion SIG, no una consulta individual de lista.",
  [DD_MATRIZ_ADJUNTO_CATEGORIAS.SIG_SUSTENTO]:
    "Sustento general de SIG sin una lista restrictiva identificable en el nombre.",
  [DD_MATRIZ_ADJUNTO_CATEGORIAS.REPUTACIONAL_SUSTENTO]:
    "Publicaciones de prensa, portales periodisticos, noticias, web o antecedentes reputacionales.",
  [DD_MATRIZ_ADJUNTO_CATEGORIAS.COMPLIANCE_SUSTENTO]:
    "Documentos legales o societarios: certificado de existencia, ficha RUC, SUNAT, poderes, DNI, pasaporte, representante legal o documento de identidad.",
  [`${DD_MATRIZ_CRITERIO_PREFIJO}central_riesgo_empresa`]:
    "Reporte de central de riesgo o Sentinell correspondiente a la empresa nacional.",
  [`${DD_MATRIZ_CRITERIO_PREFIJO}central_riesgo_persona`]:
    "Reporte de central de riesgo o Sentinell correspondiente a una persona nacional (representante o beneficiario).",
};

/* ===== Importacion de DD desde el Excel de respuestas del formulario (Google Forms) ===== */

/**
 * Encabezados de la matriz oficial que identifican a la empresa y a sus vinculos
 * (los escribe el export de la matriz).
 */
export const DD_MATRIZ_EXCEL_ENCABEZADOS = {
  RAZON_SOCIAL: "RAZON SOCIAL EMPRESA / PERSONA",
  RUC: "RUC / ID",
  AMBITO: "EMPRESA NACIONAL O EXTRANJERA",
  NACIONALIDAD: "NACIONALIDAD",
  ACTIVIDAD: "ACTIVIDAD ECONÓMICA",
  FECHA_INICIO: "FECHA INICIO DE ACTIVIDADES",
  ESTADO_CONTRIBUYENTE: "ESTADO DE CONTRIBUYENTE",
  DIRECCION: "DIRECCIÓN LEGAL",
  HISTORIAL: "HISTORIAL CON IIMP",
  BENEFICIO: "BENEFICIO MUTUO",
  MOTIVO: "MOTIVO DE LA EVALUACIÓN",
  EVENTO: "EVENTO O PROYECTO ASOCIADO",
  PERSONA: "REPRESENTANTE LEGAL / OTRAS PERSONAS o EMPRESAS VINCULAS",
  PERSONA_DOCUMENTO: "DOCUMENTO DE IDENTIDAD",
  PERSONA_NACIONALIDAD: "NACIONALIDAD (PERSONA)",
  PERSONA_CARGO: "CARGO",
} as const;

export type DdMatrizExcelEncabezado = (typeof DD_MATRIZ_EXCEL_ENCABEZADOS)[keyof typeof DD_MATRIZ_EXCEL_ENCABEZADOS];

/** Columnas del Excel de respuestas del formulario de debida diligencia. */
export const DD_FORMULARIO_COLUMNAS = {
  FECHA: "fecha",
  ACEPTA_DATOS: "aceptaDatos",
  ACEPTA_VERIFICACION: "aceptaVerificacion",
  RELACION: "relacion",
  RAZON_SOCIAL: "razonSocial",
  DOCUMENTO: "documento",
  PAIS: "pais",
  ACTIVIDAD: "actividad",
  ACTIVIDAD_OTRO: "actividadOtro",
  REPRESENTANTE_NOMBRE: "representanteNombre",
  REPRESENTANTE_DOCUMENTO: "representanteDocumento",
  REPRESENTANTE_NACIONALIDAD: "representanteNacionalidad",
  BENEFICIARIOS: "beneficiarios",
  DOC_FICHA_RUC: "docFichaRuc",
  DOC_PODERES: "docPoderes",
  DOC_IDENTIDAD: "docIdentidad",
  DOC_DECLARACION: "docDeclaracion",
  EMAIL: "email",
} as const;
export type DdFormularioColumna = (typeof DD_FORMULARIO_COLUMNAS)[keyof typeof DD_FORMULARIO_COLUMNAS];

export interface DdFormularioColumnaDef {
  columna: DdFormularioColumna;
  /** Nombre corto para mensajes e instrucciones. */
  etiqueta: string;
  /** Encabezado exacto del formulario (lo escribe el formato vacio). */
  encabezado: string;
  /**
   * Frase (texto normalizado) que identifica la columna aunque cambie el numero de la
   * pregunta. Manda la columna que empieza con la frase; si ninguna, la primera que la contiene.
   */
  clave: string;
  obligatoria: boolean;
  /** Documento de la DD que trae el link de Google Drive de la columna. */
  documento?: DdDocumentoTipo;
  /** Ancho sugerido en el formato vacio. */
  ancho: number;
  /** Guia para llenar la columna (hoja Instrucciones del formato). */
  guia: string;
  ejemplo: string;
}

/** Columnas del formulario, en su orden. Solo razon social e identificador fiscal son obligatorias. */
export const DD_FORMULARIO_COLUMNAS_DEF: readonly DdFormularioColumnaDef[] = [
  {
    columna: DD_FORMULARIO_COLUMNAS.FECHA,
    etiqueta: "Marca temporal",
    encabezado: "Marca temporal",
    clave: "MARCA TEMPORAL",
    obligatoria: false,
    ancho: 20,
    guia: "Fecha y hora de la respuesta (hora de Lima). Si el RUC respondió varias veces, manda la más reciente.",
    ejemplo: "01/10/2026 17:02:51",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.ACEPTA_DATOS,
    etiqueta: "Acepta tratamiento de datos",
    encabezado:
      "1. Acepto que el IIMP, trate los datos personales compartidos con la finalidad de gestionar mi participación en los eventos del IIMP. Estoy informado/a de que puedo ejercer mis derechos ARCO.",
    clave: "TRATE LOS DATOS PERSONALES",
    obligatoria: false,
    ancho: 18,
    guia: "Consentimiento de tratamiento de datos personales.",
    ejemplo: "Sí, acepto",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.ACEPTA_VERIFICACION,
    etiqueta: "Acepta DD reforzada",
    encabezado:
      "2. Acepta que el IIMP podrá aplicar debida diligencia reforzada, cuando el perfil de riesgo de la contraparte así lo justifique.",
    clave: "APLICAR DEBIDA DILIGENCIA REFORZADA",
    obligatoria: false,
    ancho: 18,
    guia: "Consentimiento de debida diligencia reforzada.",
    ejemplo: "Sí, acepto",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.RELACION,
    etiqueta: "Tipo de relación comercial",
    encabezado: "3. Tipo de relación comercial o vinculo con el IIMP",
    clave: "TIPO DE RELACION COMERCIAL",
    obligatoria: false,
    ancho: 26,
    guia: "Uno o varios separados por coma: Auspiciador, Exhibidor, Asociado Adherente, Media Partner, Proveedor, Alquileres u Otro.",
    ejemplo: "Auspiciador, Exhibidor",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.RAZON_SOCIAL,
    etiqueta: "Razón social",
    encabezado: "4. Razón social:",
    clave: "RAZON SOCIAL",
    obligatoria: true,
    ancho: 36,
    guia: "Razón social de la empresa, o nombres y apellidos si es persona natural.",
    ejemplo: "MINERA ANDINA S.A.C.",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.DOCUMENTO,
    etiqueta: "Identificador fiscal",
    encabezado: "5. Identificador Fiscal (RUC en caso de empresa peruana):",
    clave: "IDENTIFICADOR FISCAL",
    obligatoria: true,
    ancho: 18,
    guia: "RUC de 11 dígitos si es peruana; si es extranjera, su identificador fiscal (letras y números). Persona natural: su DNI.",
    ejemplo: "20123456789",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.PAIS,
    etiqueta: "País de constitución",
    encabezado: "6. País de constitución de la empresa:",
    clave: "PAIS DE CONSTITUCION",
    obligatoria: false,
    ancho: 16,
    guia: "País de constitución de la empresa.",
    ejemplo: "PERÚ",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.ACTIVIDAD,
    etiqueta: "Actividad económica",
    encabezado: "7. Actividad económica principal:",
    clave: "ACTIVIDAD ECONOMICA PRINCIPAL",
    obligatoria: false,
    ancho: 30,
    guia: "Una de las opciones del formulario. Si no está en la lista, escribe «Otro» y detállala en la columna siguiente.",
    ejemplo: "Productos y equipos manufacturados",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.ACTIVIDAD_OTRO,
    etiqueta: "Detalle de la actividad (Otro)",
    encabezado: 'En caso de haber marcado "otro" en la pregunta anterior, indicar cual:',
    clave: "INDICAR CUAL",
    obligatoria: false,
    ancho: 30,
    guia: "Detalle de la actividad cuando es «Otro».",
    ejemplo: "Alquiler y venta de andamios",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.REPRESENTANTE_NOMBRE,
    etiqueta: "Representante legal",
    encabezado: "8. Nombre completo del Representante Legal:",
    clave: "NOMBRE COMPLETO DEL REPRESENTANTE LEGAL",
    obligatoria: false,
    ancho: 30,
    guia: "Nombres y apellidos del representante legal.",
    ejemplo: "JUAN PÉREZ GÓMEZ",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.REPRESENTANTE_DOCUMENTO,
    etiqueta: "Documento del representante",
    encabezado: "9. Número de documento de identidad del Representante Legal (DNI o Carnet)",
    clave: "NUMERO DE DOCUMENTO DE IDENTIDAD DEL REPRESENTANTE",
    obligatoria: false,
    ancho: 18,
    guia: "Un solo documento: DNI, carnet de extranjería o pasaporte.",
    ejemplo: "45123456",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.REPRESENTANTE_NACIONALIDAD,
    etiqueta: "Nacionalidad del representante",
    encabezado: "10. Nacionalidad de Representante Legal:",
    clave: "NACIONALIDAD DE REPRESENTANTE LEGAL",
    obligatoria: false,
    ancho: 16,
    guia: "Nacionalidad del representante legal.",
    ejemplo: "Peruana",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.BENEFICIARIOS,
    etiqueta: "Beneficiarios (10% o más)",
    encabezado:
      "11. Indique las personas naturales o jurídicas que posean directa o indirectamente el 10% o más de participación en la empresa. (deben consignar Nombres o Razón Social / Documento de identidad o Identificación fiscal / Nacionalidad / % participación), esta información debe ser consignada una tras otra, según el número de personas naturales y jurídicas.",
    clave: "10 O MAS DE PARTICIPACION",
    obligatoria: false,
    ancho: 50,
    guia: "Una persona o empresa por línea: Nombre / Documento / Nacionalidad / % participación. Lo que no se pueda leer queda como aviso para cargarlo a mano.",
    ejemplo: "ANA TORRES RÍOS / 41234567 / PERUANA / 60%",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.DOC_FICHA_RUC,
    etiqueta: "Ficha RUC",
    encabezado: "12. Adjuntar Ficha RUC o Identificación Fiscal con antigüedad menor de 3 meses",
    clave: "ADJUNTAR FICHA RUC",
    obligatoria: false,
    documento: DD_DOCUMENTOS.FICHA_RUC,
    ancho: 40,
    guia: "Link de Google Drive del archivo.",
    ejemplo: "https://drive.google.com/open?id=…",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.DOC_PODERES,
    etiqueta: "Vigencia de poderes",
    encabezado: "13. Adjuntar Vigencia de poderes del Representante Legal  con antigüedad menor de 3 meses",
    clave: "VIGENCIA DE PODERES",
    obligatoria: false,
    documento: DD_DOCUMENTOS.PODERES,
    ancho: 40,
    guia: "Link de Google Drive del archivo.",
    ejemplo: "https://drive.google.com/open?id=…",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.DOC_IDENTIDAD,
    etiqueta: "Documento de identidad del representante",
    encabezado: "14. Adjuntar Documento de Identidad del Representante Legal (ambos lados en un solo documento)",
    clave: "ADJUNTAR DOCUMENTO DE IDENTIDAD",
    obligatoria: false,
    documento: DD_DOCUMENTOS.IDENTIDAD_REPRESENTANTE,
    ancho: 40,
    guia: "Link de Google Drive del archivo.",
    ejemplo: "https://drive.google.com/open?id=…",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.DOC_DECLARACION,
    etiqueta: "Declaración jurada de compromiso",
    encabezado: "15. Subir la Declaración Jurada de Compromiso de Actualización de Información. Se adjunta formato.",
    clave: "DECLARACION JURADA DE COMPROMISO",
    obligatoria: false,
    documento: DD_DOCUMENTOS.DECLARACION_JURADA,
    ancho: 40,
    guia: "Link de Google Drive del archivo.",
    ejemplo: "https://drive.google.com/open?id=…",
  },
  {
    columna: DD_FORMULARIO_COLUMNAS.EMAIL,
    etiqueta: "Correo electrónico",
    encabezado: "Dirección de correo electrónico",
    clave: "DIRECCION DE CORREO ELECTRONICO",
    obligatoria: false,
    ancho: 28,
    guia: "Correo de contacto de quien respondió.",
    ejemplo: "contacto@empresa.com",
  },
];

/** Lectura del formulario: valores, alias y limites. */
export const DD_FORMULARIO = {
  /** Google Sheets guarda la marca temporal en hora de Lima (UTC-5, sin horario de verano). */
  UTC_OFFSET_HORAS: -5,
  /** Respuesta afirmativa de los consentimientos ("Sí, acepto"). */
  ACEPTA: "SI",
  /** Respuestas que significan "no hay" (beneficiarios, relacion). Texto normalizado. */
  VALORES_VACIOS: ["NO", "NINGUNO", "NINGUNA", "NO APLICA", "N A", "NA", "NO HAY", "NINGUNO A", "0", "1", "2"],
  /** Variantes del catalogo de actividad economica que trae el formulario. Texto normalizado -> catalogo. */
  ACTIVIDAD_ALIAS: {
    "PRODUCCION DE ENERGIA Y PRODUCTOS DE SERVICIOS PUBLICOS": "Producción de energía y servicios públicos",
    "SERVICIOS PUBLICOS Y SERVICIOS ASOCIADOS": "Servicios públicos y asociados",
  } as Record<string, string>,
  /** Minimo de digitos de un documento de identidad o identificador fiscal escrito en texto libre. */
  MIN_DIGITOS_DOCUMENTO: 6,
  /** Formato vacio con las columnas del formulario. */
  FORMATO_ARCHIVO: "formato-respuestas-formulario-dd.xlsx",
  FORMATO_HOJA_DATOS: "Respuestas de formulario 1",
  FORMATO_HOJA_INSTRUCCIONES: "Instrucciones",
  FORMATO_FILAS: 1000,
  FORMATO_INSTRUCCIONES_TITULO: "CÓMO LLENAR EL FORMATO",
  FORMATO_INSTRUCCIONES_COLUMNAS: ["Columna", "¿Obligatoria?", "Qué poner", "Ejemplo"],
  FORMATO_NOTAS: [
    "Lo normal es subir tal cual el Excel de respuestas del Google Form (Archivo > Descargar > Microsoft Excel). Este formato sirve para cargar respuestas a mano.",
    "Una fila por respuesta (una empresa). No cambies los encabezados de la fila 1: el sistema lee las columnas por su texto.",
    "En cada fila son obligatorios la razón social y el identificador fiscal.",
    "Los documentos van como links de Google Drive: la DD guarda el link y se abre con una cuenta con acceso a la carpeta del formulario.",
    "Si la DD ya existe en el evento, solo se completa lo que está vacío; lo distinto se muestra en la revisión y no se aplica.",
  ],
  OBLIGATORIO: "Obligatorio",
  OPCIONAL: "Opcional",
} as const;

/**
 * Vocabulario para leer el texto libre de beneficiarios y documentos del formulario.
 * Todo en texto normalizado y sin espacios (ver normalizarTexto).
 */
export const DD_FORMULARIO_LECTURA = {
  /** Palabras que rodean un dato y no son parte del nombre ("DNI:", "con", "nacionalidad"...). */
  ETIQUETAS: [
    "DNI", "DNIS", "RUC", "CE", "RUT", "NIF", "NIT", "CUIT", "ACN", "ABN", "CARNET", "CARNE", "EXTRANJERIA",
    "PASAPORTE", "PAS", "DOC", "DOCUMENTO", "IDENTIDAD", "IDENTIFICACION", "IDENTIFICADOR", "FISCAL", "TRIB",
    "TRIBUTARIO", "TRIBUTARIA", "NO", "DOM", "DOMICILIADO", "SIN", "N", "NRO", "NUMERO", "NUM", "ID", "NACIONALIDAD",
    "PAIS", "CONSTITUCION", "PARTICIPACION", "PARTICIPACIONES", "DIRECTA", "INDIRECTA", "ACCIONES", "ACCION",
    "TOTAL", "PORCENTAJE", "NACIONAL", "EXTRANJERA", "EXTRANJERO", "CON", "SU", "Y", "E", "O",
  ],
  /** Conectores que pueden cerrar un fragmento pero tambien empezar un apellido ("De la Cruz"). */
  CONECTORES_FINALES: ["DE", "DEL", "LA", "EL", "LOS", "LAS"],
  /**
   * Prefijos pegados al numero que no son parte del documento ("RUC-20...", "ACN108..."). Son
   * alternativas de una expresion regular; el ultimo es la etiqueta de SUNAT para el documento
   * tributario de un no domiciliado ("DOC.TRIB.NO.DOM.SIN.RUC-1234567-8").
   */
  PREFIJOS_DOCUMENTO: ["RUC", "DNI", "RUT", "NIF", "NIT", "CUIT", "ACN", "ABN", "CE", "DOC\\.TRIB\\.NO\\.DOM\\.SIN\\.RUC"],
  /** Marcas de persona juridica en el nombre (palabras o siglas normalizadas). */
  MARCAS_EMPRESA: [
    "S A", "S A C", "S A A", "S A S", "S R L", "E I R L", "S L", "B V", "N V", "S P A", "L D A", "SA", "SAC", "SAA",
    "SAS", "SRL", "EIRL", "SPA", "BV", "NV", "LTD", "LTDA", "LIMITED", "LIMITADA", "INC", "CORP", "CORPORATION", "GMBH", "AG",
    "HOLDING", "HOLDINGS", "PTY", "LLC", "PLC", "LDA", "COMPANY", "GROUP", "GRUPO", "SOCIEDAD", "INVERSIONES", "CO",
  ],
  /** Inicio de RUC de persona juridica peruana. */
  PREFIJO_RUC_EMPRESA: "20",
  /** Formas societarias escritas completas y su sigla, para comparar razones sociales. */
  FORMAS_SOCIETARIAS: {
    "SOCIEDAD ANONIMA CERRADA": "SAC",
    "SOCIEDAD ANONIMA ABIERTA": "SAA",
    "SOCIEDAD ANONIMA": "SA",
    "SOCIEDAD COMERCIAL DE RESPONSABILIDAD LIMITADA": "SRL",
    "EMPRESA INDIVIDUAL DE RESPONSABILIDAD LIMITADA": "EIRL",
  } as Record<string, string>,
  /** Separador entre la razon social y el nombre comercial ("EMPRESA S.A.C. - MARCA"). */
  SEPARADOR_NOMBRE_COMERCIAL: " - ",
  /** Largo minimo para aceptar que una razon social empieza con la otra. */
  MIN_LARGO_RAZON_SOCIAL: 6,
} as const;

/**
 * Limites del archivo. El proxy de Next corta los cuerpos que superan PROXY_CUERPO_MAX_BYTES;
 * el Excel (con la sobrecarga del multipart) queda muy por debajo.
 */
export const DD_MATRIZ_IMPORTACION = {
  MAX_BYTES: 8 * BYTES_POR_MB,
  MAX_FILAS: 5000,
  EXTENSION: "xlsx",
  ACCEPT: ".xlsx",
  /** Filas iniciales donde se busca la de encabezados (Google Sheets la deja en la 1). */
  FILAS_BUSQUEDA_ENCABEZADO: 10,
  /** Empresas que se muestran por tanda en la revision de la simulacion. */
  PAGINA_REVISION: 50,
  /** SHA-256 en hexadecimal del Excel (dd_importacion.hash). */
  LARGO_HASH: 64,
  /** Empresas registradas parecidas que se ofrecen por cada empresa nueva del Excel. */
  MAX_CANDIDATOS: 3,
  /** Largo maximo del valor de una decision y de la clave de un item (validacion del request). */
  LARGO_DECISION: 80,
  LARGO_CLAVE_ITEM: 120,
  /** Items desmarcables por empresa (datos, vinculos y documentos). */
  MAX_ITEMS_EMPRESA: 60,
} as const;

/** Links de Google Drive (documentos del formulario de DD). */
export const GOOGLE_DRIVE = {
  HOSTS: ["drive.google.com", "docs.google.com"] as readonly string[],
  /** Visor embebible: se ve si la cuenta de Google del navegador tiene acceso al archivo. */
  VISTA_PREVIA: "https://drive.google.com/file/d/{id}/preview",
} as const;

/** Largo maximo de cada columna que llena el importador (se recorta para no romper el lote). */
/**
 * Largo maximo de cada columna de la BD que llena el importador (igual al @db.VarChar del schema;
 * un test lo compara). Un valor mas largo no se importa: recortado seria otro dato.
 */
export const DD_MATRIZ_IMPORT_LARGOS = {
  /** empresa.razon_social */
  RAZON_SOCIAL: 200,
  NOMBRE: 200,
  /** debida_diligencia.representante_documento */
  DOCUMENTO_REPRESENTANTE: 20,
  /** debida_diligencia_beneficiario.documento */
  DOCUMENTO_BENEFICIARIO: 30,
  TIPO_DOCUMENTO: 30,
  NACIONALIDAD: 80,
  PAIS: 80,
  ACTIVIDAD: 120,
  OTRO: 200,
  EMAIL: 200,
  NOMBRE_DOCUMENTO: 250,
  /** Un link mas largo no se guarda: recortado deja de abrir. */
  URL: 500,
  HISTORIAL_DETALLE: 1500,
} as const;

/** Que pasa con el expediente de cada empresa del archivo. */
export const DD_MATRIZ_IMPORT_ACCIONES = {
  CREAR: "crear",
  COMPLETAR: "completar",
  SIN_CAMBIOS: "sin_cambios",
  OMITIR: "omitir",
  /** El usuario decidio no importarla (o la desmarco). */
  NO_IMPORTAR: "no_importar",
} as const;
export type DdMatrizImportAccion = (typeof DD_MATRIZ_IMPORT_ACCIONES)[keyof typeof DD_MATRIZ_IMPORT_ACCIONES];

export const DD_MATRIZ_IMPORT_ACCION_LABELS: Record<DdMatrizImportAccion, string> = {
  [DD_MATRIZ_IMPORT_ACCIONES.CREAR]: "Se crea",
  [DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR]: "Se completa",
  [DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS]: "Sin cambios",
  [DD_MATRIZ_IMPORT_ACCIONES.OMITIR]: "Se omite",
  [DD_MATRIZ_IMPORT_ACCIONES.NO_IMPORTAR]: "No se importa",
};

/** Que pasa con cada vinculo (representante, beneficiario o empresa vinculada) del archivo. */
export const DD_MATRIZ_IMPORT_VINCULO_ACCIONES = {
  NUEVO: "nuevo",
  COMPLETAR: "completar",
  SIN_CAMBIOS: "sin_cambios",
} as const;
export type DdMatrizImportVinculoAccion =
  (typeof DD_MATRIZ_IMPORT_VINCULO_ACCIONES)[keyof typeof DD_MATRIZ_IMPORT_VINCULO_ACCIONES];

export const DD_MATRIZ_IMPORT_VINCULO_ACCION_LABELS: Record<DdMatrizImportVinculoAccion, string> = {
  [DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO]: "Nuevo",
  [DD_MATRIZ_IMPORT_VINCULO_ACCIONES.COMPLETAR]: "Se completa",
  [DD_MATRIZ_IMPORT_VINCULO_ACCIONES.SIN_CAMBIOS]: "Sin cambios",
};

/** Que pasa con cada documento (link de Drive) del archivo. */
export const DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES = {
  NUEVO: "nuevo",
  YA_CARGADO: "ya_cargado",
} as const;
export type DdMatrizImportDocumentoAccion =
  (typeof DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES)[keyof typeof DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES];

export const DD_MATRIZ_IMPORT_DOCUMENTO_ACCION_LABELS: Record<DdMatrizImportDocumentoAccion, string> = {
  [DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO]: "Se agrega",
  [DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.YA_CARGADO]: "Ya cargado",
};

/** Un dato vacio se completa; uno distinto al grabado solo se informa. */
export const DD_MATRIZ_IMPORT_DATO_ACCIONES = {
  COMPLETAR: "completar",
  DIFERENCIA: "diferencia",
} as const;
export type DdMatrizImportDatoAccion =
  (typeof DD_MATRIZ_IMPORT_DATO_ACCIONES)[keyof typeof DD_MATRIZ_IMPORT_DATO_ACCIONES];

/** Campos de la DD y de sus vinculos que el importador puede completar. */
export const DD_MATRIZ_IMPORT_CAMPOS = {
  PAIS: "pais",
  ACTIVIDAD: "actividadEconomica",
  RELACION: "tipoRelacionComercial",
  EMAIL: "email",
  ACEPTA_DATOS: "aceptaDatos",
  ACEPTA_VERIFICACION: "aceptaVerificacion",
  NOMBRE: "nombre",
  DOCUMENTO: "documento",
  NACIONALIDAD: "nacionalidad",
} as const;
export type DdMatrizImportCampo = (typeof DD_MATRIZ_IMPORT_CAMPOS)[keyof typeof DD_MATRIZ_IMPORT_CAMPOS];

export const DD_MATRIZ_IMPORT_CAMPO_LABELS: Record<DdMatrizImportCampo, string> = {
  [DD_MATRIZ_IMPORT_CAMPOS.PAIS]: "País de constitución",
  [DD_MATRIZ_IMPORT_CAMPOS.ACTIVIDAD]: "Actividad económica",
  [DD_MATRIZ_IMPORT_CAMPOS.RELACION]: "Tipo de relación comercial",
  [DD_MATRIZ_IMPORT_CAMPOS.EMAIL]: "Correo de contacto",
  [DD_MATRIZ_IMPORT_CAMPOS.ACEPTA_DATOS]: "Acepta tratamiento de datos",
  [DD_MATRIZ_IMPORT_CAMPOS.ACEPTA_VERIFICACION]: "Acepta DD reforzada",
  [DD_MATRIZ_IMPORT_CAMPOS.NOMBRE]: "Nombre",
  [DD_MATRIZ_IMPORT_CAMPOS.DOCUMENTO]: "Documento de identidad",
  [DD_MATRIZ_IMPORT_CAMPOS.NACIONALIDAD]: "Nacionalidad",
};

/** Estados de una DD del portal que el cliente aun esta llenando: no se tocan. */
export const DD_MATRIZ_IMPORT_ESTADOS_EN_CURSO: readonly string[] = [DD_ESTADOS.BORRADOR, DD_ESTADOS.PENDIENTE];

/** DD con resultado final (APTO / NO APTO): completarla es una decision del usuario. */
export const DD_MATRIZ_IMPORT_ESTADOS_CERRADOS: readonly string[] = [DD_ESTADOS.APROBADA, DD_ESTADOS.RECHAZADA];

/** DD de otro evento que sigue en tramite: crear otra en este evento puede duplicar el trabajo. */
export const DD_MATRIZ_IMPORT_ESTADOS_ACTIVOS: readonly string[] = [
  DD_ESTADOS.PENDIENTE,
  DD_ESTADOS.DOCUMENTACION_RECIBIDA,
  DD_ESTADOS.EN_REVISION,
  DD_ESTADOS.EN_LEGAL,
  DD_ESTADOS.OBSERVADA,
];

/** Situaciones en que el usuario decide que hacer con una empresa del Excel. */
export const DD_MATRIZ_IMPORT_CONFLICTOS = {
  RESPUESTA_REPETIDA: "respuesta_repetida",
  EMPRESA_PARECIDA: "empresa_parecida",
  PORTAL_EN_CURSO: "portal_en_curso",
  DD_CERRADA: "dd_cerrada",
  DD_OTRO_EVENTO: "dd_otro_evento",
} as const;
export type DdMatrizImportConflicto = (typeof DD_MATRIZ_IMPORT_CONFLICTOS)[keyof typeof DD_MATRIZ_IMPORT_CONFLICTOS];

export const DD_MATRIZ_IMPORT_CONFLICTO_LABELS: Record<DdMatrizImportConflicto, string> = {
  [DD_MATRIZ_IMPORT_CONFLICTOS.RESPUESTA_REPETIDA]: "RUC repetido en el Excel",
  [DD_MATRIZ_IMPORT_CONFLICTOS.EMPRESA_PARECIDA]: "Posible empresa duplicada",
  [DD_MATRIZ_IMPORT_CONFLICTOS.PORTAL_EN_CURSO]: "DD del portal en curso",
  [DD_MATRIZ_IMPORT_CONFLICTOS.DD_CERRADA]: "DD cerrada en el evento",
  [DD_MATRIZ_IMPORT_CONFLICTOS.DD_OTRO_EVENTO]: "DD en otro evento",
};

/**
 * Opciones de cada conflicto. USAR_EMPRESA y USAR_FILA llevan su dato tras el separador
 * ("usar_empresa:<id>", "usar_fila:12").
 */
export const DD_MATRIZ_IMPORT_DECISIONES = {
  COMBINAR: "combinar",
  USAR_FILA: "usar_fila",
  USAR_EMPRESA: "usar_empresa",
  CREAR_EMPRESA: "crear_empresa",
  CREAR_DD: "crear_dd",
  COMPLETAR: "completar",
  NO_TOCAR: "no_tocar",
  OMITIR: "omitir",
  NO_IMPORTAR: "no_importar",
} as const;
export type DdMatrizImportDecisionValor = (typeof DD_MATRIZ_IMPORT_DECISIONES)[keyof typeof DD_MATRIZ_IMPORT_DECISIONES];

/** Separador entre la opcion y su dato en el valor de una decision. */
export const DD_MATRIZ_IMPORT_DECISION_SEPARADOR = ":";

/** Como coincide la empresa del Excel con una registrada. */
export const DD_MATRIZ_IMPORT_COINCIDENCIAS = {
  /** Mismo identificador fiscal. */
  EXACTA: "exacta",
  /** El usuario eligio una empresa parecida. */
  ELEGIDA: "elegida",
  /** Candidata por una variante del documento (DNI / RUC 10, digito verificador, ceros). */
  DOCUMENTO: "documento",
  /** Candidata por razon social equivalente. */
  RAZON_SOCIAL: "razon_social",
} as const;
export type DdMatrizImportCoincidencia = (typeof DD_MATRIZ_IMPORT_COINCIDENCIAS)[keyof typeof DD_MATRIZ_IMPORT_COINCIDENCIAS];

/** Pasos del asistente de importacion. */
export const DD_MATRIZ_IMPORT_PASOS = {
  SUBIR: 1,
  VALIDAR: 2,
  DECIDIR: 3,
  SELECCION: 4,
  CONFIRMAR: 5,
  RESULTADO: 6,
} as const;
export type DdMatrizImportPaso = (typeof DD_MATRIZ_IMPORT_PASOS)[keyof typeof DD_MATRIZ_IMPORT_PASOS];

export const DD_MATRIZ_IMPORT_PASO_LABELS: Record<DdMatrizImportPaso, string> = {
  [DD_MATRIZ_IMPORT_PASOS.SUBIR]: "Subir",
  [DD_MATRIZ_IMPORT_PASOS.VALIDAR]: "Validar",
  [DD_MATRIZ_IMPORT_PASOS.DECIDIR]: "Decidir",
  [DD_MATRIZ_IMPORT_PASOS.SELECCION]: "Qué se importa",
  [DD_MATRIZ_IMPORT_PASOS.CONFIRMAR]: "Confirmar",
  [DD_MATRIZ_IMPORT_PASOS.RESULTADO]: "Resultado",
};

/** Excel de observaciones de la validacion (errores, avisos y decisiones). */
export const DD_MATRIZ_IMPORT_OBSERVACIONES = {
  HOJA: "Observaciones",
  ARCHIVO: "observaciones-importacion-dd.xlsx",
  TIPOS: { ERROR: "Error", AVISO: "Aviso", DECISION: "Decisión" },
} as const;

/** Prefijo de la clave de cada item que el usuario puede desmarcar en "Que se importa". */
export const DD_MATRIZ_IMPORT_CLAVES = {
  DATO: "dato",
  VINCULO: "vinculo",
  DOCUMENTO: "documento",
} as const;

export const DD_MATRIZ_IMPORT_MENSAJES = {
  SIN_PERMISO: "Sin permiso para importar vínculos y documentos de debida diligencia",
  EVENTO_REQUERIDO: "Elige el evento donde se importan las debidas diligencias",
  EVENTO_NO_EXISTE: "El evento elegido no existe",
  ARCHIVO_REQUERIDO: "Selecciona el Excel de respuestas del formulario",
  ARCHIVO_FORMATO: "Usa el Excel de respuestas del formulario (.xlsx)",
  ARCHIVO_TAMANO: `El Excel supera el máximo de ${DD_MATRIZ_IMPORTACION.MAX_BYTES / BYTES_POR_MB} MB`,
  ARCHIVO_ILEGIBLE: "No se pudo leer el Excel: revisa que sea un .xlsx válido",
  SIN_HOJAS: "El Excel no tiene hojas",
  SIN_ENCABEZADOS:
    "No se encontraron las columnas «Razón social» e «Identificador Fiscal»: usa el Excel de respuestas del formulario de debida diligencia",
  SIN_FILAS: "El Excel no tiene respuestas para importar",
  DEMASIADAS_FILAS: "El Excel supera el máximo de filas por importación",
  FILA_SIN_DOCUMENTO: "Falta el identificador fiscal de la empresa",
  FILA_SIN_RAZON_SOCIAL: "Falta la razón social de la empresa",
  FILA_DOCUMENTO_INVALIDO: "Identificador fiscal inválido",
  DOCUMENTO_SIN_NUMEROS: "no tiene números",
  RUC_PERUANO_INVALIDO: "una empresa peruana va con RUC de 11 dígitos (o DNI si es persona natural)",
  PORTAL_EN_CURSO: "El cliente aún está llenando su debida diligencia en el portal",
  RESPUESTA_REPETIDA: "El RUC respondió varias veces: manda la respuesta más reciente y las anteriores solo completan lo que falte",
  RAZON_SOCIAL_DISTINTA: "La razón social del Excel es distinta a la registrada; se mantiene la registrada",
  PAIS_NO_RECONOCIDO: "País no reconocido",
  RELACION_NO_RECONOCIDA: "Tipo de relación no reconocido; se registra como «Otro»",
  ACTIVIDAD_NO_RECONOCIDA: "Actividad económica fuera del catálogo; se registra como «Otro»",
  REPRESENTANTE_DOCUMENTO_NO_LEIDO: "No se pudo leer el documento del representante legal; cárgalo a mano",
  REPRESENTANTE_DISTINTO: "El representante legal del Excel es otro; se mantiene el registrado",
  BENEFICIARIO_NO_LEIDO: "Beneficiario sin nombre y documento claros; cárgalo a mano",
  LINK_INVALIDO: "Link de documento no válido",
  RAZON_SOCIAL_LARGA: `La razón social supera los ${DD_MATRIZ_IMPORT_LARGOS.RAZON_SOCIAL} caracteres que admite la empresa: corrígela en el Excel`,
  NO_CABE: "No se importa: es más largo de lo que admite la base de datos",
  EMAIL_INVALIDO: "Correo electrónico no válido; no se importa",
  FORMATO_ERROR: "No se pudo descargar el formato de importación",
  REVISION_REQUERIDA: "Revisa el Excel antes de aplicar la importación",
  ARCHIVO_CAMBIO: "El Excel cambió desde la revisión: vuelve a revisarlo antes de aplicar",
  NADA_QUE_APLICAR: "El Excel no trae nada nuevo para grabar",
  ERROR_GRABAR: "No se pudo grabar esta empresa",
  HISTORIAL_TITULO: "Importado desde el Excel del formulario",
  DECISIONES_INVALIDAS: "Las decisiones de la importación no son válidas: vuelve a revisar el Excel",
  PLAN_CAMBIO: "Cambió algo desde la revisión y hay empresas que necesitan una decisión: vuelve a revisar",
  EMPRESA_PARECIDA: "No hay una empresa con este identificador fiscal, pero sí una parecida ya registrada",
  EMPRESA_YA_ELEGIDA: "Otra respuesta del Excel ya usa esa empresa registrada: elige otra opción",
  DD_CERRADA: "La DD de este evento ya tiene resultado final y el Excel trae datos que le faltan",
  DD_OTRO_EVENTO: "La empresa no tiene DD en este evento, pero sí una en curso o vigente en otro",
  DD_OTRO_EVENTO_INFO: "Tiene otra DD",
  RESPUESTA_ELEGIDA: "Se usa solo la respuesta elegida",
  NO_IMPORTAR: "No se importa por decisión del usuario",
  NO_TOCAR: "DD cerrada: se decidió no tocarla",
  DESMARCADA: "Desmarcada en la revisión",
  NADA_MARCADO: "Todos sus ítems están desmarcados",
} as const;

/** Porcentaje minimo de participacion para declarar un beneficiario final. */
export const DD_PORCENTAJE_PARTICIPACION_MIN = 10;

/** Opciones de registros por pagina en bandejas con paginacion server-side. */
export const PER_PAGE_OPCIONES = [10, 15, 50] as const;

/** Etiquetas legibles del tipo de comprobante (ver TIPOS_COMPROBANTE). */
export const TIPO_COMPROBANTE_LABELS: Record<string, string> = {
  [TIPOS_COMPROBANTE.FACTURA]: "Factura",
  [TIPOS_COMPROBANTE.BOLETA]: "Boleta",
};

/** RUC peruano: 11 digitos. */
export const REGEX_RUC = /^\d{11}$/;

/** DNI peruano: 8 digitos (boleta a persona natural en el API del IIMP). */
export const REGEX_DNI = /^\d{8}$/;

/** Correo electronico simple (validacion de formularios). */
export const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Vigencia y longitud del codigo para verificar el correo de notificaciones. */
export const NOTIFICACION_EMAIL_CODIGO_MINUTOS = 10;
export const NOTIFICACION_EMAIL_CODIGO_LONGITUD = 6;

/**
 * Envio de correos por Resend. La cuenta admite 10 solicitudes por segundo: por encima
 * responde 429 y el correo se pierde. Se envia por debajo del limite y, si aun asi llega
 * un 429 (p. ej. otra instancia enviando a la vez), se reintenta tras la espera indicada.
 */
export const EMAIL_ENVIO = {
  /** Envios permitidos por instancia dentro de la ventana. */
  MAX_POR_VENTANA: 8,
  VENTANA_MS: 1000,
  /** Intentos totales por correo (1 + reintentos ante 429). */
  MAX_INTENTOS: 4,
  /** Espera minima antes de reintentar un 429 sin cabecera `retry-after`. */
  ESPERA_REINTENTO_MS: 1000,
  /** Tope de espera por reintento aunque `retry-after` pida mas. */
  ESPERA_REINTENTO_MAX_MS: 5000,
  /** Codigo HTTP de Resend al superar el limite de solicitudes (o la cuota). */
  HTTP_LIMITE_EXCEDIDO: 429,
  /** Marca del 429 por cuota diaria/mensual agotada: reintentar no sirve. */
  ERROR_CUOTA: "quota_exceeded",
} as const;

/**
 * Nacionalidad o país. Acepta letras Unicode, números y signos de nombres
 * oficiales; los números se conservan por compatibilidad con registros legacy.
 */
export const REGEX_NACIONALIDAD = /^[\p{L}\p{N}\s.'’(),/#-]+$/u;

/** Fecha ISO sin hora (AAAA-MM-DD) que exige el IIMP en el plan de cuotas. */
export const REGEX_FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Tipos de documento de persona en servicio-persona (`id_tipo_documento`). */
export const TIPOS_DOCUMENTO_PERSONA = {
  DNI: "1",
  CARNE_EXTRANJERIA: "4",
  PASAPORTE: "7",
} as const;

export type TipoDocumentoPersona = (typeof TIPOS_DOCUMENTO_PERSONA)[keyof typeof TIPOS_DOCUMENTO_PERSONA];

export const TIPOS_DOCUMENTO_PERSONA_LABELS: Record<string, string> = {
  [TIPOS_DOCUMENTO_PERSONA.DNI]: "DNI",
  [TIPOS_DOCUMENTO_PERSONA.CARNE_EXTRANJERIA]: "Carné de Extranjería",
  [TIPOS_DOCUMENTO_PERSONA.PASAPORTE]: "Pasaporte",
};

/** Tipos de documento de empresa en servicio-persona (`id_tipo_documento`). */
export const TIPOS_DOCUMENTO_EMPRESA = {
  RUC: "6",
  NO_DOMICILIADO: "0",
} as const;

export type TipoDocumentoEmpresa = (typeof TIPOS_DOCUMENTO_EMPRESA)[keyof typeof TIPOS_DOCUMENTO_EMPRESA];

/** Formato del documento de una empresa no domiciliada (RUT/extranjera): alfanumerico hasta 20. */
export const REGEX_DOCUMENTO_EMPRESA = /^[A-Z0-9]{1,20}$/;

export const TIPOS_DOCUMENTO_EMPRESA_LABELS: Record<string, string> = {
  [TIPOS_DOCUMENTO_EMPRESA.RUC]: "RUC",
  [TIPOS_DOCUMENTO_EMPRESA.NO_DOMICILIADO]: "No domiciliado",
};

/**
 * Prefijos de contribuyente del RUC peruano (SUNAT): 10/15/16/17 personas, 20 empresas.
 * Un registro extranjero de 11 digitos (CUIT argentino 30/33, registro sudafricano 04,
 * partida IVA italiana 00...) no los usa.
 */
export const RUC_PERUANO_PREFIJOS = ["10", "15", "16", "17", "20"] as const;

/**
 * Registro de empresa: un RUC peruano no se guarda como RUT/no domiciliado (la empresa
 * quedaria extranjera y se le impondria boleta en reservas y auspicios).
 */
export const EMPRESA_DOCUMENTO_MENSAJES = {
  RUC_PERUANO_COMO_RUT: "Ese documento es un RUC peruano: elige RUC como tipo de documento.",
} as const;

/**
 * Pais de la empresa segun su documento: con RUC peruano es Peru (no se elige); sin RUC
 * peruano (no domiciliada) se elige y no puede ser Peru.
 */
export const EMPRESA_PAIS_MENSAJES = {
  OBLIGATORIO: "Selecciona el país de constitución de la empresa",
  RUC_PERUANO: "Empresa con RUC peruano: el país de constitución es Perú.",
  NO_DOMICILIADA_PERU: "Sin RUC peruano la empresa es extranjera: elige su país de constitución (no puede ser Perú).",
} as const;

/**
 * Datos de facturacion de una solicitud interna que "Actualizar datos" refresca desde la ficha de la empresa
 * (bandejas de Facturacion). `EMAIL_SOLICITANTE` es el correo de contacto de la propia solicitud.
 */
export const CAMPOS_DATOS_FACTURACION = {
  RAZON_SOCIAL: "razonSocial",
  TIPO_DOCUMENTO: "tipoDocumento",
  NUMERO_DOCUMENTO: "numeroDocumento",
  DIRECCION: "direccion",
  TELEFONO: "telefono",
  CONTACTO: "contacto",
  EMAIL: "email",
  REPRESENTANTE_TIPO_DOCUMENTO: "representanteTipoDocumento",
  EMAIL_SOLICITANTE: "emailSolicitante",
} as const;

export type CampoDatosFacturacion = (typeof CAMPOS_DATOS_FACTURACION)[keyof typeof CAMPOS_DATOS_FACTURACION];

export const CAMPOS_DATOS_FACTURACION_LABELS: Record<CampoDatosFacturacion, string> = {
  [CAMPOS_DATOS_FACTURACION.RAZON_SOCIAL]: "Razón social",
  [CAMPOS_DATOS_FACTURACION.TIPO_DOCUMENTO]: "Tipo de documento",
  [CAMPOS_DATOS_FACTURACION.NUMERO_DOCUMENTO]: "Número de documento",
  [CAMPOS_DATOS_FACTURACION.DIRECCION]: "Dirección fiscal",
  [CAMPOS_DATOS_FACTURACION.TELEFONO]: "Teléfono",
  [CAMPOS_DATOS_FACTURACION.CONTACTO]: "Contacto (representante)",
  [CAMPOS_DATOS_FACTURACION.EMAIL]: "Correo de facturación",
  [CAMPOS_DATOS_FACTURACION.REPRESENTANTE_TIPO_DOCUMENTO]: "Tipo de documento del representante",
  [CAMPOS_DATOS_FACTURACION.EMAIL_SOLICITANTE]: "Correo de contacto de la solicitud",
};

/** Codigo de PERU en el catalogo de ubigeo de servicio-persona. */
export const UBIGEO_PAIS_PERU = 75;

/** Pais por defecto de la empresa (ISO 3166-1 alpha-2). */
export const PAIS_DEFAULT = "PE";

/** Codigo ISO 3166-1 alpha-2 de pais. */
export const REGEX_PAIS = /^[A-Z]{2}$/;

/** Codigos del API de reserva del IIMP (doc API-RESERVA-STAND-INTEGRACION.md). */
export const FACTURACION_IIMP = {
  FACTURA: "01",
  BOLETA: "03",
} as const;

export const TIPOS_DOCUMENTO_FACTURACION_IIMP = {
  RUC: "6",
  EXTRANJERA: "0",
  DNI: "1",
  CARNE_EXTRANJERIA: "4",
  PASAPORTE: "7",
} as const;

/** Cargo con el que se registra el contacto de contrato ante el IIMP. */
export const IIMP_CARGO_REPRESENTANTE = "Representante Legal";

/** Acciones registradas en el historial de facturacion (facturacion_historial.accion). */
export const ACCIONES_FACTURACION = {
  AGREGAR_CUOTA: "agregar_cuota",
  ACTUALIZAR_CUOTA: "actualizar_cuota",
  ADJUNTAR_VOUCHER: "adjuntar_voucher",
  PAGAR_CUOTA: "pagar_cuota",
  ADJUNTAR_COMPROBANTE: "adjuntar_comprobante",
  DOCUMENTO_IIMP: "documento_iimp",
  ACTUALIZAR: "actualizar",
  ELIMINAR: "eliminar",
  ELIMINAR_CUOTA: "eliminar_cuota",
  NOTIFICAR_RECORDATORIO: "notificar_recordatorio",
  DIVIDIR_CUOTA: "dividir_cuota",
  EDITAR_CUOTAS: "editar_cuotas",
} as const;

/** Motivo del cambio del cronograma de cuotas en Facturacion (facturacion_cuota_version.motivo). */
export const MAX_MOTIVO_EDICION_CUOTAS = 500;
export const MIN_MOTIVO_EDICION_CUOTAS = 5;

/**
 * Por que una cuota no se puede editar en "Editar cuotas" de Facturacion: ya se cobro, ya tiene factura o ya se pidio
 * su factura. Esas cuotas se conservan tal cual en la version nueva.
 */
export const BLOQUEOS_CUOTA_EDICION = {
  PAGADA: "pagada",
  FACTURADA: "facturada",
  SOLICITADA: "solicitada",
} as const;
export type BloqueoCuotaEdicion = (typeof BLOQUEOS_CUOTA_EDICION)[keyof typeof BLOQUEOS_CUOTA_EDICION];

export const BLOQUEOS_CUOTA_EDICION_LABELS: Record<BloqueoCuotaEdicion, string> = {
  [BLOQUEOS_CUOTA_EDICION.PAGADA]: "Pagada",
  [BLOQUEOS_CUOTA_EDICION.FACTURADA]: "Facturada",
  [BLOQUEOS_CUOTA_EDICION.SOLICITADA]: "Factura solicitada",
};

/**
 * Documentos que sustentan un cambio de cuotas en Facturacion (facturacion_cuota_version.documentos). Hoy solo la
 * adenda firmada; se exige al menos una por cambio.
 */
export const TIPOS_DOCUMENTO_EDICION_CUOTAS = {
  ADENDA: "adenda",
} as const;
export type TipoDocumentoEdicionCuotas = (typeof TIPOS_DOCUMENTO_EDICION_CUOTAS)[keyof typeof TIPOS_DOCUMENTO_EDICION_CUOTAS];

export const TIPOS_DOCUMENTO_EDICION_CUOTAS_LABELS: Record<TipoDocumentoEdicionCuotas, string> = {
  [TIPOS_DOCUMENTO_EDICION_CUOTAS.ADENDA]: "Adenda",
};

/** Adendas por cambio de cuotas: minimo, maximo y formatos (subidos por /api/upload). */
export const MIN_ADENDAS_EDICION_CUOTAS = 1;
export const MAX_ADENDAS_EDICION_CUOTAS = 10;
export const ADENDA_CUOTAS_EXTENSIONES = [".pdf", ".doc", ".docx", ".jpg", ".jpeg", ".png"] as const;
export const ADENDA_CUOTAS_ACCEPT = ADENDA_CUOTAS_EXTENSIONES.join(",");

/** Tolerancia (en la moneda del contrato) para que la suma de las cuotas editadas iguale el total. */
export const TOLERANCIA_TOTAL_CUOTAS = 0.01;

/**
 * Tolerancia (en la moneda del contrato) para que el monto de una cuota de stands regulares corresponda a un porcentaje
 * ENTERO del total: el SIE solo recibe porcentajes enteros y exige que el importe de cada cuota sea proporcional (5 centimos).
 */
export const TOLERANCIA_PORCENTAJE_ENTERO_CUOTA = 0.05;

/** Concepto de cada linea de la factura de una cuota de stands y auspicios (una linea por concepto; cada uno va a su partida y centro de costo). */
export const CONCEPTOS_FACTURA_CUOTA = {
  AUSPICIO: "auspicio",
  EXHIBICION: "exhibicion",
} as const;
export type ConceptoFacturaCuota = (typeof CONCEPTOS_FACTURA_CUOTA)[keyof typeof CONCEPTOS_FACTURA_CUOTA];
export const CONCEPTO_FACTURA_CUOTA_LABELS: Record<ConceptoFacturaCuota, string> = {
  [CONCEPTOS_FACTURA_CUOTA.AUSPICIO]: "Auspicio",
  [CONCEPTOS_FACTURA_CUOTA.EXHIBICION]: "Exhibicion (stand)",
};

/** Estado de envio al SIE de un documento de una cuota de stands y auspicios. */
export const ESTADOS_DOCUMENTO_CUOTA = {
  /** Registrado en la web; aun no se envio al SIE (contrato del SIE pendiente). */
  PENDIENTE_SIE: "pendiente_sie",
  ENVIADO: "enviado",
} as const;
export type EstadoDocumentoCuota = (typeof ESTADOS_DOCUMENTO_CUOTA)[keyof typeof ESTADOS_DOCUMENTO_CUOTA];

/** Por que una solicitud de factura de stands y auspicios quedo registrada en la web sin enviarse al SIE. */
export const MOTIVOS_PENDIENTE_SIE = {
  /** `SIE_AUSPICIOS_HABILITADO` apagada. */
  ENVIO_DESHABILITADO: "envio_deshabilitado",
  /**
   * Cuotas fijadas por monto que no corresponden a un porcentaje ENTERO del neto: el SIE las rechaza
   * ("Cuotas[n].BaseImponible (...) no corresponde a su Porcentaje (...)"). Facturacion la registra en el SIE.
   */
  CUOTAS_NO_PROPORCIONALES: "cuotas_no_proporcionales",
} as const;
export type MotivoPendienteSie = (typeof MOTIVOS_PENDIENTE_SIE)[keyof typeof MOTIVOS_PENDIENTE_SIE];

/** Autores tecnicos que firman movimientos automaticos del sistema. */
export const AUTORES_SISTEMA = {
  SISTEMA: "sistema",
  IIMP: "iimp",
} as const;

/** Estados de pago que notifica el sistema de facturacion externo (API entrante M2M). */
export const ESTADOS_PAGO_EXTERNO = {
  /** El documento quedo con saldo 0 (pago vinculado). */
  PAGADA: 0,
  /** El documento se emitio y aun no esta pagado. */
  PENDIENTE: 1,
  /** El documento se anulo y la cuota vuelve a pendiente de documento. */
  ANULADA: 2,
} as const;

export type EstadoPagoExterno = (typeof ESTADOS_PAGO_EXTERNO)[keyof typeof ESTADOS_PAGO_EXTERNO];

/** Longitud maxima del nombre del documento en la notificacion de facturacion. */
export const MAX_DOCUMENTO_FACTURACION = 250;

/** Longitud maxima de la justificacion de anulacion/rechazo notificada por el sistema de facturacion. */
export const MAX_JUSTIFICACION_FACTURACION = 500;

/** Longitud maxima del texto libre que se envia al SIE por cuota (FreeTxt en SAP). */
export const MAX_DESCRIPCION_FACTURA = 100;

/** Maximo de correos adicionales (en copia) que acompanan al correo del cliente en la solicitud de factura de auspicios. */
export const MAX_CORREOS_COPIA_FACTURA = 10;

/* ================================================================
   Carga masiva de empresas (Excel / CSV)
   ================================================================ */

/** Estado de una fila tras la validacion previa de la carga masiva. */
export const ESTADOS_FILA_CARGA = {
  LISTA: "lista",
  ADVERTENCIA: "advertencia",
  ERROR: "error",
} as const;

export type EstadoFilaCarga = (typeof ESTADOS_FILA_CARGA)[keyof typeof ESTADOS_FILA_CARGA];

export type CampoPlantillaEmpresa =
  | "tipoDocumento"
  | "ruc"
  | "razonSocial"
  | "nombreComercial"
  | "direccionFiscal"
  | "telefono"
  | "emailContacto"
  | "emailFacturacion"
  | "representanteLegalNombre"
  | "representanteLegalDni"
  | "tipoComprobante"
  | "sitioWeb";

/** Columnas de la plantilla de carga masiva (orden = columnas del archivo). */
export const CAMPOS_CARGA_EMPRESA: { campo: CampoPlantillaEmpresa; header: string; requerido: boolean; alias?: string[] }[] = [
  { campo: "tipoDocumento", header: "TIPO DOCUMENTO", requerido: false, alias: ["TIPO DOC", "TIPO"] },
  { campo: "ruc", header: "RUC/RUT", requerido: true, alias: ["RUC", "RUT", "RUC EMPRESA", "NUMERO DOC", "NUMERO DOCUMENTO", "NUMERO DE DOCUMENTO", "NRO DOC", "N DOCUMENTO", "DOCUMENTO"] },
  { campo: "razonSocial", header: "RAZON SOCIAL", requerido: false, alias: ["RAZON SOCIAL EMPRESA", "EMPRESA"] },
  { campo: "nombreComercial", header: "NOMBRE COMERCIAL", requerido: false },
  { campo: "direccionFiscal", header: "DIRECCION FISCAL", requerido: false, alias: ["DIRECCION"] },
  { campo: "telefono", header: "TELEFONO", requerido: false, alias: ["CELULAR"] },
  { campo: "emailContacto", header: "CORREO CONTACTO", requerido: false, alias: ["EMAIL CONTACTO", "CORREO"] },
  { campo: "emailFacturacion", header: "CORREO FACTURACION", requerido: false, alias: ["EMAIL FACTURACION"] },
  { campo: "representanteLegalNombre", header: "REPRESENTANTE LEGAL", requerido: false, alias: ["REPRESENTANTE LEGAL NOMBRE"] },
  { campo: "representanteLegalDni", header: "DNI REPRESENTANTE", requerido: false, alias: ["DNI REPRESENTANTE LEGAL", "DNI"] },
  { campo: "tipoComprobante", header: "TIPO COMPROBANTE", requerido: false, alias: ["COMPROBANTE"] },
  { campo: "sitioWeb", header: "SITIO WEB", requerido: false, alias: ["WEB"] },
];

export const CARGA_MASIVA_MAX_FILAS = 500;
export const CARGA_MASIVA_MAX_BYTES = 5 * 1024 * 1024;
export const CARGA_MASIVA_EXTENSIONES = ["xlsx", "csv"] as const;

/* ================================================================
   Credenciales del Portal del Cliente
   ================================================================ */

/**
 * Dominio interno del correo provisional de las cuentas creadas solo con RUC:
 * el usuario ingresa con su RUC y completa su correo real en el primer acceso.
 * A este dominio nunca se envian correos.
 */
export const EMAIL_PROVISIONAL_DOMINIO = "acceso.iimp";

/** Tipo de `audit_log` del cambio del correo de acceso de la cuenta de una empresa (backoffice). */
export const AUDITORIA_TIPO_CAMBIO_CORREO_ACCESO = "cambio_correo_acceso";

/** Tipo de `audit_log` de la edicion de una empresa desde el backoffice (/dashboard/empresas). */
export const AUDITORIA_TIPO_EDICION_EMPRESA = "edicion_empresa";

/**
 * Marcador que reemplaza archivos (logo, firmas) o valores binarios/base64 en la metadata
 * de auditoria: solo se indica que cambiaron, nunca se guarda su contenido.
 */
export const AUDITORIA_VALOR_ARCHIVO = "(archivo)";

/** Largo maximo de un valor de texto en la metadata de auditoria; uno mas largo se trata como archivo. */
export const AUDITORIA_VALOR_MAX = 500;

/**
 * Permisos que identifican una cuenta del personal: su correo de acceso no se cambia
 * desde Empresas (evita que quien gestiona empresas tome una cuenta administrativa).
 */
export const PERMISOS_CUENTA_PERSONAL: readonly string[] = [
  PERMISSIONS.ADMIN_FULL,
  PERMISSIONS.USUARIOS_MANAGE,
  PERMISSIONS.EMPRESAS_MANAGE,
];

/** Mensajes del cambio del correo de acceso (cuenta del Portal del Cliente) desde Empresas. */
export const MENSAJES_CAMBIO_CORREO_ACCESO = {
  CORREO_INVALIDO: "Correo invalido",
  CORREO_PROVISIONAL: "El correo de acceso no puede usar el dominio provisional; para volver a usuario RUC usa 'Revertir a RUC'",
  SIN_CUENTA: "La empresa no tiene una cuenta del Portal vinculada",
  CUENTA_NO_CLIENTE: "La cuenta vinculada no es una cuenta de cliente: cambia su correo desde Usuarios",
  MISMO_CORREO: "El correo nuevo es igual al correo de acceso actual",
  CORREO_EN_USO: (email: string) => `El correo ${email} ya pertenece a otra cuenta`,
} as const;

/**
 * Avisos del alta de empresa (backoffice) que no bloquean el registro. Una cuenta del Portal
 * pertenece a una sola empresa: si el correo del representante ya tiene cuenta en otra, no se mueve.
 */
export const MENSAJES_ALTA_EMPRESA = {
  CUENTA_REPRESENTANTE_EN_OTRA_EMPRESA: (email: string, empresa: string) =>
    `El correo ${email} ya tiene una cuenta del Portal vinculada a ${empresa}: no se movió a esta empresa. Para que esta empresa tenga acceso, crea su cuenta con otro correo.`,
  OTRA_EMPRESA: "otra empresa",
} as const;

/** Duracion de los toasts de aviso que el usuario debe alcanzar a leer (ms). */
export const TOAST_AVISO_DURACION_MS = 12_000;

/** Longitud minima de la contrasena al cambiarla (credencial temporal -> definitiva). */
export const PASSWORD_MIN_LENGTH = 8;

/**
 * Rutas permitidas mientras el usuario tiene una credencial temporal
 * (`debeCambiarPassword`): cambiar contrasena, validar datos y cerrar sesion.
 */
export const RUTAS_PERMITIDAS_CAMBIO_PASSWORD = [
  "/auth/cambiar-password",
  "/auth/validar-datos",
  "/api/auth",
  "/api/portal",
  "/403",
] as const;

/**
 * Rutas permitidas mientras la empresa del Portal tiene el primer ingreso pendiente
 * (validacion de datos): bloqueo duro en el proxy hasta completar el formulario.
 * No aplica a credenciales temporales (esas pasan primero por cambiar contrasena).
 */
export const RUTAS_PERMITIDAS_VALIDAR_DATOS = [
  "/auth/validar-datos",
  "/api/auth",
  "/api/portal",
  "/403",
] as const;

/** Estados a los que un administrador puede llevar una solicitud de cuenta. */
export const ESTADOS_SOLICITUD_CUENTA_REVISION = [
  ESTADOS_SOLICITUD_CUENTA.APROBADA,
  ESTADOS_SOLICITUD_CUENTA.RECHAZADA,
] as const;

/** Vigencia del enlace de invitacion que recibe el exhibidor al ser aprobado. */
export const INVITACION_CUENTA_MINUTOS_VIGENCIA = 60;

/** Vigencia del enlace de restablecimiento de contrasena (minutos). */
export const RESET_PASSWORD_MINUTOS_VIGENCIA = 30;

/** Milisegundos de un minuto (conversion de vigencias expresadas en minutos). */
export const MS_POR_MINUTO = 60 * 1000;

/** Verificacion de registro de exhibidor por codigo enviado al correo. */
export const REGISTRO_CODIGO = {
  /** Longitud del codigo numerico. */
  LONGITUD: 6,
  /** Vigencia del codigo (minutos). */
  MINUTOS_VIGENCIA: 15,
  /** Intentos fallidos permitidos antes de invalidar el registro. */
  MAX_INTENTOS: 5,
} as const;

/* ================================================================
   Sesion / cookie de autenticacion
   ================================================================ */
export const SESION = {
  /** Duracion de la sesion estandar (24 horas). */
  MAX_AGE_ESTANDAR: 24 * 60 * 60,
  /** Duracion de la sesion marcada como "recordar" (30 dias). */
  MAX_AGE_RECORDADA: 30 * 24 * 60 * 60,
  /** Expiracion del JWT estandar. */
  JWT_EXPIRACION_ESTANDAR: "24h",
  /** Expiracion del JWT cuando se marca "recordar sesion". */
  JWT_EXPIRACION_RECORDADA: "30d",
} as const;

/* ================================================================
   Claves de localStorage
   ================================================================ */
export const LS_KEYS = {
  EVENTO_PUBLICO: "iimp-evento-publico",
  EVENTO_PENDIENTE: "iimp-pending-evento",
  PLANO_SELECCION: "iimp-plano-seleccion",
  PLANO_CARRITO: "iimp-plano-carrito",
  MODAL_INFO_VISTO: "iimp-modal-info-visto",
} as const;

/** Modos de visualizacion de una bandeja (cuadricula o lista). */
export const VISTAS_BANDEJA = {
  GRID: "grid",
  ROW: "row",
} as const;

export type VistaBandeja = (typeof VISTAS_BANDEJA)[keyof typeof VISTAS_BANDEJA];

/* ================================================================
   Steps del modal de reserva
   ================================================================ */
export const RESERVA_STEPS = {
  DATOS: 0,
  CUOTAS: 1,
  CONTRATO: 2,
  CONFIRMACION: 3,
} as const;

export type ReservaStep = (typeof RESERVA_STEPS)[keyof typeof RESERVA_STEPS];

/* ================================================================
   Tablas de maestra (diccionario)
   ================================================================ */
export const MAESTRA_TABLAS = {
  COMPROBANTE_TIPO: "comprobante_tipo",
  DOCUMENTO_TIPO: "documento_tipo",
  USUARIO_TIPO: "usuario_tipo",
  STAND_ESTADO: "stand_estado",
  SOLICITUD_ESTADO: "solicitud_estado",
  REVISION_ESTADO: "revision_estado",
  REEVALUACION_ESTADO: "reevaluacion_estado",
  FACTURACION_ESTADO: "facturacion_estado",
  FACTURACION_TIPO: "facturacion_tipo",
  CUOTA_ESTADO: "cuota_estado",
  DOCUMENTO_ESTADO: "documento_estado",
  DESCUENTO_TIPO: "descuento_tipo",
} as const;

export type MaestraTabla = (typeof MAESTRA_TABLAS)[keyof typeof MAESTRA_TABLAS];

/* ================================================================
   Modo "Ver como" (admin consulta datos de una empresa)
   ================================================================ */
export const VER_COMO = {
  TIPO_AUDITORIA: "ver_como",
  ACCION_BUSCAR_EMPRESA: "buscar_empresa",
  ACCION_SELECCIONAR_EMPRESA: "seleccionar_empresa",
  ACCION_VER_SOLICITUDES: "ver_solicitudes",
  ACCION_VER_PAGOS: "ver_pagos",
  ACCION_ACCESO_DENEGADO: "acceso_denegado",
  MAX_BUSQUEDA: 120,
  MAX_RESULTADOS: 20,
  LIMITE_BUSQUEDAS: 60,
  LIMITE_SELECCIONES: 30,
  LIMITE_ACCESOS: 120,
  VENTANA_MS: 60_000,
} as const;

/* ================================================================
   Codigos de error API
   ================================================================ */
export const API_ERROR_CODES = {
  VALIDATION: "VALIDATION",
  NOT_FOUND: "NOT_FOUND",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  CONFLICT: "CONFLICT",
  INTERNAL: "INTERNAL",
  BAD_GATEWAY: "BAD_GATEWAY",
  TOO_MANY_REQUESTS: "TOO_MANY_REQUESTS",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
} as const;

/** Mensaje al cliente mientras la solicitud/reserva de stands esta bloqueada temporalmente. */
export const MENSAJE_RESERVA_BLOQUEADA =
  "La solicitud y reserva de stands está en mantenimiento temporal. Vuelve a intentarlo cuando termine la ventana indicada.";

/** "Generar orden de pago" sobre una solicitud dada de baja (baja logica, `flgActivo = false`). */
export const MENSAJE_ORDEN_PAGO_SOLICITUD_DADA_DE_BAJA =
  "No se puede generar la orden de pago: la solicitud está dada de baja.";

/** Origen de un registro en `error_log` (trazabilidad de fallos). */
export const ERROR_LOG_SOURCES = {
  SERVER_API: "server-api",
  WIZARD: "wizard",
  MAPA: "mapa",
} as const;

export type ErrorLogSource = (typeof ERROR_LOG_SOURCES)[keyof typeof ERROR_LOG_SOURCES];

/** Flujos que reportan errores contextualizados en `error_log`. */
export const ERROR_LOG_FLUJOS = {
  RESERVA_STAND: "reserva_stand",
} as const;

export type ErrorLogFlujo = (typeof ERROR_LOG_FLUJOS)[keyof typeof ERROR_LOG_FLUJOS];

/** Pasos del flujo de reserva usados al mapear errores. */
export const ERROR_LOG_PASOS_RESERVA = {
  HOLD: "1_hold",
  MAPA_CARGA: "cargar_mapa",
  MAPA_API: "fetch_api",
  CUOTAS: "2_cuotas",
  ANEXOS: "3_anexos",
  FIRMA_MANUAL: "3_firma_manual",
  FIRMA_DIGITAL: "3_firma_digital",
  FIRMA_PERFIL: "3_firma_perfil",
  CONFIRMAR: "4_confirmar",
} as const;

export type ErrorLogPasoReserva = (typeof ERROR_LOG_PASOS_RESERVA)[keyof typeof ERROR_LOG_PASOS_RESERVA];

/** Politica fija: el contrato siempre se genera y firma al final. */
export const CONTRATO_SIEMPRE_AL_FINAL = true;

/** Etapas visibles del envio de la solicitud de reserva. */
export const ETAPAS_ENVIO_RESERVA = {
  CREANDO_SOLICITUD: "Creando la solicitud...",
  GENERANDO_CONTRATO: "Generando el contrato...",
  FIRMANDO_CONTRATO: "Firmando el contrato...",
  ADJUNTANDO_DOCUMENTOS: "Adjuntando documentos...",
  ENVIANDO: "Enviando...",
} as const;

export type EtapaEnvioReserva = (typeof ETAPAS_ENVIO_RESERVA)[keyof typeof ETAPAS_ENVIO_RESERVA];

/* ================================================================
   Estilos de Badge (colores semanticos por estado)
   — Usar en lugar de strings hardcodeados para mantener consistencia visual
   — Formato: Tailwind classes (bg-*, text-*, border-*)
   ================================================================ */
export const BADGE_STYLES = {
  SUCCESS: "bg-green-100 text-green-800 border-green-200",
  DESTRUCTIVE: "bg-red-100 text-red-800 border-red-200",
  NEUTRAL: "bg-slate-100 text-slate-600 border-slate-200",
  WARNING: "bg-amber-100 text-amber-800 border-amber-200",
  INFO: "bg-blue-100 text-blue-800 border-blue-200",
  INDIGO: "bg-indigo-100 text-indigo-800 border-indigo-200",
} as const;

export type BadgeStyle = (typeof BADGE_STYLES)[keyof typeof BADGE_STYLES];

/** Color de la insignia de cada accion del importador de la matriz. */
export const DD_MATRIZ_IMPORT_ACCION_ESTILOS: Record<DdMatrizImportAccion, BadgeStyle> = {
  [DD_MATRIZ_IMPORT_ACCIONES.CREAR]: BADGE_STYLES.SUCCESS,
  [DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR]: BADGE_STYLES.INFO,
  [DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS]: BADGE_STYLES.NEUTRAL,
  [DD_MATRIZ_IMPORT_ACCIONES.OMITIR]: BADGE_STYLES.WARNING,
  [DD_MATRIZ_IMPORT_ACCIONES.NO_IMPORTAR]: BADGE_STYLES.NEUTRAL,
};

export const DD_MATRIZ_IMPORT_VINCULO_ACCION_ESTILOS: Record<DdMatrizImportVinculoAccion, BadgeStyle> = {
  [DD_MATRIZ_IMPORT_VINCULO_ACCIONES.NUEVO]: BADGE_STYLES.SUCCESS,
  [DD_MATRIZ_IMPORT_VINCULO_ACCIONES.COMPLETAR]: BADGE_STYLES.INFO,
  [DD_MATRIZ_IMPORT_VINCULO_ACCIONES.SIN_CAMBIOS]: BADGE_STYLES.NEUTRAL,
};

export const DD_MATRIZ_IMPORT_DOCUMENTO_ACCION_ESTILOS: Record<DdMatrizImportDocumentoAccion, BadgeStyle> = {
  [DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.NUEVO]: BADGE_STYLES.SUCCESS,
  [DD_MATRIZ_IMPORT_DOCUMENTO_ACCIONES.YA_CARGADO]: BADGE_STYLES.NEUTRAL,
};

/** Filtros de la revision de la simulacion. */
export const DD_MATRIZ_IMPORT_FILTROS = {
  TODAS: "todas",
  CREAR: DD_MATRIZ_IMPORT_ACCIONES.CREAR,
  COMPLETAR: DD_MATRIZ_IMPORT_ACCIONES.COMPLETAR,
  SIN_CAMBIOS: DD_MATRIZ_IMPORT_ACCIONES.SIN_CAMBIOS,
  OMITIR: DD_MATRIZ_IMPORT_ACCIONES.OMITIR,
  NO_IMPORTAR: DD_MATRIZ_IMPORT_ACCIONES.NO_IMPORTAR,
  AVISOS: "avisos",
} as const;
export type DdMatrizImportFiltro = (typeof DD_MATRIZ_IMPORT_FILTROS)[keyof typeof DD_MATRIZ_IMPORT_FILTROS];

export const DD_MATRIZ_IMPORT_FILTRO_LABELS: Record<DdMatrizImportFiltro, string> = {
  [DD_MATRIZ_IMPORT_FILTROS.TODAS]: "Todas",
  [DD_MATRIZ_IMPORT_FILTROS.CREAR]: "Se crean",
  [DD_MATRIZ_IMPORT_FILTROS.COMPLETAR]: "Se completan",
  [DD_MATRIZ_IMPORT_FILTROS.SIN_CAMBIOS]: "Sin cambios",
  [DD_MATRIZ_IMPORT_FILTROS.OMITIR]: "Se omiten",
  [DD_MATRIZ_IMPORT_FILTROS.NO_IMPORTAR]: "No se importan",
  [DD_MATRIZ_IMPORT_FILTROS.AVISOS]: "Con avisos",
};

/** Color de la insignia de cada area en el Centro documental. */
export const DD_REPOSITORIO_AREA_ESTILOS: Record<string, string> = {
  [DD_REPOSITORIO_AREAS.DOCUMENTO_BASE]: BADGE_STYLES.NEUTRAL,
  [DD_REPOSITORIO_AREAS.SIG]: BADGE_STYLES.INFO,
  [DD_REPOSITORIO_AREAS.REPUTACIONAL]: BADGE_STYLES.WARNING,
  [DD_REPOSITORIO_AREAS.LEGAL]: BADGE_STYLES.INDIGO,
  [DD_REPOSITORIO_AREAS.MATRIZ]: BADGE_STYLES.SUCCESS,
};

/** Color del icono de cada formato de archivo. */
export const DD_REPOSITORIO_FORMATO_ESTILOS: Record<string, string> = {
  [DD_REPOSITORIO_FORMATOS.PDF]: "bg-red-50 text-red-600 border-red-100",
  [DD_REPOSITORIO_FORMATOS.IMAGEN]: "bg-sky-50 text-sky-600 border-sky-100",
  [DD_REPOSITORIO_FORMATOS.WORD]: "bg-indigo-50 text-indigo-600 border-indigo-100",
  [DD_REPOSITORIO_FORMATOS.OTRO]: "bg-slate-50 text-slate-500 border-slate-200",
};

/* ================================================================
   Validaciones de formularios (longitudes y formatos)
   ================================================================ */
export const VALIDACIONES = {
  PASSWORD_MIN: 6,
  PASSWORD_MAX: 100,
  EMAIL_MAX: 200,
  NOMBRE_MAX: 200,
  APELLIDOS_MAX: 200,
  RAZON_SOCIAL_MAX: 200,
  TELEFONO_MIN: 6,
  TELEFONO_MAX: 20,
  CARGO_MAX: 100,
  RUC_LONGITUD: 11,
  DNI_LONGITUD: 8,
  MENSAJE_MAX: 2000,
} as const;

/** Centinelas de UI: opciones que no representan un valor persistido. */
export const UI_SENTINEL = {
  SIN_VINCULAR: "__none__",
  TODOS: "__all__",
  /** Placeholder para selects que exigen una eleccion explicita. */
  SELECCIONAR: "__select__",
} as const;

/** Identificadores de los campos del formulario de registro de exhibidor. */
export const CAMPOS_REGISTRO = {
  EMAIL: "email",
  PASSWORD: "password",
  NOMBRE: "nombre",
  APELLIDOS: "apellidos",
  RAZON_SOCIAL: "razonSocial",
  RUC: "ruc",
  TELEFONO: "telefono",
} as const;

export type CampoRegistro = (typeof CAMPOS_REGISTRO)[keyof typeof CAMPOS_REGISTRO];

/* ================================================================
   Categorias de imagenes de un stand
   ================================================================ */
export const CATEGORIAS_IMAGEN = {
  RENDER_3D: "render_3d",
  ISOMETRICO: "isometrico",
  PLANO: "plano",
  FOTO: "foto",
  LOGO: "logo",
  OTRO: "otro",
} as const;

export type CategoriaImagen = (typeof CATEGORIAS_IMAGEN)[keyof typeof CATEGORIAS_IMAGEN];

export const CATEGORIA_IMAGEN_LABELS: Record<CategoriaImagen, string> = {
  [CATEGORIAS_IMAGEN.RENDER_3D]: "Render 3D",
  [CATEGORIAS_IMAGEN.ISOMETRICO]: "Isometrico",
  [CATEGORIAS_IMAGEN.PLANO]: "Plano",
  [CATEGORIAS_IMAGEN.FOTO]: "Foto",
  [CATEGORIAS_IMAGEN.LOGO]: "Logo",
  [CATEGORIAS_IMAGEN.OTRO]: "Otro",
};

/** Orden de presentacion de las categorias. */
export const CATEGORIA_IMAGEN_ORDER: CategoriaImagen[] = [
  CATEGORIAS_IMAGEN.RENDER_3D,
  CATEGORIAS_IMAGEN.ISOMETRICO,
  CATEGORIAS_IMAGEN.PLANO,
  CATEGORIAS_IMAGEN.FOTO,
  CATEGORIAS_IMAGEN.LOGO,
  CATEGORIAS_IMAGEN.OTRO,
];

/** Normaliza un mapeo url -> categoria proveniente de la BD. */
export function normalizarCategorias(valor: unknown): Record<string, string> {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

/** Alias retrocompatible para categorias de imagenes. */
export const normalizarCategoriasImagen = normalizarCategorias;

/* ================================================================
   Categorias de documentos de un stand
   ================================================================ */
export const CATEGORIAS_DOCUMENTO = {
  CONTRATO: "contrato",
  ANEXO: "anexo",
  OTRO: "otro",
} as const;

export type CategoriaDocumento = (typeof CATEGORIAS_DOCUMENTO)[keyof typeof CATEGORIAS_DOCUMENTO];

export const CATEGORIA_DOCUMENTO_LABELS: Record<CategoriaDocumento, string> = {
  [CATEGORIAS_DOCUMENTO.CONTRATO]: "Contrato",
  [CATEGORIAS_DOCUMENTO.ANEXO]: "Anexo",
  [CATEGORIAS_DOCUMENTO.OTRO]: "Otro",
};

/** Orden de presentacion de las categorias de documento. */
export const CATEGORIA_DOCUMENTO_ORDER: CategoriaDocumento[] = [
  CATEGORIAS_DOCUMENTO.CONTRATO,
  CATEGORIAS_DOCUMENTO.ANEXO,
  CATEGORIAS_DOCUMENTO.OTRO,
];

/* ================================================================
   Filtros de catalogo / bandejas
   ================================================================ */
/** Valor de filtro "sin filtrar", reutilizable en catalogos y bandejas. */
export const FILTRO_TODOS = "todos";

export const FILTROS_EVENTO = {
  TODOS: FILTRO_TODOS,
  VIGENTES: "vigentes",
  OTRAS: "otras",
} as const;

export type FiltroEvento = (typeof FILTROS_EVENTO)[keyof typeof FILTROS_EVENTO];

/* ================================================================
   Colores del visor de stands
   — La leyenda del chrome los replica; si cambian en el visor, cambiar aqui.
   ================================================================ */
export const COLOR_STAND_RESERVADO = "#9ca3af";
export const COLOR_STAND_SELECCIONADO = "#f59e0b";

/* ================================================================
   Estilos de UI — portal de exhibidores
   ================================================================ */
export const PORTAL_UI = {
  /** Input con icono a la izquierda. */
  INPUT_CON_ICONO: "h-auto rounded-lg border-border bg-background py-2.5 pr-3 pl-10 text-sm placeholder:text-muted-foreground/60 focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary",
  /** Input con icono a la izquierda y accion a la derecha (ej. mostrar contrasena). */
  INPUT_CON_ICONO_Y_ACCION: "h-auto rounded-lg border-border bg-background py-2.5 pr-10 pl-10 text-sm placeholder:text-muted-foreground/60 focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary",
} as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];

/* ================================================================
   Integración SGC (Sistema de Gestión de Contratos)
   Contrato externo: APIS_USE_HOOKS.md / docs/05-integraciones/integracion-sgc.md
   ================================================================ */
export const SGC_MODES = {
  MOCK: "mock",
  REAL: "real",
} as const;

export type SgcMode = (typeof SGC_MODES)[keyof typeof SGC_MODES];

export const SGC_EVENT_TYPES = {
  WORKFLOW_STARTED: "workflow.started",
  WORKFLOW_ADVANCED: "workflow.advanced",
  WORKFLOW_RETURNED: "workflow.returned",
  WORKFLOW_APPROVED: "workflow.approved",
  /** Fin del flujo (guia §6.2): señal recomendada; `workflow.approved` puede ser intermedio. */
  WORKFLOW_COMPLETED: "workflow.completed",
  WORKFLOW_REJECTED: "workflow.rejected",
  CONTRACT_CLOSED: "contract.closed",
} as const;

export type SgcEventType = (typeof SGC_EVENT_TYPES)[keyof typeof SGC_EVENT_TYPES];

export const SGC_DOCUMENT_CATEGORIES = {
  CONTRACT: "contract",
  ANNEX: "annex",
} as const;

export type SgcDocumentCategory = (typeof SGC_DOCUMENT_CATEGORIES)[keyof typeof SGC_DOCUMENT_CATEGORIES];

/** Estados de una observacion por documento del SGC. */
export const SGC_OBSERVACION_ESTADOS = {
  OPEN: "open",
  RESOLVED: "resolved",
} as const;

export type SgcObservacionEstado = (typeof SGC_OBSERVACION_ESTADOS)[keyof typeof SGC_OBSERVACION_ESTADOS];

/** Tipo de correccion pedida por una observacion abierta. */
export const SGC_FALTANTE_TIPOS = {
  VERSION: "version",
  NUEVO: "nuevo",
} as const;

export type SgcFaltanteTipo = (typeof SGC_FALTANTE_TIPOS)[keyof typeof SGC_FALTANTE_TIPOS];

export const SGC_STAGES = {
  DRAFTING: "drafting",
  INTERNAL_REVIEW: "internal-review",
  APPROVAL: "approval",
  VALIDITY: "validity",
  CLOSED: "closed",
} as const;

export type SgcStage = (typeof SGC_STAGES)[keyof typeof SGC_STAGES];

export const SGC_LIFECYCLE_STATUSES = {
  DRAFT: "draft",
  ACTIVE: "active",
  FINALIZED: "finalized",
  OBSERVED: "observed",
  REJECTED: "rejected",
} as const;

export type SgcLifecycleStatus = (typeof SGC_LIFECYCLE_STATUSES)[keyof typeof SGC_LIFECYCLE_STATUSES];

export const SGC_APPROVAL_MARKS = {
  ACKNOWLEDGEMENT: "acknowledgement",
  VISA: "visa",
  NORMAL_SIGNATURE: "normal-signature",
  STAMP: "stamp",
} as const;

export type SgcApprovalMark = (typeof SGC_APPROVAL_MARKS)[keyof typeof SGC_APPROVAL_MARKS];

export const SGC_STEP_STATUSES = {
  COMPLETED: "completed",
  CURRENT: "current",
  PENDING: "pending",
  REJECTED: "rejected",
} as const;

export type SgcStepStatus = (typeof SGC_STEP_STATUSES)[keyof typeof SGC_STEP_STATUSES];

export const SGC_VERSION_STATUS = {
  AVAILABLE: "available",
  PRESERVED: "preserved",
} as const;

export type SgcVersionStatus = (typeof SGC_VERSION_STATUS)[keyof typeof SGC_VERSION_STATUS];

export const SGC_APPROVAL_RESULT = {
  ACCEPTED: "accepted",
  REJECTED: "rejected",
} as const;

export type SgcApprovalResult = (typeof SGC_APPROVAL_RESULT)[keyof typeof SGC_APPROVAL_RESULT];

export const SGC_CREATE_STATUS = {
  CREATED: "created",
} as const;

export const SGC_FINALIZATION = {
  ACTIVE: "active",
  FINALIZED: "finalized",
} as const;

export type SgcFinalization = (typeof SGC_FINALIZATION)[keyof typeof SGC_FINALIZATION];

export const SGC_ESTADO_ENVIO = {
  PENDIENTE: "pendiente",
  CREADO: "creado",
  ERROR: "error",
} as const;

/** Origen de un intento de reenvio/subsanacion al SGC (`sgc_subsanacion_intento.origen`). */
export const SGC_INTENTO_ORIGENES = {
  CLIENTE: "cliente",
  ADMIN: "admin",
} as const;

export type SgcIntentoOrigen = (typeof SGC_INTENTO_ORIGENES)[keyof typeof SGC_INTENTO_ORIGENES];

/** Resultado de un intento de reenvio/subsanacion (`sgc_subsanacion_intento.resultado`). */
export const SGC_INTENTO_RESULTADOS = {
  EXITO: "exito",
  /** Bloqueado por una regla local (faltan archivos, firma pendiente, ...). */
  VALIDACION: "validacion",
  /** El SGC respondio con error (4xx/5xx). */
  ERROR_SGC: "error_sgc",
  /** Error interno inesperado. */
  ERROR: "error",
  /** No se envio nada: el SGC ya estaba en revision (la pantalla del usuario estaba desactualizada). */
  SIN_ENVIO: "sin_envio",
} as const;

export type SgcIntentoResultado = (typeof SGC_INTENTO_RESULTADOS)[keyof typeof SGC_INTENTO_RESULTADOS];

export type SgcEstadoEnvio = (typeof SGC_ESTADO_ENVIO)[keyof typeof SGC_ESTADO_ENVIO];

export const SGC_DOCUMENTO_ESTADO = {
  RESERVADO: "reservado",
  SUBIDO: "subido",
  CONFIRMADO: "confirmado",
  RECHAZADO: "rechazado",
} as const;

export type SgcDocumentoEstado = (typeof SGC_DOCUMENTO_ESTADO)[keyof typeof SGC_DOCUMENTO_ESTADO];

/** Métodos HTTP (evita literales en clientes/servicios). */
export const HTTP_METHODS = {
  GET: "GET",
  POST: "POST",
  PATCH: "PATCH",
  PUT: "PUT",
  DELETE: "DELETE",
} as const;

export type HttpMethod = (typeof HTTP_METHODS)[keyof typeof HTTP_METHODS];

/**
 * API publica de eventos del IIMP (servicio-eventos, SIE 2.0). Reemplaza a
 * KBServicios `/rest/listeventtype` y `/rest/events` con la misma respuesta
 * y los mismos codigos de tipo/evento. Rutas relativas a la base de la API.
 */
export const EVENTOS_API_PATHS = {
  /** Tipos de evento activos: `{}` -> `{ success, listEvent: [{ code, event }] }`. */
  TIPOS_ACTIVOS: "/publico/eventos/activos",
  /** Eventos de un tipo: `{ code }` -> `{ success, eventslist: [{ codeEvent, event, inicio, fin, active }] }`. */
  EVENTOS_POR_TIPO: "/publico/eventos/tipo",
  /**
   * Catalogo de auspicios del evento (reemplaza `listauspicio` de KBServicios). Requiere el token
   * Bearer de la cuenta tecnica VTA: `{ code, codeEvent }` -> `{ auspicios: [{ codigo, nombre, tipo, moneda, monto }] }`.
   */
  AUSPICIOS_LISTAR: "/stands/listauspicio",
  /**
   * Busqueda publica de empresas del SIE (reemplaza `searchempresa` de KBServicios). Sin token:
   * `{ TipoDocumento, NumeroDocumento | RazonSocial }` -> `{ total, entidades: [...] }`; 404 sin resultados.
   */
  ENTIDADES_BUSCAR: "/publico/entidades/buscar",
} as const;

/** Tipo de documento que exige la busqueda de entidades del SIE: RUC o empresa extranjera. */
export const ENTIDADES_TIPO_DOCUMENTO = {
  RUC: "6",
  EXTRANJERA: "0",
} as const;

/** RUC peruano: 11 digitos. Cualquier otro documento se busca como empresa extranjera. */
export const REGEX_RUC_ENTIDAD = /^\d{11}$/;

/**
 * La busqueda publica de entidades del SIE admite ~30 consultas por minuto por IP (todo el
 * servidor comparte la cuota). Se cachean los resultados para no repetir la misma consulta.
 */
export const ENTIDADES_BUSQUEDA_CACHE = {
  TTL_MS: 5 * 60_000,
  MAX_ENTRADAS: 300,
} as const;

/** Mensaje cuando el SIE limita la busqueda de empresas (HTTP 429). */
export const MENSAJE_SIE_LIMITE_BUSQUEDA =
  "El SIE limitó temporalmente la búsqueda de empresas por exceso de consultas. Espera un par de minutos e inténtalo de nuevo.";

/**
 * Mensaje al CLIENTE (Mis pagos) cuando el SIE falla al solicitar su factura o al completar sus requisitos
 * (sin conexion, error interno, sin tipo de cambio, rechazo). El detalle tecnico queda en la bitacora
 * `facturacion_solicitud_intento` y Facturacion lo revisa en la pestaña "Errores SIE".
 */
export const MENSAJE_SIE_NO_DISPONIBLE_CLIENTE =
  "Estamos presentando inconvenientes por un alto número de solicitudes. Por favor, inténtalo nuevamente en unos minutos.";

/** Prefijo del error que ve Facturacion cuando el portal no logra conectarse con el SIE. */
export const MENSAJE_SIE_SIN_CONEXION = "No se pudo conectar con el SIE";

/** Origen de una solicitud de factura fallida (columna `facturacion_solicitud_intento.origen`). */
export const ORIGENES_INTENTO_FACTURA = {
  CLIENTE: "cliente",
  STAFF: "staff",
  PROGRAMADA: "programada",
} as const;
export type OrigenIntentoFactura = (typeof ORIGENES_INTENTO_FACTURA)[keyof typeof ORIGENES_INTENTO_FACTURA];

export const ORIGENES_INTENTO_FACTURA_LABELS: Record<OrigenIntentoFactura, string> = {
  [ORIGENES_INTENTO_FACTURA.CLIENTE]: "Cliente (Mis pagos)",
  [ORIGENES_INTENTO_FACTURA.STAFF]: "Facturación",
  [ORIGENES_INTENTO_FACTURA.PROGRAMADA]: "Programada",
};

/** Resultado de un intento fallido (columna `facturacion_solicitud_intento.resultado`). */
export const RESULTADOS_INTENTO_FACTURA = {
  /** El SIE rechazo o no respondio. */
  ERROR_SIE: "error_sie",
  /** El SIE registro, pero fallo el guardado en el portal. */
  ERROR_POSTERIOR: "error_posterior",
} as const;
export type ResultadoIntentoFactura = (typeof RESULTADOS_INTENTO_FACTURA)[keyof typeof RESULTADOS_INTENTO_FACTURA];

/** Operacion del portal que fallo contra el SIE (va en `payload.operacion`; sin valor = solicitar factura). */
export const OPERACIONES_INTENTO_FACTURA = {
  SOLICITAR_FACTURA: "solicitar_factura",
  COMPLETAR_REQUISITOS: "completar_requisitos",
} as const;
export type OperacionIntentoFactura = (typeof OPERACIONES_INTENTO_FACTURA)[keyof typeof OPERACIONES_INTENTO_FACTURA];

export const OPERACIONES_INTENTO_FACTURA_LABELS: Record<OperacionIntentoFactura, string> = {
  [OPERACIONES_INTENTO_FACTURA.SOLICITAR_FACTURA]: "Solicitar factura",
  [OPERACIONES_INTENTO_FACTURA.COMPLETAR_REQUISITOS]: "Completar requisitos",
};

/** Tipo de fallo del SIE: se deduce del codigo HTTP y del mensaje guardados (sirve tambien para registros antiguos). */
export const TIPOS_FALLO_SIE = {
  SIN_CONEXION: "sin_conexion",
  SIN_TIPO_CAMBIO: "sin_tipo_cambio",
  ERROR_INTERNO: "error_interno",
  SATURADO: "saturado",
  CONFLICTO: "conflicto",
  DATOS_RECHAZADOS: "datos_rechazados",
  AUTENTICACION: "autenticacion",
  GUARDADO_LOCAL: "guardado_local",
  OTRO: "otro",
} as const;
export type TipoFalloSie = (typeof TIPOS_FALLO_SIE)[keyof typeof TIPOS_FALLO_SIE];

export const TIPOS_FALLO_SIE_LABELS: Record<TipoFalloSie, string> = {
  [TIPOS_FALLO_SIE.SIN_CONEXION]: "Sin conexión con el SIE",
  [TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO]: "Sin tipo de cambio del día",
  [TIPOS_FALLO_SIE.ERROR_INTERNO]: "Error interno del SIE",
  [TIPOS_FALLO_SIE.SATURADO]: "SIE saturado",
  [TIPOS_FALLO_SIE.CONFLICTO]: "Conflicto en el SIE",
  [TIPOS_FALLO_SIE.DATOS_RECHAZADOS]: "Datos rechazados por el SIE",
  [TIPOS_FALLO_SIE.AUTENTICACION]: "Credenciales del SIE",
  [TIPOS_FALLO_SIE.GUARDADO_LOCAL]: "El SIE registró; falló el guardado en el portal",
  [TIPOS_FALLO_SIE.OTRO]: "Otro error",
};

/** Que revisar ante cada tipo de fallo (texto de ayuda en la pestaña "Errores SIE" y en el Excel). */
export const TIPOS_FALLO_SIE_ACCION: Record<TipoFalloSie, string> = {
  [TIPOS_FALLO_SIE.SIN_CONEXION]: "El portal no llegó al SIE. Confirmar con el equipo del SIE que el servicio esté arriba y reintentar.",
  [TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO]: "Falta cargar el tipo de cambio del día en el IIMP o SAP. Pedirlo al equipo del SIE y reintentar.",
  [TIPOS_FALLO_SIE.ERROR_INTERNO]: "Error dentro del SIE. Enviar el identificador al equipo del SIE para revisar sus logs.",
  [TIPOS_FALLO_SIE.SATURADO]: "El SIE limitó las peticiones. Reintentar en unos minutos.",
  [TIPOS_FALLO_SIE.CONFLICTO]: "El SIE rechazó por un conflicto (por ejemplo, reserva ya registrada). Revisar el mensaje.",
  [TIPOS_FALLO_SIE.DATOS_RECHAZADOS]: "El SIE rechazó un dato de la solicitud. Corregirlo y reintentar.",
  [TIPOS_FALLO_SIE.AUTENTICACION]: "Las credenciales del portal ante el SIE fallaron. Avisar a Sistemas.",
  [TIPOS_FALLO_SIE.GUARDADO_LOCAL]: "El SIE ya registró la reserva; falló el guardado en el portal. Avisar a Sistemas antes de reintentar.",
  [TIPOS_FALLO_SIE.OTRO]: "Revisar el mensaje técnico.",
};

export const TIPOS_FALLO_SIE_ESTILOS: Record<TipoFalloSie, BadgeStyle> = {
  [TIPOS_FALLO_SIE.SIN_CONEXION]: BADGE_STYLES.DESTRUCTIVE,
  [TIPOS_FALLO_SIE.SIN_TIPO_CAMBIO]: BADGE_STYLES.WARNING,
  [TIPOS_FALLO_SIE.ERROR_INTERNO]: BADGE_STYLES.DESTRUCTIVE,
  [TIPOS_FALLO_SIE.SATURADO]: BADGE_STYLES.WARNING,
  [TIPOS_FALLO_SIE.CONFLICTO]: BADGE_STYLES.INDIGO,
  [TIPOS_FALLO_SIE.DATOS_RECHAZADOS]: BADGE_STYLES.INFO,
  [TIPOS_FALLO_SIE.AUTENTICACION]: BADGE_STYLES.DESTRUCTIVE,
  [TIPOS_FALLO_SIE.GUARDADO_LOCAL]: BADGE_STYLES.INDIGO,
  [TIPOS_FALLO_SIE.OTRO]: BADGE_STYLES.NEUTRAL,
};

/** Estado de una cuota con fallos: resuelto si despues se registro en el SIE. */
export const ESTADOS_FALLO_SIE = {
  PENDIENTE: "pendiente",
  RESUELTO: "resuelto",
} as const;
export type EstadoFalloSie = (typeof ESTADOS_FALLO_SIE)[keyof typeof ESTADOS_FALLO_SIE];

export const ESTADOS_FALLO_SIE_LABELS: Record<EstadoFalloSie, string> = {
  [ESTADOS_FALLO_SIE.PENDIENTE]: "Pendiente",
  [ESTADOS_FALLO_SIE.RESUELTO]: "Resuelto",
};

export const ESTADOS_FALLO_SIE_ESTILOS: Record<EstadoFalloSie, BadgeStyle> = {
  [ESTADOS_FALLO_SIE.PENDIENTE]: BADGE_STYLES.WARNING,
  [ESTADOS_FALLO_SIE.RESUELTO]: BADGE_STYLES.SUCCESS,
};

/** Pestaña "Errores SIE": rango por defecto (dias hacia atras), rango maximo y tope de intentos leidos. */
export const ERRORES_SIE_DIAS_POR_DEFECTO = 30;
export const ERRORES_SIE_MAX_DIAS = 366;
export const ERRORES_SIE_MAX_INTENTOS = 5000;
export const ERRORES_SIE_PER_PAGE_DEFAULT = 10;
export const ERRORES_SIE_PER_PAGE_MAX = 100;
export const ERRORES_SIE_MAX_BUSQUEDA = 200;
/** Largo maximo del mensaje tecnico y de la respuesta del SIE que se muestran/exportan. */
export const ERRORES_SIE_MAX_TEXTO = 1000;

/** Base por defecto de servicio-eventos (Pruebas) si no hay `EVENTOS_API_URL` ni `LISTSTAND_API_URL`. */
export const EVENTOS_API_URL_DEFAULT = "https://secure2.iimp.org:8443/servicio-eventos-pruebas/api";

/** Rutas de la API de integración del SGC, relativas a `SGC_API_URL`. */
export const SGC_API_PATHS = {
  CONTRACTS: "/contracts",
  CONTRACT: (id: string) => `/contracts/${encodeURIComponent(id)}`,
  CONTRACT_DOCUMENTS: (id: string) => `/contracts/${encodeURIComponent(id)}/documents`,
  /** Reabre el tramite tras subir la correccion de una devolucion (subsanacion). */
  CONTRACT_RESEND: (id: string) => `/contracts/${encodeURIComponent(id)}/resend`,
  /** Finalizacion forzada (guia §12): reserva la subida del PDF firmado; no cambia el expediente. */
  CONTRACT_FORCED_UPLOAD: (id: string) => `/contracts/${encodeURIComponent(id)}/forced-finalization/upload`,
  /** Finalizacion forzada (guia §12): cierra el expediente con el PDF confirmado. Sin deshacer. */
  CONTRACT_FORCED_FINALIZATION: (id: string) => `/contracts/${encodeURIComponent(id)}/forced-finalization`,
  CONTRACT_TYPES: "/contract-types",
  DOCUMENT: (id: string) => `/documents/${encodeURIComponent(id)}`,
  DOCUMENT_VERSION: (id: string) => `/document-versions/${encodeURIComponent(id)}`,
  DOCUMENT_VERSION_COMPLETE: (id: string) => `/document-versions/${encodeURIComponent(id)}/complete`,
  DOCUMENT_VERSION_DOWNLOAD: (id: string) => `/document-versions/${encodeURIComponent(id)}/download`,
  TEMPLATES: "/templates",
  TEMPLATE: (code: string) => `/templates/${encodeURIComponent(code)}`,
  TEMPLATE_FILE_DOWNLOAD: (code: string, fileId: string) =>
    `/templates/${encodeURIComponent(code)}/files/${encodeURIComponent(fileId)}/download`,
} as const;

/*
 * Vinculo SGC -> solicitud de auspicios (`reserva_empresa_auspicio`): el SGC consulta las
 * solicitudes por RUC y vincula su expediente (contractId). Vincular deja la revision completa;
 * cambiar a otro expediente la mantiene; desvincular revierte la que hizo el vinculo.
 */

/** Variable de entorno con la clave (`x-api-key`) propia del SGC para las APIs de vinculo. */
export const ENV_SGC_INTEGRACION_API_KEY = "SGC_INTEGRACION_API_KEY";

/** Limites de la API de vinculo (RUC o identificacion tributaria: auspiciadores extranjeros incluidos). */
export const SGC_VINCULO_LIMITES = {
  DOCUMENTO_MIN: 3,
  DOCUMENTO_MAX: 20,
  CONTRACT_ID_MAX: 64,
  USUARIO_MAX: 200,
} as const;

/** Resultado de una llamada de vinculo (va en la respuesta y en la auditoria). */
export const SGC_VINCULO_ACCIONES = {
  VINCULAR: "vincular",
  CAMBIAR: "cambiar",
  DESVINCULAR: "desvincular",
  SIN_CAMBIOS: "sin_cambios",
} as const;

export type SgcVinculoAccion = (typeof SGC_VINCULO_ACCIONES)[keyof typeof SGC_VINCULO_ACCIONES];

export const SGC_VINCULO_MENSAJES = {
  DOCUMENTO_INVALIDO: "Indica un RUC o identificación tributaria válida (3 a 20 letras o números).",
  SOLICITUD_NO_ENCONTRADA: "La solicitud no existe.",
  SOLICITUD_DADA_DE_BAJA: "La solicitud está dada de baja.",
  SOLO_AUSPICIOS: "Solo las solicitudes de auspicios se vinculan con un expediente del SGC.",
  EXPEDIENTE_NO_ENCONTRADO: "El expediente no existe en el SGC o la integración no tiene acceso a él.",
  EXPEDIENTE_SIN_RUC: "El expediente del SGC no tiene el RUC de la contraparte; complétalo en el SGC antes de vincular.",
  SOLICITUD_SIN_RUC: "La solicitud no tiene RUC registrado; no se puede validar el vínculo.",
  RUC_NO_COINCIDE: "El RUC del expediente del SGC no coincide con el de la solicitud.",
  EXPEDIENTE_YA_VINCULADO: "Ese expediente del SGC ya está vinculado a otra solicitud.",
  DESVINCULAR_CON_MOVIMIENTOS: "No se puede desvincular: la solicitud ya tiene pagos o facturas.",
  SGC_NO_DISPONIBLE: "No se pudo consultar el SGC. Intenta de nuevo en unos minutos.",
  SIN_VINCULO: "La solicitud no tiene un expediente del SGC vinculado.",
} as const;

/** Comentario de la revision del Asociado cuando el vinculo aprueba o revierte. */
export const SGC_VINCULO_COMENTARIOS = {
  aprobar: (codigo: string) => `Expediente ${codigo} del SGC vinculado: revisión completa (contrato trabajado en el SGC).`,
  REVERTIR: "Se desvinculó el expediente del SGC: la revisión vuelve a pendiente.",
} as const;

/** Tipo de `audit_log` de las APIs de vinculo con el SGC. */
export const AUDITORIA_TIPO_INTEGRACION_SGC = "integracion-sgc";

/** Actor registrado cuando el SGC no indica el usuario que hizo el cambio. */
export const SGC_VINCULO_ACTOR_DEFECTO = "sgc";

/** Outbox SGC: estados, operaciones y politica de reintentos. */
export const SGC_OUTBOX_ESTADO = {
  PENDIENTE: "pendiente",
  ENVIADO: "enviado",
  ERROR: "error",
} as const;

export type SgcOutboxEstado = (typeof SGC_OUTBOX_ESTADO)[keyof typeof SGC_OUTBOX_ESTADO];

export const SGC_OUTBOX_OPERACION = {
  SUBIR_CONTRATO: "subir-contrato",
  SUBIR_ANEXOS: "subir-anexos",
  SUBSANAR: "subsanar",
} as const;

export type SgcOutboxOperacion = (typeof SGC_OUTBOX_OPERACION)[keyof typeof SGC_OUTBOX_OPERACION];

export const SGC_OUTBOX_MAX_INTENTOS = 6;
export const SGC_OUTBOX_BACKOFF_BASE_MS = 60000;

/**
 * Maximo de expedientes que el cron de reconciliacion consulta por corrida
 * (limite del SGC: 120 solicitudes/min por clave; guia §1.1). La lista se rota
 * por `lastSyncedAt` ascendente para no quedarse siempre con los primeros.
 */
export const SGC_RECONCILIAR_MAX_POR_CORRIDA = 50;

/**
 * Presupuesto de tiempo por corrida de reconciliacion. El cron pasa por
 * CloudFront (timeout de origen ~60 s): se corta antes para responder con las
 * sincronizaciones completadas y continuar el resto en la siguiente corrida.
 */
export const SGC_RECONCILIAR_TIME_BUDGET_MS = 40_000;

/**
 * Un expediente terminal (vigente/finalizado) solo se vuelve a consultar en el cron
 * cada 24 h: no cambia salvo un retroceso administrativo, y consultarlo en cada corrida
 * consumia el presupuesto que necesitan los expedientes en curso.
 */
export const SGC_RECONCILIAR_TERMINALES_CADA_MS = 24 * 60 * 60 * 1000;

/** TTL del sync-on-read para no consultar el SGC en cada apertura de detalle. */
export const SGC_SYNC_ON_READ_TTL_MS = 2 * 60 * 1000;

/**
 * Descarga del contrato firmado del SGC. Nuestro servidor pide el enlace en el momento del clic y
 * entrega el PDF: el enlace del SGC (permanente desde el 2026-12-03, antes S3 de 60 s) nunca llega
 * al navegador. Destinos aceptados: el host de `SGC_API_URL` y el almacenamiento al que redirige.
 */
export const SGC_DESCARGA = {
  /** Sufijos de host del almacenamiento al que el SGC redirige la descarga (S3). */
  SUFIJOS_HOST_ALMACENAMIENTO: [".amazonaws.com"] as readonly string[],
  /** Saltos de redireccion permitidos (enlace del SGC -> URL prefirmada de S3). */
  MAX_REDIRECCIONES: 3,
  PROTOCOLO: "https:",
  /** Nombre si el SGC no informa `currentFileName`. */
  NOMBRE_POR_DEFECTO: "contrato-firmado.pdf",
  CONTENT_TYPE_PDF: "application/pdf",
} as const;

export const MENSAJE_CONTRATO_FIRMADO_NO_DISPONIBLE = "No hay contrato firmado disponible";
export const MENSAJE_CONTRATO_FIRMADO_ERROR_SGC =
  "No se pudo obtener el contrato firmado del SGC. Intenta de nuevo en unos minutos.";

/** Rutas propias que entregan el contrato firmado del SGC (una por bandeja, con su control de acceso). */
export const RUTAS_CONTRATO_FIRMADO_SGC = {
  /** Titular o staff de solicitudes (Mis solicitudes). */
  SOLICITUD: (solicitudId: string) => `/api/solicitudes/contrato-sgc?id=${encodeURIComponent(solicitudId)}`,
  /** Panel SGC del staff. */
  SGC: (solicitudId: string) => `/api/sgc/descarga?solicitudId=${encodeURIComponent(solicitudId)}`,
  /** Bandeja de Facturacion. */
  FACTURACION: (solicitudId: string) =>
    `/api/facturacion/contrato-firmado?solicitudId=${encodeURIComponent(solicitudId)}`,
} as const;

export const SGC_API_VERSION = "2026-09-01";
export const SGC_IDEMPOTENCY_PREFIX = "stands/reserva";
/** Prefijo de la Idempotency-Key en los POST documentales (reserve/complete), guia v5. */
export const SGC_IDEMPOTENCY_DOC_PREFIX = "stands/documento";
/** Sufijo para renovar un ticket de subida cuyo presigned URL expiro. */
export const SGC_IDEMPOTENCY_RETRY_PREFIX = "retry";
/** Prefijo de la Idempotency-Key al reabrir el tramite tras subsanar (POST /resend). */
export const SGC_IDEMPOTENCY_RESEND_PREFIX = "stands/resend";
/** Prefijo de la Idempotency-Key del cierre con contrato firmado (guia §12): una clave por intento y paso. */
export const SGC_IDEMPOTENCY_CIERRE_PREFIX = "stands/forzar";
export const SGC_WEBHOOK_TOLERANCE_SECONDS = 300;
export const SGC_WEBHOOK_SIGNATURE_HEADER = "x-sgc-signature";
export const SGC_WEBHOOK_DELIVERY_HEADER = "x-sgc-delivery";
export const CRON_SECRET_HEADER = "x-cron-secret";
/**
 * Área local que dispara la delegación al SGC. La revision local tiene un solo
 * nivel ("Asociado", RF-14/15); la revisión **Legal** pasa a ser el
 * `internal-review` del SGC. Cambiar a `REVISION_AREAS.LEGAL` revierte al
 * disparo por revisión Legal.
 */
export const SGC_TRIGGER_REVISION_AREA = REVISION_AREAS.ASOCIADO;
export const SGC_PROCESS_ORIGIN = "ContratosStands";
/** Codigos de tipo de contrato del SGC por flujo local. */
export const SGC_CONTRACT_TYPE_CODES = {
  RESERVA_EMPRESA: "PABELLONES_INTERNACIONALES",
} as const;

/** Mapa extensible de tipo de solicitud -> contractTypeCode del SGC. */
export const SGC_CONTRACT_TYPE_BY_SOLICITUD: Record<string, string> = {
  [TIPOS_SOLICITUD.RESERVA_EMPRESA]: SGC_CONTRACT_TYPE_CODES.RESERVA_EMPRESA,
};
export const SGC_SUBSANACION_MOTIVO = "Subsanacion solicitada por el SGC";

/**
 * Devolucion del SGC con cambio documental pero SIN `observations[]` abiertas (guia §8,
 * escenarios E/F): el SGC exige una version nueva del contrato antes de `/resend`. Se
 * sintetiza una observacion del contrato para activar el flujo normal (regenerar, firmar,
 * reenviar). El id es local (prefijo) y no se envia al SGC.
 */
export const SGC_OBSERVACION_IMPLICITA_PREFIX = "devolucion-sin-obs";
export const SGC_OBSERVACION_IMPLICITA_MENSAJE =
  "El área legal devolvió el trámite sin marcar documentos: adjunta los documentos que te solicitó el área legal y firma nuevamente el contrato.";
/** Misma observacion implicita en un rechazo (el SGC nunca envia observaciones al rechazar). */
export const SGC_OBSERVACION_IMPLICITA_MENSAJE_RECHAZO =
  "El área legal rechazó el trámite: revisa el motivo, adjunta los documentos que te pida y firma nuevamente el contrato.";
/**
 * Largo maximo del motivo de devolucion del SGC que se guarda (`sgc_expediente.devolucion_motivo`,
 * TEXT). El revisor escribe comentarios de mas de 1.000 caracteres; antes se cortaba a 500.
 */
export const SGC_MOTIVO_DEVOLUCION_MAX = 4000;
/** Largo maximo del motivo que se muestra en la campana (el texto completo queda en la tarjeta). */
export const SGC_MOTIVO_ALERTA_MAX = 300;
/**
 * Atraso maximo (entre `createdAt` del evento y su recepcion) para aplicar un webhook del SGC
 * tal cual. Uno mas viejo puede estar superado: el 25-nov llegaron 215 avisos con hasta 13 dias
 * de atraso y devoluciones ya resueltas avisaron a clientes con el tramite finalizado. Un evento
 * atrasado se reconcilia con el GET del expediente (guia, runbook §10.5).
 */
export const SGC_WEBHOOK_ATRASO_MAX_MS = 10 * 60 * 1000;
/**
 * Motivo obligatorio en la reserva de subida. El SGC exige `replacementReason` no
 * vacio junto con `documentId: null` incluso para la carga inicial de un documento.
 */
export const SGC_MOTIVO_CARGA_INICIAL = "Carga inicial desde ContratosStands";

/** Titulos legibles de las piezas documentales que se envian al SGC (panel del expediente). */
export const SGC_TITULOS_DOCUMENTO = {
  CONTRATO: "Contrato de separación de stand v1",
  CONTRATO_FIRMADO: "Contrato de separación de stand (firmado)",
} as const;

/**
 * Titulos que ve el cliente cuando el SGC titula una observacion con el nombre fisico del
 * archivo («1792432546914_b2vsyy.pdf»). Solo presentacion: el matching usa el titulo crudo.
 */
export const SGC_TITULOS_VISIBLES = {
  CONTRATO: "Contrato de separación de stand",
  DOCUMENTO: "Documento observado",
} as const;

/** Extensiones con las que se reconoce un titulo del SGC que en realidad es un nombre de archivo. */
export const SGC_EXTENSIONES_TITULO_ARCHIVO = ["pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png", "webp", "gif", "zip", "rar"] as const;

/** Tipos de documento adjunto de una solicitud (clasifica contrato vs anexo). */
export const TIPOS_DOCUMENTO_SOLICITUD = {
  CONTRATO: "contrato",
  CONTRATO_FIRMADO: "contrato_firmado",
  ANEXO: "anexo",
} as const;
export type TipoDocumentoSolicitud = (typeof TIPOS_DOCUMENTO_SOLICITUD)[keyof typeof TIPOS_DOCUMENTO_SOLICITUD];

/** Etiquetas de las categorias de documento de la solicitud (TIPOS_DOCUMENTO_SOLICITUD). */
export const TIPOS_DOCUMENTO_SOLICITUD_LABELS: Record<string, string> = {
  [TIPOS_DOCUMENTO_SOLICITUD.CONTRATO]: "Contrato",
  [TIPOS_DOCUMENTO_SOLICITUD.CONTRATO_FIRMADO]: "Contrato firmado",
  [TIPOS_DOCUMENTO_SOLICITUD.ANEXO]: "Anexo",
};

/** Origen de un contrato adjunto: `generado` = plantilla del sistema (firmable digitalmente) | `personalizado` = PDF subido a mano | `subido_asociado` = equivalente firmado cargado por el Asociado. */
export const ORIGENES_DOCUMENTO = {
  GENERADO: "generado",
  PERSONALIZADO: "personalizado",
  SUBIDO_ASOCIADO: "subido_asociado",
} as const;
export type OrigenDocumento = (typeof ORIGENES_DOCUMENTO)[keyof typeof ORIGENES_DOCUMENTO];

/** Tipos de alerta de la campana de notificaciones. */
export const ALERTA_TIPOS = {
  REVISION_PENDIENTE: "revision_pendiente",
  RESERVA_MULTIPLE: "reserva_multiple",
  CONTRATO_FIRMADO: "contrato_firmado",
  DOCUMENTOS_OBSERVADOS: "documentos_observados",
  DD_REPUTACION: "debida_diligencia_reputacion",
  DD_LEGAL: "debida_diligencia_legal",
  DD_REENVIO: "debida_diligencia_reenvio",
} as const;

/** Modos de la notificacion manual al cliente desde la bandeja de solicitudes. */
export const MODOS_NOTIFICACION = {
  AUTOMATICO: "automatico",
  PERSONALIZADO: "personalizado",
} as const;

export type ModoNotificacion = (typeof MODOS_NOTIFICACION)[keyof typeof MODOS_NOTIFICACION];

/** Límite de carga del SGC: 25 MB por archivo (configurable en el SGC). */
export const SGC_UPLOAD_MAX_BYTES = 26214400;
/** Formatos admitidos por el SGC para los documentos. */
export const SGC_UPLOAD_ALLOWED_EXTENSIONS = ["pdf", "docx", "xlsx", "png", "jpg", "jpeg"] as const;

/** Subida generica de archivos (/api/upload): extensiones admitidas y tamano maximo. */
export const UPLOAD_ALLOWED_EXTENSIONS = ["pdf", "doc", "docx", "xls", "xlsx", "png", "jpg", "jpeg", "webp", "gif", "json", "txt", "csv"] as const;
export const UPLOAD_MAX_BYTES = 26214400;
/**
 * Cuerpo maximo que Next deja pasar cuando existe `proxy.ts` (`proxyClientMaxBodySize`, por defecto 10 MB).
 * Si el cuerpo lo supera, Next lo corta en silencio y `request.formData()` falla: debe ser mayor que
 * cualquier limite de archivo, con margen para el resto del formulario.
 */
export const PROXY_CUERPO_MAX_BYTES = UPLOAD_MAX_BYTES + BYTES_POR_MB;

/** Formatos del contrato firmado del cliente (wizard de reserva) y tope de peso de los anexos. */
export const CONTRATO_FIRMADO_EXTENSIONES = ["pdf"] as const;
export const ANEXOS_UPLOAD_MAX_BYTES = 10485760;

/** Firma digital del usuario (Perfil y wizard de reserva): solo PNG. */
export const FIRMA_PERFIL_EXTENSIONES = ["png"] as const;
export const FIRMA_PERFIL_MAX_BYTES = 10485760;

/** Claves de los anexos requeridos; tambien son la clave de `docsRequisitos` en el wizard. */
export const ANEXOS_KEYS = {
  FICHA_RUC: "ficha-ruc",
  VIGENCIA_PODER: "vigencia-poder",
  DNI_REPRESENTANTE: "dni-representante",
} as const;
export type AnexoKey = (typeof ANEXOS_KEYS)[keyof typeof ANEXOS_KEYS];

/**
 * Formatos permitidos por requisito (RF-13): la Ficha RUC y la Vigencia de Poder
 * son documentos escaneados en PDF; el DNI o Pasaporte tambien acepta imagen (PNG/JPG).
 */
export const ANEXOS_UPLOAD_EXTENSIONES_POR_REQUISITO: Record<string, readonly string[]> = {
  [ANEXOS_KEYS.FICHA_RUC]: ["pdf"],
  [ANEXOS_KEYS.VIGENCIA_PODER]: ["pdf"],
  [ANEXOS_KEYS.DNI_REPRESENTANTE]: ["pdf", "png", "jpg"],
};

/** Formatos de los anexos sin requisito ("otros documentos" del SGC). */
export const ANEXOS_OTROS_EXTENSIONES = ["pdf", "jpg", "jpeg", "png", "docx"] as const;

/** Union de todos los formatos aceptados por los anexos requeridos (atributo `accept` por defecto). */
export const ANEXOS_UPLOAD_EXTENSIONES_TODAS: readonly string[] = [
  ...new Set(Object.values(ANEXOS_UPLOAD_EXTENSIONES_POR_REQUISITO).flat()),
];

/** Fallback seguro (el mas restrictivo) si un requisito no tiene lista propia. */
export const ANEXOS_UPLOAD_EXTENSIONES_DEFAULT = ["pdf"] as const;

/**
 * Formatos admitidos para un requisito de anexo. Sin requisito devuelve los de
 * "otros documentos"; con un requisito desconocido, el fallback mas restrictivo.
 */
export function extensionesPermitidasAnexo(requisito: string | null | undefined): readonly string[] {
  if (!requisito) return ANEXOS_OTROS_EXTENSIONES;
  return ANEXOS_UPLOAD_EXTENSIONES_POR_REQUISITO[requisito] ?? ANEXOS_UPLOAD_EXTENSIONES_DEFAULT;
}

/** Anexos requeridos por el SGC para la separación de stands. */
export const ANEXOS_REQUERIDOS: { key: string; label: string }[] = [
  { key: ANEXOS_KEYS.FICHA_RUC, label: "Ficha RUC (o equivalente, en caso de empresa extranjera)" },
  { key: ANEXOS_KEYS.VIGENCIA_PODER, label: "Vigencia de Poder (o equivalente, en caso de empresa extranjera)" },
  { key: ANEXOS_KEYS.DNI_REPRESENTANTE, label: "DNI o Pasaporte del Representante Legal" },
];

/**
 * Anexos que **bloquean** el envío a revisión Legal (SGC) si faltan
 * (decisión RF-13). La Ficha RUC se exige pero no bloquea.
 */
export const ANEXOS_BLOQUEANTES: string[] = [ANEXOS_KEYS.VIGENCIA_PODER, ANEXOS_KEYS.DNI_REPRESENTANTE];

/**
 * Modos de subsanación que declara el administrador cuando el SGC devuelve el trámite:
 *  - 
`nuevo_contrato`: el admin subirá una versión corregida; el cliente **espera** a que
 *    el contrato nuevo esté adjunto antes de poder firmarlo.
 *  - `mismo_contrato`: el cliente vuelve a firmar el contrato que ya tenía (puede firmar de inmediato).
 */
export const SGC_SUBSANACION_MODOS = {
  NUEVO_CONTRATO: "nuevo_contrato",
  MISMO_CONTRATO: "mismo_contrato",
} as const;
export type SgcSubsanacionModo = (typeof SGC_SUBSANACION_MODOS)[keyof typeof SGC_SUBSANACION_MODOS];

/**
 * Sugerencias (no cerradas) para el motivo de subsanación que declara el administrador cuando
 * el SGC devuelve el trámite. La casuística es **libre**: el admin puede escribir cualquier
 * motivo, y puede repetirse N veces (una por cada devolución). El `modo` define si el cliente
 * debe esperar a un contrato corregido del admin (
`nuevo_contrato`) o puede firmar el vigente.
 */
export const SGC_SUBSANACION_SUGERENCIAS: { modo: SgcSubsanacionModo; titulo: string; texto: string }[] = [
  {
    modo: SGC_SUBSANACION_MODOS.NUEVO_CONTRATO,
    titulo: "Prepararé un contrato nuevo",
    texto: "Subiré un contrato corregido para que el cliente lo firme.",
  },
  {
    modo: SGC_SUBSANACION_MODOS.MISMO_CONTRATO,
    titulo: "El cliente firmará el mismo contrato",
    texto: "El cliente vuelve a firmar el contrato que ya tenía.",
  },
];
export const SGC_CODE_PREFIX = "STAND";
export const SGC_EXPEDIENTE_NAME_PREFIX = "Separacion de stand";

/** Formatos admitidos por el SGC: extension → mime declarado exacto */
export const SGC_MIME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

export const SGC_MIME_TYPE_DEFAULT = "application/octet-stream";

/** Content-Type por extension para servir archivos subidos (/uploads/*). */
export const MIME_CONTENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  txt: "text/plain",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export const MIME_CONTENT_TYPE_DEFAULT = "application/octet-stream";

/** Largo maximo del nombre de un archivo entregado a otros sistemas, extension incluida. */
export const ARCHIVO_NOMBRE_MAX_CARACTERES = 255;

export const SGC_STEP_STATUS_LABELS: Record<string, string> = {
  [SGC_STEP_STATUSES.COMPLETED]: "Completado",
  [SGC_STEP_STATUSES.CURRENT]: "En curso",
  [SGC_STEP_STATUSES.PENDING]: "Pendiente",
  [SGC_STEP_STATUSES.REJECTED]: "Rechazado",
};

export const SGC_APPROVAL_MARK_LABELS: Record<string, string> = {
  [SGC_APPROVAL_MARKS.ACKNOWLEDGEMENT]: "Visto bueno",
  [SGC_APPROVAL_MARKS.VISA]: "Visado",
  [SGC_APPROVAL_MARKS.NORMAL_SIGNATURE]: "Firma",
  [SGC_APPROVAL_MARKS.STAMP]: "Sello",
};

/** Etapa del expediente en el SGC (una etapa desconocida se muestra tal cual llega). */
export const SGC_STAGE_LABELS: Record<string, string> = {
  [SGC_STAGES.DRAFTING]: "Elaboración",
  [SGC_STAGES.INTERNAL_REVIEW]: "Revisión interna",
  negotiation: "Negociación",
  [SGC_STAGES.APPROVAL]: "Aprobación",
  [SGC_STAGES.VALIDITY]: "Vigencia",
  [SGC_STAGES.CLOSED]: "Cerrado",
};

/** Textos del panel "Expediente SGC vinculado" (solicitudes de auspicios). */
export const SGC_VINCULO_UI = {
  TITULO: "Expediente SGC vinculado",
  CARGANDO: "Consultando el SGC…",
  REINTENTAR: "Reintentar",
  SIN_DOCUMENTOS: "El expediente no tiene documentos.",
  CARGA_ERROR: "No se pudo consultar el expediente en el SGC.",
  DESCARGA_ERROR: "No se pudo obtener el documento del SGC.",
  NOTA: "El contrato se trabajó y firmó en el SGC. El vínculo lo registra el SGC; si lo retira, la revisión vuelve a pendiente.",
} as const;

export const SGC_LIFECYCLE_LABELS: Record<string, string> = {
  [SGC_LIFECYCLE_STATUSES.DRAFT]: "Borrador",
  [SGC_LIFECYCLE_STATUSES.ACTIVE]: "Vigente",
  [SGC_LIFECYCLE_STATUSES.FINALIZED]: "Cerrado",
  [SGC_LIFECYCLE_STATUSES.OBSERVED]: "Observado",
  [SGC_LIFECYCLE_STATUSES.REJECTED]: "Rechazado",
};

/** Tipo de documento en el registro externo de Debida Diligencia. */
export const DD_TIPOS_DOCUMENTO_EMPRESA = {
  RUC: "RUC",
  RUT: "RUT",
  DNI: "DNI",
  EXTRANJERO: "EXTRANJERO",
  OTRO: "OTRO",
} as const;

export type DdTipoDocumentoEmpresa =
  (typeof DD_TIPOS_DOCUMENTO_EMPRESA)[keyof typeof DD_TIPOS_DOCUMENTO_EMPRESA];

// ── Debida Diligencia V2: relación comercial y personas vinculadas ──────────

/** Estados de una relación comercial (unidad de resultado de la DD V2). */
export const DD_ESTADOS_RELACION = {
  PENDIENTE: "pendiente",
  EN_REVISION: "en_revision",
  OBSERVADA: "observada",
  EN_LEGAL: "en_legal",
  APROBADA: "aprobada",
  RECHAZADA: "rechazada",
  SIN_RESPUESTA: "sin_respuesta",
} as const;

export type DdEstadoRelacion = (typeof DD_ESTADOS_RELACION)[keyof typeof DD_ESTADOS_RELACION];

export const DD_ESTADO_RELACION_LABELS: Record<DdEstadoRelacion, string> = {
  [DD_ESTADOS_RELACION.PENDIENTE]: "Pendiente",
  [DD_ESTADOS_RELACION.EN_REVISION]: "En revisión",
  [DD_ESTADOS_RELACION.OBSERVADA]: "Observada",
  [DD_ESTADOS_RELACION.EN_LEGAL]: "En revisión legal",
  [DD_ESTADOS_RELACION.APROBADA]: "APTO",
  [DD_ESTADOS_RELACION.RECHAZADA]: "NO APTO",
  [DD_ESTADOS_RELACION.SIN_RESPUESTA]: "SIN RESPUESTA",
};

/** Rol de una persona vinculada dentro de la empresa (no es la relación comercial). */
export const DD_TIPOS_VINCULO_PERSONA = {
  REPRESENTANTE_LEGAL: "representante_legal",
  APODERADO: "apoderado",
  DIRECTOR: "director",
  GERENTE: "gerente",
  BENEFICIARIO_FINAL: "beneficiario_final",
  SOCIO_10: "socio_10",
  EMPRESA_VINCULADA: "empresa_vinculada",
} as const;

export type DdTipoVinculoPersona =
  (typeof DD_TIPOS_VINCULO_PERSONA)[keyof typeof DD_TIPOS_VINCULO_PERSONA];

export const DD_TIPO_VINCULO_PERSONA_LABELS: Record<DdTipoVinculoPersona, string> = {
  [DD_TIPOS_VINCULO_PERSONA.REPRESENTANTE_LEGAL]: "Representante legal",
  [DD_TIPOS_VINCULO_PERSONA.APODERADO]: "Apoderado",
  [DD_TIPOS_VINCULO_PERSONA.DIRECTOR]: "Director",
  [DD_TIPOS_VINCULO_PERSONA.GERENTE]: "Gerente",
  [DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL]: "Beneficiario final",
  [DD_TIPOS_VINCULO_PERSONA.SOCIO_10]: "Socio o accionista (10% o más)",
  [DD_TIPOS_VINCULO_PERSONA.EMPRESA_VINCULADA]: "Empresa vinculada",
};

/**
 * Roles que pueden ser persona natural o juridica: un socio o accionista puede ser una
 * empresa (RUC 20 si es peruana, RUT / No domiciliado si es extranjera).
 */
export const DD_VINCULOS_PERSONA_ADMITEN_EMPRESA: readonly DdTipoVinculoPersona[] = [
  DD_TIPOS_VINCULO_PERSONA.SOCIO_10,
];

/** Roles que exigen porcentaje de participación (>= DD_PORCENTAJE_PARTICIPACION_MIN). */
export const DD_VINCULOS_PERSONA_CON_PORCENTAJE: readonly DdTipoVinculoPersona[] = [
  DD_TIPOS_VINCULO_PERSONA.BENEFICIARIO_FINAL,
  DD_TIPOS_VINCULO_PERSONA.SOCIO_10,
];

/** Plazo por defecto (días hábiles) para que el cliente responda una observación. */
export const DD_PLAZO_RESPUESTA_DIAS_DEFAULT = 3;








/**
 * Casos del manual contextual de "Mis reservas": segun el estado de la solicitud se abre la
 * guia exacta (observacion del Asociado o del area legal/SGC, firma, pago, etc.).
 */
export const MANUAL_CASOS = {
  FIRMAR_CONTRATO: "firmar-contrato",
  ASOCIADO_DOCUMENTOS: "asociado-documentos",
  ASOCIADO_CONTRATO: "asociado-contrato",
  SGC_DOCUMENTOS: "sgc-documentos",
  SGC_GRUPO: "sgc-grupo",
  SGC_CONTRATO: "sgc-contrato",
  SGC_SIN_DETALLE: "sgc-sin-detalle",
  SGC_REENVIAR: "sgc-reenviar",
  EN_REVISION: "en-revision",
  PAGO: "pago",
} as const;

export type ManualCaso = (typeof MANUAL_CASOS)[keyof typeof MANUAL_CASOS];

/** Orden de presentacion de los casos en el modal (de lo mas urgente a lo informativo). */
export const MANUAL_CASOS_ORDEN: readonly ManualCaso[] = [
  MANUAL_CASOS.SGC_SIN_DETALLE,
  MANUAL_CASOS.SGC_CONTRATO,
  MANUAL_CASOS.SGC_GRUPO,
  MANUAL_CASOS.SGC_DOCUMENTOS,
  MANUAL_CASOS.SGC_REENVIAR,
  MANUAL_CASOS.ASOCIADO_CONTRATO,
  MANUAL_CASOS.ASOCIADO_DOCUMENTOS,
  MANUAL_CASOS.FIRMAR_CONTRATO,
  MANUAL_CASOS.PAGO,
  MANUAL_CASOS.EN_REVISION,
];
