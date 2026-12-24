-- Las respuestas del asistente y las del asesor desde Chatwoot en el WhatsApp del asesor no guardaban la primera
-- respuesta: esos leads salían "sin atender" aunque ya se les había contestado.
UPDATE "leads" l
SET "first_response_at" = r.first_out
FROM (
  SELECT c."lead_id", min(m."sent_at") AS first_out
  FROM "messages" m
  JOIN "conversations" c ON c."id" = m."conversation_id"
  JOIN "leads" x ON x."id" = c."lead_id"
  WHERE m."direction" = 'OUT' AND m."sent_at" >= x."first_contact_at"
  GROUP BY c."lead_id"
) r
WHERE l."id" = r."lead_id" AND l."first_response_at" IS NULL;
