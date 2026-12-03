import { calcularCuotasPorMonto, planCuotasConFechas } from "@/lib/shared/utils/cuotas";
import { redondear2 } from "@/lib/shared/utils/importes";
import type { CuotaFila } from "@/components/shared/cuotas-editor-filas";

/**
 * Logica pura del editor de cuotas por MONTO exacto (stands y auspicios). El componente `CuotasEditorMontos` solo
 * llama a estas funciones; asi lo que hace la pantalla al teclear, agregar o quitar cuotas se prueba sin navegador.
 */

const aNumero = (texto: string | undefined): number => {
  const valor = Number(texto);
  return Number.isFinite(valor) && valor > 0 ? valor : 0;
};

/** Recorta lo tecleado a 2 decimales: una factura no tiene fracciones de centavo y el monto nunca se redondea en silencio. */
export const limitarCentavos = (texto: string): string => texto.replace(/^(\d*\.\d{2})\d+$/, "$1");

/** Reconstruye las filas desde los montos sin IGV: el porcentaje y el monto con IGV se derivan, nunca se teclean. */
export function filasDesdeNetos(filas: CuotaFila[], netos: string[], montoNeto: number, montoTotal: number): CuotaFila[] {
  const calculo = calcularCuotasPorMonto(netos.map(aNumero), montoNeto, montoTotal);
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

/** Montos sin IGV que corresponden a los porcentajes vigentes (la ultima cuota recibe lo que falta). */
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

/**
 * Filas al abrir el editor: los montos sin IGV se derivan de los porcentajes SOLO para mostrarlos. El porcentaje no se
 * toca (guardar sin cambios no mueve ni un centavo) y el monto con IGV se refresca con el calculo del servidor por si
 * el total cambio (p. ej. un descuento).
 */
export function filasAlAbrir(filas: CuotaFila[], montoNeto: number, montoTotal: number): CuotaFila[] {
  const netos = netosDesdePorcentajes(filas, montoNeto);
  const montos = planCuotasConFechas(montoTotal, filas.map((fila) => Number(fila.porcentaje) || 0), filas.map(() => null));
  return filas.map((fila, i) => ({
    ...fila,
    neto: netos[i] ?? "",
    monto: montos[i]?.monto ? (montos[i]?.monto as number).toFixed(2) : "",
  }));
}

/** Filas cuando cambia el contrato con el editor abierto: se reparte el nuevo neto con los porcentajes vigentes. */
export function filasTrasCambioDeBase(filas: CuotaFila[], montoNeto: number, montoTotal: number): CuotaFila[] {
  return filasDesdeNetos(filas, netosDesdePorcentajes(filas, montoNeto), montoNeto, montoTotal);
}

/** El usuario teclea el monto sin IGV de una cuota: si no es la ultima, la ultima recibe lo que falta. */
export function cambiarNetoEnFilas(filas: CuotaFila[], index: number, valor: string, montoNeto: number, montoTotal: number): CuotaFila[] {
  const ultima = filas.length - 1;
  const netos = filas.map((fila) => fila.neto ?? "");
  netos[index] = limitarCentavos(valor);
  if (index < ultima && valor.trim() !== "") {
    netos[ultima] = restanteComoTexto(netos.slice(0, ultima), montoNeto);
  }
  return filasDesdeNetos(filas, netos, montoNeto, montoTotal);
}

/** Agrega una cuota al final con lo que falte repartir (vacia si ya no falta nada). */
export function agregarCuotaEnFilas(filas: CuotaFila[], montoNeto: number, montoTotal: number): CuotaFila[] {
  const netos = filas.map((fila) => fila.neto ?? "");
  return filasDesdeNetos(
    [...filas, { fecha: "", porcentaje: "", monto: "" }],
    [...netos, restanteComoTexto(netos, montoNeto)],
    montoNeto,
    montoTotal,
  );
}

/** Quita una cuota; la nueva ultima recibe lo que falte repartir. */
export function quitarCuotaEnFilas(filas: CuotaFila[], index: number, montoNeto: number, montoTotal: number): CuotaFila[] {
  const siguientes = filas.filter((_, i) => i !== index);
  const netos = filas.map((fila) => fila.neto ?? "").filter((_, i) => i !== index);
  const nuevaUltima = netos.length - 1;
  netos[nuevaUltima] = restanteComoTexto(netos.slice(0, nuevaUltima), montoNeto);
  return filasDesdeNetos(siguientes, netos, montoNeto, montoTotal);
}
