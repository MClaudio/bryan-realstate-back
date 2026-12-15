-- Fase 7: las propiedades que ya estaban públicas antes de los avisos no deben disparar
-- el aviso automático al editarlas. Se marcan como "ya publicadas" (solo es una guarda;
-- el historial real de avisos está en property_alert_batches).
UPDATE "properties"
SET "alerts_auto_sent_at" = NOW()
WHERE "is_public" = true AND "deleted_at" IS NULL AND "alerts_auto_sent_at" IS NULL;
