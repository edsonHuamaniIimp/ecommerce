import 'server-only';

import { getPlantillaEmail } from "@/lib/server/mail-templates";
import type { DatosPlantilla, PlantillaEmailKind } from "@/lib/server/mail-templates";
import { EMAIL_ENVIO } from "@/lib/shared/constants";

const RESEND_API_URL = "https://api.resend.com/emails";

const API_KEY = process.env.RESEND_API_KEY;

/**
 * Plantillas que nunca deben redirigirse al correo de notificaciones:
 * son de seguridad/cuenta y deben ir al correo de acceso original.
 */
const PLANTILLAS_SIN_REDIRECCION: ReadonlySet<PlantillaEmailKind> = new Set([
  "codigo-registro",
  "reset-password",
  "credenciales-empresa",
  "cambio-correo-acceso",
  "invitacion-cuenta",
  "rechazo-cuenta",
  "notificacion-solicitud-cuenta",
  "notificacion-verificacion",
]);

/**
 * Resuelve el correo de notificaciones verificado del usuario.
 * Si el destinatario es el correo de acceso, representante o contacto de una
 * empresa, se usa la preferencia verificada; si no existe, se conserva `to`.
 */
async function resolverDestinoNotificacion(to: string, plantilla: PlantillaEmailKind): Promise<string> {
  if (PLANTILLAS_SIN_REDIRECCION.has(plantilla)) return to;
  const normalizado = to.trim().toLowerCase();
  if (!normalizado) return to;
  try {
    const { prisma } = await import("./db");
    const directo = await prisma.userRole.findFirst({
      where: {
        email: normalizado,
        notificationEmail: { not: null },
        notificationEmailVerifiedAt: { not: null },
      },
      select: { notificationEmail: true },
    });
    if (directo?.notificationEmail) return directo.notificationEmail;

    const empresa = await prisma.empresa.findFirst({
      where: {
        OR: [
          { representanteCorreo: normalizado },
          { emailContacto: normalizado },
          { emailFacturacion: normalizado },
        ],
      },
      select: { id: true },
    });
    if (!empresa) return to;

    const usuario = await prisma.userRole.findFirst({
      where: {
        empresaId: empresa.id,
        notificationEmail: { not: null },
        notificationEmailVerifiedAt: { not: null },
      },
      select: { notificationEmail: true },
    });
    return usuario?.notificationEmail ?? to;
  } catch {
    return to;
  }
}

/**
 * Remitente de los correos transaccionales (runtime):
 * EMAIL_FROM (ej. "no-reply@iimp.org.pe") > ADMIN_EMAIL > fallback historico.
 * La direccion debe pertenecer al dominio verificado en Resend.
 */
function getRemitente(): string {
  return process.env.EMAIL_FROM ?? process.env.ADMIN_EMAIL ?? "ext_analistaprogramador3@iimp.org.pe";
}

interface EmailParams {
  to: string;
  subject: string;
  html: string;
}

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Momentos (ms) de los envios dentro de la ventana actual, en orden de salida. */
const enviosEnVentana: number[] = [];
/** Cola de turnos: los envios concurrentes reservan su turno uno tras otro. */
let colaTurnos: Promise<void> = Promise.resolve();

/**
 * Espera un turno de envio: nunca salen mas de `EMAIL_ENVIO.MAX_POR_VENTANA` correos
 * por ventana en esta instancia (los avisos masivos se mandan con Promise.all).
 */
function reservarTurnoEnvio(): Promise<void> {
  const turno = colaTurnos.then(async () => {
    for (;;) {
      const ahora = Date.now();
      let masAntiguo = enviosEnVentana[0];
      while (masAntiguo !== undefined && ahora - masAntiguo >= EMAIL_ENVIO.VENTANA_MS) {
        enviosEnVentana.shift();
        masAntiguo = enviosEnVentana[0];
      }
      if (masAntiguo === undefined || enviosEnVentana.length < EMAIL_ENVIO.MAX_POR_VENTANA) {
        enviosEnVentana.push(ahora);
        return;
      }
      await esperar(EMAIL_ENVIO.VENTANA_MS - (ahora - masAntiguo));
    }
  });
  colaTurnos = turno.catch(() => undefined);
  return turno;
}

/** Espera antes de reintentar un 429: `retry-after` (segundos) acotado entre el minimo y el tope. */
function esperaReintento(res: Response): number {
  const segundos = Number(res.headers.get("retry-after"));
  const pedida = Number.isFinite(segundos) && segundos > 0 ? segundos * 1000 : 0;
  return Math.min(
    Math.max(pedida, EMAIL_ENVIO.ESPERA_REINTENTO_MS),
    EMAIL_ENVIO.ESPERA_REINTENTO_MAX_MS,
  );
}

/**
 * Envio de correo transaccional (Resend).
 * Respeta el limite de solicitudes por segundo y reintenta los 429.
 * Las PLANTILLAS viven en `lib/server/mail-templates/` (una por modulo), no aqui.
 */
export async function sendEmail({ to, subject, html }: EmailParams): Promise<boolean> {
  if (!API_KEY) {
    console.warn("[email] RESEND_API_KEY no configurada — no se envio correo.");
    return false;
  }

  const body = JSON.stringify({
    from: `Contratos Stands IIMP <${getRemitente()}>`,
    to,
    subject,
    html,
  });

  try {
    for (let intento = 1; intento <= EMAIL_ENVIO.MAX_INTENTOS; intento += 1) {
      await reservarTurnoEnvio();
      const res = await fetch(RESEND_API_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${API_KEY}`,
          "Content-Type": "application/json",
        },
        body,
      });

      if (res.ok) return true;

      const detalle = await res.text().catch(() => "");
      const reintentable =
        res.status === EMAIL_ENVIO.HTTP_LIMITE_EXCEDIDO &&
        !detalle.includes(EMAIL_ENVIO.ERROR_CUOTA) &&
        intento < EMAIL_ENVIO.MAX_INTENTOS;
      if (!reintentable) {
        console.error(
          `[email] Resend error ${res.status} (intento ${intento}/${EMAIL_ENVIO.MAX_INTENTOS}) "${subject}": ${detalle}`,
        );
        return false;
      }
      const espera = esperaReintento(res);
      console.warn(
        `[email] Resend 429 (intento ${intento}/${EMAIL_ENVIO.MAX_INTENTOS}) "${subject}": reintento en ${espera} ms`,
      );
      await esperar(espera);
    }
    return false;
  } catch (err) {
    console.error("[email] Error al enviar correo:", err);
    return false;
  }
}

/**
 * Envia un correo resolviendo la plantilla del idioma indicado
 * (`mail-templates/es` o `mail-templates/en`, fallback español).
 */
export async function enviarEmailPlantilla<K extends PlantillaEmailKind>(params: {
  to: string;
  plantilla: K;
  idioma: string | null | undefined;
  datos: DatosPlantilla[K];
}): Promise<boolean> {
  const to = await resolverDestinoNotificacion(params.to, params.plantilla);
  const { subject, html } = getPlantillaEmail(params.plantilla, params.idioma, params.datos);
  return sendEmail({ to, subject, html });
}
