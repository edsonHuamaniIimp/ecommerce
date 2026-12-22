/** Datos de DEMOSTRACION del Administrador para las capturas de los manuales. Empresas, personas y correos inventados. */
const EMPRESAS_BASE = [
  ["EMPRESA DEMO S.A.C.", "20999999991", "RUC", "Perú"], ["MINERA ANDINA DEMO S.A.C.", "20999999992", "RUC", "Perú"], ["TECNOLOGÍA MINERA DEMO S.A.", "20999999993", "RUC", "Perú"],
  ["EQUIPOS DEL SUR DEMO S.A.C.", "20999999994", "RUC", "Perú"], ["PABELLÓN PAÍS DEMO GMBH", "DE999999999", "RUT", "Alemania"], ["SERVICIOS DEMO E.I.R.L.", "20999999995", "RUC", "Perú"],
];
const PERSONAS = ["Ana Demo Rojas", "Luis Demo Paz", "Rosa Demo Quispe", "Juan Demo Torres", "Karl Demo Weber", "Elena Demo Vega"];
const correo = (i) => `contacto${i + 1}@empresademo.pe`;
const iso = (dia) => `2026-12-${String(dia).padStart(2, "0")}T15:00:00.000Z`;

export const EMPRESAS = EMPRESAS_BASE.map(([razonSocial, ruc, tipoDocumento, pais], i) => ({
  id: `emp-${i}`, ruc, tipoDocumento, pais, paisOrigen: pais, sieCode: i < 4 ? `9000${i}` : null, razonSocial, logoUrl: null, nombreComercial: null, direccionFiscal: "Av. Ejemplo 123, San Isidro, Lima", inicioOperaciones: null, telefono: "999888777", emailContacto: correo(i), emailFacturacion: correo(i),
  representanteLegalNombre: PERSONAS[i], representanteLegalTipoDocumento: "DNI", representanteLegalDni: `0000000${i + 1}`, representanteCorreo: correo(i), representanteCelular: "999888777", representanteDireccion: null, representanteSieCode: null, representanteUserId: null, partidaElectronica: null, nombreFriso: null,
  actividadEconomica: null, estadoContribuyente: "ACTIVO", facturarANombre: null, responsableExteminNombre: null, responsableExteminTelefono: null, responsableExteminTipoDocumento: "DNI", responsableExteminDni: null, responsableExteminEmail: null, responsablePagosNombre: null, responsablePagosTelefono: null,
  responsablePagosTipoDocumento: "DNI", responsablePagosDni: null, responsablePagosEmail: null, configCuotas: null, tipoComprobante: "factura", sitioWeb: null, representantesAdicionales: [], estado: i === 5 ? "inactiva" : "activa", cuentaCreada: i !== 3, cuentaEmail: i !== 3 ? correo(i) : null,
  notificationEmail: null, notificationEmailPending: null, notificationEmailVerifiedAt: null, primerAccesoCompletado: i < 3, datosValidadosEn: null, creadoPor: "admin@iimp.org.pe", createdAt: iso(10 + i), updatedAt: iso(10 + i),
}));
export const listarEmpresas = () => ({ data: EMPRESAS, total: EMPRESAS.length, page: 1, perPage: 10, totalPages: 1 });

const INTERNOS = [["asociado@iimp.org.pe", "asociado"], ["facturacion@iimp.org.pe", "contabilidad"], ["sig@iimp.org.pe", "logistica"]];
export const USUARIOS = [
  ...EMPRESAS.slice(0, 5).map((e, i) => ({
    id: `usr-${i}`, userId: `${8000 + i}`, email: correo(i), nombre: PERSONAS[i].split(" ")[0], apellidos: PERSONAS[i].split(" ").slice(1).join(" "), telefono: "999888777", ruc: e.ruc, rol: "cliente", empresaId: e.id, idEmpresa: e.sieCode ?? "", empresa: e.razonSocial, empresaRuc: e.ruc, empresaTipoDocumento: e.tipoDocumento,
    esPortal: true, sieCode: null, debeCambiarPassword: i === 4, flgActivo: i !== 3, reactivarEn: null,
  })),
  ...INTERNOS.map(([email, rol], i) => ({ id: `int-${i}`, userId: `${7000 + i}`, email, nombre: "Usuario", apellidos: "Demo", telefono: "", ruc: "", rol, empresaId: "", idEmpresa: "", empresa: "", empresaRuc: "", empresaTipoDocumento: "", esPortal: false, sieCode: null, debeCambiarPassword: false, flgActivo: true, reactivarEn: null })),
];
export const listarUsuarios = () => ({ data: USUARIOS, pagination: { page: 1, per_page: 10, total: USUARIOS.length, total_pages: 1 } });

export const SOLICITUDES_CUENTA = { solicitudes: [
  ["pendiente", 21, 0], ["pendiente", 20, 2], ["aprobada", 18, 1], ["rechazada", 17, 5],
].map(([estado, dia, i], n) => ({
  id: `cta-${n}`, email: correo(i), nombre: PERSONAS[i].split(" ")[0], apellidos: PERSONAS[i].split(" ").slice(1).join(" "), telefono: "999888777", razonSocial: EMPRESAS[i].razonSocial, ruc: EMPRESAS[i].ruc, cargo: "Gerencia comercial", mensaje: "Queremos reservar un stand.",
  estado, motivoRechazo: estado === "rechazada" ? "La empresa ya tiene una cuenta." : null, revisadoPor: estado === "pendiente" ? null : "admin@iimp.org.pe", revisadoEn: estado === "pendiente" ? null : iso(dia + 1), createdAt: iso(dia),
})) };

/** Solicitudes por pais (codigo ISO, empresas, solicitudes). */
export const PAISES = [["PE", 42, 58], ["DE", 3, 9], ["CN", 6, 11], ["CL", 5, 6], ["CA", 4, 5], ["US", 4, 4], ["SE", 2, 3], ["AU", 1, 1]].map(([pais, empresas, solicitudes]) => ({ pais, empresas, solicitudes }));
