-- Claves y tokens de terceros guardados CIFRADOS en el backend (Google, Meta, TikTok, WhatsApp Cloud).
-- Reemplaza la decisión anterior de guardarlos solo en credenciales de n8n.

ALTER TYPE "IntegrationSource" ADD VALUE IF NOT EXISTS 'GOOGLE';
ALTER TYPE "IntegrationSource" ADD VALUE IF NOT EXISTS 'WHATSAPP';
ALTER TYPE "IntegrationSource" ADD VALUE IF NOT EXISTS 'INSTAGRAM';

CREATE TYPE "CredentialProvider" AS ENUM ('META', 'TIKTOK', 'WHATSAPP', 'GOOGLE');
CREATE TYPE "CredentialStatus" AS ENUM ('NOT_CONFIGURED', 'CONNECTED', 'EXPIRING', 'NEEDS_REAUTH', 'ERROR');

CREATE TABLE "integration_credentials" (
    "id" UUID NOT NULL,
    "provider" "CredentialProvider" NOT NULL,
    "config" JSONB,
    "secrets" TEXT,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "user_token" TEXT,
    "access_expires_at" TIMESTAMP(3),
    "refresh_expires_at" TIMESTAMP(3),
    "user_expires_at" TIMESTAMP(3),
    "status" "CredentialStatus" NOT NULL DEFAULT 'NOT_CONFIGURED',
    "last_refresh_at" TIMESTAMP(3),
    "last_checked_at" TIMESTAMP(3),
    "last_error" TEXT,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "integration_credentials_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "integration_credentials_provider_key" ON "integration_credentials"("provider");
