BEGIN;

-- Historical creation timestamps are unknown. Preserve them as null.
ALTER TABLE "tasks" ADD COLUMN "createdAt" TIMESTAMP(3);
ALTER TABLE "tasks" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP;

COMMIT;
