import { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";
import { projectReadWhere } from "./projectAccess.js";
import { recordTaskChanges } from './taskEventService.js';
import { supersedePendingSubmissions } from './submissionState.js';

const memberSelect = {
  userId: true,
  joinedAt: true,
  user: { select: { fullName: true, email: true } },
} satisfies Prisma.ProjectMemberSelect;

type MemberRow = Prisma.ProjectMemberGetPayload<{ select: typeof memberSelect }>;

function memberView({ user, userId, joinedAt }: MemberRow, ownerId: number) {
  return { ...user, userId, joinedAt, isOwner: userId === ownerId };
}

export async function listMembers(projectId: number, userId: number) {
  const project = await prisma.project.findFirst({
    where: projectReadWhere(projectId, userId),
    select: {
      ownerId: true,
      members: { select: memberSelect, orderBy: [{ joinedAt: "asc" }, { userId: "asc" }] },
    },
  });
  return project?.members.map((member) => memberView(member, project.ownerId)) ?? null;
}

export async function addMember(projectId: number, ownerId: number, email: string) {
  const project = await prisma.project.findFirst({ where: { id: projectId, ownerId }, select: { id: true } });
  if (!project) return { code: "project" } as const;
  const user = await prisma.user.findFirst({
    where: { email, status: "ACTIVE" },
    select: { id: true },
  });
  if (!user) return { code: "user" } as const;
  if (user.id === ownerId) return { code: "duplicate" } as const;

  try {
    const member = await prisma.projectMember.create({
      data: { projectId, userId: user.id },
      select: memberSelect,
    });
    return { code: "created", member: memberView(member, ownerId) } as const;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { code: "duplicate" } as const;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return { code: "changed" } as const;
    }
    throw error;
  }
}

export async function removeMember(projectId: number, ownerId: number, memberId: number) {
  try {
    return await prisma.$transaction(async (transaction) => {
      // Match task writes before reading membership or task assignments.
      await transaction.$executeRaw`LOCK TABLE "tasks", "project_members" IN SHARE ROW EXCLUSIVE MODE`;
      await transaction.$queryRaw`SELECT "id" FROM "projects" WHERE "id" = ${projectId} FOR UPDATE`;
      const project = await transaction.project.findFirst({
        where: { id: projectId, ownerId },
        select: { id: true },
      });
      if (!project) return "project";
      if (memberId === ownerId) return "owner";
      const result = await transaction.projectMember.deleteMany({ where: { projectId, userId: memberId } });
      if (result.count === 0) return "member";
      const assignedTasks = await transaction.task.findMany({
        where: { projectId, assigneeId: memberId },
        select: { id: true, status: true, priority: true, deadline: true, assigneeId: true },
      });
      await transaction.task.updateMany({
        where: { projectId, assigneeId: memberId },
        data: { assigneeId: null },
      });
      for (const task of assignedTasks) {
        const superseded = await supersedePendingSubmissions(transaction, task.id);
        const status = task.status === 'IN_REVIEW' ? 'TODO' : task.status;
        if (task.status === 'IN_REVIEW') await transaction.task.update({ where: { id: task.id }, data: { status } });
        await recordTaskChanges(transaction, task.id, ownerId, task, { ...task, status, assigneeId: null }, {
          eventType: superseded.length ? 'SUBMISSION_SUPERSEDED' : undefined,
          details: { reason: 'MEMBERSHIP_REMOVED', ...(superseded.length ? { superseded } : {}) },
        });
      }
      return "removed";
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return "changed";
    throw error;
  }
}
