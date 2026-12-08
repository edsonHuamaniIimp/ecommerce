# ─────────────────────────────────────────────────────────────────────────────
# ContratosStands — Infraestructura AWS (ECS Fargate + Aurora Serverless v2 + CloudFront/WAF)
# DECISIÓN: docs/02-despliegue/arquitectura-aws.md (v5, Opción 1)
# REGLAS OBLIGATORIAS: docs/02-despliegue/REGLAS-DESPLIEGUE.md
# - R1: prod solo con autorización explícita del usuario
# - R2: TODO con variables, nada hardcodeado
# - R3: hashtag del proyecto = tag `project=contratos-stands` (default_tags)
# - R4: cuenta de trabajo sistemas-aws (sistemas.iimp 517839275515)
# - R5: backend remoto S3+DynamoDB antes de prod
# ─────────────────────────────────────────────────────────────────────────────

terraform {
  required_version = ">= 1.8"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }

  # R5 — Estado remoto S3 + DynamoDB (lock). El backend s3 NO admite variables:
  # se configura por -backend-config (init del CI/CD y de uso local).
  # Requisito: terraform/bootstrap aplicado una vez.
  backend "s3" {}
}

locals {
  # R3 — Etiquetas base OBLIGATORIAS. Se pasan EXPLÍCITAMENTE a cada módulo para que
  # sean visibles y auditables en el plan (el default_tags del provider no se muestra
  # en el plan de recursos nuevos y rompería la revisión del diff que exige R6).
  common_tags = {
    project       = "contratos-stands"
    environment   = var.environment
    "managed-by"  = "terraform"
    "cost-center" = "eventos-iimp"
  }
}

provider "aws" {
  region  = var.aws_region
  profile = var.aws_profile != "" ? var.aws_profile : null

  # R3 — Hashtag del proyecto: TODO recurso que soporte tags las recibe.
  default_tags {
    tags = {
      project     = "contratos-stands"
      environment = var.environment
      managed-by  = "terraform"
      cost-center = "eventos-iimp"
    }
  }
}

# CloudFront, WAF y los certificados para CloudFront EXIGEN us-east-1
provider "aws" {
  alias   = "us_east_1"
  region  = "us-east-1"
  profile = var.aws_profile != "" ? var.aws_profile : null

  default_tags {
    tags = {
      project     = "contratos-stands"
      environment = var.environment
      managed-by  = "terraform"
      cost-center = "eventos-iimp"
    }
  }
}

# Región DR (backups: CRR de documentos + réplicas de secretos)
provider "aws" {
  alias   = "dr"
  region  = var.dr_region
  profile = var.aws_profile != "" ? var.aws_profile : null

  default_tags {
    tags = {
      project     = "contratos-stands"
      environment = var.environment
      managed-by  = "terraform"
      cost-center = "eventos-iimp"
    }
  }
}

# ── Certificado TLS (ACM en us-east-1) ──────────────────────────────────────
module "acm" {
  source = "./modules/acm"

  providers = {
    aws = aws.us_east_1
  }

  app_domain      = var.app_domain
  route53_zone_id = var.route53_zone_id

  common_tags = local.common_tags
}

# ── Red ─────────────────────────────────────────────────────────────────────
module "network" {
  source = "./modules/network"

  environment        = var.environment
  aws_region         = var.aws_region
  vpc_cidr           = var.vpc_cidr
  enable_nat_gateway = var.enable_nat_gateway
  az_count           = var.az_count

  common_tags = local.common_tags
}

# ── Base de datos (Aurora Serverless v2) ────────────────────────────────────
module "aurora" {
  source = "./modules/aurora"

  environment              = var.environment
  vpc_id                   = module.network.vpc_id
  private_subnet_ids       = module.network.private_subnet_ids
  vpc_cidr                 = var.vpc_cidr
  db_name                  = var.db_name
  db_username              = var.db_username
  engine_version           = var.aurora_engine_version
  min_acu                  = var.aurora_min_acu
  max_acu                  = var.aurora_max_acu
  seconds_until_auto_pause = var.aurora_seconds_until_auto_pause
  instance_class           = var.aurora_instance_class
  instance_count           = var.aurora_instance_count
  backup_retention_period  = var.environment == "prod" ? var.db_backup_retention_days_prod : var.db_backup_retention_days_qa

  common_tags = local.common_tags
}

# ── Almacenamiento (S3 documentos) ──────────────────────────────────────────
module "storage" {
  source = "./modules/storage"

  providers = {
    aws    = aws
    aws.dr = aws.dr
  }

  environment                        = var.environment
  bucket_name_prefix                 = var.bucket_name_prefix
  intelligent_tiering_days           = var.s3_intelligent_tiering_days
  noncurrent_version_expiration_days = var.s3_noncurrent_version_expiration_days
  enable_crr                         = var.enable_crr

  common_tags = local.common_tags
}

# ── Uploads (EFS mientras la subida a S3 no sea prefirmada) ─────────────────
module "uploads" {
  source = "./modules/uploads"

  environment           = var.environment
  vpc_id                = module.network.vpc_id
  subnet_ids            = var.enable_nat_gateway ? module.network.private_subnet_ids : module.network.public_subnet_ids
  vpc_cidr              = var.vpc_cidr
  posix_uid             = var.uploads_posix_uid
  posix_gid             = var.uploads_posix_gid
  transition_to_ia_days = var.uploads_transition_to_ia_days
  mount_target_count    = var.uploads_mount_target_count

  common_tags = local.common_tags
}

# ── Secretos ────────────────────────────────────────────────────────────────
module "secrets" {
  source = "./modules/secrets"

  environment             = var.environment
  db_endpoint             = module.aurora.endpoint
  db_username             = module.aurora.username
  db_password             = module.aurora.password
  db_name                 = module.aurora.database_name
  sunat_api_token         = var.sunat_api_token
  resend_api_key          = var.resend_api_key
  kbservicios_api_key     = var.kbservicios_api_key
  niubizz_user            = var.niubizz_user
  niubizz_password        = var.niubizz_password
  iimp_proxy_pass         = var.iimp_proxy_pass
  integracion_api_key     = var.integracion_api_key
  liststand_usuario       = var.liststand_usuario
  liststand_clave         = var.liststand_clave
  personas_api_usuario    = var.personas_api_usuario
  personas_api_clave      = var.personas_api_clave
  cron_secret             = var.cron_secret
  sgc_api_key             = var.sgc_api_key
  sgc_webhook_secret      = var.sgc_webhook_secret
  sgc_integracion_api_key = var.sgc_integracion_api_key
  gemini_api_key          = var.gemini_api_key
  enable_replica          = var.secrets_replica_enabled
  dr_region               = var.dr_region

  common_tags = local.common_tags
}

# ── Aplicación (ECR + ALB + ECS Fargate ARM64) ──────────────────────────────
module "ecs" {
  source = "./modules/ecs"

  environment               = var.environment
  vpc_id                    = module.network.vpc_id
  public_subnet_ids         = module.network.public_subnet_ids
  private_subnet_ids        = module.network.private_subnet_ids
  enable_nat_gateway        = var.enable_nat_gateway
  secret_arns               = module.secrets.secret_arns
  bucket_arn                = module.storage.bucket_arn
  s3_bucket                 = module.storage.bucket_name
  efs_file_system_id        = module.uploads.file_system_id
  efs_access_point_id       = module.uploads.access_point_id
  uploads_backend           = var.uploads_backend
  proteger_uploads          = var.proteger_uploads
  planogess_api_url         = var.planogess_api_url
  facturas_pdf_url_template = var.facturas_pdf_url_template
  facturas_emisor_ruc       = var.facturas_emisor_ruc
  liststand_api_url         = var.liststand_api_url
  personas_api_url          = var.personas_api_url
  email_from                = var.email_from
  kbservicios_url           = var.kbservicios_url
  auspicios_api_url         = var.auspicios_api_url
  admin_email               = var.admin_email
  niubizz_merchant_id       = var.niubizz_merchant_id
  niubizz_url_api           = var.niubizz_url_api
  niubizz_url_js            = var.niubizz_url_js
  iimp_proxy_url            = var.iimp_proxy_url
  iimp_proxy_ip             = var.iimp_proxy_ip
  public_api_url            = var.public_api_url
  app_domain                = var.app_domain
  certificate_arn           = module.acm.certificate_arn
  enable_https              = var.enable_https
  sgc_enabled               = var.sgc_enabled
  sgc_mode                  = var.sgc_mode
  sgc_area_code             = var.sgc_area_code
  sgc_contract_type_code    = var.sgc_contract_type_code
  sgc_timeout_ms            = var.sgc_timeout_ms
  sgc_api_url               = var.sgc_api_url
  # El redirect 80→443 solo si NO hay CloudFront delante (evita el loop de redirecciones)
  http_redirect_to_https         = var.enable_https && !var.enable_cloudfront
  restrict_alb_to_cloudfront     = var.restrict_alb_to_cloudfront
  ecr_repository_name            = var.ecr_repository_name
  ecr_keep_last_images           = var.ecr_keep_last_images
  image_tag                      = var.image_tag
  enable_exec_command            = var.enable_exec_command
  run_seed                       = var.run_seed
  container_port                 = var.container_port
  task_cpu                       = var.task_cpu
  task_memory                    = var.task_memory
  enable_fargate_spot            = var.enable_fargate_spot
  fargate_spot_weight            = var.fargate_spot_weight
  desired_min_capacity           = var.desired_min_capacity
  desired_max_capacity           = var.desired_max_capacity
  desired_count_prod             = var.desired_count_prod
  desired_count_qa               = var.desired_count_qa
  autoscale_cpu_target           = var.autoscale_cpu_target
  autoscale_request_count_target = var.autoscale_request_count_target
  alb_health_check_path          = var.alb_health_check_path
  alb_health_check_interval      = var.alb_health_check_interval
  alb_health_check_timeout       = var.alb_health_check_timeout
  alb_healthy_threshold          = var.alb_healthy_threshold
  alb_unhealthy_threshold        = var.alb_unhealthy_threshold
  alb_deregistration_delay       = var.alb_deregistration_delay
  scale_in_cooldown              = var.scale_in_cooldown
  scale_out_cooldown             = var.scale_out_cooldown
  log_retention_days             = var.log_retention_days
  scheduled_scalings             = var.scheduled_scalings

  common_tags = local.common_tags
}

# ── CDN + WAF (us-east-1) ───────────────────────────────────────────────────
module "cloudfront" {
  proteger_uploads = var.proteger_uploads
  source           = "./modules/cloudfront"

  providers = {
    aws = aws.us_east_1
  }

  environment         = var.environment
  app_domain          = var.app_domain
  certificate_arn     = module.acm.certificate_arn
  alb_dns_name        = module.ecs.alb_dns_name
  enable_waf          = var.enable_waf
  waf_rate_limit      = var.waf_rate_limit
  route53_zone_id     = var.route53_zone_id
  static_ttl_seconds  = var.cdn_static_ttl_seconds
  uploads_ttl_seconds = var.cdn_uploads_ttl_seconds

  common_tags = local.common_tags
}

# ── Observabilidad + presupuesto ────────────────────────────────────────────
module "observability" {
  source = "./modules/observability"

  environment                  = var.environment
  alb_arn_suffix               = module.ecs.alb_arn_suffix
  target_group_arn_suffix      = module.ecs.target_group_arn_suffix
  ecs_cluster_name             = module.ecs.cluster_name
  ecs_service_name             = module.ecs.service_name
  aurora_cluster_identifier    = module.aurora.cluster_identifier
  alarm_5xx_threshold          = var.alarm_5xx_threshold
  alarm_latency_target_seconds = var.alarm_latency_target_seconds
  alarm_email                  = var.budget_alert_email
  budget_amount_usd            = var.budget_amount_usd
  budget_alert_email           = var.budget_alert_email
  budget_alert_percentages     = var.budget_alert_percentages

  common_tags = local.common_tags
}

# ── Backups (AWS Backup EFS + dumps lógicos + alertas) ──────────────────────
module "backups" {
  source = "./modules/backups"

  environment             = var.environment
  aws_region              = var.aws_region
  vpc_id                  = module.network.vpc_id
  task_subnet_ids         = var.enable_nat_gateway ? module.network.private_subnet_ids : module.network.public_subnet_ids
  assign_public_ip        = !var.enable_nat_gateway
  cluster_name            = module.ecs.cluster_name
  ecr_repository_url      = module.ecs.ecr_repository_url
  database_url_secret_arn = module.secrets.secret_arns["database_url"]
  efs_arn                 = module.uploads.file_system_arn
  backup_schedule         = var.backup_schedule
  backup_retention_days   = var.backup_retention_days
  dump_schedule_cron      = var.dump_schedule_cron
  dump_enabled            = var.dump_enabled
  db_backup_bucket_prefix = var.db_backup_bucket_prefix
  dump_expire_days        = var.dump_expire_days
  backup_image_tag        = var.backup_image_tag
  backup_task_cpu         = var.backup_task_cpu
  backup_task_memory      = var.backup_task_memory
  log_retention_days      = var.log_retention_days
  alert_email             = var.backup_alert_email != "" ? var.backup_alert_email : var.budget_alert_email

  common_tags = local.common_tags
}

# Contract async: cola + estado de jobs + worker (Fase 1)
# Recursos nuevos, sin tocar el servicio web, Aurora ni el bucket.
module "contract_async" {
  source = "./modules/contract_async"

  environment         = var.environment
  vpc_id              = module.network.vpc_id
  subnet_ids          = var.enable_nat_gateway ? module.network.private_subnet_ids : module.network.public_subnet_ids
  assign_public_ip    = !var.enable_nat_gateway
  bucket_name         = module.storage.bucket_name
  bucket_arn          = module.storage.bucket_arn
  database_secret_arn = module.secrets.secret_arns["database_url"]
  alarm_topic_arn     = module.observability.sns_topic_arn

  worker_enabled                  = var.contract_worker_enabled
  worker_image_tag                = var.contract_worker_image_tag
  worker_ecr_repository_name      = var.contract_worker_ecr_repository_name
  worker_cpu                      = var.contract_worker_cpu
  worker_cpu_architecture         = var.contract_worker_cpu_architecture
  worker_memory                   = var.contract_worker_memory
  worker_base_capacity            = var.contract_worker_base_capacity
  worker_desired_count            = var.contract_worker_desired_count
  worker_min_capacity             = var.contract_worker_min_capacity
  worker_max_capacity             = var.contract_worker_max_capacity
  worker_sqs_target_value         = var.contract_worker_sqs_target_value
  worker_enable_spot              = var.contract_worker_enable_spot
  worker_spot_weight              = var.contract_worker_spot_weight
  worker_log_retention_days       = var.contract_worker_log_retention_days
  worker_concurrency              = var.contract_worker_concurrency
  pdf_concurrency                 = var.contract_pdf_concurrency
  queue_visibility_timeout        = var.contract_queue_visibility_timeout
  queue_message_retention_seconds = var.contract_queue_message_retention_seconds
  queue_max_receive_count         = var.contract_queue_max_receive_count
  s3_prefix                       = var.contract_s3_prefix
  jobs_ttl_days                   = var.contract_jobs_ttl_days

  async_ssm_parameter_name = var.contract_async_ssm_parameter_name != "" ? var.contract_async_ssm_parameter_name : "/contratos-stands/${var.environment}/contract_async"
  async_enabled            = var.contract_async_enabled
  async_percentage         = var.contract_async_percentage

  common_tags = local.common_tags
}

# Cron de facturas programadas (solicitudes internas): EventBridge Scheduler cada minuto
# llama a /api/cron/facturacion-programada. Aditivo: no toca la app ni la BD.
module "cron_facturacion" {
  source = "./modules/cron_facturacion"

  environment         = var.environment
  app_domain          = var.app_domain
  enabled             = var.cron_facturacion_enabled
  cron_secret         = var.cron_secret
  schedule_expression = var.cron_facturacion_schedule
  alarm_topic_arn     = module.observability.sns_topic_arn

  common_tags = local.common_tags
}

# Reconciliacion periodica con el SGC (respaldo de los webhooks): EventBridge Scheduler llama a
# /api/cron/sgc-reconciliar/programado. Reemplaza el cron de GitHub Actions (corria cada 7-9 h).
# Aditivo: no toca la app, la BD ni el cron de facturas.
module "cron_sgc_reconciliar" {
  source = "./modules/cron_sgc_reconciliar"

  environment         = var.environment
  app_domain          = var.app_domain
  enabled             = var.cron_sgc_reconciliar_enabled
  cron_secret         = var.cron_secret
  schedule_expression = var.cron_sgc_reconciliar_schedule
  alarm_topic_arn     = module.observability.sns_topic_arn

  common_tags = local.common_tags
}
