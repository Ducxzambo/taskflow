BEGIN;

CREATE TYPE "ProjectStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'ARCHIVED');

ALTER TABLE "projects"
    ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "description" TEXT,
    ADD COLUMN "status" "ProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "project_members"
    ADD COLUMN "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "tasks"
    ADD COLUMN "assigneeId" INTEGER;

-- Keep existing memberships and ensure each existing owner is also a member.
INSERT INTO "project_members" ("projectId", "userId")
SELECT project."id", project."ownerId"
FROM "projects" AS project
WHERE NOT EXISTS (
    SELECT 1
    FROM "project_members" AS member
    WHERE member."projectId" = project."id" AND member."userId" = project."ownerId"
)
ON CONFLICT ("projectId", "userId") DO NOTHING;

CREATE INDEX "projects_ownerId_idx" ON "projects"("ownerId");
CREATE INDEX "project_members_userId_idx" ON "project_members"("userId");
CREATE INDEX "tasks_assigneeId_idx" ON "tasks"("assigneeId");

ALTER TABLE "project_members"
    DROP CONSTRAINT "project_members_projectId_fkey",
    ADD CONSTRAINT "project_members_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tasks"
    DROP CONSTRAINT "tasks_projectId_fkey",
    ADD CONSTRAINT "tasks_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "tasks_assigneeId_fkey"
    FOREIGN KEY ("assigneeId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
