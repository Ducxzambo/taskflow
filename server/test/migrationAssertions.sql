DO $$
BEGIN
  IF (SELECT count(*) FROM "tasks") <> 2 THEN
    RAISE EXCEPTION 'Migration lost existing tasks';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "tasks" WHERE "id" = 1 AND "title" = 'Existing task' AND "assigneeId" IS NULL AND "description" IS NULL) THEN
    RAISE EXCEPTION 'Legacy task fields changed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "project_members" WHERE "projectId" = 1 AND "userId" = 1) THEN
    RAISE EXCEPTION 'Owner membership backfill is missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "project_members" WHERE "projectId" = 1 AND "userId" = 2) THEN
    RAISE EXCEPTION 'Migration lost existing membership';
  END IF;
  BEGIN
    UPDATE "tasks" SET "assigneeId" = 999 WHERE "id" = 1;
    RAISE EXCEPTION 'Assignee foreign key failed to reject an unknown user';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
END $$;

BEGIN;
LOCK TABLE "tasks" IN SHARE ROW EXCLUSIVE MODE;
SELECT "id" FROM "projects" WHERE "id" = 1 FOR UPDATE;
UPDATE "tasks" SET "description" = 'Preserved description', "assigneeId" = 2 WHERE "id" = 1;
COMMIT;

-- Match the existing Member 2 membership-removal transaction.
BEGIN;
UPDATE "tasks" SET "assigneeId" = NULL WHERE "projectId" = 1 AND "assigneeId" = 2;
DELETE FROM "project_members" WHERE "projectId" = 1 AND "userId" = 2;
COMMIT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "tasks" WHERE "id" = 1 AND "assigneeId" IS NULL AND "description" = 'Preserved description') THEN
    RAISE EXCEPTION 'Membership removal lost task content or retained assignment';
  END IF;
END $$;

INSERT INTO "task_attachments" ("taskId", "uploaderId", "filename", "contentType", "size", "data")
VALUES (1, 2, 'legacy.pdf', 'application/pdf', 8, convert_to('%PDF-1.7', 'UTF8'));
DO $$
BEGIN
  BEGIN
    INSERT INTO "task_attachments" ("taskId", "filename", "contentType", "size", "data")
    VALUES (1, 'invalid.pdf', 'application/pdf', 99, convert_to('%PDF-1.7', 'UTF8'));
    RAISE EXCEPTION 'Attachment size constraint failed';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $$;

DELETE FROM "projects" WHERE "id" = 1;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "tasks" WHERE "projectId" = 1) OR EXISTS (SELECT 1 FROM "project_members" WHERE "projectId" = 1) THEN
    RAISE EXCEPTION 'Project cascade failed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "tasks" WHERE "id" = 2 AND "projectId" = 2) THEN
    RAISE EXCEPTION 'Project deletion affected another project';
  END IF;
  IF EXISTS (SELECT 1 FROM "task_attachments" WHERE "taskId" = 1) THEN
    RAISE EXCEPTION 'Attachment cascade failed';
  END IF;
  RAISE NOTICE 'TASKFLOW_MIGRATIONS_PASS';
END $$;
