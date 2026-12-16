-- Fase 8: recordatorios de visitas (BRE-40) y seguimiento de leads fríos (BRE-43).

ALTER TABLE "appointments" ADD COLUMN "reminder_24h_at" TIMESTAMP(3);
ALTER TABLE "appointments" ADD COLUMN "reminder_2h_at" TIMESTAMP(3);
ALTER TABLE "appointments" ADD COLUMN "reminder_error" TEXT;
ALTER TABLE "appointments" ADD COLUMN "confirmed_at" TIMESTAMP(3);
ALTER TABLE "appointments" ADD COLUMN "reschedule_requested_at" TIMESTAMP(3);

ALTER TABLE "leads" ADD COLUMN "followup_sent_at" TIMESTAMP(3);
ALTER TABLE "leads" ADD COLUMN "followups_stopped" BOOLEAN NOT NULL DEFAULT false;

-- Ambos envíos arrancan apagados: se activan en Configuración cuando Meta aprueba las plantillas.
ALTER TABLE "lead_capture_settings" ADD COLUMN "reminders_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "lead_capture_settings" ADD COLUMN "reminder_24h" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "lead_capture_settings" ADD COLUMN "reminder_2h" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "lead_capture_settings" ADD COLUMN "reminder_template_name" TEXT DEFAULT 'recordatorio_visita';
ALTER TABLE "lead_capture_settings" ADD COLUMN "followups_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "lead_capture_settings" ADD COLUMN "followup_after_days" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "lead_capture_settings" ADD COLUMN "followup_max" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "lead_capture_settings" ADD COLUMN "followup_template_name" TEXT DEFAULT 'seguimiento_interes';

-- Citas pasadas: no se les envía recordatorio al activar la función.
UPDATE "appointments" SET "reminder_24h_sent" = true, "reminder_2h_sent" = true WHERE "starts_at" <= NOW();
