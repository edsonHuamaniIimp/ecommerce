import { describe, expect, it } from "vitest";
import { codigoSolicitud, esCodigoSolicitud, prefijoIdDesdeCodigo } from "../codigo-solicitud";
import { construirCodigoExpediente } from "@/lib/shared/mappers/sgc";
import type { SolicitudRow } from "@/domain/models/entities";

const ID = "e731b1a3-14b2-4609-91fc-1f1d27bb4d13";

describe("codigo corto de solicitud", () => {
  it("son los primeros 8 caracteres del id en mayusculas", () => {
    expect(codigoSolicitud(ID)).toBe("E731B1A3");
  });

  it("coincide con el sufijo del expediente SGC", () => {
    const codigo = construirCodigoExpediente({ id: ID, standCodes: ["622"] } as SolicitudRow);
    expect(codigo.endsWith(`-${codigoSolicitud(ID)}`)).toBe(true);
  });

  it("reconoce un codigo escrito en el buscador y lo lleva al prefijo del id", () => {
    expect(esCodigoSolicitud(" e731B1a3 ")).toBe(true);
    expect(prefijoIdDesdeCodigo(" E731B1A3 ")).toBe("e731b1a3");
    expect(ID.startsWith(prefijoIdDesdeCodigo("E731B1A3"))).toBe(true);
  });

  it("no confunde stands, RUC ni nombres con un codigo", () => {
    for (const texto of ["622", "20147720573", "BLOQUE-622", "ACME SAC", "E731B1A"]) {
      expect(esCodigoSolicitud(texto)).toBe(false);
    }
  });
});
