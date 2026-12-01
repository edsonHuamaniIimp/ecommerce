import { BandejaSolicitudesPagina } from "@/components/solicitudes/bandeja-solicitudes-pagina";
import { SOLICITUDES_FILTRO_TIPO } from "@/lib/shared/constants";

export default function SolicitudesPage() {
  return <BandejaSolicitudesPagina tipo={SOLICITUDES_FILTRO_TIPO.REGULAR} />;
}
