import { Prisma, UserStatus } from "@prisma/client";
import jwt from "jsonwebtoken";
import { prisma } from "../config/database.js";
import { queueEmail } from "../config/email.js";
import { environment } from "../config/environment.js";

const SESSION_SECONDS = 60 * 60;
const sessionFields = { id: true, createdAt: true, expiresAt: true } as const;

export async function lockSessionUser(transaction: Prisma.TransactionClient, userId: number) {
  await transaction.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
}

async function verifiedSessionRecipient(transaction: Prisma.TransactionClient, userId: number) {
  const user = await transaction.user.findUnique({
    where: { id: userId, status: UserStatus.ACTIVE, emailVerifiedAt: { not: null } },
    select: { email: true },
  });
  return user?.email;
}

// The caller supplies the local user ID after verifying its authentication method.
export async function issueAuthSession(userId: number, verifiedPasswordHash?: string) {
  const issued = await prisma.$transaction(async (transaction) => {
    await lockSessionUser(transaction, userId);
    const account = await transaction.user.findUnique({
      where: { id: userId, status: UserStatus.ACTIVE, passwordHash: verifiedPasswordHash },
      select: { id: true, fullName: true, email: true, role: true, status: true, emailVerifiedAt: true },
    });
    if (!account) return null;

    const { emailVerifiedAt, ...user } = account;
    const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
    const expiresAt = new Date(exp * 1000);
    const session = await transaction.authSession.create({
      data: { userId, expiresAt },
      select: { id: true },
    });
    const token = jwt.sign({ sid: session.id, exp }, environment.JWT_SECRET, {
      algorithm: "HS256",
      subject: String(userId),
    });
    return { session: { token, user, expiresAt }, sessionId: session.id, recipient: emailVerifiedAt ? user.email : undefined };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  if (!issued) return null;
  if (issued.recipient) {
    queueEmail({
      eventId: `sign-in:${issued.sessionId}`, to: issued.recipient,
      template: { kind: "account-security", event: "new-sign-in" },
    });
  }
  return issued.session;
}

export function findActiveSession(userId: number, sessionId: string, database: Pick<Prisma.TransactionClient, "authSession"> = prisma) {
  return database.authSession.findFirst({
    where: {
      id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() },
      user: { status: UserStatus.ACTIVE },
    },
    select: { id: true, userId: true, expiresAt: true },
  });
}

export async function listActiveSessions(userId: number, currentSessionId: string) {
  const sessions = await prisma.authSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() }, user: { status: UserStatus.ACTIVE } },
    select: sessionFields,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
  return sessions.map((session) => ({ ...session, current: session.id === currentSessionId }));
}

export async function revokeSession(userId: number, sessionId: string) {
  const result = await prisma.$transaction(async (transaction) => {
    await lockSessionUser(transaction, userId);
    const now = new Date();
    const [revoked] = await transaction.authSession.updateManyAndReturn({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: now },
      select: { expiresAt: true },
    });
    if (!revoked) {
      const owned = await transaction.authSession.findFirst({ where: { id: sessionId, userId }, select: { id: true } });
      return { found: owned !== null, recipient: undefined };
    }
    const recipient = revoked.expiresAt > now ? await verifiedSessionRecipient(transaction, userId) : undefined;
    return { found: true, recipient };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  if (result.recipient) {
    queueEmail({
      eventId: `session-revoked:${sessionId}`, to: result.recipient,
      template: { kind: "account-security", event: "sessions-revoked" },
    });
  }
  return result.found;
}

export function revokeUserSessions(transaction: Prisma.TransactionClient, userId: number) {
  return transaction.authSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllOwnedSessions(userId: number, currentSessionId: string) {
  const result = await prisma.$transaction(async (transaction) => {
    await lockSessionUser(transaction, userId);
    if (!await findActiveSession(userId, currentSessionId, transaction)) return null;
    await revokeUserSessions(transaction, userId);
    return { recipient: await verifiedSessionRecipient(transaction, userId) };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  if (result?.recipient) {
    queueEmail({
      eventId: `all-sessions-revoked:${currentSessionId}`, to: result.recipient,
      template: { kind: "account-security", event: "sessions-revoked" },
    });
  }
  return result !== null;
}
