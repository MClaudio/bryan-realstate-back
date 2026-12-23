-- El asistente ya no se pausa solo (1.27.0). Solo datos: no cambia tablas ni envía mensajes.

-- 1) WhatsApp de ventas: la etiqueta "humano" que ya esté puesta en Chatwoot no cuenta como nueva. Donde no la
--    haya, el siguiente evento de Chatwoot lo corrige a false y, si después la ponen, pausa con normalidad.
UPDATE "conversations"
SET "human_label" = true
WHERE "line_code" IN ('ASESOR', 'ADMIN')
  AND "chatwoot_conversation_id" IS NOT NULL
  AND "human_label" = false;

-- 2) Leads que pausó un traspaso del asistente. Siguen pausados los que pausó el equipo ("Pausar asistente") y los
--    que un asesor ya está atendiendo (escribió después del último traspaso).
WITH "last_event" AS (
  SELECT DISTINCT ON ("lead_id") "lead_id", "type", "created_at"
  FROM "lead_events"
  WHERE "type" IN ('traspaso', 'bot_pausado', 'bot_reactivado')
  ORDER BY "lead_id", "created_at" DESC
)
UPDATE "leads" AS l
SET "bot_paused" = false
FROM "last_event" AS e
WHERE l."bot_paused" = true
  AND e."lead_id" = l."id"
  AND e."type" = 'traspaso'
  AND NOT EXISTS (
    SELECT 1
    FROM "messages" AS m
    JOIN "conversations" AS c ON c."id" = m."conversation_id"
    WHERE c."lead_id" = l."id"
      AND m."sender_type" = 'AGENT'
      AND m."sent_at" > e."created_at"
  );

-- 3) Conversaciones pausadas por un traspaso o por la etiqueta: sin ningún mensaje de un asesor desde la última
--    reactivación y con el lead activo.
UPDATE "conversations" AS c
SET "bot_paused" = false
WHERE c."bot_paused" = true
  AND NOT EXISTS (
    SELECT 1 FROM "leads" AS l WHERE l."id" = c."lead_id" AND l."bot_paused" = true
  )
  AND NOT EXISTS (
    SELECT 1
    FROM "messages" AS m
    WHERE m."conversation_id" = c."id"
      AND m."sender_type" = 'AGENT'
      AND m."sent_at" > COALESCE(
        (
          SELECT MAX(e."created_at")
          FROM "lead_events" AS e
          WHERE e."lead_id" = c."lead_id" AND e."type" = 'bot_reactivado'
        ),
        '-infinity'::timestamp
      )
  );
