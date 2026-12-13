import { AuthActionPurpose, Prisma, UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import { queueEmail } from "../config/email.js";
import type { ResetPasswordInput } from "../validators/authValidator.js";
import { actionTokenDigest, actionTokenState, actionTokenStateFields, createActionToken } from "./authActionToken.js";
import { findRegisteredEmail, hashPassword } from "./authService.js";
import { lockSessionUser } from "./authSessionService.js";
import { replacePasswordAndRevokeSessions } from "./userService.js";

const purpose = AuthActionPurpose.PASSWORD_RESET;
const tokenLifetimeMs = 15 * 60_000;
const sendWindowMs = 60 * 60_000;
const resendDelayMs = 60_000;
const maxSends = 3;
const tokenFields = { id: true, userId: true, email: true, ...actionTokenStateFields } as const;

async function eligiblePasswordAccount(transaction: Prisma.TransactionClient, userId: number, email: string) {
  const user = await transaction.user.findUnique({
    where: { id: userId, status: UserStatus.ACTIVE, emailVerifiedAt: { not: null } },
    select: { email: true, passwordHash: true },
  });
  if (!user?.passwordHash || user.email.toLowerCase() !== email) return null;
  return { email: user.email, passwordHash: user.passwordHash };
}

export async function requestPasswordReset(email: string) {
  const { token, digest } = createActionToken(purpose);
  const delivery = await prisma.$transaction(async (transaction) => {
    const registered = await findRegisteredEmail(email, transaction);
    if (registered) await lockSessionUser(transaction, registered.id);

    const now = Date.now();
    const recent = await transaction.authActionToken.findMany({
      where: { purpose, email, createdAt: { gt: new Date(now - sendWindowMs) } },
      orderBy: { createdAt: "desc" }, take: maxSends, select: { createdAt: true },
    });
    const user = registered && await eligiblePasswordAccount(transaction, registered.id, email);
    if (!registered || !user || recent.length >= maxSends) return null;
    if (recent[0] && now - recent[0].createdAt.getTime() < resendDelayMs) return null;

    const action = await transaction.authActionToken.create({
      data: {
        purpose, email, digest, userId: registered.id,
        createdAt: new Date(now), expiresAt: new Date(now + tokenLifetimeMs),
      },
      select: { id: true },
    });
    return { id: action.id, recipient: user.email };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });

  if (delivery) {
    queueEmail({ to: delivery.recipient, eventId: delivery.id, template: { kind: "reset-password", token } });
  }
}

export async function resetPassword(input: ResetPasswordInput) {
  const where = { digest: actionTokenDigest(purpose, input.token), purpose };
  const token = await prisma.authActionToken.findUnique({ where, select: tokenFields });
  if (!token || token.userId === null) return "invalid";
  const initialState = actionTokenState(token, new Date());
  if (initialState !== "valid") return initialState;

  const userId = token.userId;
  const passwordHash = await hashPassword(input.newPassword);
  const result = await prisma.$transaction(async (transaction) => {
    await lockSessionUser(transaction, userId);
    const current = await transaction.authActionToken.findUnique({ where, select: tokenFields });
    if (!current || current.userId !== userId) return { outcome: "invalid" } as const;
    const now = new Date();
    const state = actionTokenState(current, now);
    if (state !== "valid") return { outcome: state } as const;

    const user = await eligiblePasswordAccount(transaction, userId, current.email);
    if (!user) return { outcome: "invalid" } as const;
    const changed = await replacePasswordAndRevokeSessions(transaction, userId, user.passwordHash, passwordHash, current.id);
    if (!changed) return { outcome: "invalid" } as const;
    await transaction.authActionToken.update({ where: { id: current.id }, data: { consumedAt: now } });
    return { outcome: "reset", recipient: user.email, eventId: current.id } as const;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });

  if (result.outcome === "reset") {
    queueEmail({ to: result.recipient, eventId: result.eventId, template: { kind: "password-reset-complete" } });
  }
  return result.outcome;
}
