import type { Prisma } from "@prisma/client";

export function projectReadWhere(projectId: number, userId: number): Prisma.ProjectWhereInput {
  return {
    id: projectId,
    OR: [{ ownerId: userId }, { members: { some: { userId } } }],
  };
}
