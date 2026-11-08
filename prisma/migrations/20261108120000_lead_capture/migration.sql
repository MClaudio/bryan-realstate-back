-- Captación de leads omnicanal: publicaciones y palabras clave, leads, conversaciones, mensajes,
-- citas, líneas de WhatsApp, eventos de integración, FAQ del agente IA y avisos de nuevas propiedades.
-- Ninguna tabla guarda claves ni tokens de terceros (viven en credenciales de n8n).

-- CreateEnum
CREATE TYPE "LeadChannel" AS ENUM ('WHATSAPP_CLOUD', 'WHATSAPP_ASESOR', 'WHATSAPP_ADMIN', 'MESSENGER', 'INSTAGRAM', 'FACEBOOK_COMMENT', 'INSTAGRAM_COMMENT', 'TIKTOK_COMMENT', 'TIKTOK_DM', 'ALERTA', 'MANUAL');

-- CreateEnum
CREATE TYPE "IdentityKind" AS ENUM ('PHONE', 'MESSENGER_PSID', 'INSTAGRAM_IGSID', 'TIKTOK_USER', 'FACEBOOK_USER');

-- CreateEnum
CREATE TYPE "LeadStage" AS ENUM ('NUEVO', 'CONTACTADO', 'INTERESADO', 'CITA_AGENDADA', 'VISITA_REALIZADA', 'NEGOCIACION', 'GANADO', 'PERDIDO');

-- CreateEnum
CREATE TYPE "MessageDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "MessageSender" AS ENUM ('CONTACT', 'BOT', 'AGENT', 'SYSTEM');

-- CreateEnum
CREATE TYPE "SocialPlatform" AS ENUM ('FACEBOOK', 'INSTAGRAM', 'TIKTOK', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "PostSourceType" AS ENUM ('POST', 'VIDEO', 'WA_STATUS', 'WA_CTWA_AD', 'WA_KEYWORD');

-- CreateEnum
CREATE TYPE "CommentStatus" AS ENUM ('RECEIVED', 'NO_MATCH', 'IGNORED', 'DM_SENT', 'DM_FAILED', 'REPLIED', 'REPLY_FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('AGENDADA', 'CONFIRMADA', 'REALIZADA', 'CANCELADA', 'NO_ASISTIO');

-- CreateEnum
CREATE TYPE "IntegrationSource" AS ENUM ('META', 'TIKTOK', 'CHATWOOT', 'EVOLUTION', 'N8N');

-- CreateEnum
CREATE TYPE "IntegrationEventStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED', 'DEAD');

-- CreateEnum
CREATE TYPE "ConversationStatus" AS ENUM ('PENDING', 'OPEN', 'RESOLVED', 'SNOOZED');

-- CreateEnum
CREATE TYPE "WhatsappLineCode" AS ENUM ('ADMIN', 'EMPRESA', 'ASESOR');

-- CreateEnum
CREATE TYPE "WhatsappProvider" AS ENUM ('EVOLUTION', 'CLOUD_API');

-- CreateEnum
CREATE TYPE "BotMode" AS ENUM ('ON', 'AFTER_HOURS', 'OFF');

-- CreateEnum
CREATE TYPE "ReplyVia" AS ENUM ('CHATWOOT_BOT', 'EVOLUTION');

-- CreateEnum
CREATE TYPE "AlertsPreference" AS ENUM ('DEFAULT', 'REQUESTED', 'OPTED_OUT');

-- CreateEnum
CREATE TYPE "AlertTrigger" AS ENUM ('AUTO_PUBLISH', 'MANUAL');

-- CreateEnum
CREATE TYPE "PropertyAlertStatus" AS ENUM ('SCHEDULED', 'QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SKIPPED', 'CANCELLED', 'REPLIED', 'DECLINED');

-- CreateEnum
CREATE TYPE "AiReplyValidation" AS ENUM ('OK', 'BLOCKED', 'CORRECTED');

-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "alerts_preference" "AlertsPreference" NOT NULL DEFAULT 'DEFAULT',
ADD COLUMN     "alerts_preference_at" TIMESTAMP(3),
ADD COLUMN     "alerts_preference_evidence" JSONB,
ADD COLUMN     "alerts_preference_source" TEXT,
ADD COLUMN     "contact_preferences" JSONB;

-- AlterTable
ALTER TABLE "properties" ADD COLUMN     "alert_message_hash" TEXT,
ADD COLUMN     "alert_message_text" TEXT,
ADD COLUMN     "alerts_auto_sent_at" TIMESTAMP(3),
ADD COLUMN     "bot_enabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "social_posts" (
    "id" UUID NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "source_type" "PostSourceType" NOT NULL,
    "wa_channel" "WhatsappLineCode",
    "external_post_id" TEXT,
    "permalink" TEXT,
    "property_id" UUID,
    "keywords" TEXT[],
    "match_any_comment" BOOLEAN NOT NULL DEFAULT false,
    "dm_template" TEXT,
    "public_reply_variants" TEXT[],
    "auto_reply_enabled" BOOLEAN NOT NULL DEFAULT true,
    "starts_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_keywords" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "keyword" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_keywords_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_comments" (
    "id" UUID NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "external_comment_id" TEXT NOT NULL,
    "external_post_id" TEXT,
    "social_post_id" UUID,
    "author_external_id" TEXT,
    "author_name" TEXT,
    "text" TEXT NOT NULL,
    "matched_keyword" TEXT,
    "property_id" UUID,
    "status" "CommentStatus" NOT NULL DEFAULT 'RECEIVED',
    "replied_at" TIMESTAMP(3),
    "reply_external_id" TEXT,
    "error" TEXT,
    "lead_id" UUID,
    "commented_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_identities" (
    "id" UUID NOT NULL,
    "kind" "IdentityKind" NOT NULL,
    "external_id" TEXT NOT NULL,
    "username" TEXT,
    "display_name" TEXT,
    "chatwoot_contact_id" INTEGER,
    "client_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contact_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "identity_id" UUID NOT NULL,
    "client_id" UUID,
    "source" "LeadChannel" NOT NULL,
    "stage" "LeadStage" NOT NULL DEFAULT 'NUEVO',
    "property_id" UUID,
    "social_post_id" UUID,
    "ref_code" TEXT NOT NULL,
    "assigned_user_id" UUID,
    "chatwoot_conversation_id" INTEGER,
    "first_contact_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_message_at" TIMESTAMP(3),
    "first_response_at" TIMESTAMP(3),
    "bot_paused" BOOLEAN NOT NULL DEFAULT false,
    "lost_reason" TEXT,
    "summary" TEXT,
    "first_name" TEXT,
    "last_name" TEXT,
    "email" TEXT,
    "profile" JSONB,
    "profile_hash" TEXT,
    "contact_preferences" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_events" (
    "id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "detail" JSONB,
    "actor" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lead_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "channel" "LeadChannel" NOT NULL,
    "line_code" "WhatsappLineCode",
    "external_thread_id" TEXT NOT NULL,
    "chatwoot_conversation_id" INTEGER,
    "chatwoot_inbox_id" INTEGER,
    "lead_id" UUID,
    "status" "ConversationStatus" NOT NULL DEFAULT 'PENDING',
    "assignee_name" TEXT,
    "bot_paused" BOOLEAN NOT NULL DEFAULT false,
    "last_message_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "external_id" TEXT NOT NULL,
    "direction" "MessageDirection" NOT NULL,
    "sender_type" "MessageSender" NOT NULL,
    "content" TEXT,
    "attachments" JSONB,
    "sent_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL,
    "lead_id" UUID,
    "client_id" UUID,
    "property_id" UUID,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "google_event_id" TEXT,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'AGENDADA',
    "reminder_24h_sent" BOOLEAN NOT NULL DEFAULT false,
    "reminder_2h_sent" BOOLEAN NOT NULL DEFAULT false,
    "created_by" TEXT NOT NULL DEFAULT 'bot',
    "created_by_user_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_events" (
    "id" UUID NOT NULL,
    "source" "IntegrationSource" NOT NULL,
    "event_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" "IntegrationEventStatus" NOT NULL DEFAULT 'RECEIVED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "payload" JSONB,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "integration_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_status" (
    "source" "IntegrationSource" NOT NULL,
    "last_event_at" TIMESTAMP(3),
    "last_error" TEXT,
    "credential_expires_at" TIMESTAMP(3),
    "meta" JSONB,
    "reported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_status_pkey" PRIMARY KEY ("source")
);

-- CreateTable
CREATE TABLE "whatsapp_lines" (
    "id" UUID NOT NULL,
    "code" "WhatsappLineCode" NOT NULL,
    "provider" "WhatsappProvider" NOT NULL,
    "evolution_instance" TEXT,
    "phone_e164" TEXT,
    "display_name" TEXT NOT NULL,
    "owner_user_id" UUID,
    "chatwoot_inbox_id" INTEGER,
    "bot_mode" "BotMode" NOT NULL DEFAULT 'ON',
    "capture_outgoing" BOOLEAN NOT NULL DEFAULT true,
    "reply_via" "ReplyVia" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_faq" (
    "id" UUID NOT NULL,
    "topic" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_faq_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_reply_audit" (
    "id" UUID NOT NULL,
    "conversation_id" UUID,
    "message_id" UUID,
    "lead_id" UUID,
    "tools_used" JSONB,
    "validation" "AiReplyValidation" NOT NULL,
    "violations" TEXT[],
    "fallback_used" BOOLEAN NOT NULL DEFAULT false,
    "model" TEXT,
    "latency_ms" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_reply_audit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_capture_settings" (
    "id" UUID NOT NULL,
    "bot_enabled" BOOLEAN NOT NULL DEFAULT true,
    "ai_model" TEXT NOT NULL DEFAULT 'gpt-5.4-mini',
    "company_wa_number" TEXT,
    "admin_notify_phone" TEXT,
    "visit_hours" JSONB,
    "visit_duration_min" INTEGER NOT NULL DEFAULT 40,
    "visit_margin_min" INTEGER NOT NULL DEFAULT 40,
    "min_notice_hours" INTEGER NOT NULL DEFAULT 2,
    "max_visits_per_day" INTEGER,
    "non_working_days" DATE[],
    "persona_name" TEXT NOT NULL DEFAULT 'Sofía',
    "persona_style" TEXT,
    "use_tu_default" BOOLEAN NOT NULL DEFAULT true,
    "max_emojis_per_message" INTEGER NOT NULL DEFAULT 1,
    "default_dm_template" TEXT,
    "public_reply_variants" TEXT[],
    "tiktok_reply_variants" TEXT[],
    "guide_messages" JSONB,
    "privacy_notice_url" TEXT,
    "comment_window_days" INTEGER NOT NULL DEFAULT 7,
    "alerts_auto" BOOLEAN NOT NULL DEFAULT false,
    "alerts_min_level" "MatchLevel" NOT NULL DEFAULT 'ALTO',
    "alerts_send_hours" JSONB,
    "alerts_template_name" TEXT DEFAULT 'nueva_propiedad_interes',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lead_capture_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_alert_batches" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "trigger" "AlertTrigger" NOT NULL,
    "sent_by_id" UUID,
    "message_text" TEXT NOT NULL,
    "ai_generated" BOOLEAN NOT NULL DEFAULT true,
    "edited_by_id" UUID,
    "total" INTEGER NOT NULL DEFAULT 0,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "scheduled_for" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "property_alert_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_alerts" (
    "id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "batch_id" UUID,
    "match_level" "MatchLevel" NOT NULL,
    "match_score" INTEGER NOT NULL,
    "trigger" "AlertTrigger" NOT NULL,
    "status" "PropertyAlertStatus" NOT NULL DEFAULT 'SCHEDULED',
    "skip_reason" TEXT,
    "error_reason" TEXT,
    "scheduled_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "read_at" TIMESTAMP(3),
    "replied_at" TIMESTAMP(3),
    "template_name" TEXT,
    "message_external_id" TEXT,
    "lead_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "property_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "social_posts_property_id_idx" ON "social_posts"("property_id");

-- CreateIndex
CREATE INDEX "social_posts_keywords_idx" ON "social_posts" USING GIN ("keywords");

-- CreateIndex
CREATE UNIQUE INDEX "social_posts_platform_external_post_id_key" ON "social_posts"("platform", "external_post_id");

-- CreateIndex
CREATE INDEX "property_keywords_keyword_idx" ON "property_keywords"("keyword");

-- CreateIndex
CREATE UNIQUE INDEX "property_keywords_property_id_keyword_key" ON "property_keywords"("property_id", "keyword");

-- CreateIndex
CREATE INDEX "social_comments_social_post_id_idx" ON "social_comments"("social_post_id");

-- CreateIndex
CREATE INDEX "social_comments_status_created_at_idx" ON "social_comments"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "social_comments_platform_external_comment_id_key" ON "social_comments"("platform", "external_comment_id");

-- CreateIndex
CREATE INDEX "contact_identities_client_id_idx" ON "contact_identities"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "contact_identities_kind_external_id_key" ON "contact_identities"("kind", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "leads_ref_code_key" ON "leads"("ref_code");

-- CreateIndex
CREATE INDEX "leads_stage_last_message_at_idx" ON "leads"("stage", "last_message_at");

-- CreateIndex
CREATE INDEX "leads_assigned_user_id_idx" ON "leads"("assigned_user_id");

-- CreateIndex
CREATE INDEX "leads_identity_id_idx" ON "leads"("identity_id");

-- CreateIndex
CREATE INDEX "leads_client_id_idx" ON "leads"("client_id");

-- CreateIndex
CREATE INDEX "lead_events_lead_id_created_at_idx" ON "lead_events"("lead_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_chatwoot_conversation_id_key" ON "conversations"("chatwoot_conversation_id");

-- CreateIndex
CREATE INDEX "conversations_lead_id_idx" ON "conversations"("lead_id");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_channel_external_thread_id_key" ON "conversations"("channel", "external_thread_id");

-- CreateIndex
CREATE UNIQUE INDEX "messages_external_id_key" ON "messages"("external_id");

-- CreateIndex
CREATE INDEX "messages_conversation_id_sent_at_idx" ON "messages"("conversation_id", "sent_at");

-- CreateIndex
CREATE UNIQUE INDEX "appointments_google_event_id_key" ON "appointments"("google_event_id");

-- CreateIndex
CREATE INDEX "appointments_status_starts_at_idx" ON "appointments"("status", "starts_at");

-- CreateIndex
CREATE INDEX "integration_events_status_received_at_idx" ON "integration_events"("status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "integration_events_source_event_id_key" ON "integration_events"("source", "event_id");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_lines_code_key" ON "whatsapp_lines"("code");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_lines_evolution_instance_key" ON "whatsapp_lines"("evolution_instance");

-- CreateIndex
CREATE INDEX "company_faq_topic_is_active_idx" ON "company_faq"("topic", "is_active");

-- CreateIndex
CREATE INDEX "ai_reply_audit_validation_created_at_idx" ON "ai_reply_audit"("validation", "created_at");

-- CreateIndex
CREATE INDEX "property_alert_batches_property_id_created_at_idx" ON "property_alert_batches"("property_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "property_alerts_message_external_id_key" ON "property_alerts"("message_external_id");

-- CreateIndex
CREATE INDEX "property_alerts_status_scheduled_at_idx" ON "property_alerts"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "property_alerts_batch_id_idx" ON "property_alerts"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "property_alerts_property_id_client_id_key" ON "property_alerts"("property_id", "client_id");

-- AddForeignKey
ALTER TABLE "social_posts" ADD CONSTRAINT "social_posts_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_keywords" ADD CONSTRAINT "property_keywords_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_comments" ADD CONSTRAINT "social_comments_social_post_id_fkey" FOREIGN KEY ("social_post_id") REFERENCES "social_posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_comments" ADD CONSTRAINT "social_comments_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_comments" ADD CONSTRAINT "social_comments_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_identities" ADD CONSTRAINT "contact_identities_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_identity_id_fkey" FOREIGN KEY ("identity_id") REFERENCES "contact_identities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_social_post_id_fkey" FOREIGN KEY ("social_post_id") REFERENCES "social_posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_assigned_user_id_fkey" FOREIGN KEY ("assigned_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_events" ADD CONSTRAINT "lead_events_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_lines" ADD CONSTRAINT "whatsapp_lines_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_alert_batches" ADD CONSTRAINT "property_alert_batches_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_alert_batches" ADD CONSTRAINT "property_alert_batches_sent_by_id_fkey" FOREIGN KEY ("sent_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_alerts" ADD CONSTRAINT "property_alerts_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_alerts" ADD CONSTRAINT "property_alerts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_alerts" ADD CONSTRAINT "property_alerts_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "property_alert_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_alerts" ADD CONSTRAINT "property_alerts_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Datos iniciales ----------------------------------------------------------------------------

-- Configuración funcional por defecto (fila única). Horarios: 1 = lunes … 7 = domingo, hora de Ecuador.
INSERT INTO "lead_capture_settings" (
  "id", "visit_hours", "alerts_send_hours", "public_reply_variants", "tiktok_reply_variants", "updated_at"
)
SELECT
  gen_random_uuid(),
  '{"1":[["09:00","17:00"]],"2":[["09:00","17:00"]],"3":[["09:00","17:00"]],"4":[["09:00","17:00"]],"5":[["09:00","17:00"]],"6":[["09:00","13:00"]]}'::jsonb,
  '{"1":[["09:00","19:00"]],"2":[["09:00","19:00"]],"3":[["09:00","19:00"]],"4":[["09:00","19:00"]],"5":[["09:00","19:00"]],"6":[["09:00","14:00"]]}'::jsonb,
  ARRAY[
    '¡Gracias por tu interés! Te escribimos por mensaje privado.',
    '¡Hola! Revisa tu bandeja, te enviamos la información.',
    'Te acabamos de enviar los detalles por interno.'
  ],
  ARRAY[
    '¡Hola, {usuario}! Te pasamos toda la información por WhatsApp: escríbenos al link del perfil con el código {ref_code}.',
    'Gracias por comentar. Escríbenos al WhatsApp del perfil con el código {ref_code} y te contamos todo.'
  ],
  CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "lead_capture_settings");

-- Las 3 líneas de WhatsApp. Números, dueño y bandejas se completan desde Configuración → Integraciones.
INSERT INTO "whatsapp_lines" ("id", "code", "provider", "evolution_instance", "display_name", "reply_via", "updated_at")
VALUES
  (gen_random_uuid(), 'ADMIN',   'EVOLUTION', 'admin',  'WhatsApp Admin (Polo)', 'EVOLUTION',    CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'EMPRESA', 'CLOUD_API', NULL,     'WhatsApp Empresa',      'CHATWOOT_BOT', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ASESOR',  'EVOLUTION', 'asesor', 'WhatsApp Asesor',       'EVOLUTION',    CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
