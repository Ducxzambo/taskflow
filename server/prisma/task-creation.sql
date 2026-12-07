-- Additive Task schema proposal for Member 2 migration coordination.
-- Apply to the existing mapped TaskFlow schema after review.
BEGIN;
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "assigneeId" INTEGER;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'tasks'::regclass AND conname = 'tasks_assigneeId_fkey') THEN
    ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assigneeId_fkey"
      FOREIGN KEY ("assigneeId") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "tasks_assigneeId_idx" ON "tasks"("assigneeId");
COMMIT;
