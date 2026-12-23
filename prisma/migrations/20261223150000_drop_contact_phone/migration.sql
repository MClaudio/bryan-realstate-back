-- El número que comparte el agente es el Teléfono Principal (configurations.phone); esta columna quedó duplicada.
ALTER TABLE "lead_capture_settings" DROP COLUMN IF EXISTS "contact_phone";
