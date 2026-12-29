-- Cuándo se le escribe al asesor para que llame al cliente (5 minutos antes de lo prometido). Vacío = nada pendiente.
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "call_reminder_at" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "leads_call_reminder_at_idx" ON "leads"("call_reminder_at");
