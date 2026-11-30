import { sgcCronController } from "@/controllers/sgc-cron.controller";

export const runtime = "nodejs";

/** EventBridge Scheduler: responde 202 y reconcilia despues de responder. */
export const POST = sgcCronController.reconciliarProgramado;
