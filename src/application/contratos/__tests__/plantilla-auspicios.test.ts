import fs from "node:fs";
import path from "node:path";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import ImageModule from "docxtemplater-image-module-free";
import { describe, expect, it } from "vitest";
import { PLANTILLAS_CONTRATO_AUSPICIOS } from "../contrato-service";
import { IDIOMAS } from "@/lib/shared/constants";

const PNG_1PX = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const cuotas = [
  { numero: 1, porcentaje: 50, monto: "590.00", fecha: "01/02/2027", simbolo: "US$" },
  { numero: 2, porcentaje: 50, monto: "590.00", fecha: "01/05/2027", simbolo: "US$" },
];

function render(datos: Record<string, unknown>): string {
  const ruta = path.join(process.cwd(), ...PLANTILLAS_CONTRATO_AUSPICIOS[IDIOMAS.ES]);
  const zip = new PizZip(fs.readFileSync(ruta));
  const imageModule = new ImageModule({
    centered: false,
    fileType: "docx",
    getImage: (valor: unknown) => Buffer.from(String(valor), "base64"),
    getSize: () => [100, 50],
  });
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true, modules: [imageModule] });
  doc.render(datos);
  return doc.getZip().file("word/document.xml")?.asText().replace(/<[^>]+>/g, " ") ?? "";
}

const base = {
  tiene_auspicios: true,
  tiene_stands: true,
  razon_social: "ACME SAC",
  ruc: "20123456789",
  domicilio_fiscal: "Av. Lima 123",
  representantes_clausula: "Juan Perez, identificado con DNI N.° 123",
  objeto_social: "actividades propias de su giro comercial",
  correo_participante: "acme@correo.com",
  firmante_fecha: "29 de noviembre de 2026",
  firma_exhibidor: PNG_1PX,
  representante_legal: "Juan Perez",
  firmante_empresa: "ACME SAC",
  firmante_nombre_cargo: "Juan Perez - Representante Legal",
  categoria_auspicio: "PLATINO",
  auspicios: [{ nombre_auspicio: "PLATINO", tipo_auspicio: "Principal", importe_auspicio: "1,000.00", simbolo_moneda: "US$" }],
  modulos: [{ modulo: "A-01", zona: "Pabellon 1", tipo: "Estandar", metraje: "9", frente: "3", fondo: "3" }],
  planos: [],
  simbolo_moneda: "US$",
  aus_neto: "1,000.00",
  aus_igv: "180.00",
  aus_total: "1,180.00",
  exh_neto: "500.00",
  exh_igv: "90.00",
  exh_total: "590.00",
  cuotas_auspicio: cuotas,
  cuotas_exhibicion: cuotas,
  moneda_codigo: "USD",
  cta_corriente: "191-2654294-1-59",
  cta_interbancaria: "002-191-002654294159-51",
  tipo_cuenta: "dolares americanos",
};

describe("plantilla de contrato Auspicio-Exhibicion", () => {
  it("rellena partes, anexos y cronogramas por componente", () => {
    const texto = render(base);
    expect(texto).toContain("ACME SAC");
    expect(texto).toContain("acme@correo.com");
    expect(texto).toContain("PLATINO");
    expect(texto).toContain("A-01");
    expect(texto).toContain("1,180.00");
    expect(texto).toContain("590.00");
    expect(texto).toContain("Cuota 2 (50% del total)");
    expect(texto).not.toMatch(/\{[#/%a-z_]+\}/);
  });

  it("omite el componente que no aplica", () => {
    const soloAuspicio = render({ ...base, tiene_stands: false, modulos: [], cuotas_exhibicion: [] });
    expect(soloAuspicio).toContain("1,180.00");
    expect(soloAuspicio).not.toContain("Precio Venta (Total a Pagar)");
    const soloStands = render({ ...base, tiene_auspicios: false, auspicios: [], cuotas_auspicio: [] });
    expect(soloStands).not.toContain("por el auspicio asciende");
    expect(soloStands).toContain("Precio Venta (Total a Pagar)");
  });
});
