import { IGV_PORCENTAJE } from "@/lib/shared/constants";
import { calcularCuotasPorMonto } from "@/lib/shared/utils/cuotas";
import { calcularImportes, redondear2 } from "@/lib/shared/utils/importes";
import type { CuotaFila } from "@/components/shared/cuotas-editor-filas";

/**
 * Logica pura del editor de cuotas por MONTO exacto (stands y auspicios). El componente `CuotasEditorMontos` solo
 * llama a estas funciones; asi lo que hace la pantalla al teclear, agregar o quitar cuotas se prueba sin navegador.
 * El monto sin IGV manda: el monto con IGV es ese neto mas su IGV (la ultima cuota absorbe el redondeo del IGV) y el
 * porcentaje, con 2 decimales, es informativo.
 */

const aNumero = (texto: string | undefined): number => {
  const valor = Number(texto);
  return Number.isFinite(valor) && valor > 0 ? valor : 0;
};

const aCentavos = (valor: number): number => Math.round((valor + Number.EPSILON) * 100);

/** Recorta lo tecleado a 2 decimales: una factura no tiene fracciones de centavo y el monto nunca se redondea en silencio. */
export const limitarCentavos = (texto: string): string => texto.replace(/^(\d*\.\d{2})\d+$/, "$1");

/** Reconstruye las filas desde los montos sin IGV: el porcentaje y el monto con IGV se derivan, nunca se teclean. */
export function filasDesdeNetos(filas: CuotaFila[], netos: string[], montoNeto: number): CuotaFila[] {
  const calculo = calcularCuotasPorMonto(netos.map(aNumero), montoNeto);
  return filas.map((fila, i) => ({
    ...fila,
    neto: netos[i] ?? "",
    porcentaje: calculo.porcentajes[i] ? String(calculo.porcentajes[i]) : "",
    monto: calculo.montos[i] ? (calculo.montos[i] as number).toFixed(2) : "",
  }));
}

/** Monto que falta repartir (sin IGV) tras las cuotas indicadas, como texto; vacio si no queda nada. */
export function restanteComoTexto(netos: string[], montoNeto: number): string {
  const restante = redondear2(montoNeto - netos.reduce((suma, neto) => suma + aNumero(neto), 0));
  return restante > 0 ? restante.toFixed(2) : "";
}

/** Reparte el neto con los porcentajes vigentes (la ultima cuota recibe lo que falta). */
export function netosDesdePorcentajes(filas: CuotaFila[], montoNeto: number): string[] {
  const ultima = filas.length - 1;
  const netos: string[] = [];
  let acumulado = 0;
  filas.forEach((fila, i) => {
    const neto = i === ultima
      ? redondear2(montoNeto - acumulado)
      : redondear2((montoNeto * (Number(fila.porcentaje) || 0)) / 100);
    acumulado = redondear2(acumulado + neto);
    netos.push(neto > 0 ? neto.toFixed(2) : "");
  });
  return netos;
}

/** Base sin IGV de cada cuota a partir de su monto con IGV (como la factura); la ultima recibe lo que falta del neto. */
export function netosDesdeMontos(filas: CuotaFila[], montoNeto: number): string[] {
  const tasa = Math.round(IGV_PORCENTAJE * 100);
  const ultima = filas.length - 1;
  let acumuladoC = 0;
  return filas.map((fila, i) => {
    const netoC = i === ultima
      ? aCentavos(montoNeto) - acumuladoC
      : Math.round((aCentavos(aNumero(fila.monto)) * 100) / (100 + tasa));
    acumuladoC += netoC;
    return netoC > 0 ? (netoC / 100).toFixed(2) : "";
  });
}

const sumaCentavos = (valores: Array<string | undefined>): number => valores.reduce((suma, valor) => suma + aCentavos(aNumero(valor)), 0);

/**
 * Filas al abrir el editor. Con los montos sin IGV del plan guardado (plan por monto) que siguen cuadrando, se usan tal
 * cual: guardar sin cambios no mueve ni un centavo. Si el plan es de porcentajes y sus montos suman el total, el neto
 * de cada cuota sale de su monto (la base que se factura). Si el total cambio, se reparte con los porcentajes vigentes.
 */
export function filasAlAbrir(filas: CuotaFila[], montoNeto: number): CuotaFila[] {
  const netosGuardados = filas.map((fila) => fila.neto ?? "");
  const totalC = montoNeto > 0 ? aCentavos(calcularImportes(montoNeto).total) : 0;
  const netos = filas.every((fila) => aNumero(fila.neto) > 0) && sumaCentavos(netosGuardados) === aCentavos(montoNeto)
    ? netosGuardados
    : totalC > 0 && sumaCentavos(filas.map((fila) => fila.monto)) === totalC
      ? netosDesdeMontos(filas, montoNeto)
      : netosDesdePorcentajes(filas, montoNeto);
  return filasDesdeNetos(filas, netos, montoNeto);
}

/** Filas cuando cambia el contrato con el editor abierto: se reparte el nuevo neto con los porcentajes vigentes. */
export function filasTrasCambioDeBase(filas: CuotaFila[], montoNeto: number): CuotaFila[] {
  return filasDesdeNetos(filas, netosDesdePorcentajes(filas, montoNeto), montoNeto);
}

/** El usuario teclea el monto sin IGV de una cuota: si no es la ultima, la ultima recibe lo que falta. */
export function cambiarNetoEnFilas(filas: CuotaFila[], index: number, valor: string, montoNeto: number): CuotaFila[] {
  const ultima = filas.length - 1;
  const netos = filas.map((fila) => fila.neto ?? "");
  netos[index] = limitarCentavos(valor);
  if (index < ultima && valor.trim() !== "") {
    netos[ultima] = restanteComoTexto(netos.slice(0, ultima), montoNeto);
  }
  return filasDesdeNetos(filas, netos, montoNeto);
}

/** Agrega una cuota al final con lo que falte repartir (vacia si ya no falta nada). */
export function agregarCuotaEnFilas(filas: CuotaFila[], montoNeto: number): CuotaFila[] {
  const netos = filas.map((fila) => fila.neto ?? "");
  return filasDesdeNetos(
    [...filas, { fecha: "", porcentaje: "", monto: "" }],
    [...netos, restanteComoTexto(netos, montoNeto)],
    montoNeto,
  );
}

/** Quita una cuota; la nueva ultima recibe lo que falte repartir. */
export function quitarCuotaEnFilas(filas: CuotaFila[], index: number, montoNeto: number): CuotaFila[] {
  const siguientes = filas.filter((_, i) => i !== index);
  const netos = filas.map((fila) => fila.neto ?? "").filter((_, i) => i !== index);
  const nuevaUltima = netos.length - 1;
  netos[nuevaUltima] = restanteComoTexto(netos.slice(0, nuevaUltima), montoNeto);
  return filasDesdeNetos(siguientes, netos, montoNeto);
}
