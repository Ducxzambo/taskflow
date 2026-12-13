import { Role, UserStatus, type Prisma } from "@prisma/client";

export async function adminActorAccess(transaction: Prisma.TransactionClient, actorId: number | undefined) {
  const actor = actorId === undefined ? null : await transaction.user.findUnique({
    where: { id: actorId },
    select: { status: true, role: true },
  });
  if (!actor || actor.status !== UserStatus.ACTIVE) return "unauthenticated";
  return actor.role === Role.ADMIN ? "allowed" : "forbidden";
}
