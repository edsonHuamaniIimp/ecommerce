import type { EmpresaDTO } from "./empresa.dto";

/** Resultado del cambio del correo de acceso de la cuenta del Portal de la empresa. */
export interface ResultadoCambioCorreoAccesoDTO {
  /** Correo de acceso anterior (puede ser el provisional `acceso-<documento>@acceso.iimp`). */
  emailAnterior: string;
  /** Correo de acceso vigente. */
  emailNuevo: string;
  /** true = el correo del representante legal de la ficha tambien se actualizo. */
  representanteActualizado: boolean;
  /** true = se envio el aviso al correo nuevo; false = no se pudo enviar. */
  avisoEnviado: boolean;
  /** Ficha actualizada (incluye `cuentaEmail`). */
  empresa: EmpresaDTO;
}
