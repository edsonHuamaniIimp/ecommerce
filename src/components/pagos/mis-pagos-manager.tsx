"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import {
  Badge, Button, Card, CardContent, Skeleton, Table, TableBody, TableCell,
  TableHead, TableHeader, TableRow, Tooltip, TooltipContent, TooltipTrigger,
} from "@nrivera-iimp/ui-kit-iimp";
import { AlertTriangle, Clock, CreditCard, Eye, FileDown, FileText, Files, LayoutGrid, RefreshCw, Rows3, Wallet, XCircle } from "lucide-react";
import { pagosService, type CuotaPagoDTO, type PagoRowDTO } from "@/lib/client/api/services/pagos-service";
import { Pagination } from "@/components/shared/pagination";
import { ArchivosCuentaCorriente } from "@/components/pagos/archivos-cuenta-corriente";
import { EnviarReservaIimp } from "@/components/pagos/enviar-reserva-iimp";
import { TIPOS_ARCHIVO_LABELS } from "@/components/pagos/form-archivo-iimp";
import { useSesion } from "@/hooks/use-sesion";
import { useVistaBandeja } from "@/hooks/use-vista-bandeja";
import { BADGE_STYLES, DIAS_ANTICIPACION_CUOTA, ESTADO_CUOTA_LABELS, ESTADOS_CUOTA, ESTADOS_FACTURACION, PERMISSIONS, VISTAS_BANDEJA, type TipoArchivoIImp } from "@/lib/shared/constants";
import { dateUtils } from "@/lib/shared/utils/date";
import { numberUtils } from "@/lib/shared/utils/number";
import { tiposDocumentosPorRequisitos, tiposRequeridosPorRequisitos, requisitosVacios } from "@/lib/shared/utils/requisitos-facturacion";
import { diasParaHabilitarSolicitudFactura, solicitudFacturaHabilitada, textoSolicitudFactura } from "@/lib/shared/utils/facturacion";

const ESTADO_FACTURACION_LABELS: Record<string, string> = {
  [ESTADOS_FACTURACION.PENDIENTE]: "Pendiente",
  [ESTADOS_FACTURACION.PAGADO]: "Pagado",
  [ESTADOS_FACTURACION.ARCHIVADO]: "Archivado",
  [ESTADOS_FACTURACION.CANCELADO]: "Cancelado",
};

/** true si la cuota ya tiene una factura vigente (SIE o IIMP). */
function cuotaConFactura(cuota: CuotaPagoDTO): boolean {
  return !cuota.documentoSieAnulado && Boolean(cuota.comprobanteFiscal || cuota.documentoSie || cuota.iimpDocumento);
}

/**
 * Aviso de deuda documental: verifica los archivos reales de la cuenta corriente
 * del IIMP y solo muestra el CTA cuando falta algun requisito declarado.
 * En "Ver como" se muestra en modo lectura, sin boton de carga.
 */
function AvisoDocumentosPendientes({
  row,
  soloLectura,
  refreshKey,
  onSubir,
}: {
  row: PagoRowDTO;
  soloLectura: boolean;
  refreshKey: number;
  onSubir: (cuotaId: string, numero: number, tipos: TipoArchivoIImp[]) => void;
}) {
  const requeridos = tiposRequeridosPorRequisitos(row.requisitos);
  const requeridosKey = requeridos.join("|");
  const cuotaObjetivo = row.requisitos?.cuota ?? 1;
  const cuota = row.cuotas.find((c) => c.numero === cuotaObjetivo) ?? row.cuotas[0];
  const [faltantes, setFaltantes] = useState<TipoArchivoIImp[]>([]);

  useEffect(() => {
    if (!row.iimpContrato || !cuota || !requeridosKey) return;
    let activo = true;
    const requeridos = requeridosKey.split("|") as TipoArchivoIImp[];
    void pagosService.listarArchivos(cuota.id)
      .then((archivos) => {
        if (!activo) return;
        const presentes = new Set(
          archivos
            .filter((a) => a.cuota === null || a.cuota === cuotaObjetivo)
            .map((a) => a.tipo),
        );
        setFaltantes(requeridos.filter((tipo) => !presentes.has(tipo)));
      })
      .catch(() => { if (activo) setFaltantes([]); });
    return () => { activo = false; };
  }, [row.iimpContrato, cuota, cuotaObjetivo, requeridosKey, refreshKey]);

  if (faltantes.length === 0 || !cuota) return null;

  return (
    <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-[11px]">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-foreground">Documentos pendientes para factura</p>
        <p className="mt-0.5 text-muted-foreground">
          Faltan: {faltantes.map((tipo) => TIPOS_ARCHIVO_LABELS[tipo] ?? tipo).join(" / ")}.
        </p>
      </div>
      {soloLectura ? (
        <Badge className="pointer-events-none shrink-0 text-[10px]">Solo lectura</Badge>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 shrink-0 gap-1 rounded-full px-2.5 text-[10px]"
          onClick={() => onSubir(cuota.id, cuota.numero, tiposDocumentosPorRequisitos(row.requisitos))}
        >
          <Files className="h-3 w-3" />
          <span>Subir documentos</span>
        </Button>
      )}
    </div>
  );
}

function claseBadge(estado: string): string {
  if (estado === ESTADOS_FACTURACION.PAGADO || estado === ESTADOS_CUOTA.PAGADO) return BADGE_STYLES.SUCCESS;
  if (estado === ESTADOS_FACTURACION.CANCELADO || estado === ESTADOS_CUOTA.VENCIDO) return BADGE_STYLES.DESTRUCTIVE;
  if (estado === ESTADOS_FACTURACION.ARCHIVADO) return BADGE_STYLES.INFO;
  return BADGE_STYLES.WARNING;
}

/** Bandeja de pagos del exhibidor, con vista en cuadricula/lista persistida. */
export function MisPagosManager({ empresaVerComoId }: { empresaVerComoId?: string }) {
  const { session } = useSesion();
  const soloLectura = Boolean(empresaVerComoId);
  const { vista, setVista } = useVistaBandeja("mis-pagos");
  const [rows, setRows] = useState<PagoRowDTO[]>([]);
  const [loading, setLoading] = useState(true);
  /** Giro minimo del icono de actualizar para que la animacion sea visible. */
  const [refrescando, setRefrescando] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 10;

  /* "Registrar reserva": dialogo con documentos por categoria antes de enviar al IIMP. */
  const [reservaCuota, setReservaCuota] = useState<{ cuotaId: string; standCode: string; numero: number } | null>(null);
  /** Solicitudes ya enviadas sin requisitos: el cliente completa el checklist sin reenviar la reserva. */
  const [completarCuota, setCompletarCuota] = useState<{ cuotaId: string; numero: number; standCode?: string } | null>(null);
  /* Documentos de la cuenta corriente del IIMP (OC/HES/detraccion/diferencia) de la reserva. */
  const [archivosCuota, setArchivosCuota] = useState<{ cuotaId: string; cuotas: number; standCode: string; numero: number; tiposPermitidos: TipoArchivoIImp[]; montoCuota?: number; moneda?: string } | null>(null);
  const [documentosVersion, setDocumentosVersion] = useState(0);

  const puedeGestionar = !soloLectura && Boolean(
    session?.permissions?.includes(PERMISSIONS.PAGOS_MANAGE) ||
    session?.permissions?.includes(PERMISSIONS.ADMIN_FULL),
  );

  const load = useCallback(async (p: number, pp: number) => {
    setLoading(true);
    try {
      const res = await pagosService.listar({ page: p, per_page: pp, empresaId: empresaVerComoId });
      setRows(res.data ?? []);
      setTotal(res.total ?? 0);
    } catch {
      setRows([]);
      setTotal(0);
    }
    setLoading(false);
  }, [empresaVerComoId]);

  useEffect(() => {
    void (async () => { await load(page, perPage); })();
  }, [load, page]);

  /** "Registrar reserva": dialogo con documentos por categoria y envio al IIMP (ver EnviarReservaIimp). */

  const totalPages = Math.max(1, Math.ceil(total / perPage));

  const renderCuotas = (row: PagoRowDTO) => {
    /* Acuerdo PERUMIN 38: solicitudes nuevas sin fechas de vencimiento visibles (ni conteos que las delaten). */
    const ocultarFechas = row.ocultarFechasCuotas === true;
    /* Cuota donde se sugiere registrar la reserva cuando la solicitud aun no se envio. */
    const cuotaSugerida = row.cuotas.find((c) => c.estado !== ESTADOS_CUOTA.PAGADO) ?? row.cuotas[0];
    /* Cuota de origen de la declaracion de requisitos (para completarla si quedo vacia). */
    const cuotaRequisitos = row.cuotas.find((c) => c.numero === (row.requisitos?.cuota ?? 1)) ?? row.cuotas[0] ?? null;
    /* La solicitud se habilita 30 dias antes de la fecha de la primera cuota pendiente. */
    const solicitudHabilitada = cuotaSugerida
      ? solicitudFacturaHabilitada(cuotaSugerida.fechaVencimiento, cuotaSugerida.numero)
      : false;
    const diasParaSolicitud = cuotaSugerida && cuotaSugerida.numero !== 1
      ? diasParaHabilitarSolicitudFactura(cuotaSugerida.fechaVencimiento)
      : null;
    /* Seguimiento: siguiente cuota pendiente. Antes de emitirse la factura se cuenta
       contra su fecha programada; si la factura ya se emitio, se avisa el pago. */
    const cuotaPendiente = row.cuotas.find((c) => c.estado !== ESTADOS_CUOTA.PAGADO) ?? null;
    const fechaEmisionReal = cuotaPendiente
      ? (cuotaPendiente.documentoSieFechaEmision ?? cuotaPendiente.iimpDocumento?.fechaEmision ?? null)
      : null;
    const facturaEmitida = Boolean(fechaEmisionReal);
    const diasParaPendiente = facturaEmitida || !cuotaPendiente
      ? null
      : dateUtils.diffInDays(dateUtils.todayLimaInputValue(), cuotaPendiente.fechaVencimiento);
    const cuotaSeguimiento = row.iimpContrato && cuotaPendiente && (facturaEmitida || (diasParaPendiente !== null && diasParaPendiente <= DIAS_ANTICIPACION_CUOTA))
      ? cuotaPendiente
      : null;
    return (
    <div className="space-y-2">
      {!row.iimpContrato && row.cuotas.length > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-[11px]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
          <span className="text-foreground">
            <strong>Solicitud de factura pendiente:</strong> aún no enviaste tu solicitud de factura.
            {cuotaSugerida && solicitudHabilitada
              ? ` Usa el ícono de solicitud de la cuota ${cuotaSugerida.numero}.`
              : diasParaSolicitud !== null && diasParaSolicitud > 0
                ? ocultarFechas
                  ? " Se habilitará más adelante."
                  : ` Se habilita en ${diasParaSolicitud} día${diasParaSolicitud === 1 ? "" : "s"} (30 días antes de la fecha de la cuota).`
                : ""}
          </span>
        </div>
      )}
      {row.iimpContrato && !row.cuotas.some(cuotaConFactura) && (
        <div className="flex items-start gap-2 rounded-md border border-info/40 bg-info/10 px-3 py-2 text-[11px]">
          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info" />
          <span className="text-foreground">
            <strong>Solicitud de factura enviada.</strong> Tu factura está en proceso de emisión; te
            avisaremos por correo cuando esté disponible.
          </span>
        </div>
      )}
      {row.iimpContrato && requisitosVacios(row.requisitos) && (
        <div className="flex flex-wrap items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-[11px]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
          <span className="min-w-0 flex-1 text-foreground">
            <strong>Tu solicitud se envió sin requisitos de facturación.</strong> Complétalos para que
            Facturación pueda emitir tu factura sin observaciones.
          </span>
          {cuotaRequisitos && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 shrink-0 gap-1 rounded-full px-2.5 text-[10px]"
              disabled={soloLectura}
              title={soloLectura ? "Solo lectura" : undefined}
              onClick={() => setCompletarCuota({ cuotaId: cuotaRequisitos.id, numero: cuotaRequisitos.numero, standCode: row.standCode })}
            >
              <FileText className="h-3 w-3" />
              <span>Completar requisitos</span>
            </Button>
          )}
        </div>
      )}
      <AvisoDocumentosPendientes
        row={row}
        soloLectura={soloLectura}
        refreshKey={documentosVersion}
        onSubir={(cuotaId, numero, tipos) =>
          setArchivosCuota({
            cuotaId,
            cuotas: row.cuotas.length,
            standCode: row.standCode,
            numero,
            tiposPermitidos: tipos,
            montoCuota: row.cuotas.find((c) => c.numero === numero)?.monto,
            moneda: row.moneda,
          })
        }
      />
      {row.cuotas.length === 0 ? (
        <p className="text-xs text-muted-foreground">Sin cuotas configuradas.</p>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border">
          {row.cuotas.map((cuota) => (
            <div
              key={cuota.id}
              className={`flex flex-wrap items-center gap-3 px-3 py-2 text-xs ${
                !row.iimpContrato && cuotaSugerida?.id === cuota.id ? "bg-warning/5 ring-1 ring-inset ring-warning/40" : ""
              } ${cuotaSeguimiento?.id === cuota.id ? "bg-info/5 ring-1 ring-inset ring-info/40" : ""}`}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-bold text-foreground">
                {cuota.numero}
              </span>
                <span className="font-semibold text-foreground">{numberUtils.monto(cuota.monto, row.moneda, { decimales: 2 })}</span>
              {!ocultarFechas && (
                <span className="text-muted-foreground">
                  Vence: {dateUtils.format(cuota.fechaVencimiento)}
                </span>
              )}
              <span className="text-muted-foreground">
                {(cuota.documentoSieFechaEmision ?? cuota.iimpDocumento?.fechaEmision)
                  ? `Factura emitida: ${dateUtils.format(cuota.documentoSieFechaEmision ?? cuota.iimpDocumento?.fechaEmision)}`
                  : "Factura: pendiente de emisión"}
              </span>
              <Badge className={`pointer-events-none ${claseBadge(cuota.estado)}`}>
                <span>{ESTADO_CUOTA_LABELS[cuota.estado] ?? cuota.estado}</span>
              </Badge>
              {!row.iimpContrato && (puedeGestionar || soloLectura) && cuotaSugerida?.id === cuota.id && (
                <span className="text-[10px] font-semibold text-warning">
                  {solicitudFacturaHabilitada(cuota.fechaVencimiento, cuota.numero)
                    ? "Solicitar factura aquí"
                    : ocultarFechas
                      ? "Aún no disponible"
                      : `Disponible en ${diasParaHabilitarSolicitudFactura(cuota.fechaVencimiento)} día(s)`}
                </span>
              )}
              {cuotaSeguimiento?.id === cuota.id && (
                <span className="text-[10px] font-semibold text-info">
                  {facturaEmitida
                    ? "Factura emitida · pendiente de pago"
                    : `Siguiente cuota${
                        !ocultarFechas && diasParaPendiente !== null
                          ? diasParaPendiente < 0
                            ? " · fecha de vencimiento pasada"
                            : diasParaPendiente === 0
                              ? " · vence hoy"
                              : ` · vence en ${diasParaPendiente} día${diasParaPendiente === 1 ? "" : "s"}`
                          : ""
                      }`}
                </span>
              )}
              <span className="ml-auto flex shrink-0 items-center gap-1.5">
                {cuota.comprobante && (
                  <a
                    href={cuota.comprobante}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-primary hover:underline"
                    title="Ver voucher adjunto"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Voucher</span>
                  </a>
                )}
                {/* Descarga de la factura emitida (SIE o IIMP). */}
                {(cuota.comprobanteFiscal || cuota.iimpDocumento) && !cuota.documentoSieAnulado && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" asChild>
                        <a
                          href={`/api/pagos/factura?cuotaId=${cuota.id}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <span>
                        {cuota.comprobanteFiscal
                          ? `Descargar factura (${cuota.comprobanteFiscal.tipo} ${cuota.comprobanteFiscal.numero})`
                          : `Descargar factura IIMP ${cuota.iimpDocumento?.serie}-${cuota.iimpDocumento?.numero}`}
                      </span>
                    </TooltipContent>
                  </Tooltip>
                )}
                {/*
                  "Documentos para tu factura": desde que la solicitud de factura se registro en el IIMP
                  (cuenta corriente creada) o la cuota ya tiene factura. Antes de la emision permite
                  reemplazar una OC equivocada (agregar la correcta y quitar la anterior).
                */}
                {(row.iimpContrato || (!cuota.documentoSieAnulado && (cuota.comprobanteFiscal || cuota.documentoSie || cuota.iimpDocumento))) &&
                  cuota.estado !== ESTADOS_CUOTA.PAGADO &&
                  (puedeGestionar || soloLectura) && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          disabled={soloLectura}
                          onClick={() => setArchivosCuota({ cuotaId: cuota.id, cuotas: row.cuotas.length, standCode: row.standCode, numero: cuota.numero, tiposPermitidos: tiposDocumentosPorRequisitos(row.requisitos), montoCuota: cuota.monto, moneda: row.moneda })}
                        >
                          <Files className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        <span>{soloLectura ? "Solo lectura: Documentos para tu factura (OC, HES y pagos)" : "Documentos para tu factura (OC, HES y pagos)"}</span>
                      </TooltipContent>
                    </Tooltip>
                  )}
                {/* Solicitud enviada sin factura: icono de factura pendiente (sin accion). */}
                {row.iimpContrato &&
                  !cuota.documentoSieAnulado &&
                  !(cuota.comprobanteFiscal || cuota.documentoSie || cuota.iimpDocumento) && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex">
                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" disabled>
                            <FileDown className="h-3.5 w-3.5 opacity-60" />
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top">
                        <span>Factura pendiente de emisión</span>
                      </TooltipContent>
                    </Tooltip>
                  )}
                {/* Sin solicitud: enviar la solicitud de factura (requisitos y adjuntos). */}
                {!row.iimpContrato && (puedeGestionar || soloLectura) && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0"
                        disabled={soloLectura || !solicitudFacturaHabilitada(cuota.fechaVencimiento, cuota.numero)}
                        onClick={() => setReservaCuota({ cuotaId: cuota.id, standCode: row.standCode, numero: cuota.numero })}
                      >
                        <FileText className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <span>{soloLectura ? `Solo lectura: ${textoSolicitudFactura(cuota.fechaVencimiento, cuota.numero, { ocultarFechas })}` : textoSolicitudFactura(cuota.fechaVencimiento, cuota.numero, { ocultarFechas })}</span>
                    </TooltipContent>
                  </Tooltip>
                )}
                {cuota.documentoSie && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" asChild>
                        <a href={`/api/pagos/factura?cuotaId=${encodeURIComponent(cuota.id)}&inline=1`} target="_blank" rel="noreferrer" title="Ver factura">
                          <FileDown className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <span>Ver factura del IIMP: {cuota.documentoSie}{cuota.estado === ESTADOS_CUOTA.PAGADO ? " (pagado)" : " (pendiente de pago)"} — abre en otra pestaña</span>
                    </TooltipContent>
                  </Tooltip>
                )}
                {cuota.documentoSieAnulado && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex">
                        <Badge className={`pointer-events-none text-[10px] ${BADGE_STYLES.DESTRUCTIVE}`}>
                          <XCircle className="mr-0.5 h-2.5 w-2.5" />
                          <span>Factura anulada por el IIMP</span>
                        </Badge>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <span>{cuota.documentoSieJustificacion ? `Motivo de la anulación: ${cuota.documentoSieJustificacion}` : "Anulada o rechazada por el IIMP"}</span>
                    </TooltipContent>
                  </Tooltip>
                )}
                {cuota.comprobante && cuota.estado !== ESTADOS_CUOTA.PAGADO && (
                  <span className="text-[10px] text-muted-foreground">Pendiente de confirmacion</span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* El cliente nunca modifica cuotas: solo el IIMP, desde Facturación (con adenda). */}
      <p className="text-[11px] text-muted-foreground">
        <span>
          Las cuotas no se modifican desde aquí; si necesitas un cambio, coordínalo con el IIMP.{" "}
          {soloLectura ? "Vista de solo lectura." : "Usa el ícono de documentos para adjuntar las constancias de pago (pago total, detracción o diferencia)."}
        </span>
      </p>
    </div>
    );
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Wallet className="h-6 w-6" />
          </span>
          {soloLectura && (
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-info">
              <Eye className="h-3.5 w-3.5" />
              <span>Vista de solo lectura</span>
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {soloLectura
              ? "Esta empresa aun no tiene planes de pago."
              : "Aun no tienes planes de pago. Se generan cuando la administracion aprueba tu solicitud."}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {soloLectura && (
        <p className="flex items-start gap-2 rounded-md border border-info/30 bg-info/10 px-3 py-2 text-[11px] text-info">
          <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Vista de solo lectura: los botones del cliente se muestran deshabilitados. Puedes abrir enlaces de facturas y vouchers.</span>
        </p>
      )}
      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 w-8 p-0"
          onClick={() => {
            setRefrescando(true);
            const inicio = Date.now();
            void load(page, perPage).finally(() => {
              const espera = Math.max(0, 600 - (Date.now() - inicio));
              setTimeout(() => setRefrescando(false), espera);
            });
          }}
          disabled={loading || refrescando}
          title="Actualizar documentos"
        >
          <RefreshCw className={`h-4 w-4 transition-transform ${refrescando ? "animate-spin" : ""}`} />
        </Button>
        <Button
          type="button"
          variant={vista === VISTAS_BANDEJA.GRID ? "default" : "outline"}
          size="sm"
          className="h-8 w-8 p-0"
          onClick={() => setVista(VISTAS_BANDEJA.GRID)}
          title="Vista en cuadricula"
        >
          <LayoutGrid className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant={vista === VISTAS_BANDEJA.ROW ? "default" : "outline"}
          size="sm"
          className="h-8 w-8 p-0"
          onClick={() => setVista(VISTAS_BANDEJA.ROW)}
          title="Vista en lista"
        >
          <Rows3 className="h-4 w-4" />
        </Button>
      </div>

      {vista === VISTAS_BANDEJA.ROW ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead><span>Stand</span></TableHead>
                  <TableHead className="hidden sm:table-cell"><span>Tipo</span></TableHead>
                  <TableHead className="text-right"><span>Monto</span></TableHead>
                  <TableHead><span>Estado</span></TableHead>
                  <TableHead className="text-right"><span>Cuotas</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <Fragment key={row.id}>
                    <TableRow>
                      <TableCell className="font-mono text-xs font-semibold">{row.standCode}</TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                        {row.tipo === "manual" ? "Manual" : "Pasarela"} · {row.modoPago === "completo" ? "Completo" : "Cuotas"}
                      </TableCell>
                      <TableCell className="text-right text-xs font-bold">{numberUtils.monto(row.montoTotal, row.moneda, { decimales: 2 })}</TableCell>
                      <TableCell>
                        <Badge className={`pointer-events-none ${claseBadge(row.estado)}`}>
                          <span>{ESTADO_FACTURACION_LABELS[row.estado] ?? row.estado}</span>
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">{row.cuotas.length}</TableCell>
                    </TableRow>
                    <TableRow className="border-0 hover:bg-transparent">
                      <TableCell colSpan={5} className="pt-0">{renderCuotas(row)}</TableCell>
                    </TableRow>
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      ) : (
        rows.map((row) => (
          <Card key={row.id} className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/40 px-5 py-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <CreditCard className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    <span>Stand </span><span className="font-mono">{row.standCode}</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {row.tipo === "manual" ? "Pago manual" : "Pasarela"} · {row.modoPago === "cuotas" ? "En cuotas" : "Pago completo"}
                  </p>
                  {row.iimpContrato && (
                    <p className="text-[11px] text-muted-foreground">
                      Contrato IIMP: <span className="font-mono">{row.iimpContrato}</span>
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-foreground">{numberUtils.monto(row.montoTotal, row.moneda, { decimales: 2 })}</span>
                <Badge className={`pointer-events-none ${claseBadge(row.estado)}`}>
                  <span>{ESTADO_FACTURACION_LABELS[row.estado] ?? row.estado}</span>
                </Badge>
              </div>
            </div>
            <CardContent className="p-4">{renderCuotas(row)}</CardContent>
          </Card>
        ))
      )}

      {totalPages > 1 && (
        <div className="flex justify-center pt-2">
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}

      {!soloLectura && (
        <>
          <EnviarReservaIimp
            open={reservaCuota !== null}
            onOpenChange={(v) => { if (!v) setReservaCuota(null); }}
            cuotaId={reservaCuota?.cuotaId ?? ""}
            cuotaNumero={reservaCuota?.numero}
            standCode={reservaCuota?.standCode}
            onEnviado={() => { void load(page, perPage); }}
          />

          <EnviarReservaIimp
            open={completarCuota !== null}
            onOpenChange={(v) => { if (!v) setCompletarCuota(null); }}
            cuotaId={completarCuota?.cuotaId ?? ""}
            cuotaNumero={completarCuota?.numero}
            standCode={completarCuota?.standCode}
            modo="completar"
            onEnviado={() => { setDocumentosVersion((v) => v + 1); void load(page, perPage); }}
          />

          <ArchivosCuentaCorriente
            open={archivosCuota !== null}
            onOpenChange={(v) => { if (!v) setArchivosCuota(null); }}
            cuotaId={archivosCuota?.cuotaId ?? ""}
            cuotas={archivosCuota?.cuotas ?? 0}
            standCode={archivosCuota?.standCode}
            cuotaNumero={archivosCuota?.numero}
            tiposPermitidos={archivosCuota?.tiposPermitidos}
            montoCuota={archivosCuota?.montoCuota}
            moneda={archivosCuota?.moneda}
            onDocumentosChanged={() => setDocumentosVersion((v) => v + 1)}
          />
        </>
      )}
    </div>
  );
}
