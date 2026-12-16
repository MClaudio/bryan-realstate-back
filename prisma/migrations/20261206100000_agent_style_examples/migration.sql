-- Mensajes de ejemplo del equipo para el estilo del agente IA de clientes (Configuración → Agente IA).
ALTER TABLE "lead_capture_settings"
  ADD COLUMN "style_examples" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- De los "Mensajes guía" solo se usa el de respaldo (no_data): se quitan los que el agente nunca leyó.
UPDATE "lead_capture_settings"
SET "guide_messages" = CASE
      WHEN "guide_messages" ? 'no_data' THEN jsonb_build_object('no_data', "guide_messages"->'no_data')
      ELSE NULL
    END
WHERE "guide_messages" IS NOT NULL;
