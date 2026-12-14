import { describe, expect, it } from "vitest";
import { getPlantillaEmail } from "../index";
import { DD_ETAPAS_ENVIO } from "@/lib/shared/constants";
import type { DatosPlantilla } from "../tipos";

const DATOS: { [K in keyof DatosPlantilla]: DatosPlantilla[K] } = {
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
    revisiones: [{ area: "logistica", estado: "aprobado", comentario: null }],
  },
  "comprobante-pago": {
    standCode: "BLOQUE-01",
    tipo: "factura",
    numero: "F001-1234",
  },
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
  "sgc-contrato-observado": { standCode: "523", empresa: "PRODIMIN S.A.C.", motivo: "Corrige el contrato", autoRegenerado: true, url: "https://ejemplo.pe/dashboard/solicitudes" },
  "documentos-observados": {
    standCodes: "197",
    documentos: ["Vigencia de Poder (o equivalente, en caso de empresa extranjera)"],
    justificacion: "El documento esta vencido.",
    url: "https://ejemplo.pe/dashboard/mis-solicitudes?solicitud=sol-1",
  },
};

const KINDS = Object.keys(DATOS) as (keyof DatosPlantilla)[];

describe("getPlantillaEmail", () => {
  it("todas las plantillas generan asunto y html en espanol", () => {
    for (const kind of KINDS) {
      const { subject, html } = getPlantillaEmail(kind, "es", DATOS[kind] as never);
      expect(subject.length, kind).toBeGreaterThan(0);
      expect(html.length, kind).toBeGreaterThan(50);
    }
  });

  it("todas las plantillas generan asunto y html en ingles", () => {
    for (const kind of KINDS) {
      const { subject, html } = getPlantillaEmail(kind, "en", DATOS[kind] as never);
      expect(subject.length, kind).toBeGreaterThan(0);
      expect(html.length, kind).toBeGreaterThan(50);
    }
  });

  it("el idioma cambia el asunto (es vs en)", () => {
    const es = getPlantillaEmail("credenciales-empresa", "es", DATOS["credenciales-empresa"]);
    const en = getPlantillaEmail("credenciales-empresa", "en", DATOS["credenciales-empresa"]);
    expect(es.subject).toContain("Portal del Cliente");
    expect(en.subject).toContain("Client Portal");
  });

  it("idioma invalido o nulo cae a espanol", () => {
    const es = getPlantillaEmail("invitacion-cuenta", "es", DATOS["invitacion-cuenta"]);
    const nulo = getPlantillaEmail("invitacion-cuenta", null, DATOS["invitacion-cuenta"]);
    const invalido = getPlantillaEmail("invitacion-cuenta", "pt", DATOS["invitacion-cuenta"]);
    expect(nulo.subject).toBe(es.subject);
    expect(invalido.subject).toBe(es.subject);
  });

  it("la plantilla de revision refleja el estado y escapa el contenido", () => {
    const { subject, html } = getPlantillaEmail("revision-resultado", "en", {
      ...DATOS["revision-resultado"],
      standCode: "<BLOQUE-01>",
    });
    expect(subject).toContain("Stand <BLOQUE-01>");
    expect(html).toContain("&lt;BLOQUE-01&gt;");
  });

  it("la aprobacion indica el siguiente paso (documentos para la factura)", () => {
    const { subject, html } = getPlantillaEmail("revision-resultado", "es", DATOS["revision-resultado"]);
    expect(subject).toContain("Solicitud aprobada");
    expect(html).toContain("ya revisaron y");
    expect(html).toContain("Siguiente paso: Envía tu solicitud de facturación");
    expect(html).toContain("Enviar solicitud de factura");
    expect(html).toContain("Mis documentos");
    expect(html).toContain("/dashboard/mis-pagos");
  });
});

describe("dd-recibida: estado segun la etapa del envio", () => {
  it("primer envio informa Documentacion recibida; subsanacion En revision; Legal En revision legal", () => {
    const base = { codigo: "DD-2026-0142", razonSocial: "Minera Cordillera S.A.C." };
    const recibida = getPlantillaEmail("dd-recibida", null, { ...base, etapa: DD_ETAPAS_ENVIO.RECIBIDA }).html;
    const revision = getPlantillaEmail("dd-recibida", null, { ...base, etapa: DD_ETAPAS_ENVIO.REVISION }).html;
    const legal = getPlantillaEmail("dd-recibida", null, { ...base, etapa: DD_ETAPAS_ENVIO.LEGAL }).html;
    expect(recibida).toContain("Documentación recibida (pendiente de revisión)");
    expect(revision).toContain("En revisión por Logística");
    expect(legal).toContain("En revisión legal");
    expect(getPlantillaEmail("dd-recibida", "en", { ...base, etapa: DD_ETAPAS_ENVIO.RECIBIDA }).html).toContain("Documents received");
  });

  it("dd-comunicaciones-derivacion: un correo con los vínculos agrupados por expediente", () => {
    const datos = DATOS["dd-comunicaciones-derivacion"];
    const varios = getPlantillaEmail("dd-comunicaciones-derivacion", "es", datos);
    expect(varios.subject).toBe("3 vínculos de 2 debidas diligencias derivados a Comunicaciones - IIMP");
    expect(varios.html).toContain("DD-2026-0142");
    expect(varios.html).toContain("DD-2026-0143");
    expect(varios.html).toContain("Jorge Quispe Ramos");
    expect(varios.html).toContain("(Representante legal)");
    expect(varios.html).toContain("(Beneficiario final)");
    expect(varios.html).toContain("/dashboard/debida-diligencia/reputacion");
    expect(varios.html).toContain("sig@iimp.org.pe");

    const uno = getPlantillaEmail("dd-comunicaciones-derivacion", "es", {
      derivadoPor: "sig@iimp.org.pe",
      expedientes: [{ codigo: "DD-2026-0142", razonSocial: "A & B <S.A.C.>", vinculos: [{ nombre: "Ana", tipo: null }] }],
    });
    expect(uno.subject).toBe("Vínculos derivados a Comunicaciones (DD-2026-0142) - IIMP");
    expect(uno.html).toContain("A &amp; B &lt;S.A.C.&gt;");

    const en = getPlantillaEmail("dd-comunicaciones-derivacion", "en", datos);
    expect(en.subject).toContain("referred to Communications");
    expect(en.html).toContain("(Legal representative)");
  });

  it("dd-reputacion-completa: aviso a SIG con todos los vínculos y su resultado", () => {
    const datos = DATOS["dd-reputacion-completa"];
    const es = getPlantillaEmail("dd-reputacion-completa", "es", datos);
    expect(es.subject).toBe("Revisión reputacional completa (DD-2026-0142) - IIMP");
    expect(es.html).toContain("2 vínculo(s)");
    expect(es.html).toContain("Jorge Quispe Ramos");
    expect(es.html).toContain("(Representante legal)");
    expect(es.html).toContain(": OBSERVADO");
    expect(es.html).toContain("comunicaciones@iimp.org.pe");
    expect(es.html).toContain("/dashboard/debida-diligencia/matriz/fila-1");

    const en = getPlantillaEmail("dd-reputacion-completa", "en", datos);
    expect(en.subject).toContain("Reputational review completed");
    expect(en.html).toContain("(Legal representative)");
  });

  it("dd-legal-resuelta: Legal devuelve la DD a SIG; NO APTO de Gerencia la cierra", () => {
    const datos = DATOS["dd-legal-resuelta"];
    const devuelta = getPlantillaEmail("dd-legal-resuelta", "es", datos);
    expect(devuelta.subject).toBe("Legal devolvió la debida diligencia a SIG (DD-2026-0142) - IIMP");
    expect(devuelta.html).toContain("Legal registró <strong>No requiere DD reforzada</strong>");
    expect(devuelta.html).toContain("Sin hallazgos relevantes.");
    expect(devuelta.html).toContain("Registra la decisión final de SIG");
    expect(devuelta.html).toContain("/dashboard/debida-diligencia/matriz/fila-1");

    const conforme = getPlantillaEmail("dd-legal-resuelta", "es", { ...datos, decision: "Conforme", gerencia: true, motivo: "" });
    expect(conforme.html).toContain("Gerencia registró <strong>Conforme</strong>");
    expect(conforme.html).not.toContain("Comentario de Legal");

    const noApto = getPlantillaEmail("dd-legal-resuelta", "es", { ...datos, decision: "NO APTO", gerencia: true, noApto: true });
    expect(noApto.subject).toBe("Debida diligencia NO APTO por Gerencia (DD-2026-0142) - IIMP");
    expect(noApto.html).toContain("La DD quedó cerrada");
    expect(noApto.html).not.toContain("Registra la decisión final de SIG");

    expect(getPlantillaEmail("dd-legal-resuelta", "en", datos).subject).toContain("Legal returned the due diligence to SIG");
  });
});
