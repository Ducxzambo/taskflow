CREATE TYPE "AuthActionPurpose" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');

ALTER TABLE "users" ADD COLUMN "emailVerifiedAt" TIMESTAMPTZ(3);
CREATE INDEX "users_email_lower_idx" ON "users" (lower("email"));

CREATE TABLE "auth_action_tokens" (
  "id" UUID NOT NULL,
  "digest" CHAR(64) NOT NULL,
  "purpose" "AuthActionPurpose" NOT NULL,
  "email" TEXT NOT NULL,
  "userId" INTEGER,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "consumedAt" TIMESTAMPTZ(3),
  "revokedAt" TIMESTAMPTZ(3),
  CONSTRAINT "auth_action_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "auth_action_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "auth_action_tokens_password_reset_user_check" CHECK ("purpose" <> 'PASSWORD_RESET' OR "userId" IS NOT NULL)
);

CREATE UNIQUE INDEX "auth_action_tokens_digest_key" ON "auth_action_tokens"("digest");
CREATE INDEX "auth_action_tokens_purpose_email_createdAt_idx" ON "auth_action_tokens"("purpose", "email", "createdAt");
CREATE INDEX "auth_action_tokens_userId_purpose_idx" ON "auth_action_tokens"("userId", "purpose");
CREATE INDEX "auth_action_tokens_expiresAt_idx" ON "auth_action_tokens"("expiresAt");
