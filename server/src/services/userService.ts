import bcrypt from "bcrypt";
import { Prisma, UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import { queueEmail } from "../config/email.js";
import type { UpdatePasswordInput, UpdateProfileInput } from "../validators/userValidator.js";
import { findActiveSession, lockSessionUser, revokeUserSessions } from "./authSessionService.js";
import { revokePasswordResetTokens } from "./authActionToken.js";

const SALT_ROUNDS = 12;

const privateProfileFields = {
  id: true, fullName: true, email: true, role: true, status: true,
  phoneNumber: true, jobTitle: true, bio: true, emailVerifiedAt: true,
  passwordHash: true,
} as const;

function ownProfile<T extends { passwordHash: string | null }>({ passwordHash, ...profile }: T) {
  return { ...profile, canChangePassword: passwordHash !== null };
}

export async function getProfile(userId: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId, status: UserStatus.ACTIVE },
    select: privateProfileFields,
  });
  return user ? ownProfile(user) : null;
}

export async function updateProfile(userId: number, input: UpdateProfileInput) {
  const [user] = await prisma.user.updateManyAndReturn({
    where: { id: userId, status: UserStatus.ACTIVE },
    data: input,
    select: privateProfileFields,
  });
  return user ? ownProfile(user) : null;
}

type PasswordUpdateResult = "updated" | "inactive" | "incorrect" | "unchanged" | "conflict" | "password-unavailable";

export async function replacePasswordAndRevokeSessions(
  transaction: Prisma.TransactionClient, userId: number, previousHash: string | null, passwordHash: string,
  consumedResetTokenId?: string,
) {
  const { count } = await transaction.user.updateMany({
    where: { id: userId, status: UserStatus.ACTIVE, passwordHash: previousHash },
    data: { passwordHash },
  });
  if (count === 0) return false;
  await revokeUserSessions(transaction, userId);
  await revokePasswordResetTokens(transaction, userId, consumedResetTokenId);
  return true;
}

export async function updatePassword(userId: number, sessionId: string, input: UpdatePasswordInput): Promise<PasswordUpdateResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId, status: UserStatus.ACTIVE },
    select: { passwordHash: true },
  });
  if (!user) return "inactive";
  if (!user.passwordHash) return "password-unavailable";
  const previousHash = user.passwordHash;

  if (!await bcrypt.compare(input.currentPassword, previousHash)) return "incorrect";
  if (input.currentPassword === input.newPassword) return "unchanged";

  const passwordHash = await bcrypt.hash(input.newPassword, SALT_ROUNDS);
  const result = await prisma.$transaction(async (transaction) => {
    await lockSessionUser(transaction, userId);
    const current = await transaction.user.findUnique({
      where: { id: userId, status: UserStatus.ACTIVE },
      select: { passwordHash: true, email: true, emailVerifiedAt: true },
    });
    if (!current) return "inactive";
    if (current.passwordHash !== previousHash) return "conflict";
    if (!await findActiveSession(userId, sessionId, transaction)) return "inactive";

    const changed = await replacePasswordAndRevokeSessions(transaction, userId, previousHash, passwordHash);
    if (!changed) return "conflict";
    return { recipient: current.emailVerifiedAt ? current.email : undefined };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  if (typeof result === "string") return result;
  if (result.recipient) {
    queueEmail({
      eventId: `password-changed:${sessionId}`, to: result.recipient,
      template: { kind: "password-changed" },
    });
  }
  return "updated";
}
