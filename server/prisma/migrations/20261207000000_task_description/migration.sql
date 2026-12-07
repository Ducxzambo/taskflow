BEGIN;

-- Preserve descriptions if the previous additive Task schema proposal was applied.
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "description" TEXT;

COMMIT;
