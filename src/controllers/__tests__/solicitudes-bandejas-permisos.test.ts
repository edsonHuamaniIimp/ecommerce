import { beforeEach, describe, expect, it, vi } from "vitest";
import { API_ERROR_CODES, PERMISSIONS, TIPOS_SOLICITUD } from "@/lib/shared/constants";

const getSession = vi.fn();
const detalle = vi.fn();
const listar = vi.fn();
const paisesConteo = vi.fn();

vi.mock("@/lib/server/auth", () => ({ getSession: (...args: unknown[]) => getSession(...args) }));
vi.mock("@/lib/server/services", () => ({
  services: {
    solicitudes: {
      detalle: (...args: unknown[]) => detalle(...args),
      listar: (...args: unknown[]) => listar(...args),
      paisesConteo: (...args: unknown[]) => paisesConteo(...args),
    },
  },
}));

import { solicitudesController } from "../solicitudes.controller";

const SOLICITUD_ID = "64b43919-2074-4657-9806-28b39a9e1a4f";
const EVENTO_ID = "11111111-1111-4111-8111-111111111111";

const sesionStaff = (...extra: string[]) => ({
  sub: "staff-1",
  email: "staff@iimp.org.pe",
  permissions: [PERMISSIONS.SOLICITUDES_VIEW, PERMISSIONS.SOLICITUDES_GESTION, ...extra],
});

const urlListar = (tipo?: string) =>
  new Request(`http://localhost/api/solicitudes/listar?eventoId=${EVENTO_ID}${tipo ? `&tipo=${tipo}` : ""}`);

describe("bandejas de solicitudes: permiso por tipo en el API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listar.mockResolvedValue({ data: [], total: 0, page: 1, perPage: 10, totalPages: 0 });
    paisesConteo.mockResolvedValue([]);
  });

  it("detalle: el personal sin permiso de auspicios no ve solicitudes de ese tipo", async () => {
    getSession.mockResolvedValue(sesionStaff());
    detalle.mockResolvedValue({ id: SOLICITUD_ID, userId: "cliente-1", tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO });

    const response = await solicitudesController.detalle(new Request(`http://localhost/api/solicitudes/detalle?id=${SOLICITUD_ID}`));

    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe(API_ERROR_CODES.FORBIDDEN);
  });

  it("detalle: con el permiso de la bandeja o siendo regular, se entrega", async () => {
    getSession.mockResolvedValue(sesionStaff(PERMISSIONS.SOLICITUDES_AUSPICIOS));
    detalle.mockResolvedValue({ id: SOLICITUD_ID, userId: "cliente-1", tipo: TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO });
    const url = `http://localhost/api/solicitudes/detalle?id=${SOLICITUD_ID}`;
    expect((await solicitudesController.detalle(new Request(url))).status).toBe(200);

    getSession.mockResolvedValue(sesionStaff());
    detalle.mockResolvedValue({ id: SOLICITUD_ID, userId: "cliente-1", tipo: null });
    expect((await solicitudesController.detalle(new Request(url))).status).toBe(200);
  });

  it("listar: pedir un tipo sin permiso responde 403 y no consulta datos", async () => {
    getSession.mockResolvedValue(sesionStaff());

    const response = await solicitudesController.listar(urlListar("reserva_empresa"));

    expect(response.status).toBe(403);
    expect(listar).not.toHaveBeenCalled();
  });

  it("listar: con permiso consulta solo ese tipo", async () => {
    getSession.mockResolvedValue(sesionStaff(PERMISSIONS.SOLICITUDES_PI));

    const response = await solicitudesController.listar(urlListar("reserva_empresa"));

    expect(response.status).toBe(200);
    expect(listar).toHaveBeenCalledWith(expect.objectContaining({ tipo: "reserva_empresa" }));
  });

  it("listar sin tipo: el personal sin permisos de PI/auspicios queda limitado a la regular", async () => {
    getSession.mockResolvedValue(sesionStaff());

    await solicitudesController.listar(urlListar());

    expect(listar).toHaveBeenCalledWith(expect.objectContaining({ tipo: "regular" }));
  });

  it("paises: aplica el mismo permiso y filtra por el tipo de la bandeja", async () => {
    getSession.mockResolvedValue(sesionStaff());
    const url = (tipo: string) => new Request(`http://localhost/api/solicitudes/paises?eventoId=${EVENTO_ID}&tipo=${tipo}`);

    expect((await solicitudesController.paisesConteo(url("reserva_empresa_auspicio"))).status).toBe(403);
    expect((await solicitudesController.paisesConteo(url("regular"))).status).toBe(200);
    expect(paisesConteo).toHaveBeenCalledWith({ eventoId: EVENTO_ID, tipo: "regular" });
  });
});
