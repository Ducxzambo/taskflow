import { AuthActionPurpose, Prisma, Role, UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import { queueEmail } from "../config/email.js";
import type { VerifyEmailInput } from "../validators/authValidator.js";
import { actionTokenDigest, actionTokenState, actionTokenStateFields, createActionToken } from "./authActionToken.js";
import { findRegisteredEmail, hashPassword } from "./authService.js";

const purpose = AuthActionPurpose.EMAIL_VERIFICATION;
const tokenLifetimeMs = 30 * 60_000;
const sendWindowMs = 60 * 60_000;
const resendDelayMs = 60_000;
const maxSends = 3;

function lockRegistrationEmail(transaction: Prisma.TransactionClient, email: string) {
  return transaction.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${"taskflow:registration:" + email}, 0))`;
}

export async function requestEmailVerification(email: string, resend: boolean) {
  const { token, digest } = createActionToken(purpose);
  const delivery = await prisma.$transaction(async (transaction) => {
    await lockRegistrationEmail(transaction, email);
    const now = Date.now();
    const existingUser = await findRegisteredEmail(email, transaction);
    const attempts = await transaction.authActionToken.findMany({
      where: { purpose, email, userId: null },
      orderBy: { createdAt: "desc" }, select: { createdAt: true }, take: maxSends,
    });
    const recentCount = attempts.filter(({ createdAt }) => createdAt.getTime() > now - sendWindowMs).length;
    if (existingUser || recentCount >= maxSends || (resend && attempts.length === 0)) return null;
    if (attempts[0] && now - attempts[0].createdAt.getTime() < resendDelayMs) return null;
    return transaction.authActionToken.create({
      data: { purpose, email, digest, createdAt: new Date(now), expiresAt: new Date(now + tokenLifetimeMs) },
      select: { id: true },
    });
  });
  if (delivery) {
    queueEmail({ eventId: delivery.id, to: email, template: { kind: "verify-email", token } });
  }
}

const tokenFields = { id: true, email: true, ...actionTokenStateFields } as const;

export async function verifyRegistration(input: VerifyEmailInput) {
  const where = { digest: actionTokenDigest(purpose, input.token), purpose, userId: null };
  const token = await prisma.authActionToken.findUnique({ where, select: tokenFields });
  if (!token) return "invalid";
  const initialState = actionTokenState(token, new Date());
  if (initialState !== "valid") return initialState;

  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.$transaction(async (transaction) => {
      await lockRegistrationEmail(transaction, token.email);
      const current = await transaction.authActionToken.findUnique({ where, select: tokenFields });
      const now = new Date();
      const state = actionTokenState(current, now);
      if (state !== "valid") return state;
      if (await findRegisteredEmail(token.email, transaction)) return "invalid";

      await transaction.user.create({
        data: {
          fullName: input.fullName, email: token.email, passwordHash, emailVerifiedAt: now,
          role: Role.USER, status: UserStatus.ACTIVE,
        },
        select: { id: true },
      });
      await transaction.authActionToken.update({ where: { id: token.id }, data: { consumedAt: now } });
      await transaction.authActionToken.updateMany({
        where: { purpose, email: token.email, userId: null, consumedAt: null, revokedAt: null },
        data: { revokedAt: now },
      });
      return "verified";
    });
  } catch (error) {
    // Google registration may have created the account during confirmation.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "invalid";
    throw error;
  }
}
