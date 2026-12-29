-- % máximo del avalúo que financia cada institución (Configuración → Créditos). Vacío = no se menciona.
ALTER TABLE "credit_institutions" ADD COLUMN IF NOT EXISTS "financing_percent" DECIMAL(5,2);

-- Día en que el cliente aceptó que se le vuelva a escribir.
ALTER TABLE "leads" ADD COLUMN IF NOT EXISTS "agreed_followup_at" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "leads_agreed_followup_at_idx" ON "leads"("agreed_followup_at");

-- Requisitos del crédito; después se editan en Configuración → Información para el agente.
INSERT INTO "company_faq" ("id", "topic", "question", "answer", "sort_order", "updated_at")
SELECT gen_random_uuid(), v.topic, v.question, v.answer, v.sort_order, CURRENT_TIMESTAMP
FROM (VALUES
  ('pagos', 'Requisitos del crédito si vive en Estados Unidos',
   'Estos son los documentos que necesitamos para iniciar el proceso:
- Licencia de conducir o ITIN
- Documento OSHA, como respaldo de que está activo en Estados Unidos (no es una identificación)
- Certificado de trabajo que indique cuánto gana y el tiempo en la empresa
- Declaraciones de impuestos (taxes) hasta el último año
- Movimientos bancarios de los últimos 6 meses
- Si le pagan con cheques, las colillas de los últimos 3 meses
Puede enviarnos fotografías claras, archivos o documentos escaneados por este mismo chat. Nosotros le ayudamos con todo el proceso.', 8),
  ('pagos', 'Requisitos del crédito si vive en Ecuador',
   'Estos son los documentos que necesitamos para iniciar el proceso:
- Copias de las cédulas de las personas que solicitan el crédito
- Movimientos bancarios de los últimos 6 meses
- Declaraciones del SRI
- Si tiene negocio, el RUC y las facturas de compras
- Si trabaja en relación de dependencia, una copia de su contrato de trabajo
Nosotros le ayudamos durante todo el proceso.', 9)
) AS v(topic, question, answer, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM "company_faq" f WHERE f."question" = v.question);
