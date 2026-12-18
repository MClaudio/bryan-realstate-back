-- Recordatorio único de visita: minutos configurables, línea según el canal y link de Maps.
ALTER TABLE "lead_capture_settings"
  ADD COLUMN "reminder_minutes_before" INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN "reminder_whatsapp_line" "WhatsappLineCode",
  ADD COLUMN "reminder_other_channels_line" "WhatsappLineCode";

ALTER TABLE "lead_capture_settings"
  ALTER COLUMN "reminder_template_name" SET DEFAULT 'recordatorio_visita_ubicacion';

-- Solo si sigue con el valor de fábrica.
UPDATE "lead_capture_settings"
SET "reminder_template_name" = 'recordatorio_visita_ubicacion'
WHERE "reminder_template_name" = 'recordatorio_visita';

ALTER TABLE "appointments"
  ADD COLUMN "channel" "LeadChannel",
  ADD COLUMN "reminder_sent" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "reminder_at" TIMESTAMP(3),
  ADD COLUMN "reminder_via" "WhatsappLineCode";

-- Las citas que ya tenían recordatorio resuelto no se vuelven a recordar.
UPDATE "appointments"
SET "reminder_sent" = true
WHERE "reminder_2h_sent" = true;
