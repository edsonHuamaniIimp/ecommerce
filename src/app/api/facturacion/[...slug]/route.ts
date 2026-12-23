import { createRouter } from "@/lib/server/router";
import { empresasContratoFacturacionController } from "@/controllers/empresas-contrato.controller";
import { facturacionController } from "@/controllers/facturacion.controller";

export const { GET, POST, PATCH, DELETE } = createRouter({
  GET: {
    listar: (req) => facturacionController.listar(req),
    estadisticas: (req) => facturacionController.estadisticas(req),
    "exportar-pendientes": (req) => facturacionController.exportarPendientes(req),
    detalle: (req) => facturacionController.detalle(req),
    expediente: (req) => facturacionController.expediente(req),
    "contrato-firmado": (req) => facturacionController.contratoFirmado(req),
    divisiones: (req) => facturacionController.divisionesCuota(req),
    "actualizar-datos": (req) => facturacionController.datosActualizables(req),
    "editar-cuotas": (req) => facturacionController.edicionCuotas(req),
    "empresas-contrato": (req) => empresasContratoFacturacionController.consultar(req),
    "empresas-contrato/buscar": (req) => empresasContratoFacturacionController.buscar(req),
    "empresas-contrato/ficha": (req) => empresasContratoFacturacionController.ficha(req),
    recordatorios: () => facturacionController.recordatorios(),
    "errores-sie": (req) => facturacionController.erroresSie(req),
    "errores-sie/excel": (req) => facturacionController.exportarErroresSie(req),
  },
  POST: {
    "agregar-cuota": (req) => facturacionController.agregarCuota(req),
    "pagar-cuota": (req) => facturacionController.pagarCuota(req),
    "adjuntar-comprobante": (req) => facturacionController.adjuntarComprobante(req),
    "eliminar-cuota": (req) => facturacionController.eliminarCuota(req),
    "recordatorios/enviar": (req) => facturacionController.enviarRecordatorios(req),
    "completar-requisitos": (req) => facturacionController.completarRequisitos(req),
    "actualizar-datos": (req) => facturacionController.actualizarDatos(req),
    "editar-cuotas": (req) => facturacionController.editarCuotas(req),
    "empresas-contrato": (req) => empresasContratoFacturacionController.cambiar(req),
    "empresas-contrato/actualizar": (req) => empresasContratoFacturacionController.actualizar(req),
    "empresas-contrato/ficha": (req) => empresasContratoFacturacionController.corregirFicha(req),
    "solicitar-factura": (req) => facturacionController.solicitarFactura(req),
    "programar-factura": (req) => facturacionController.programarFactura(req),
    "cancelar-programada": (req) => facturacionController.cancelarProgramada(req),
  },
  PATCH: {
    actualizar: (req) => facturacionController.actualizar(req),
  },
  DELETE: {
    eliminar: (req) => facturacionController.eliminar(req),
  },
});
