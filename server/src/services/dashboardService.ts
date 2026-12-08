import { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";
import { projectReadWhere } from "./projectAccess.js";

type Counts = { totalTasks: number; completedTasks: number; incompleteTasks: number; reviewTasks: number; overdueTasks: number; progress: number };

async function statistics(db: Prisma.TransactionClient, where: Prisma.TaskWhereInput, now: Date): Promise<Counts> {
  const groups = await db.task.groupBy({ by: ["status"], where, _count: { _all: true } });
  const totalTasks = groups.reduce((sum, group) => sum + group._count._all, 0);
  const completedTasks = groups.find(({ status }) => status === "DONE")?._count._all ?? 0;
  const overdueTasks = await db.task.count({
    where: { ...where, status: { not: "DONE" }, deadline: { lt: now } },
  });
  return {
    totalTasks,
    completedTasks,
    incompleteTasks: totalTasks - completedTasks,
    reviewTasks: groups.find(({ status }) => status === 'IN_REVIEW')?._count._all ?? 0,
    overdueTasks,
    progress: totalTasks > 0 ? Math.round(completedTasks / totalTasks * 100) : 0,
  };
}

const taskPreview = {
  id: true, title: true, status: true, priority: true, deadline: true,
  assignee: { select: { fullName: true } },
} satisfies Prisma.TaskSelect;

export async function getProjectDashboard(projectId: number, userId: number) {
  const now = new Date();
  return prisma.$transaction(async (db) => {
    const project = await db.project.findFirst({
      where: projectReadWhere(projectId, userId),
      select: { id: true },
    });
    if (!project) return null;
    const where = { projectId: project.id };
    const counts = await statistics(db, where, now);
    const recentTasks = await db.task.findMany({ where, select: taskPreview, orderBy: { id: "desc" }, take: 5 });
    const upcomingTasks = await db.task.findMany({
      where: { ...where, status: { not: "DONE" }, deadline: { gte: now } },
      select: taskPreview, orderBy: [{ deadline: "asc" }, { id: "asc" }], take: 5,
    });
    return { ...counts, recentTasks, upcomingTasks };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function getWorkspaceDashboard(userId: number) {
  const where = { OR: [{ ownerId: userId }, { members: { some: { userId } } }] };
  const now = new Date();
  return prisma.$transaction(async (db) => {
    const projectCount = await db.project.count({ where });
    const counts = await statistics(db, { project: where }, now);
    return { ...counts, projectCount };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
