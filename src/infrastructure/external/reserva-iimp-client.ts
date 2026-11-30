/**
 * Cliente del API de reserva de stands del IIMP (`POST /stands/reserva` y los
 * endpoints de archivos de la cuenta corriente): registra la reserva (contrato
 * + cuenta corriente); el IIMP factura cada cuota en su fecha.
 * Reusa la cuenta tecnica (acceso VTA) y el token cacheado de liststand.
 *
 * Doc: API-RESERVA-STAND-INTEGRACION.md (v2, 13-10-2026)
 */
import { API_ERROR_CODES } from "@/lib/shared/constants";
import { DomainError } from "@/lib/server/router";
import { fetchIimp, getIimpApiUrl, obtenerTokenIimp } from "@/infrastructure/external/liststand-client";
import type {
  IReservaIimpClient,
  ReservaIimpArchivo,
  ReservaIimpArchivoInput,
  ReservaIimpCuentaInput,
  ReservaIimpDocumento,
  ReservaIimpDocumentosCuotaInput,
  ReservaIimpDocumentosCuotaResponse,
  ReservaIimpInput,
  ReservaIimpRequisitos,
  ReservaIimpResponse,
} from "@/domain/ports/reserva-iimp-client";

function texto(valor: unknown): string {
  return valor === undefined || valor === null ? "" : String(valor);
}

function mapearDocumento(raw: Record<string, unknown> | null | undefined): ReservaIimpDocumento | null {
  if (!raw) return null;
  return {
    tipoDocumento: texto(raw.TipoDocumento),
    serie: texto(raw.Serie),
    numero: Number(raw.Numero ?? 0),
    fechaEmision: texto(raw.FechaEmision),
    tipoCambio: texto(raw.TipoCambio),
    igv: texto(raw.IGV),
    total: texto(raw.Total),
  };
}

function mapearArchivos(raw: unknown): ReservaIimpArchivo[] {
  const lista = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : [];
  return lista.map((a) => ({
    item: Number(a.Item ?? 0),
    tipo: texto(a.Tipo),
    cuota: a.Cuota === undefined || a.Cuota === null ? null : Number(a.Cuota),
    link: texto(a.Link),
    nombre: a.Nombre === undefined || a.Nombre === null ? null : texto(a.Nombre),
    fecha: texto(a.Fecha),
  }));
}

function cuerpoArchivo(a: ReservaIimpArchivoInput): Record<string, unknown> {
  return {
    Tipo: a.tipo,
    ...(a.cuota ? { Cuota: a.cuota } : {}),
    Link: a.link,
    ...(a.nombre ? { Nombre: a.nombre } : {}),
  };
}

function cuerpoRequisitos(r: ReservaIimpRequisitos): Record<string, unknown> {
  return {
    Oc: r.oc,
    Hes: r.hes,
    Plataforma: r.plataforma,
    PlataformaNombre: r.plataformaNombre,
    PlataformaUrl: r.plataformaUrl,
    Valorizacion: r.valorizacion,
    Otros: r.otros,
    Ninguna: r.ninguna,
    CuotaOrigen: r.cuotaOrigen,
  };
}

/** Cuerpo JSON (PascalCase) de `POST /stands/documentos`: factura (una linea por concepto) de una cuota siguiente. */
export function cuerpoDocumentosCuota(input: ReservaIimpDocumentosCuotaInput): Record<string, unknown> {
  return {
    NumeroSolicitud: input.numeroSolicitud,
    Cuota: input.cuota,
    Conceptos: input.conceptos.map((d) => ({ Item: d.item, Concepto: d.concepto, BaseImponible: d.baseImponible, Igv: d.igv, Monto: d.monto })),
    ...(input.textoLibre ? { TextoLibre: input.textoLibre } : {}),
    ...(input.requisitos ? { Requisitos: cuerpoRequisitos(input.requisitos) } : {}),
    ...(input.correosCopia && input.correosCopia.length > 0 ? { CorreosCopia: input.correosCopia } : {}),
    Archivos: (input.archivos ?? []).map(cuerpoArchivo),
  };
}

function mapearRespuesta(raw: Record<string, unknown>): ReservaIimpResponse {
  const cliente = (raw.Cliente ?? {}) as Record<string, unknown>;
  const stands = Array.isArray(raw.Stands) ? (raw.Stands as Record<string, unknown>[]) : [];
  const cuotas = Array.isArray(raw.Cuotas) ? (raw.Cuotas as Record<string, unknown>[]) : [];
  return {
    numeroSolicitud: texto(raw.NumeroSolicitud),
    contrato: texto(raw.Contrato),
    cuentaCorriente: Number(raw.CuentaCorriente ?? 0),
    cliente: {
      tipo: texto(cliente.Tipo),
      codigo: texto(cliente.Codigo),
      nombre: texto(cliente.Nombre),
      tipDocumento: texto(cliente.TipDocumento),
      numDocumento: texto(cliente.NumDocumento),
    },
    moneda: texto(raw.Moneda),
    stands: stands.map((s) => ({
      numero: texto(s.Numero),
      tipo: texto(s.Tipo),
      pabellon: texto(s.Pabellon),
      area: texto(s.Area),
      precio: texto(s.Precio),
    })),
    cuotas: cuotas.map((c) => ({
      cuota: Number(c.Cuota ?? 0),
      porcentaje: texto(c.Porcentaje),
      fecha: texto(c.Fecha),
      baseImponible: texto(c.BaseImponible),
      igv: texto(c.IGV),
      total: texto(c.Total),
      documento: mapearDocumento(c.Documento as Record<string, unknown> | null | undefined),
    })),
    baseImponible: texto(raw.BaseImponible),
    igv: texto(raw.IGV),
    total: texto(raw.Total),
    archivos: mapearArchivos(raw.Archivos),
  };
}

function cuerpo(input: ReservaIimpInput): Record<string, unknown> {
  const contacto = (c: { nombre: string; cargo?: string | null; tipoDocumento?: string | null; numDocumento?: string | null; email?: string | null; telefono?: string | null }) => ({
    Nombre: c.nombre,
    ...(c.cargo ? { Cargo: c.cargo } : {}),
    ...(c.tipoDocumento ? { TipoDocumento: c.tipoDocumento } : {}),
    ...(c.numDocumento ? { NumDocumento: c.numDocumento } : {}),
    ...(c.email ? { Email: c.email } : {}),
    ...(c.telefono ? { Telefono: c.telefono } : {}),
  });
  return {
    NumeroSolicitud: input.numeroSolicitud,
    TipEvCod: input.tipEvCod,
    EvenCod: input.evenCod,
    ...(input.moneda ? { Moneda: input.moneda } : {}),
    ...(input.tipoCambio ? { TipoCambio: input.tipoCambio } : {}),
    ...(input.tipoEnvio ? { TipoEnvio: input.tipoEnvio } : {}),
    Stands: input.stands,
    ...(input.auspicios && input.auspicios.length > 0
      ? {
          Auspicios: input.auspicios.map((a) => ({
            Codigo: a.codigo,
            Nombre: a.nombre,
            Tipo: a.tipo,
            PrecioLista: a.precioLista,
            DescuentoPorcentaje: a.descuentoPorcentaje,
            DescuentoMonto: a.descuentoMonto,
            PrecioNeto: a.precioNeto,
            BaseImponible: a.baseImponible,
            Igv: a.igv,
            Monto: a.monto,
          })),
        }
      : {}),
    ...(input.standsDetalle && input.standsDetalle.length > 0
      ? {
          StandsDetalle: input.standsDetalle.map((s) => ({
            Numero: s.numero,
            PrecioLista: s.precioLista,
            DescuentoPorcentaje: s.descuentoPorcentaje,
            DescuentoMonto: s.descuentoMonto,
            PrecioNeto: s.precioNeto,
          })),
        }
      : {}),
    ...(input.comercial
      ? {
          Comercial: {
            TipoDescuento: input.comercial.tipoDescuento,
            SumaLista: input.comercial.sumaLista,
            DescuentoTotal: input.comercial.descuentoTotal,
            BaseImponible: input.comercial.baseImponible,
            TasaIgv: input.comercial.tasaIgv,
            Igv: input.comercial.igv,
            Total: input.comercial.total,
          },
        }
      : {}),
    ...(input.modalidad ? { Modalidad: input.modalidad } : {}),
    TipoFacturacion: input.tipoFacturacion,
    TipDocFacturacion: input.tipDocFacturacion,
    NumDocFacturacion: input.numDocFacturacion,
    ...(input.razonSocial ? { RazonSocial: input.razonSocial } : {}),
    ...(input.pais ? { Pais: input.pais } : {}),
    ...(input.apellidoPaternoFact ? { ApellidoPaternoFact: input.apellidoPaternoFact } : {}),
    ...(input.apellidoMaternoFact ? { ApellidoMaternoFact: input.apellidoMaternoFact } : {}),
    ...(input.nombresFact ? { NombresFact: input.nombresFact } : {}),
    DirFacturacion: input.dirFacturacion,
    ...(input.web ? { Web: input.web } : {}),
    ...(input.telefono ? { Telefono: input.telefono } : {}),
    ...(input.friso ? { Friso: input.friso } : {}),
    Contactos: {
      Contrato: contacto(input.contactos.contrato),
      ...(input.contactos.responsable ? { Responsable: contacto(input.contactos.responsable) } : {}),
      Pagos: contacto(input.contactos.pagos),
    },
    Cuotas: input.cuotas.map((c) => ({
      Porcentaje: c.porcentaje,
      Fecha: c.fecha,
      ...(c.textoLibre ? { TextoLibre: c.textoLibre } : {}),
      ...(c.baseImponible ? { BaseImponible: c.baseImponible } : {}),
      ...(c.igv ? { Igv: c.igv } : {}),
      ...(c.monto ? { Monto: c.monto } : {}),
      ...(c.conceptos && c.conceptos.length > 0
        ? {
            Conceptos: c.conceptos.map((d) => ({
              Item: d.item,
              Concepto: d.concepto,
              BaseImponible: d.baseImponible,
              Igv: d.igv,
              Monto: d.monto,
            })),
          }
        : {}),
    })),
    ...(input.requisitos ? { Requisitos: cuerpoRequisitos(input.requisitos) } : {}),
    ...(input.origen
      ? {
          Origen: {
            Sistema: input.origen.sistema,
            TipoSolicitud: input.origen.tipoSolicitud,
            RegistradoPor: input.origen.registradoPor,
            RegistradoEn: input.origen.registradoEn,
            ProgramadaPara: input.origen.programadaPara,
          },
        }
      : {}),
    ...(input.correosCopia && input.correosCopia.length > 0 ? { CorreosCopia: input.correosCopia } : {}),
    ...(input.archivos && input.archivos.length > 0 ? { Archivos: input.archivos.map(cuerpoArchivo) } : {}),
  };
}

/** Errores HTTP del API del IIMP comunes a reserva y archivos. */
function lanzarError(res: Response, json: { mensaje?: string; identificador?: string } | null, contexto: "RESERVA" | "ARCHIVOS"): never {
  const esArchivos = contexto === "ARCHIVOS";
  if (res.status === 400) {
    throw new DomainError(
      json?.mensaje ?? (esArchivos ? "Datos invalidos en los archivos de la cuenta corriente" : "Datos invalidos en la reserva del IIMP"),
      API_ERROR_CODES.VALIDATION,
      400,
    );
  }
  if (res.status === 401) {
    throw new DomainError("La sesion con el API del IIMP expiro; reintenta", API_ERROR_CODES.UNAUTHORIZED, 502);
  }
  if (res.status === 403) {
    throw new DomainError("La cuenta tecnica del IIMP no tiene acceso VTA", API_ERROR_CODES.FORBIDDEN, 502);
  }
  if (res.status === 404) {
    throw new DomainError(
      json?.mensaje ?? (esArchivos ? "La cuenta corriente no existe en el IIMP" : "El evento no existe en el IIMP"),
      API_ERROR_CODES.NOT_FOUND,
      404,
    );
  }
  if (res.status === 409) {
    throw new DomainError(json?.mensaje ?? "Conflicto al registrar la reserva en el IIMP", API_ERROR_CODES.CONFLICT, 409);
  }
  throw new DomainError(
    `${esArchivos ? "Error del API de archivos del IIMP" : "Error del API de reserva del IIMP"}${json?.identificador ? ` (${json.identificador})` : ""}`,
    API_ERROR_CODES.INTERNAL,
    502,
  );
}

export class ReservaIimpClient implements IReservaIimpClient {
  armarCuerpo(input: ReservaIimpInput): Record<string, unknown> {
    return cuerpo(input);
  }

  async reservar(input: ReservaIimpInput): Promise<ReservaIimpResponse> {
    const token = await obtenerTokenIimp();
    const res = await fetchIimp(`${getIimpApiUrl()}/stands/reserva`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(cuerpo(input)),
    });

    if (res.ok) {
      return mapearRespuesta((await res.json()) as Record<string, unknown>);
    }
    const cuerpoError = (await res.json().catch(() => null)) as { mensaje?: string; identificador?: string } | null;
    try {
      lanzarError(res, cuerpoError, "RESERVA");
    } catch (e) {
      /* El mensaje al usuario no cambia; el cuerpo del SIE queda en el detalle para la bitacora. */
      if (e instanceof DomainError) throw new DomainError(e.message, e.code, e.status, { httpStatus: res.status, cuerpo: cuerpoError });
      throw e;
    }
  }

  async registrarDocumentosCuota(input: ReservaIimpDocumentosCuotaInput): Promise<ReservaIimpDocumentosCuotaResponse> {
    const token = await obtenerTokenIimp();
    const res = await fetchIimp(`${getIimpApiUrl()}/stands/documentos`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(cuerpoDocumentosCuota(input)),
    });
    if (res.ok) {
      const raw = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      /* La respuesta trae la cuota registrada (a veces dentro de `Cuotas`). */
      const lista = Array.isArray(raw.Cuotas) ? (raw.Cuotas as Record<string, unknown>[]) : [];
      const cuota = lista.find((c) => Number(c.Cuota) === input.cuota) ?? (raw.Cuota !== undefined ? raw : lista[0] ?? raw);
      return { cuota: Number(cuota.Cuota ?? input.cuota), estado: texto(cuota.Estado), fecha: texto(cuota.Fecha) };
    }
    const cuerpoError = (await res.json().catch(() => null)) as { mensaje?: string; identificador?: string } | null;
    try {
      lanzarError(res, cuerpoError, "RESERVA");
    } catch (e) {
      if (e instanceof DomainError) throw new DomainError(e.message, e.code, e.status, { httpStatus: res.status, cuerpo: cuerpoError });
      throw e;
    }
  }

  async agregarArchivos(input: ReservaIimpCuentaInput & { archivos: ReservaIimpArchivoInput[] }): Promise<ReservaIimpArchivo[]> {
    return this.postCuenta("/stands/archivos", {
      ...cuerpoCuenta(input),
      Archivos: input.archivos.map(cuerpoArchivo),
    });
  }

  async listarArchivos(input: ReservaIimpCuentaInput): Promise<ReservaIimpArchivo[]> {
    return this.postCuenta("/stands/archivos/lista", cuerpoCuenta(input));
  }

  async eliminarArchivo(input: ReservaIimpCuentaInput & { item: number }): Promise<ReservaIimpArchivo[]> {
    return this.postCuenta("/stands/archivos/eliminar", { ...cuerpoCuenta(input), Item: input.item });
  }

  /** POST sobre la cuenta corriente; las tres operaciones devuelven la lista completa. */
  private async postCuenta(path: string, body: Record<string, unknown>): Promise<ReservaIimpArchivo[]> {
    const token = await obtenerTokenIimp();
    const res = await fetchIimp(`${getIimpApiUrl()}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const json = (await res.json()) as Record<string, unknown>;
      return mapearArchivos(json.Archivos);
    }
    lanzarError(res, (await res.json().catch(() => null)) as { mensaje?: string; identificador?: string } | null, "ARCHIVOS");
  }
}

function cuerpoCuenta(input: ReservaIimpCuentaInput): Record<string, unknown> {
  /* v3: `NumeroSolicitud` identifica la cuenta (recomendado); el trio clasico es la alternativa. */
  if (input.numeroSolicitud) return { NumeroSolicitud: input.numeroSolicitud };
  return { TipEvCod: input.tipEvCod, EvenCod: input.evenCod, CuentaCorriente: input.cuentaCorriente };
}
