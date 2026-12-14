/**
 * Render de prueba de las plantillas de correo (sin RESEND_API_KEY).
 * Uso: npx tsx scripts/preview-email.ts <plantilla> <es|en>
 * Salida: <tmp>/email-<plantilla>-<idioma>.html
 * Ejemplo: npx tsx scripts/preview-email.ts revision-resultado en
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getPlantillaEmail } from "../src/lib/server/mail-templates";
import type { DatosPlantilla, PlantillaEmailKind } from "../src/lib/server/mail-templates";

const DATOS: { [K in PlantillaEmailKind]: DatosPlantilla[K] } = {
  "codigo-registro": { codigo: "482913", nombre: "Jorge Quispe" },
  "reset-password": { nombre: "Jorge Quispe", url: "https://ejemplo.pe/reset/token", minutos: 30 },
  "notificacion-verificacion": { codigo: "482913", email: "notificaciones@empresa.pe", minutos: 10 },
  "credenciales-empresa": {
    razonSocial: "Minera Cordillera S.A.C.",
    nombreContacto: "Jorge Quispe Ramos",
    email: "contacto@mineracordillera.pe",
    passwordTemporal: "TempPass22",
  },
  "cambio-correo-acceso": {
    razonSocial: "Minera Cordillera S.A.C.",
    emailAnterior: "antes@mineracordillera.pe",
    emailNuevo: "nuevo@mineracordillera.pe",
    destino: "nuevo",
  },
  "notificacion-solicitud-cuenta": {
    email: "contacto@mineracordillera.pe",
    nombre: "Jorge",
    apellidos: "Quispe",
    razonSocial: "Minera Cordillera S.A.C.",
    ruc: "20601234567",
  },
  "invitacion-cuenta": { nombre: "Jorge", razonSocial: "Minera Cordillera S.A.C.", token: "tok-123" },
  "rechazo-cuenta": { nombre: "Jorge", razonSocial: "Minera Cordillera S.A.C.", motivo: "Documentos incompletos" },
  "reserva-confirmacion": {
    standCodes: "BLOQUE-01, BLOQUE-04",
    razonSocial: "Minera Cordillera S.A.C.",
    documento: "RUC 20601234567",
    esMultiple: true,
    solicitudId: "sol-1",
  },
  "reserva-admin": {
    standCodes: "BLOQUE-01, BLOQUE-04",
    razonSocial: "Minera Cordillera S.A.C.",
    documento: "RUC 20601234567",
    emailCliente: "contacto@mineracordillera.pe",
    solicitudId: "sol-1",
  },
  "revision-resultado": {
    standCode: "BLOQUE-01",
    empresa: "Minera Cordillera S.A.C.",
    nombre: "Jorge Quispe",
    email: "contacto@mineracordillera.pe",
    gessStandId: "stand-1",
    modo: "automatico",
    revisiones: [
      { area: "asociado", estado: "aprobado", comentario: "Todo conforme." },
      { area: "legal", estado: "aprobado", comentario: null },
    ],
  },
  "comprobante-pago": { standCode: "BLOQUE-01", tipo: "factura", numero: "F001-1234" },
  "facturacion-recordatorio-solicitud": {
    razonSocial: "Minera Cordillera S.A.C.",
    standCodes: "BLOQUE-01",
  },
  "facturacion-recordatorio-documentos": {
    razonSocial: "Minera Cordillera S.A.C.",
    standCodes: "BLOQUE-01",
    faltantes: ["Orden de compra (OC)", "Hoja de entrada (HES)"],
  },
  "facturacion-factura-disponible": {
    razonSocial: "Minera Cordillera S.A.C.",
    standCodes: "BLOQUE-01",
    numero: "F001-1234",
    fechaEmision: "2026-11-13",
  },
  "facturacion-completar-requisitos": {
    razonSocial: "Minera Cordillera S.A.C.",
    standCodes: "BLOQUE-01",
  },
  "sgc-contrato-observado": { standCode: "523", empresa: "PRODIMIN S.A.C.", motivo: "Corrige el contrato", autoRegenerado: true, url: "https://ejemplo.pe/dashboard/solicitudes" },
  "documentos-observados": {
    standCodes: "BLOQUE-01",
    documentos: ["Ficha RUC"],
    justificacion: "Documento ilegible.",
    url: "https://ejemplo.pe/dashboard/mis-solicitudes",
  },
  "dd-recibida": { codigo: "DD-2026-0142", razonSocial: "Minera Cordillera S.A.C." },
  "dd-observada": { codigo: "DD-2026-0142", razonSocial: "Minera Cordillera S.A.C.", observaciones: ["Vigencia de poderes vencida."] },
  "dd-aprobada": { codigo: "DD-2026-0142", razonSocial: "Minera Cordillera S.A.C.", fechaVencimiento: "2026-11-12" },
  "dd-rechazada": { codigo: "DD-2026-0142", razonSocial: "Minera Cordillera S.A.C.", motivo: "Documentacion inconsistente." },
  "dd-legal-revision": { codigo: "DD-2026-0142", razonSocial: "Minera Cordillera S.A.C.", motivo: "Documentacion inconsistente." },
  "dd-comunicaciones-derivacion": {
    derivadoPor: "sig@iimp.org.pe",
    expedientes: [
      {
        codigo: "DD-2026-0142",
        razonSocial: "Minera Cordillera S.A.C.",
        vinculos: [
          { nombre: "Minera Cordillera S.A.C.", tipo: "empresa" },
          { nombre: "Jorge Quispe Ramos", tipo: "representante" },
        ],
      },
      { codigo: "DD-2026-0143", razonSocial: "Andes Drilling S.A.", vinculos: [{ nombre: "Ana Pérez", tipo: "beneficiario" }] },
    ],
  },
  "dd-subsanada": { codigo: "DD-2026-0142", razonSocial: "Minera Cordillera S.A.C.", observacionesRespondidas: 4 },
  "dd-reputacion-completa": {
    codigo: "DD-2026-0142",
    razonSocial: "Minera Cordillera S.A.C.",
    revisor: "comunicaciones@iimp.org.pe",
    vinculos: [
      { nombre: "Minera Cordillera S.A.C.", tipo: "empresa", resultado: "ACEPTADO" },
      { nombre: "Jorge Quispe Ramos", tipo: "representante", resultado: "OBSERVADO" },
    ],
    ruta: "/dashboard/debida-diligencia/matriz/fila-1",
  },
  "dd-legal-resuelta": {
    codigo: "DD-2026-0142",
    razonSocial: "Minera Cordillera S.A.C.",
    decision: "No requiere DD reforzada",
    motivo: "Sin hallazgos relevantes.",
    gerencia: false,
    noApto: false,
    revisor: "legal@iimp.org.pe",
    ruta: "/dashboard/debida-diligencia/matriz/fila-1",
  },
};

const plantilla = (process.argv[2] ?? "revision-resultado") as PlantillaEmailKind;
const idioma = process.argv[3] ?? "en";
if (!(plantilla in DATOS)) throw new Error(`Plantilla desconocida: ${plantilla}`);

const { subject, html } = getPlantillaEmail(plantilla, idioma, DATOS[plantilla] as never);
const destino = path.join(os.tmpdir(), `email-${plantilla}-${idioma}.html`);
fs.writeFileSync(destino, html);
console.log(`Asunto: ${subject}`);
console.log(`HTML -> ${destino} (${html.length} chars)`);
