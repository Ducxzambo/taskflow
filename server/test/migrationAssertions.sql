DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "users" WHERE "id" = 1 AND "fullName" = 'Owner' AND "email" = 'owner@example.test'
    AND "role" = 'USER' AND "status" = 'ACTIVE' AND "phoneNumber" IS NULL AND "jobTitle" IS NULL AND "bio" IS NULL) THEN
    RAISE EXCEPTION 'Profile migration changed a legacy account';
  END IF;
  IF (SELECT count(*) FROM "auth_sessions") <> 0 THEN
    RAISE EXCEPTION 'Migration created sessions for existing accounts';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "users" WHERE "id" = 1 AND "passwordHash" = 'fixture' AND "googleSubject" IS NULL) THEN
    RAISE EXCEPTION 'Google sign-in migration changed a legacy password account';
  END IF;
  IF EXISTS (SELECT 1 FROM "users" WHERE "emailVerifiedAt" IS NOT NULL)
    OR EXISTS (SELECT 1 FROM "auth_action_tokens") THEN
    RAISE EXCEPTION 'Verification migration enrolled legacy accounts';
  END IF;
  INSERT INTO "auth_action_tokens" ("id", "digest", "purpose", "email", "expiresAt")
  VALUES ('c1d8e1a8-68ed-44b9-85c8-45234462f8c1', repeat('1', 64), 'EMAIL_VERIFICATION',
    'pending@example.test', CURRENT_TIMESTAMP + INTERVAL '30 minutes');
  BEGIN
    INSERT INTO "auth_action_tokens" ("id", "digest", "purpose", "email", "expiresAt")
    VALUES ('c1d8e1a8-68ed-44b9-85c8-45234462f8c2', repeat('2', 64), 'PASSWORD_RESET',
      'pending@example.test', CURRENT_TIMESTAMP + INTERVAL '30 minutes');
    RAISE EXCEPTION 'Password reset was allowed without an account';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO "auth_action_tokens" ("id", "digest", "purpose", "email", "expiresAt")
    VALUES ('c1d8e1a8-68ed-44b9-85c8-45234462f8c3', repeat('1', 64), 'EMAIL_VERIFICATION',
      'other@example.test', CURRENT_TIMESTAMP + INTERVAL '30 minutes');
    RAISE EXCEPTION 'Duplicate verification digest was allowed';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO "auth_sessions" ("id", "userId", "expiresAt")
    VALUES ('c1d8e1a8-68ed-44b9-85c8-45234462f8c1', 999, CURRENT_TIMESTAMP + INTERVAL '1 hour');
    RAISE EXCEPTION 'Session foreign key accepted an unknown user';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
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
