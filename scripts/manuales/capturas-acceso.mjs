/**
 * Capturas de las pantallas de acceso, sin sesion, para el manual del cliente (docs/08-manual/img).
 * Uso: node scripts/manuales/capturas-acceso.mjs [id-de-captura ...]
 */
import { capturar } from "./captura.mjs";

const PANTALLA = { width: 1280, height: 800 };

await capturar({
  salida: "docs/08-manual/img",
  capturas: [
    { id: "01-login", ruta: "/auth/login", vista: PANTALLA, listo: (c) => c.boton("Ingresar a la plataforma").waitFor({ timeout: 30000 }), pasos: (c) => c.pantalla() },
    { id: "15-solicitar-cuenta", ruta: "/auth/solicitar-cuenta", vista: { width: 1280, height: 940 }, listo: (c) => c.boton("Enviar solicitud").waitFor({ timeout: 30000 }), pasos: (c) => c.pantalla() },
  ],
});
