-- Línea elegible para recordatorios (citas de WhatsApp) y seguimientos. NULL = la misma por la que escribió el cliente
-- (WhatsApp) o desactivado (otros canales).
ALTER TABLE "lead_capture_settings"
  ADD COLUMN IF NOT EXISTS "reminder_whatsapp_line" "WhatsappLineCode",
  ADD COLUMN IF NOT EXISTS "followup_whatsapp_line" "WhatsappLineCode",
  ADD COLUMN IF NOT EXISTS "followup_other_channels_line" "WhatsappLineCode";
