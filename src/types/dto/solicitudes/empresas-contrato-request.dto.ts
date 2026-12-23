import type { RolEmpresaContrato } from "@/lib/shared/constants";
import type { DatosEmpresaContratoForm } from "@/lib/shared/utils/datos-empresa-contrato";

/** POST /api/facturacion/empresas-contrato/ficha: corrige la ficha de una empresa con los campos del formulario. */
export interface CorregirFichaEmpresaContratoRequestDTO {
  solicitudId: string;
  rol: RolEmpresaContrato;
  empresaId: string;
  /** Solo los campos corregidos; los que no usa ese rol no se guardan. */
  datos: Partial<DatosEmpresaContratoForm>;
}

/** POST /api/(solicitudes|facturacion)/empresas-contrato: elige la empresa que firma el contrato o la que factura. */
export interface CambiarEmpresaContratoRequestDTO {
  solicitudId: string;
  rol: RolEmpresaContrato;
  empresaId: string;
}

/** POST /api/(solicitudes|facturacion)/empresas-contrato/actualizar: lleva a la solicitud los datos vigentes de sus empresas. */
export interface ActualizarEmpresasContratoRequestDTO {
  solicitudId: string;
  /** Empresa cuyos datos se corrigieron: con dos empresas distintas, los de la otra no se tocan. */
  rol: RolEmpresaContrato;
}
