/** Piezas comunes de las laminas de estados (no es BPMN): cajas, flechas y notas en SVG. */
const COLOR = {
  gris: ["#F1F5F9", "#475569"], azul: ["#E8F0FA", "#1E3A5F"], ambar: ["#FDF3DC", "#A16207"],
  verde: ["#E7F6EC", "#15803D"], rojo: ["#FDECEC", "#B91C1C"],
};

/** Caja de un estado: `nombre` admite varias lineas (arreglo); `quien` es quien actua. */
export const caja = ([x, y, nombre, quien, color], { ancho, alto, letra = 20 }) => {
  const lineas = [nombre].flat();
  const inicio = y + alto / 2 - 5 - (lineas.length - 1) * 11;
  return `<rect x="${x}" y="${y}" width="${ancho}" height="${alto}" rx="14" fill="${COLOR[color][0]}" stroke="${COLOR[color][1]}" stroke-width="2.5"/>
  ${lineas.map((l, i) => `<text x="${x + ancho / 2}" y="${inicio + i * 22}" text-anchor="middle" font-size="${letra}" font-weight="700" fill="${COLOR[color][1]}">${l}</text>`).join("")}
  <text x="${x + ancho / 2}" y="${inicio + (lineas.length - 1) * 22 + 26}" text-anchor="middle" font-size="15.5" fill="#334155">${quien}</text>`;
};

/** Flecha por puntos con su texto: `[x, y, ...lineas]`. */
export const flecha = (puntos, [tx, ty, ...lineas], { ancla = "middle" } = {}) => `<path d="M${puntos.map((p) => p.join(",")).join(" L")}" fill="none" stroke="#334155" stroke-width="2.2" marker-end="url(#f)"/>
  ${lineas.map((l, i) => `<text x="${tx}" y="${ty + i * 19}" text-anchor="${ancla}" font-size="16" fill="#0F172A">${l}</text>`).join("")}`;

/** Recuadro de notas al pie: cada nota es `[titulo en negrita, texto]`. */
const notasAlPie = (notas, y, ancho) => `<rect x="50" y="${y}" width="${ancho - 80}" height="${notas.length * 30 + 26}" rx="12" fill="#F8FAFC" stroke="#CBD5E1"/>
  ${notas.map(([titulo, texto], i) => `<text x="74" y="${y + 34 + i * 30}" font-size="17" fill="#1F2937"><tspan font-weight="700">${titulo}</tspan> ${texto}</text>`).join("")}`;

/** Lamina completa: titulo, flechas debajo de las cajas y notas. */
export const lamina = ({ ancho, alto, titulo, flechas, cajas, notas, yNotas }) => `<svg width="${ancho}" height="${alto}" xmlns="http://www.w3.org/2000/svg" style="display:block">
  <defs><marker id="f" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#334155"/></marker></defs>
  <text x="50" y="58" font-size="28" font-weight="700" fill="#0F2D52">${titulo}</text>
  ${flechas.join("")}
  ${cajas.join("")}
  ${notasAlPie(notas, yNotas, ancho)}
</svg>`;
