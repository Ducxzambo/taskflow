import { Prisma, Role, UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import type { ListAdminUsersInput } from "../validators/adminUserValidator.js";
import { adminActorAccess } from "./adminAccess.js";
import { revokeUserSessions } from "./authSessionService.js";
import { revokePasswordResetTokens } from "./authActionToken.js";

const PAGE_SIZE = 20;
const safeUserFields = { id: true, fullName: true, email: true, role: true, status: true } as const;

export async function listAdminUsers(actorId: number, input: ListAdminUsersInput) {
  const { q, role, status, page } = input;
  const where: Prisma.UserWhereInput = { role, status };
  if (q) {
    const search = q.replace(/[\\%_]/g, "\\$&");
    where.OR = [
      { fullName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }

  return prisma.$transaction(async (transaction) => {
    const access = await adminActorAccess(transaction, actorId);
    if (access !== "allowed") return { outcome: access } as const;

    const [users, total, totalUsers, activeUsers, lockedUsers, adminUsers] = await Promise.all([
      transaction.user.findMany({
        where,
        select: safeUserFields,
        orderBy: { id: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      transaction.user.count({ where }),
      transaction.user.count(),
      transaction.user.count({ where: { status: UserStatus.ACTIVE } }),
      transaction.user.count({ where: { status: UserStatus.LOCKED } }),
      transaction.user.count({ where: { role: Role.ADMIN } }),
    ]);

    return {
      outcome: "listed",
      data: { users, total, page, pageSize: PAGE_SIZE, stats: { totalUsers, activeUsers, lockedUsers, adminUsers } },
    } as const;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

type AdminUserChange = { role: Role } | { status: UserStatus };

export async function updateAdminUser(actorId: number, targetId: number, change: AdminUserChange) {
  try {
    return await prisma.$transaction(async (transaction) => {
      // Share the user-row lock with login and password changes. Read after the lock to see sessions that just committed.
      await transaction.$queryRaw`SELECT "id" FROM "users" WHERE "id" IN (${actorId}, ${targetId}) ORDER BY "id" FOR UPDATE`;
      const access = await adminActorAccess(transaction, actorId);
      if (access !== "allowed") return { outcome: access } as const;

      const target = await transaction.user.findUnique({ where: { id: targetId }, select: safeUserFields });
      if (!target) return { outcome: "missing" } as const;

      if ("status" in change) {
        if (change.status === UserStatus.LOCKED && target.role === Role.ADMIN) {
          return { outcome: actorId === targetId ? "self-lock" : "admin-lock" } as const;
        }
        if (change.status === target.status) return { outcome: "updated", data: target } as const;
      } else {
        if (change.role === target.role) return { outcome: "updated", data: target } as const;
        if (target.role === Role.ADMIN) return { outcome: actorId === targetId ? "self-demotion" : "admin-demotion" } as const;
        if (target.status === UserStatus.LOCKED) return { outcome: "locked-user-promotion" } as const;
      }
      const user = await transaction.user.update({ where: { id: targetId }, data: change, select: safeUserFields });
      if ("status" in change && change.status === UserStatus.LOCKED) {
        await revokeUserSessions(transaction, targetId);
        await revokePasswordResetTokens(transaction, targetId);
      }
      return { outcome: "updated", data: user } as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return { outcome: "conflict" } as const;
    }
    throw error;
  }
}
