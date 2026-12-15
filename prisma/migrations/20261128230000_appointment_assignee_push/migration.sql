-- Citas: agente asignado y avisos por WhatsApp (línea ADMIN).
ALTER TABLE "appointments" ADD COLUMN "assigned_user_id" UUID;
ALTER TABLE "appointments" ADD COLUMN "assigned_notice_at" TIMESTAMP(3);
ALTER TABLE "appointments" ADD COLUMN "advisor_reminder_at" TIMESTAMP(3);
ALTER TABLE "appointments" ADD COLUMN "advisor_notice_error" TEXT;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_assigned_user_id_fkey"
  FOREIGN KEY ("assigned_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "appointments_assigned_user_id_starts_at_idx" ON "appointments"("assigned_user_id", "starts_at");

-- Las citas que ya existen quedan asignadas al asesor de su lead (sin reenviar avisos de asignación).
UPDATE "appointments" a
SET "assigned_user_id" = l."assigned_user_id", "assigned_notice_at" = NOW()
FROM "leads" l
WHERE a."lead_id" = l."id" AND a."assigned_user_id" IS NULL AND l."assigned_user_id" IS NOT NULL;

-- Notificaciones del navegador (Web Push): una suscripción por dispositivo.
CREATE TABLE "push_subscriptions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "endpoint" TEXT NOT NULL,
  "p256dh" TEXT NOT NULL,
  "auth" TEXT NOT NULL,
  "user_agent" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_used_at" TIMESTAMP(3),
  CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
