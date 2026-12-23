-- Guion del cliente (Ulloa Real Estate): datos de oficina, estilo e información de la empresa editable.
ALTER TABLE "lead_capture_settings"
  ADD COLUMN IF NOT EXISTS "office_address" TEXT,
  ADD COLUMN IF NOT EXISTS "office_maps_url" TEXT,
  ADD COLUMN IF NOT EXISTS "office_hours" TEXT,
  ADD COLUMN IF NOT EXISTS "contact_phone" TEXT;

-- Valores iniciales entregados por el cliente; después se editan en Configuración → Información para el agente.
UPDATE "lead_capture_settings" SET
  "office_address" = COALESCE("office_address", 'Gualaceo, Azuay, en las calles 3 de Noviembre y Antonio Vera'),
  "office_maps_url" = COALESCE("office_maps_url", 'https://maps.app.goo.gl/zSJzX3Hcs5ApvMFL9'),
  "office_hours" = COALESCE("office_hours", 'de 8:30 de la mañana a 5:30 de la tarde'),
  "contact_phone" = COALESCE("contact_phone", '0984855544'),
  "max_emojis_per_message" = 2,
  "use_tu_default" = false;

INSERT INTO "company_faq" ("id", "topic", "question", "answer", "sort_order", "updated_at")
SELECT gen_random_uuid(), v.topic, v.question, v.answer, v.sort_order, CURRENT_TIMESTAMP
FROM (VALUES
  ('otros', '¿Cómo trabajan para vender una propiedad? ¿Cuál es la comisión?',
   'Trabajamos con una comisión del 3% sobre el valor final de venta. No exigimos exclusividad, pero sí establecemos un acuerdo de comisión.', 1),
  ('otros', '¿Qué publicidad y marketing hacen?',
   'Publicidad profesional en Facebook, Instagram y TikTok, atención de clientes por WhatsApp y producción de videos con drones y estabilizadores. Nuestro perfil supera las 500 mil visualizaciones.', 2),
  ('proceso_compra', '¿Qué gestión hacen en la compraventa?',
   'Revisión de documentación, gestión de trámites de compraventa, acompañamiento durante el proceso y apoyo a compradores con la gestión de créditos hipotecarios.', 3),
  ('proceso_compra', '¿Atienden a ecuatorianos que viven en Estados Unidos?',
   'Sí, damos atención especial a ecuatorianos residentes en Estados Unidos y gestionamos poderes desde Estados Unidos hacia Ecuador. El trámite del poder puede tomar unos 5 días, según la localidad y el procedimiento.', 4),
  ('pagos', '¿Hay opción de crédito hipotecario?',
   'Podemos orientar para acceder a un crédito hipotecario mediante la Cooperativa JEP, según las condiciones y tasas de interés vigentes en ese momento. La aprobación depende de la cooperativa.', 5),
  ('proceso_compra', 'Propiedad con pagos al día y catastro en actualización',
   'Solo si la ficha de la propiedad lo dice: cuenta con todos los pagos, se está actualizando el catastro para la venta y el proceso se puede demorar unos 10 días. No impide negociar con crédito hipotecario, porque es un proceso netamente municipal.', 6),
  ('otros', '¿Qué lugares hay para conocer en Gualaceo?',
   'Gualaceo tiene lugares muy bonitos para conocer. Recomendamos visitar los mercados tradicionales y las orillas del río, donde se disfruta de un ambiente agradable.', 7)
) AS v(topic, question, answer, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM "company_faq" f WHERE f."question" = v.question);
