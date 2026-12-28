"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from "@nrivera-iimp/ui-kit-iimp";
import { CheckCircle2, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { crearCuotaFilaInicial, cuotasParaEnvio, filasAlCambiarModo, validarFilasCuotas, type CuotaFila } from "@/components/shared/cuotas-editor";
import { useSesion } from "@/hooks/use-sesion";
import { auspiciosService } from "@/lib/client/api/services/auspicios-service";
import { eventosServiceClient } from "@/lib/client/api/services/eventos-service";
import { gessService } from "@/lib/client/api/services/gess-service";
import { reservasAdminService } from "@/lib/client/api/services/reservas-admin-service";
import {
  AUSPICIO_IMPORTE_MAX,
  MAX_RESERVA_ADMIN_STANDS,
  MODOS_CUOTAS,
  MODOS_CUOTAS_LABELS,
  MONEDAS,
  TIPOS_COMPROBANTE,
  TIPOS_DESCUENTO,
  TIPOS_SOLICITUD,
  TIPO_COMPROBANTE_LABELS,
  UI_SENTINEL,
  type ModoCuotas,
  type TipoComprobante,
  type TipoDescuentoGlobal,
} from "@/lib/shared/constants";
import { rutaBandejaSolicitud } from "@/lib/shared/utils/tipo-solicitud";
import { formatearMonto, monedaContratoDesdeSimbolo, tipoCambioValido, type MonedaContrato } from "@/lib/shared/utils/moneda";
import { esStandComercialReservable, resolverPrecioStand } from "@/lib/shared/utils/precio-stand";
import { validarEmpresaReservaAdministrativa } from "@/lib/shared/utils/reserva-admin-readiness";
import { calcularResumenSolicitudAuspicios } from "@/lib/shared/utils/resumen-solicitud-auspicios";
import type { EmpresaAccesoDTO } from "@/types/dto/usuarios/usuario.dto";
import type { GessStandDTO } from "@/types/dto/gess";
import { PasoAuspicios } from "./paso-auspicios";
import { PasoCondiciones } from "./paso-condiciones";
import { PasoEmpresa, comprobanteObligado } from "./paso-empresa";
import { PasoStands } from "./paso-stands";
import { ResumenLateral } from "./resumen-lateral";
import { PASOS_SOLICITUD_AUSPICIOS, type AuspicioCatalogo, type AuspicioElegido } from "./tipos";

const AYUDA_CRONOGRAMA =
  "Las fechas definen el cronograma de pago. La primera cuota puede ser hoy; las siguientes deben ser posteriores y en orden ascendente.";

const ULTIMO_PASO = PASOS_SOLICITUD_AUSPICIOS.length - 1;

/** Comprobante inicial: el que impone el documento de la empresa (si lo hay). */
const comprobanteInicial = (empresa: EmpresaAccesoDTO | null): string => comprobanteObligado(empresa) ?? UI_SENTINEL.SELECCIONAR;

const importeValido = (texto: string): boolean => {
  const valor = Number(texto);
  return texto.trim() !== "" && Number.isFinite(valor) && valor > 0 && valor <= AUSPICIO_IMPORTE_MAX;
};

export function SolicitudAuspiciosWizard() {
  const { session, cargando } = useSesion();
  const eventoId = session?.eventoId ?? "";
  const tipoEvento = session?.tipoEvento !== undefined ? Number(session.tipoEvento) : null;
  const codigoEvento = session?.codigoEvento !== undefined ? Number(session.codigoEvento) : null;

  const [paso, setPaso] = useState(0);
  const [empresa, setEmpresa] = useState<EmpresaAccesoDTO | null>(null);
  const [tipoComprobante, setTipoComprobante] = useState<string>(UI_SENTINEL.SELECCIONAR);
  const [moneda, setMoneda] = useState<MonedaContrato>(MONEDAS.USD);
  const [tipoCambio, setTipoCambio] = useState<number | null>(null);

  const [stands, setStands] = useState<GessStandDTO[]>([]);
  const [cargandoStands, setCargandoStands] = useState(true);
  const [standsElegidos, setStandsElegidos] = useState<Set<string>>(new Set());

  const [catalogo, setCatalogo] = useState<AuspicioCatalogo[]>([]);
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true);
  const [auspiciosElegidos, setAuspiciosElegidos] = useState<AuspicioElegido[]>([]);

  const [aplicarDescuento, setAplicarDescuento] = useState(false);
  const [tipoDescuento, setTipoDescuento] = useState<TipoDescuentoGlobal>(TIPOS_DESCUENTO.PORCENTAJE);
  const [valorDescuento, setValorDescuento] = useState("0");
  const [filasCuotas, setFilasCuotas] = useState<CuotaFila[]>(crearCuotaFilaInicial);
  const [modoCuotas, setModoCuotas] = useState<ModoCuotas>(MODOS_CUOTAS.PORCENTAJE);

  const [confirmarAbierto, setConfirmarAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [creada, setCreada] = useState(false);

  useEffect(() => {
    if (!eventoId) return;
    let activo = true;
    gessService
      .all(eventoId)
      .then((rows) => { if (activo) setStands(rows.filter(esStandComercialReservable)); })
      .catch((error) => { if (activo) toast.error(error instanceof Error ? error.message : "No se pudieron cargar los stands"); })
      .finally(() => { if (activo) setCargandoStands(false); });
    eventosServiceClient
      .configuracionPublica(eventoId)
      .then((data) => {
        if (!activo) return;
        const valor = typeof data.tipoCambio === "number" ? data.tipoCambio : Number(data.tipoCambio);
        setTipoCambio(Number.isFinite(valor) && valor > 0 ? valor : null);
      })
      .catch(() => { if (activo) setTipoCambio(null); });
    return () => { activo = false; };
  }, [eventoId]);

  const cargarCatalogo = useCallback(async () => {
    if (tipoEvento === null || codigoEvento === null) return;
    setCargandoCatalogo(true);
    try {
      setCatalogo(await auspiciosService.listar<AuspicioCatalogo>(tipoEvento, codigoEvento));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar el catálogo de auspicios");
    } finally {
      setCargandoCatalogo(false);
    }
  }, [tipoEvento, codigoEvento]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial del catalogo externo
    void cargarCatalogo();
  }, [cargarCatalogo]);

  const puedePagarEnSoles = tipoCambioValido(tipoCambio);
  const monedaPago: MonedaContrato = moneda === MONEDAS.PEN && puedePagarEnSoles ? MONEDAS.PEN : MONEDAS.USD;
  const comprobanteElegido = tipoComprobante === TIPOS_COMPROBANTE.FACTURA || tipoComprobante === TIPOS_COMPROBANTE.BOLETA;

  const readiness = empresa
    ? validarEmpresaReservaAdministrativa(
        { ...empresa, tipoDocumento: empresa.tipoDocumentoEmpresa, razonSocial: empresa.nombreEmpresa },
        tipoComprobante,
        monedaPago,
      )
    : null;

  const standsSeleccionados = useMemo(() => stands.filter((s) => standsElegidos.has(s.id)), [stands, standsElegidos]);
  const netoStandsUsd = useMemo(
    () => standsSeleccionados.reduce((suma, stand) => suma + resolverPrecioStand(stand), 0),
    [standsSeleccionados],
  );
  const auspiciosValidos = auspiciosElegidos.filter((a) => importeValido(a.importe));
  const todosAuspiciosValidos = auspiciosValidos.length === auspiciosElegidos.length;

  const valorDescuentoNumero = aplicarDescuento ? Number(valorDescuento || 0) : 0;
  const resumen = calcularResumenSolicitudAuspicios({
    netoStandsUsd,
    auspicios: auspiciosValidos.map((a) => ({ importe: Number(a.importe), moneda: a.moneda })),
    moneda: monedaPago,
    tipoCambio,
    descuento: aplicarDescuento ? { tipo: tipoDescuento, valor: valorDescuentoNumero } : null,
  });
  const total = resumen.importes.total;

  /* Por monto exacto manda el monto sin IGV de cada cuota y deben sumar el neto; por porcentaje, la regla de siempre. */
  const montoNetoCuotas = modoCuotas === MODOS_CUOTAS.MONTO ? resumen.importes.valorVenta : undefined;
  const cuotas = cuotasParaEnvio(filasCuotas, modoCuotas);
  const cuotasValidas = validarFilasCuotas(filasCuotas, montoNetoCuotas) && cuotas.length > 0;
  const hayItems = standsElegidos.size + auspiciosElegidos.length > 0;

  const pasoValido = [
    Boolean(empresa?.ruc) && Boolean(readiness?.ok) && comprobanteElegido,
    true,
    hayItems && todosAuspiciosValidos,
    resumen.descuentoValido && total > 0 && cuotasValidas,
  ][paso] ?? false;

  const irAPaso = (destino: number) => {
    // Las cuotas dependen del total: se recalculan al llegar a Condiciones.
    if (destino === ULTIMO_PASO && paso !== ULTIMO_PASO) setFilasCuotas(crearCuotaFilaInicial(total));
    setPaso(destino);
  };

  const cambiarModoCuotas = (modo: ModoCuotas) => {
    setModoCuotas(modo);
    setFilasCuotas((filas) => filasAlCambiarModo(filas, modo));
  };

  const cambiarMoneda = (valor: string) => {
    if (valor === MONEDAS.PEN && !puedePagarEnSoles) return;
    setMoneda(valor === MONEDAS.PEN ? MONEDAS.PEN : MONEDAS.USD);
  };

  const toggleStand = (stand: GessStandDTO) => {
    setStandsElegidos((previo) => {
      const siguiente = new Set(previo);
      if (siguiente.has(stand.id)) {
        siguiente.delete(stand.id);
      } else if (siguiente.size >= MAX_RESERVA_ADMIN_STANDS) {
        toast.error(`Máximo ${MAX_RESERVA_ADMIN_STANDS} stands por solicitud`);
      } else {
        siguiente.add(stand.id);
      }
      return siguiente;
    });
  };

  const quitarStand = (standId: string) =>
    setStandsElegidos((previo) => {
      const siguiente = new Set(previo);
      siguiente.delete(standId);
      return siguiente;
    });

  const toggleAuspicio = (auspicio: AuspicioCatalogo) =>
    setAuspiciosElegidos((previo) =>
      previo.some((a) => a.codAuspicio === auspicio.codigo)
        ? previo.filter((a) => a.codAuspicio !== auspicio.codigo)
        : [
            ...previo,
            {
              codAuspicio: auspicio.codigo,
              nombre: auspicio.nombre,
              tipo: auspicio.tipo,
              moneda: monedaContratoDesdeSimbolo(auspicio.moneda),
              importe: "",
            },
          ],
    );

  const cambiarImporte = (codAuspicio: number, importe: string) =>
    setAuspiciosElegidos((previo) => previo.map((a) => (a.codAuspicio === codAuspicio ? { ...a, importe } : a)));

  const reiniciar = () => {
    setPaso(0);
    setEmpresa(null);
    setTipoComprobante(UI_SENTINEL.SELECCIONAR);
    setStandsElegidos(new Set());
    setAuspiciosElegidos([]);
    setAplicarDescuento(false);
    setTipoDescuento(TIPOS_DESCUENTO.PORCENTAJE);
    setValorDescuento("0");
    setFilasCuotas(crearCuotaFilaInicial());
    setModoCuotas(MODOS_CUOTAS.PORCENTAJE);
    setCreada(false);
  };

  const enviar = async () => {
    if (!empresa?.ruc || tipoEvento === null || codigoEvento === null) return;
    setGuardando(true);
    try {
      await reservasAdminService.crearConAuspicios({
        eventoId,
        empresaRuc: empresa.ruc,
        standIds: [...standsElegidos],
        auspicios: auspiciosElegidos.map((a) => ({
          tipoEvento,
          codigoEvento,
          codAuspicio: a.codAuspicio,
          nombre: a.nombre,
          tipo: a.tipo,
          importe: Number(a.importe),
          moneda: a.moneda,
        })),
        moneda: monedaPago,
        tipoComprobante: tipoComprobante as TipoComprobante,
        descuentoPorcentaje: aplicarDescuento && tipoDescuento === TIPOS_DESCUENTO.PORCENTAJE ? valorDescuentoNumero : 0,
        descuentoMonto: aplicarDescuento && tipoDescuento === TIPOS_DESCUENTO.MONTO ? valorDescuentoNumero : 0,
        cuotas,
      });
      toast.success("Solicitud creada");
      setConfirmarAbierto(false);
      setCreada(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo crear la solicitud");
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Cargando">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!eventoId) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          Selecciona un evento activo para crear la solicitud.
        </CardContent>
      </Card>
    );
  }

  if (creada) {
    return (
      <Card className="border-success/40 bg-success/5">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <CheckCircle2 className="h-10 w-10 text-success" />
          <p className="text-base font-medium">Solicitud creada</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Se generó el contrato y quedó pendiente de firma. Luego pasa a revisión del Asociado, igual que en Reservar para empresa.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild size="sm"><Link href={rutaBandejaSolicitud(TIPOS_SOLICITUD.RESERVA_EMPRESA_AUSPICIO)}><span>Ver solicitudes</span></Link></Button>
            <Button size="sm" variant="outline" onClick={reiniciar}><span>Crear otra</span></Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const cantidadItems = `${standsElegidos.size} stand(s) y ${auspiciosElegidos.length} auspicio(s)`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="space-y-4">
        <ol className="flex flex-wrap gap-2" aria-label="Pasos">
          {PASOS_SOLICITUD_AUSPICIOS.map((p, indice) => {
            const activo = indice === paso;
            const hecho = indice < paso;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={indice > paso}
                  onClick={() => irAPaso(indice)}
                  aria-current={activo ? "step" : undefined}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors ${activo ? "border-primary bg-primary text-primary-foreground" : hecho ? "border-primary/40 bg-primary/5" : "text-muted-foreground"}`}
                >
                  <span className="font-semibold">{hecho ? "✓" : indice + 1}</span>
                  <span>{p.titulo}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{PASOS_SOLICITUD_AUSPICIOS[paso]?.titulo}</CardTitle>
            <CardDescription>{PASOS_SOLICITUD_AUSPICIOS[paso]?.ayuda}</CardDescription>
          </CardHeader>
          <CardContent>
            {paso === 0 ? (
              <PasoEmpresa
                empresa={empresa}
                onEmpresa={(valor) => { setEmpresa(valor); setTipoComprobante(comprobanteInicial(valor)); }}
                tipoComprobante={tipoComprobante}
                onTipoComprobante={setTipoComprobante}
                moneda={monedaPago}
                onMoneda={cambiarMoneda}
                puedePagarEnSoles={puedePagarEnSoles}
                faltantes={readiness?.faltantes ?? []}
              />
            ) : null}
            {paso === 1 ? (
              <PasoStands stands={stands} cargando={cargandoStands} seleccionados={standsElegidos} onToggle={toggleStand} onQuitar={quitarStand} />
            ) : null}
            {paso === 2 ? (
              <PasoAuspicios
                catalogo={catalogo}
                cargando={cargandoCatalogo}
                elegidos={auspiciosElegidos}
                onToggle={toggleAuspicio}
                onImporte={cambiarImporte}
                onReintentar={() => void cargarCatalogo()}
              />
            ) : null}
            {paso === 3 ? (
              <PasoCondiciones
                aplicarDescuento={aplicarDescuento}
                onAplicarDescuento={setAplicarDescuento}
                tipoDescuento={tipoDescuento}
                onTipoDescuento={(valor) => { setTipoDescuento(valor); setValorDescuento("0"); }}
                valorDescuento={valorDescuento}
                onValorDescuento={setValorDescuento}
                descuentoValido={resumen.descuentoValido}
                filasCuotas={filasCuotas}
                onFilasCuotas={setFilasCuotas}
                modoCuotas={modoCuotas}
                onModoCuotas={cambiarModoCuotas}
                total={total}
                montoNeto={montoNetoCuotas}
                moneda={monedaPago}
                disabled={guardando}
                ayudaCronograma={AYUDA_CRONOGRAMA}
              />
            ) : null}
          </CardContent>
        </Card>

        {paso === 2 && hayItems === false ? (
          <p className="text-xs text-muted-foreground">Elige al menos un stand (paso anterior) o un auspicio.</p>
        ) : null}
        {paso === 2 && !todosAuspiciosValidos ? (
          <p className="text-xs text-warning">Escribe un importe mayor a cero en cada auspicio elegido.</p>
        ) : null}

        <div className="flex items-center justify-between">
          <Button type="button" variant="outline" disabled={paso === 0 || guardando} onClick={() => irAPaso(paso - 1)}>
            <ChevronLeft className="mr-1 h-4 w-4" />
            <span>Atrás</span>
          </Button>
          {paso < ULTIMO_PASO ? (
            <Button type="button" disabled={!pasoValido} onClick={() => irAPaso(paso + 1)}>
              <span>Siguiente</span>
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          ) : (
            <Button type="button" disabled={!pasoValido || guardando} onClick={() => setConfirmarAbierto(true)}>
              <span>Crear solicitud</span>
            </Button>
          )}
        </div>
      </div>

      <ResumenLateral
        empresa={empresa?.nombreEmpresa ?? null}
        cantidadStands={standsElegidos.size}
        cantidadAuspicios={auspiciosElegidos.length}
        moneda={monedaPago}
        resumen={resumen}
      />

      <ConfirmDialog
        open={confirmarAbierto}
        title="¿Crear la solicitud?"
        confirmLabel={guardando ? "Creando…" : "Crear solicitud"}
        contentClassName="sm:max-w-md"
        description={(
          <div className="space-y-2 text-xs">
            <p><span className="text-muted-foreground">Empresa: </span><strong>{empresa?.nombreEmpresa}</strong></p>
            <p><span className="text-muted-foreground">Incluye: </span>{cantidadItems}</p>
            <p><span className="text-muted-foreground">Facturación: </span>{TIPO_COMPROBANTE_LABELS[tipoComprobante] ?? tipoComprobante}</p>
            <p><span className="text-muted-foreground">Total con IGV: </span><strong>{formatearMonto(total, monedaPago, { decimales: 2 })}</strong> en {cuotas.length} cuota(s) por {MODOS_CUOTAS_LABELS[modoCuotas].toLowerCase()}</p>
            <p className="text-muted-foreground">Se registra con orden de pago pendiente.</p>
          </div>
        )}
        onConfirm={() => void enviar()}
        onCancel={() => { if (!guardando) setConfirmarAbierto(false); }}
      />
      {guardando ? (
        <div className="fixed bottom-4 right-4 flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-xs shadow">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Creando la solicitud…</span>
        </div>
      ) : null}
    </div>
  );
}
