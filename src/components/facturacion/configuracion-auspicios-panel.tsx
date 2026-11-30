"use client";

import { Badge } from "@nrivera-iimp/ui-kit-iimp";
import {
  CONCEPTO_FACTURA_CUOTA_LABELS,
  ESTADOS_DOCUMENTO_CUOTA,
  IGV_PORCENTAJE,
  MONEDAS,
  TIPOS_DESCUENTO,
  type ConceptoFacturaCuota,
} from "@/lib/shared/constants";
import type { PlanCuotasSolicitud } from "@/domain/models/entities";
import { dateUtils } from "@/lib/shared/utils/date";
import { numberUtils } from "@/lib/shared/utils/number";

export interface AuspicioExpediente {
  id: string;
  codAuspicio: number;
  nombre: string;
  tipo: string;
  importe: number;
  moneda: string;
  importeContrato: number;
  kbsEstado: string;
}

export interface CuotaConDivision {
  numero: number;
  monto: number;
  estado: string;
  divisiones: Array<{ numero: number; concepto: string; monto: number; descripcion: string | null; estado: string; lote: number }>;
}

interface Props {
  plan: PlanCuotasSolicitud | null;
  moneda: string | null;
  /** Codigos de los stands de la solicitud (vacio = solo auspicios). */
  standCodes: string[];
  auspicios: AuspicioExpediente[];
  cuotas: CuotaConDivision[];
}

function Dato({ label, valor, destacado = false }: { label: string; valor: string; destacado?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`truncate text-xs ${destacado ? "font-semibold text-foreground" : "text-foreground"}`} title={valor}>{valor}</p>
    </div>
  );
}

const redondear2 = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100;

function etiquetaDescuento(plan: PlanCuotasSolicitud, moneda: string): string {
  if (plan.descuentoTipo === TIPOS_DESCUENTO.POR_STAND) return "Por stand (no alcanza a los auspicios)";
  if (plan.descuentoTipo === TIPOS_DESCUENTO.MONTO) {
    return `Monto fijo sobre el total (${numberUtils.monto(plan.descuentoValor ?? 0, moneda, { decimales: 2 })})`;
  }
  const porcentaje = plan.descuentoValor ?? plan.descuentoPorcentaje ?? 0;
  return porcentaje > 0 ? `Porcentaje sobre el total (${porcentaje}%)` : "Sin descuento";
}

/**
 * Solo lectura: detalle comercial de una solicitud de stands y/o auspicios (reserva_empresa_auspicio):
 * que contiene (stands, auspicios), cuanto vale cada componente y como se factura cada cuota.
 */
export function ConfiguracionAuspiciosPanel({ plan, moneda, standCodes, auspicios, cuotas }: Props) {
  const monedaPlan = plan?.moneda ?? moneda ?? "";
  const monto = (valor: number | undefined) => numberUtils.monto(valor ?? 0, monedaPlan, { decimales: 2 });
  const igvTexto = `IGV (${Math.round(IGV_PORCENTAJE * 100)}%)`;

  const netoAuspicios = redondear2(auspicios.reduce((total, a) => total + a.importeContrato, 0));
  const totalCuotas = redondear2(cuotas.reduce((total, c) => total + c.monto, 0));
  const total = plan?.total ?? totalCuotas;
  const netoTotal = plan?.netoDescontado ?? redondear2(total / (1 + IGV_PORCENTAJE));
  /* El descuento global alcanza a stands y auspicios; lo que no es auspicio es exhibicion. */
  const netoStands = Math.max(0, redondear2(netoTotal - netoAuspicios));
  const filasStand = plan?.descuentosPorStand ?? [];

  return (
    <div className="space-y-3">
      <div className="rounded-lg border p-3">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Contenido de la solicitud</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
          <Dato label="Stands" valor={standCodes.length > 0 ? `${standCodes.length} (${standCodes.join(", ")})` : "Ninguno"} />
          <Dato label="Auspicios" valor={auspicios.length > 0 ? String(auspicios.length) : "Ninguno"} />
          <Dato label="Moneda" valor={monedaPlan || "—"} />
          <Dato
            label="Tipo de cambio"
            valor={monedaPlan === MONEDAS.PEN && plan?.tipoCambio ? `S/ ${plan.tipoCambio} por US$` : "No aplica"}
          />
          <Dato label="Descuento" valor={plan ? etiquetaDescuento(plan, monedaPlan) : "—"} />
        </div>
      </div>

      <div className="rounded-lg border p-3">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Resumen económico por componente</p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                <th className="px-2 py-1.5 font-semibold">Componente</th>
                <th className="px-2 py-1.5 text-right font-semibold">Neto (sin IGV)</th>
                <th className="px-2 py-1.5 text-right font-semibold">{igvTexto}</th>
                <th className="px-2 py-1.5 text-right font-semibold">Con IGV</th>
              </tr>
            </thead>
            <tbody>
              {[
                { clave: "exhibicion", titulo: "Exhibición (stands)", neto: netoStands, visible: standCodes.length > 0 },
                { clave: "auspicio", titulo: "Auspicios", neto: netoAuspicios, visible: auspicios.length > 0 },
              ]
                .filter((f) => f.visible)
                .map((f) => (
                  <tr key={f.clave} className="border-b last:border-0">
                    <td className="px-2 py-1.5">{f.titulo}</td>
                    <td className="px-2 py-1.5 text-right">{monto(f.neto)}</td>
                    <td className="px-2 py-1.5 text-right">{monto(f.neto * IGV_PORCENTAJE)}</td>
                    <td className="px-2 py-1.5 text-right font-medium">{monto(f.neto * (1 + IGV_PORCENTAJE))}</td>
                  </tr>
                ))}
              <tr className="font-semibold">
                <td className="px-2 py-1.5">Total</td>
                <td className="px-2 py-1.5 text-right">{monto(netoTotal)}</td>
                <td className="px-2 py-1.5 text-right">{monto(total - netoTotal)}</td>
                <td className="px-2 py-1.5 text-right">{monto(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {filasStand.length > 0 ? (
        <div className="overflow-hidden rounded-lg border">
          <p className="border-b bg-muted/20 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Stands ({filasStand.length})
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-1.5 font-semibold">Stand</th>
                  <th className="px-3 py-1.5 text-right font-semibold">Precio lista</th>
                  <th className="px-3 py-1.5 text-right font-semibold">Descuento</th>
                  <th className="px-3 py-1.5 text-right font-semibold">Neto (sin IGV)</th>
                </tr>
              </thead>
              <tbody>
                {filasStand.map((s) => (
                  <tr key={s.standId} className="border-b last:border-0">
                    <td className="px-3 py-1.5 font-mono font-medium">{s.standCode ?? s.standId}</td>
                    <td className="px-3 py-1.5 text-right">{monto(s.precio)}</td>
                    <td className="px-3 py-1.5 text-right">{monto(s.descuentoMonto)}</td>
                    <td className="px-3 py-1.5 text-right font-medium">{monto(s.neto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-lg border">
        <p className="border-b bg-muted/20 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Auspicios ({auspicios.length})
        </p>
        {auspicios.length === 0 ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">Esta solicitud no incluye auspicios.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-1.5 font-semibold">Auspicio</th>
                  <th className="px-3 py-1.5 font-semibold">Tipo</th>
                  <th className="px-3 py-1.5 text-right font-semibold">Importe pactado</th>
                  <th className="px-3 py-1.5 text-right font-semibold">En el contrato (sin IGV)</th>
                  <th className="px-3 py-1.5 text-right font-semibold">Con IGV</th>
                </tr>
              </thead>
              <tbody>
                {auspicios.map((a) => (
                  <tr key={a.id} className="border-b last:border-0">
                    <td className="px-3 py-1.5 font-medium">{a.nombre}</td>
                    <td className="px-3 py-1.5">{a.tipo}</td>
                    <td className="px-3 py-1.5 text-right">{numberUtils.monto(a.importe, a.moneda, { decimales: 2 })}</td>
                    <td className="px-3 py-1.5 text-right">{monto(a.importeContrato)}</td>
                    <td className="px-3 py-1.5 text-right font-medium">{monto(a.importeContrato * (1 + IGV_PORCENTAJE))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/20 px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Cuotas y facturas (con IGV)</p>
          <Badge variant="secondary" className="pointer-events-none text-[9px]"><span>Suma de cuotas {monto(totalCuotas)}</span></Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-1.5 font-semibold">Cuota</th>
                <th className="px-3 py-1.5 text-right font-semibold">Monto</th>
                <th className="px-3 py-1.5 font-semibold">Factura de la cuota</th>
              </tr>
            </thead>
            <tbody>
              {cuotas.map((c) => (
                <tr key={c.numero} className="border-b align-top last:border-0">
                  <td className="px-3 py-1.5">{c.numero}</td>
                  <td className="px-3 py-1.5 text-right font-medium">{monto(c.monto)}</td>
                  <td className="px-3 py-1.5">
                    {c.divisiones.length === 0 ? (
                      <span className="text-muted-foreground">Aún no se solicitó factura</span>
                    ) : (
                      <ul className="space-y-0.5">
                        {c.divisiones.map((d) => (
                          <li key={d.numero}>
                            <span className="font-medium">{CONCEPTO_FACTURA_CUOTA_LABELS[d.concepto as ConceptoFacturaCuota] ?? d.concepto}</span>
                            {" · "}{monto(d.monto)}
                            {d.descripcion ? <span className="text-muted-foreground"> · {d.descripcion}</span> : null}
                            <span className="text-muted-foreground">{d.estado === ESTADOS_DOCUMENTO_CUOTA.ENVIADO ? " · enviado al SIE" : " · pendiente de envío al SIE"}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {plan?.cuotas?.[0]?.fechaVencimiento ? (
          <p className="border-t px-3 py-1.5 text-[10px] text-muted-foreground">
            Vencimientos: {plan.cuotas.map((q) => `#${q.numero} ${q.fechaVencimiento ? dateUtils.format(q.fechaVencimiento) : "—"}`).join(" · ")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
