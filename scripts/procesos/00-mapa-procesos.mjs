/** Mapa de procesos del portal (nivel 0). Se dibuja con scripts/procesos/dibujar-lamina.mjs. */
export const ancho = 1760;
export const alto = 1094;

const ESTRATEGICOS = [
  ["E1", "Planificar el evento", "Evento, salas, stands y plano"],
  ["E2", "Definir tarifas y cuotas", "Precios, descuentos y cronograma"],
  ["E3", "Definir reglas de evaluación", "Criterios, plazos y vigencia de la DD"],
  ["E4", "Medir resultados", "Panel de control y reportes"],
];
const OPERATIVOS = [
  ["P1", "Registrar al cliente", "Cuenta, empresa y accesos", ["Alta por el cliente", "Alta por el administrador"]],
  ["P2", "Evaluar a la empresa", "Debida diligencia (DD)", ["Registro y envío", "Revisión de documentos", "Evaluación de vínculos", "Revisión de Legal", "Conclusión final", "Vigencia y renovación", "Importación desde Excel"]],
  ["P3", "Contratar stands", "Solicitud, documentos y firma", ["Solicitud regular", "Pabellón internacional", "Stands y auspicios"]],
  ["P4", "Aprobar el contrato", "Revisión de Legal y Gerencia", ["Expediente en el SGC", "Observación y subsanación"]],
  ["P5", "Facturar y cobrar", "Cuotas, facturas y pagos", ["Orden de pago", "Factura por el SIE", "Seguimiento del pago"]],
];
const SOPORTE = [
  ["S1", "Usuarios, roles y permisos"],
  ["S2", "Integraciones: SGC, SIE y correo"],
  ["S3", "Alertas y notificaciones"],
  ["S4", "Archivo de documentos"],
  ["S5", "Historial y auditoría"],
  ["S6", "Manuales y capacitación"],
];

const banda = (titulo, y, h, contenido, color, fondo) => `
  <div style="position:absolute;left:150px;top:${y}px;width:1460px;height:${h}px;background:${fondo};border:1.5px solid ${color};border-radius:12px;box-sizing:border-box">
    <div style="position:absolute;left:20px;top:14px;font-size:19px;font-weight:700;color:${color};letter-spacing:.4px">${titulo}</div>
    ${contenido}
  </div>`;
const lateral = (x, titulo, texto) => `
  <div style="position:absolute;left:${x}px;top:100px;width:100px;height:964px;background:#0F2D52;border-radius:12px;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:14px;padding:0 10px;box-sizing:border-box">
    <div style="font-size:19px;font-weight:700;color:#F2D98A">${titulo}</div><div style="font-size:16px;line-height:1.3">${texto}</div>
  </div>`;

const estrategicos = ESTRATEGICOS.map(([c, t, d], i) => `
  <div style="position:absolute;left:${20 + i * 357}px;top:48px;width:345px;height:88px;background:#fff;border:1px solid #CBD5E1;border-radius:8px;padding:14px 16px;box-sizing:border-box">
    <div style="font-size:18px;font-weight:700;color:#0F2D52">${c} · ${t}</div><div style="font-size:16px;color:#475569;margin-top:5px">${d}</div>
  </div>`).join("");
const operativos = OPERATIVOS.map(([c, t, d, partes], i) => `
  <div style="position:absolute;left:${20 + i * 284}px;top:52px;width:284px;height:112px;background:${i === 1 ? "#C9A227" : "#0F2D52"};color:${i === 1 ? "#1F2937" : "#fff"};clip-path:polygon(0 0,91% 0,100% 50%,91% 100%,0 100%,9% 50%);display:flex;flex-direction:column;justify-content:center;padding:0 30px 0 42px;box-sizing:border-box">
    <div style="font-size:19px;font-weight:700">${c} · ${t}</div><div style="font-size:15.5px;margin-top:4px">${d}</div>
  </div>
  <div style="position:absolute;left:${34 + i * 284}px;top:184px;width:244px">
    ${partes.map((p, n) => `<div style="background:#fff;border:1px solid #CBD5E1;border-radius:7px;padding:8px 12px;margin-bottom:5px;font-size:16px;color:#1F2937"><b style="color:#0F2D52">${c}.${n + 1}</b> ${p}</div>`).join("")}
  </div>`).join("");
const soporte = SOPORTE.map(([c, t], i) => `
  <div style="position:absolute;left:${20 + (i % 3) * 476}px;top:${48 + Math.floor(i / 3) * 62}px;width:464px;height:52px;background:#fff;border:1px solid #CBD5E1;border-radius:8px;display:flex;align-items:center;padding:0 16px;box-sizing:border-box;font-size:17px;color:#1F2937"><b style="color:#0F2D52;margin-right:9px">${c}</b>${t}</div>`).join("");

export const html = `
  <div style="position:relative;width:${ancho}px;height:${alto}px">
    <div style="position:absolute;left:30px;top:26px;font-size:28px;font-weight:700;color:#0F2D52">Mapa de procesos · Portal de Reserva de Stands del IIMP</div>
    ${lateral(30, "ENTRADA", "Empresa que quiere participar en el evento")}
    ${banda("PROCESOS ESTRATÉGICOS", 100, 156, estrategicos, "#1E3A5F", "#EFF4FA")}
    ${banda("PROCESOS OPERATIVOS", 278, 496, operativos, "#8A6D12", "#FDF9EC")}
    ${banda("PROCESOS DE SOPORTE", 796, 182, soporte, "#475569", "#F8FAFC")}
    <div style="position:absolute;left:150px;top:1000px;width:1460px;height:64px;border:1px dashed #94A3B8;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:17px;color:#334155;box-sizing:border-box;text-align:center;padding:0 24px">
      <span><b>Participan:</b> Cliente · Asociado · SIG / Logística · Comunicaciones · Legal · Gerencia · Facturación · Administrador</span>
    </div>
    ${lateral(1630, "SALIDA", "Stand contratado, facturado y pagado")}
  </div>`;
