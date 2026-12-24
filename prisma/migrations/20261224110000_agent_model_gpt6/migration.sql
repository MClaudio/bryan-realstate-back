-- Agente de clientes y auditor: gpt-6.1-terra. Importar antes el flujo BRE-31 (nodo de OpenAI 1.3 con Responses API):
-- con el flujo anterior, GPT-6 rechaza las herramientas y el agente no responde.
ALTER TABLE "lead_capture_settings" ALTER COLUMN "ai_model" SET DEFAULT 'gpt-6.1-terra';

-- Solo si sigue el valor anterior por defecto: respeta un modelo elegido a mano en Configuración → Agente IA.
UPDATE "lead_capture_settings" SET "ai_model" = 'gpt-6.1-terra' WHERE "ai_model" = 'gpt-5.4-mini';
