import 'server-only';

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { ERRORES_SIE_MAX_TEXTO, ORIGENES_INTENTO_FACTURA, type OrigenIntentoFactura } from "@/lib/shared/constants";
import { operacionDeIntento } from "@/lib/shared/utils/fallos-sie";
import { requisitosVacios, type RequisitosFacturacionDeclarados } from "@/lib/shared/utils/requisitos-facturacion";
import type {
  IFacturacionIntentoConsulta,
  IFacturacionIntentoRepository,
  RegistrarIntentoFacturaData,
} from "@/domain/ports/facturacion-intento-repository";
import type { FiltrosIntentosFallidos, IntentoFallidoFactura } from "@/domain/models/errores-sie";

const json = (valor: unknown): Prisma.InputJsonValue | undefined =>
  valor === null || valor === undefined ? undefined : (valor as Prisma.InputJsonValue);

const ORIGENES = new Set<string>(Object.values(ORIGENES_INTENTO_FACTURA));

/** Filtro de solicitud por evento: stand unico, varios stands o auspicios (mismo criterio que la bandeja de Facturacion). */
async function condicionEvento(eventoId: string): Promise<Prisma.SolicitudWhereInput> {
  const evento = await prisma.evento.findUnique({
    where: { id: eventoId },
    select: { tipoEvento: true, codigoEvento: true },
  });
  return {
    OR: [
      { gessStand: { eventoId } },
      { stands: { some: { gessStand: { eventoId } } } },
      ...(evento
        ? [{ auspicios: { some: { tipoEvento: evento.tipoEvento, codigoEvento: evento.codigoEvento, flgActivo: true } } }]
        : []),
    ],
  };
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() ? valor.trim() : null;
}

function respuestaComoTexto(valor: Prisma.JsonValue | null): string | null {
  if (valor === null || valor === undefined) return null;
  const plano = typeof valor === "string" ? valor : JSON.stringify(valor);
  return plano.slice(0, ERRORES_SIE_MAX_TEXTO);
}

export class FacturacionIntentoPrismaRepository implements IFacturacionIntentoRepository, IFacturacionIntentoConsulta {
  async registrarFallo(data: RegistrarIntentoFacturaData): Promise<void> {
    await prisma.facturacionSolicitudIntento.create({
      data: {
        solicitudId: data.solicitudId,
        cuotaId: data.cuotaId,
        origen: data.origen,
        actor: data.actor?.slice(0, 200) ?? null,
        resultado: data.resultado,
        httpStatus: data.httpStatus,
        mensaje: data.mensaje?.slice(0, 1000) ?? null,
        identificadorSie: data.identificadorSie?.slice(0, 40) ?? null,
        requisitos: json(data.requisitos),
        archivos: json(data.archivos),
        payload: json(data.payload),
        respuestaSie: json(data.respuestaSie),
      },
    });
  }

  async listarFallos(filtros: FiltrosIntentosFallidos): Promise<IntentoFallidoFactura[]> {
    const condicionesSolicitud: Prisma.SolicitudWhereInput[] = [{ tipo: filtros.tipoSolicitud }];
    if (filtros.eventoId) condicionesSolicitud.push(await condicionEvento(filtros.eventoId));

    const filas = await prisma.facturacionSolicitudIntento.findMany({
      where: {
        createdAt: { gte: filtros.desde, lt: filtros.hasta },
        solicitud: { AND: condicionesSolicitud },
      },
      orderBy: { createdAt: "desc" },
      take: filtros.limite,
      select: {
        id: true,
        createdAt: true,
        solicitudId: true,
        cuotaId: true,
        origen: true,
        actor: true,
        resultado: true,
        httpStatus: true,
        mensaje: true,
        identificadorSie: true,
        payload: true,
        respuestaSie: true,
        solicitud: {
          select: {
            tipo: true,
            moneda: true,
            datosFacturacion: true,
            requisitosFacturacion: true,
            iimpContrato: true,
            gessStand: { select: { standCode: true } },
            stands: { select: { gessStand: { select: { standCode: true } } } },
          },
        },
      },
    });

    /* Numero de cada cuota y si ya tiene documentos registrados (la bitacora solo guarda el id). */
    const cuotaIds = [...new Set(filas.map((f) => f.cuotaId))];
    const cuotas = cuotaIds.length
      ? await prisma.facturacionCuota.findMany({
          where: { id: { in: cuotaIds } },
          select: { id: true, numero: true, _count: { select: { divisiones: true } } },
        })
      : [];
    const cuotaPorId = new Map(cuotas.map((c) => [c.id, c]));

    return filas.map((f) => {
      const datos = (f.solicitud.datosFacturacion ?? {}) as Record<string, unknown>;
      const codigos = f.solicitud.gessStand
        ? [f.solicitud.gessStand.standCode]
        : f.solicitud.stands.map((s) => s.gessStand?.standCode).filter((c): c is string => Boolean(c));
      const cuota = cuotaPorId.get(f.cuotaId);
      return {
        id: f.id,
        creadoEn: f.createdAt,
        solicitudId: f.solicitudId,
        cuotaId: f.cuotaId,
        cuotaNumero: cuota?.numero ?? null,
        origen: (ORIGENES.has(f.origen) ? f.origen : ORIGENES_INTENTO_FACTURA.CLIENTE) as OrigenIntentoFactura,
        actor: f.actor,
        resultado: f.resultado,
        httpStatus: f.httpStatus,
        mensaje: f.mensaje,
        identificadorSie: f.identificadorSie,
        operacion: operacionDeIntento(f.payload),
        respuestaSie: respuestaComoTexto(f.respuestaSie),
        empresa: texto(datos.razonSocial),
        documento: texto(datos.numeroDocumento),
        stands: codigos.join(", ") || "—",
        moneda: f.solicitud.moneda,
        tipoSolicitud: f.solicitud.tipo,
        iimpContrato: f.solicitud.iimpContrato,
        cuotaConDocumentos: (cuota?._count.divisiones ?? 0) > 0,
        requisitosDeclarados: !requisitosVacios(f.solicitud.requisitosFacturacion as RequisitosFacturacionDeclarados | null),
      };
    });
  }
}
