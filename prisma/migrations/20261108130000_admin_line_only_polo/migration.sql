-- La línea ADMIN (Evolution, instancia admin) es solo para Polo: no atiende clientes.
-- Sin agente IA de clientes ni bandeja espejo en Chatwoot.
UPDATE "whatsapp_lines"
SET "bot_mode" = 'OFF',
    "chatwoot_inbox_id" = NULL,
    "display_name" = 'WhatsApp Admin (Polo)',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "code" = 'ADMIN';
