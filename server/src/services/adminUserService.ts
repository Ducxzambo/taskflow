import { Prisma, Role, UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import type { ListAdminUsersInput } from "../validators/adminUserValidator.js";

const PAGE_SIZE = 20;
const safeUserFields = { id: true, fullName: true, email: true, role: true, status: true } as const;
const activeAdmin = { role: Role.ADMIN, status: UserStatus.ACTIVE } as const;

async function actorAccess(transaction: Prisma.TransactionClient, actorId: number) {
  const actor = await transaction.user.findUnique({
    where: { id: actorId },
    select: { status: true, role: true },
  });
  if (!actor || actor.status !== UserStatus.ACTIVE) return "unauthenticated";
  return actor.role === Role.ADMIN ? "allowed" : "forbidden";
}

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
    const access = await actorAccess(transaction, actorId);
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
      const access = await actorAccess(transaction, actorId);
      if (access !== "allowed") return { outcome: access } as const;

      const target = await transaction.user.findUnique({ where: { id: targetId }, select: safeUserFields });
      if (!target) return { outcome: "missing" } as const;

      const nextRole = "role" in change ? change.role : target.role;
      const nextStatus = "status" in change ? change.status : target.status;
      const remainsActiveAdmin = nextRole === Role.ADMIN && nextStatus === UserStatus.ACTIVE;
      if (actorId === targetId && !remainsActiveAdmin) return { outcome: "self" } as const;

      if (target.role === Role.ADMIN && target.status === UserStatus.ACTIVE && !remainsActiveAdmin) {
        const remainingAdmins = await transaction.user.count({ where: { ...activeAdmin, id: { not: targetId } } });
        if (remainingAdmins === 0) return { outcome: "last-admin" } as const;
      }

      if (nextRole === target.role && nextStatus === target.status) {
        return { outcome: "updated", data: target } as const;
      }
      const user = await transaction.user.update({ where: { id: targetId }, data: change, select: safeUserFields });
      return { outcome: "updated", data: user } as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return { outcome: "conflict" } as const;
    }
    throw error;
  }
}
