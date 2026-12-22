/**
 * Datos del seed (roles + usuarios). Autocontenido: NO importa de `src/`, para poder
 * ejecutarse dentro de la imagen ECS standalone (`Dockerfile.ecs`) que no copia `src/`.
 */
const MODULOS_TODOS = ["sistema", "dashboard", "stands", "auspicios", "laboratorio", "facturacion", "solicitudes", "reservas", "eventos", "admin", "empresas", "debida_diligencia"];

export const ROLES_SEED: { nombre: string; descripcion: string; permisos: string[]; modulos: string[] }[] = [
  { nombre: "admin", descripcion: "Administrador del sistema", permisos: ["admin:full", "empresas:view", "empresas:manage", "dashboard:view", "eventos:datos", "documentacion:view", "stands:vinculacion", "stands:manage", "stands:plano", "roles:manage", "events:manage", "events:create", "events:edit", "events:toggle", "read:reservas", "mis-reservas:view", "write:reservas", "reservas:empresa", "approve:all", "solicitudes:view", "solicitudes:gestion", "solicitudes:pi", "solicitudes:auspicios", "solicitudes:review:asociado", "solicitudes:review:legal", "solicitudes:notify", "solicitudes:upload", "auspicios:view", "laboratorio:view", "laboratorio:manage", "facturacion:view", "pagos:view", "pagos:manage", "dd:ver", "dd:formulario", "dd:revision", "dd:legal", "dd:reputacion", "dd:panel"], modulos: MODULOS_TODOS },
  { nombre: "asociado", descripcion: "Area de Asociados (revision previa a Legal)", permisos: ["dashboard:view", "eventos:datos", "documentacion:view", "stands:plano", "auspicios:view", "read:reservas", "solicitudes:view", "solicitudes:gestion", "solicitudes:pi", "solicitudes:auspicios", "solicitudes:review:asociado"], modulos: MODULOS_TODOS },
  { nombre: "logistica", descripcion: "Area de Logistica", permisos: ["dashboard:view", "eventos:datos", "documentacion:view", "stands:manage", "stands:plano", "auspicios:view", "read:reservas", "approve:logistica", "solicitudes:view", "solicitudes:gestion", "solicitudes:pi", "solicitudes:auspicios", "dd:ver", "dd:panel", "dd:revision", "dd:matriz", "dd:informes", "dd:repositorio", "dd:importar"], modulos: MODULOS_TODOS },
  { nombre: "legal", descripcion: "Area Legal", permisos: ["dashboard:view", "eventos:datos", "documentacion:view", "stands:plano", "auspicios:view", "read:reservas", "approve:legal", "solicitudes:view", "solicitudes:gestion", "solicitudes:pi", "solicitudes:auspicios", "solicitudes:review:legal", "dd:ver", "dd:legal"], modulos: MODULOS_TODOS },
  { nombre: "comunicacion", descripcion: "Area de Comunicacion", permisos: ["dashboard:view", "eventos:datos", "documentacion:view", "stands:plano", "auspicios:view", "read:reservas", "approve:comunicacion", "solicitudes:view", "solicitudes:gestion", "solicitudes:pi", "solicitudes:auspicios", "dd:ver", "dd:reputacion"], modulos: MODULOS_TODOS },
  { nombre: "cliente", descripcion: "Cliente expositor", permisos: ["eventos:datos", "stands:plano", "mis-reservas:view", "write:reservas", "pagos:view", "pagos:manage", "dd:formulario"], modulos: MODULOS_TODOS },
  { nombre: "contabilidad", descripcion: "Gestion de facturacion y pagos", permisos: ["dashboard:view", "eventos:datos", "documentacion:view", "facturacion:view"], modulos: ["dashboard", "facturacion"] },
];

export const USUARIOS_SEED: { email: string; role: string; password: string; nombre: string; apellidos: string }[] = [
  { email: "admin@iimp.org.pe", role: "admin", password: "admin123", nombre: "Admin", apellidos: "IIMP" },
  { email: "test.admin@iimp.org.pe", role: "admin", password: "test123", nombre: "Admin", apellidos: "Test" },
  { email: "asociado@iimp.org.pe", role: "asociado", password: "asociado123", nombre: "Ana", apellidos: "Asociados" },
  { email: "logistica@iimp.org.pe", role: "logistica", password: "logistica123", nombre: "Carlos", apellidos: "Logistica" },
  { email: "test.logistica@iimp.org.pe", role: "logistica", password: "test123", nombre: "Carlos", apellidos: "Test Logistica" },
  { email: "legal@iimp.org.pe", role: "legal", password: "legal123", nombre: "Maria", apellidos: "Legal" },
  { email: "comunicacion@iimp.org.pe", role: "comunicacion", password: "comunicacion123", nombre: "Pedro", apellidos: "Comunicacion" },
  { email: "test.comunicacion@iimp.org.pe", role: "comunicacion", password: "test123", nombre: "Pedro", apellidos: "Test Comunicacion" },
  { email: "cliente@iimp.org.pe", role: "cliente", password: "cliente123", nombre: "Cliente", apellidos: "General" },
  { email: "test.cliente@iimp.org.pe", role: "cliente", password: "test123", nombre: "Cliente", apellidos: "Test" },
  { email: "ext_analistaprogramador3@iimp.org.pe", role: "admin", password: "admin123", nombre: "Edson", apellidos: "Huamani" },
];
