import 'server-only';
import { DomainError } from "@/domain/errors/domain-error";
import {
  API_ERROR_CODES,
  ENTIDADES_BUSQUEDA_CACHE,
  ENTIDADES_TIPO_DOCUMENTO,
  EVENTOS_API_PATHS,
  MENSAJE_SIE_LIMITE_BUSQUEDA,
  REGEX_RUC_ENTIDAD,
} from "@/lib/shared/constants";
import { fetchIimp } from "./liststand-client";
import { servicioEventosBaseUrl } from "./servicio-eventos";

/** KBServicios: solo queda la busqueda de personas (`searchpersonv00`), sin equivalente en SIE 2.0. */
const BASE_URL = process.env.ENTIDADES_API_URL ?? process.env.KBSERVICIOS_URL ?? "https://secure2.iimp.org:8443/KBServiciosPruebaIIMPJavaEnvironment";

interface SearchPersonParams {
  documento?: string;
  nombre?: string;
}

interface SearchEmpresaParams {
  nroDocument?: string;
  razonSocial?: string;
}

/** Entidad que devuelve `POST /publico/entidades/buscar` del SIE 2.0. */
interface EntidadSie {
  origen?: string;
  tipoDocumento?: string;
  numeroDocumento?: string;
  razonSocial?: string;
  codigo?: string;
}

/**
 * Empresa en el formato que leen los consumidores (el de `searchempresa` de KBServicios):
 * `ecicod` es el codigo SIE del cliente.
 */
export interface EmpresaSieLegacy {
  ecicod: string;
  razonSocial: string;
  numDocumento: string;
  tipoDocumento: string;
  origen: string;
}

export interface SearchEmpresaResult {
  success: boolean;
  message: string;
  ListInfoEmpresa: EmpresaSieLegacy[];
  /** Alias que leen la pantalla de auspicios y la busqueda de montajistas. */
  ListEmpresa: EmpresaSieLegacy[];
}

type TipoDocumentoEntidad = (typeof ENTIDADES_TIPO_DOCUMENTO)[keyof typeof ENTIDADES_TIPO_DOCUMENTO];

/** Cache en memoria del proceso: el SIE limita la busqueda publica (~30 consultas/min por IP). */
const cacheBusqueda = new Map<string, { expiraEn: number; empresas: EmpresaSieLegacy[] }>();

/** Solo pruebas: vacia el cache de busquedas de empresas. */
export function resetEntidadesCache(): void {
  cacheBusqueda.clear();
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Error externo: ${res.status}`);
  const json = (await res.json()) as T;
  return json;
}

function aLegacy(e: EntidadSie): EmpresaSieLegacy {
  return {
    ecicod: String(e.codigo ?? "").trim(),
    razonSocial: String(e.razonSocial ?? "").trim(),
    numDocumento: String(e.numeroDocumento ?? "").trim(),
    tipoDocumento: String(e.tipoDocumento ?? "").trim(),
    origen: String(e.origen ?? "").trim(),
  };
}

/**
 * Una consulta a `/publico/entidades/buscar`. 404 = sin resultados (lista vacia);
 * 429 = limite del SIE (error claro para el usuario); se cachea cada respuesta valida.
 */
async function buscarEntidades(
  tipoDocumento: TipoDocumentoEntidad,
  criterio: { NumeroDocumento: string } | { RazonSocial: string },
): Promise<EmpresaSieLegacy[]> {
  const valor = "NumeroDocumento" in criterio ? criterio.NumeroDocumento : criterio.RazonSocial;
  const clave = `${tipoDocumento}|${"NumeroDocumento" in criterio ? "doc" : "rs"}|${valor.toUpperCase()}`;
  const enCache = cacheBusqueda.get(clave);
  if (enCache && enCache.expiraEn > Date.now()) return enCache.empresas;

  const res = await fetchIimp(`${servicioEventosBaseUrl()}${EVENTOS_API_PATHS.ENTIDADES_BUSCAR}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ TipoDocumento: tipoDocumento, ...criterio }),
  });

  let empresas: EmpresaSieLegacy[];
  if (res.status === 404) {
    empresas = [];
  } else if (res.status === 429) {
    throw new DomainError(MENSAJE_SIE_LIMITE_BUSQUEDA, API_ERROR_CODES.TOO_MANY_REQUESTS, 429);
  } else if (res.status === 400) {
    const cuerpo = (await res.json().catch(() => null)) as { mensaje?: string } | null;
    throw new DomainError(cuerpo?.mensaje ?? "Busqueda de empresa invalida", API_ERROR_CODES.VALIDATION, 400);
  } else if (!res.ok) {
    throw new Error(`Error externo: ${res.status}`);
  } else {
    const data = (await res.json()) as { entidades?: EntidadSie[] };
    empresas = (Array.isArray(data.entidades) ? data.entidades : []).map(aLegacy);
  }

  if (cacheBusqueda.size >= ENTIDADES_BUSQUEDA_CACHE.MAX_ENTRADAS) {
    const masAntigua = cacheBusqueda.keys().next().value;
    if (masAntigua !== undefined) cacheBusqueda.delete(masAntigua);
  }
  cacheBusqueda.set(clave, { expiraEn: Date.now() + ENTIDADES_BUSQUEDA_CACHE.TTL_MS, empresas });
  return empresas;
}

export const entidadesClient = {
  async searchPerson(params: SearchPersonParams) {
    return post<{ success: boolean; message: string; ListInfoPersona: Record<string, unknown>[] }>(
      "/rest/searchpersonv00",
      params,
    );
  },

  /**
   * Busca empresas en el SIE 2.0 (reemplaza `searchempresa` de KBServicios, dado de baja).
   * - Por documento: 11 digitos = RUC; otro formato = empresa extranjera. Una sola consulta.
   * - Por razon social: primero RUC y, solo si no hay resultados, extranjeras (maximo 2 consultas).
   * Devuelve el formato legado (`ListInfoEmpresa` / `ListEmpresa` con `ecicod`).
   */
  async searchEmpresa(params: SearchEmpresaParams): Promise<SearchEmpresaResult> {
    const documento = (params.nroDocument ?? "").trim();
    const razonSocial = (params.razonSocial ?? "").trim();
    let empresas: EmpresaSieLegacy[] = [];

    if (documento) {
      const tipo = REGEX_RUC_ENTIDAD.test(documento) ? ENTIDADES_TIPO_DOCUMENTO.RUC : ENTIDADES_TIPO_DOCUMENTO.EXTRANJERA;
      empresas = await buscarEntidades(tipo, { NumeroDocumento: documento });
    } else if (razonSocial) {
      empresas = await buscarEntidades(ENTIDADES_TIPO_DOCUMENTO.RUC, { RazonSocial: razonSocial });
      if (empresas.length === 0) {
        empresas = await buscarEntidades(ENTIDADES_TIPO_DOCUMENTO.EXTRANJERA, { RazonSocial: razonSocial });
      }
    }

    return { success: true, message: "", ListInfoEmpresa: empresas, ListEmpresa: empresas };
  },
};
