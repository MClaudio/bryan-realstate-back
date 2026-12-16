-- Auditor IA de las respuestas del agente: guardar qué escribió el agente, qué se envió y qué decidió el auditor.
ALTER TABLE "ai_reply_audit"
  ADD COLUMN "original_reply" TEXT,
  ADD COLUMN "final_reply" TEXT,
  ADD COLUMN "auditor" JSONB;
