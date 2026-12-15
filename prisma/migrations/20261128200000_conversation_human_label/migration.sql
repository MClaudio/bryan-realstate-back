-- La etiqueta "humano" de Chatwoot pausa al bot cuando aparece, no mientras esté puesta.
ALTER TABLE "conversations" ADD COLUMN "human_label" BOOLEAN NOT NULL DEFAULT false;

-- Las conversaciones pausadas hoy suelen tener la etiqueta puesta: se marcan como "ya vista" para que,
-- al reactivarlas desde la plataforma, no se vuelvan a pausar. El valor se corrige solo con el siguiente
-- evento de Chatwoot (cada mensaje o cambio guarda si la etiqueta está o no).
UPDATE "conversations" SET "human_label" = true WHERE "bot_paused" = true AND "chatwoot_conversation_id" IS NOT NULL;
