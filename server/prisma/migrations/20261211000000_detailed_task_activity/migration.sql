ALTER TABLE "task_activities" ADD COLUMN "eventType" TEXT;
ALTER TABLE "task_activities" ADD COLUMN "actorSnapshot" JSONB;
ALTER TABLE "task_activities" ADD COLUMN "details" JSONB;
CREATE INDEX "task_activities_taskId_createdAt_id_idx" ON "task_activities"("taskId", "createdAt", "id");
