import { createHash, randomBytes } from "node:crypto";
import { AuthActionPurpose, type Prisma } from "@prisma/client";

export const actionTokenStateFields = { consumedAt: true, revokedAt: true, expiresAt: true } as const;

export function actionTokenState(
  token: { consumedAt: Date | null; revokedAt: Date | null; expiresAt: Date } | null,
  now: Date,
) {
  if (!token) return "invalid";
  if (token.consumedAt) return "used";
  if (token.revokedAt) return "invalid";
  if (token.expiresAt <= now) return "expired";
  return "valid";
}

export function actionTokenDigest(purpose: AuthActionPurpose, token: string) {
  return createHash("sha256").update(purpose).update(":").update(token).digest("hex");
}

export function createActionToken(purpose: AuthActionPurpose) {
  const token = randomBytes(32).toString("base64url");
  return { token, digest: actionTokenDigest(purpose, token) };
}

export function revokePasswordResetTokens(transaction: Prisma.TransactionClient, userId: number, exceptId?: string) {
  const now = new Date();
  return transaction.authActionToken.updateMany({
    where: {
      userId, purpose: AuthActionPurpose.PASSWORD_RESET, consumedAt: null, revokedAt: null,
      expiresAt: { gt: now },
      id: exceptId === undefined ? undefined : { not: exceptId },
    },
    data: { revokedAt: now },
  });
}
