-- Instituciones de crédito que el agente IA puede nombrar (Configuración → Créditos). Empieza vacía.
CREATE TABLE "credit_institutions" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "interest_rate" DECIMAL(5,2),
  "conditions" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "updated_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "credit_institutions_pkey" PRIMARY KEY ("id")
);

-- La respuesta fija deja de nombrar a una institución. Si alguien ya la editó, no se toca.
UPDATE "company_faq"
SET "answer" = 'Podemos orientarle y acompañarle en todo el proceso para acceder a un crédito hipotecario. Las condiciones y la aprobación dependen de cada institución.',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "question" = '¿Hay opción de crédito hipotecario?'
  AND "answer" = 'Podemos orientar para acceder a un crédito hipotecario mediante la Cooperativa JEP, según las condiciones y tasas de interés vigentes en ese momento. La aprobación depende de la cooperativa.';
