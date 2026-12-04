import type { CampoDatosFacturacion } from "@/lib/shared/constants";

/** Un dato de la solicitud que cambiaria: valor actual y valor vigente en la ficha de la empresa. */
export interface CambioDatoFacturacionDTO {
  campo: CampoDatosFacturacion;
  etiqueta: string;
  actual: string | null;
  nuevo: string | null;
}

/** Vista previa (GET `/api/facturacion/actualizar-datos`): que cambiaria, sin guardar nada. */
export interface DatosFacturacionActualizablesResponseDTO {
  solicitudId: string;
  empresa: string;
  /** La solicitud ya esta registrada en el SIE: esos datos no se vuelven a enviar, solo rigen en los proximos envios. */
  registradaEnSie: boolean;
  cambios: CambioDatoFacturacionDTO[];
}

/** Resultado de POST `/api/facturacion/actualizar-datos`: lo que se aplico (vacio = ya estaba al dia). */
export interface ActualizarDatosFacturacionResponseDTO {
  actualizado: boolean;
  cambios: CambioDatoFacturacionDTO[];
}
