import type { NextResponse } from "next/server";
import { success } from "@/lib/server/api-response";
import { exigirAccesoABandejaPorId } from "@/lib/server/acceso-bandeja-solicitud";
import { auditarOperacion } from "@/lib/server/auditar-solicitud";
import { getSession } from "@/lib/server/auth";
import { requestMetadata } from "@/lib/server/request-metadata";
import { DomainError } from "@/lib/server/router";
import { services } from "@/lib/server/services";
import { API_ERROR_CODES, ROLES_EMPRESA_CONTRATO, ROLES_EMPRESA_CONTRATO_LABELS } from "@/lib/shared/constants";
import {
  empresasContratoBuscarSchema,
  empresasContratoCorregirFichaSchema,
  empresasContratoFichaSchema,
  solicitudesActualizarEmpresasContratoSchema,
  solicitudesDetalleSchema,
  solicitudesEmpresasContratoSchema,
} from "@/validators/solicitudes.validator";
import type {
  ActualizarEmpresasContratoRequestDTO,
  CambiarEmpresaContratoRequestDTO,
  CorregirFichaEmpresaContratoRequestDTO,
} from "@/types/dto/solicitudes/empresas-contrato-request.dto";
import type { EmpresaElegibleDTO, EmpresasContratoCambioDTO, EmpresasContratoDTO, FichaEmpresaContratoDTO } from "@/types/dto/solicitudes/empresas-contrato.dto";

type Sesion = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** Regla de la pantalla desde la que se entra; devuelve la respuesta de rechazo o null si puede continuar. */
type Acceso = (session: Sesion, solicitudId: string) => Promise<NextResponse | null>;

async function sesionRequerida(): Promise<Sesion> {
  const session = await getSession();
  if (!session) throw new DomainError("No autorizado", API_ERROR_CODES.UNAUTHORIZED, 401);
  return session;
}

const actorDe = (session: Sesion) => ({ sub: session.sub, email: session.email, permisos: session.permissions });

/** Pabellones: quien firma el contrato y quien factura. Los mismos pasos para cada pantalla, con su propio acceso. */
const crearControlador = (acceso: Acceso) => ({
  async consultar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const { id } = solicitudesDetalleSchema.parse({ id: new URL(request.url).searchParams.get("id") ?? "" });
    const sinAcceso = await acceso(session, id);
    if (sinAcceso) return sinAcceso;

    const result: EmpresasContratoDTO = await services.empresasContrato.consultar(id, session.permissions);
    return success(result);
  },

  /** @request CambiarEmpresaContratoRequestDTO — cambia la empresa que firma o la que factura y genera el contrato. */
  async cambiar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const dto: CambiarEmpresaContratoRequestDTO = solicitudesEmpresasContratoSchema.parse(await request.json());
    const sinAcceso = await acceso(session, dto.solicitudId);
    if (sinAcceso) return sinAcceso;

    const result: EmpresasContratoCambioDTO = await services.empresasContrato.cambiar(dto, actorDe(session));
    if (result.contratoGenerado) {
      const elegida = dto.rol === ROLES_EMPRESA_CONTRATO.CONTRATO ? result.contrato : result.facturacion;
      await auditarOperacion(
        request,
        session,
        "empresas-contrato",
        dto.solicitudId,
        `${ROLES_EMPRESA_CONTRATO_LABELS[dto.rol]}: ${elegida?.razonSocial ?? dto.empresaId}`,
        { rol: dto.rol, empresaId: dto.empresaId, contrato: result.contratoGenerado },
      );
    }
    return success(result);
  },

  /** @request ActualizarEmpresasContratoRequestDTO — lleva a la solicitud los datos corregidos de sus empresas. */
  async actualizar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    const dto: ActualizarEmpresasContratoRequestDTO = solicitudesActualizarEmpresasContratoSchema.parse(await request.json());
    const sinAcceso = await acceso(session, dto.solicitudId);
    if (sinAcceso) return sinAcceso;

    const result: EmpresasContratoCambioDTO = await services.empresasContrato.actualizarDatos(dto, actorDe(session));
    await auditarOperacion(
      request,
      session,
      "empresas-contrato-datos",
      dto.solicitudId,
      result.contratoGenerado
        ? "Actualizó los datos de las empresas de la solicitud y generó el contrato"
        : "Actualizó los datos de facturación de la solicitud (el contrato firmado no cambia)",
      { rol: dto.rol, contrato: result.contratoGenerado },
    );
    return success(result);
  },
});

/** Solicitudes PI: exige la bandeja de la solicitud. */
export const empresasContratoSolicitudesController = crearControlador(exigirAccesoABandejaPorId);

const accesoFacturacion: Acceso = async (session) => {
  services.facturacion.autorizarGestion(session.permissions);
  return null;
};

/**
 * Facturacion PI: basta el permiso de Facturacion. Ese personal no entra a Empresas, asi que aqui tiene lo justo:
 * buscar la empresa y leer o corregir los datos que usa la solicitud.
 */
export const empresasContratoFacturacionController = {
  ...crearControlador(accesoFacturacion),

  async buscar(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    services.facturacion.autorizarGestion(session.permissions);
    const { q } = empresasContratoBuscarSchema.parse({ q: new URL(request.url).searchParams.get("q") ?? "" });
    const result: EmpresaElegibleDTO[] = await services.empresasContrato.buscar(q, session.permissions);
    return success(result);
  },

  async ficha(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    services.facturacion.autorizarGestion(session.permissions);
    const input = empresasContratoFichaSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const result: FichaEmpresaContratoDTO = await services.empresasContrato.ficha(input, session.permissions);
    return success(result);
  },

  /** @request CorregirFichaEmpresaContratoRequestDTO — la ficha de Empresas registra que cambio y quien (auditoria). */
  async corregirFicha(request: Request): Promise<NextResponse> {
    const session = await sesionRequerida();
    services.facturacion.autorizarGestion(session.permissions);
    const dto: CorregirFichaEmpresaContratoRequestDTO = empresasContratoCorregirFichaSchema.parse(await request.json());
    const result: FichaEmpresaContratoDTO = await services.empresasContrato.corregirFicha(dto, actorDe(session), {
      email: session.email,
      ...requestMetadata(request),
    });
    return success(result);
  },
};
