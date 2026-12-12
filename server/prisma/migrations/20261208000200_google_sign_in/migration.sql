ALTER TABLE "users" ADD COLUMN "googleSubject" TEXT,
  ALTER COLUMN "passwordHash" DROP NOT NULL;

CREATE UNIQUE INDEX "users_googleSubject_key" ON "users"("googleSubject");
