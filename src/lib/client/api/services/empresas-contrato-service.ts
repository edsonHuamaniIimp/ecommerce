import 'client-only';

import { EMPRESAS_CONTRATO_BUSQUEDA, type RolEmpresaContrato } from "@/lib/shared/constants";
import { camposCorregidos, cambiosDatosEmpresa, type CampoDatosEmpresaContrato, type DatosEmpresaContratoForm } from "@/lib/shared/utils/datos-empresa-contrato";
import type {
  ActualizarEmpresasContratoRequestDTO,
  CambiarEmpresaContratoRequestDTO,
  CorregirFichaEmpresaContratoRequestDTO,
} from "@/types/dto/solicitudes/empresas-contrato-request.dto";
import type { EmpresaElegibleDTO, EmpresasContratoCambioDTO, EmpresasContratoDTO, FichaEmpresaContratoDTO } from "@/types/dto/solicitudes/empresas-contrato.dto";
import { empresasService } from "./empresas-service";
import { internalApi } from "./internal-api";

/** Lo que se corrigio en el formulario de datos de una empresa. */
export interface CorreccionFicha {
  solicitudId: string;
  rol: RolEmpresaContrato;
  empresa: FichaEmpresaContratoDTO;
  form: DatosEmpresaContratoForm;
  campos: CampoDatosEmpresaContrato[];
}

/** Pabellones: quien firma y quien factura. Cada pantalla usa las rutas que permiten los permisos de quien entra. */
export interface EmpresasContratoService {
  consultar(solicitudId: string): Promise<EmpresasContratoDTO>;
  /** Cambia la empresa que firma o la que factura y genera el contrato. */
  cambiar(body: CambiarEmpresaContratoRequestDTO): Promise<EmpresasContratoCambioDTO>;
  /** Lleva a la solicitud los datos corregidos en la ficha de sus empresas. */
  actualizar(body: ActualizarEmpresasContratoRequestDTO): Promise<EmpresasContratoCambioDTO>;
  buscar(termino: string): Promise<EmpresaElegibleDTO[]>;
  ficha(solicitudId: string, rol: RolEmpresaContrato, empresaId: string): Promise<FichaEmpresaContratoDTO>;
  corregirFicha(correccion: CorreccionFicha): Promise<void>;
}

const pasosDe = (base: string) => ({
  consultar: (solicitudId: string) => internalApi.get<EmpresasContratoDTO>(`${base}?id=${encodeURIComponent(solicitudId)}`),
  cambiar: (body: CambiarEmpresaContratoRequestDTO) => internalApi.post<EmpresasContratoCambioDTO>(base, body),
  actualizar: (body: ActualizarEmpresasContratoRequestDTO) => internalApi.post<EmpresasContratoCambioDTO>(`${base}/actualizar`, body),
});

/** Solicitudes PI (administrador): la empresa se busca, lee y corrige en Empresas. */
export const empresasContratoSolicitudes: EmpresasContratoService = {
  ...pasosDe("/api/solicitudes/empresas-contrato"),
  buscar: async (termino) => (await empresasService.listar({ search: termino, perPage: EMPRESAS_CONTRATO_BUSQUEDA.RESULTADOS })).data ?? [],
  ficha: (_solicitudId, _rol, empresaId) => empresasService.detalle(empresaId),
  corregirFicha: async ({ rol, empresa, form, campos }) => {
    const cambios = cambiosDatosEmpresa(empresa, rol, form, campos);
    if (cambios) await empresasService.actualizar(cambios);
  },
};

const FACTURACION = "/api/facturacion/empresas-contrato";

/** Facturacion PI: todo con el permiso de Facturacion; el servidor limita la ficha a los datos del formulario. */
export const empresasContratoFacturacion: EmpresasContratoService = {
  ...pasosDe(FACTURACION),
  buscar: (termino) => internalApi.get<EmpresaElegibleDTO[]>(`${FACTURACION}/buscar?q=${encodeURIComponent(termino)}`),
  ficha: (solicitudId, rol, empresaId) =>
    internalApi.get<FichaEmpresaContratoDTO>(`${FACTURACION}/ficha?${new URLSearchParams({ solicitudId, rol, empresaId }).toString()}`),
  corregirFicha: async ({ solicitudId, rol, empresa, form, campos }) => {
    const body: CorregirFichaEmpresaContratoRequestDTO = { solicitudId, rol, empresaId: empresa.id, datos: camposCorregidos(empresa, rol, form, campos) };
    await internalApi.post<FichaEmpresaContratoDTO>(`${FACTURACION}/ficha`, body);
  },
};
