import { createRouter } from "@/lib/server/router";
import { empresasContratoSolicitudesController } from "@/controllers/empresas-contrato.controller";
import { solicitudesController } from "@/controllers/solicitudes.controller";

export const { GET, POST } = createRouter({
  GET: {
    listar: (req) => solicitudesController.listar(req),
    detalle: (req) => solicitudesController.detalle(req),
    "contrato-sgc": (req) => solicitudesController.contratoSgc(req),
    "sgc-vinculo": (req) => solicitudesController.sgcVinculo(req),
    "sgc-vinculo-documento": (req) => solicitudesController.sgcVinculoDocumento(req),
    paises: (req) => solicitudesController.paisesConteo(req),
    estadisticas: (req) => solicitudesController.estadisticas(req),
    "dd-estado": (req) => solicitudesController.ddEstado(req),
    historial: (req) => solicitudesController.historial(req),
    "contrato-titular": (req) => solicitudesController.contratoTitular(req),
    "empresas-contrato": (req) => empresasContratoSolicitudesController.consultar(req),
    "editar-cuotas": (req) => solicitudesController.edicionCuotas(req),
  },
  POST: {
    revisar: (req) => solicitudesController.revisar(req),
    "reenviar-observacion": (req) => solicitudesController.reenviarObservacion(req),
    "cambiar-moneda": (req) => solicitudesController.cambiarMoneda(req),
    notificar: (req) => solicitudesController.notificar(req),
    modificar: (req) => solicitudesController.modificar(req),
    reevaluar: (req) => solicitudesController.reevaluar(req),
    "atender-reevaluacion": (req) => solicitudesController.atenderReevaluacion(req),
    baja: (req) => solicitudesController.darDeBaja(req),
    "orden-pago": (req) => solicitudesController.ordenPago(req),
    "facturacion-anticipada": (req) => solicitudesController.facturacionAnticipada(req),
    "habilitar-contrato": (req) => solicitudesController.habilitarContrato(req),
    "contrato-titular": (req) => solicitudesController.cambiarContratoTitular(req),
    "empresas-contrato": (req) => empresasContratoSolicitudesController.cambiar(req),
    "empresas-contrato/actualizar": (req) => empresasContratoSolicitudesController.actualizar(req),
    "editar-cuotas": (req) => solicitudesController.editarCuotas(req),
    "cerrar-sgc": (req) => solicitudesController.cerrarSgc(req),
    "upload-doc": (req) => solicitudesController.uploadDocumento(req),
    "recorte-plano": (req) => solicitudesController.guardarRecortePlano(req),
    "eliminar-doc": (req) => solicitudesController.eliminarDocumento(req),
  },
});
