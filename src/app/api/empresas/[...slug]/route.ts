import { createRouter } from "@/lib/server/router";
import { empresaController } from "@/controllers/empresa.controller";

export const { GET, POST } = createRouter({
  GET: {
    listar: (req) => empresaController.listar(req),
    detalle: (req) => empresaController.detalle(req),
    fuente: (req) => empresaController.buscarFuente(req),
    "persona-fuente": (req) => empresaController.buscarPersonaFuente(req),
  },
  POST: {
    crear: (req) => empresaController.crear(req),
    actualizar: (req) => empresaController.actualizar(req),
    "configurar-cuotas": (req) => empresaController.configurarCuotas(req),
    estado: (req) => empresaController.estado(req),
    "crear-cuenta": (req) => empresaController.crearCuenta(req),
    "crear-cuentas": (req) => empresaController.crearCuentasMasivas(req),
    "reenviar-credenciales": (req) => empresaController.reenviarCredenciales(req),
    "revertir-cuenta": (req) => empresaController.revertirCuenta(req),
    "cambiar-correo-acceso": (req) => empresaController.cambiarCorreoAcceso(req),
    "sincronizar-representante": (req) => empresaController.sincronizarRepresentante(req),
    "sincronizar-paises": (req) => empresaController.sincronizarPaises(req),
    "carga-masiva/previsualizar": (req) => empresaController.cargaMasivaPrevisualizar(req),
    "carga-masiva/importar": (req) => empresaController.cargaMasivaImportar(req),
    "registrar-cuenta-empresa": (req) => empresaController.registrarCuentaEmpresa(req),
  },
});
