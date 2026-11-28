-- Phase 3: Preserve client retry idempotency at the database boundary.
ALTER TABLE "TaskExecution" ADD COLUMN "idempotencyKey" TEXT;

-- Preserve one auditable execution record per run.
ALTER TABLE "TaskExecution" ADD COLUMN "input" TEXT;
ALTER TABLE "TaskExecution" ADD COLUMN "result" TEXT;
ALTER TABLE "TaskExecution" ADD COLUMN "durationMs" INTEGER;
ALTER TABLE "TaskExecution" ADD COLUMN "inputTokens" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TaskExecution" ADD COLUMN "outputTokens" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TaskExecution" ADD COLUMN "estimatedCost" DECIMAL(18,8);

CREATE UNIQUE INDEX "TaskExecution_taskId_idempotencyKey_key"
ON "TaskExecution"("taskId", "idempotencyKey");
