ALTER TYPE "TaskStatus" ADD VALUE 'IN_REVIEW';
CREATE TYPE "SubmissionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'ACCEPTED', 'CHANGES_REQUESTED', 'SUPERSEDED');
CREATE TABLE "task_submissions" (
  "id" SERIAL PRIMARY KEY,
  "taskId" INTEGER NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "authorId" INTEGER REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "version" INTEGER NOT NULL,
  "body" TEXT NOT NULL DEFAULT '',
  "status" "SubmissionStatus" NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "submittedAt" TIMESTAMP(3),
  "reviewerId" INTEGER REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "invalidatedAt" TIMESTAMP(3),
  CONSTRAINT "task_submissions_version_check" CHECK ("version" > 0)
);
CREATE UNIQUE INDEX "task_submissions_taskId_version_key" ON "task_submissions"("taskId", "version");
CREATE INDEX "task_submissions_taskId_id_idx" ON "task_submissions"("taskId", "id");
CREATE UNIQUE INDEX "task_submissions_one_draft" ON "task_submissions"("taskId", "authorId") WHERE status = 'DRAFT' AND "invalidatedAt" IS NULL;
CREATE UNIQUE INDEX "task_submissions_one_pending" ON "task_submissions"("taskId") WHERE status = 'SUBMITTED';

-- Preserve old bytes until the resumable storage:migrate command verifies each file.
-- This queue is emptied before the API starts; it is not used for new uploads.
CREATE TABLE "_legacy_attachment_blobs" ("storageKey" TEXT PRIMARY KEY, "data" BYTEA NOT NULL);
ALTER TABLE "task_attachments" ADD COLUMN "storageKey" TEXT;
ALTER TABLE "task_attachments" ADD COLUMN "sha256" TEXT;
ALTER TABLE "task_attachments" ADD COLUMN "submissionId" INTEGER REFERENCES "task_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
UPDATE "task_attachments" SET "storageKey" = 'legacy-' || id::text, "sha256" = encode(sha256(data), 'hex');
INSERT INTO "_legacy_attachment_blobs" SELECT "storageKey", "data" FROM "task_attachments";
ALTER TABLE "task_attachments" DROP CONSTRAINT "task_attachments_size_check";
ALTER TABLE "task_attachments" DROP COLUMN "data";
ALTER TABLE "task_attachments" ALTER COLUMN "storageKey" SET NOT NULL;
ALTER TABLE "task_attachments" ALTER COLUMN "sha256" SET NOT NULL;
ALTER TABLE "task_attachments" ADD CONSTRAINT "task_attachments_size_check" CHECK (size > 0 AND size <= 5242880);
CREATE UNIQUE INDEX "task_attachments_storageKey_key" ON "task_attachments"("storageKey");
CREATE TABLE "file_deletion_jobs" ("storageKey" TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE FUNCTION queue_task_attachment_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO file_deletion_jobs ("storageKey") VALUES (OLD."storageKey") ON CONFLICT DO NOTHING;
  RETURN OLD;
END;
$$;
CREATE TRIGGER task_attachment_storage_cleanup AFTER DELETE ON task_attachments FOR EACH ROW EXECUTE FUNCTION queue_task_attachment_deletion();
