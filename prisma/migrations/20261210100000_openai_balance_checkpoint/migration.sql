-- CreateTable
CREATE TABLE "openai_balance_checkpoints" (
    "id" UUID NOT NULL,
    "balance_usd" DECIMAL(12,2) NOT NULL,
    "day_baseline_usd" DECIMAL(18,8) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by_id" UUID,
    "last_spent_usd" DECIMAL(18,8),
    "last_synced_at" TIMESTAMP(3),

    CONSTRAINT "openai_balance_checkpoints_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "openai_balance_checkpoints_recorded_at_idx" ON "openai_balance_checkpoints"("recorded_at");
