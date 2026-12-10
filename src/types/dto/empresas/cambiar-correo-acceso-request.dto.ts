/** Cambio del correo de acceso (login) de la cuenta del Portal de la empresa (backoffice). */
export interface CambiarCorreoAccesoEmpresaRequestDTO {
  /** Id (uuid) de la empresa. */
  id: string;
  /** Correo nuevo de acceso; nunca el dominio provisional `acceso.iimp`. */
  email: string;
  /** true = tambien pasa a ser el correo del representante legal de la ficha. Default false. */
  actualizarRepresentante?: boolean;
}
