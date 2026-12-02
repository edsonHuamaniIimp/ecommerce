import { ETAPAS_COBRANZA_CUOTA, type VistaFacturacion } from "@/lib/shared/constants";
import { numberUtils } from "@/lib/shared/utils/number";
import type { FacturacionRow, IFacturacionRepository, SolicitudSinOrdenPagoRow } from "@/domain/ports/facturacion-repository";
import type { PendientesCuotaFila, PendientesEmpresaFila, ReportePendientesFacturacion } from "@/domain/models/facturacion-pendientes";
import {
  cargarFilasFacturacion,
  cuotaFacturada,
  diaLima,
  diasHastaVencimiento,
  etapaCobranzaCuota,
  tramoProximaDe,
  type FiltrosEstadisticasFacturacion,
} from "@/application/facturacion/facturacion-estadisticas";

type Cuota = FacturacionRow["cuotas"][number];

const SIN_EMPRESA = "Sin empresa";
const SIN_STAND = "—";

const redondear = (valor: number): number => Math.round((valor + Number.EPSILON) * 100) / 100;

/** Comprobante vigente de la cuota en texto (tipo y numero); null si no hay. */
function textoComprobante(c: Cuota): string | null {
  if (!cuotaFacturada(c)) return null;
  if (c.comprobanteFiscal) return `${c.comprobanteFiscal.tipo} ${c.comprobanteFiscal.numero}`;
  if (c.iimpDocumento) return `${c.iimpDocumento.serie}-${c.iimpDocumento.numero}`;
  return c.documentoSie;
}

/** Fecha de emision (AAAA-MM-DD) del comprobante vigente; null si no hay. */
function fechaEmision(c: Cuota): string | null {
  if (!cuotaFacturada(c)) return null;
  const fecha = c.documentoSieFechaEmision ?? c.iimpDocumento?.fechaEmision ?? c.comprobanteFiscal?.at ?? null;
  return fecha ? fecha.slice(0, 10) : null;
}

function contarStands(standCode: string): number {
  return standCode.split(",").map((s) => s.trim()).filter((s) => s && s !== SIN_STAND).length;
}

/**
 * Datos del Excel de pendientes de facturar. Funcion pura: filas ya filtradas por vista/evento/fechas.
 * Los montos se agrupan por moneda (nunca se suman monedas distintas).
 */
export function construirReportePendientes(
  rows: FacturacionRow[],
  sinOrdenPago: SolicitudSinOrdenPagoRow[],
  vista: VistaFacturacion,
  ahora: Date,
): ReportePendientesFacturacion {
  const hoy = diaLima(ahora);
  const empresas = new Map<string, Omit<PendientesEmpresaFila, "porcentajeFacturado" | "porcentajeCobrado">>();
  const cuotas: PendientesCuotaFila[] = [];

  for (const row of rows) {
    const nombre = row.empresaFacturacion?.trim() || SIN_EMPRESA;
    const ruc = row.rucFacturacion ?? null;
    const clave = `${ruc ?? nombre.toUpperCase()}|${row.moneda}`;
    let empresa = empresas.get(clave);
    if (!empresa) {
      empresa = {
        empresa: nombre, ruc, moneda: row.moneda, solicitudes: 0, stands: 0, cuotas: 0, contratado: 0,
        facturado: 0, porFacturar: 0, cobrado: 0, pendienteCobro: 0, cuotasVencidasSinPagar: 0, proximoVencimiento: null,
      };
      empresas.set(clave, empresa);
    }
    empresa.solicitudes += 1;
    empresa.stands += contarStands(row.standCode);

    for (const cuota of row.cuotas) {
      const etapa = etapaCobranzaCuota(cuota);
      const facturada = cuotaFacturada(cuota);
      const pagada = etapa === ETAPAS_COBRANZA_CUOTA.PAGADA;
      const dias = diasHastaVencimiento(cuota.fechaVencimiento, hoy);
      const fechaVencimiento = cuota.fechaVencimiento ? cuota.fechaVencimiento.slice(0, 10) : null;

      empresa.cuotas += 1;
      empresa.contratado += cuota.monto;
      if (facturada) empresa.facturado += cuota.monto;
      if (pagada) empresa.cobrado += cuota.monto;
      if (!pagada && dias !== null && dias < 0) empresa.cuotasVencidasSinPagar += 1;
      if (!pagada && fechaVencimiento && dias !== null && dias >= 0 && (!empresa.proximoVencimiento || fechaVencimiento < empresa.proximoVencimiento)) {
        empresa.proximoVencimiento = fechaVencimiento;
      }

      cuotas.push({
        empresa: nombre,
        ruc,
        standCode: row.standCode,
        iimpContrato: row.iimpContrato,
        moneda: row.moneda,
        numero: cuota.numero,
        totalCuotas: row.cuotas.length,
        monto: redondear(cuota.monto),
        fechaVencimiento,
        dias,
        etapa,
        comprobante: textoComprobante(cuota),
        fechaEmision: fechaEmision(cuota),
        solicitudAlSie: row.iimpContrato !== null,
        tramoProxima: !pagada && dias !== null ? tramoProximaDe(dias) : null,
      });
    }
  }

  const ordenEtapa = { [ETAPAS_COBRANZA_CUOTA.POR_FACTURAR]: 0, [ETAPAS_COBRANZA_CUOTA.FACTURADA_SIN_PAGAR]: 1, [ETAPAS_COBRANZA_CUOTA.PAGADA]: 2 };
  const porVencimiento = (a: PendientesCuotaFila, b: PendientesCuotaFila) =>
    (a.fechaVencimiento ?? "9999").localeCompare(b.fechaVencimiento ?? "9999") || a.empresa.localeCompare(b.empresa) || a.numero - b.numero;

  return {
    vista,
    generadoEn: ahora,
    empresas: [...empresas.values()]
      .map((e) => {
        const contratado = redondear(e.contratado);
        const facturado = redondear(e.facturado);
        const cobrado = redondear(e.cobrado);
        return {
          ...e,
          contratado,
          facturado,
          porFacturar: redondear(contratado - facturado),
          cobrado,
          pendienteCobro: redondear(contratado - cobrado),
          porcentajeFacturado: numberUtils.porcentaje(facturado, contratado),
          porcentajeCobrado: numberUtils.porcentaje(cobrado, contratado),
        };
      })
      .sort((a, b) => b.porFacturar - a.porFacturar || b.pendienteCobro - a.pendienteCobro || a.empresa.localeCompare(b.empresa)),
    cuotas: [...cuotas].sort((a, b) => ordenEtapa[a.etapa] - ordenEtapa[b.etapa] || porVencimiento(a, b)),
    proximas: cuotas.filter((c) => c.tramoProxima !== null).sort(porVencimiento),
    sinOrdenPago,
  };
}

/** Reporte de pendientes de facturar de una vista: misma base que las estadisticas + solicitudes sin orden de pago. */
export class FacturacionPendientesApplicationService {
  constructor(private readonly repo: Pick<IFacturacionRepository, "listar" | "listarSinOrdenPago">) {}

  async obtener(filtros: FiltrosEstadisticasFacturacion, ahora: Date = new Date()): Promise<ReportePendientesFacturacion> {
    const [rows, sinOrden] = await Promise.all([
      cargarFilasFacturacion(this.repo, filtros),
      this.repo.listarSinOrdenPago({ eventoId: filtros.eventoId, vista: filtros.vista }),
    ]);
    const sinOrdenEnRango = sinOrden.filter((s) => {
      const dia = diaLima(s.createdAt);
      return (!filtros.desde || dia >= filtros.desde) && (!filtros.hasta || dia <= filtros.hasta);
    });
    return construirReportePendientes(rows, sinOrdenEnRango, filtros.vista, ahora);
  }
}
