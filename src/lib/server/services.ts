import 'server-only';

import { EventoPrismaRepository } from "@/infrastructure/persistence/evento-repository";
import { GessPrismaRepository } from "@/infrastructure/persistence/gess-repository";
import { RolePrismaRepository } from "@/infrastructure/persistence/role-repository";
import { AuthPrismaRepository } from "@/infrastructure/persistence/auth-repository";
import { SolicitudesPrismaRepository } from "@/infrastructure/persistence/solicitudes-repository";
import { PlanoPrismaRepository } from "@/infrastructure/persistence/plano-repository";
import { KbServiciosClient } from "@/infrastructure/external/kbservicios-client";
import { ListstandClient } from "@/infrastructure/external/liststand-client";
import { PersonaApiClient } from "@/infrastructure/external/persona-client";
import { EmpresaApiClient } from "@/infrastructure/external/empresa-client";
import { ConsultaDocumentoClient } from "@/infrastructure/external/consulta-documento-client";
import { SgcClientMock } from "@/infrastructure/external/sgc-client.mock";
import { SgcClient } from "@/infrastructure/external/sgc-client";
import type { ISgcClient } from "@/domain/ports/sgc-client";
import { ENV_RESERVA_IIMP_CAMPOS_EXTENDIDOS, SGC_MODES } from "@/lib/shared/constants";
import { SgcPrismaRepository } from "@/infrastructure/persistence/sgc-repository";
import { SgcWebhookPrismaRepository } from "@/infrastructure/persistence/sgc-webhook-repository";
import { SgcOutboxPrismaRepository } from "@/infrastructure/persistence/sgc-outbox-repository";
import { DocumentoOrigen } from "@/infrastructure/external/documento-origen";
import { SgcIntegracionApplicationService } from "@/application/sgc-integracion/sgc-integracion-service";
import { SgcWebhookApplicationService } from "@/application/sgc-integracion/sgc-webhook-service";
import { SgcOutboxApplicationService } from "@/application/sgc-integracion/sgc-outbox-service";
import { getSgcApiKey, getSgcApiUrl, getSgcConfig, getSgcMode, getSgcTimeoutMs } from "@/lib/server/sgc-config";
import { EventoApplicationService } from "@/application/eventos/evento-service";
import { PresalaApplicationService } from "@/application/eventos/presala-service";
import { GessApplicationService } from "@/application/gess/gess-service";
import { ReservaApplicationService } from "@/application/reservas/reserva-service";
import { PrellenadoReservaApplicationService } from "@/application/reservas/prellenado-reserva-service";
import { AuthApplicationService } from "@/application/auth/auth-service";
import { DashboardApplicationService } from "@/application/dashboard/dashboard-service";
import { SolicitudCuentaApplicationService } from "@/application/solicitud-cuenta/solicitud-cuenta-service";
import { SolicitudCuentaPrismaRepository } from "@/infrastructure/persistence/solicitud-cuenta-repository";
import { SolicitudesApplicationService } from "@/application/solicitudes/solicitudes-service";
import { SgcVinculoApplicationService } from "@/application/sgc-vinculo/sgc-vinculo-service";
import { SgcVinculoPrismaRepository } from "@/infrastructure/persistence/sgc-vinculo-repository";
import { PlanoApplicationService } from "@/application/planos/planos-service";
import { EmpresaPrismaRepository } from "@/infrastructure/persistence/empresa-repository";
import { EmpresaApplicationService } from "@/application/empresas/empresa-service";
import { ReportesSolicitudesPrismaRepository } from "@/infrastructure/persistence/reportes-solicitudes-repository";
import { ReportesSolicitudesApplicationService } from "@/application/reportes/reportes-solicitudes-service";
import { PendientesAprobacionApplicationService } from "@/application/reportes/pendientes-aprobacion";
import { UsuarioPrismaRepository } from "@/infrastructure/persistence/usuario-repository";
import { UsuariosApplicationService } from "@/application/usuarios/usuarios-service";
import { facturacionRepo } from "@/infrastructure/persistence/facturacion-repository";
import { ReservaIimpClient } from "@/infrastructure/external/reserva-iimp-client";
import { SolicitarFacturaApplicationService } from "@/application/facturacion-iimp/solicitar-factura-service";
import { FacturacionIntentoPrismaRepository } from "@/infrastructure/persistence/facturacion-intento-repository";
import { ErroresSieApplicationService } from "@/application/facturacion-iimp/errores-sie-service";
import { FacturacionProgramadaPrismaRepository } from "@/infrastructure/persistence/facturacion-programada-repository";
import { FacturacionProgramadaApplicationService } from "@/application/facturacion-iimp/facturacion-programada-service";
import { ArchivosCuentaCorrienteApplicationService } from "@/application/facturacion-iimp/archivos-cuenta-service";
import { FacturacionApplicationService } from "@/application/facturacion/facturacion-service";
import { RecordatoriosFacturacionApplicationService } from "@/application/facturacion/recordatorios-facturacion-service";
import { EmpresasContratoApplicationService } from "@/application/contratos/empresas-contrato-service";
import { ActualizarDatosFacturacionApplicationService } from "@/application/facturacion/actualizar-datos-facturacion-service";
import { EditarCuotasFacturacionApplicationService } from "@/application/facturacion/editar-cuotas-facturacion-service";
import { tipoStandImagenRepo } from "@/infrastructure/persistence/tipo-stand-imagen-repository";
import { TiposStandImagenApplicationService } from "@/application/stands/tipos-stand-imagen-service";
import { ContratoApplicationService } from "@/application/contratos/contrato-service";
import { CerrarExpedienteSgcApplicationService } from "@/application/sgc-integracion/cerrar-expediente-sgc-service";
import { SgcCierrePrismaRepository } from "@/infrastructure/persistence/sgc-cierre-repository";
import { EditarCuotasSolicitudApplicationService } from "@/application/solicitudes/editar-cuotas-solicitud-service";
import { AlertasApplicationService } from "@/application/alertas/alertas-service";
import { ConfiguracionPrismaRepository } from "@/infrastructure/persistence/configuracion-repository";
import { ConfiguracionApplicationService } from "@/application/configuracion/configuracion-service";
import { DebidaDiligenciaPrismaRepository } from "@/infrastructure/persistence/debida-diligencia-repository";
import { DebidaDiligenciaApplicationService } from "@/application/debida-diligencia/debida-diligencia-service";
import { DdConfiguracionPrismaRepository } from "@/infrastructure/persistence/dd-configuracion-repository";
import { DdConfiguracionApplicationService } from "@/application/debida-diligencia/dd-configuracion-service";
import { DdMatrizEvaluacionPrismaRepository } from "@/infrastructure/persistence/dd-matriz-evaluacion-repository";
import { DdMatrizEvaluacionApplicationService } from "@/application/debida-diligencia/dd-matriz-evaluacion-service";
import { DdMatrizImportacionPrismaRepository } from "@/infrastructure/persistence/dd-matriz-importacion-repository";
import { DdMatrizImportacionApplicationService } from "@/application/debida-diligencia/dd-matriz-importacion-service";
import { DdClasificarArchivosApplicationService } from "@/application/debida-diligencia/dd-clasificar-archivos-service";
import { DdIntegracionApplicationService } from "@/application/debida-diligencia/dd-integracion-service";
import { DdIntegracionPrismaRepository } from "@/infrastructure/persistence/dd-integracion-repository";
import { OpenAiClasificadorArchivosClient } from "@/infrastructure/external/openai-clasificador-archivos-client";
import { GeminiClasificadorArchivosClient } from "@/infrastructure/external/gemini-clasificador-archivos-client";
import { DdMatrizAsistenteApplicationService } from "@/application/debida-diligencia/dd-matriz-asistente-service";
import { GeminiAsistenteIaClient } from "@/infrastructure/external/gemini-asistente-ia-client";
import { OpenAiAsistenteIaClient } from "@/infrastructure/external/openai-asistente-ia-client";
import { ExtractorTextoLocal } from "@/infrastructure/ocr/extractor-texto-local";
import { DebidaDiligenciaNotificacion } from "@/infrastructure/notifications/debida-diligencia-notificacion";
import { DebidaDiligenciaDocumentoValidator } from "@/infrastructure/validation/debida-diligencia-documento-validator";
import { getStorage } from "@/lib/server/storage";
import { AuditoriaPrismaRepository } from "@/infrastructure/persistence/auditoria-repository";
import { AuditoriaApplicationService } from "@/application/auditoria/auditoria-service";
import { PusherStandEventPublisher } from "@/infrastructure/external/pusher-stand-events";

const eventoRepo = new EventoPrismaRepository();
const gessRepo = new GessPrismaRepository();
const roleRepo = new RolePrismaRepository();
const authRepo = new AuthPrismaRepository();
const solicitudCuentaRepo = new SolicitudCuentaPrismaRepository();
const solicitudesRepo = new SolicitudesPrismaRepository();
const planoRepo = new PlanoPrismaRepository();
const empresaRepo = new EmpresaPrismaRepository();
const reportesSolicitudesRepo = new ReportesSolicitudesPrismaRepository();
const usuarioRepo = new UsuarioPrismaRepository();
const configuracionRepo = new ConfiguracionPrismaRepository();
const debidaDiligenciaRepo = new DebidaDiligenciaPrismaRepository();
const ddConfiguracionRepo = new DdConfiguracionPrismaRepository();
const debidaDiligenciaNotificacion = new DebidaDiligenciaNotificacion();
const debidaDiligenciaDocumentoValidator = new DebidaDiligenciaDocumentoValidator();
const kbServiciosClient = new KbServiciosClient();
const planogessClient = new ListstandClient();
const personaClient = new PersonaApiClient();
const empresaClient = new EmpresaApiClient();
const consultaDocumentoClient = new ConsultaDocumentoClient();
const auditoriaRepo = new AuditoriaPrismaRepository();
const empresasApp = new EmpresaApplicationService(empresaRepo, authRepo, roleRepo, personaClient, empresaClient, consultaDocumentoClient, auditoriaRepo);
const reservaIimpClient = new ReservaIimpClient();
const sgcConfig = getSgcConfig();
const sgcRepo = new SgcPrismaRepository();
const sgcCierreRepo = new SgcCierrePrismaRepository();
const sgcWebhookRepo = new SgcWebhookPrismaRepository();
const sgcClient: ISgcClient =
  getSgcMode() === SGC_MODES.REAL
    ? new SgcClient({ apiUrl: getSgcApiUrl(), apiKey: getSgcApiKey(), timeoutMs: getSgcTimeoutMs() })
    : new SgcClientMock();
const documentoOrigen = new DocumentoOrigen();
const contratoApp = new ContratoApplicationService(solicitudesRepo, empresaRepo, planoRepo, gessRepo, authRepo, getStorage(), eventoRepo);
const configuracionApp = new ConfiguracionApplicationService(configuracionRepo);
const sgcIntegracion = new SgcIntegracionApplicationService(solicitudesRepo, sgcRepo, sgcClient, documentoOrigen, sgcConfig, contratoApp, configuracionApp, sgcCierreRepo);
const sgcWebhook = new SgcWebhookApplicationService(sgcWebhookRepo, sgcRepo, sgcConfig, solicitudesRepo, authRepo, contratoApp, configuracionApp, sgcIntegracion);
const sgcOutboxRepo = new SgcOutboxPrismaRepository();
const sgcOutbox = new SgcOutboxApplicationService(sgcOutboxRepo, sgcIntegracion, sgcConfig);
const auditoria = new AuditoriaApplicationService(auditoriaRepo);
const solicitudesApp = new SolicitudesApplicationService(solicitudesRepo, sgcIntegracion, getStorage(), eventoRepo);
const sgcVinculoApp = new SgcVinculoApplicationService(new SgcVinculoPrismaRepository(), solicitudesRepo, sgcClient, solicitudesApp, auditoria);
const standEvents = new PusherStandEventPublisher();
const debidaDiligenciaApp = new DebidaDiligenciaApplicationService(
  debidaDiligenciaRepo,
  authRepo,
  debidaDiligenciaNotificacion,
  debidaDiligenciaDocumentoValidator,
  ddConfiguracionRepo,
);

const facturacionIntentoRepo = new FacturacionIntentoPrismaRepository();
const solicitarFacturaApp = new SolicitarFacturaApplicationService(facturacionRepo, solicitudesRepo, authRepo, empresaRepo, reservaIimpClient, personaClient, consultaDocumentoClient, process.env[ENV_RESERVA_IIMP_CAMPOS_EXTENDIDOS] === "true", facturacionIntentoRepo);
const facturacionProgramadaApp = new FacturacionProgramadaApplicationService(new FacturacionProgramadaPrismaRepository(), facturacionRepo, solicitarFacturaApp);

export const services = {
  eventos: new EventoApplicationService(eventoRepo),
  presala: new PresalaApplicationService(kbServiciosClient, eventoRepo),
  gess: new GessApplicationService(gessRepo, planogessClient, planoRepo, tipoStandImagenRepo, standEvents, solicitudesRepo),
  reservas: new ReservaApplicationService(gessRepo, solicitudesRepo, authRepo, standEvents, configuracionRepo, eventoRepo, empresaRepo, contratoApp),
  prellenadoReserva: new PrellenadoReservaApplicationService(usuarioRepo, personaClient, empresaClient),
  auth: new AuthApplicationService(authRepo, roleRepo, empresaRepo, personaClient),
  dashboard: new DashboardApplicationService(gessRepo),
  solicitudCuenta: new SolicitudCuentaApplicationService(solicitudCuentaRepo, roleRepo, empresaRepo),
  kbServicios: kbServiciosClient,
  planogess: planogessClient,
  sgc: sgcIntegracion,
  sgcWebhook,
  sgcOutbox,
  solicitudes: solicitudesApp,
  editarCuotasSolicitud: new EditarCuotasSolicitudApplicationService(solicitudesRepo, contratoApp),
  cerrarExpedienteSgc: new CerrarExpedienteSgcApplicationService(solicitudesRepo, sgcRepo, sgcCierreRepo, sgcClient, documentoOrigen, sgcIntegracion, authRepo),
  sgcVinculo: sgcVinculoApp,
  planos: new PlanoApplicationService(planoRepo),
  empresas: empresasApp,
  reportesSolicitudes: new ReportesSolicitudesApplicationService(reportesSolicitudesRepo),
  pendientesAprobacion: new PendientesAprobacionApplicationService(solicitudesRepo),
  facturacion: new FacturacionApplicationService(facturacionRepo, authRepo, solicitudesRepo, empresaRepo, reservaIimpClient),
  actualizarDatosFacturacion: new ActualizarDatosFacturacionApplicationService(solicitudesRepo, empresaRepo, authRepo),
  editarCuotasFacturacion: new EditarCuotasFacturacionApplicationService(facturacionRepo),
  recordatoriosFacturacion: new RecordatoriosFacturacionApplicationService(facturacionRepo, reservaIimpClient, authRepo),
  solicitarFactura: solicitarFacturaApp,
  /** Pestaña "Errores SIE" de Facturacion (bitacora de solicitudes de factura fallidas). */
  erroresSie: new ErroresSieApplicationService(facturacionIntentoRepo),
  facturacionProgramada: facturacionProgramadaApp,
  archivosCuenta: new ArchivosCuentaCorrienteApplicationService(facturacionRepo, solicitudesRepo, reservaIimpClient),
  tiposStandImagen: new TiposStandImagenApplicationService(tipoStandImagenRepo),
  contrato: contratoApp,
  empresasContrato: new EmpresasContratoApplicationService(solicitudesRepo, empresaRepo, authRepo, contratoApp, empresasApp),
  alertas: new AlertasApplicationService(authRepo),
  usuarios: new UsuariosApplicationService(usuarioRepo, authRepo, empresaRepo, roleRepo, personaClient),
  configuracion: configuracionApp,
  auditoria,
  ddMatrizEvaluacion: new DdMatrizEvaluacionApplicationService(
    new DdMatrizEvaluacionPrismaRepository(),
    (expedienteId, session) => debidaDiligenciaApp.aprobarDesdeMatriz(expedienteId, session),
    (expedienteId, session) => debidaDiligenciaApp.cerrarSinRespuestaDesdeMatriz(expedienteId, session),
    ddConfiguracionRepo,
  ),
  ddMatrizImportacion: new DdMatrizImportacionApplicationService(
    new DdMatrizImportacionPrismaRepository(),
    new DdMatrizEvaluacionPrismaRepository(),
    debidaDiligenciaRepo,
    empresasApp,
  ),
  ddMatrizAsistente: new DdMatrizAsistenteApplicationService(
    new DdMatrizEvaluacionPrismaRepository(),
    documentoOrigen,
    process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim()
      ? new GeminiAsistenteIaClient()
      : new OpenAiAsistenteIaClient(),
    new ExtractorTextoLocal(),
    ddConfiguracionRepo,
  ),
  ddClasificarArchivos: new DdClasificarArchivosApplicationService(
    process.env.GEMINI_API_KEY?.trim()
      ? new GeminiClasificadorArchivosClient()
      : new OpenAiClasificadorArchivosClient(),
  ),
  debidaDiligencia: debidaDiligenciaApp,
  ddIntegracion: new DdIntegracionApplicationService(new DdIntegracionPrismaRepository()),
  ddConfiguracion: new DdConfiguracionApplicationService(ddConfiguracionRepo),
  gessRepo,
  roleRepo,
};

