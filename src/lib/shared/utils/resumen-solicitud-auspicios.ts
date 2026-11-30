import { TIPOS_DESCUENTO, type TipoDescuentoGlobal } from "@/lib/shared/constants";
import {
  aplicarDescuentoMonto,
  aplicarDescuentoNeto,
  calcularImportes,
  descuentoMontoValido,
  descuentoPorcentajeValido,
  redondear2,
  type ImportesContrato,
} from "./importes";
import { convertirImporteEntreMonedas, convertirNeto, type MonedaContrato } from "./moneda";

export interface DescuentoGlobalInput {
  tipo: TipoDescuentoGlobal;
  valor: number;
}

export interface ResumenSolicitudAuspiciosInput {
  /** Suma de precios de lista de los stands, en USD. */
  netoStandsUsd: number;
  auspicios: Array<{ importe: number; moneda: MonedaContrato }>;
  /** Moneda de la solicitud. */
  moneda: MonedaContrato;
  tipoCambio: number | null;
  /** Descuento global; aplica a stands + auspicios. */
  descuento?: DescuentoGlobalInput | null;
}

export interface ResumenSolicitudAuspicios {
  netoStands: number;
  netoAuspicios: number;
  netoLista: number;
  descuentoValido: boolean;
  descuentoMonto: number;
  neto: number;
  importes: ImportesContrato;
}

/** Espejo del calculo del backend para mostrar el total antes de guardar; el servidor recalcula. */
export function calcularResumenSolicitudAuspicios(input: ResumenSolicitudAuspiciosInput): ResumenSolicitudAuspicios {
  const netoStands = convertirNeto(input.netoStandsUsd, input.moneda, input.tipoCambio);
  const netoAuspicios = redondear2(
    input.auspicios.reduce(
      (suma, a) => suma + convertirImporteEntreMonedas(a.importe, a.moneda, input.moneda, input.tipoCambio),
      0,
    ),
  );
  const netoLista = redondear2(netoStands + netoAuspicios);

  const descuento = input.descuento ?? null;
  const descuentoValido = !descuento || (
    descuento.tipo === TIPOS_DESCUENTO.PORCENTAJE
      ? descuentoPorcentajeValido(descuento.valor)
      : descuentoMontoValido(netoLista, descuento.valor)
  );
  const neto = !descuento || !descuentoValido
    ? netoLista
    : descuento.tipo === TIPOS_DESCUENTO.PORCENTAJE
      ? aplicarDescuentoNeto(netoLista, descuento.valor)
      : aplicarDescuentoMonto(netoLista, descuento.valor);

  return {
    netoStands,
    netoAuspicios,
    netoLista,
    descuentoValido,
    descuentoMonto: redondear2(netoLista - neto),
    neto,
    importes: calcularImportes(neto),
  };
}
