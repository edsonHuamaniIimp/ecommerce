import type { DatosFacturacionSolicitud } from "./entities";
import type { EmpresaEntity } from "./empresa";

/** Empresas de una solicitud de pabellones con las que se arma el contrato. */
export interface EmpresasParaContrato {
  /** Empresa que firma el contrato. */
  contrato: EmpresaEntity;
  /** Datos con los que se factura (snapshot de la solicitud). */
  facturacion: DatosFacturacionSolicitud;
  /** true = factura otra empresa: figura en el contrato solo como quien paga. */
  distintas: boolean;
}

/** Lo que se guarda en la solicitud al cambiar una de sus empresas o corregir sus datos. */
export interface EmpresasContratoPersistir {
  /** Ids vigentes al calcular el cambio: si otra persona los cambio mientras tanto, no se pisa. */
  previo: { contratoEmpresaId: string | null; facturacionEmpresaId: string | null };
  /** Ids nuevos; null en ambos = la misma empresa firma y factura. */
  contratoEmpresaId: string | null;
  facturacionEmpresaId: string | null;
  datosFacturacion: DatosFacturacionSolicitud;
  /** true = cambia la empresa que factura (no se permite con la reserva ya registrada en el SIE). */
  cambiaFacturacion: boolean;
  /** Contacto y cuenta de la empresa del contrato (solicitud y stands); null = no cambian. */
  contacto: { email: string | null; userId: string | null } | null;
  /** Contrato nuevo del administrador; null = no se regenera. */
  contrato: { url: string; nombre: string } | null;
}
