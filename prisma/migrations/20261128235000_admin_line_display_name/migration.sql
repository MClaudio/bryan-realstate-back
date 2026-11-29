-- La línea ADMIN pasa a llamarse "WhatsApp Admin". Solo si conserva el nombre anterior: un nombre que el
-- usuario haya cambiado desde Configuración → Líneas de WhatsApp no se toca.
UPDATE "whatsapp_lines"
SET "display_name" = 'WhatsApp Admin',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "code" = 'ADMIN'
  AND "display_name" = 'WhatsApp Admin (Polo)';
