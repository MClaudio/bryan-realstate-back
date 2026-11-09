-- URL web de Chatwoot y número de cuenta (no son secretos) para los enlaces "Abrir en Chatwoot" de la plataforma.
ALTER TABLE "lead_capture_settings" ADD COLUMN "chatwoot_base_url" TEXT;
ALTER TABLE "lead_capture_settings" ADD COLUMN "chatwoot_account_id" INTEGER;
