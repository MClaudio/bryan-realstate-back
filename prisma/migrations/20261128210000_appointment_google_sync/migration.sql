-- Citas registradas en la plataforma aunque Google Calendar no responda; la sincronización programada crea el evento.
ALTER TABLE "appointments" ADD COLUMN "google_sync_pending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "appointments" ADD COLUMN "google_sync_error" TEXT;
